"use strict";

const assert = require("node:assert/strict");
const { buildWelcomeEmail, SENDER_EMAIL, APP_URL } = require("./welcome-email");

// Mock firebase-admin & firebase-functions so unit tests run offline
const Module = require("node:module");
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "firebase-functions/v2/firestore") {
    return { onDocumentCreated: (_opts, fn) => fn };
  }
  if (request === "firebase-functions/params") {
    return { defineSecret: (name) => ({ name, value: () => "mock-secret" }) };
  }
  if (request === "firebase-functions/logger") {
    return { info() {}, warn() {}, error() {} };
  }
  if (request === "firebase-admin") {
    return {
      apps: [],
      initializeApp() {},
      firestore: Object.assign(() => ({}), { FieldValue: { serverTimestamp: () => "SERVER_TIME" } })
    };
  }
  return origLoad.apply(this, arguments);
};

const { _internal } = require("./index.js");
const { processWaitlistCreated, encodeEmailHint } = _internal;

(async () => {
  // 1. Template checks (Concise founder letter + direct Beta App CTA)
  const mail = buildWelcomeEmail({ locale: "en" });
  assert.equal(mail.subject, "Welcome to Lucida (a quick note from Charlotte)");
  assert.equal(mail.replyTo, "hello.lucida@clarionlab.ai");
  assert(mail.from.includes(SENDER_EMAIL));
  assert(mail.html.includes("https://lucida.clarionlab.ai/assets/lucida-logo-light.png"));
  assert(mail.html.includes(APP_URL));
  assert(mail.html.includes("Start Your Journey with Lucida"));
  assert(mail.html.includes("color:#ffffff;text-decoration:none;"));
  assert(mail.html.includes("One quick question before you begin:"));
  assert(mail.html.includes('<strong style="color:#0d9488;font-weight:600;">I believe living better starts with knowing yourself better.</strong>'));
  assert(mail.html.includes("What&rsquo;s one thing you wish you understood better about yourself?"));
  assert(mail.html.includes("Founder of Lucida"));
  assert(mail.html.includes("Stop Guessing, Start Knowing."));
  assert(mail.html.includes("https://lucida.clarionlab.ai/privacy.html"));
  assert(mail.text.includes(APP_URL));
  assert(mail.text.includes("Founder of Lucida"));
  assert(mail.text.includes("Stop Guessing, Start Knowing."));

  // 2. Successful send auto-provisions beta_testers, embeds 1-click magic link, and sends with Idempotency-Key
  {
    const requests = [];
    const updates = [];
    const invited = [];
    const magicCalls = [];
    const fakeMagicUrl = `https://lucida-a1beb.firebaseapp.com/__/auth/action?mode=signIn&oobCode=abc123&continueUrl=${encodeURIComponent(APP_URL + "?magic=1&m=" + encodeEmailHint("tester@example.invalid"))}`;
    const result = await processWaitlistCreated({
      uid: "anon-uid-1",
      eventId: "evt-create-1",
      data: { email: "Tester@Example.INVALID", consent: true },
      updateDoc: async (u) => updates.push(u),
      ensureBetaInvite: async (email) => invited.push(email),
      generateMagicLink: async (email) => {
        magicCalls.push(email);
        return fakeMagicUrl;
      },
      apiKey: "re_test_key",
      serverTimestamp: () => "SERVER_TIME",
      fetchImpl: async (url, opts) => {
        requests.push({ url, opts, body: JSON.parse(opts.body) });
        return { ok: true, status: 200, json: async () => ({ id: "email_123" }) };
      }
    });
    assert.equal(result.status, "sent");
    assert.equal(result.magicLink, true);
    assert.deepEqual(invited, ["tester@example.invalid"]);
    assert.deepEqual(magicCalls, ["tester@example.invalid"]);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].opts.headers["Idempotency-Key"], "lucida-waitlist-welcome-evt-create-1");
    assert.deepEqual(requests[0].body.to, ["tester@example.invalid"]);
    assert(requests[0].body.html.includes(fakeMagicUrl), "HTML CTA must use generated magic link");
    assert(requests[0].body.text.includes(fakeMagicUrl), "Text CTA must use generated magic link");
    assert(requests[0].body.html.includes("signed in automatically"));
    assert.equal(updates[0].welcomeEmailStatus, "sent");
    assert.equal(updates[0].welcomeEmailMagicLink, true);
  }

  // 2b. Magic link generation error falls back cleanly to standard APP_URL without failing send
  {
    const requests = [];
    const updates = [];
    const result = await processWaitlistCreated({
      uid: "anon-uid-fallback",
      data: { email: "fallback@example.invalid", consent: true },
      updateDoc: async (u) => updates.push(u),
      ensureBetaInvite: async () => {},
      generateMagicLink: async () => {
        throw Object.assign(new Error("auth/operation-not-allowed"), { code: "auth/operation-not-allowed" });
      },
      apiKey: "re_test_key",
      serverTimestamp: () => "SERVER_TIME",
      fetchImpl: async (url, opts) => {
        requests.push({ url, opts, body: JSON.parse(opts.body) });
        return { ok: true, status: 200, json: async () => ({ id: "email_fb" }) };
      }
    });
    assert.equal(result.status, "sent");
    assert.equal(result.magicLink, false);
    assert(requests[0].body.html.includes(`href="${APP_URL}"`), "Fallback must link to standard APP_URL");
    assert.equal(updates[0].welcomeEmailMagicLink, false);
  }

  // 3. Idempotent skip when already sent
  {
    let called = false;
    const result = await processWaitlistCreated({
      uid: "anon-uid-2",
      data: { email: "already@example.invalid", consent: true, welcomeEmailStatus: "sent" },
      updateDoc: async () => { called = true; },
      ensureBetaInvite: async () => { called = true; },
      apiKey: "re_test_key",
      serverTimestamp: () => "SERVER_TIME",
      fetchImpl: async () => { called = true; }
    });
    assert.equal(result.status, "skipped");
    assert.equal(called, false);
  }

  // 4. Skip unconsented or invalid emails
  {
    let called = false;
    const r1 = await processWaitlistCreated({
      uid: "u3",
      data: { email: "noconsent@example.invalid", consent: false },
      updateDoc: async () => { called = true; },
      ensureBetaInvite: async () => { called = true; },
      apiKey: "re_test_key",
      serverTimestamp: () => "SERVER_TIME",
      fetchImpl: async () => { called = true; }
    });
    assert.equal(r1.status, "skipped");
    assert.equal(called, false);
  }

  // 5. Provider error records failed status cleanly
  {
    const updates = [];
    const res = await processWaitlistCreated({
      uid: "u5",
      data: { email: "fail@example.invalid", consent: true },
      updateDoc: async (u) => updates.push(u),
      ensureBetaInvite: async () => {},
      apiKey: "re_test_key",
      serverTimestamp: () => "SERVER_TIME",
      fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({}) })
    });
    assert.equal(res.status, "failed");
    assert.equal(updates[0].welcomeEmailError, "provider-http-429");
  }

  console.log("ALL WELCOME EMAIL + AUTO BETA INVITE TESTS PASSED (1-5).");
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
