# SmartTraffic Firebase Architecture & Schema Blueprint (Role-Nested v2)

Project ID: `smart-traffic-443ab` (Firebase Spark Free Tier Compatible)

This document defines the canonical **3-role nested Cloud Firestore architecture** under `users/{admin|office|citizen}`, human-readable user document IDs backed by `roleIndex/{uid}`, document schemas, role permission matrix, and security rules enforced across `firestore.rules`, `firestore.indexes.json`, `firebasePaths.js`, `firebaseAuthProvider.js`, and `firebaseDashboardProvider.js`.

---

## 1. Nested Firestore Hierarchy (`users/{admin|office|citizen}`)

All accounts and role-owned data live cleanly inside three top-level role paths under `users/`, with human-readable profile document IDs (e.g., `sir`, `atif`, `prince`, `rudra`, `puja`, `saad`, `farhanaj`, `tanishka`) and a lightweight `roleIndex/{uid}` lookup mapping Firebase Auth `uid -> { uid, role, profileDocId }`:

### A. Auth Lookup Index (`roleIndex/{uid}`)
| Path | Purpose | Primary Writers |
| --- | --- | --- |
| `roleIndex/{uid}` | Maps Firebase Auth `uid` to `{ uid, role: 'admin' \| 'office' \| 'citizen', profileDocId }` | Citizens on registration (`role: 'citizen'`); Admin/Office via Console or Admin SDK |

### B. Admin Directory (`users/admin/...`)
| Path | Purpose | Primary Writers |
| --- | --- | --- |
| `users/admin/users/{profileDocId}` | Admin account profiles (`role: 'admin'`, field `uid`) | Provisioned via Firebase Console / Admin SDK |
| `users/admin/violationTypes/{violationTypeId}` | Configurable violation categories & fine defaults | Admin only |
| `users/admin/activities/{activityId}` | System-wide audit activity logs | Active actors (actor ID bound to `request.auth.uid`) |

### C. Office Directory (`users/office/...`)
| Path | Purpose | Primary Writers |
| --- | --- | --- |
| `users/office/users/{profileDocId}` | Office / Traffic Official profiles (`role: 'office'`, field `uid`, `assignedZone`, `badgeNumber`, `shift`) | Provisioned via Console / Admin SDK; metadata updated by Admin |
| `users/office/violations/{violationId}` | Traffic violation reports, GPS coordinates, assignment & review lifecycle | Office (`create`, assigned review); Admin (`assign` / `reassign`) |
| `users/office/violationPrivateNotes/{violationId}` | Latest confidential internal review summary | Authorized Office / Admin; **inaccessible to Citizens** |
| `users/office/violationPrivateNotes/{violationId}/entries/{entryId}` | **Append-only** immutable investigation history | Authorized Office / Admin (`create` only; `update`/`delete` denied) |
| `users/office/challans/{challanId}` | Deterministic `CHL-{violationId}` E-Challan records with auto `dueAt` (+15 days) | Non-submitting Office (`create` in tx); Admin (`cancel`); Citizen (set `Paid` via test payment tx) |

### D. Citizen Directory (`users/citizen/...`)
| Path | Purpose | Primary Writers |
| --- | --- | --- |
| `users/citizen/users/{profileDocId}` | Citizen account profiles (`role: 'citizen'`, field `uid`) | Citizen Email/Password signup or Google Sign-In |
| `users/citizen/vehicles/{vehicleId}` | Registered vehicles & verification state | Citizen (`create`, pending `update`/`delete`); Admin (`verify`/`reject`/`suspend`) |
| `users/citizen/payments/{paymentId}` | Test payment settlement transactions (`demoOnly: true`) | Citizen owner |
| `users/citizen/notifications/{notificationId}` | System & case notifications | Active actors; owner marks `read: true` |

---

## 2. Exact Schemas & Security Rule Invariants

### A. User Profiles (`users/{admin|office|citizen}/users/{profileDocId}`)
- **Roles**: `'admin' | 'office' | 'citizen'`
- **Document IDs**: Clean readable slugs (`docId == profileDocId`) while storing the Firebase Authentication UID inside field `uid`.
- **Self-registration**: Allowed **only** under `users/citizen/users/{profileDocId}` + `roleIndex/{uid}` with `role == 'citizen'`, `accountStatus == 'active'`, `uid == request.auth.uid`, and `emailVerified == request.auth.token.get('email_verified', false)`.
- **Profile updates**: Active owner can update only `['name', 'phone', 'address', 'updatedAt']` (`docId`, `role`, `uid`, `email`, `accountStatus`, `emailVerified`, `createdAt` cannot be modified from clients).
- **Admin updates to Office accounts**: Admin may update only `['assignedZone', 'badgeNumber', 'shift', 'accountStatus', 'updatedAt']` inside `users/office/users/{profileDocId}` while preserving `role == 'office'` and `uid`.

### B. Conflict-of-Interest & Transactional Rules
1. Traffic Officials report manual violations inside `users/office/violations/{violationId}` with `createdByOfficerId == request.auth.uid`, `assignedOfficerId == null`, and optional `latitude`/`longitude`.
2. Administrators assign cases strictly to active Office accounts (validated via `roleIndex/{uid}` and `users/office/users/{profileDocId}`) where `assignedOfficerId != createdByOfficerId`.
3. Only the assigned Office reviewer (`assignedOfficerId == request.auth.uid`, non-submitting) can transition `Approved` or `Rejected`, creating at most one `users/office/challans/CHL-{violationId}` with auto-calculated `dueAt` (+15 days) and immutable `fineAmount`.
4. Private review notes append immutable entries under `users/office/violationPrivateNotes/{violationId}/entries/{entryId}`.
5. Successful Citizen test payments (`users/citizen/payments/{paymentId}`) atomically link to `users/office/challans/{challanId}` with `demoOnly: true` and exact amount matching.
