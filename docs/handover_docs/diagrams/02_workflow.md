# System Workflow Diagrams

Activity diagrams showing the four core business workflows with role swimlanes, decision points, and error handling paths derived from the code.

## 1. Creating a Health Worker Account and First Login

```mermaid
flowchart TD
    subgraph Admin["Administrator (Flutter web app / Flutter mobile app)"]
        A1["Open Workers -> New worker"] --> A2["Enter Full name, Phone (E.164), optional Temporary password"]
        A2 --> A3{"Client validation passes?"}
        A3 -->|No| A2
        A3 -->|Yes| A4["Submit Create worker (POST /api/v1/admin/workers)"]
    end

    subgraph Server1["Backend Server"]
        S1{"Phone unique in users?"} -->|No| S2["Return CONFLICT (409)"]
        S1 -->|Yes| S3["Hash temp password (Argon2id), insert user (mustChangePassword=true, isActive=true), log audit"]
        S3 --> S4["Return 201 with temporaryPassword"]
    end

    subgraph Worker["Health Worker (Flutter mobile app)"]
        W1["Receive temporary password (shown once)"] --> W2["Enter Phone and Password on Sign in"]
        W2 --> W3["Submit POST /api/v1/auth/login"]
    end

    subgraph Server2["Backend Server (Auth)"]
        S5{"Credentials valid & not locked & isActive?"} -->|No| S6["Increment failedLoginCount (lock 15m at 5) / Return 401, 423, or 403"]
        S5 -->|Yes| S7["Issue JWT + refresh token (mustChangePassword=true)"]
        S7 --> S8["App router sees mustChangePassword=true -> Redirect to Change password"]
    end

    A4 --> S1
    S2 --> A2
    S4 --> W1
    W3 --> S5
    S6 --> W2
```

## 2. Password Change at First Login

```mermaid
flowchart TD
    subgraph User["User (Flutter mobile app / Flutter web app)"]
        U1["View Change password screen"] --> U2["Enter Current password, New password, Confirm new password"]
        U2 --> U3{"Current non-empty, New >= 8 chars, matches Confirm, != Current?"}
        U3 -->|No| U4["Show inline validation error"] --> U2
        U3 -->|Yes| U5["Tap Update password (POST /api/v1/auth/change-password)"]
    end

    subgraph Server["Backend Server"]
        P1{"Current password matches Argon2id hash?"} -->|No| P2["Return AUTH_CURRENT_PASSWORD_INVALID (401)"]
        P1 -->|Yes| P3{"New password 8..128 chars?"}
        P3 -->|No| P4["Return VALIDATION_ERROR (400)"]
        P3 -->|Yes| P5["Transaction: update passwordHash, set mustChangePassword=false, revoke all refreshTokens"]
        P5 --> P6["Insert audit_events (auth.password.changed)"]
        P6 --> P7["Client calls POST /api/v1/auth/login and routes to home (/health/patients or /admin)"]
    end

    U5 --> P1
    P2 --> U2
    P4 --> U2
```

## 3. Patient Assignment and Unassignment

```mermaid
flowchart TD
    subgraph Admin["Administrator (Flutter web app / Flutter mobile app)"]
        B1["Open Patients tab"] --> B2["Search or open Filters (Assignment, Locality, City, Postal code, Sex, Age)"]
        B2 --> B3["Select patient checkboxes (or Select all on this page)"]
        B3 --> B4{"Assign or Clear?"}
        B4 -->|Assign| B5["Tap Assign to... and pick active worker (POST /api/v1/admin/assignments)"]
        B4 -->|Unassign| B6["Tap Clear assignment (POST /api/v1/admin/assignments/unassign)"]
    end

    subgraph Server["Backend Server"]
        R1{"Batch size 1..200?"} -->|No| R2["Return VALIDATION_ERROR (400)"]
        R1 -->|Yes| R3{"Assign action?"}
        R3 -->|Yes| R4{"Target user exists, level=40, isActive=true?"}
        R4 -->|No| R5["Return NOT_FOUND (404), INVALID_ASSIGNEE_ROLE (422), or WORKER_INACTIVE (409)"]
        R4 -->|Yes| R6{"All patientIds exist?"}
        R3 -->|No| R6
        R6 -->|No| R7["Rollback and return NOT_FOUND (404)"]
        R6 -->|Yes| R8["Transaction: update patients.assigned_worker_id, log audit_events, return updatedCount"]
    end

    B5 --> R1
    B6 --> R1
    R8 --> B1
```

## 4. Checkup Visit From Start to Save (Including Recording Uploads)

```mermaid
flowchart TD
    subgraph Worker["Health Worker (Flutter mobile app)"]
        V1["Open patient -> Tap New checkup log (generate client UUIDv4)"] --> V2["Enter optional Vitals & Flags (Mark as urgent / Follow-up required)"]
        V2 --> V3["Record mandatory Voice note (13m warning, 15m auto-stop)"]
        V3 --> V4["Record optional Video note (max 20s) and enter Notes (<= 1000 chars)"]
        V4 --> V5{"GPS fix acquired or Save without location?"}
        V5 -->|Fix acquired| V6["Set status Good (<=50m) or Low accuracy (>50m)"]
        V5 -->|Skipped / Denied| V7["Set status No fix or Permission denied"]
        V6 --> V8["Tap Save checkup log"]
        V7 --> V8
        V8 --> V9{"Voice saved & client validation passes?"}
        V9 -->|No| V2
        V9 -->|Yes| V10{"Internet available?"}
        V10 -->|No| V11["Queue log + media paths in OfflineSyncService (tap Sync now when online)"]
        V10 -->|Yes| V12["POST /api/v1/patient-logs"]
    end

    subgraph Server["Backend Server & Storage"]
        L1{"Patient assigned to worker & constraints valid?"} -->|No| L2["Return PATIENT_NOT_ASSIGNED (403) or VALIDATION_ERROR (400)"]
        L1 -->|Yes| L3["Insert or return existing patient_logs (idempotent on id) + audit_events"]
        L3 --> L4["For voice & optional video: POST /api/v1/recordings/upload-url -> PUT /api/v1/storage/upload/:token -> POST /api/v1/recordings/:id/complete"]
        L4 --> L5{"All media verified (size & SHA-256)?"}
        L5 -->|Yes| L6["Mark upload_status=1, normalize media (ffmpeg), navigate to Checkup log"]
        L5 -->|No| L7["Keep saved log, show Retry voice/video upload on New checkup log"]
    end

    V12 --> L1
```

## Legend

| Symbol | Meaning |
|---|---|
| Rectangle (`[...]`) | Process step or action performed by a role or server |
| Diamond (`{...}`) | Decision or validation branch |
| Subgraph (`subgraph`) | Swimlane identifying the actor or system boundary |
