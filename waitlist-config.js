/* Live deployment settings for Lucida early-access waitlist on Firebase Spark.
   Contains ONLY public Firebase web-app settings and public reCAPTCHA v3 site key;
   never Admin SDK or service-account secrets. */
window.LUCIDA_WAITLIST = Object.freeze({
  enabled: true,
  consentVersion: "beta-invite-v1",
  firebase: Object.freeze({
    apiKey: "AIzaSyBtNedDP8IJBo0lMghkTJ1u9eRnEr4Vd3k",
    authDomain: "lucida-a1beb.firebaseapp.com",
    projectId: "lucida-a1beb",
    appId: "1:493106668856:web:4153850fa341bcaea24dcd"
  }),
  recaptchaSiteKey: "6Lc_Q1YuAAAAAO1rNsSGcoIHuMpDSnhCEtrxbI9e",
  ga4MeasurementId: "G-JFXX8F1F1W",
  privacyUrl: "./privacy.html",
  emulator: null
});
