const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const privacyHtml = fs.readFileSync(path.join(root, "privacy.html"), "utf8");
const configScript = fs.readFileSync(path.join(root, "waitlist-config.js"), "utf8");
const script = fs.readFileSync(path.join(root, "waitlist.js"), "utf8");
const rules = fs.readFileSync(path.join(root, "firestore.rules"), "utf8");
const cname = fs.readFileSync(path.join(root, "CNAME"), "utf8").trim();

// 1. Design preservation & static safety checks
assert.equal(cname, "lucida.clarionlab.ai");
assert(html.includes("Stop Guessing, Start Knowing"), "Hero title must remain intact");
assert(html.includes("Lucida, the Intelligence Layer you never knew"), "Hero subtitle must remain intact");
assert(html.includes("High-focus work ahead"), "Preview notification mockup must remain intact");
assert(html.includes("How it works"), "How it works section must remain intact");
assert(html.includes("Transform your self-awareness into actionable self-intelligence"), "Value statement must remain intact");
assert.equal((html.match(/href="#waitlist"/g) || []).length, 2, "Top nav and footer CTAs must link to #waitlist");
assert(!html.includes('href="./app.html"'), "Landing page must not route CTAs directly to app.html");
assert(html.includes('id="waitlist-fields" disabled'), "Fieldset must start disabled until JS initializes");
assert(html.includes('id="waitlist-hp"'), "Honeypot input must be present");
assert(html.includes('data-cta-location="nav"'), "Top nav CTA must include data-cta-location");
assert(html.includes('data-cta-location="footer"'), "Footer CTA must include data-cta-location");
assert(html.includes('data-cta-location="waitlist_form"'), "Form submit CTA must include data-cta-location");
assert(privacyHtml.includes("beta-invite-v1"), "Privacy notice must reference consent version");
assert(privacyHtml.includes("hello.lucida@clarionlab.ai"), "Privacy notice must include approved contact email");
assert(privacyHtml.includes("utm_source"), "Privacy notice must disclose UTM parameters");
assert(privacyHtml.includes("Google Analytics 4"), "Privacy notice must disclose GA4 analytics & cookies");
assert(!privacyHtml.includes("PENDING_APPROVAL"), "Privacy notice must not contain placeholder text");
assert(!privacyHtml.includes("Draft pending founder review"), "Privacy notice must not show draft banner");
assert(rules.includes("allow read, update, delete: if false;"), "Firestore rules must deny read/update/delete");
assert(rules.includes("isValidOptionalUtm('utm_source')"), "Firestore rules must validate optional utm_source");
assert(rules.includes("isValidOptionalUtm('utm_medium')"), "Firestore rules must validate optional utm_medium");
assert(rules.includes("isValidOptionalUtm('utm_campaign')"), "Firestore rules must validate optional utm_campaign");

// 2. Live production config verification (public Firebase web keys + reCAPTCHA site key, no emulator/placeholders)
const defaultWin = {};
vm.runInNewContext(configScript, { window: defaultWin, Object });
assert.equal(defaultWin.LUCIDA_WAITLIST.enabled, true, "Production config must have enabled: true");
assert.equal(defaultWin.LUCIDA_WAITLIST.firebase.projectId, "lucida-a1beb");
assert(defaultWin.LUCIDA_WAITLIST.firebase.apiKey && !defaultWin.LUCIDA_WAITLIST.firebase.apiKey.startsWith("PASTE_"));
assert(defaultWin.LUCIDA_WAITLIST.recaptchaSiteKey && !defaultWin.LUCIDA_WAITLIST.recaptchaSiteKey.startsWith("PASTE_"));
assert(/^G-[A-Z0-9]+$/i.test(defaultWin.LUCIDA_WAITLIST.ga4MeasurementId), "Production config must include valid GA4 measurementId");
assert.equal(defaultWin.LUCIDA_WAITLIST.privacyUrl, "./privacy.html");
assert.equal(defaultWin.LUCIDA_WAITLIST.emulator, null);
assert(Object.isFrozen(defaultWin.LUCIDA_WAITLIST));

function createFixture(options = {}) {
  const {
    config = {
      enabled: false,
      firebase: { apiKey: "test-key", authDomain: "test.firebaseapp.com", projectId: "test-proj", appId: "1:123:web:abc" },
      recaptchaSiteKey: "test-site-key",
      privacyUrl: "https://lucida.clarionlab.ai/privacy.html",
      emulator: null
    },
    location = { href: "https://lucida.clarionlab.ai/", hostname: "lucida.clarionlab.ai", origin: "https://lucida.clarionlab.ai" },
    sessionStore = {},
    failImportOnce = false,
    failWrite = false,
    hangWrite = false,
    nonAnonymousUser = false
  } = options;

  const nodes = {};
  const get = (id) =>
    (nodes[id] ||= {
      id,
      disabled: id === "waitlist-fields",
      checked: false,
      value: "",
      textContent: id === "waitlist-submit" ? "Get Early Access" : "",
      hidden: id === "waitlist-privacy",
      href: "",
      attrs: {},
      classes: new Set(),
      classList: {
        toggle(name, force) {
          if (force) nodes[id].classes.add(name);
          else nodes[id].classes.delete(name);
        }
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
      },
      removeAttribute(k) {
        delete this.attrs[k];
      },
      checkValidity() {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.value);
      },
      focus() {
        this.focused = true;
      },
      addEventListener(name, handler) {
        this.listeners ||= {};
        this.listeners[name] = handler;
      },
      reset() {
        get("waitlist-email").value = "";
        get("waitlist-consent").checked = false;
        get("waitlist-hp").value = "";
      }
    });

  const calls = [];
  const imports = [];
  const appCheckCalls = [];
  const emulatorCalls = [];
  let importFailed = false;

  const authentication = {
    currentUser: nonAnonymousUser ? { uid: "email-uid", isAnonymous: false } : null,
    authStateReady: async () => {}
  };

  const modules = {
    "firebase-app.js": {
      getApps: () => [],
      initializeApp: (cfg, name) => ({ cfg, name })
    },
    "firebase-auth.js": {
      getAuth: () => authentication,
      connectAuthEmulator: (authInst, url) => emulatorCalls.push({ type: "auth", url }),
      signInAnonymously: async () => {
        authentication.currentUser = { uid: "anon-uid-123", isAnonymous: true };
        return { user: authentication.currentUser };
      }
    },
    "firebase-firestore.js": {
      getFirestore: () => ({ kind: "store" }),
      connectFirestoreEmulator: (store, host, port) => emulatorCalls.push({ type: "firestore", host, port }),
      doc: (store, collection, id) => [collection, id],
      serverTimestamp: () => "SERVER_TIME",
      setDoc: async (ref, body) => {
        if (hangWrite) {
          return new Promise(() => {});
        }
        calls.push({ ref, body });
        if (failWrite) throw new Error("permission-denied");
      }
    },
    "firebase-app-check.js": {
      initializeAppCheck: (app, opts) => appCheckCalls.push({ app, opts }),
      ReCaptchaV3Provider: class {
        constructor(key) {
          this.key = key;
        }
      }
    }
  };

  const injectedScripts = [];
  const ctaNodes = ["nav", "waitlist_form", "footer"].map((loc) => ({
    location: loc,
    listeners: {},
    getAttribute(k) {
      return k === "data-cta-location" ? loc : null;
    },
    addEventListener(name, fn) {
      this.listeners[name] = fn;
    }
  }));

  const sessionStorageMock = {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(sessionStore, k) ? sessionStore[k] : null),
    setItem: (k, v) => {
      sessionStore[k] = String(v);
    }
  };

  const win = { LUCIDA_WAITLIST: config, location, sessionStorage: sessionStorageMock };
  const context = {
    document: {
      getElementById: get,
      querySelectorAll: (sel) => (sel === "[data-cta-location]" ? ctaNodes : []),
      querySelector: () => null,
      createElement: (tag) => ({ tagName: tag, async: false, src: "" }),
      head: { appendChild: (el) => injectedScripts.push(el) }
    },
    window: win,
    URL,
    setTimeout,
    clearTimeout,
    mockImport: async (url) => {
      imports.push(url);
      if (failImportOnce && !importFailed) {
        importFailed = true;
        throw new Error("CDN temporarily unavailable");
      }
      return modules[url.split("/").pop()];
    }
  };

  const patched = script
    .replace(/\bimport\(/g, "mockImport(")
    .replace("const SUBMIT_TIMEOUT_MS = 12000;", "const SUBMIT_TIMEOUT_MS = 80;");

  vm.runInNewContext(patched, context);

  const submit = () => get("waitlist-form").listeners.submit({ preventDefault() {} });
  const fill = (addr = "  TestUser+Beta@Example.INVALID  ") => {
    get("waitlist-email").value = addr;
    get("waitlist-consent").checked = true;
  };

  return { get, submit, fill, calls, imports, appCheckCalls, emulatorCalls, ctaNodes, injectedScripts, win, sessionStore };
}

(async () => {
  // Test A: Preview mode validation, normalization, honeypot, zero Firebase calls
  {
    const f = createFixture();
    assert.equal(f.get("waitlist-fields").disabled, false);
    assert.equal(f.get("waitlist-privacy").hidden, false);

    // Invalid email
    f.get("waitlist-email").value = "not-an-email";
    await f.submit();
    assert(f.get("waitlist-status").textContent.includes("valid email"));
    assert.equal(f.get("waitlist-email").attrs["aria-invalid"], "true");
    assert(f.get("waitlist-status").classes.has("text-amber-300"));

    // Missing consent
    f.get("waitlist-email").value = "User@Example.INVALID";
    await f.submit();
    assert(f.get("waitlist-status").textContent.includes("confirm"));
    assert.equal(f.get("waitlist-email").value, "user@example.invalid", "Email should be lowercased");
    assert.equal(f.get("waitlist-email").attrs["aria-invalid"], undefined);

    // Honeypot filled by bot
    f.fill();
    f.get("waitlist-hp").value = "https://spam.invalid";
    await f.submit();
    assert.equal(f.imports.length, 0);
    assert.equal(f.calls.length, 0);

    // Valid preview submit -> zero writes
    f.fill();
    await f.submit();
    assert(f.get("waitlist-status").textContent.includes("no email has been collected"));
    assert.equal(f.get("waitlist-email").value, "");
    assert.equal(f.imports.length, 0);
    assert.equal(f.calls.length, 0);
  }

  // Test B: Fail-closed security guardrails on invalid live configs
  {
    const badConfigs = [
      { enabled: true, firebase: { apiKey: "PASTE_KEY", authDomain: "a", projectId: "p", appId: "i" }, recaptchaSiteKey: "rk", privacyUrl: "https://lucida.clarionlab.ai/privacy.html" },
      { enabled: true, firebase: { apiKey: "k", authDomain: "a", projectId: "p", appId: "i" }, recaptchaSiteKey: "", privacyUrl: "https://lucida.clarionlab.ai/privacy.html" },
      { enabled: true, firebase: { apiKey: "k", authDomain: "a", projectId: "p", appId: "i" }, recaptchaSiteKey: "rk", privacyUrl: "http://example.com/privacy" },
      { enabled: true, firebase: { apiKey: "k", authDomain: "a", projectId: "p", appId: "i" }, recaptchaSiteKey: "rk", privacyUrl: "javascript:alert(1)" },
      { enabled: true, firebase: { apiKey: "k", authDomain: "a", projectId: "p", appId: "i" }, recaptchaSiteKey: "rk", privacyUrl: "//evil.example/privacy" },
      // Emulator config must be IGNORED on production hostname (never skips App Check!)
      { enabled: true, firebase: { apiKey: "k", authDomain: "a", projectId: "p", appId: "i" }, recaptchaSiteKey: "", privacyUrl: "./privacy.html", emulator: { enabled: true, authUrl: "http://127.0.0.1:9099", firestoreHost: "127.0.0.1", firestorePort: 8080 } }
    ];
    for (const cfg of badConfigs) {
      const f = createFixture({ config: cfg });
      f.fill();
      await f.submit();
      assert.equal(f.imports.length, 0, "Invalid config must never import Firebase");
      assert.equal(f.calls.length, 0, "Invalid config must never write");
    }
  }

  // Test C: Relative privacyUrl works on HTTPS production domain and live write succeeds
  {
    const f = createFixture({
      config: {
        enabled: true,
        consentVersion: "beta-invite-v1",
        firebase: { apiKey: "k", authDomain: "a.firebaseapp.com", projectId: "p", appId: "1:1:web:1" },
        recaptchaSiteKey: "site-key-123",
        privacyUrl: "./privacy.html",
        emulator: null
      }
    });
    assert.equal(f.get("waitlist-privacy").href, "https://lucida.clarionlab.ai/privacy.html");
    assert.equal(f.get("waitlist-privacy").hidden, false);

    f.fill("  MixedCase@Example.INVALID ");
    await f.submit();

    assert.equal(f.calls.length, 1);
    assert.deepEqual(Array.from(f.calls[0].ref), ["waitlist", "anon-uid-123"]);
    assert.deepEqual({ ...f.calls[0].body }, {
      email: "mixedcase@example.invalid",
      consent: true,
      consentVersion: "beta-invite-v1",
      createdAt: "SERVER_TIME"
    });
    assert.equal(f.appCheckCalls.length, 1);
    assert.equal(f.appCheckCalls[0].opts.provider.key, "site-key-123");
    assert.equal(f.emulatorCalls.length, 0);
    assert.equal(f.get("waitlist-submit").textContent, "You're on the list");
    assert(f.get("waitlist-status").classes.has("text-teal-300"));
    assert.equal(f.get("waitlist-fields").disabled, true);

    // Duplicate submission blocked
    f.fill();
    await f.submit();
    assert.equal(f.calls.length, 1);
  }

  // Test D: Transient SDK load error resets promise and allows retry
  {
    const f = createFixture({
      config: {
        enabled: true,
        firebase: { apiKey: "k", authDomain: "a", projectId: "p", appId: "i" },
        recaptchaSiteKey: "rk",
        privacyUrl: "https://lucida.clarionlab.ai/privacy.html"
      },
      failImportOnce: true
    });
    f.fill();
    await f.submit();
    assert.equal(f.calls.length, 0);
    assert.equal(f.get("waitlist-fields").disabled, false);
    assert.equal(f.get("waitlist-submit").textContent, "Get Early Access");

    // Second attempt succeeds
    await f.submit();
    assert.equal(f.calls.length, 1);
    assert.equal(f.get("waitlist-submit").textContent, "You're on the list");
  }

  // Test E: Firestore rejection & non-anonymous auth & timeout handling
  {
    const fFail = createFixture({
      config: {
        enabled: true,
        firebase: { apiKey: "k", authDomain: "a", projectId: "p", appId: "i" },
        recaptchaSiteKey: "rk",
        privacyUrl: "https://lucida.clarionlab.ai/privacy.html"
      },
      failWrite: true
    });
    fFail.fill();
    await fFail.submit();
    assert(fFail.get("waitlist-status").textContent.includes("couldn’t confirm"));
    assert(!fFail.get("waitlist-status").textContent.includes("permission-denied"));
    assert.equal(fFail.get("waitlist-fields").disabled, false);

    const fNonAnon = createFixture({
      config: {
        enabled: true,
        firebase: { apiKey: "k", authDomain: "a", projectId: "p", appId: "i" },
        recaptchaSiteKey: "rk",
        privacyUrl: "https://lucida.clarionlab.ai/privacy.html"
      },
      nonAnonymousUser: true
    });
    fNonAnon.fill();
    await fNonAnon.submit();
    assert.equal(fNonAnon.calls.length, 0);
    assert(fNonAnon.get("waitlist-status").textContent.includes("couldn’t confirm"));

    const fTimeout = createFixture({
      config: {
        enabled: true,
        firebase: { apiKey: "k", authDomain: "a", projectId: "p", appId: "i" },
        recaptchaSiteKey: "rk",
        privacyUrl: "https://lucida.clarionlab.ai/privacy.html"
      },
      hangWrite: true
    });
    fTimeout.fill();
    await fTimeout.submit();
    assert(fTimeout.get("waitlist-status").textContent.includes("timed out"));
    assert.equal(fTimeout.get("waitlist-fields").disabled, false);
  }

  // Test F: Localhost emulator mode connects Auth + Firestore emulators without App Check
  {
    const fEmu = createFixture({
      config: {
        enabled: true,
        firebase: { apiKey: "demo-key", authDomain: "demo-lucida.firebaseapp.com", projectId: "demo-lucida", appId: "1:1:web:demo" },
        recaptchaSiteKey: "",
        privacyUrl: "./privacy.html",
        emulator: {
          enabled: true,
          authUrl: "http://127.0.0.1:9099",
          firestoreHost: "127.0.0.1",
          firestorePort: 8080
        }
      },
      location: { href: "http://127.0.0.1:4173/", hostname: "127.0.0.1", origin: "http://127.0.0.1:4173" }
    });
    fEmu.fill();
    await fEmu.submit();
    assert.equal(fEmu.calls.length, 1);
    assert.equal(fEmu.appCheckCalls.length, 0);
    assert.equal(fEmu.emulatorCalls.length, 2);
  }

  // Test G: UTM capture, sessionStorage persistence, sanitization, and Firestore payload
  {
    const sharedSession = {};
    const liveCfg = {
      enabled: true,
      consentVersion: "beta-invite-v1",
      firebase: { apiKey: "k", authDomain: "a.firebaseapp.com", projectId: "p", appId: "1:1:web:1" },
      recaptchaSiteKey: "site-key-123",
      ga4MeasurementId: "G-JFXX8F1F1W",
      privacyUrl: "./privacy.html",
      emulator: null
    };

    const f1 = createFixture({
      config: liveCfg,
      sessionStore: sharedSession,
      location: {
        href: "https://lucida.clarionlab.ai/?utm_source=Instagram&utm_medium=Social&utm_campaign=early_access",
        hostname: "lucida.clarionlab.ai",
        origin: "https://lucida.clarionlab.ai"
      }
    });
    assert(sharedSession.lucida_waitlist_utm_v1, "UTM params should persist in sessionStorage");

    // Simulate subsequent navigation without query params (e.g. hash scroll / reload)
    const f2 = createFixture({
      config: liveCfg,
      sessionStore: sharedSession,
      location: {
        href: "https://lucida.clarionlab.ai/#waitlist",
        hostname: "lucida.clarionlab.ai",
        origin: "https://lucida.clarionlab.ai"
      }
    });
    f2.fill("  UTM.User@Example.INVALID ");
    await f2.submit();
    assert.equal(f2.calls.length, 1);
    assert.deepEqual({ ...f2.calls[0].body }, {
      email: "utm.user@example.invalid",
      consent: true,
      consentVersion: "beta-invite-v1",
      createdAt: "SERVER_TIME",
      utm_source: "instagram",
      utm_medium: "social",
      utm_campaign: "early_access"
    });

    // Malicious / invalid UTM characters are dropped instead of breaking Firestore rules
    const fBadUtm = createFixture({
      config: liveCfg,
      location: {
        href: "https://lucida.clarionlab.ai/?utm_source=<script>&utm_medium=social",
        hostname: "lucida.clarionlab.ai",
        origin: "https://lucida.clarionlab.ai"
      }
    });
    fBadUtm.fill("clean@example.invalid");
    await fBadUtm.submit();
    assert.equal(fBadUtm.calls[0].body.utm_source, undefined, "Invalid UTM value must be dropped");
    assert.equal(fBadUtm.calls[0].body.utm_medium, "social");
  }

  // Test H: GA4 events (page_view via config, cta_click with cta_location, waitlist_submit_success) with ZERO PII
  {
    const fGa = createFixture({
      config: {
        enabled: true,
        consentVersion: "beta-invite-v1",
        firebase: { apiKey: "k", authDomain: "a.firebaseapp.com", projectId: "p", appId: "1:1:web:1" },
        recaptchaSiteKey: "site-key-123",
        ga4MeasurementId: "G-JFXX8F1F1W",
        privacyUrl: "./privacy.html",
        emulator: null
      },
      location: {
        href: "https://lucida.clarionlab.ai/?utm_source=threads&utm_medium=social&utm_campaign=early_access",
        hostname: "lucida.clarionlab.ai",
        origin: "https://lucida.clarionlab.ai"
      }
    });

    assert.equal(fGa.injectedScripts.length, 1, "GA4 gtag.js script should be injected once");
    assert(fGa.injectedScripts[0].src.includes("G-JFXX8F1F1W"));

    const configEntry = fGa.win.dataLayer.find((args) => args[0] === "config" && args[1] === "G-JFXX8F1F1W");
    assert(configEntry && configEntry[2].send_page_view === true, "GA4 config must enable page_view");

    // Click nav CTA and footer CTA
    fGa.ctaNodes[0].listeners.click();
    fGa.ctaNodes[2].listeners.click();
    const ctaEvents = fGa.win.dataLayer.filter((args) => args[0] === "event" && args[1] === "cta_click");
    assert.equal(ctaEvents.length, 2);
    assert.equal(ctaEvents[0][2].cta_location, "nav");
    assert.equal(ctaEvents[0][2].utm_source, "threads");
    assert.equal(ctaEvents[1][2].cta_location, "footer");

    // Submit form -> waitlist_submit_success with ZERO email/PII
    fGa.fill("secret.pii@example.invalid");
    await fGa.submit();
    const submitEvent = fGa.win.dataLayer.find((args) => args[0] === "event" && args[1] === "waitlist_submit_success");
    assert(submitEvent, "waitlist_submit_success event must fire on successful submit");
    assert.equal(submitEvent[2].utm_source, "threads");
    assert.equal(submitEvent[2].utm_medium, "social");
    assert.equal(submitEvent[2].utm_campaign, "early_access");

    const serializedDataLayer = JSON.stringify(fGa.win.dataLayer);
    assert(!serializedDataLayer.includes("secret.pii@example.invalid"), "Email PII must NEVER appear in GA4 dataLayer");
    assert(!serializedDataLayer.includes("anon-uid-123"), "UID must NEVER appear in GA4 dataLayer");
  }

  console.log("ALL UNIT & GUARDRAIL TESTS PASSED (A-H).");
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
