# Annexure A: Database Tables

## Document control

| Field | Value |
|---|---|
| Document ID | ANNEX-A |
| Title | Annexure A: Database Tables |
| Project | Healthcare Field Logging App |
| Version | 1.0 |
| Status | Draft |
| Date | 5 December 2026 |
| Source files | `access-levels.ts` (schema)<br>`users.ts`<br>`refresh-tokens.ts`<br>`patients.ts`<br>`patient-requests.ts`<br>`patient-logs.ts`<br>`recordings.ts`<br>`audit-events.ts`<br>`index.ts`<br>`_journal.json`<br>`drizzle.config.ts`<br>`client.ts`<br>`db.ts`<br>`docker-compose.yml`<br>`access-levels.ts` (contracts)<br>`codes.ts`<br>`limits.ts`<br>`common.ts`<br>`logs.ts`<br>`auth.ts`<br>`audit.repository.ts`<br>`audit.service.ts`<br>`auth.repository.ts`<br>`auth.service.ts`<br>`users.repository.ts`<br>`users.service.ts`<br>`patients.repository.ts`<br>`patients.service.ts`<br>`patient-requests.routes.ts`<br>`assignments.repository.ts`<br>`assignments.service.ts`<br>`patient-logs.repository.ts`<br>`patient-logs.service.ts`<br>`patient-log.mapper.ts`<br>`recordings.repository.ts`<br>`recordings.service.ts`<br>`maps.repository.ts`<br>`reports.repository.ts`<br>`reports.service.ts`<br>`seed.ts`<br>`seed-demo.ts`<br>`new_checkup_log_screen.dart`<br>`offline_sync_service.dart`<br>`db.integration.test.ts` |

## Table of contents

- [A.1 Purpose](#a1-purpose)
- [A.2 How to read this annexure](#a2-how-to-read-this-annexure)
- [A.3 Table list](#a3-table-list)
- [A.4 Table details](#a4-table-details)
  - [A.4.1 access_levels](#a41-access_levels)
  - [A.4.2 users](#a42-users)
  - [A.4.3 refresh_tokens](#a43-refresh_tokens)
  - [A.4.4 patients](#a44-patients)
  - [A.4.5 patient_requests](#a45-patient_requests)
  - [A.4.6 patient_logs](#a46-patient_logs)
  - [A.4.7 recordings](#a47-recordings)
  - [A.4.8 audit_events](#a48-audit_events)
- [A.5 Coded values](#a5-coded-values)
- [A.6 Relationships overview](#a6-relationships-overview)
- [Appendix A-I: Glossary](#appendix-a-i-glossary)

---

## A.1 Purpose

The PostgreSQL database stores all user accounts, patient records, field checkup logs, voice and video recording metadata, and security audit records for the Healthcare Field Logging App. Audio and video files themselves are stored on disk or object storage, while the database keeps their storage keys, sizes, durations, and upload status.

Three groups use the database through the app and the server. Health workers read their assigned patients, submit requests to add new patients, upload checkup logs with vital signs and GPS coordinates, and attach voice or video recordings. Administrators manage health worker accounts, approve or reject patient requests, assign patients to health workers, and view reports and map data. The server manages login sessions, refresh tokens, background reverse geocoding of addresses, and audit events.

## A.2 Datatypes

- `uuid`: A 128-bit universally unique identifier.
- `smallint`: A small whole number (2 bytes).
- `integer`: A standard whole number (4 bytes).
- `bigint`: A large whole number (8 bytes).
- `numeric(4, 1)`: An exact decimal number with up to 4 digits in total and 1 digit after the decimal point.
- `real`: A single-precision floating-point decimal number.
- `double precision`: A double-precision floating-point decimal number.
- `boolean`: A true or false value.
- `varchar(n)`: Variable-length text up to `n` characters long.
- `char(n)`: Fixed-length text of exactly `n` characters.
- `text`: Variable-length text with no fixed length limit.
- `citext`: Case-insensitive text (treats uppercase and lowercase letters as equal when comparing).
- `date`: A calendar date without a time of day.
- `timestamp with time zone`: A date and time value stored with time zone information (always UTC on the server).
- `inet`: An IPv4 or IPv6 network address.
- `jsonb`: Binary-stored JSON structured data.

In the column tables below, **Required** is `Yes` when the database forbids empty (`NULL`) values (`NOT NULL`), and `No` when the column is **nullable** (may be left empty).

## A.3 Table list

| No. | Table name | Plain-language purpose | What one row represents |
|---|---|---|---|
| 1 | `access_levels` | Defines the role levels that control what a user can do. | One system role definition (such as Administrator or Health Worker). |
| 2 | `users` | Stores login accounts for administrators and health workers. | One user account in the system. |
| 3 | `refresh_tokens` | Tracks active and revoked login refresh tokens. | One issued refresh token session for a user. |
| 4 | `patients` | Stores registered patient profiles and their assigned health worker. | One registered patient. |
| 5 | `patient_requests` | Holds new patient submissions created by health workers for review. | One request to add a new patient. |
| 6 | `patient_logs` | Stores field checkup visits, vital signs, notes, and GPS location data. | One patient checkup log submitted by a health worker. |
| 7 | `recordings` | Stores metadata and upload status for voice and video notes. | One voice or video recording attached to a checkup log. |
| 8 | `audit_events` | Records security and administrative actions for accountability. | One logged system or user action. |

## A.4 Table details

### A.4.1 `access_levels`

#### 1. Purpose

This lookup table defines the numeric role levels used to control access across the app and the server. Every user account in `users` points to one row in this table.

#### 2. Columns

| Column | Data type | Required | Default value | Description |
|---|---|---|---|---|
| `level` | `smallint` | Yes | None | Numeric role code (10 = Super Administrator, 20 = Administrator, 30 = Supervisor, 40 = Health Worker). |
| `title` | `varchar(50)` | Yes | None | Human-readable role title. |
| `description` | `varchar(255)` | No | None | Short description of the role's permissions. |
| `created_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the row was created. |

#### 3. Primary key

`level`

#### 4. Foreign keys

None.

#### 5. Indexes

| Index name | Columns | Purpose |
|---|---|---|
| Primary key index (automatic) | `level` | Enforces uniqueness and speeds up lookups by `level`. |
| Unique index (automatic) | `title` | Enforces uniqueness and speeds up lookups by `title`. |

#### 6. Used by

`access-levels.ts` (schema), `auth.repository.ts`, `users.repository.ts`, `seed.ts`, `seed-demo.ts`.

---

### A.4.2 `users`

#### 1. Purpose

This table stores user accounts for administrators and health workers, including their phone number, hashed password, role level, and account status. It also tracks failed login attempts, temporary account lockouts, and reporting hierarchy (`manager_id` and `created_by`).

#### 2. Columns

| Column | Data type | Required | Default value | Description |
|---|---|---|---|---|
| `id` | `uuid` | Yes | None | Unique user identifier generated by the server as a UUIDv7. |
| `access_level` | `smallint` | Yes | None | Role code referencing `access_levels.level` (10 = Super Administrator, 20 = Administrator, 30 = Supervisor, 40 = Health Worker). |
| `full_name` | `varchar(150)` | Yes | None | Full name of the user. |
| `phone` | `varchar(20)` | Yes | None | Unique phone number in E.164 format used for login. |
| `email` | `citext` | No | None | Optional unique email address stored case-insensitively. |
| `password_hash` | `text` | Yes | None | Argon2id password hash. |
| `must_change_password` | `boolean` | Yes | `true` | Whether the user must change their password before using other endpoints. |
| `is_active` | `boolean` | Yes | `true` | Whether the account is active or deactivated. |
| `manager_id` | `uuid` | No | None | Identifier of the user who manages this user. |
| `created_by` | `uuid` | No | None | Identifier of the user who created this account. |
| `failed_login_count` | `smallint` | Yes | `0` | Consecutive failed password attempts since the last successful login. |
| `locked_until` | `timestamp with time zone` | No | None | UTC timestamp until which login is blocked after 5 failed attempts. |
| `last_login_at` | `timestamp with time zone` | No | None | UTC timestamp of the most recent successful login. |
| `created_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the account was created. |
| `updated_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the account was last updated. |

#### 3. Primary key

`id`

#### 4. Foreign keys

- `access_level → access_levels.level` (no delete action stated in code; PostgreSQL restricts deletion while referenced)
- `manager_id → users.id` (no delete action stated in code)
- `created_by → users.id` (no delete action stated in code)

#### 5. Indexes

| Index name | Columns | Purpose |
|---|---|---|
| Primary key index (automatic) | `id` | Enforces uniqueness and speeds up lookups by `id`. |
| Unique index (automatic) | `phone` | Enforces uniqueness and speeds up login lookups by `phone`. |
| Unique index (automatic) | `email` | Enforces case-insensitive uniqueness on `email`. |
| `users_access_level_idx` | `access_level` (partial: `WHERE is_active`) | Speeds up searches on active users by `access_level`. |
| `users_manager_idx` | `manager_id` | Speeds up searches on users by `manager_id`. |

#### 6. Used by

`users.ts`, `auth.ts`, `auth.repository.ts`, `users.repository.ts`, `assignments.repository.ts`, `patients.repository.ts`, `patient-requests.routes.ts`, `patient-logs.repository.ts`, `reports.repository.ts`, `seed.ts`, `seed-demo.ts`.

---

### A.4.3 `refresh_tokens`

#### 1. Purpose

This table stores SHA-256 hashes of long-lived refresh tokens issued when a user logs in or refreshes a session. Each time a token is refreshed, the old row is marked revoked and linked to the replacement token so token reuse can be detected.

#### 2. Columns

| Column | Data type | Required | Default value | Description |
|---|---|---|---|---|
| `id` | `uuid` | Yes | None | Unique token record identifier generated by the server as a UUIDv7. |
| `user_id` | `uuid` | Yes | None | Identifier of the user who owns the token. |
| `token_hash` | `char(64)` | Yes | None | Lowercase hexadecimal SHA-256 hash of the raw refresh token. |
| `expires_at` | `timestamp with time zone` | Yes | None | UTC timestamp when the refresh token expires. |
| `revoked_at` | `timestamp with time zone` | No | None | UTC timestamp when the token was rotated or revoked. |
| `replaced_by` | `uuid` | No | None | Identifier of the newer `refresh_tokens` row that replaced this token. |
| `user_agent` | `varchar(255)` | No | None | Client User-Agent header recorded when the token was issued (truncated to 255 characters). |
| `ip` | `inet` | No | None | Client IP address recorded when the token was issued. |
| `created_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the token record was created. |

#### 3. Primary key

`id`

#### 4. Foreign keys

- `user_id → users.id` (`ON DELETE CASCADE`: deleting a user deletes all their refresh tokens)
- `replaced_by → refresh_tokens.id` (no delete action stated in code)

#### 5. Indexes

| Index name | Columns | Purpose |
|---|---|---|
| Primary key index (automatic) | `id` | Enforces uniqueness and speeds up lookups by `id`. |
| Unique index (automatic) | `token_hash` | Enforces uniqueness and speeds up token lookup during refresh and logout. |
| `refresh_tokens_user_active_idx` | `user_id` (partial: `WHERE revoked_at IS NULL`) | Speeds up searches on active (non-revoked) refresh tokens for a user. |

#### 6. Used by

`refresh-tokens.ts`, `auth.repository.ts`, `users.repository.ts`.

---

### A.4.4 `patients`

#### 1. Purpose

This table stores demographic and address information for registered patients. It also records which health worker is currently assigned to each patient (`assigned_worker_id`).

#### 2. Columns

| Column | Data type | Required | Default value | Description |
|---|---|---|---|---|
| `id` | `uuid` | Yes | None | Unique patient identifier generated by the server as a UUIDv7 (or loaded from demo fixtures). |
| `full_name` | `varchar(150)` | Yes | None | Full name of the patient. |
| `age_years` | `smallint` | Yes | None | Patient age in whole years (0 to 130). |
| `sex` | `smallint` | Yes | None | Patient sex code using ISO/IEC 5218 (0 = Not known, 1 = Male, 2 = Female, 9 = Not applicable). |
| `phone` | `varchar(20)` | No | None | Optional unique patient phone number in E.164 format. |
| `address_line` | `varchar(255)` | Yes | None | Street address line of the patient. |
| `locality` | `varchar(100)` | Yes | None | Neighbourhood or locality name. |
| `city` | `varchar(100)` | Yes | None | City or town name. |
| `postal_code` | `varchar(12)` | Yes | None | Postal or PIN code. |
| `assigned_worker_id` | `uuid` | No | None | Identifier of the health worker currently assigned to this patient. |
| `created_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the patient record was created. |
| `updated_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the patient record was last updated. |

#### 3. Primary key

`id`

#### 4. Foreign keys

- `assigned_worker_id → users.id` (no delete action stated in code)

#### 5. Indexes

| Index name | Columns | Purpose |
|---|---|---|
| Primary key index (automatic) | `id` | Enforces uniqueness and speeds up lookups by `id`. |
| Unique index (automatic) | `phone` | Enforces uniqueness on patient phone numbers. |
| `patients_assigned_worker_idx` | `assigned_worker_id` (partial: `WHERE assigned_worker_id IS NOT NULL`) | Speeds up searches on patients assigned to a health worker. |
| `patients_location_text_idx` | `city`, `locality`, `postal_code` | Speeds up searches and filters on patient `city`, `locality`, and `postal_code`. |
| `patients_sex_idx` | `sex` | Speeds up searches and filters on `sex`. |
| `patients_name_trgm_idx` | `full_name` (GIN index with `gin_trgm_ops`) | Speeds up partial text searches on `full_name`. |

#### 6. Used by

`patients.ts`, `patients.repository.ts`, `patient-requests.routes.ts`, `assignments.repository.ts`, `patient-logs.repository.ts`, `recordings.repository.ts`, `maps.repository.ts`, `reports.repository.ts`, `users.repository.ts`, `seed-demo.ts`.

---

### A.4.5 `patient_requests`

#### 1. Purpose

This table stores new patient registration requests submitted by health workers in the field. Administrators review pending requests and either approve them (which inserts a new row into `patients` assigned to the requesting health worker) or reject them.

#### 2. Columns

| Column | Data type | Required | Default value | Description |
|---|---|---|---|---|
| `id` | `uuid` | Yes | None | Unique request identifier generated by the server as a UUIDv7. |
| `requested_by_worker_id` | `uuid` | Yes | None | Identifier of the health worker who submitted the request. |
| `full_name` | `text` | Yes | None | Proposed patient full name. |
| `age_years` | `integer` | Yes | None | Proposed patient age in years. |
| `sex` | `integer` | Yes | `0` | Proposed patient sex code (0 = Not known, 1 = Male, 2 = Female, 9 = Not applicable). |
| `phone` | `text` | No | None | Optional proposed patient phone number. |
| `address_line` | `text` | Yes | None | Proposed street address line. |
| `locality` | `text` | Yes | None | Proposed locality name. |
| `city` | `text` | Yes | None | Proposed city name. |
| `postal_code` | `text` | Yes | None | Proposed postal code. |
| `status` | `text` | Yes | `'pending'` | Review status (`'pending'`, `'approved'`, or `'rejected'`). |
| `reviewed_by_admin_id` | `uuid` | No | None | Identifier of the administrator who approved or rejected the request. |
| `reviewed_at` | `timestamp with time zone` | No | None | UTC timestamp when an administrator reviewed the request. |
| `created_patient_id` | `uuid` | No | None | Identifier of the `patients` row created when the request was approved. |
| `created_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the request was created. |

#### 3. Primary key

`id`

#### 4. Foreign keys

- `requested_by_worker_id → users.id` (no delete action stated in code)
- `reviewed_by_admin_id → users.id` (no delete action stated in code)
- Note: `created_patient_id` stores the new `patients.id` on approval, but has no database foreign key constraint in `patient-requests.ts`.

#### 5. Indexes

| Index name | Columns | Purpose |
|---|---|---|
| Primary key index (automatic) | `id` | Enforces uniqueness and speeds up lookups by `id`. |

#### 6. Used by

`patient-requests.ts`, `patient-requests.routes.ts`.

---

### A.4.6 `patient_logs`

#### 1. Purpose

This table stores checkup logs recorded by health workers during patient visits. Each log can hold clinical notes, vital signs, urgency and follow-up flags, GPS coordinates and accuracy metadata, a reverse-geocoded street address, and client/server timestamps.

#### 2. Columns

| Column | Data type | Required | Default value | Description |
|---|---|---|---|---|
| `id` | `uuid` | Yes | None | Unique checkup log identifier generated by the app as a UUIDv4 for idempotent syncing. |
| `patient_id` | `uuid` | Yes | None | Identifier of the patient who was checked. |
| `health_worker_id` | `uuid` | Yes | None | Identifier of the health worker who created the log. |
| `notes` | `varchar(1000)` | No | None | Optional free-text clinical notes up to 1000 characters. |
| `spo2_percent` | `smallint` | No | None | Optional blood oxygen saturation percentage (0 to 100). |
| `bp_systolic_mmhg` | `smallint` | No | None | Optional systolic blood pressure in mmHg (50 to 300). |
| `bp_diastolic_mmhg` | `smallint` | No | None | Optional diastolic blood pressure in mmHg (30 to 200). |
| `heart_rate_bpm` | `smallint` | No | None | Optional heart rate in beats per minute (20 to 300). |
| `blood_glucose_mmol_l` | `numeric(4, 1)` | No | None | Optional blood glucose level in mmol/L (0.5 to 50.0). |
| `is_urgent` | `boolean` | Yes | `false` | Whether the health worker marked the checkup as urgent. |
| `follow_up_required` | `boolean` | Yes | `false` | Whether a follow-up visit is required. |
| `follow_up_date` | `date` | No | None | Scheduled follow-up date when `follow_up_required` is true. |
| `latitude` | `double precision` | No | None | GPS latitude in degrees (-90 to 90). |
| `longitude` | `double precision` | No | None | GPS longitude in degrees (-180 to 180). |
| `location_accuracy_m` | `real` | No | None | Estimated GPS accuracy radius in metres (0 or greater). |
| `location_captured_at` | `timestamp with time zone` | No | None | UTC timestamp when the GPS reading was captured on the phone. |
| `location_status` | `smallint` | Yes | `0` | GPS capture status code (0 = Good, 1 = Low accuracy, 2 = No fix, 3 = Permission denied). |
| `location_is_mocked` | `boolean` | Yes | `false` | Whether the device reported a mocked GPS location. |
| `location_address` | `varchar(500)` | No | None | Human-readable address supplied by the app or filled by server reverse geocoding. |
| `app_version` | `varchar(20)` | No | None | Purpose not stated in code (not read or written by server routes or repositories). |
| `client_created_at` | `timestamp with time zone` | Yes | None | UTC timestamp when the log was created on the phone. |
| `received_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the server received the log. |
| `created_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the row was inserted. |
| `updated_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the row was last updated. |

#### 3. Primary key

`id`

#### 4. Foreign keys

- `patient_id → patients.id` (no delete action stated in code)
- `health_worker_id → users.id` (no delete action stated in code)

#### 5. Indexes

| Index name | Columns | Purpose |
|---|---|---|
| Primary key index (automatic) | `id` | Enforces uniqueness and speeds up lookups by `id`. |
| `patient_logs_patient_created_idx` | `patient_id`, `client_created_at` DESC | Speeds up searches for a patient's logs sorted newest first. |
| `patient_logs_worker_created_idx` | `health_worker_id`, `client_created_at` DESC | Speeds up searches for a health worker's logs sorted newest first. |
| `patient_logs_created_idx` | `client_created_at` DESC | Speeds up searches for logs sorted by `client_created_at`. |
| `patient_logs_location_idx` | `latitude`, `longitude` (partial: `WHERE latitude IS NOT NULL`) | Speeds up map bounding-box searches on logs with coordinates. |
| `patient_logs_follow_up_idx` | `follow_up_date` (partial: `WHERE follow_up_required`) | Speeds up searches on logs that require follow-up. |
| `patient_logs_urgent_idx` | `client_created_at` DESC (partial: `WHERE is_urgent`) | Speeds up searches on urgent logs sorted newest first. |

#### 6. Used by

`patient-logs.ts`, `db.ts`, `patient-logs.repository.ts`, `patients.repository.ts`, `recordings.repository.ts`, `maps.repository.ts`, `reports.repository.ts`, `users.repository.ts`, `seed-demo.ts`.

---

### A.4.7 `recordings`

#### 1. Purpose

This table stores metadata for voice notes and short video notes attached to patient checkup logs. Each checkup log can have at most one voice recording and one video recording, and the server verifies each uploaded file's size and SHA-256 hash before marking it uploaded.

#### 2. Columns

| Column | Data type | Required | Default value | Description |
|---|---|---|---|---|
| `id` | `uuid` | Yes | None | Unique recording identifier generated by the server as a UUIDv7. |
| `patient_log_id` | `uuid` | Yes | None | Identifier of the parent checkup log. |
| `health_worker_id` | `uuid` | Yes | None | Identifier of the health worker who recorded the media. |
| `kind` | `smallint` | Yes | None | Media type code (1 = Voice note, 2 = Video note). |
| `storage_key` | `varchar(255)` | Yes | None | Unique file path key in media storage. |
| `mime_type` | `varchar(50)` | Yes | `'audio/mp4'` | Media MIME type (for example, `audio/mp4` or `video/mp4`). |
| `duration_ms` | `integer` | Yes | None | Recording duration in milliseconds (must be positive; max 900,000 for voice, 21,000 for video). |
| `size_bytes` | `bigint` | Yes | None | File size in bytes (must be greater than 0). |
| `sha256` | `char(64)` | Yes | None | Lowercase hexadecimal SHA-256 checksum of the media file. |
| `upload_status` | `smallint` | Yes | `0` | Upload verification status (0 = Pending upload, 1 = Uploaded, 2 = Verification failed). |
| `uploaded_at` | `timestamp with time zone` | No | None | UTC timestamp when upload verification succeeded. |
| `client_created_at` | `timestamp with time zone` | Yes | None | UTC timestamp copied from the parent log's `client_created_at`. |
| `created_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the metadata row was created. |
| `updated_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the metadata row was last updated. |

#### 3. Primary key

`id`

#### 4. Foreign keys

- `patient_log_id → patient_logs.id` (no delete action stated in code)
- `health_worker_id → users.id` (no delete action stated in code)

#### 5. Indexes

| Index name | Columns | Purpose |
|---|---|---|
| Primary key index (automatic) | `id` | Enforces uniqueness and speeds up lookups by `id`. |
| Unique index (automatic) | `storage_key` | Enforces uniqueness on storage keys. |
| Unique index (`recordings_log_kind_unique`) | `patient_log_id`, `kind` | Enforces at most one voice and one video recording per log. |
| `recordings_log_idx` | `patient_log_id` | Speeds up searches for recordings attached to a checkup log. |
| `recordings_pending_idx` | `health_worker_id` (partial: `WHERE upload_status <> 1`) | Speeds up searches for incomplete or failed uploads by a health worker. |

#### 6. Used by

`recordings.ts`, `recordings.repository.ts`, `patient-logs.repository.ts`, `patients.repository.ts`, `reports.repository.ts`.

---

### A.4.8 `audit_events`

#### 1. Purpose

This table stores an append-only log of important authentication, administrative, and reporting events. It records who performed an action, what action occurred, which entity was affected, the client IP address and User-Agent, and optional JSON metadata.

#### 2. Columns

| Column | Data type | Required | Default value | Description |
|---|---|---|---|---|
| `id` | `bigint` | Yes | Generated identity | Auto-incrementing 64-bit integer generated by PostgreSQL (`GENERATED ALWAYS AS IDENTITY`). |
| `actor_user_id` | `uuid` | No | None | Identifier of the user who triggered the event (empty for unauthenticated events such as unknown-phone login attempts). |
| `action` | `varchar(64)` | Yes | None | Event action name (for example, `auth.login.success`, `worker.created`, or `log.created`). |
| `entity_type` | `varchar(32)` | No | None | Kind of entity affected (for example, `user`, `patient`, `patient_log`, `recording`, `refresh_token`, or `patient_batch`). |
| `entity_id` | `uuid` | No | None | Identifier of the affected entity, when applicable. |
| `ip` | `inet` | No | None | Client IP address of the request. |
| `user_agent` | `varchar(255)` | No | None | Client User-Agent header (truncated to 255 characters). |
| `metadata` | `jsonb` | Yes | `'{}'::jsonb` | Extra structured event details as a JSON object. |
| `created_at` | `timestamp with time zone` | Yes | `now()` | UTC timestamp when the audit event was recorded. |

#### 3. Primary key

`id`

#### 4. Foreign keys

- `actor_user_id → users.id` (no delete action stated in code)

#### 5. Indexes

| Index name | Columns | Purpose |
|---|---|---|
| Primary key index (automatic) | `id` | Enforces uniqueness and speeds up lookups by `id`. |
| `audit_events_entity_idx` | `entity_type`, `entity_id` | Speeds up searches for audit events related to a specific entity. |
| `audit_events_actor_idx` | `actor_user_id`, `created_at` DESC | Speeds up searches for audit events by actor sorted newest first. |
| `audit_events_created_brin` | `created_at` (BRIN index) | Speeds up time-range searches on `created_at` with minimal index size. |

#### 6. Used by

`audit-events.ts`, `audit.repository.ts`, `seed.ts`.

---

## A.5 Coded values

### Access levels (`AccessLevel` and `access_levels` table)

| Code | Meaning | Description in code | Where used |
|---|---|---|---|
| `10` | Super Administrator | Future: manages administrators and system settings | `access_levels.level`, `users.access_level` |
| `20` | Administrator | Manages health workers; views all reports | `access_levels.level`, `users.access_level` |
| `30` | Supervisor | Future: oversees a subset of health workers | `access_levels.level`, `users.access_level` |
| `40` | Health Worker | Logs patients, checkups and voice/video notes in the field | `access_levels.level`, `users.access_level` |

### Patient sex (`PatientSex`, ISO/IEC 5218)

| Code | Meaning | Where used |
|---|---|---|
| `0` | Not known | `patients.sex`, `patient_requests.sex` |
| `1` | Male | `patients.sex`, `patient_requests.sex` |
| `2` | Female | `patients.sex`, `patient_requests.sex` |
| `9` | Not applicable | `patients.sex`, `patient_requests.sex` |

### Location status (`LocationStatus`)

| Code | Constant name | Meaning | Where used |
|---|---|---|---|
| `0` | `OK` | Good | `patient_logs.location_status` |
| `1` | `LOW_ACCURACY` | Low accuracy | `patient_logs.location_status` |
| `2` | `NO_FIX` | No fix | `patient_logs.location_status` |
| `3` | `PERMISSION_DENIED` | Permission denied | `patient_logs.location_status` |

### Recording kind (`RecordingKind`)

| Code | Constant name | API name | Meaning | Where used |
|---|---|---|---|---|
| `1` | `VOICE` | `'voice'` | Voice note | `recordings.kind` |
| `2` | `VIDEO` | `'video'` | Video note | `recordings.kind` |

### Recording upload status (`RecordingUploadStatus`)

| Code | Constant name | Meaning | Where used |
|---|---|---|---|
| `0` | `PENDING` | Pending upload | `recordings.upload_status` |
| `1` | `UPLOADED` | Uploaded | `recordings.upload_status` |
| `2` | `FAILED` | Verification failed | `recordings.upload_status` |

### Patient request status (`patient_requests.status`)

| Value | Meaning | Where used |
|---|---|---|
| `'pending'` | Submitted by a health worker and waiting for administrator review | `patient_requests.status` |
| `'approved'` | Approved by an administrator and added to `patients` | `patient_requests.status` |
| `'rejected'` | Rejected by an administrator | `patient_requests.status` |

Note: `codes.ts` also defines `SyncStatus` (`'pending'`, `'synced'`, `'failed'`) for client-side sync status, which is not stored in any PostgreSQL table column.

## A.6 Relationships overview

- One access level in `access_levels` can apply to many user accounts in `users`.
- One user in `users` (such as an administrator) can manage (`manager_id`) and create (`created_by`) many other users.
- One user in `users` can have many session entries in `refresh_tokens`, and one revoked refresh token can point (`replaced_by`) to the newer refresh token that replaced it.
- One health worker in `users` can be assigned to many patients in `patients` (`assigned_worker_id`). A patient may also be unassigned (`assigned_worker_id` is empty).
- One health worker in `users` can submit many requests in `patient_requests` (`requested_by_worker_id`), and one administrator in `users` can review many requests (`reviewed_by_admin_id`). Approving a request creates a row in `patients` and stores its identifier in `created_patient_id`.
- One patient in `patients` can have many checkup logs in `patient_logs`.
- One health worker in `users` can submit many checkup logs in `patient_logs`.
- One checkup log in `patient_logs` can have up to two recordings in `recordings` (at most one voice note and one video note). One health worker in `users` can own many recordings.
- One user in `users` can trigger many records in `audit_events` (`actor_user_id`), and system events without a signed-in user leave `actor_user_id` empty.

---

## Appendix A-I: Glossary

| Term | Plain-language definition |
|---|---|
| **Access level** | A numeric role code (`10`, `20`, `30`, or `40`) that defines what actions a user is allowed to perform. |
| **Argon2id** | A password hashing algorithm used by the server to store user passwords securely without keeping plain text. |
| **Audit event** | A permanent database record describing an important security, administrative, or data-access action. |
| **`bigint`** | A PostgreSQL 8-byte whole number data type for very large integers. |
| **`boolean`** | A data type that stores `true` or `false`. |
| **BRIN index** | A Block Range Index in PostgreSQL that stores summary ranges for large ordered columns such as timestamps using very little disk space. |
| **Cascade delete** | A foreign key rule (`ON DELETE CASCADE`) that automatically deletes child rows when the referenced parent row is deleted. |
| **`char(n)`** | A fixed-length text data type that always stores strings of length `n` (padded if shorter). |
| **`CHECK` constraint** | A database rule attached to a table that rejects any insert or update whose values fail a boolean condition. |
| **`citext`** | A PostgreSQL case-insensitive text extension data type that ignores letter case during comparisons and uniqueness checks. |
| **Column** | One named attribute or field within a database table. |
| **Constraint** | A rule enforced by the database to keep stored data valid, unique, or consistent across columns and tables. |
| **`date`** | A PostgreSQL data type that stores a calendar year, month, and day without a time of day. |
| **Default value** | The value PostgreSQL automatically puts into a column if an insert statement does not provide one. |
| **`double precision`** | A PostgreSQL 8-byte floating-point number data type used here for GPS latitude and longitude. |
| **E.164** | An international phone number format starting with `+` followed by country code and subscriber digits (`^\+[1-9][0-9]{6,14}$`). |
| **Foreign key** | A column (or set of columns) that references a primary key or unique key in another row, ensuring the target row exists. |
| **GIN index** | A Generalized Inverted Index in PostgreSQL used for fast searches inside text or composite values; paired here with `pg_trgm` (`gin_trgm_ops`) for partial name search. |
| **GPS** | Global Positioning System coordinates (latitude, longitude, and accuracy) captured by the phone. |
| **Idempotent** | An operation that produces the same result without creating duplicate records if the client sends the same request more than once. |
| **Identity column** | A column (`GENERATED ALWAYS AS IDENTITY`) whose sequential integer value is generated automatically by PostgreSQL. |
| **Index** | An auxiliary data structure that lets PostgreSQL locate matching rows quickly without reading the whole table. |
| **`inet`** | A PostgreSQL data type for storing an IPv4 or IPv6 network address. |
| **`integer`** | A PostgreSQL 4-byte whole number data type. |
| **IPv4 / IPv6** | Internet Protocol version 4 and version 6 formats for identifying network addresses. |
| **ISO/IEC 5218** | An international standard defining numeric codes for human sex (`0` = Not known, `1` = Male, `2` = Female, `9` = Not applicable). |
| **JSON** | JavaScript Object Notation, a structured text format for key-value data objects. |
| **`jsonb`** | A PostgreSQL data type that stores JSON objects in a parsed binary format. |
| **Migration** | A versioned SQL script or change step that creates or alters database tables, indexes, or rules in order. |
| **MIME type** | A standard media format label such as `audio/mp4` or `video/mp4`. |
| **mmHg** | Millimetres of mercury, the unit used for systolic and diastolic blood pressure readings. |
| **mmol/L** | Millimoles per litre, the unit used for blood glucose measurements. |
| **Nullable** | A column setting that allows the field to be left empty (`NULL`). |
| **`numeric(4, 1)`** | An exact decimal data type storing up to 4 digits total with 1 digit after the decimal point. |
| **Partial index** | An index that covers only the subset of rows matching a `WHERE` filter, keeping the index smaller and faster. |
| **`pg_trgm`** | A PostgreSQL extension that breaks text into 3-character trigrams to speed up partial text matching. |
| **PostgreSQL** | The relational database management system used by the server. |
| **Primary key** | The column (or set of columns) that uniquely identifies every row in a table and cannot be empty. |
| **`real`** | A PostgreSQL 4-byte floating-point number data type used here for GPS accuracy in metres. |
| **Refresh token** | A long-lived credential used to obtain a new short-lived access token without re-entering a password. |
| **Reverse geocoding** | Looking up a street address from GPS latitude and longitude coordinates. |
| **Row** | One complete record in a database table, containing one value (or `NULL`) per column. |
| **Seed script** | A server script (`seed.ts` or `seed-demo.ts`) that populates initial lookup data, bootstrap accounts, or demo data. |
| **SHA-256** | A cryptographic hash algorithm that produces a 64-character hexadecimal fingerprint used to verify files and store refresh token hashes. |
| **`smallint`** | A PostgreSQL 2-byte whole number data type used for small integers such as ages, vital signs, and coded values. |
| **SpO2** | Blood oxygen saturation percentage measured by a pulse oximeter. |
| **Table** | A named database structure that stores rows of records following a fixed list of columns. |
| **`text`** | A PostgreSQL variable-length text data type with no fixed character limit. |
| **`timestamp with time zone`** | A PostgreSQL date-and-time data type (`timestamptz`) stored and compared in UTC. |
| **Trigger** | A database rule that automatically runs a function before or after rows in a table are inserted, updated, or deleted. |
| **Unique constraint** | A database rule ensuring no two rows in a table share the same value (or combination of values) in the constrained column(s). |
| **User-Agent** | An HTTP request header identifying the client application, device, or browser making a request. |
| **UTC** | Coordinated Universal Time, the standard reference time zone used for all database timestamps. |
| **`uuid`** | A 128-bit universally unique identifier data type (`uuid` in PostgreSQL). |
| **UUIDv4 / UUIDv7** | Standard variants of UUID: version 4 is randomly generated (used by the app), and version 7 is time-ordered (used by the server). |
| **`varchar(n)`** | A variable-length text data type allowing up to `n` characters. |
| **View** | A saved named SQL query in the database that acts like a read-only virtual table. |
