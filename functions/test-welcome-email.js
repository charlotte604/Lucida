"use strict";

const assert = require("node:assert/strict");
const { buildWelcomeEmail, SENDER_EMAIL } = require("./welcome-email");

// Mock firebase-admin & firebase-functions so unit tests run offline without installing functions/node_modules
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
      firestore: { FieldValue: { serverTimestamp: () => "SERVER_TIME" } }
    };
  }
  return origLoad.apply(this, arguments);
};

const { _internal } = require("./index.js");
const { processWaitlistCreated } = _internal;

(async () => {
  // 1. Template checks (Option C founder letter specs)
  const mail = buildWelcomeEmail({ locale: "en" });
  assert.equal(mail.subject, "Welcome to Lucida (a quick note from Charlotte)");
  assert.equal(mail.replyTo, "hello.lucida@clarionlab.ai");
  assert(mail.from.includes(SENDER_EMAIL));
  assert(mail.html.includes("https://lucida.clarionlab.ai/assets/lucida-logo.png"));
  assert(mail.html.includes("#0d9488"));
  assert(mail.html.includes("<strong>What happens next</strong>"));
  assert(mail.html.includes("<strong>Your invitation</strong>"));
  assert(mail.html.includes("<strong>Your 15-Day Discovery</strong>"));
  assert(mail.html.includes("<strong>Your privacy matters</strong>"));
  assert(mail.html.includes("<strong>What&rsquo;s one thing you wish you knew better about yourself?</strong>"));
  assert(mail.html.includes("Getting to know yourself is a lifelong journey."));
  assert(mail.html.includes("Founder of Lucida"));
  assert(mail.html.includes("Lucida, by Clarion Lab"));
  assert(mail.html.includes("Stop Guessing, Start Knowing."));
  assert(mail.html.includes("Personal Operating Manual"));
  assert(mail.html.includes("https://lucida.clarionlab.ai/privacy.html"));
  assert(!mail.html.toLowerCase().includes("seat is reserved"), "Must not promise reserved seats");
  assert(mail.text.includes("Founder of Lucida"));
  assert(mail.text.includes("Stop Guessing, Start Knowing."));
  assert(mail.text.includes("hello.lucida@clarionlab.ai"));

  // 2. Successful send with Idempotency-Key & Firestore status update
  {
    const requests = [];
    const updates = [];
    const result = await processWaitlistCreated({
      uid: "anon-uid-1",
      data: { email: "Tester@Example.INVALID", consent: true },
      updateDoc: async (u) => updates.push(u),
      apiKey: "re_test_key",
      serverTimestamp: () => "SERVER_TIME",
      fetchImpl: async (url, opts) => {
        requests.push({ url, opts, body: JSON.parse(opts.body) });
        return { ok: true, status: 200, json: async () => ({ id: "email_123" }) };
      }
    });
    assert.equal(result.status, "sent");
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, "https://api.resend.com/emails");
    assert.equal(requests[0].opts.headers["Idempotency-Key"], "lucida-waitlist-welcome-anon-uid-1");
    assert.deepEqual(requests[0].body.to, ["tester@example.invalid"]);
    assert.equal(requests[0].body.reply_to, "hello.lucida@clarionlab.ai");
    assert.equal(updates.length, 1);
    assert.equal(updates[0].welcomeEmailStatus, "sent");
    assert.equal(updates[0].welcomeEmailProviderId, "email_123");
  }

  // 3. Idempotent skip when already sent
  {
    let called = false;
    const result = await processWaitlistCreated({
      uid: "anon-uid-2",
      data: { email: "already@example.invalid", consent: true, welcomeEmailStatus: "sent" },
      updateDoc: async () => { called = true; },
      apiKey: "re_test_key",
      serverTimestamp: () => "SERVER_TIME",
      fetchImpl: async () => { called = true; }
    });
    assert.equal(result.status, "skipped");
    assert.equal(result.reason, "already-sent");
    assert.equal(called, false);
  }

  // 4. Skip unconsented or invalid emails
  {
    let called = false;
    const r1 = await processWaitlistCreated({
      uid: "u3",
      data: { email: "noconsent@example.invalid", consent: false },
      updateDoc: async () => { called = true; },
      apiKey: "re_test_key",
      serverTimestamp: () => "SERVER_TIME",
      fetchImpl: async () => { called = true; }
    });
    assert.equal(r1.status, "skipped");
    assert.equal(called, false);

    const r2 = await processWaitlistCreated({
      uid: "u4",
      data: { email: "bad-email", consent: true },
      updateDoc: async () => { called = true; },
      apiKey: "re_test_key",
      serverTimestamp: () => "SERVER_TIME",
      fetchImpl: async () => { called = true; }
    });
    assert.equal(r2.status, "skipped");
    assert.equal(called, false);
  }

  // 5. Provider error records failed status cleanly without crashing
  {
    const updates = [];
    const res = await processWaitlistCreated({
      uid: "u5",
      data: { email: "fail@example.invalid", consent: true },
      updateDoc: async (u) => updates.push(u),
      apiKey: "re_test_key",
      serverTimestamp: () => "SERVER_TIME",
      fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({}) })
    });
    assert.equal(res.status, "failed");
    assert.equal(updates[0].welcomeEmailStatus, "failed");
    assert.equal(updates[0].welcomeEmailError, "provider-http-429");
  }

  console.log("ALL WELCOME EMAIL TEMPLATE & CLOUD FUNCTION TESTS PASSED (1-5).");
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
