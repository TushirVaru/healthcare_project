# Software Requirements Specification (SRS)

**Project:** Healthcare Field Logging App (Community Care Logger)  
**Date:** 5 December 2026

## 1. Introduction

### 1.1 Purpose

The Healthcare Field Logging App records patient checkup visits in the field and presents patient records, checkup logs, maps, and cohort reports to administrators. Health workers view assigned patients, submit new patient requests, capture vital signs, record voice and video notes, and capture GPS locations even when offline. Administrators create and manage health worker accounts, approve or reject patient requests, assign patients to health workers, review checkup logs and media, and export reports.

### 1.2 Scope

This specification covers the five parts implemented in the codebase: the backend REST API server (`backend`) with its shared validation package (`@healthcare/contracts`), the PostgreSQL database, local disk file storage for audio and video recordings, the Flutter mobile application for health workers and administrators (`flutter_app`), and the Flutter web application for administrators and health workers (`flutter_app`). The code defines four user access levels: `Super Administrator` (`10`), `Administrator` (`20`), `Supervisor` (`30`), and `Health Worker` (`40`).

### 1.3 Definitions and references

#### Domain terms

| Term | Definition |
|---|---|
| **Access level** | A numeric role code (`10`, `20`, `30`, or `40`) stored on a user account to control API permissions and app routing. |
| **Administrator** | A user with access level `20` (or `10`) who manages health workers, approves patient requests, assigns patients, and views all logs, maps, and reports. |
| **Assignment** | The link between a patient record (`patients.assigned_worker_id`) and a single active health worker account. |
| **Audit event** | An append-only database record (`audit_events`) capturing security, user-management, assignment, logging, recording, and report-view actions. |
| **Checkup log** | A clinical visit record (`patient_logs`) created for a patient by a health worker, containing optional vital signs, flags, notes, location, and timestamps. |
| **Cohort report** | An administrator summary grouping patients, checkup logs, and red flags by area, age group, or vital-sign condition. |
| **Follow-up** | A boolean flag (`follow_up_required`) paired with a target calendar date (`follow_up_date` in `YYYY-MM-DD` format) on a checkup log. |
| **Health worker** | A field user with access level `40` who views assigned patients, submits new patient requests, and records checkup logs and media notes. |
| **Idempotency** | Property of `POST /api/v1/patient-logs` where retrying with the same client-generated UUID returns the existing log (`200`) instead of creating a duplicate. |
| **Location status** | A numeric code (`0` = Good, `1` = Low accuracy, `2` = No fix, `3` = Permission denied) describing GPS capture quality on a checkup log. |
| **Offline sync queue** | A local `SharedPreferences` queue (`pending_offline_logs_v1`) on the client that stores unsent checkup logs and media paths until internet connectivity returns. |
| **OTP (One-Time Password)** | A 6-digit login verification code stored temporarily in server memory (`otpStore`) with a 5-minute lifetime. |
| **Patient** | A registered person in `patients` with demographics, street address, optional phone number, and optional assigned health worker. |
| **Patient request** | A pending, approved, or rejected submission (`patient_requests`) sent by a health worker to add a new patient. |
| **Red flag** | A vital-sign alert derived from stored values: SpO₂ under 94%, BP at or above 140/90 mmHg, heart rate over 100 or under 50 bpm, or blood glucose at or above 7.8 or under 3.9 mmol/L. |
| **Refresh token** | A rotated opaque credential whose SHA-256 hash is stored in `refresh_tokens` to obtain fresh JWT access tokens. |
| **Reverse geocoding** | Resolving GPS latitude and longitude coordinates into a street address via OpenStreetMap Nominatim. |
| **Supervisor** | A defined user class at access level `30` restricted from administrator endpoints (`accessLevel > 20`). |
| **Super Administrator** | A defined user class at access level `10` sharing administrator access (`accessLevel <= 20`). |
| **Upload status** | A numeric code (`0` = Pending upload, `1` = Uploaded, `2` = Verification failed) tracking a recording file's verification state. |
| **Urgent flag** | A boolean flag (`is_urgent`) marking a checkup log for priority review in administrator lists, alerts, and reports. |
| **Video note** | An optional video recording (`kind = 2`) attached to a checkup log, limited to 20 seconds on the client (21 seconds database ceiling) and 50 MB. |
| **Vital signs** | Clinical measurements on a checkup log: SpO₂ (`%`), systolic and diastolic blood pressure (`mmHg`), heart rate (`bpm`), and blood glucose (`mmol/L`). |
| **Voice note** | A mandatory audio recording (`kind = 1`) attached to a checkup log, limited to 15 minutes and 10 MB. |

#### Related documents

- Annexure A: Database Tables (`A_database_tables.md`)
- Deployment Details (`deployment_details.md`)
- User Manual (`user-manual.md`)

---

## 2. Overall description

### 2.1 Product perspective

The system consists of a Fastify TypeScript REST API server (`backend`), a shared Zod validation and constants package (`@healthcare/contracts`), a PostgreSQL database accessed via Drizzle ORM (`drizzle-orm`) and `pg`, a local filesystem media store (`LocalStorageAdapter`), and a unified Flutter application (`flutter_app`) targeting Android, iOS, web, and desktop platforms.

The Flutter client communicates with the server over HTTP/HTTPS JSON endpoints prefixed with `/api/v1` (except `/health`, `/health/ready`, and non-production `/docs`), and uploads or downloads media files directly against signed `/api/v1/storage` URLs. When offline, the Flutter client caches signed-in credentials, assigned patients, recent logs, and map points in `SharedPreferences` and queues unsent checkup logs locally. The server and Flutter client also call OpenStreetMap Nominatim for geocoding, the Flutter client loads OpenStreetMap map tiles, and the server optionally sends SMS OTPs via Twilio or a webhook URL and normalizes media files via `ffmpeg` and `ffprobe`.

### 2.2 Product functions

#### Health worker functions (`flutter_app` + `backend`)
- Sign in with phone and password (including cached offline sign-in after prior login) and change temporary password on first login.
- List, search, and filter assigned patients by locality, and view cached patients offline.
- Submit new patient requests for administrator approval.
- View patient profile details and checkup log history (read-only).
- Create idempotent checkup logs with optional vital signs, urgent and follow-up flags, mandatory voice note, optional video note, notes, and GPS location, or queue them offline.
- View personal visit map and personal statistics across selectable date ranges.
- View account profile and sign out.

#### Administrator functions (`flutter_app` + `backend`)
- View system overview metrics, pending patient request count, cohort breakdowns (Area, Age, Disease), top health workers, and recent checkup logs.
- Review pending patient requests and approve or reject them.
- Search and filter all patients by text, assignment status, locality, city, postal code, sex, and age range.
- Assign or unassign patients in batches to active health workers.
- Create health worker accounts with auto-generated or custom temporary passwords, view worker summaries, and activate or deactivate health workers.
- Search and filter all checkup logs (`Urgent only`, `Follow-up only`, `Red flags only`), inspect log details, and play uploaded voice and video recordings.
- View all-patients map filtered by worker or unassigned status, and view individual patient reports.
- View alerts/notifications for pending patient requests and urgent checkup logs.
- Export patient lists, worker-patient lists, cohort reports, and checkup logs to CSV and PDF files.

#### System functions (`backend`)
- Enforce JWT authentication, role guards, account lockout, and refresh-token rotation with reuse detection.
- Mint time-limited HMAC-SHA256 signed upload and download URLs and verify file size and SHA-256 checksums.
- Transcode or remux uploaded audio and video files in-place when `ffmpeg` is available.
- Reverse-geocode coordinates in the background when no address is supplied by the client.
- Record audit events and expose `/health` and `/health/ready` checks.

### 2.3 Users

| User class | Access level value in code | What this user does |
|---|---|---|
| **Super Administrator** | `10` | Routes to `/admin` in the Flutter app and passes all administrator access checks (`accessLevel <= 20`) on the server. |
| **Administrator** | `20` | Manages health worker accounts, approves or rejects patient requests, assigns and unassigns patients, views all logs, maps, alerts, and reports, and exports CSV/PDF files. |
| **Supervisor** | `30` | Routes to `/health/patients` in the Flutter app and is denied access to administrator endpoints (`accessLevel > 20` returns `FORBIDDEN`). |
| **Health Worker** | `40` | Views assigned patients, submits new patient requests, creates checkup logs with vitals, flags, notes, location, and recordings, views personal map and statistics, and views own or assigned logs. |

### 2.4 Operating environment

| Item | Requirement | Source file |
|---|---|---|
| **Server runtime** | Node.js `>=22.0.0` (`node:22-bookworm-slim` in container; `.nvmrc` specifies `24`) | `package.json` (`backend`), `Dockerfile`, `.nvmrc` |
| **Server framework & language** | Fastify `^5.12.8`, TypeScript `^6.0.3` (`ES2023`, `NodeNext`) | `package.json` (`backend`), `tsconfig.json` |
| **Database and extensions** | PostgreSQL (`postgres:16` in container) with `citext` and `pg_trgm` (`gin_trgm_ops`) extensions | `docker-compose.yml`, `users.ts`, `patients.ts` |
| **Database ORM and driver** | `drizzle-orm` `^0.45.4`, `pg` `^8.23.1`, `drizzle-kit` `^0.31.11` | `package.json` (`backend`) |
| **File storage** | Local disk filesystem (`STORAGE_DRIVER=local`) under `STORAGE_DIR` (default `./storage-data`) | `env.ts`, `local-storage.ts` |
| **Media normalization tools** | Optional `ffmpeg` and `ffprobe` binaries (installed in container; configurable via `FFMPEG_PATH` / `FFPROBE_PATH`) | `Dockerfile`, `media-transcode.ts` |
| **Client runtime (Flutter/Dart)** | Dart SDK `^3.12.0` (exact Flutter SDK version not defined in code) | `pubspec.yaml` |
| **Mobile platforms** | Android (Java 17, Gradle `9.1.0`; `minSdk`/`targetSdk` inherited from Flutter defaults) and iOS (exact iOS deployment target not defined in code) | `build.gradle.kts` (app), `gradle-wrapper.properties`, `Info.plist` (iOS) |
| **Web browsers** | Standard modern browsers supporting Flutter Web and HTML5 `<video>` / audio playback (specific browser versions not defined in code) | `index.html`, `web_video_player_web.dart`, `pubspec.yaml` |
| **Desktop targets** | Windows, macOS, and Linux project targets present (specific OS versions not defined in code) | `export_service.dart`, `video_playback_card.dart` |
| **Build tools** | `npm` workspaces, `tsc`, `flutter`, Gradle `9.1.0`, Xcode (for iOS/macOS) | `package.json` (root), `pubspec.yaml`, `gradle-wrapper.properties` |

### 2.5 Constraints and assumptions

#### Constraints
- All phone numbers stored in `users` and `patients` and accepted by login, worker creation, and patient requests must match E.164 format (`^\+[1-9][0-9]{6,14}$`) (`common.ts`, `users.ts`, `patients.ts`, `validators.dart`).
- Patient age must be an integer between `0` and `130` (`limits.ts`, `patients.ts`, `new_patient_request_screen.dart`).
- Vital signs are constrained to: SpO₂ `0`–`100` %, systolic BP `50`–`300` mmHg, diastolic BP `30`–`200` mmHg (strictly less than systolic, and both BP values must be supplied together), heart rate `20`–`300` bpm, and blood glucose `0.5`–`50.0` mmol/L (`limits.ts`, `patient-logs.ts`, `validators.dart`).
- Checkup log `notes` are limited to `1000` characters, and `location_address` is limited to `500` characters (`limits.ts`, `patient-logs.ts`, `common.ts`).
- Voice recordings are limited to `900,000` ms (15 minutes) and `10 MB` (`10,485,760` bytes), with a client warning at `780,000` ms (13 minutes) (`limits.ts`, `recording_panel.dart`).
- Video recordings are limited to `20,000` ms (20 seconds) on the client (`21,000` ms database stop-latency ceiling) and `50 MB` (`52,428,800` bytes) (`limits.ts`, `recordings.ts`, `video_panel.dart`).
- Each checkup log may have at most one voice recording and one video recording (`recordings_log_kind_unique` in `recordings.ts`).
- Passwords must be `8` to `128` characters long (`limits.ts`, `auth.ts`).
- `STORAGE_DIR` must not resolve inside `/web/public`, `/web/dist`, `/public`, or `/dist` (`env.ts`).
- Each patient may be assigned to at most one health worker (`patients.assigned_worker_id` in `patients.ts`).
- Checkup logs and recordings have no edit or delete endpoints once created (`patient-logs.routes.ts`, `recordings.routes.ts`).
- `patient_logs` does not collect or store patient photos, prescription tables, or custom vital units beyond the five defined vital columns (`patient-logs.ts`).

#### Assumptions
None stated in code.

---

## 3. Functional requirements

### Authentication and sessions

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-001 | The system shall authenticate a user with an E.164 `phone` and `password` (`POST /api/v1/auth/login`), resetting `failed_login_count` to `0`, recording `last_login_at`, and issuing a JWT access token and a rotated refresh token. | Health Worker, Administrator, Supervisor, Super Administrator | `auth.service.ts`, `auth.routes.ts` |
| FR-002 | The system shall support two-step OTP login (`POST /api/v1/auth/login-otp`, `POST /api/v1/auth/otp/request`, `POST /api/v1/auth/otp/verify`) using a 6-digit code valid for 5 minutes (`300,000` ms). | Health Worker, Administrator | `auth.service.ts`, `auth.routes.ts` |
| FR-003 | The system shall allow offline sign-in in the Flutter client when `NETWORK_ERROR` occurs if the entered phone and SHA-256 password hash match locally saved credentials from a prior online login. | Health Worker, Administrator | `auth_service.dart` |
| FR-004 | The system shall route users with `accessLevel <= 20` (Super Administrator `10`, Administrator `20`) to `/admin` and grant access to administrator routes, while routing users with `accessLevel > 20` (Supervisor `30`, Health Worker `40`) to `/health/patients` and returning `FORBIDDEN` on administrator routes. | Super Administrator, Administrator, Supervisor, Health Worker | `app_router.dart`, `access_levels.dart`, `auth.ts` |
| FR-005 | The system shall force any user with `mustChangePassword = true` to `/change-password` in the client and block all API routes except `GET /api/v1/auth/me`, `POST /api/v1/auth/change-password`, and `POST /api/v1/auth/logout` with `AUTH_PASSWORD_CHANGE_REQUIRED` (`403`). | Health Worker, Administrator, Supervisor, Super Administrator | `auth.ts`, `app_router.dart` |
| FR-006 | The system shall allow an authenticated user to change their password (`POST /api/v1/auth/change-password`) after verifying `currentPassword`, enforcing `newPassword` length `8`–`128` characters (and `newPassword != currentPassword` in the Flutter client), setting `mustChangePassword = false`, and revoking all active refresh tokens. | Health Worker, Administrator, Supervisor, Super Administrator | `auth.service.ts`, `auth.repository.ts`, `change_password_screen.dart` |
| FR-007 | The system shall refresh sessions via `POST /api/v1/auth/refresh` by inserting a new refresh token row, revoking the old row (`revoked_at`, `replaced_by`), and returning a new session. | System | `auth.service.ts`, `auth.repository.ts` |
| FR-008 | The system shall revoke the submitted refresh token on `POST /api/v1/auth/logout` and clear stored tokens in the client on **Sign out**. | Health Worker, Administrator | `auth.service.ts`, `auth_service.dart`, `account_panel.dart` |
| FR-009 | The system shall return the current user profile from `GET /api/v1/auth/me`. | Health Worker, Administrator, Supervisor, Super Administrator | `auth.routes.ts`, `auth.service.ts` |

### User management (administrator)

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-010 | The system shall list health workers (`accessLevel = 40`) via `GET /api/v1/admin/workers` with optional search `q` (full name or phone), `status` (`active` or `inactive`), and pagination (`page`, `pageSize`), including assigned patient and log counts. | Administrator | `users.routes.ts`, `users.repository.ts`, `admin_workers_screen.dart` |
| FR-011 | The system shall create a new health worker account (`POST /api/v1/admin/workers`) with `fullName` (`1`–`150` chars), unique E.164 `phone`, optional `temporaryPassword` (`8`–`128` chars, or auto-generated 12-char base64url + `!1A`), `mustChangePassword = true`, `isActive = true`, `managerId` and `createdBy` set to the creating administrator, and return the plaintext temporary password once. | Administrator | `users.service.ts`, `users.repository.ts`, `new_worker_screen.dart` |
| FR-012 | The system shall reject creating a user with a duplicate phone number with `CONFLICT` (`409`). | System | `users.service.ts`, `users.repository.ts` |
| FR-013 | The system shall return a single health worker summary via `GET /api/v1/admin/workers/:workerId` and return `NOT_FOUND` (`404`) if no matching health worker exists. | Administrator | `users.routes.ts`, `users.service.ts` |
| FR-014 | The system shall activate or deactivate a health worker via `PATCH /api/v1/admin/workers/:workerId/status`, and upon deactivation revoke all non-revoked refresh tokens for that worker inside a transaction. | Administrator | `users.routes.ts`, `users.repository.ts`, `admin_worker_detail_screen.dart` |

### Patient records

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-015 | The system shall list patients assigned to the authenticated health worker via `GET /api/v1/me/patients` with search `q` and `locality` filters, and cache them locally for offline viewing. | Health Worker | `patients.routes.ts`, `patients.repository.ts`, `patients_screen.dart` |
| FR-016 | The system shall list all patients for administrators via `GET /api/v1/admin/patients` with filters `q` (name, address, locality, phone), `locality`, `city`, `postalCode`, `ageMin`, `ageMax`, `sex`, and `assigned` (`unassigned`, `assigned`, or worker UUID), and return distinct filter options via `GET /api/v1/admin/patients/filters`. | Administrator | `patients.routes.ts`, `patients.repository.ts`, `admin_patients_screen.dart` |
| FR-017 | The system shall return a single patient (`GET /api/v1/patients/:patientId`) and their checkup logs (`GET /api/v1/patients/:patientId/logs`) to administrators for any patient and to health workers only when `assigned_worker_id` matches the caller (`PATIENT_NOT_ASSIGNED` `403` otherwise). | Health Worker, Administrator | `patients.routes.ts`, `patients.service.ts`, `patient_detail_screen.dart` |
| FR-018 | The system shall allow a health worker to submit a new patient request (`POST /api/v1/me/patient-requests`) with `fullName`, `ageYears` (`0`–`130`), `sex`, optional E.164 `phone`, `addressLine`, `locality`, `city`, and `postalCode`, stored with `status = 'pending'`. | Health Worker | `patient-requests.routes.ts`, `new_patient_request_screen.dart` |
| FR-019 | The system shall list a health worker's submitted requests (`GET /api/v1/me/patient-requests`) and all submitted requests for administrators (`GET /api/v1/admin/patient-requests`). | Health Worker, Administrator | `patient-requests.routes.ts`, `admin_patient_approvals_screen.dart` |
| FR-020 | The system shall allow an administrator to approve a `'pending'` patient request (`POST /api/v1/admin/patient-requests/:requestId/approve`), creating a `patients` row assigned to `requested_by_worker_id` and setting `status = 'approved'`, `reviewed_by_admin_id`, `reviewed_at`, and `created_patient_id`, or reject it (`POST /api/v1/admin/patient-requests/:requestId/reject`) setting `status = 'rejected'`. | Administrator | `patient-requests.routes.ts`, `admin_patient_approvals_screen.dart` |

### Patient assignment

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-021 | The system shall assign `1` to `200` patients atomically to an active health worker via `POST /api/v1/admin/assignments`, rejecting missing patients (`NOT_FOUND` `404`), non-health-worker targets (`INVALID_ASSIGNEE_ROLE` `422`), and inactive workers (`WORKER_INACTIVE` `409`). | Administrator | `assignments.routes.ts`, `assignments.service.ts`, `assignments.repository.ts` |
| FR-022 | The system shall clear `assigned_worker_id` on `1` to `200` patients atomically via `POST /api/v1/admin/assignments/unassign`. | Administrator | `assignments.routes.ts`, `assignments.service.ts`, `admin_patients_screen.dart` |

### Checkup logs

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-023 | The system shall create a checkup log idempotently via `POST /api/v1/patient-logs` using a client-supplied UUID `id`, returning `201` on creation or `200` with the existing log when the same patient and health worker retry, and returning `LOG_ALREADY_EXISTS` (`409`) if the UUID belongs to a different patient or worker. | Health Worker | `patient-logs.routes.ts`, `patient-logs.service.ts` |
| FR-024 | The system shall verify on log creation that the patient exists and is assigned to the submitting worker (unless the caller has `accessLevel <= 20`), returning `PATIENT_NOT_ASSIGNED` (`403`) otherwise. | System | `patient-logs.service.ts` |
| FR-025 | The system shall require a saved voice recording (`_voice.savedFile != null`) and stopped active recordings in `NewCheckupLogScreen` before saving a checkup log. | Health Worker | `new_checkup_log_screen.dart` |
| FR-026 | The system shall enforce `follow_up_date` (`YYYY-MM-DD`, not before today on the client) if and only if `follow_up_required` is `true`, and clear `follow_up_date` when `follow_up_required` is `false`. | Health Worker, System | `patient-logs.ts`, `patient-logs.service.ts`, `validators.dart` |
| FR-027 | The system shall allow `notes` up to `1000` characters and store `client_created_at` and server `received_at`. | Health Worker, System | `patient-logs.ts`, `validators.dart` |
| FR-028 | The system shall queue unsent checkup logs (with local voice and video file paths) in `OfflineSyncService` when offline and upload them automatically when connectivity returns or when the user taps **Sync now**. | Health Worker, System | `new_checkup_log_screen.dart`, `offline_sync_service.dart`, `patients_screen.dart` |
| FR-029 | The system shall return a single checkup log with recordings via `GET /api/v1/patient-logs/:logId` and list all logs with filters (`workerId`, `patientId`, `from`, `to`, `urgent`, `followUp`, `q`) via `GET /api/v1/admin/logs`. | Health Worker, Administrator | `patient-logs.routes.ts`, `patient-logs.service.ts`, `admin_logs_screen.dart` |
| FR-030 | The system shall flag critical vital signs in the Flutter client using `detectVitalRedFlags` (`SpO₂ < 94%`, `BP >= 140/90`, `HR > 100` or `< 50`, `glucose >= 7.8` or `< 3.9`). | System | `vital_flags.dart`, `log_detail_content.dart`, `admin_logs_screen.dart` |

### Vital signs

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-031 | The system shall accept optional `spo2Percent` (`0`–`100`), `heartRateBpm` (`20`–`300`), and `bloodGlucoseMmolL` (`0.5`–`50.0` with 1 decimal scale) on checkup logs and reject out-of-range values at both client validation and database `CHECK` constraints. | Health Worker, System | `patient-logs.ts`, `logs.ts`, `validators.dart` |
| FR-032 | The system shall accept optional `bpSystolicMmHg` (`50`–`300`) and `bpDiastolicMmHg` (`30`–`200`) only as a pair where `bpDiastolicMmHg < bpSystolicMmHg`. | Health Worker, System | `patient-logs.ts`, `logs.ts`, `validators.dart` |

### Voice and video recordings

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-033 | The system shall allow recording, pausing, resuming, stopping, previewing, and re-recording a mono AAC voice note in `RecordingPanel`, displaying **"2 minutes left"** at `780,000` ms (13 minutes) and automatically stopping and saving at `900,000` ms (15 minutes). | Health Worker | `recording_panel.dart`, `limits.ts` |
| FR-034 | The system shall allow capturing a video note via camera (`maxDuration: 20 s`) or selecting a video file via **Choose video file**, previewing it, and re-recording in `VideoPanel`. | Health Worker | `video_panel.dart`, `limits.ts` |
| FR-035 | The system shall mint a 15-minute signed upload URL (`POST /api/v1/recordings/upload-url`) and insert a `recordings` metadata row (`upload_status = 0`), rejecting durations over `900,000` ms (voice) or `21,000` ms (video) with `RECORDING_TOO_LONG` (`422`), sizes over `10 MB` (voice) or `50 MB` (video) with `RECORDING_TOO_LARGE` (`413`), and duplicate `(patient_log_id, kind)` with `RECORDING_ALREADY_EXISTS` (`409`). | Health Worker, System | `recordings.routes.ts`, `recordings.service.ts` |
| FR-036 | The system shall accept binary recording uploads at `PUT /api/v1/storage/upload/:token` up to `maxBytes` (`204` response) and finalize uploads at `POST /api/v1/recordings/:recordingId/complete` by verifying stored byte size and SHA-256 hash (`upload_status = 1` and `uploaded_at` set, or `upload_status = 2` with `RECORDING_VERIFICATION_FAILED` `422` on mismatch). | System | `storage.routes.ts`, `recordings.service.ts` |
| FR-037 | The system shall normalize uploaded audio (`.m4a`, AAC + faststart) and video (`.mp4`, H.264 + AAC + faststart) files in-place in the background when `ffmpeg` is available, and await pending normalization before issuing a 5-minute signed playback URL via `GET /api/v1/recordings/:recordingId/playback-url`. | Administrator, Health Worker, System | `recordings.service.ts`, `media-transcode.ts` |
| FR-038 | The system shall play uploaded voice notes (with 0%, 25%, 50%, 75% seek buttons) and video notes on mobile, desktop, and web (`<video controls>`), and offer **Retry voice upload**, **Retry video upload**, and **Retry failed uploads** on `NewCheckupLogScreen` if an upload fails after log creation. | Administrator, Health Worker | `audio_playback_card.dart`, `video_playback_card.dart`, `web_video_player_web.dart`, `new_checkup_log_screen.dart` |

### Location capture

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-039 | The system shall request GPS permission when opening `NewCheckupLogScreen`, track accuracy (`status = 0` Good when `<= 50.0` m, `status = 1` Low accuracy when `> 50.0` m, `status = 2` No fix, `status = 3` Permission denied), and allow **Save without location** or **Retry GPS**. | Health Worker, System | `location_service.dart`, `new_checkup_log_screen.dart` |
| FR-040 | The system shall enforce database and schema consistency so that `latitude` and `longitude` are both null if and only if `location_status` is `2` (`NO_FIX`) or `3` (`PERMISSION_DENIED`). | System | `patient-logs.ts`, `common.ts` |
| FR-041 | The system shall resolve coordinates into `location_address` (up to `500` chars) via OpenStreetMap Nominatim in the client or asynchronously on the server when the client omits `address`. | System | `location_service.dart`, `patient-logs.service.ts` |

### Maps

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-042 | The system shall return GeoJSON `FeatureCollection` points (up to `1000` logs with non-null coordinates, filtered by optional `workerId`, `from`, `to`, `urgent`, `followUp`, and `bbox`) via `GET /api/v1/me/map/logs` (worker's own logs) and `GET /api/v1/admin/map/logs` (all logs). | Health Worker, Administrator | `maps.routes.ts`, `maps.repository.ts`, `maps.service.ts` |
| FR-043 | The system shall display patient markers on OpenStreetMap tiles (`tile.openstreetmap.org`), geocode unlogged patient areas via Nominatim, deconflict overlapping pins, cache map features/tiles locally, and allow administrators to filter by **All workers**, **Unassigned**, or a specific worker. | Health Worker, Administrator | `map_screen.dart`, `map_placeholder.dart` |

### Statistics and reports

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-044 | The system shall compute personal worker statistics (`GET /api/v1/me/stats`) over an optional date range (`Today`, `7 days`, `30 days`, `All` in UI): `totalLogs`, `patientsSeen`, `activeDays`, `voiceCoveragePct`, `videoCoveragePct`, `goodLocationPct`, `urgentLogs`, `followUpsDue`, `avgSpo2Percent`, `avgBpSystolicMmHg`, `avgBpDiastolicMmHg`, and `dailyLogs`. | Health Worker | `reports.routes.ts`, `reports.service.ts`, `stats_screen.dart` |
| FR-045 | The system shall provide administrator summary metrics (`GET /api/v1/admin/reports/summary`), worker leaderboard rows (`GET /api/v1/admin/reports/workers`), and single-patient reports (`GET /api/v1/admin/reports/patients/:patientId`), and compute **Area**, **Age**, and **Disease** breakdowns in `AdminHomeScreen`. | Administrator | `reports.routes.ts`, `reports.service.ts`, `admin_home_screen.dart`, `admin_patient_report_screen.dart` |
| FR-046 | The system shall export patient lists, worker-patient lists, cohort reports, and checkup logs to CSV and PDF files from administrator screens. | Administrator | `export_service.dart`, `admin_home_screen.dart`, `admin_patients_screen.dart`, `admin_workers_screen.dart`, `admin_logs_screen.dart` |
| FR-047 | The system shall display pending patient requests and urgent checkup logs in `AdminNotificationsScreen` with **All**, **New Patients**, and **Urgent** filters and approve/reject actions. | Administrator | `admin_notifications_screen.dart` |

### Audit records

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-048 | The system shall insert an immutable `audit_events` row (`actorUserId`, `action`, `entityType`, `entityId`, `ip`, `userAgent`, `metadata`) for login outcomes, password changes, logout, token reuse, bootstrap/worker creation, worker activation/deactivation, patient assignments/unassignments, log creation, recording uploads/playback URLs, and administrator report/log views. | System | `audit.service.ts`, `audit.repository.ts`, `auth.service.ts`, `users.service.ts`, `assignments.service.ts`, `patient-logs.service.ts`, `recordings.service.ts`, `reports.service.ts`, `seed.ts` |

### Demo and setup data

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| FR-049 | The system shall upsert the four `access_levels` rows (`10`, `20`, `30`, `40`) and create one initial active administrator (`BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_PHONE`, `BOOTSTRAP_ADMIN_PASSWORD`) when none exists via `seed.ts`. | System | `seed.ts` |
| FR-050 | The system shall load fictional sample users, patients, and patient logs from `demo-data.json` via `seed-demo.ts` only when `NODE_ENV !== 'production'`. | System | `seed-demo.ts`, `demo-data.json` |

---

## 4. Data requirements

The system stores access level definitions, user accounts, rotated refresh token hashes, registered patients, worker-submitted patient requests, field checkup logs, voice and video recording metadata, and audit events in eight PostgreSQL tables. Audio and video binary files are stored on disk under `STORAGE_DIR` and linked by `recordings.storage_key`.

| Data item | Stored in | Required | Source file |
|---|---|---|---|
| **Access level definition** (`level`, `title`, `description`) | `access_levels` | Yes | `access-levels.ts` |
| **User account** (`id`, `access_level`, `full_name`, `phone`, `email`, `password_hash`, `must_change_password`, `is_active`, `manager_id`, `created_by`, `failed_login_count`, `locked_until`, `last_login_at`) | `users` | Yes | `users.ts` |
| **Refresh token session** (`id`, `user_id`, `token_hash`, `expires_at`, `revoked_at`, `replaced_by`, `user_agent`, `ip`) | `refresh_tokens` | Yes | `refresh-tokens.ts` |
| **Patient profile** (`id`, `full_name`, `age_years`, `sex`, `phone`, `address_line`, `locality`, `city`, `postal_code`, `assigned_worker_id`) | `patients` | Yes | `patients.ts` |
| **Patient registration request** (`id`, `requested_by_worker_id`, `full_name`, `age_years`, `sex`, `phone`, `address_line`, `locality`, `city`, `postal_code`, `status`, `reviewed_by_admin_id`, `reviewed_at`, `created_patient_id`) | `patient_requests` | Yes | `patient-requests.ts` |
| **Checkup log** (`id`, `patient_id`, `health_worker_id`, `notes`, `spo2_percent`, `bp_systolic_mmhg`, `bp_diastolic_mmhg`, `heart_rate_bpm`, `blood_glucose_mmol_l`, `is_urgent`, `follow_up_required`, `follow_up_date`, `latitude`, `longitude`, `location_accuracy_m`, `location_captured_at`, `location_status`, `location_is_mocked`, `location_address`, `app_version`, `client_created_at`, `received_at`) | `patient_logs` | Yes | `patient-logs.ts` |
| **Recording metadata** (`id`, `patient_log_id`, `health_worker_id`, `kind`, `storage_key`, `mime_type`, `duration_ms`, `size_bytes`, `sha256`, `upload_status`, `uploaded_at`, `client_created_at`) | `recordings` | Yes | `recordings.ts` |
| **Audit event** (`id`, `actor_user_id`, `action`, `entity_type`, `entity_id`, `ip`, `user_agent`, `metadata`, `created_at`) | `audit_events` | Yes | `audit-events.ts` |

### Retention and deletion rules

- Deleting a `users` row cascades to delete its `refresh_tokens` rows (`onDelete: 'cascade'` in `refresh-tokens.ts`).
- `refresh_tokens` rows carry an `expires_at` timestamp computed from `REFRESH_TOKEN_TTL_DAYS` (default `3650` days in `env.ts`), and `users.service.ts` deactivates workers (`is_active = false`) instead of deleting user rows.
- Clinical and audit data retention periods: None stated in code.

Refer to **Annexure A: Database Tables** (`A_database_tables.md`) for full column, foreign-key, check-constraint, and index definitions.

---

## 5. Non-functional requirements

### Security

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| NFR-001 | The system shall hash all user passwords using Argon2id and verify login attempts for unknown phone numbers against a dummy Argon2id hash to preserve constant-time checks. | System | `auth.service.ts`, `users.service.ts`, `seed.ts` |
| NFR-002 | The system shall store only 64-character SHA-256 hashes of refresh tokens and require `JWT_ACCESS_SECRET` and `STORAGE_SIGNING_SECRET` to be at least 32 characters long. | System | `auth.service.ts`, `env.ts` |
| NFR-003 | The system shall lock an account for 15 minutes (`900,000` ms) after `5` consecutive failed login attempts (`AUTH_ACCOUNT_LOCKED` `423`). | System | `auth.service.ts`, `errors.ts` |
| NFR-004 | The system shall revoke all active refresh tokens for a user when a revoked refresh token is reused (`AUTH_TOKEN_REUSED` `401`) or when the user's password is changed or account is deactivated. | System | `auth.service.ts`, `auth.repository.ts`, `users.repository.ts` |
| NFR-005 | The system shall verify user existence, `isActive`, `accessLevel`, and `mustChangePassword` against `users` on every authenticated API request. | System | `auth.ts` |
| NFR-006 | The system shall enforce rate limits: `100` requests/minute globally, `10`/minute on `/login`, `/login-otp`, `/otp/request`, `/otp/verify`, and `/change-password`, `20`/minute on `/refresh`, `60`/minute on storage upload, and `120`/minute on storage download. | System | `security.ts`, `auth.routes.ts`, `storage.routes.ts` |
| NFR-007 | The system shall disable Swagger UI (`/docs`), enable Helmet Content Security Policy, restrict CORS exclusively to `CORS_ORIGINS`, refuse `seed-demo.ts`, and refuse the default example bootstrap password in `seed.ts` when `NODE_ENV === 'production'`. | System | `swagger.ts`, `security.ts`, `seed-demo.ts`, `seed.ts` |
| NFR-008 | The system shall reject storage keys containing `..`, backslashes, leading slashes, or null bytes (`resolveKeyWithinRoot`) and sign upload/download URLs with HMAC-SHA256 (`15`-minute upload TTL, `5`-minute download TTL). | System | `key-validation.ts`, `local-storage.ts`, `signing.ts`, `recordings.service.ts` |

### Performance

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| NFR-009 | The system shall default list pagination to `25` items per page and cap `pageSize` at `100` items. | System | `limits.ts`, `common.ts` |
| NFR-010 | The system shall cap bulk patient assignment and unassignment batches at `200` patient IDs (`MAX_ASSIGNMENT_BATCH`) and map log queries at `1000` GeoJSON features. | System | `limits.ts`, `assignments.ts`, `maps.repository.ts` |
| NFR-011 | The system shall enforce HTTP and subprocess timeouts: `15` seconds on client API requests, `60` seconds on recording uploads and `ffmpeg` normalization, `10` seconds on `ffprobe` and immediate GPS fix, `6` seconds on map tile downloads, `3` seconds on client Nominatim calls, and `2.5` seconds on server reverse geocoding. | System | `api_client.dart`, `recording_upload_service.dart`, `media-transcode.ts`, `location_service.dart`, `map_placeholder.dart`, `map_screen.dart`, `patient-logs.service.ts` |

### Reliability

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| NFR-012 | The system shall wrap refresh-token rotation, password change + token revocation, worker deactivation + token revocation, patient request approval, and bulk patient assignments in database transactions. | System | `auth.repository.ts`, `users.repository.ts`, `patient-requests.routes.ts`, `assignments.repository.ts` |
| NFR-013 | The system shall write storage files atomically via temporary `.tmp` files, `fsync`, and rename, and check database (`SELECT 1`) and storage write/read/delete (`app.storage.ping()`) on `GET /health/ready` (`200` `ok` or `503` `degraded`). | System | `local-storage.ts`, `health.routes.ts` |
| NFR-014 | The system shall flush and close the Fastify server and database pool cleanly within `10,000` ms on shutdown signals (`close-with-grace`) and return generic `INTERNAL_ERROR` (`500`) envelopes without SQL text or stack traces on unhandled errors. | System | `server.ts`, `db.ts`, `error-handler.ts` |
| NFR-015 | The Flutter client shall retry queued offline checkup logs on connectivity restoration and every `15` seconds via a periodic timer. | System | `offline_sync_service.dart` |

### Usability and accessibility

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| NFR-016 | The Flutter client shall enforce a minimum interactive height of `48` logical pixels on `AppButton` and `AppTextField` (`96` for multiline fields), provide a password visibility toggle (`Show password` / `Hide password`), and clamp text scaling between `0.85` and `1.25`. | System | `app_button.dart`, `app_text_field.dart`, `app.dart` |
| NFR-017 | The Flutter client shall switch navigation layout at `720` px width (bottom bar below `720` px; left `NavigationRail` at `>= 720` px and extended rail at `>= 1024` px) and keep max content width at `880` px (`460` px for auth cards). | System | `responsive_shell.dart`, `app_spacing.dart` |

### Maintainability

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| NFR-018 | The server and validation layer shall share request/response Zod schemas, error codes (`ERROR_CATALOGUE`), limits, and coded constants from the `@healthcare/contracts` workspace package. | System | `package.json` (`backend`), `errors.ts`, `limits.ts`, `codes.ts` |

### Logging and privacy

| ID | Requirement | Actor | Source file |
|---|---|---|---|
| NFR-019 | The server shall attach an `x-request-id` header to every response, log structured events at `LOG_LEVEL`, and redact `req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.passwordHash`, `*.currentPassword`, `*.newPassword`, `*.temporaryPassword`, and `req.body` from logs. | System | `app.ts` |

---

## 6. External interfaces

| Interface | Type | Purpose | Details from code | Source file |
|---|---|---|---|---|
| **REST API** | Software / Network | Serves authentication, workers, patients, requests, assignments, logs, recordings, maps, reports, storage, and health endpoints. | JSON envelopes (`{ data }` / `{ data, meta }` / `{ error }`) under `/api/v1/*`, plus `/health`, `/health/ready`, and non-production `/docs` on `HOST:PORT` (default `0.0.0.0:3000`); Flutter client targets compile-time `API_URL` (default `http://localhost:3000`). | `app.ts`, `server.ts`, `api_client.dart`, `envelope.ts` |
| **PostgreSQL database** | Software / Network | Persistent relational data storage. | TCP connection via `pg` `Pool` and Drizzle ORM using `DATABASE_URL` (and `DATABASE_URL_TEST` for test database setup). | `db.ts`, `client.ts`, `env.ts` |
| **Local file storage** | Software / Hardware | Stores uploaded voice (`.m4a` / `.webm`) and video (`.mp4`) files. | `LocalStorageAdapter` reads/writes under `STORAGE_DIR` using keys `recordings/<YYYY>/<MM>/<workerId>/<recordingId>.<ext>` via signed `/api/v1/storage/upload/:token` and `/download/:token` (with HTTP byte-range `206` support). | `local-storage.ts`, `storage.routes.ts`, `recordings.service.ts` |
| **Device microphone** | Hardware | Captures mandatory voice notes. | Requested via `record` (`AudioRecorder`), mono AAC-LC at `64 kbps` (`m4a` on mobile/desktop, `audio/webm` on web); Android requires `RECORD_AUDIO`. | `recording_panel.dart`, `AndroidManifest.xml` |
| **Device camera** | Hardware | Captures optional video notes. | Accessed via `image_picker` (`ImageSource.camera`, `maxDuration: 20 s`) or `ImageSource.gallery`; Android requires `CAMERA`. | `video_panel.dart`, `AndroidManifest.xml` |
| **Device GPS / location** | Hardware | Captures visit coordinates and accuracy. | Accessed via `geolocator` (`LocationAccuracy.high`, `distanceFilter: 5`); Android requires `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION`. | `location_service.dart`, `AndroidManifest.xml` |
| **OpenStreetMap Nominatim** | Network (third-party) | Forward area geocoding (map pins) and reverse geocoding (visit addresses). | HTTPS GET to `nominatim.openstreetmap.org/reverse` (client & server) and `nominatim.openstreetmap.org/search` (client). | `location_service.dart`, `map_screen.dart`, `patient-logs.service.ts` |
| **OpenStreetMap tiles** | Network (third-party) | Renders map backgrounds in `MapScreen`. | HTTPS GET to `https://tile.openstreetmap.org/{z}/{x}/{y}.png` (cached under `map_tiles` on non-web targets). | `map_placeholder.dart` |
| **Twilio / SMS webhook** | Network (third-party) | Delivers 6-digit login OTPs via SMS when configured. | HTTPS POST to `api.twilio.com/2010-04-01/Accounts/<SID>/Messages.json` or JSON POST to `SMS_WEBHOOK_URL`. | `auth.service.ts` |
| **`ffmpeg` / `ffprobe`** | Software (subprocess) | Probes and normalizes uploaded audio/video for playback. | Invoked via `child_process.execFile` (`FFMPEG_PATH` / `FFPROBE_PATH` or `PATH`) with `60 s` / `10 s` timeouts. | `media-transcode.ts` |

---

## 7. Acceptance criteria

| Requirement ID | Criterion | How to check |
|---|---|---|
| **FR-001–FR-009** (Authentication & sessions) | Valid login returns tokens; `mustChangePassword = true` blocks other endpoints until changed; token reuse revokes all tokens; `Supervisor` (`30`) and `Health Worker` (`40`) cannot call admin endpoints. | Call `POST /api/v1/auth/login` with a new worker's temporary password; call `GET /api/v1/me/patients` and expect `AUTH_PASSWORD_CHANGE_REQUIRED` (`403`); change password via `POST /api/v1/auth/change-password`; reuse the old refresh token on `POST /api/v1/auth/refresh` and expect `AUTH_TOKEN_REUSED` (`401`); call `GET /api/v1/admin/workers` as level `30` or `40` and expect `FORBIDDEN` (`403`). |
| **FR-010–FR-014** (User management) | Administrators can create, list, inspect, and deactivate health workers; duplicate phones are rejected; deactivation revokes active refresh tokens. | Call `POST /api/v1/admin/workers` and verify `201` with `temporaryPassword`; repeat with the same phone and expect `CONFLICT` (`409`); call `PATCH /api/v1/admin/workers/:id/status` with `inactive` and confirm refresh fails. |
| **FR-015–FR-020** (Patient records) | Health workers see only assigned patients and can submit requests; administrators can filter all patients and approve/reject pending requests. | Call `GET /api/v1/patients/:id` as an unassigned worker and expect `PATIENT_NOT_ASSIGNED` (`403`); submit `POST /api/v1/me/patient-requests`, approve via `POST /api/v1/admin/patient-requests/:id/approve`, and verify the patient appears assigned to that worker. |
| **FR-021–FR-022** (Patient assignment) | Bulk assign updates up to `200` patients atomically and rejects non-worker or inactive targets; unassign clears assignments. | Call `POST /api/v1/admin/assignments` with an administrator ID and expect `INVALID_ASSIGNEE_ROLE` (`422`); call with an inactive worker ID and expect `WORKER_INACTIVE` (`409`); call with an active worker and expect `200`. |
| **FR-023–FR-030** (Checkup logs) | Retrying `POST /api/v1/patient-logs` with the same ID returns `200` without duplicating; mismatched ownership returns `409`; offline logs queue and sync on reconnect. | Submit a log twice with the same UUID `id` and expect `201` then `200`; submit the same `id` with a different `patientId` and expect `LOG_ALREADY_EXISTS` (`409`); save a log offline in the Flutter app and verify it syncs after restoring connectivity. |
| **FR-031–FR-032** (Vital signs) | Out-of-range vitals or unpaired/inverted blood pressure readings are rejected by client validation and database constraints. | Submit systolic BP without diastolic BP or diastolic `>=` systolic to `POST /api/v1/patient-logs`; expect `VALIDATION_ERROR` (`400`). |
| **FR-033–FR-038** (Recordings) | Voice warns at 13 min and auto-stops at 15 min; server rejects oversized/overlong uploads and checksum mismatches; valid uploads verify and play back. | Submit `POST /api/v1/recordings/upload-url` with `durationMs: 960000` (`kind: 'voice'`) and expect `RECORDING_TOO_LONG` (`422`); submit `sizeBytes: 11000000` (`kind: 'voice'`) and expect `RECORDING_TOO_LARGE` (`413`); upload mismatched bytes and call `/complete` to expect `RECORDING_VERIFICATION_FAILED` (`422`). |
| **FR-039–FR-041** (Location capture) | Coordinates and `location_status` follow consistency rules; `Save without location` saves `status = 2` with null coordinates. | Submit `location: { latitude: 12.9, longitude: 77.6, status: 2 }` to `POST /api/v1/patient-logs` and expect `VALIDATION_ERROR` (`400`); tap **Save without location** in the app and verify `locationStatus = 2` (`No fix`). |
| **FR-042–FR-043** (Maps) | Map endpoints return GeoJSON `FeatureCollection` scoped by role (`me` vs `admin`) up to `1000` features. | Call `GET /api/v1/me/map/logs` as a worker and verify only that worker's geocoded logs are returned; call `GET /api/v1/admin/map/logs` as an administrator and verify all geocoded logs return. |
| **FR-044–FR-047** (Statistics & reports) | Stats, admin summary, leaderboard, patient reports, notifications, and CSV/PDF exports match stored logs and filters. | Create an urgent checkup log with a voice recording, then call `GET /api/v1/me/stats` and `GET /api/v1/admin/reports/summary` and verify `totalLogs`, `urgentLogs`, and `voiceCoveragePct` update. |
| **FR-048** (Audit records) | Security, admin, log, recording, and report actions create `audit_events` rows with actor, action, IP, and timestamp. | Perform login, worker creation, and `GET /api/v1/admin/reports/patients/:id`, then verify matching `auth.login.success`, `worker.created`, and `report.patient.viewed` rows exist in `audit_events`. |
| **FR-049–FR-050** (Demo & setup data) | `seed.ts` populates `access_levels` and bootstrap admin; `seed-demo.ts` refuses to run in production. | Run `npm run db:seed` on a fresh database and verify 4 `access_levels` rows and 1 active admin; run `NODE_ENV=production npm run db:seed:demo` and expect exit code `1`. |
| **NFR-001–NFR-008** (Security) | Passwords use Argon2id; 5 bad logins lock the account; secrets `< 32` chars fail startup; Swagger `/docs` returns `404` in production; traversal keys are rejected. | Enter 5 wrong passwords on `POST /api/v1/auth/login` and expect `AUTH_ACCOUNT_LOCKED` (`423`); start server with `JWT_ACCESS_SECRET=short` and expect exit code `1`; start with `NODE_ENV=production` and request `GET /docs` to expect `404`. |
| **NFR-009–NFR-011** (Performance) | Requests above pagination (`100`), assignment batch (`200`), or media byte limits fail with expected HTTP errors. | Request `pageSize=101` on `GET /api/v1/admin/patients` or `201` IDs on `POST /api/v1/admin/assignments` and expect `VALIDATION_ERROR` (`400`). |
| **NFR-012–NFR-015** (Reliability) | `/health` and `/health/ready` report component status accurately; unhandled errors do not leak SQL or stack traces. | Request `GET /health/ready` with PostgreSQL and storage writable and expect `200`; make `STORAGE_DIR` read-only/missing or stop DB and expect `503` (`degraded`). |
| **NFR-016–NFR-017** (Usability) | Buttons and fields meet `48` px min height; layout switches at `720` px and `1024` px breakpoints; text scale clamps at `0.85`–`1.25`. | Inspect widget tree or resize the Flutter web window across `720` px and `1024` px and verify bottom bar vs. collapsed/extended `NavigationRail`. |
| **NFR-018** (Maintainability) | Backend package builds cleanly against `@healthcare/contracts` shared schemas and constants. | Run `npm run typecheck --workspace=@healthcare/contracts` and `npm run typecheck --workspace=@healthcare/backend` and expect exit code `0`. |
| **NFR-019** (Logging & privacy) | Responses include `x-request-id`; server logs omit passwords, authorization headers, cookies, and request bodies. | Send `POST /api/v1/auth/login` with a test password, inspect stdout logs, and verify `req.body` and password fields appear as `[REDACTED]` while `x-request-id` is present on the response. |
