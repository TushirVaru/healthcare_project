# Database Design — Healthcare Field Logging App

| | |
|---|---|
| **Status** | Current Implementation — Patient-Centred Schema |
| **Engine** | PostgreSQL 16+ (`pg_trgm`, `citext` extensions; no PostGIS) |
| **ORM / Source of Truth** | Drizzle ORM schema in `backend/src/db/schema/*.ts` |
| **Read with** | `PRD.md`, `API.md`, `TECHNICAL_PLAN.md` |

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    access_levels ||--o{ users : "defines role of"
    users ||--o{ users : "manages (manager_id)"
    users ||--o{ patients : "assigned to (assigned_worker_id)"
    users ||--o{ patient_requests : "requests / reviews"
    patients ||--o{ patient_requests : "approved_patient_id"
    users ||--o{ patient_logs : "records (health_worker_id)"
    patients ||--o{ patient_logs : "has"
    patient_logs ||--o{ recordings : "has"
    users ||--o{ refresh_tokens : "owns"
    users ||--o{ audit_events : "performs"

    access_levels {
        smallint level PK "10,20,30,40"
        varchar title "Administrator, Health Worker..."
    }
    users {
        uuid id PK
        smallint access_level FK
        varchar full_name
        varchar phone UK "E.164"
        text password_hash
        boolean is_active
        boolean must_change_password
        uuid manager_id FK
    }
    patients {
        uuid id PK
        varchar full_name
        smallint age_years
        smallint sex "ISO 5218"
        varchar phone
        varchar address_line
        varchar locality
        varchar city
        varchar postal_code
        uuid assigned_worker_id FK
        boolean is_active
        timestamptz last_log_at
    }
    patient_requests {
        uuid id PK
        uuid requested_by_worker_id FK
        varchar full_name
        smallint age_years
        smallint sex
        varchar phone
        varchar address_line
        varchar locality
        varchar city
        varchar postal_code
        varchar status "pending | approved | rejected"
        uuid reviewed_by_admin_id FK
        uuid approved_patient_id FK
    }
    patient_logs {
        uuid id PK "client-generated UUID"
        uuid patient_id FK
        uuid health_worker_id FK
        varchar notes "nullable"
        smallint spo2_percent "nullable"
        smallint bp_systolic_mmhg "nullable"
        smallint bp_diastolic_mmhg "nullable"
        smallint heart_rate_bpm "nullable"
        numeric blood_glucose_mmol_l "nullable"
        boolean is_urgent
        boolean follow_up_required
        date follow_up_date
        double latitude
        double longitude
        real location_accuracy_m
        timestamptz location_captured_at
        smallint location_status
        boolean location_is_mocked
        varchar location_address "readable reverse-geocoded address"
        timestamptz client_created_at
        timestamptz received_at
    }
    recordings {
        uuid id PK
        uuid patient_log_id FK
        smallint kind "1=voice, 2=video"
        varchar mime_type
        varchar storage_key UK
        integer duration_ms
        bigint size_bytes
        char sha256
        smallint upload_status
        timestamptz uploaded_at
        timestamptz client_created_at
    }
```

---

## 2. Tables (`backend/src/db/schema/`)

| # | Table | Schema File | Purpose |
|---|---|---|---|
| 1 | `access_levels` | `access-levels.ts` | Lookup: numeric role code → title (`10`, `20`, `30`, `40`) |
| 2 | `users` | `users.ts` | All users (Admins & Health Workers), login credentials, status, `manager_id` |
| 3 | `refresh_tokens` | `refresh-tokens.ts` | Hashed (`SHA-256`) opaque refresh tokens with family/rotation revocation |
| 4 | `patients` | `patients.ts` | Patient master records with demographic/address fields and `assigned_worker_id` |
| 5 | `patient_requests` | `patient-requests.ts` | Worker-submitted new patient onboarding requests awaiting admin approval |
| 6 | `patient_logs` | `patient-logs.ts` | Patient checkup logs: optional vitals & notes, flags, GPS, `location_address`, timestamps |
| 7 | `recordings` | `recordings.ts` | Voice (`1`) and video (`2`) recording metadata, storage key, SHA-256, upload status |
| 8 | `audit_events` | `audit-events.ts` | Append-only security & privacy audit trail (logins, admin log/report/playback views) |

---

## 3. Access Levels

| `level` | `title` | Current Use |
|---|---|---|
| `10` | Super Administrator | Reserved |
| `20` | Administrator | Active (`accessLevel <= 20`) |
| `30` | Supervisor | Reserved |
| `40` | Health Worker | Active |

---

## 4. Coded Values (`smallint` & status strings)

| Column | Codes |
|---|---|
| `patients.sex` / `patient_requests.sex` | ISO/IEC 5218: `0` Not known · `1` Male · `2` Female · `9` Not applicable |
| `patient_logs.location_status` | `0` Ok (`<= 50 m`) · `1` Low accuracy (`> 50 m`) · `2` No fix · `3` Permission denied |
| `recordings.kind` | `1` Voice (`'voice'`) · `2` Video (`'video'`) |
| `recordings.upload_status` | `0` Pending · `1` Uploaded & verified · `2` Verification failed |
| `patient_requests.status` | `'pending'` · `'approved'` · `'rejected'` |

---

## 5. Key Design Decisions

1. **Client-generated UUIDs for idempotent offline sync.** `patient_logs.id` is generated on the device (UUIDv4 in Flutter), allowing `POST /patient-logs` retries to return `200` idempotently without duplicate rows.
2. **Two clocks.** `client_created_at` captures when the worker saved the checkup on the device; `received_at` / `created_at` captures when the server received it.
3. **Plain WGS84 coordinates + readable address.** `latitude` and `longitude` are `double precision` columns with a `CHECK` constraint enforcing `(latitude IS NULL) = (longitude IS NULL)` and consistency with `location_status` (`2` or `3` iff null). `location_address` (`varchar(500)`) stores the human-readable reverse-geocoded address (populated by the client or server-side fallback).
4. **Optional vitals and notes.** All vital columns (`spo2_percent`, `bp_systolic_mmhg`, `bp_diastolic_mmhg`, `heart_rate_bpm`, `blood_glucose_mmol_l`) and `notes` are nullable on `patient_logs`, with `CHECK` constraints enforcing valid clinical ranges when non-null and `bp_diastolic_mmhg < bp_systolic_mmhg` when BP is provided.
5. **Dual media (`voice` & `video`) outside the DB.** `recordings` enforces a unique `(patient_log_id, kind)` constraint and stores `storage_key`, `duration_ms`, `size_bytes`, and `sha256`. Actual media files reside in `StorageAdapter` (local disk in demo).
6. **Auto-ensured `location_address` column.** On startup (`backend/src/plugins/db.ts`), `ALTER TABLE patient_logs ADD COLUMN IF NOT EXISTS location_address varchar(500);` runs automatically to keep existing PostgreSQL instances compatible.
7. **No hard deletes of field data.** Users are deactivated (`is_active = false`), preserving historical logs, recordings, and audit events.
