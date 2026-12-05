# Healthcare Field Logging App — API Reference

> **Source of truth** for `@healthcare/contracts`, `@healthcare/backend`, `@healthcare/mobile`, and future web clients.  
> Base prefix for all versioned endpoints: **`/api/v1`**. Interactive OpenAPI docs at runtime: **`GET /docs`** (JSON at `GET /docs/json`).

---

## §0 Changelog

| Revision | Date | Notes |
|---|---|---|
| `0.5.0` | `2026-12-01` | Patient-centred data model (`patients`, vitals on `patient_logs`, dual `voice`/`video` `recordings`, admin assignment workflows). |
| `0.5.1` | `2026-12-03` | Aligned backend with contract; unassign route renamed to `POST /admin/assignments/unassign`; map responses wrapped in `data`. |
| `0.6.0` | `2026-12-04` | Added `patient-requests` onboarding/approval workflow, optional `location.address` / `locationAddress` reverse-geocoded field on `patient_logs`, OTP auth endpoints, and unified Flutter client. |

---

## §1 Request & Response Envelopes, Auth & Headers

### 1.1 Response Envelopes
- **Single resource (`200` / `201`)**:
  ```json
  { "data": { ... } }
  ```
- **Paginated list (`200`)**:
  ```json
  {
    "data": [ ... ],
    "meta": { "page": 1, "pageSize": 25, "total": 30 }
  }
  ```
- **Error (`4xx` / `5xx`)**:
  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human-readable error message",
      "details": [{ "path": "field", "message": "Reason" }],
      "requestId": "uuid-or-header"
    }
  }
  ```
  `details` is **always an array** (empty `[]` when no field details apply).
- **Exceptions**: `GET /health` and `GET /health/ready` intentionally omit `{ "data": ... }` (see §9), and binary signed-URL transfers (`PUT /api/v1/storage/upload/:token`, `GET /api/v1/storage/download/:token`) return `204 No Content` / raw media stream.

### 1.2 Authentication & Access Levels
- Bearer JWT access token in `Authorization: Bearer <accessToken>` (15-minute default TTL).
- Refresh tokens are opaque, rotated on every `POST /auth/refresh`, stored hashed (`SHA-256`) in PostgreSQL, and reuse triggers full session family revocation (`AUTH_TOKEN_REUSED`).
- **Role hierarchy** (lower integer = higher privilege, defined in `@healthcare/contracts`):
  - `10` — `Super Administrator`
  - `20` — `Administrator` (`adminOnly` guard checks `accessLevel <= 20`)
  - `30` — `Supervisor`
  - `40` — `Health Worker`
- **First-login password gate**: While `user.mustChangePassword === true`, only `GET /auth/me`, `POST /auth/change-password`, and `POST /auth/logout` are allowed; all other authenticated endpoints return `403 AUTH_PASSWORD_CHANGE_REQUIRED`.
- **Correlation header**: Optional `x-request-id` request header is echoed on every response (`x-request-id`).

---

## §2 Error Catalogue

Defined in `packages/contracts/src/errors.ts` (`ERROR_CATALOGUE`). Services and routes only emit codes from this catalogue; unknown internal/DB failures log server-side and return `500 INTERNAL_ERROR` with no SQL text, constraint names, or stack traces.

| Code | HTTP Status | Default Message |
|---|---|---|
| `AUTH_INVALID_CREDENTIALS` | `401` | Phone number or password is incorrect. |
| `AUTH_ACCOUNT_LOCKED` | `423` | Account is temporarily locked due to repeated failed login attempts. Try again later. |
| `AUTH_TOKEN_EXPIRED` | `401` | Authentication token has expired. |
| `AUTH_TOKEN_INVALID` | `401` | Invalid or missing authentication token. |
| `AUTH_TOKEN_REUSED` | `401` | Session expired due to token reuse. Please sign in again. |
| `AUTH_PASSWORD_CHANGE_REQUIRED` | `403` | You must change your temporary password before continuing. |
| `AUTH_CURRENT_PASSWORD_INVALID` | `401` | Current password is incorrect. |
| `FORBIDDEN` | `403` | You do not have permission to perform this action. |
| `NOT_FOUND` | `404` | Requested resource was not found. |
| `CONFLICT` | `409` | The request conflicts with the current state of the resource. |
| `VALIDATION_ERROR` | `400` | Request validation failed. |
| `BAD_REQUEST` | `400` | Malformed request. |
| `PAYLOAD_TOO_LARGE` | `413` | Request payload exceeds the maximum allowed size. |
| `UNSUPPORTED_MEDIA_TYPE` | `415` | Unsupported media type. |
| `RATE_LIMITED` | `429` | Too many requests. Please try again later. |
| `PATIENT_NOT_ASSIGNED` | `403` | This patient is not assigned to you. |
| `WORKER_INACTIVE` | `409` | Health worker account is inactive. |
| `INVALID_ASSIGNEE_ROLE` | `422` | Patients can only be assigned to an active health worker. |
| `LOG_ALREADY_EXISTS` | `409` | A checkup log with this ID already exists. |
| `RECORDING_TOO_LONG` | `422` | Recording duration exceeds the maximum allowed limit. |
| `RECORDING_TOO_LARGE` | `413` | Recording size exceeds the maximum allowed limit. |
| `RECORDING_NOT_UPLOADED` | `409` | Recording file has not been uploaded yet. |
| `RECORDING_ALREADY_EXISTS` | `409` | A recording of this kind already exists for this log. |
| `RECORDING_VERIFICATION_FAILED` | `422` | Uploaded recording failed size or checksum verification. |
| `INTERNAL_ERROR` | `500` | An unexpected internal error occurred. |

---

## §3 Data Conventions & Validation Limits

- **Naming**: All JSON request/response fields use `camelCase`.
- **IDs**: UUID strings (`uuidSchema`). Client generates UUID for `POST /patient-logs` (`id`) to support idempotent offline retries.
- **Phones**: E.164 strings matching `/^\+[1-9][0-9]{6,14}$/`.
- **Timestamps**: UTC ISO-8601 strings with offset (`2026-12-03T08:00:00.000Z`). Dates use `YYYY-MM-DD`.
- **Nulls & Vitals**: Unmeasured vital keys (`spo2Percent`, `bpSystolicMmHg`, `bpDiastolicMmHg`, `heartRateBpm`, `bloodGlucoseMmolL`) and `notes`, `followUpDate`, `latitude`, `longitude`, `locationAccuracyM`, `locationCapturedAt`, `locationAddress` are **always present** on serialized `PatientLogDto` objects with explicit `null` when unmeasured. On `POST /patient-logs`, all vitals and `notes` are optional (the Flutter client enforces mandatory voice recording before saving).
- **BP Consistency**: `bpSystolicMmHg` and `bpDiastolicMmHg` must either both be provided or both be `null`, and when provided `bpDiastolicMmHg < bpSystolicMmHg`.
- **Location Consistency**: `latitude` and `longitude` must both be `null` iff `location.status` is `2` (`NO_FIX`) or `3` (`PERMISSION_DENIED`), and both non-null iff status is `0` (`OK`) or `1` (`LOW_ACCURACY`). Optional `location.address` stores a readable reverse-geocoded address (when omitted and coordinates are present, the backend falls back to Nominatim reverse geocoding).

### Domain Limits & Codes (`packages/contracts/src/limits.ts`, `codes.ts`)
- **Pagination**: `page >= 1` (default `1`), `pageSize` `1..100` (default `25`).
- **Assignment batch size**: `1..200` patient IDs (`MAX_ASSIGNMENT_BATCH = 200`).
- **Vitals**: `spo2Percent` `0..100`; `bpSystolicMmHg` `50..300`; `bpDiastolicMmHg` `30..200`; `heartRateBpm` `20..300`; `bloodGlucoseMmolL` `0.5..50.0`; `notes` max `1000` chars.
- **Recordings**:
  - `voice`: max `900000` ms (15 min), max `10485760` bytes (10 MiB), `kind = 'voice'` (`1` in DB).
  - `video`: client max `20000` ms (20 s; DB hard ceiling `21000` ms), max `52428800` bytes (50 MiB), `kind = 'video'` (`2` in DB).
  - `uploadStatus`: `0` (`PENDING`), `1` (`UPLOADED`), `2` (`FAILED`).
- **Sex (`PatientSex`, ISO/IEC 5218)**: `0` Not known, `1` Male, `2` Female, `9` Not applicable.
- **Location status (`LocationStatus`)**: `0` Ok (`<= 50m`), `1` Low accuracy (`> 50m`), `2` No fix, `3` Permission denied.

---

## §4 Auth Endpoints (`/api/v1/auth`)

| ID | Method & Path | Access | Summary | Status |
|---|---|---|---|---|
| §4.1 | `POST /api/v1/auth/login` | Public | Authenticate with phone & password (rate-limited; locks 15m after 5 bad attempts) | Built |
| §4.2 | `POST /api/v1/auth/refresh` | Public | Rotate refresh token and issue fresh session; revoked token replay revokes all sessions | Built |
| §4.3 | `POST /api/v1/auth/logout` | Any auth | Revoke supplied refresh token | Built |
| §4.4 | `GET /api/v1/auth/me` | Any auth | Fetch current authenticated `UserProfile` | Built |
| §4.5 | `POST /api/v1/auth/change-password` | Any auth | Change password (clears `mustChangePassword` and revokes existing refresh tokens) | Built |
| §4.6 | `POST /api/v1/auth/login-otp` | Public | Authenticate via phone + OTP code | Built (UI hidden) |
| §4.7 | `POST /api/v1/auth/otp/request` | Public | Request SMS/verification OTP code for a phone number | Built (UI hidden) |
| §4.8 | `POST /api/v1/auth/otp/verify` | Public | Verify an OTP code | Built (UI hidden) |

**Contract schemas (`packages/contracts/src/schemas/auth.ts`):**
- `POST /auth/login`: body `loginRequestSchema` (`{ phone, password }`) -> `200` `envelopeSchema(authSessionDataSchema)` (`{ accessToken, refreshToken, expiresInSeconds, user: UserProfile }`). Errors: `VALIDATION_ERROR`, `AUTH_INVALID_CREDENTIALS`, `AUTH_ACCOUNT_LOCKED`, `FORBIDDEN` (inactive account), `RATE_LIMITED`.
- `POST /auth/refresh`: body `refreshRequestSchema` (`{ refreshToken }`) -> `200` `envelopeSchema(authSessionDataSchema)`. Errors: `VALIDATION_ERROR`, `AUTH_TOKEN_INVALID`, `AUTH_TOKEN_EXPIRED`, `AUTH_TOKEN_REUSED`, `RATE_LIMITED`.
- `POST /auth/logout`: body `logoutRequestSchema` (`{ refreshToken }`) -> `200` `{ data: { success: true } }`. Errors: `AUTH_TOKEN_INVALID`, `AUTH_TOKEN_EXPIRED`.
- `GET /auth/me`: `200` `envelopeSchema(userProfileSchema)`. Errors: `AUTH_TOKEN_INVALID`, `AUTH_TOKEN_EXPIRED`.
- `POST /auth/change-password`: body `changePasswordRequestSchema` (`{ currentPassword, newPassword }`) -> `200` `envelopeSchema(userProfileSchema)`. Errors: `VALIDATION_ERROR`, `AUTH_CURRENT_PASSWORD_INVALID`, `AUTH_TOKEN_INVALID`.

---

## §5 Admin Endpoints (`/api/v1/admin`)

All endpoints in §5 require `accessLevel <= 20` (`Administrator` or `Super Administrator`). Non-admin callers receive `403 FORBIDDEN`.

| ID | Method & Path | Access | Summary | Status |
|---|---|---|---|---|
| §5.1 | `GET /api/v1/admin/workers` | Admin | Paginated list of health workers (`?q=&status=active\|inactive&page=&pageSize=`) | Built |
| §5.2 | `POST /api/v1/admin/workers` | Admin | Create health worker (`mustChangePassword: true`), returns worker + one-time temp password | Built |
| §5.3 | `GET /api/v1/admin/workers/:workerId` | Admin | Get single health worker summary (`assignedPatientCount`, `logCount`) | Built |
| §5.4 | `PATCH /api/v1/admin/workers/:workerId/status` | Admin | Activate or deactivate worker; deactivation revokes active refresh tokens | Built |
| §5.5 | `GET /api/v1/admin/patients` | Admin | Filter/search all patients (`q`, `locality`, `city`, `postalCode`, `ageMin`, `ageMax`, `sex`, `assigned`) | Built |
| §5.6 | `GET /api/v1/admin/patients/filters` | Admin | Distinct sorted `localities`, `cities`, `postalCodes` | Built |
| §5.7 | `POST /api/v1/admin/assignments` | Admin | Atomically assign `1..200` patients to an active Health Worker (`40`) | Built |
| §5.8 | `POST /api/v1/admin/assignments/unassign` | Admin | Atomically clear `assignedWorkerId` for `1..200` patients | Built |
| §5.9 | `GET /api/v1/admin/logs` | Admin | Search & filter all checkup logs (`workerId`, `patientId`, `from`, `to`, `urgent`, `followUp`, `q`) | Built |
| §5.10 | `GET /api/v1/admin/patient-requests` | Admin | List worker-submitted patient onboarding requests (`?status=pending\|approved\|rejected`) | Built |
| §5.11 | `POST /api/v1/admin/patient-requests/:requestId/approve` | Admin | Approve request, create patient record assigned to requesting worker | Built |
| §5.12 | `POST /api/v1/admin/patient-requests/:requestId/reject` | Admin | Reject patient request with optional `reviewNote` | Built |

**Key contract details (`workers.ts`, `patients.ts`, `assignments.ts`, `logs.ts`):**
- **§5.1**: Response `listEnvelopeSchema(workerSummarySchema)`.
- **§5.2**: Body `createWorkerRequestSchema` (`{ fullName, phone, temporaryPassword? }`) -> `201` `envelopeSchema(createWorkerDataSchema)`. Duplicate phone -> `409 CONFLICT`.
- **§5.4**: Body `updateWorkerStatusRequestSchema` (`{ status: 'active' | 'inactive' }`) -> `200` `envelopeSchema(workerSummarySchema)`. Missing worker -> `404 NOT_FOUND`.
- **§5.5**: Query `adminPatientListQuerySchema` (`assigned` accepts `'assigned'`, `'unassigned'`, or worker UUID) -> `200` `listEnvelopeSchema(patientSchema)`.
- **§5.6**: Response `200` `envelopeSchema(patientFiltersDataSchema)`.
- **§5.7**: Body `assignPatientsRequestSchema` (`{ patientIds, healthWorkerId }`) -> `200` `envelopeSchema(assignmentResultDataSchema)` (`{ updatedCount, patients }`). Errors: `VALIDATION_ERROR`, `NOT_FOUND`, `INVALID_ASSIGNEE_ROLE` (`422`), `WORKER_INACTIVE` (`409`).
- **§5.8**: Body `unassignPatientsRequestSchema` (`{ patientIds }`) -> `200` `envelopeSchema(assignmentResultDataSchema)` (`{ updatedCount, patients }`). Errors: `VALIDATION_ERROR`, `NOT_FOUND`.
- **§5.9**: Query `adminLogListQuerySchema` -> `200` `listEnvelopeSchema(patientLogSchema)`.

---

## §6 Field Worker, Patients, Logs & Recordings

| ID | Method & Path | Access | Summary | Status |
|---|---|---|---|---|
| §6.1 | `GET /api/v1/me/patients` | Any auth | Paginated patients assigned to `req.user.id` (`?q=&locality=&page=&pageSize=`) | Built |
| §6.2 | `GET /api/v1/patients/:patientId` | Worker (own) / Admin | Single patient profile (`403 PATIENT_NOT_ASSIGNED` if not assigned to worker) | Built |
| §6.3 | `GET /api/v1/patients/:patientId/logs` | Worker (own) / Admin | Paginated checkup logs for patient, newest first | Built |
| §6.4 | `POST /api/v1/patient-logs` | Worker (own) / Admin | Create checkup log (`201` new, `200` identical retry by same worker) | Built |
| §6.5 | `GET /api/v1/patient-logs/:logId` | Worker (own) / Admin | Checkup log detail + recordings (admin view audited) | Built |
| §6.6 | `POST /api/v1/recordings/upload-url` | Worker (own) / Admin | Reserve recording slot & mint 15-min signed `PUT` URL (`201`) | Built |
| §6.7 | `PUT /api/v1/storage/upload/:token` | Signed URL | Binary upload endpoint for local storage driver (`204 No Content`) | Built |
| §6.8 | `POST /api/v1/recordings/:recordingId/complete` | Worker (own) / Admin | Verify uploaded file size + SHA-256 and mark `UPLOADED` (`1`) or `FAILED` (`2`) | Built |
| §6.9 | `GET /api/v1/recordings/:recordingId/playback-url` | Worker (own) / Admin | Mint 5-min signed playback URL for uploaded recording (audited) | Built |
| §6.10 | `GET /api/v1/storage/download/:token` | Signed URL | Stream recording bytes (`audio/mp4` / `video/mp4`) with `Cache-Control: no-store` | Built |
| §6.11 | `POST /api/v1/me/patient-requests` | Any auth | Submit a new patient onboarding request for admin approval | Built |
| §6.12 | `GET /api/v1/me/patient-requests` | Any auth | List caller's own submitted patient onboarding requests | Built |

**Contract & behaviour notes (`patients.ts`, `logs.ts`, `recordings.ts`):**
- **§6.4**: Body `createPatientLogRequestSchema`. Re-posting the same `id` + `patientId` from the owning worker returns `200` with the existing log; reusing an existing `id` for another patient/worker returns `409 LOG_ALREADY_EXISTS`. Posting to an unassigned patient returns `403 PATIENT_NOT_ASSIGNED`.
- **§6.6**: Body `createUploadUrlRequestSchema` (`{ logId, kind: 'voice' | 'video', sizeBytes, sha256, durationMs, mimeType }`) -> `201` `envelopeSchema(uploadUrlDataSchema)`. Errors: `RECORDING_TOO_LONG` (`422`), `RECORDING_TOO_LARGE` (`413`), `RECORDING_ALREADY_EXISTS` (`409`), `PATIENT_NOT_ASSIGNED` (`403`), `NOT_FOUND` (`404`).
- **§6.8**: Returns `200` `envelopeSchema(completeRecordingDataSchema)`. Missing file -> `409 RECORDING_NOT_UPLOADED`. Size/hash mismatch marks DB status `2` and returns `422 RECORDING_VERIFICATION_FAILED`.
- **§6.9**: Returns `200` `envelopeSchema(playbackUrlDataSchema)`. Non-uploaded recording -> `409 RECORDING_NOT_UPLOADED`.

---

## §7 Maps (`/api/v1/me/map`, `/api/v1/admin/map`)

All GeoJSON responses are wrapped in `{ "data": FeatureCollection }` where every Feature has `geometry.type = "Point"` and `geometry.coordinates = [longitude, latitude]`.

| ID | Method & Path | Access | Summary | Status |
|---|---|---|---|---|
| §7.1 | `GET /api/v1/me/map/logs` | Any auth | GeoJSON `FeatureCollection` of caller's geocoded logs (`from`, `to`, `urgent`, `followUp`, `bbox`) | Built |
| §7.2 | `GET /api/v1/admin/map/logs` | Admin | GeoJSON `FeatureCollection` across all workers (`+workerId`) | Built |

- **`bbox` format**: `minLng,minLat,maxLng,maxLat` (4 comma-separated numbers within `[-180..180]`, `[-90..90]`, `min <= max`; invalid throws `400 VALIDATION_ERROR`).
- **Response schema**: `envelopeSchema(geoJsonFeatureCollectionSchema)`.

---

## §8 Reports & Analytics

| ID | Method & Path | Access | Summary | Status |
|---|---|---|---|---|
| §8.1 | `GET /api/v1/me/stats` | Any auth | Worker activity KPIs, coverage %, vitals averages, daily log counts (`from`, `to`) | Built |
| §8.2 | `GET /api/v1/admin/reports/summary` | Admin | Organization KPIs: patient/assignment/worker counts, coverage %, daily counts (`from`, `to`) | Built |
| §8.3 | `GET /api/v1/admin/reports/workers` | Admin | Per-worker breakdown leaderboard array (`{ data: WorkerLeaderboardRow[] }`) | Built |
| §8.4 | `GET /api/v1/admin/reports/patients/:patientId` | Admin | Patient profile + full checkup log history report (audited as `report.patient.viewed`) | Built |

---

## §9 Health & Readiness (Unenveloped)

Health probes sit outside `/api/v1` and intentionally return raw JSON without `{ "data": ... }` for standard load-balancer compatibility:

| ID | Method & Path | Access | Summary | Status |
|---|---|---|---|---|
| §9.1 | `GET /health` | Public | Liveness probe returning `{ status: 'ok', version, uptime }` | Built |
| §9.2 | `GET /health/ready` | Public | Readiness probe verifying PostgreSQL (`SELECT 1`) and `StorageAdapter.ping()` (`200 ok` / `503 degraded`) | Built |
