import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from "@firebase/rules-unit-testing";
import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  serverTimestamp,
  Timestamp
} from "firebase/firestore";
import { initializeApp, deleteApp } from "firebase/app";
import { getAuth, connectAuthEmulator, signInAnonymously } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ID = "demo-lucida-waitlist";
const rulesPath = path.resolve(__dirname, "..", "firestore.rules");
const rules = fs.readFileSync(rulesPath, "utf8");

const testEnv = await initializeTestEnvironment({
  projectId: PROJECT_ID,
  firestore: {
    host: "127.0.0.1",
    port: 8080,
    rules
  }
});

const validPayload = (email = "synthetic.user@example.invalid") => ({
  email,
  consent: true,
  consentVersion: "beta-invite-v1",
  createdAt: serverTimestamp()
});

try {
  await testEnv.clearFirestore();

  // 1. ALLOW: Anonymous user creating own waitlist/{uid} document with valid payload
  {
    const anonDb = testEnv
      .authenticatedContext("anon-1", {
        firebase: { sign_in_provider: "anonymous" }
      })
      .firestore();

    await assertSucceeds(setDoc(doc(anonDb, "waitlist", "anon-1"), validPayload()));

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), "waitlist", "anon-1"));
      assert.equal(snap.exists(), true);
      const data = snap.data();
      assert.equal(data.email, "synthetic.user@example.invalid");
      assert.equal(data.consent, true);
      assert.equal(data.consentVersion, "beta-invite-v1");
      assert(data.createdAt, "createdAt server timestamp should be populated");
    });

    // 2. DENY: Read own doc, list collection, update/duplicate create, delete own doc
    await assertFails(getDoc(doc(anonDb, "waitlist", "anon-1")));
    await assertFails(getDocs(collection(anonDb, "waitlist")));
    await assertFails(setDoc(doc(anonDb, "waitlist", "anon-1"), validPayload("second@example.invalid")));
    await assertFails(updateDoc(doc(anonDb, "waitlist", "anon-1"), { email: "changed@example.invalid" }));
    await assertFails(deleteDoc(doc(anonDb, "waitlist", "anon-1")));
  }

  // 3. DENY: Unauthenticated create & read
  {
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(unauthDb, "waitlist", "unauth-1"), validPayload()));
    await assertFails(getDoc(doc(unauthDb, "waitlist", "anon-1")));
    await assertFails(getDocs(collection(unauthDb, "waitlist")));
  }

  // 4. DENY: Non-anonymous auth provider (password / google.com)
  {
    const passwordDb = testEnv
      .authenticatedContext("pwd-1", {
        firebase: { sign_in_provider: "password" }
      })
      .firestore();
    await assertFails(setDoc(doc(passwordDb, "waitlist", "pwd-1"), validPayload()));

    const googleDb = testEnv
      .authenticatedContext("google-1", {
        firebase: { sign_in_provider: "google.com" }
      })
      .firestore();
    await assertFails(setDoc(doc(googleDb, "waitlist", "google-1"), validPayload()));
  }

  // 5. DENY: Anonymous user writing to another UID's document
  {
    const anonDb = testEnv
      .authenticatedContext("anon-2", {
        firebase: { sign_in_provider: "anonymous" }
      })
      .firestore();
    await assertFails(setDoc(doc(anonDb, "waitlist", "other-uid"), validPayload()));
  }

  // 6. DENY: Invalid email, uppercase, length, consent, version, timestamp, extra fields
  {
    const anonDb = testEnv
      .authenticatedContext("anon-3", {
        firebase: { sign_in_provider: "anonymous" }
      })
      .firestore();

    const invalidCases = [
      { ...validPayload(), email: "Upper@Example.invalid" },
      { ...validPayload(), email: "bad email@example.invalid" },
      { ...validPayload(), email: "tab\t@example.invalid" },
      { ...validPayload(), email: "no-tld@localhost" },
      { ...validPayload(), email: "a@b." },
      { ...validPayload(), email: `${"a".repeat(245)}@example.com` },
      { ...validPayload(), consent: false },
      { ...validPayload(), consentVersion: "wrong-v2" },
      { ...validPayload(), createdAt: Timestamp.fromMillis(Date.now() - 10000) },
      { ...validPayload(), healthData: "sensitive" },
      { email: "missing@example.invalid", consent: true, createdAt: serverTimestamp() }
    ];

    for (const payload of invalidCases) {
      await assertFails(setDoc(doc(anonDb, "waitlist", "anon-3"), payload));
    }
  }

  // 7. DENY: Any other collection path (default deny)
  {
    const anonDb = testEnv
      .authenticatedContext("anon-4", {
        firebase: { sign_in_provider: "anonymous" }
      })
      .firestore();
    await assertFails(setDoc(doc(anonDb, "users", "anon-4"), { hello: "world" }));
    await assertFails(getDoc(doc(anonDb, "users", "anon-4")));
  }

  // 8. LIVE EMULATOR E2E: Real Firebase Auth signInAnonymously() -> Firestore setDoc()
  {
    const app = initializeApp(
      { apiKey: "demo-api-key", authDomain: "demo-lucida-waitlist.firebaseapp.com", projectId: PROJECT_ID, appId: "1:1:web:demo" },
      "lucida-e2e-live-emulator"
    );
    const auth = getAuth(app);
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    const db = getFirestore(app);
    connectFirestoreEmulator(db, "127.0.0.1", 8080);

    const cred = await signInAnonymously(auth);
    assert.equal(cred.user.isAnonymous, true);
    const uid = cred.user.uid;

    await assertSucceeds(
      setDoc(doc(db, "waitlist", uid), validPayload("real.emulator.e2e@example.invalid"))
    );
    await assertFails(
      setDoc(doc(db, "waitlist", uid), validPayload("duplicate.attempt@example.invalid"))
    );
    await assertFails(getDoc(doc(db, "waitlist", uid)));

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), "waitlist", uid));
      assert.equal(snap.exists(), true);
      assert.equal(snap.data().email, "real.emulator.e2e@example.invalid");
    });

    await deleteApp(app);
  }

  console.log("ALL REAL FIRESTORE SECURITY RULES & AUTH EMULATOR E2E TESTS PASSED (1-8).");
} finally {
  await testEnv.cleanup();
}
