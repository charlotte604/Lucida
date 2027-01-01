# Lucida Beta App (`app.html`) — Firebase Backbone & Invite-Only Setup

> **Current Status:** Live invite-only beta on `lucida-a1beb` (`app-config.js` `enabled: true`, `betaOnly: true`). Only verified emails listed in `beta_testers/{lowercased_email}` with `enabled: true` can access `app.html` data.

## Firestore Data Backbone Schema (`lucida-a1beb`)

| Collection | Access Rule | Purpose / Stored Fields |
|---|---|---|
| `waitlist/{uid}` | Anonymous create-only (1 per UID), no client read/update/delete | Public early-access waitlist from `index.html` (`email`, `consent`, `consentVersion`, `createdAt`) |
| `beta_testers/{email}` | Admin-managed only; verified signed-in user may `get` own email doc only | Invite-only gate (`enabled: true`, `cohort: "cohort-1"`, `invitedAt`) |
| `User/{uid}` | Approved beta tester, `auth.uid == uid` only | Full user profile, preferences & synced state (`email`, `lang`, `birth_date`, `reminder_time`, `push_enabled`, `health_sync`, `cal_sync`, `confirmed_patterns`, `rejected_patterns`, `obs_feedback`, `day20_feedback_submitted`, `day20_accuracy`, `created_at`, `updated_at`) |
| `Journal_entries/{docId}` | Approved beta tester, `uid == auth.uid` only | Daily check-ins (`uid`, `user_ref`, `date_iso`, `emotion_scale`, `drain_tags`, `recovery_tags`, `action_tags`, `no_recovery_today`, `short_comment`, `sleep_hours`, `meetings`, `entry_time`) |
| `daily_observation_feedback/{docId}` | Approved beta tester, `user_id == auth.uid`, append-only (no update) | Day 1–4 observation feedback events |
| `pattern_verification/{docId}` | Approved beta tester, `user_id == auth.uid`, append-only (no update) | Pattern confirm / dismiss events |
| `intervention_action/{docId}` | Approved beta tester, `user_id == auth.uid`, append-only (no update) | Suggested action accept / alternative events |
| `day15_master_feedback/{docId}` | Approved beta tester, `user_id == auth.uid`, append-only (no update) | Day 15 Personal Operating Manual feedback |

## How to Invite or Revoke a Beta Tester

1. Open **Firebase Console → Firestore Database** (`lucida-a1beb`).
2. Open collection `beta_testers` (create it on first invite).
3. Add a document whose **Document ID** is the tester's **lowercased email** (e.g. `tester@example.com`) with fields:
   - `enabled`: `true` (boolean)
   - `cohort`: `"cohort-1"` (string)
4. To revoke access immediately, change `enabled` to `false` or delete the document.

## Activation Checklist (After Founder Approval)

1. *(Optional for Google Sign-In)* Enable **Google** provider under Firebase Console → **Authentication → Sign-in method** (Email/Password is already enabled).
2. Add your own test email and approved beta tester emails under `beta_testers/{lowercased_email}`.
3. Deploy merged `firestore.rules` & `firestore.indexes.json` (`firebase deploy --only firestore --project lucida-a1beb`).
4. Flip `enabled: true` in `app-config.js` and merge `feat/app-firebase-backbone` to `main`.
