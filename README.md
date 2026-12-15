# SmartTraffic — Smart Traffic Violation & Road Safety Management System

A React + Vite + Tailwind CSS + Firebase (Authentication & Cloud Firestore) academic smart city traffic management platform supporting Citizens, Traffic Officers, and Administrators.

## Environment Variables Setup

Create a local `.env.local` file (already ignored by Git via `.gitignore` — never commit `.env` or `.env.local`), or configure the variables below in **Vercel Project Settings -> Environment Variables**:

### 1. Firebase Web Configuration (Client-side)
```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
```
> Note: Firebase Cloud Storage is intentionally unused to remain compatible with the Firebase Spark (Free) plan.

### 2. Mappls Web Maps JS SDK v3.0 (Traffic Hotspot Map)
```env
VITE_MAPPLS_API_KEY=your_mappls_maps_sdk_key
VITE_MAPPLS_ENABLE_TRAFFIC=false
```
- Generate a Web Maps JS v3.0 key from the [Mappls Console](https://auth.mappls.com/console).
- Because `VITE_MAPPLS_API_KEY` is used by the browser SDK (`https://apis.mappls.com/advancedmaps/api/<key>/map_sdk?v=3.0&layer=vector`), restrict allowed HTTP referrers / domains (your localhost and Vercel domains) inside the Mappls Console.
- Keep `VITE_MAPPLS_ENABLE_TRAFFIC=false` unless your Mappls API plan explicitly includes live traffic layer access.
- If `VITE_MAPPLS_API_KEY` is absent or the SDK is unreachable, the Traffic Hotspot section gracefully falls back to a coordinate plot of recorded Firestore coordinates without fabricating locations.

### 3. Plate Recognizer Snapshot Cloud API (Serverless ANPR Proxy)
```env
PLATE_RECOGNIZER_API_TOKEN=your_server_side_plate_recognizer_token
```
- **Security Requirement:** Keep `PLATE_RECOGNIZER_API_TOKEN` strictly server-side (never prefix it with `VITE_`).
- The React frontend uploads vehicle snapshots (`JPG`/`PNG`/`WEBP`, max 3 MB) to `/api/anpr-scan`, a Vercel Serverless Function (`api/anpr-scan.js`) that forwards `multipart/form-data` (`upload`) to `https://api.platerecognizer.com/v1/plate-reader/` with `Authorization: Token <token>`.
- Locally, `vite.config.js` exposes the same `/api/anpr-scan` handler during `npm run dev` (`vite`).
- Extracted plates, confidence scores, and vehicle metadata assist officer verification and vehicle registry lookup only — **E-Challans are never automatically issued from recognition results**.

### 4. Firebase Admin SDK (Privileged Employee Onboarding & RBAC Backend)
```env
# Server-side ONLY (do NOT prefix with VITE_)
FIREBASE_SERVICE_ACCOUNT_JSON=
# Or provide split credentials:
# FIREBASE_PROJECT_ID=
# FIREBASE_CLIENT_EMAIL=
# FIREBASE_PRIVATE_KEY=
```
- Used strictly by `/api/admin-staff` (`api/admin-staff.js` + `api/_firebaseAdmin.js`) to create Firebase Auth employee accounts without storing plaintext passwords in Firestore, set 5-role RBAC custom claims (`super_admin`, `admin`, `department_manager`, `senior_officer`, `traffic_police_officer`), generate password setup links (`generatePasswordResetLink`), and disable/revoke tokens on account suspension or removal.

## Local Development & Verification

```bash
npm install
npm run dev
npm run lint
npm test
npm run test:rules
npm run build
```


## Step 6: Real-Time Emergency Notifications, Sound Alerts & Automatic Escalation

- **Real-Time Notification Center**: Role-scoped Firestore `onSnapshot` listeners (`PersistentNotificationCenter`) in Admin, Senior Officer, Officer, and Citizen dashboards with unread badges, type/priority filters, Mark as Read, Mark All as Read, and Acknowledge actions.
- **Sound Alerts**: Local Web Audio API tone generator (`src/utils/soundAlertEngine.js`) requiring an explicit user click (`Enable Emergency Sound`) to unlock browser audio, with Sound On/Off, volume control, and alert acknowledgment deduplication.
- **Browser & Web Push Alerts**: Foreground Browser Notification API + optional FCM Web Push (`/firebase-messaging-sw.js`). Set `VITE_FIREBASE_VAPID_KEY` (public VAPID key from Firebase Console -> Cloud Messaging) to enable background push token registration.
- **Automatic Escalation**: Configurable project escalation policy (`users/admin/escalationPolicies/default`) and trusted backend processor (`POST /api/escalations-process`) using Firestore transactions and idempotency keys (`ESC-${incidentId}-L${level}`). Free GitHub Actions cron (`.github/workflows/escalation-cron.yml`) runs every 15 minutes when `APP_URL` and `CRON_SECRET` GitHub repository secrets are configured.
