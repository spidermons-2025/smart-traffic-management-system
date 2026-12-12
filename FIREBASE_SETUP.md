# Firebase Spark Setup Guide — Smart Traffic Violation & Road Safety Management System

This guide explains how to connect **Firebase Authentication** and **Cloud Firestore** on the **Firebase Spark (Free) plan** without enabling Blaze billing or Firebase Cloud Storage.

> **Important Security Note:** Never commit `.env.local` or private service-account credentials to source control. Web app config values (`VITE_FIREBASE_*`) identify your project on the client; real data protection is enforced by `firestore.rules`.

---

## 1. Create a Firebase Project (Spark Plan)
1. Open the [Firebase Console](https://console.firebase.google.com/).
2. Click **Add project**, enter your project name (for example, `smart-traffic-safety-academic`), and continue.
3. Keep the project on the **Spark (No-cost)** plan. Do **not** upgrade to Blaze or enable Cloud Storage / Cloud Functions.

## 2. Register the Web Application
1. In Project Overview, click the **Web (`</>`)** icon to register a web app.
2. Copy the `firebaseConfig` fields (`apiKey`, `authDomain`, `projectId`, `messagingSenderId`, `appId`).
3. You do **not** need `storageBucket` (Firebase Storage is intentionally disabled in this phase).

## 3. Enable Email/Password Authentication
1. In the left sidebar, go to **Build > Authentication > Get started**.
2. Open the **Sign-in method** tab.
3. Enable **Email/Password** (leave Passwordless/Email link disabled unless desired) and click **Save**.

## 4. Create the Cloud Firestore Database
1. Go to **Build > Firestore Database > Create database**.
2. Choose **Standard Edition** (included on the Spark plan).
3. Select a Firestore **location/region** close to your users (for example, `asia-south1` for India). *(Region cannot be changed after creation.)*
4. Start in **Production mode** so default-deny rules are active until you publish `firestore.rules`.

## 5. Configure Environment Variables
1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. Set `VITE_DATA_PROVIDER=firebase` and paste your Firebase Web App values into `.env.local`:
   ```env
   VITE_DATA_PROVIDER=firebase
   VITE_FIREBASE_API_KEY=your_api_key
   VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your_project_id
   VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
   VITE_FIREBASE_APP_ID=your_app_id
   VITE_ENABLE_DEMO_IMPORT=false
   ```
3. To switch back to local mock mode at any time, set `VITE_DATA_PROVIDER=mock`.

## 6. Provision the Initial Super Admin Account (Manual Trusted Setup)
Public self-registration creates **`citizen`** accounts only. Admin and Traffic Officer accounts must be provisioned manually by a trusted operator:

1. In **Authentication > Users**, click **Add user**, enter the Admin email & strong password, and create the user.
2. Copy the newly created **User UID**.
3. Go to **Firestore Database > Data**, click **Start collection**, and enter collection ID `users`.
4. Set **Document ID** to the exact copied **Firebase UID**.
5. Add these fields:
   - `uid` (string): `<copied_uid>`
   - `name` (string): `"Central Admin"`
   - `email` (string): `"admin@yourdomain.edu"`
   - `phone` (string): `"+91 98000 00001"`
   - `role` (string): `"admin"`
   - `accountStatus` (string): `"active"`
   - `assignedZone` (null): `null`
   - `address` (string): `""`
   - `emailVerified` (boolean): `true`
   - `createdAt` (timestamp): current time
   - `updatedAt` (timestamp): current time

## 7. Provision Traffic Officer Accounts Manually
Repeat the exact steps above for each Traffic Officer:
1. Create the Officer user in **Authentication > Users** and copy the **UID**.
2. Create `users/{uid}` in Firestore with:
   - `role` (string): `"officer"`
   - `accountStatus` (string): `"active"`
   - `assignedZone` (string): e.g. `"Zone A — MG Road & Central Corridor"`
   - `badgeNumber` (string): e.g. `"TRF-MTR-204"`
   - `shift` (string): `"Morning (07:00 – 15:00)"`

> Note: Existing Admins can update an Officer's `assignedZone`, `badgeNumber`, `shift`, and `accountStatus` in Firestore, while the `role` field remains immutable to client updates.

## 8. Publish Firestore Security Rules
1. Either open **Firestore Database > Rules** in Firebase Console and paste the contents of `firestore.rules`, then click **Publish**, OR use Firebase CLI:
   ```bash
   npx firebase-tools login
   npx firebase-tools use <your-project-id>
   npx firebase-tools deploy --only firestore:rules
   ```

## 9. Deploy Firestore Indexes
Deploy the composite indexes defined in `firestore.indexes.json`:
```bash
npx firebase-tools deploy --only firestore:indexes
```
*(Alternatively, running any compound query in dev logs a direct one-click Firebase Console index creation URL in the browser console.)*

## 10. Optional Development-Only Demo Seed Importer
- By default, `VITE_ENABLE_DEMO_IMPORT=false` and Firebase starts empty with only real accounts.
- For academic demos, you may temporarily set `VITE_ENABLE_DEMO_IMPORT=true` in `.env.local`, sign in as the manually provisioned Super Admin, open **Settings**, review the write count estimate, confirm the demonstration checkbox, and click **Import Demonstration Seed to Firestore**.
- The importer is idempotent, never overwrites `users/*`, never uploads images, and flags imported docs with `isDemonstrationData: true`.

## 11. Test Citizen Registration, Login, and Permissions
1. Open `/register`, create a Citizen account, verify `users/{uid}` is created with `role: "citizen"` and `accountStatus: "active"`.
2. Sign in at `/login` and confirm Citizen redirects to `/dashboard/citizen`.
3. Verify Citizen cannot visit `/dashboard/admin` or `/dashboard/officer`.
4. Sign in as Officer and verify access to assigned cases and manual reporting (without ability to approve own reports or edit vehicles).
5. Sign in as Admin and verify user/vehicle/violation-type/challan/analytics management.

## 12. Monitor Spark Quotas & Usage
In Firebase Console, monitor **Build > Firestore Database > Usage** daily to stay comfortably within Spark limits:
- **50,000** document reads / day
- **20,000** document writes / day
- **20,000** document deletes / day
- **1 GiB** stored data & **10 GiB/month** egress

All dashboard queries apply `limit(...)`, role-scoped `where(...)` filters, and short-lived session caching to protect your Spark quota.
