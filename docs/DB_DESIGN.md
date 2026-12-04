# Database Design — Healthcare Field Logging App

| | |
|---|---|
| **Status** | Draft v0.2 — Phase 1 demo build (minimal, future-ready) |
| **Engine** | PostgreSQL 16+ installed natively. Contrib extensions only (`pg_trgm`, `citext`). No PostGIS, no Docker. |
| **DDL** | `sql/001_initial_schema.sql` — the reference schema. The Drizzle schema in `backend/` must produce an equivalent database. |
| **Read with** | `PRD.md`, `TECHNICAL_PLAN.md` |

---

## 1. Entity-relationship diagram

```mermaid
erDiagram
    access_levels ||--o{ users : "defines role of"
    users ||--o{ users : "manages (manager_id)"
    users ||--o{ households : "visits (health_worker_id)"
    users ||--o{ patient_logs : "records"
    households ||--o{ patient_logs : "has"
    patient_logs ||--o{ recordings : "has"
    users ||--o{ refresh_tokens : "owns"
    users ||--o{ audit_events : "performs"

    access_levels {
        smallint level PK "10,20,30,40"
        varchar title "Administrator..."
    }
    users {
        uuid id PK
        smallint access_level FK
        varchar full_name
        varchar phone UK "login id, E.164"
        text password_hash
        boolean is_active
        uuid manager_id FK
    }
    households {
        uuid id PK "device-generated"
        uuid health_worker_id FK
        varchar label
        double latitude
        double longitude
        real location_accuracy_m
    }
    patient_logs {
        uuid id PK "device-generated"
        uuid household_id FK
        uuid health_worker_id FK
        varchar patient_name
        smallint patient_age_years
        smallint patient_sex "ISO 5218"
        boolean consent_given
        double latitude
        double longitude
        timestamptz client_created_at
    }
    recordings {
        uuid id PK "device-generated"
        uuid patient_log_id FK
        varchar storage_key UK
        integer duration_ms
        smallint upload_status
    }
```

## 2. Tables

| # | Table | Purpose | Approx. growth |
|---|---|---|---|
| 1 | `access_levels` | Lookup: numeric role code → title | Static (4 rows) |
| 2 | `users` | All users, any role | Hundreds–thousands |
| 3 | `refresh_tokens` | Hashed refresh tokens for session rotation/revocation | Per login; prune expired |
| 4 | `households` | Houses visited; 1 health worker : N households | Per worker: hundreds |
| 5 | `patient_logs` | One patient interaction; 1 household : N logs | Largest table |
| 6 | `recordings` | Audio file metadata; 1 log : N recordings | ≈ logs |
| 7 | `audit_events` | Append-only security/privacy trail | High; BRIN-indexed |

Full column definitions, constraints and indexes are in `sql/001_initial_schema.sql`.

## 3. Access levels (numeric, not text)

Users carry `users.access_level` (**smallint**, FK → `access_levels.level`). The human-readable title lives once in `access_levels.title`; the view `v_users` joins them so the API can return both `accessLevel: 20` and `accessTitle: "Administrator"`.

| level | title | Phase 1? |
|---|---|---|
| 10 | Super Administrator | reserved |
| 20 | Administrator | ✅ |
| 30 | Supervisor | reserved |
| 40 | Health Worker | ✅ |

Rules:
- **Lower number = more privilege.** Checks like "admin or above" become `access_level <= 20`.
- **Gaps of 10** let you insert roles later (e.g. 25 = Regional Admin) without renumbering.
- Code must compare against named constants (`AccessLevel.ADMINISTRATOR = 20`), never magic numbers or title strings.
- The title is stored once in the lookup table rather than copied into every user row, so renaming a role is a one-row update and can never drift out of sync.

## 4. Coded values (smallint)

| Column | Codes |
|---|---|
| `location_status` | 0 ok · 1 low accuracy (> 50 m) · 2 no fix · 3 permission denied |
| `patient_sex` | ISO/IEC 5218: 0 not known · 1 male · 2 female · 9 not applicable |
| `recordings.upload_status` | 0 pending · 1 uploaded & verified · 2 verification failed |

These are enforced with `CHECK` constraints and mirrored as TypeScript enums/constants in a shared module. If a code set grows or needs translated labels, promote it to a lookup table like `access_levels`.

## 5. Key design decisions

1. **UUIDv7 primary keys.** Time-ordered, so B-tree inserts stay fast. Every ID is generated in application code (`uuid` package, `v7()`), so the schema has **no database default** and runs on any supported PostgreSQL version. Field rows (`households`, `patient_logs`, `recordings`) get their ID from the mobile app, so a retried sync hits `ON CONFLICT (id) DO NOTHING` instead of creating duplicates.
2. **Two clocks.** `client_created_at` = when the visit happened (device). `created_at` = when the server received it. Reports use `client_created_at`; the gap is the "sync lag" KPI.
3. **Plain WGS84 coordinates.** `latitude` and `longitude` are `double precision` columns with range `CHECK`s, not a spatial type. A btree index on `(latitude, longitude)` serves bounding-box map queries. Distance comes from the `haversine_m()` SQL function (metres, spherical Earth; within a fraction of a percent at city scale). Accuracy, capture time, mock flag and status are stored with every point. A `CHECK` keeps the two coordinates and `location_status` consistent (both NULL ⇔ status 2 or 3). Upgrade path to PostGIS is in §7.
4. **`health_worker_id` on `patient_logs`** (as well as via household). It records *who made the visit*, keeps "my logs" queries a single indexed lookup, and stays correct if households are reassigned later.
5. **Patient data inside the log** (Phase 1). No `patients` table yet; see §7 for the planned upgrade.
6. **Audio outside the DB.** `recordings` holds the object-storage key, size, duration and SHA-256 so the server can verify uploads.
7. **No hard deletes of field data.** No `ON DELETE CASCADE` from households/logs/recordings; users are deactivated (`is_active = false`), never deleted. Only `refresh_tokens` cascade.
8. **`manager_id` on users.** Recorded now; in Phase 1 administrators see all health workers. It becomes the scoping key when Supervisors or multiple admin groups arrive.
9. **Search.** `pg_trgm` GIN index on `patient_name` for fuzzy admin search ("ravi kumr" finds "Ravi Kumar").
10. **`updated_at`** maintained by a single trigger function on every mutable table.

## 6. Reference queries

**Health worker heatmap (GeoJSON, households weighted by visit count, within map view):**
```sql
SELECT json_build_object(
  'type', 'FeatureCollection',
  'features', coalesce(json_agg(json_build_object(
     'type', 'Feature',
     'geometry', json_build_object('type', 'Point', 'coordinates', json_build_array(h.longitude, h.latitude)),
     'properties', json_build_object('id', h.id, 'label', h.label, 'visits', v.visits)
  )), '[]'::json)
)
FROM households h
JOIN (
  SELECT household_id, count(*) AS visits
  FROM patient_logs
  WHERE health_worker_id = $1
    AND client_created_at >= $2 AND client_created_at < $3
  GROUP BY household_id
) v ON v.household_id = h.id
WHERE h.health_worker_id = $1
  AND h.longitude BETWEEN $4 AND $6      -- minLon, maxLon
  AND h.latitude  BETWEEN $5 AND $7;     -- minLat, maxLat
```

**Per-worker KPIs (subset):**
```sql
SELECT l.health_worker_id,
       count(*)                                         AS visits,
       count(DISTINCT l.household_id)                   AS households_covered,
       count(DISTINCT (l.client_created_at AT TIME ZONE $tz)::date) AS active_days,
       round(100.0 * avg((r.id IS NOT NULL)::int), 1)   AS recording_coverage_pct,
       round(100.0 * avg((l.location_accuracy_m <= 50)::int), 1) AS good_location_pct
FROM patient_logs l
LEFT JOIN LATERAL (
  SELECT id FROM recordings
  WHERE patient_log_id = l.id AND upload_status = 1 LIMIT 1
) r ON true
WHERE l.client_created_at >= $1 AND l.client_created_at < $2
GROUP BY l.health_worker_id;
```

**Log far from its household (data-quality flag, metres):**
```sql
SELECT l.id,
       haversine_m(l.latitude, l.longitude, h.latitude, h.longitude) AS metres
FROM patient_logs l JOIN households h ON h.id = l.household_id
WHERE l.latitude IS NOT NULL AND h.latitude IS NOT NULL
  AND haversine_m(l.latitude, l.longitude, h.latitude, h.longitude) > 200;
```

Use `$tz` = the programme's local time zone (e.g. `Asia/Kolkata`) for any "per day" KPI.

## 7. Future migrations (planned, not built)

**Patient master** — the main planned refinement:
```sql
CREATE TABLE patients (
  id uuid PRIMARY KEY,                  -- UUIDv7 from the app
  household_id uuid REFERENCES households(id),
  full_name varchar(150) NOT NULL,
  date_of_birth date, sex smallint CHECK (sex IN (0,1,2,9)),
  phone varchar(20), external_id varchar(50),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE patient_logs ADD COLUMN patient_id uuid REFERENCES patients(id);  -- nullable: old logs stay valid
CREATE INDEX patient_logs_patient_idx ON patient_logs (patient_id, client_created_at DESC);
```
Existing logs keep their embedded metadata as the historical snapshot of what was recorded at that visit; a matching tool links them to `patients` over time.

**Others:**
| Need | Change |
|---|---|
| Multi-organisation | `organisations` table; `organisation_id` on `users`, `households` (+ row-level security) |
| Supervisor scoping | Use `users.manager_id`, or a `user_assignments` table for many-to-many |
| Household reassignment | `household_assignments(household_id, health_worker_id, from, to)` |
| Patient assignment history | `patient_assignment_history(id, patient_id, health_worker_id, assigned_by, assigned_at, unassigned_at)` — backend/DB logs when a patient was assigned to a worker (not shown in UI for now) [Future] |
| Log amendments | `patient_log_versions` table; logs stay immutable |
| Transcription | `recording_transcripts(recording_id, text, language, model, created_at)` |
| Large-scale maps | `h3-pg` extension + materialised `daily_visit_cells` |
| Report speed | Materialised views refreshed nightly (`mv_daily_worker_stats`) |
| Spatial queries beyond bbox and distance (polygons, vector tiles) | Enable PostGIS; add `geom geometry(Point,4326)` generated from `latitude`/`longitude`; GiST index. Coordinate columns stay the source of truth, so the API does not change |
| Huge `patient_logs` / `audit_events` | Range partitioning by month on `client_created_at` / `created_at` |

## 8. Operations
- **Migrations:** Drizzle Kit, committed to Git; never edit an applied migration. Extensions (`pg_trgm`, `citext`) are created in a custom migration (`drizzle-kit generate --custom`) because Drizzle doesn't create extensions itself.
- **Roles:** the app connects as a non-superuser `app` role that owns the schema objects; a separate read-only `reporting` role for BI tools [Future].
- **Backups:** daily encrypted backups + point-in-time recovery in production; a tested restore before go-live.
- **Retention:** prune `refresh_tokens` past expiry weekly; retention for logs, recordings and audit events to be decided with the programme owner.
- **Local setup (demo):** native PostgreSQL 16+ with the contrib package (for `pg_trgm` and `citext`). Recording files go to `STORAGE_DIR` on the backend machine. Back that folder up together with the database.
