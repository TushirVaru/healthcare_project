# Data Flow Diagrams (Level 0 and Level 1)

Shows external entities, internal system processes, PostgreSQL tables, file storage, local client cache, and labeled data flows derived from the code.

## Level 0: Context Diagram

```mermaid
flowchart LR
    HW["External Entity: Health Worker (Flutter mobile / web app)"]
    ADM["External Entity: Administrator (Flutter web / mobile app)"]
    SYS(["0.0 Community Care Logger System (Flutter Apps + Backend Server)"])
    OSM["External Service: OpenStreetMap (Nominatim & Tile Server)"]
    SMS["External Service: Twilio API / SMS Webhook (Optional)"]

    HW -->|"phone, password, newPassword, patient request, PatientLog payload, voice/video bytes, GPS coordinates"| SYS
    SYS -->|"AuthSessionData, assigned PatientDto list, PatientLogDto, GeoJSON map, WorkerStatsData, playback streams"| HW

    ADM -->|"phone, password, CreateWorkerRequest, worker status, patient request decision, assignment patientIds, filter queries"| SYS
    SYS -->|"AuthSessionData, AdminSummaryData, WorkerSummary, temporaryPassword, PatientReportData, GeoJSON map, playback streams, CSV/PDF exports"| ADM

    SYS -->|"latitude, longitude, area query"| OSM
    OSM -->|"location_address (display_name), geocoded lat/lon, PNG map tiles"| SYS

    SYS -->|"to phone, 6-digit OTP SMS body"| SMS
```

## Level 1: System Processes and Data Stores

```mermaid
flowchart TB
    HW["Health Worker (Flutter mobile / web app)"]
    ADM["Administrator (Flutter web / mobile app)"]
    OSM["OpenStreetMap (Nominatim & Tiles)"]
    SMS["Twilio / SMS Webhook"]

    P1(["1.0 Authentication & Sessions"])
    P2(["2.0 User & Worker Management"])
    P3(["3.0 Patient & Assignment Management"])
    P4(["4.0 Checkup Visit Logging & Sync"])
    P5(["5.0 Recording Upload, Transcoding & Playback"])
    P6(["6.0 Maps, Statistics, Reports & Audit"])

    D1[("D1: access_levels")]
    D2[("D2: users")]
    D3[("D3: refresh_tokens")]
    D4[("D4: patients")]
    D5[("D5: patient_requests")]
    D6[("D6: patient_logs")]
    D7[("D7: recordings")]
    D8[("D8: audit_events")]
    D9[("D9: Local File Storage (STORAGE_DIR)")]
    D10[("D10: Flutter Local Cache (SharedPreferences)")]

    HW -->|"phone, password, currentPassword, newPassword"| P1
    ADM -->|"phone, password, currentPassword, newPassword"| P1
    P1 -->|"AuthSessionData, UserProfile"| HW
    P1 -->|"AuthSessionData, UserProfile"| ADM
    P1 -->|"OTP SMS payload"| SMS
    P1 <-->|"user auth row, passwordHash, failedLoginCount, lockedUntil"| D2
    P1 -->|"access_levels.title"| D1
    P1 <-->|"tokenHash, expiresAt, revokedAt, replacedBy"| D3
    P1 <-->|"cached credentials, tokens, user profile"| D10
    P1 -->|"auth.* audit events"| D8

    ADM -->|"fullName, phone, temporaryPassword, status"| P2
    P2 -->|"WorkerSummary, temporaryPassword"| ADM
    P2 <-->|"worker rows, isActive, managerId, createdBy"| D2
    P2 -->|"revoke active tokens on deactivation"| D3
    P2 -->|"worker.* audit events"| D8

    HW -->|"new patient request fields"| P3
    ADM -->|"approve/reject decision, patientIds, healthWorkerId"| P3
    P3 -->|"assigned PatientDto list"| HW
    P3 -->|"filtered PatientDto list, PatientFiltersData, AssignmentResultData"| ADM
    P3 <-->|"patient_requests rows (status, reviewedByAdminId, createdPatientId)"| D5
    P3 <-->|"patients rows (assignedWorkerId)"| D4
    P3 <-->|"cached patients"| D10
    P3 -->|"patients.* audit events"| D8

    HW -->|"vitals, flags, notes, GPS location, clientCreatedAt"| P4
    P4 -->|"PatientLogDto"| HW
    P4 <-->|"patient_logs rows (locationAddress, receivedAt)"| D6
    P4 <-->|"offline log queue (pending_offline_logs_v1)"| D10
    P4 -->|"lat, lon"| OSM
    OSM -->|"display_name address"| P4
    P4 -->|"log.created audit event"| D8

    HW -->|"logId, kind, sizeBytes, sha256, durationMs, binary media"| P5
    P5 -->|"uploadUrl, RecordingSummary"| HW
    ADM -->|"recordingId playback request"| P5
    P5 -->|"playbackUrl, audio/video byte stream"| ADM
    P5 <-->|"recordings metadata (storageKey, uploadStatus, uploadedAt)"| D7
    P5 <-->|"writeObject, headObject, readObject (.m4a, .mp4, .webm)"| D9
    P5 -->|"recording.* audit events"| D8

    HW -->|"date range, map request"| P6
    ADM -->|"report/map/log filters, CSV/PDF export trigger"| P6
    P6 -->|"Visit map GeoJSON, WorkerStatsData"| HW
    P6 -->|"AdminSummaryData, WorkerLeaderboardRow, PatientReportData, GeoJSON, CSV/PDF"| ADM
    D6 -->|"patient_logs metrics & coordinates"| P6
    D4 -->|"patients demographics & assignment"| P6
    D7 -->|"recording upload counts"| P6
    D2 -->|"worker roster"| P6
    P6 <-->|"cached map features, logs, geocode areas, tiles"| D10
    P6 -->|"lat/lon & area queries -> tiles & coordinates"| OSM
    P6 -->|"report.*.viewed audit events"| D8
```

## Legend

| Symbol | Meaning |
|---|---|
| Rectangle (`[...]`) | External entity or external service |
| Stadium (`([...])`) | System process (`0.0` at Level 0, `1.0`–`6.0` at Level 1) |
| Cylinder (`[(...)]`) | Persistent database table, file store, or local client cache |
| Arrow (`-->` / `<-->`) | Directed or bidirectional data flow labeled with code field/DTO names |
