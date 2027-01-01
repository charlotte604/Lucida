"use strict";

const SENDER_EMAIL = "hello.lucida@clarionlab.ai";
const SENDER_HEADER = `Charlotte at Lucida <${SENDER_EMAIL}>`;
const PRIVACY_URL = "https://lucida.clarionlab.ai/privacy.html";
const LANDING_URL = "https://lucida.clarionlab.ai";
const LOGO_URL = "https://lucida.clarionlab.ai/assets/lucida-logo.png";

/**
 * Build the Lucida Early Access founder welcome letter.
 * Structured by locale so a Korean ("ko") variant can be added cleanly later.
 */
function buildWelcomeEmail({ locale = "en", logoUrl = LOGO_URL } = {}) {
  if (locale !== "en") {
    locale = "en";
  }

  const subject = "Welcome to Lucida (a quick note from Charlotte)";
  const preheader = "Thank you for requesting early access to Lucida. Here's what happens next.";

  const text = [
    "Hi there,",
    "",
    "Thank you for requesting early access to Lucida. I'm really glad you're here.",
    "",
    "We spend so much of our lives trying to become better versions of ourselves. But how often do we take the time to truly get to know ourselves?",
    "",
    "What brings out the best in us? Why do we feel and function differently from one day to the next? And what actually works for us, rather than for everyone else?",
    "",
    "These are the questions that inspired Lucida.",
    "",
    "We're building Lucida to help you get to know yourself better — to discover how your mind, body and everyday experiences connect, and find what truly works for you.",
    "",
    "What happens next",
    "",
    "01. Your invitation",
    "We're welcoming our first beta participants in small groups. I'll be in touch when your invitation is ready.",
    "",
    "02. Your 15-Day Discovery",
    "Through simple daily check-ins, you'll begin exploring your personal patterns and building your own Personal Operating Manual — a guide to what works for you, shaped by your everyday life.",
    "",
    "03. Your privacy matters",
    "We'll use your email to keep you informed about Lucida's early-access program.",
    "",
    "Before we begin, there's one thing I'd love to ask you:",
    "",
    "What's one thing you wish you knew better about yourself?",
    "",
    "If you'd like to share, simply reply to this email. I'd genuinely love to hear from you.",
    "",
    "Getting to know yourself is a lifelong journey. I'm excited that Lucida gets to be a part of yours.",
    "",
    "Warmly,",
    "",
    "Charlotte",
    "Founder of Lucida",
    "",
    "—",
    "",
    "Lucida, by Clarion Lab",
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
                    <div style="width:28px;height:28px;border-radius:8px;background-color:#0b1019;text-align:center;line-height:28px;">
                      <img src="${logoUrl}" width="20" height="20" alt="Lucida" style="display:inline-block;vertical-align:middle;border:0;outline:none;text-decoration:none;" />
                    </div>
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

          <!-- Founder Letter Body -->
          <tr>
            <td style="padding:6px 40px 32px 40px;font-size:14.5px;line-height:1.8;color:#475569;">
              <p style="margin:0 0 18px 0;color:#0f172a;font-size:15px;">Hi there,</p>

              <p style="margin:0 0 20px 0;">
                Thank you for requesting early access to Lucida. I&rsquo;m really glad you&rsquo;re here.
              </p>

              <p style="margin:0 0 16px 0;">
                We spend so much of our lives trying to become better versions of ourselves. But how often do we take the time to truly get to know ourselves?
              </p>

              <p style="margin:0 0 20px 0;color:#64748b;">
                What brings out the best in us? Why do we feel and function differently from one day to the next? And what actually works for us, rather than for everyone else?
              </p>

              <p style="margin:0 0 16px 0;font-size:15px;font-weight:600;color:#0f172a;">
                These are the questions that inspired Lucida.
              </p>

              <p style="margin:0 0 30px 0;">
                We&rsquo;re building Lucida to help you get to know yourself better &mdash; to discover how your mind, body and everyday experiences connect, and find what truly works for you.
              </p>

              <!-- Quiet Timeline Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 30px 0;background-color:#f8fafc;border:1px solid #eef2f6;border-radius:12px;">
                <tr>
                  <td style="padding:24px 26px;">
                    <p style="margin:0 0 18px 0;font-size:11.5px;font-weight:700;letter-spacing:0.09em;text-transform:uppercase;color:#0d9488;">
                      <strong>What happens next</strong>
                    </p>

                    <p style="margin:0 0 4px 0;font-size:13.5px;font-weight:600;color:#0f172a;">
                      <span style="color:#0d9488;margin-right:6px;">01.</span><strong>Your invitation</strong>
                    </p>
                    <p style="margin:0 0 18px 0;font-size:13.5px;line-height:1.7;color:#64748b;">
                      We&rsquo;re welcoming our first beta participants in small groups. I&rsquo;ll be in touch when your invitation is ready.
                    </p>

                    <p style="margin:0 0 4px 0;font-size:13.5px;font-weight:600;color:#0f172a;">
                      <span style="color:#0d9488;margin-right:6px;">02.</span><strong>Your 15-Day Discovery</strong>
                    </p>
                    <p style="margin:0 0 18px 0;font-size:13.5px;line-height:1.7;color:#64748b;">
                      Through simple daily check-ins, you&rsquo;ll begin exploring your personal patterns and building your own Personal Operating Manual &mdash; a guide to what works for you, shaped by your everyday life.
                    </p>

                    <p style="margin:0 0 4px 0;font-size:13.5px;font-weight:600;color:#0f172a;">
                      <span style="color:#0d9488;margin-right:6px;">03.</span><strong>Your privacy matters</strong>
                    </p>
                    <p style="margin:0;font-size:13.5px;line-height:1.7;color:#64748b;">
                      We&rsquo;ll use your email to keep you informed about Lucida&rsquo;s early-access program.
                    </p>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 12px 0;font-size:14px;color:#64748b;">Before we begin, there&rsquo;s one thing I&rsquo;d love to ask you:</p>

              <!-- Focal Founder Question -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px 0;">
                <tr>
                  <td style="border-left:3px solid #2dd4bf;padding:4px 0 4px 16px;font-size:15.5px;font-weight:600;line-height:1.6;color:#0f172a;">
                    <strong>What&rsquo;s one thing you wish you knew better about yourself?</strong>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 22px 0;">
                If you&rsquo;d like to share, simply reply to this email. I&rsquo;d genuinely love to hear from you.
              </p>

              <p style="margin:0 0 28px 0;color:#334155;">
                Getting to know yourself is a lifelong journey. I&rsquo;m excited that Lucida gets to be a part of yours.
              </p>

              <!-- Warm Minimal Signature -->
              <p style="margin:0 0 12px 0;color:#64748b;">Warmly,</p>
              <p style="margin:0;font-size:15px;font-weight:700;color:#0f172a;">Charlotte</p>
              <p style="margin:2px 0 0 0;font-size:13px;color:#64748b;">Founder of Lucida</p>

              <p style="margin:22px 0 14px 0;font-size:13px;color:#cbd5e1;">&mdash;</p>
              <p style="margin:0;font-size:13px;font-weight:600;color:#0f172a;">Lucida, by Clarion Lab</p>
              <p style="margin:3px 0 0 0;font-size:12.5px;font-weight:500;color:#0d9488;">Stop Guessing, Start Knowing.</p>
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
  LOGO_URL,
  buildWelcomeEmail
};
