"use strict";

const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { defineSecret } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const { buildWelcomeEmail } = require("./welcome-email");

if (!admin.apps.length) {
  admin.initializeApp();
}

const RESEND_API_KEY = defineSecret("RESEND_API_KEY");
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Pure handler separated for deterministic unit testing without live sends.
 */
async function processWaitlistCreated({
  uid,
  data,
  updateDoc,
  ensureBetaInvite,
  apiKey,
  fetchImpl = fetch,
  serverTimestamp
}) {
  if (!data || data.consent !== true) {
    logger.warn("Skipping welcome email: missing affirmative consent.", { uid });
    return { status: "skipped", reason: "no-consent" };
  }

  if (data.welcomeEmailStatus === "sent") {
    logger.info("Skipping welcome email: already sent.", { uid });
    return { status: "skipped", reason: "already-sent" };
  }

  const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
  if (!email || email.length < 5 || email.length > 254 || !EMAIL_REGEX.test(email)) {
    logger.warn("Skipping welcome email: invalid email format.", { uid });
    return { status: "skipped", reason: "invalid-email" };
  }

  if (!apiKey || !apiKey.trim()) {
    logger.error("Missing RESEND_API_KEY secret.", { uid });
    await updateDoc({
      welcomeEmailStatus: "failed",
      welcomeEmailError: "missing-api-key",
      welcomeEmailAttemptedAt: serverTimestamp()
    });
    return { status: "failed", reason: "missing-api-key" };
  }

  // Provision beta_testers/{email} only if not already present (preserves manual revocations).
  if (typeof ensureBetaInvite === "function") {
    await ensureBetaInvite(email);
  }

  const locale = typeof data.locale === "string" ? data.locale : "en";
  const template = buildWelcomeEmail({ locale });

  const response = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `lucida-waitlist-welcome-${uid}`
    },
    body: JSON.stringify({
      from: template.from,
      to: [email],
      reply_to: template.replyTo,
      subject: template.subject,
      html: template.html,
      text: template.text
    })
  });

  if (!response.ok) {
    // Never log the recipient's email address (PII) in Cloud Logging.
    logger.error("Resend API rejected welcome email.", { uid, httpStatus: response.status });
    await updateDoc({
      welcomeEmailStatus: "failed",
      welcomeEmailError: `provider-http-${response.status}`,
      welcomeEmailAttemptedAt: serverTimestamp()
    });
    return { status: "failed", httpStatus: response.status };
  }

  const payload = await response.json().catch(() => ({}));
  await updateDoc({
    welcomeEmailStatus: "sent",
    welcomeEmailSentAt: serverTimestamp(),
    welcomeEmailProviderId: typeof payload.id === "string" ? payload.id : null
  });

  logger.info("Welcome email sent.", { uid, providerId: payload.id || null });
  return { status: "sent", providerId: payload.id || null };
}

exports.sendWaitlistWelcomeEmail = onDocumentCreated(
  {
    document: "waitlist/{uid}",
    region: "asia-northeast3",
    maxInstances: 2,
    timeoutSeconds: 15,
    memory: "256MiB",
    secrets: [RESEND_API_KEY]
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const db = admin.firestore();
    const serverTimestamp = () => admin.firestore.FieldValue.serverTimestamp();

    await processWaitlistCreated({
      uid: event.params.uid,
      data: snap.data(),
      updateDoc: (fields) => snap.ref.set(fields, { merge: true }),
      ensureBetaInvite: async (email) => {
        const ref = db.collection("beta_testers").doc(email);
        const existing = await ref.get();
        if (!existing.exists) {
          await ref.set({
            enabled: true,
            cohort: "early-access-v1",
            source: "waitlist-auto",
            invitedAt: serverTimestamp()
          });
        }
      },
      apiKey: RESEND_API_KEY.value(),
      serverTimestamp
    });
  }
);

exports._internal = { processWaitlistCreated };
