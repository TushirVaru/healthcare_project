# Entity-Relationship (ER) Diagram

Shows all eight PostgreSQL tables defined in `backend/src/db/schema/`, their primary keys, foreign keys, unique keys, and table relationships.

```mermaid
erDiagram
    access_levels {
        smallint level PK
        varchar title UK
    }

    users {
        uuid id PK
        smallint access_level FK
        varchar phone UK
        citext email UK
        uuid manager_id FK
        uuid created_by FK
        boolean is_active
        boolean must_change_password
    }

    refresh_tokens {
        uuid id PK
        uuid user_id FK
        char token_hash UK
        uuid replaced_by FK
        timestamptz expires_at
        timestamptz revoked_at
    }

    patients {
        uuid id PK
        varchar full_name
        smallint age_years
        smallint sex
        varchar phone UK
        uuid assigned_worker_id FK
    }

    patient_requests {
        uuid id PK
        uuid requested_by_worker_id FK
        text full_name
        text status
        uuid reviewed_by_admin_id FK
        uuid created_patient_id
    }

    patient_logs {
        uuid id PK
        uuid patient_id FK
        uuid health_worker_id FK
        boolean is_urgent
        boolean follow_up_required
        smallint location_status
        timestamptz client_created_at
    }

    recordings {
        uuid id PK
        uuid patient_log_id FK
        uuid health_worker_id FK
        smallint kind
        varchar storage_key UK
        smallint upload_status
    }

    audit_events {
        bigint id PK
        uuid actor_user_id FK
        varchar action
        varchar entity_type
        uuid entity_id
        timestamptz created_at
    }

    access_levels ||--o{ users : "defines role (access_level)"
    users |o--o{ users : "manages (manager_id)"
    users |o--o{ users : "creates (created_by)"
    users ||--o{ refresh_tokens : "owns (on delete cascade)"
    refresh_tokens |o--o| refresh_tokens : "replaces (replaced_by)"
    users |o--o{ patients : "assigned to (assigned_worker_id)"
    users ||--o{ patient_requests : "submits (requested_by_worker_id)"
    users |o--o{ patient_requests : "reviews (reviewed_by_admin_id)"
    patients ||--o{ patient_logs : "has (patient_id)"
    users ||--o{ patient_logs : "records (health_worker_id)"
    patient_logs ||--o{ recordings : "attaches (patient_log_id, unique per kind)"
    users ||--o{ recordings : "owns (health_worker_id)"
    users |o--o{ audit_events : "triggers (actor_user_id)"
```

Note: `patient_requests.created_patient_id` stores the created `patients.id` when an administrator approves a request in `patient-requests.routes.ts`, without a foreign-key constraint in `patient-requests.ts`.

No differences were found between the schema code in `backend/src/db/schema/*.ts` and Annexure A (`A_database_tables.md`).

## Legend

| Symbol | Meaning |
|---|---|
| `PK` | Primary key column |
| `FK` | Foreign key column referencing another row |
| `UK` | Unique key column |
| `\|\|--o{` | One (mandatory) to zero-or-many relationship |
| `\|o--o{` | Zero-or-one (optional) to zero-or-many relationship |
| `\|o--o\|` | Zero-or-one to zero-or-one self-reference |
