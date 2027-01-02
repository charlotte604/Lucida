/* Invite-only Beta App Firebase settings (`lucida-a1beb`).
   Contains ONLY public Firebase web-app settings and public reCAPTCHA v3 site key;
   never Admin SDK or service-account secrets. */
window.LUCIDA_APP_CONFIG = Object.freeze({
  enabled: true,
  betaOnly: true,
  firebase: Object.freeze({
    apiKey: "AIzaSyBtNedDP8IJBo0lMghkTJ1u9eRnEr4Vd3k",
    authDomain: "lucida-a1beb.firebaseapp.com",
    projectId: "lucida-a1beb",
    storageBucket: "lucida-a1beb.firebasestorage.app",
    messagingSenderId: "493106668856",
    appId: "1:493106668856:web:4153850fa341bcaea24dcd"
  }),
  recaptchaSiteKey: "6Lc_Q1YuAAAAAO1rNsSGcoIHuMpDSnhCEtrxbI9e",
  experimental: Object.freeze({
    biorhythmMode: "hybrid",
    modelVersion: "rhythm-exp-v1"
  }),
  features: Object.freeze({
    showCalendarBetaCard: false
  }),
  emulator: null
});
