# Lucida Beta Waitlist — Firebase Spark Setup & Approval Checklist

> **Current Status:** Live on Firebase Spark project `lucida-a1beb` (`enabled: true`). Firestore rules deployed (`waitlist/{uid}` create-only, default-deny all other paths), FlutterFlow IAM access removed, and `lucida.clarionlab.ai` authorized.

## Architecture (Firebase Spark Free Tier)

- **Hosting:** Existing GitHub Pages (`lucida.clarionlab.ai` via `CNAME`).
- **Database:** Cloud Firestore (`waitlist/{uid}` collection) — Spark free tier (1 GiB storage, 20K writes/day).
- **Auth:** Firebase Anonymous Authentication — Spark free tier, generates per-session UID so Firestore Security Rules enforce **create-only, once per session**.
- **Abuse Protection:** Firebase App Check with **reCAPTCHA v3** + client-side honeypot field.
- **Privacy Minimization:** Stores only `{ email, consent: true, consentVersion: "beta-invite-v1", createdAt: serverTimestamp() }`. Zero health/journal data, zero client read/list/update/delete access, zero Admin SDK or secrets in the repository.

## Activation Steps (Proceed ONLY After Founder Approval)

1. **Confirm Firebase Spark Project**
   - Create a dedicated Firebase project on the **Spark (No-cost)** plan (recommended to isolate beta waitlist data from future app data), or verify existing rules before sharing a project.
2. **Enable Required Services in Firebase Console**
   - **Authentication → Sign-in method:** Enable **Anonymous**.
   - **Firestore Database:** Create database (Production mode).
   - **Project Settings → Your apps:** Register a Web App and copy the 4 public fields (`apiKey`, `authDomain`, `projectId`, `appId`).
   - **App Check:** Register the web app with **reCAPTCHA v3** for `lucida.clarionlab.ai` and obtain the public `recaptchaSiteKey`. Enforce App Check on Cloud Firestore once verified.
3. **Deploy Firestore Security Rules**
   - Review `firestore.rules` (if sharing a project, merge only the `match /waitlist/{uid}` block without overwriting existing rules).
   - Deploy rules via Firebase CLI (`firebase deploy --only firestore:rules --project <PROJECT_ID>`).
4. **Finalize Privacy Notice**
   - Replace `[CONTACT_EMAIL_PENDING_APPROVAL]` and remove the draft banner in `privacy.html` after Charlotte approves the copy and retention/contact details.
5. **Enable Live Collection**
   - Update `waitlist-config.js` with the 4 public Firebase web-app values, `recaptchaSiteKey`, and `enabled: true` (`emulator: null`).
   - Merge/push to `charlotte604/Lucida` `main` to publish via GitHub Pages.
6. **Post-Publish Smoke Check**
   - Submit one synthetic test email (`test+smoke@clarionlab.ai`), verify it appears in Firebase Console → Firestore → `waitlist`, verify public read/list is denied, then delete the synthetic record.
