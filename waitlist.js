(() => {
  "use strict";

  const form = document.getElementById("waitlist-form");
  const fields = document.getElementById("waitlist-fields");
  const email = document.getElementById("waitlist-email");
  const honeypot = document.getElementById("waitlist-hp");
  const consent = document.getElementById("waitlist-consent");
  const submit = document.getElementById("waitlist-submit");
  const status = document.getElementById("waitlist-status");
  const privacy = document.getElementById("waitlist-privacy");

  if (!form || !fields || !email || !consent || !submit || !status) return;

  const config = window.LUCIDA_WAITLIST || {};
  const FIREBASE_SDK_VERSION = "10.14.1";
  const CONSENT_VERSION =
    typeof config.consentVersion === "string" && config.consentVersion.trim()
      ? config.consentVersion.trim()
      : "beta-invite-v1";
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign"];
  const UTM_VALUE_REGEX = /^[a-z0-9._-]{1,64}$/;
  const UTM_STORAGE_KEY = "lucida_waitlist_utm_v1";
  const GA4_ID_REGEX = /^G-[A-Z0-9]+$/i;
  const SUBMIT_TIMEOUT_MS = 12000;
  const FIREBASE_KEYS = ["apiKey", "authDomain", "projectId", "appId"];
  const DEFAULT_SUBMIT_LABEL = (submit.textContent || "").trim() || "Get Early Access";

  let submitted = false;
  let busy = false;
  let servicePromise = null;
  let appCheckInitialized = false;
  let emulatorsConnected = false;

  function sanitizeUtmValue(raw) {
    if (typeof raw !== "string") return null;
    const normalized = raw.trim().toLowerCase().slice(0, 64);
    return UTM_VALUE_REGEX.test(normalized) ? normalized : null;
  }

  function readAndPersistUtmParams() {
    const fromUrl = {};
    try {
      const href = window.location && window.location.href;
      if (href) {
        const params = new URL(href).searchParams;
        for (const key of UTM_KEYS) {
          const clean = sanitizeUtmValue(params.get(key));
          if (clean) fromUrl[key] = clean;
        }
      }
    } catch (_) {}

    if (Object.keys(fromUrl).length > 0) {
      try {
        if (window.sessionStorage && typeof window.sessionStorage.setItem === "function") {
          window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(fromUrl));
        }
      } catch (_) {}
      return fromUrl;
    }

    try {
      if (window.sessionStorage && typeof window.sessionStorage.getItem === "function") {
        const savedRaw = window.sessionStorage.getItem(UTM_STORAGE_KEY);
        if (savedRaw) {
          const parsed = JSON.parse(savedRaw);
          if (parsed && typeof parsed === "object") {
            const restored = {};
            for (const key of UTM_KEYS) {
              const clean = sanitizeUtmValue(parsed[key]);
              if (clean) restored[key] = clean;
            }
            return restored;
          }
        }
      }
    } catch (_) {}

    return {};
  }

  const utmParams = readAndPersistUtmParams();

  function isLocalHost() {
    const host = window.location && window.location.hostname;
    return host === "localhost" || host === "127.0.0.1";
  }

  function resolvePrivacyUrl(raw) {
    if (typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const isRelative =
        (trimmed.startsWith("./") || trimmed.startsWith("/")) &&
        !trimmed.startsWith("//");
      if (isRelative) {
        if (!window.location || !window.location.href) return null;
        const resolved = new URL(trimmed, window.location.href);
        if (resolved.origin !== window.location.origin) return null;
        if (
          resolved.protocol === "https:" ||
          (resolved.protocol === "http:" && isLocalHost())
        ) {
          return resolved;
        }
        return null;
      }
      const parsed = new URL(trimmed);
      if (parsed.protocol === "https:") return parsed;
      return null;
    } catch (_) {
      return null;
    }
  }

  function hasValidString(value) {
    return (
      typeof value === "string" &&
      Boolean(value.trim()) &&
      !value.trim().startsWith("PASTE_")
    );
  }

  const emulatorConfig =
    isLocalHost() &&
    config.emulator &&
    typeof config.emulator === "object" &&
    config.emulator.enabled === true &&
    typeof config.emulator.authUrl === "string" &&
    config.emulator.authUrl.startsWith("http://127.0.0.1:") &&
    typeof config.emulator.firestoreHost === "string" &&
    (config.emulator.firestoreHost === "127.0.0.1" ||
      config.emulator.firestoreHost === "localhost") &&
    Number.isInteger(config.emulator.firestorePort) &&
    config.emulator.firestorePort > 0
      ? config.emulator
      : null;

  const privacyUrl = resolvePrivacyUrl(config.privacyUrl);
  const hasValidFirebase = FIREBASE_KEYS.every((key) =>
    hasValidString(config.firebase && config.firebase[key])
  );
  const hasAppCheckOrEmulator =
    Boolean(emulatorConfig) || hasValidString(config.recaptchaSiteKey);

  const ready = Boolean(
    config.enabled === true &&
      privacyUrl &&
      hasValidFirebase &&
      hasAppCheckOrEmulator
  );

  const ga4MeasurementId =
    !emulatorConfig &&
    typeof config.ga4MeasurementId === "string" &&
    GA4_ID_REGEX.test(config.ga4MeasurementId.trim())
      ? config.ga4MeasurementId.trim()
      : "";

  function initAnalytics() {
    if (!ga4MeasurementId) return;
    window.dataLayer = Array.isArray(window.dataLayer) ? window.dataLayer : [];
    if (typeof window.gtag !== "function") {
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
    }
    window.gtag("js", new Date());
    window.gtag("config", ga4MeasurementId, {
      send_page_view: true,
      anonymize_ip: true
    });
    if (
      typeof document.createElement === "function" &&
      document.head &&
      typeof document.head.appendChild === "function"
    ) {
      const existing =
        typeof document.querySelector === "function" &&
        document.querySelector(`script[src*="googletagmanager.com/gtag/js?id=${ga4MeasurementId}"]`);
      if (!existing) {
        const tag = document.createElement("script");
        tag.async = true;
        tag.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4MeasurementId)}`;
        document.head.appendChild(tag);
      }
    }
  }

  function trackAnalyticsEvent(eventName, extra = {}) {
    if (!ga4MeasurementId || typeof window.gtag !== "function") return;
    const payload = {};
    for (const key of UTM_KEYS) {
      if (utmParams[key]) payload[key] = utmParams[key];
    }
    for (const [key, val] of Object.entries(extra || {})) {
      // Never send email or any PII fields to analytics.
      if (key === "email" || key === "uid" || key === "user_id") continue;
      if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
        payload[key] = val;
      }
    }
    window.gtag("event", eventName, payload);
  }

  initAnalytics();

  if (typeof document.querySelectorAll === "function") {
    const ctaNodes = document.querySelectorAll("[data-cta-location]");
    ctaNodes.forEach((node) => {
      if (node && typeof node.addEventListener === "function") {
        node.addEventListener("click", () => {
          const loc =
            typeof node.getAttribute === "function"
              ? node.getAttribute("data-cta-location") || "unknown"
              : "unknown";
          trackAnalyticsEvent("cta_click", { cta_location: loc });
        });
      }
    });
  }

  if (privacy && privacyUrl) {
    privacy.href = privacyUrl.href;
    privacy.hidden = false;
  }

  function setStatus(text, tone = "neutral") {
    status.textContent = text;
    status.classList.toggle("text-amber-300", tone === "error");
    status.classList.toggle("text-teal-300", tone === "success");
    status.classList.toggle("text-slate-400", tone === "neutral");
  }

  function withTimeout(promise, ms) {
    if (typeof setTimeout !== "function") return promise;
    let timerId;
    const timeout = new Promise((_, reject) => {
      timerId = setTimeout(() => {
        const err = new Error("Request timed out.");
        err.code = "timeout";
        reject(err);
      }, ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timerId));
  }

  async function loadService() {
    // Lazy-load only after live collection is explicitly enabled.
    // Reset cached promise on failure so transient network errors can be retried.
    if (!servicePromise) {
      servicePromise = (async () => {
        const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
        const loaders = [
          import(`${base}/firebase-app.js`),
          import(`${base}/firebase-auth.js`),
          import(`${base}/firebase-firestore.js`)
        ];
        if (!emulatorConfig) {
          loaders.push(import(`${base}/firebase-app-check.js`));
        }
        const [app, auth, db, appCheck] = await Promise.all(loaders);
        const instance =
          app.getApps().find((a) => a.name === "lucida-waitlist") ||
          app.initializeApp(config.firebase, "lucida-waitlist");

        if (!emulatorConfig && appCheck && !appCheckInitialized) {
          appCheck.initializeAppCheck(instance, {
            provider: new appCheck.ReCaptchaV3Provider(
              config.recaptchaSiteKey.trim()
            ),
            isTokenAutoRefreshEnabled: true
          });
          appCheckInitialized = true;
        }

        const authentication = auth.getAuth(instance);
        const store = db.getFirestore(instance);

        if (emulatorConfig && !emulatorsConnected) {
          auth.connectAuthEmulator(authentication, emulatorConfig.authUrl, {
            disableWarnings: true
          });
          db.connectFirestoreEmulator(
            store,
            emulatorConfig.firestoreHost,
            emulatorConfig.firestorePort
          );
          emulatorsConnected = true;
        }

        return { auth, db, authentication, store };
      })().catch((err) => {
        servicePromise = null;
        throw err;
      });
    }
    return servicePromise;
  }

  function setEmailInvalid(invalid) {
    if (invalid) {
      if (typeof email.setAttribute === "function") {
        email.setAttribute("aria-invalid", "true");
      }
    } else if (typeof email.removeAttribute === "function") {
      email.removeAttribute("aria-invalid");
    }
  }

  if (typeof email.addEventListener === "function") {
    email.addEventListener("input", () => setEmailInvalid(false));
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || submitted) return;

    // Silent bot honeypot check (never writes to Firebase).
    if (honeypot && typeof honeypot.value === "string" && honeypot.value.trim()) {
      form.reset();
      setStatus("Preview only: no email has been collected or saved.", "neutral");
      return;
    }

    const address = email.value.trim().toLowerCase();
    email.value = address;

    if (
      !address ||
      address.length < 5 ||
      address.length > 254 ||
      !email.checkValidity() ||
      !EMAIL_REGEX.test(address)
    ) {
      setEmailInvalid(true);
      setStatus("Please enter a valid email address.", "error");
      email.focus();
      return;
    }

    setEmailInvalid(false);

    if (!consent.checked) {
      setStatus(
        "Please confirm that we may contact you about the beta.",
        "error"
      );
      consent.focus();
      return;
    }

    if (!ready) {
      setStatus("Preview only: no email has been collected or saved.", "neutral");
      form.reset();
      return;
    }

    busy = true;
    fields.disabled = true;
    submit.textContent = "Joining…";
    setStatus("Submitting your request…", "neutral");

    try {
      const svc = await withTimeout(loadService(), SUBMIT_TIMEOUT_MS);
      if (typeof svc.authentication.authStateReady === "function") {
        await withTimeout(svc.authentication.authStateReady(), SUBMIT_TIMEOUT_MS);
      }
      const user =
        svc.authentication.currentUser ||
        (
          await withTimeout(
            svc.auth.signInAnonymously(svc.authentication),
            SUBMIT_TIMEOUT_MS
          )
        ).user;

      if (!user || !user.isAnonymous || !user.uid) {
        throw new Error("Unexpected authentication state.");
      }

      // Single create per anonymous UID enforced by Firestore Security Rules.
      const waitlistPayload = {
        email: address,
        consent: true,
        consentVersion: CONSENT_VERSION,
        createdAt: svc.db.serverTimestamp()
      };
      for (const key of UTM_KEYS) {
        if (utmParams[key]) waitlistPayload[key] = utmParams[key];
      }

      await withTimeout(
        svc.db.setDoc(svc.db.doc(svc.store, "waitlist", user.uid), waitlistPayload),
        SUBMIT_TIMEOUT_MS
      );

      // Save email locally on this browser to streamline 1-click magic-link entry from the welcome email.
      try {
        if (window.localStorage && typeof window.localStorage.setItem === "function") {
          window.localStorage.setItem("lucida_magic_email_v1", address);
        }
      } catch (_) {}

      trackAnalyticsEvent("waitlist_submit_success", {
        consent_version: CONSENT_VERSION
      });

      submitted = true;
      form.reset();
      submit.textContent = "You're on the list";
      setStatus(
        "Thank you. We’ll email you when beta invitations become available.",
        "success"
      );
    } catch (err) {
      // Never log PII or expose raw provider error strings in the UI.
      if (err && err.code === "timeout") {
        setStatus(
          "The request timed out. Please check your connection and try again.",
          "error"
        );
      } else {
        setStatus(
          "We couldn’t confirm your signup. If you've already joined, you do not need to resubmit. Please try again later if needed.",
          "error"
        );
      }
      submit.textContent = DEFAULT_SUBMIT_LABEL;
    } finally {
      busy = false;
      fields.disabled = submitted;
    }
  });

  fields.disabled = false;
  setStatus(
    ready
      ? "We’ll use your email only to contact you about the beta."
      : "Preview only · signup is not active; no email is collected.",
    "neutral"
  );
})();
