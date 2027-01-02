"use strict";

const SENDER_EMAIL = "hello.lucida@clarionlab.ai";
const SENDER_HEADER = `Charlotte at Lucida <${SENDER_EMAIL}>`;
const PRIVACY_URL = "https://lucida.clarionlab.ai/privacy.html";
const LANDING_URL = "https://lucida.clarionlab.ai";
const APP_URL = "https://lucida.clarionlab.ai/app.html";
const LOGO_URL = "https://lucida.clarionlab.ai/assets/lucida-logo-light.png";

/**
 * Build the Lucida Early Access founder welcome letter with direct Beta App link.
 * Structured by locale so a Korean ("ko") variant can be added cleanly later.
 */
function buildWelcomeEmail({ locale = "en", logoUrl = LOGO_URL, appUrl = APP_URL } = {}) {
  if (locale !== "en") {
    locale = "en";
  }

  const ctaUrl = typeof appUrl === "string" && /^https:\/\//i.test(appUrl.trim())
    ? appUrl.trim()
    : APP_URL;
  const isMagic = ctaUrl !== APP_URL;

  const subject = "Welcome to Lucida (a quick note from Charlotte)";
  const preheader = isMagic
    ? "Your early access is ready. Click below to begin your 15-Day Discovery — no password needed."
    : "Your early access is ready. Sign in with this email address to begin your 15-Day Discovery.";

  const entryLineText = isMagic
    ? "Click below to begin your 15-Day Discovery — you'll be signed in automatically."
    : "Sign in with this email address to begin your 15-Day Discovery.";

  const entryLineHtml = isMagic
    ? "Click below to begin your 15-Day Discovery &mdash; you&rsquo;ll be signed in automatically."
    : "Sign in with this email address to begin your 15-Day Discovery.";

  const text = [
    "Hi there,",
    "",
    "We spend so much of our lives trying to become better versions of ourselves. There's no shortage of advice on how to live better, but figuring out what truly works for you is a different story.",
    "",
    "I believe living better starts with knowing yourself better.",
    "That's why we're building Lucida — to help you understand your own patterns and find what works for you, beyond the guesswork.",
    "",
    "I'm so glad you're here. Your early access is ready.",
    entryLineText,
    "",
    `Start Your Journey with Lucida -> ${ctaUrl}`,
    "",
    "One quick question before you begin:",
    "What's one thing you wish you understood better about yourself?",
    "",
    "Warmly,",
    "Charlotte",
    "Founder of Lucida",
    "",
    "—",
    "Stop Guessing, Start Knowing.",
    "",
    "---",
    `You received this email because you requested early access at ${LANDING_URL}.`,
    `Privacy notice: ${PRIVACY_URL}`,
    `To be removed from the early-access list at any time, reply "remove" or email ${SENDER_EMAIL}.`
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;color:#475569;font-family:-apple-system,BlinkMacSystemFont,'Inter','Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${preheader}</div>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;padding:40px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
          <!-- Subtle Lucida Teal Top Accent -->
          <tr>
            <td style="height:3px;background:linear-gradient(90deg,#0f172a 0%,#14b8a6 55%,#5eead4 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Minimal Brand Header with Lucida Logo -->
          <tr>
            <td style="padding:36px 40px 18px 40px;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <img src="${logoUrl}" width="32" height="32" alt="Lucida" style="display:block;border:0;outline:none;text-decoration:none;border-radius:8px;" />
                  </td>
                  <td style="vertical-align:middle;">
                    <span style="font-size:15px;font-weight:700;letter-spacing:-0.01em;color:#0f172a;">Lucida</span>
                    <span style="font-size:12px;color:#cbd5e1;padding:0 7px;">&middot;</span>
                    <span style="font-size:12px;font-weight:500;color:#64748b;">Early Access</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Concise Founder Letter Body -->
          <tr>
            <td style="padding:6px 40px 32px 40px;font-size:15px;line-height:1.8;color:#475569;">
              <p style="margin:0 0 18px 0;color:#0f172a;">Hi there,</p>

              <p style="margin:0 0 18px 0;">
                We spend so much of our lives trying to become better versions of ourselves. There&rsquo;s no shortage of advice on how to live better, but figuring out what truly works for you is a different story.
              </p>

              <p style="margin:0 0 22px 0;">
                <strong style="color:#0d9488;font-weight:600;">I believe living better starts with knowing yourself better.</strong><br />
                That&rsquo;s why we&rsquo;re building Lucida &mdash; to help you understand your own patterns and find what works for you, beyond the guesswork.
              </p>

              <p style="margin:0 0 24px 0;">
                I&rsquo;m so glad you&rsquo;re here. Your early access is ready.<br />
                ${entryLineHtml}
              </p>

              <!-- Direct Beta Web App CTA -->
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 28px 0;">
                <tr>
                  <td style="border-radius:10px;background-color:#0d9488;background:linear-gradient(135deg,#14b8a6 0%,#0d9488 100%);">
                    <a href="${ctaUrl}" style="display:inline-block;padding:13px 24px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;letter-spacing:-0.01em;">
                      Start Your Journey with Lucida &rarr;
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Focal Founder Question -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 28px 0;">
                <tr>
                  <td style="border-left:3px solid #2dd4bf;padding:4px 0 4px 16px;font-size:14.5px;line-height:1.7;color:#334155;">
                    One quick question before you begin:<br />
                    <strong style="color:#0f172a;">What&rsquo;s one thing you wish you understood better about yourself?</strong>
                  </td>
                </tr>
              </table>

              <!-- Warm Minimal Signature -->
              <p style="margin:0 0 10px 0;color:#64748b;">Warmly,</p>
              <p style="margin:0;font-size:15px;font-weight:700;color:#0f172a;">Charlotte</p>
              <p style="margin:2px 0 0 0;font-size:13px;color:#64748b;">Founder of Lucida</p>

              <p style="margin:20px 0 12px 0;font-size:13px;color:#cbd5e1;">&mdash;</p>
              <p style="margin:0;font-size:13px;font-weight:600;color:#0d9488;">Stop Guessing, Start Knowing.</p>
            </td>
          </tr>

          <!-- Minimal Footer -->
          <tr>
            <td style="padding:18px 40px 24px 40px;border-top:1px solid #f1f5f9;font-size:11.5px;line-height:1.65;color:#94a3b8;">
              <p style="margin:0 0 4px 0;">
                You received this email because you requested early access at
                <a href="${LANDING_URL}" style="color:#0d9488;text-decoration:none;">lucida.clarionlab.ai</a>.
              </p>
              <p style="margin:0;">
                <a href="${PRIVACY_URL}" style="color:#64748b;text-decoration:underline;">Privacy notice</a>
                &nbsp;&middot;&nbsp;
                Reply &ldquo;remove&rdquo; anytime to opt out.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    from: SENDER_HEADER,
    replyTo: SENDER_EMAIL,
    subject,
    preheader,
    html,
    text
  };
}

module.exports = {
  SENDER_EMAIL,
  SENDER_HEADER,
  PRIVACY_URL,
  LANDING_URL,
  APP_URL,
  LOGO_URL,
  buildWelcomeEmail
};
