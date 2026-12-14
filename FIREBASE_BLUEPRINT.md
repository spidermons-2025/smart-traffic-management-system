# SmartTraffic Firebase Architecture & Schema Blueprint (Role-Nested v2)

Project ID: `smart-traffic-443ab` (Firebase Spark Free Tier Compatible)

This document defines the canonical **3-role nested Cloud Firestore architecture** under `users/{roleType}`, document schemas, role permission matrix, and security rules enforced across `firestore.rules`, `firestore.indexes.json`, `firebasePaths.js`, `firebaseAuthProvider.js`, and `firebaseDashboardProvider.js`.

---

## 1. Nested Firestore Hierarchy (`users/{admin|official|citizen}`)

All accounts and role-owned data live cleanly inside three top-level role paths under `users/`:

### A. Admin Directory (`users/admin/...`)
| Path | Purpose | Primary Writers |
| --- | --- | --- |
| `users/admin/users/{uid}` | Admin account profiles (`role: 'admin'`) | Provisioned via Firebase Console / Admin SDK |
| `users/admin/violationTypes/{violationTypeId}` | Configurable violation categories & fine defaults | Admin only |
| `users/admin/activities/{activityId}` | System-wide audit activity logs | Active actors (actor ID bound to `request.auth.uid`) |

### B. Official Directory (`users/official/...`)
| Path | Purpose | Primary Writers |
| --- | --- | --- |
| `users/official/users/{uid}` | Official enforcement profiles (`role: 'official'`, `assignedZone`, `badgeNumber`, `shift`) | Provisioned via Console / Admin SDK; metadata updated by Admin |
| `users/official/violations/{violationId}` | Traffic violation reports, GPS coordinates, assignment & review lifecycle | Official (`create`, assigned review); Admin (`assign` / `reassign`) |
| `users/official/violationPrivateNotes/{violationId}` | Latest confidential internal review summary | Authorized Official / Admin; **inaccessible to Citizens** |
| `users/official/violationPrivateNotes/{violationId}/entries/{entryId}` | **Append-only** immutable investigation history | Authorized Official / Admin (`create` only; `update`/`delete` denied) |
| `users/official/challans/{challanId}` | Deterministic `CHL-{violationId}` E-Challan records with auto `dueAt` (+15 days) | Non-submitting Official (`create` in tx); Admin (`cancel`); Citizen (set `Paid` via test payment tx) |

### C. Citizen Directory (`users/citizen/...`)
| Path | Purpose | Primary Writers |
| --- | --- | --- |
| `users/citizen/users/{uid}` | Citizen account profiles (`role: 'citizen'`) | Citizen Email/Password signup or Google Sign-In |
| `users/citizen/vehicles/{vehicleId}` | Registered vehicles & verification state | Citizen (`create`, pending `update`/`delete`); Admin (`verify`/`reject`/`suspend`) |
| `users/citizen/payments/{paymentId}` | Test payment settlement transactions (`demoOnly: true`) | Citizen owner |
| `users/citizen/notifications/{notificationId}` | System & case notifications | Active actors; owner marks `read: true` |

---

## 2. Exact Schemas & Security Rule Invariants

### A. User Profiles (`users/{admin|official|citizen}/users/{uid}`)
- **Roles**: `'admin' | 'official' | 'citizen'`
- **Self-registration**: Allowed **only** under `users/citizen/users/{uid}` with `role == 'citizen'`, `accountStatus == 'active'`, `uid == request.auth.uid`, and `emailVerified == request.auth.token.get('email_verified', false)`.
- **Profile updates**: Active owner can update only `['name', 'phone', 'address', 'updatedAt']` (`role`, `uid`, `email`, `accountStatus`, `emailVerified`, `createdAt` cannot be modified from clients).
- **Admin updates to Officials**: Admin may update only `['assignedZone', 'badgeNumber', 'shift', 'accountStatus', 'updatedAt']` inside `users/official/users/{uid}` while preserving `role == 'official'`.

### B. Conflict-of-Interest & Transactional Rules
1. Officials report manual violations inside `users/official/violations/{violationId}` with `createdByOfficerId == request.auth.uid`, `assignedOfficerId == null`, and optional `latitude`/`longitude`.
2. Administrators assign cases strictly to active Official accounts under `users/official/users/{id}` where `assignedOfficerId != createdByOfficerId`.
3. Only the assigned Official (`assignedOfficerId == request.auth.uid`, non-submitting) can transition `Approved` or `Rejected`, creating at most one `users/official/challans/CHL-{violationId}` with auto-calculated `dueAt` (+15 days) and immutable `fineAmount`.
4. Private review notes append immutable entries under `users/official/violationPrivateNotes/{violationId}/entries/{entryId}`.
5. Successful Citizen test payments (`users/citizen/payments/{paymentId}`) atomically link to `users/official/challans/{challanId}` with `demoOnly: true` and exact amount matching.
