# Product Requirements Document — Healthcare Field Logging App

| | |
|---|---|
| **Status** | Phase 1 Implemented (Handover Baseline) |
| **Repo** | `healthcare_logging/` (`flutter_app/`, `backend/`, `packages/contracts/`) |
| **Stack** | Flutter (Dart) · Node.js + Fastify (TypeScript) · PostgreSQL · Local Disk Storage (`StorageAdapter`) |
| **Related docs** | `API.md`, `DB_DESIGN.md`, `TECHNICAL_PLAN.md` |

---

## 1. Problem & Purpose

Community health workers conduct door-to-door patient checkups in the field. Paper-based logging makes it difficult for supervisors and administrators to track patient coverage, follow-ups, urgent cases, or visit locations.

The application enables:
1. **Health Workers** (mobile/Android) to view assigned patients, submit new patient onboarding requests, record checkup logs (mandatory voice note, optional video note, optional vitals/notes, automatic GPS + readable address, timestamp), and work offline with automatic sync when connectivity returns.
2. **Administrators** (Flutter app on desktop/web/mobile) to manage health workers, manage and assign patients, approve or reject worker-submitted patient requests, review urgent/notification alerts, inspect checkup logs with audio/video playback, explore interactive maps, and export CSV/PDF reports.

---

## 2. Users & Access Levels

Access is defined by a **numeric `accessLevel`** stored on each user and joined to `access_levels.title`. Lower numbers indicate higher privilege.

| Level | Title | Status | Client | Summary |
|---|---|---|---|---|
| 10 | Super Administrator | Reserved **[Future]** | Flutter | System-wide multi-org administration |
| 20 | Administrator | **Implemented** | Flutter | Manages workers, patients, assignments, approvals, reports, maps, exports |
| 30 | Supervisor | Reserved **[Future]** | Flutter | Oversees a subset of workers |
| 40 | Health Worker | **Implemented** | Flutter | Views assigned patients, logs checkups, records audio/video, requests new patients |

After login, the app routes the user automatically based on `accessLevel`:
- `accessLevel <= 20` → Admin shell (`/admin/home`, `/admin/workers`, `/admin/patients`, `/admin/logs`, `/admin/approvals`, `/admin/notifications`, `/admin/account`)
- `accessLevel > 20` → Health Worker shell (`/health/patients`, `/health/map`, `/health/stats`, `/health/account`)

---

## 3. Conceptual Data Model

```text
Administrator ──creates/manages──▶ Health Worker (users)
Administrator ──assigns──────────▶ Patient (patients)
Health Worker ──submits──────────▶ Patient Request (patient_requests) ──approved──▶ Patient
Health Worker ──records──────────▶ Patient Log (patient_logs)
Patient Log   ──1:N──────────────▶ Recording (recordings: voice + video)
```

- **Patient (`patients`)**: Master patient record (`fullName`, `ageYears`, `sex`, `phone`, `addressLine`, `locality`, `city`, `postalCode`, `assignedWorkerId`, `lastLogAt`).
- **Patient Request (`patient_requests`)**: Submitted by a health worker when encountering a new unregistered patient; becomes a `patients` record assigned to that worker once approved by an administrator.
- **Patient Log (`patient_logs`)**: One checkup interaction for a patient, storing optional vitals (`spo2Percent`, `bpSystolicMmHg`, `bpDiastolicMmHg`, `heartRateBpm`, `bloodGlucoseMmolL`), optional `notes`, `isUrgent`, `followUpRequired`, `followUpDate`, GPS coordinates + accuracy + status + `locationAddress` (readable address from lat/lon), `clientCreatedAt` (device save timestamp), and `receivedAt` (server timestamp).
- **Recording (`recordings`)**: Audio (`voice`) or video (`video`) metadata linked to a `patient_log`; binary media files are stored in `StorageAdapter` (local filesystem in demo, S3-ready) and streamed via short-lived HMAC-signed URLs.

---

## 4. Implemented Functional Requirements

### 4.1 Authentication
- **FR-A1**: Phone number (E.164) + password login. No self-registration.
- **FR-A2**: Admin creates worker accounts with a temporary password; `mustChangePassword` forces password change on first login.
- **FR-A3**: Short-lived JWT access tokens + rotating opaque refresh tokens (`POST /auth/refresh`, `POST /auth/logout`).
- **FR-A4**: Deactivated accounts cannot log in and their refresh tokens are revoked.
- **FR-A5**: Persistent session storage (`SharedPreferences`) keeps workers signed in across app restarts for offline work.
- **FR-A6**: Backend OTP endpoints (`/auth/login-otp`, `/auth/otp/request`, `/auth/otp/verify`) are implemented; OTP UI is currently hidden in `flutter_app`.

### 4.2 Health Worker
- **FR-H1 Assigned Patients**: View assigned patients with search, cached offline availability, and "assigned but not attended yet" / last checkup status.
- **FR-H2 New Patient Requests**: Submit a new patient's details (`POST /me/patient-requests`) for admin approval.
- **FR-H3 New Checkup Log**:
  - **Vitals & Notes (all optional)**: SpO₂ (%), Systolic/Diastolic BP (mmHg, paired if entered), Heart Rate (bpm), Blood Glucose (mmol/L), free-text Notes (max 1,000 chars).
  - **Flags**: `Mark as urgent`, `Follow-up required` + `Follow-up date` (`YYYY-MM-DD`).
  - **Voice Recording (mandatory)**: Record, pause/resume, stop, and play back foreground audio (`.m4a`, max 15 min / 10 MiB). Checkup log cannot be saved without a recorded voice note.
  - **Video Recording (optional)**: Capture video via camera (max 20 s / 50 MiB, dynamic duration detection).
  - **Geo & Timestamp**: Automatic foreground GPS capture with best-accuracy selection, reverse-geocoded readable `locationAddress`, and `clientCreatedAt` UTC timestamp recorded on save. Can still save with `NO_FIX` or `PERMISSION_DENIED` if GPS is unavailable.
- **FR-H4 Offline-First Sync**: If offline when saving a checkup log, the log payload and local voice/video file references are queued in `OfflineSyncService` (`SharedPreferences`) and cached locally (`OfflineCacheService`). When connectivity returns, logs and media files are uploaded automatically (idempotent on client UUID).
- **FR-H5 Log Detail & Media Playback**: Both workers and admins view all uploaded voice and video recordings from the database on the log detail screen (`AudioPlaybackCard`, `VideoPlaybackCard`), along with timestamps, vitals, flags, and readable location.
- **FR-H6 Map & Stats**: Interactive map (`flutter_map`) with instant persisted area-geocode cache, full-screen mode, and personal activity KPIs (`/me/stats`).

### 4.3 Administrator
- **FR-W1 Worker Management**: Create workers with temporary passwords, view worker list/details, activate/deactivate workers, and export worker/log summaries.
- **FR-W2 Patient Management & Assignments**: Filter/search all patients by locality/city/postal code/age/sex/assignment status; batch-assign or unassign (`1..200` patients).
- **FR-W3 Notifications & Approvals**: Dedicated notifications screen displaying pending patient requests and urgent checkup logs; admin can tap to approve/reject patient requests or inspect urgent logs, plus a dedicated Patient Approvals screen.
- **FR-W4 Checkup Logs & Media Playback**: Search/filter all checkup logs (`urgent`, `followUp`, `redFlags`, search text), view full log details with dynamic audio & video playback from the database, and export filtered logs as **CSV** or **PDF**.
- **FR-W5 Reports & Audit**: Organization summary (`/admin/reports/summary`), worker leaderboard (`/admin/reports/workers`), per-patient report (`/admin/reports/patients/:patientId`), and audit logging on sensitive views/playbacks.

---

## 5. Non-Functional Requirements
- **Offline resilience**: Checkup log creation and local viewing work offline; idempotent client UUIDs prevent duplicate logs on retry.
- **Security**: Argon2id password hashing, JWT + rotating hashed refresh tokens, RBAC guards (`accessLevel <= 20` for admin), patient ownership checks for workers, HMAC-signed short-lived upload/download URLs, and pino body redaction.
- **Media constraints**: Voice max 15 min / 10 MiB; Video max 20 s (21 s DB ceiling) / 50 MiB; SHA-256 + byte-size verification on `/recordings/:recordingId/complete`.

---

## 6. Future Scope
1. **Super Administrator & Supervisor roles** (access levels `10` and `30`), multi-organisation tenancy.
2. **Patient assignment history** tracking table (`patient_assignment_history`) for longitudinal assignment auditing.
3. **Speech-to-text transcription & AI summaries** of voice recordings.
4. **PostGIS + S3 storage driver** (`STORAGE_DRIVER=s3`) and server-side map clustering/tiles for large datasets.
5. **Log amendments** with version history and regional language localisation.
