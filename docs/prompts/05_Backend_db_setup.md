# Task: Backend and database for the patient-centred model (rev 0.5)

## Role
Act as a senior full-stack engineer and database designer. Favour boring, explicit, well-tested code over clever code. Keep every API consistent with every other API. Every error goes through one path. Every database change is a migration with a matching reference schema.

## Read first
- `docs/PRD.md` (rev 0.5, §3, §4, §5, §8, §10)
- `docs/TECHNICAL_PLAN.md` §3, §6, §8, §11
- `docs/DB_DESIGN.md` (this prompt supersedes its §5 decision 5 and the household design)
- `docs/sql/001_initial_schema.sql` (baseline, keep it)
- The current `backend/` from prompts 01 and 02

## Ground rules
- Do not edit migrations `0000`, `0001`, `0002`. Add `0003` only.
- Do not add libraries beyond the list in §2 without asking.
- Never log patient data, tokens or passwords. Never return stack traces outside development.
- Every time you change behaviour, add or update a test.
- If something in these instructions conflicts with the official docs for the installed version, follow the docs and report the change.

## 1. Shared contracts workspace (new)

Create `healthcare-project/packages/contracts/` as an npm workspace package, `@healthcare/contracts`. It holds the things both backend and mobile must agree on, and nothing else:
- `access-levels.ts`: `AccessLevel` and `AccessTitle` (numbers only).
- `codes.ts`: `LocationStatus`, `PatientSex`, `SyncStatus`, `RecordingKind`, `RecordingUploadStatus`, with labels.
- `limits.ts`: vital ranges, `VOICE_MAX_MS` = 900000, `VIDEO_MAX_MS` = 20000, `VIDEO_MAX_BYTES`, `VOICE_MAX_BYTES`, password minimum length, page size limits.
- `errors.ts`: the error code catalogue (see §3).
- `schemas/`: Zod schemas for every request and response body, grouped by feature (`auth.ts`, `patients.ts`, `logs.ts`, `recordings.ts`, `workers.ts`, `assignments.ts`, `reports.ts`, `common.ts`). Export inferred TypeScript types.

Root `package.json` declares `"workspaces": ["packages/*", "backend", "mobile"]`. Check the Expo docs for monorepo setup for the installed SDK before wiring mobile to it. If Metro cannot resolve the workspace package, stop and tell me; do not copy the file into two places silently.

## 2. Libraries
Backend, in addition to the current list: `@healthcare/contracts`, `uuid` (already present). Nothing else. Use Node's built-in `crypto` for tokens and HMAC, and `argon2` for passwords.

## 3. Error handling (one path for every API)

- `src/shared/errors/app-error.ts`: `AppError(code, status, message, details?)`. Codes come from the catalogue only.
- `src/shared/errors/catalogue.ts`: every error code, its HTTP status, and its safe, user-facing message. Example codes: `AUTH_INVALID_CREDENTIALS` (401), `AUTH_ACCOUNT_LOCKED` (423), `AUTH_TOKEN_EXPIRED` (401), `AUTH_TOKEN_REUSED` (401), `AUTH_PASSWORD_CHANGE_REQUIRED` (403), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `VALIDATION_ERROR` (400), `PATIENT_NOT_ASSIGNED` (403), `WORKER_INACTIVE` (409), `LOG_ALREADY_EXISTS` (409), `RECORDING_TOO_LONG` (422), `RECORDING_TOO_LARGE` (413), `RECORDING_NOT_UPLOADED` (409), `RECORDING_ALREADY_EXISTS` (409), `INTERNAL_ERROR` (500).
- The global error handler maps: `AppError` → its code and status; Zod validation → `VALIDATION_ERROR` with `details` listing `{ path, message }`; Fastify and body-parser errors → the matching catalogue code; anything else → `INTERNAL_ERROR`, logged with the request ID, returned without detail.
- Response envelope for errors (unchanged from prompt 01): `{ "error": { "code", "message", "details", "requestId" } }`.
- Success envelope: a single resource returns `{ "data": {...} }`. A list returns `{ "data": [...], "meta": { "page", "pageSize", "total" } }`.
- Lists accept `page` (default 1) and `pageSize` (default 25, max 100). Offset paging is acceptable at this scale; note cursor paging as a future item.
- Every handler returns through the envelope helpers. No route returns a bare object.

## 4. Module layout (one pattern for every feature)

```
backend/src/modules/<feature>/
├── <feature>.routes.ts       # HTTP only: parse, call service, return envelope
├── <feature>.service.ts      # business rules and access checks; transactions
├── <feature>.repository.ts   # Drizzle queries only; no business rules
└── <feature>.test.ts         # service tests (and route tests where the route adds logic)
```

Features: `auth`, `users` (admin: workers), `patients`, `assignments`, `patient-logs`, `recordings`, `storage`, `maps`, `reports`, `audit`, `health`.

Rules:
- Routes never touch the database. Repositories never check permissions. Services never read `request`.
- Every route declares its Zod schemas for body, params and query, and a response schema, so OpenAPI is generated from the same source.
- Route paths use the existing `/api/v1` prefix. Health and storage-signed routes keep their current paths.

## 5. Database: migration `0003_patient_centred_model`

Reference: create `docs/sql/002_patient_centred_schema.sql`, a complete standalone schema equal to the final state of baseline + `0003`. This is the reference the equivalence check uses.

**Remove:**
- Table `households`, and every reference to it.
- On `patient_logs`: `household_id`, `patient_name`, `patient_age_years`, `patient_sex`, `patient_phone`, `chief_complaint`, `consent_given`, `consent_at`, `device_id` (keep if already populated, else remove; document the choice), and the old `patient_logs_follow_up_consistent` / consent constraints as needed.

**Add `patients`:**
- `id uuid PK` (no default), `full_name varchar(150) NOT NULL`, `age_years smallint NOT NULL CHECK (age_years BETWEEN 0 AND 130)`, `sex smallint NOT NULL CHECK (sex IN (0,1,2,9))`, `phone varchar(20) UNIQUE NULL` (E.164 check, same regex as users), `address_line varchar(255) NOT NULL`, `locality varchar(100) NOT NULL`, `city varchar(100) NOT NULL`, `postal_code varchar(12) NOT NULL`, `assigned_worker_id uuid NULL REFERENCES users(id)`, `created_at`, `updated_at` with the shared trigger.
- Indexes: `(assigned_worker_id)` partial `WHERE assigned_worker_id IS NOT NULL`; `(city, locality, postal_code)`; `(sex)`; GIN trigram on `full_name`.
- Assignment rule enforced in the service, and by a trigger `patients_assignee_must_be_health_worker` that raises if the assigned user's `access_level` is not 40. Test both.

**Change `patient_logs` (keep the name):**
- Add `patient_id uuid NOT NULL REFERENCES patients(id)`. Only the new migration, not existing data, so the table is created empty for this step or data is backfilled from the demo seed (see §8).
- Keep `id` (client UUIDv7, no default), `health_worker_id`, `client_created_at`, `created_at`, `updated_at`, `notes varchar(1000)`, `is_urgent`, `follow_up_required`, `follow_up_date`.
- Add vitals, all nullable, with CHECKs and names:
  - `spo2_percent smallint` 0 to 100
  - `bp_systolic_mmhg smallint` 50 to 300
  - `bp_diastolic_mmhg smallint` 30 to 200
  - `heart_rate_bpm smallint` 20 to 300
  - `blood_glucose_mmol_l numeric(4,1)` 0.5 to 50.0
  - `patient_logs_bp_pair`: both BP values set or both null, and diastolic < systolic when set
- Location (existing columns kept): `latitude`, `longitude`, `location_accuracy_m`, `location_captured_at`, `location_status`, `location_is_mocked`. Consistency check kept.
- Add `received_at timestamptz NOT NULL DEFAULT now()` (server receipt time, as in PRD §8).
- Indexes: `(patient_id, client_created_at DESC)`, `(health_worker_id, client_created_at DESC)`, `(client_created_at DESC)`, `(latitude, longitude)` partial, `(follow_up_date)` partial, `(client_created_at DESC)` partial `WHERE is_urgent`.

**Change `recordings`:**
- Add `kind smallint NOT NULL CHECK (kind IN (1,2))`: 1 voice, 2 video. Existing rows, if any, default to 1 in the migration only.
- Add `UNIQUE (patient_log_id, kind)`. One voice note and one video note per log.
- Replace `duration_ms` check with a per-kind check: voice ≤ 900000, video ≤ 21000 (20 s plus stop latency). The app enforces 20 s; the database guard is a backstop.
- Keep `storage_key`, `sha256`, `size_bytes`, `upload_status`, `uploaded_at`. Add `mime_type` default per kind is set by the service, not the database.

**Keep unchanged:** `access_levels`, `users`, `refresh_tokens`, `audit_events`, the `v_users` view, `haversine_m()`.

Update the `v_users` view if needed. Add a view `v_patient_summary` (patient plus `assigned_worker_name`, `last_log_at`) for the admin list.

**Drizzle:** update `backend/src/db/schema/` to match `002` exactly. Run the schema diff against `002`, then `db:migrate` on both databases. Migration check: a fresh database built from migrations must equal a fresh database loaded from `002`, apart from ordering.

## 6. Authentication and sessions

- Login: `POST /api/v1/auth/login` (phone, password). Access token: JWT, 15 minutes, claims `sub` and `lvl`. Refresh token: opaque 256-bit random, stored as SHA-256 hash, 30 days.
- Refresh rotation: `POST /api/v1/auth/refresh` marks the old token as replaced and issues a new one. If a token that was already rotated is presented again, revoke every active refresh token for that user and return `AUTH_TOKEN_REUSED`.
- Logout: `POST /api/v1/auth/logout` revokes the presented refresh token.
- `GET /api/v1/auth/me` returns the user with `accessLevel` and `accessTitle` from the view.
- `POST /api/v1/auth/change-password` requires the current password. Clears `must_change_password` and revokes other sessions.
- Lockout: after 5 failed logins, `locked_until` = now + 15 minutes, returns `AUTH_ACCOUNT_LOCKED`. Reset the counter on success. Login errors never reveal whether the phone exists.
- Users with `must_change_password = true` can only call `/auth/me`, `/auth/change-password` and `/auth/logout`. Everything else returns `AUTH_PASSWORD_CHANGE_REQUIRED`.
- Rate limit `/auth/*` per IP (stricter than the global limit).
- Inactive users (`is_active = false`) cannot log in and their refresh tokens are revoked on deactivation.

## 7. API surface

All under `/api/v1`. Every response uses the envelopes in §3. Access level in brackets. "Own" means the patient is assigned to the caller, or the log was written by the caller.

**Auth**
- `POST /auth/login` (public), `POST /auth/refresh` (public, with refresh token), `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`

**Admin: health workers** (AD)
- `GET /admin/workers?q&status&page&pageSize`: list with visit counts
- `POST /admin/workers`: create with temporary password, `must_change_password = true`. Response shows the temporary password once, and is audited.
- `GET /admin/workers/:workerId`
- `PATCH /admin/workers/:workerId/status`: body `{ "status": "active" | "inactive" }`. Deactivation revokes refresh tokens and is audited.

**Admin: patients and assignment** (AD)
- `GET /admin/patients?q&locality&city&postalCode&ageMin&ageMax&sex&assigned=true|false|<workerId>&page&pageSize`: list with `assignedWorker` summary and `lastLogAt`
- `POST /admin/assignments`: body `{ "patientIds": [uuid], "healthWorkerId": uuid }`. Max 200 patients per call. Atomic: all or none. Reassignment replaces the previous worker. Each change is an audit event. Returns the updated patients.
- `DELETE /admin/assignments`: body `{ "patientIds": [uuid] }`. Unassigns. Audited.
- `GET /admin/patients/filters`: distinct localities, cities and postal codes, for the filter UI.

**Health worker** (HW, own assigned patients only)
- `GET /me/patients?q&locality&page&pageSize`
- `GET /patients/:patientId`: patient details (AD or assigned worker). Audited when an admin views it.
- `GET /patients/:patientId/logs?page&pageSize`: logs newest first (AD or assigned worker)

**Logs** 
- `POST /patient-logs` (HW): body includes the client-generated `id`, `patientId`, `clientCreatedAt`, vitals, flags, notes, location, and the recording references that are uploaded later. Rules: the patient must be assigned to the caller (`PATIENT_NOT_ASSIGNED`), the worker must be active (`WORKER_INACTIVE`). Idempotent: if the same `id` exists for the same worker, return `200` with the existing log. If it exists for someone else, `LOG_ALREADY_EXISTS` (409). Otherwise `201`.
- `GET /patient-logs/:logId` (HW own, or AD). Admin reads are audited.
- `GET /admin/logs?workerId&patientId&from&to&urgent&followUp&q&page&pageSize`

**Recordings**
- `POST /recordings/upload-url` (HW own log): body `{ "logId", "kind": "voice" | "video", "sizeBytes", "sha256", "durationMs", "mimeType" }`. Validates kind limits and size, creates a `recordings` row with `upload_status = 0`, returns `{ recordingId, uploadUrl, expiresAt }`. Upload URL valid 15 minutes. If the log already has a recording of that kind, `RECORDING_ALREADY_EXISTS` (409).
- The client then `PUT`s the bytes to `uploadUrl` (the storage module, §8).
- `POST /recordings/:recordingId/complete` (HW own): the server reads the stored file, checks its size and SHA-256 against the declared values, and sets `upload_status = 1` and `uploaded_at`. Mismatch sets status 2 and returns `RECORDING_VERIFICATION_FAILED`, with the file removed.
- `GET /recordings/:recordingId/playback-url` (HW own, or AD). Returns a 5-minute signed GET URL. Audited.

**Maps and reports**
- `GET /me/map/logs?from&to`: GeoJSON points of this worker's logs with status 0 or 1 only
- `GET /admin/map/logs?from&to&workerId&urgent&followUp&bbox` (GeoJSON, `mode=points`)
- `GET /me/stats?from&to`: personal KPIs from `PRD §6.1`
- `GET /admin/reports/summary?from&to`: cumulative KPIs from `PRD §6.2`
- `GET /admin/reports/workers?from&to`: leaderboard
- `GET /admin/reports/patients/:patientId`: patient report from `PRD §6.3`, audited

**System**: `GET /health`, `GET /health/ready`, `GET /docs` (non-production).

## 8. Storage, local driver, demo data

- Recordings are saved on the backend's disk under `STORAGE_DIR`, with key `recordings/{yyyy}/{mm}/{healthWorkerId}/{recordingId}.{m4a|mp4}`. Keys are built by the server, never from client input.
- The `local` driver keeps the signed `PUT` and `GET` routes from prompt 02. Add a per-upload size limit taken from the signed claim.
- Make the body limit per route match `VIDEO_MAX_BYTES` and `VOICE_MAX_BYTES`, with the larger one applied only to the upload route.
- Files are written with mode `0600` and never served by static middleware.
- Add a `db:seed:demo` script (`src/scripts/seed-demo.ts`) that loads `demo-data.json`:
  - It is refused when `NODE_ENV=production`.
  - It is idempotent: uses `ON CONFLICT (id) DO UPDATE` for patients and workers, and `DO NOTHING` for logs.
  - Creates the demo worker and admin accounts with passwords from `DEMO_WORKER_PASSWORD` and `DEMO_ADMIN_PASSWORD` in `.env`. The admin and workers are created with `must_change_password = false` only for the demo accounts, and the script prints that it did so.
  - Writes an audit event `demo.seeded`.
  - Never prints passwords.
- Put `demo-data.json` in `backend/src/scripts/fixtures/`. Do not change its content.

## 9. Audit

Audit events are written for: login success and failure (without the password), lockout, logout, password change, user creation, status change, password reset, assignment and unassignment, admin reads of a patient or a log, recording playback URL issued, recording upload completed, and demo seed. Metadata is a small JSON object with IDs, never personal data.

## 10. Tests

- Unit tests for every service: happy path, each access rule, each error code.
- Integration tests against `healthcare_test`: login and refresh rotation, reuse detection, lockout, password-change gate, assignment bulk all-or-nothing, idempotent log creation, recording upload limits (duration and size), recording verification mismatch, admin filters, and the assignee trigger.
- A test that the error handler never returns a stack trace or raw database message.
- `npm test`, `npm run typecheck`, `npm run lint` all pass.

## 11. Verification (run and report)
1. `npm run db:migrate` on `healthcare` and `healthcare_test`. Running again is a no-op.
2. Schema equivalence: `pg_dump` of a database built from migrations against one loaded from `docs/sql/002_patient_centred_schema.sql`. Show the diff.
3. `npm run db:seed` then `npm run db:seed:demo`. Run the demo seed twice.
4. In `psql`: `SELECT count(*) FROM patients;` returns 30. Asha's patients: 8. Unassigned: 2.
5. Start the server and `curl` through: login, `me`, admin patient list with `locality=Koramangala`, bulk assign two unassigned patients to Meera, then confirm `GET /me/patients` for Meera shows them.
6. `GET /docs` lists every route above.

## 12. Report back
- Tree of `backend/src/modules/` and `packages/contracts/src/`.
- Migration `0003` (SQL) and the schema diff result.
- Test results, and the error catalogue.
- Anything you changed from this prompt, and why.