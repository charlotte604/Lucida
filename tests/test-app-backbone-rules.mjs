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
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  serverTimestamp
} from "firebase/firestore";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ID = "demo-lucida-app-backbone";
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

try {
  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const adminDb = ctx.firestore();
    await setDoc(doc(adminDb, "beta_testers", "beta1@example.invalid"), { enabled: true, cohort: "cohort-1" });
    await setDoc(doc(adminDb, "beta_testers", "beta2@example.invalid"), { enabled: true, cohort: "cohort-1" });
    await setDoc(doc(adminDb, "beta_testers", "revoked@example.invalid"), { enabled: false, cohort: "cohort-1" });
  });

  const beta1Db = testEnv.authenticatedContext("uid-beta1", {
    email: "beta1@example.invalid",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();

  const beta2Db = testEnv.authenticatedContext("uid-beta2", {
    email: "beta2@example.invalid",
    email_verified: true,
    firebase: { sign_in_provider: "password" }
  }).firestore();

  const unverifiedSpoofDb = testEnv.authenticatedContext("uid-spoof", {
    email: "beta1@example.invalid",
    email_verified: false,
    firebase: { sign_in_provider: "password" }
  }).firestore();

  const outsiderDb = testEnv.authenticatedContext("uid-outsider", {
    email: "outsider@example.invalid",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();

  const revokedDb = testEnv.authenticatedContext("uid-revoked", {
    email: "revoked@example.invalid",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();

  const anonDb = testEnv.authenticatedContext("uid-anon", {
    firebase: { sign_in_provider: "anonymous" }
  }).firestore();

  await assertSucceeds(setDoc(doc(anonDb, "waitlist", "uid-anon"), {
    email: "waitlist.user@example.invalid",
    consent: true,
    consentVersion: "beta-invite-v1",
    createdAt: serverTimestamp()
  }));
  await assertFails(getDoc(doc(anonDb, "beta_testers", "beta1@example.invalid")));
  await assertFails(setDoc(doc(anonDb, "User", "uid-anon"), { lang: "ko" }));

  await assertSucceeds(getDoc(doc(beta1Db, "beta_testers", "beta1@example.invalid")));
  await assertFails(getDoc(doc(beta1Db, "beta_testers", "beta2@example.invalid")));
  await assertFails(getDocs(collection(beta1Db, "beta_testers")));
  await assertFails(setDoc(doc(beta1Db, "beta_testers", "self@example.invalid"), { enabled: true }));
  await assertFails(getDoc(doc(unverifiedSpoofDb, "beta_testers", "beta1@example.invalid")));

  for (const blockedDb of [outsiderDb, revokedDb, unverifiedSpoofDb]) {
    await assertFails(setDoc(doc(blockedDb, "User", "uid-beta1"), { lang: "ko" }));
    await assertFails(setDoc(doc(blockedDb, "User", "uid-outsider"), { lang: "ko" }));
    await assertFails(addDoc(collection(blockedDb, "Journal_entries"), {
      uid: "uid-outsider",
      user_ref: doc(blockedDb, "User", "uid-outsider"),
      emotion_scale: 4,
      action_tags: ["Nature"],
      entry_time: serverTimestamp()
    }));
  }

  await assertSucceeds(setDoc(doc(beta1Db, "User", "uid-beta1"), {
    email: "beta1@example.invalid",
    lang: "ko",
    birth_date: "1994-05-15",
    reminder_time: "22:00",
    push_enabled: true,
    health_sync: true,
    cal_sync: true,
    confirmed_patterns: [{ id: "Nature", tag: "Nature", text: "Walk helps" }],
    rejected_patterns: [],
    obs_feedback: { match: true },
    day20_feedback_submitted: false,
    day20_accuracy: null,
    updated_at: serverTimestamp()
  }, { merge: true }));

  const profileSnap = await assertSucceeds(getDoc(doc(beta1Db, "User", "uid-beta1")));
  assert.equal(profileSnap.data().birth_date, "1994-05-15");
  assert.equal(profileSnap.data().confirmed_patterns.length, 1);

  const entryRef = await assertSucceeds(addDoc(collection(beta1Db, "Journal_entries"), {
    uid: "uid-beta1",
    user_ref: doc(beta1Db, "User", "uid-beta1"),
    date_iso: "2027-01-01",
    emotion_scale: 4,
    drain_tags: ["Heavy meetings"],
    recovery_tags: ["Nature"],
    action_tags: ["Heavy meetings", "Nature"],
    no_recovery_today: false,
    short_comment: "Walked 5 mins before presentation",
    sleep_hours: 7.2,
    meetings: 3,
    entry_time: serverTimestamp()
  }));

  const ownEntries = await assertSucceeds(
    getDocs(query(collection(beta1Db, "Journal_entries"), where("uid", "==", "uid-beta1")))
  );
  assert.equal(ownEntries.size, 1);
  assert.deepEqual(ownEntries.docs[0].data().drain_tags, ["Heavy meetings"]);
  assert.deepEqual(ownEntries.docs[0].data().recovery_tags, ["Nature"]);

  await assertFails(addDoc(collection(beta1Db, "Journal_entries"), {
    uid: "uid-beta1",
    user_ref: doc(beta1Db, "User", "uid-beta1"),
    emotion_scale: 99,
    entry_time: serverTimestamp()
  }));

  const eventTypes = [
    "daily_observation_feedback",
    "pattern_verification",
    "intervention_action",
    "day15_master_feedback"
  ];
  const eventRefs = [];
  for (const ev of eventTypes) {
    const ref = await assertSucceeds(addDoc(collection(beta1Db, ev), {
      event_type: ev,
      user_id: "uid-beta1",
      day_number: 5,
      timestamp: new Date().toISOString(),
      server_timestamp: serverTimestamp()
    }));
    eventRefs.push({ ev, ref });
    await assertFails(updateDoc(ref, { day_number: 99 }));
  }

  await assertFails(getDoc(doc(beta2Db, "User", "uid-beta1")));
  await assertFails(setDoc(doc(beta2Db, "User", "uid-beta1"), { lang: "en" }));
  await assertFails(getDoc(doc(beta2Db, "Journal_entries", entryRef.id)));
  await assertFails(getDocs(query(collection(beta2Db, "Journal_entries"), where("uid", "==", "uid-beta1"))));
  await assertFails(deleteDoc(doc(beta2Db, "Journal_entries", entryRef.id)));
  await assertFails(getDoc(doc(beta2Db, eventRefs[0].ev, eventRefs[0].ref.id)));
  await assertFails(addDoc(collection(beta2Db, "intervention_action"), {
    event_type: "intervention_action",
    user_id: "uid-beta1",
    server_timestamp: serverTimestamp()
  }));

  await assertSucceeds(deleteDoc(doc(beta1Db, "Journal_entries", entryRef.id)));

  console.log("ALL APP BACKBONE + BETA ALLOWLIST + WAITLIST MERGED RULES TESTS PASSED (1-5).");
} finally {
  await testEnv.cleanup();
}
