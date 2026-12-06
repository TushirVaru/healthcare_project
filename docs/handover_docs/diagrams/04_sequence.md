# Sequence Diagrams

Time-ordered message sequences between the Flutter client apps, Backend Server, PostgreSQL database, and Local File Storage for the four core API flows, including error paths.

## 1. Login and Token Refresh

```mermaid
sequenceDiagram
    actor User
    participant App as Flutter mobile / web app
    participant Server as Backend Server (authRoutes / AuthService)
    participant DB as PostgreSQL (users / refresh_tokens / audit_events)

    User->>App: Enter phone and password, tap Sign in
    App->>Server: POST /api/v1/auth/login
    Server->>DB: AuthRepository.findUserByPhone(phone)
    alt Unknown phone or invalid Argon2id password
        Server->>DB: recordFailedLogin (lock 15m at 5) + insertAuditEvent
        Server-->>App: 401 AUTH_INVALID_CREDENTIALS or 423 AUTH_ACCOUNT_LOCKED
    else Account inactive (isActive = false)
        Server->>DB: insertAuditEvent(auth.login.inactive)
        Server-->>App: 403 FORBIDDEN
    else Valid active user
        Server->>DB: recordSuccessfulLogin + insertRefreshToken + insertAuditEvent
        Server-->>App: 200 { accessToken, refreshToken, expiresInSeconds, user }
    end

    Note over App,Server: On 401 token expiry in ApiClient._rawRequest
    App->>Server: POST /api/v1/auth/refresh { refreshToken }
    Server->>DB: AuthRepository.findRefreshTokenByHash(sha256)
    alt Token not found or user inactive
        Server-->>App: 401 AUTH_TOKEN_INVALID
    else Token already revoked (revokedAt != null)
        Server->>DB: revokeAllUserRefreshTokens + insertAuditEvent(auth.refresh.reused)
        Server-->>App: 401 AUTH_TOKEN_REUSED
    else Token expired (expiresAt <= now)
        Server-->>App: 401 AUTH_TOKEN_EXPIRED
    else Valid unrevoked token
        Server->>DB: Transaction: rotateRefreshToken (insert new, set revoked_at + replaced_by)
        Server-->>App: 200 { accessToken, refreshToken, expiresInSeconds, user }
    end
```

## 2. Creating a Checkup Visit with Voice and Video Uploads

```mermaid
sequenceDiagram
    actor HW as Health Worker
    participant App as Flutter mobile / web app
    participant Server as Backend Server (patientLogs / recordings / storage)
    participant DB as PostgreSQL (patients / patient_logs / recordings / audit_events)
    participant FS as Local File Storage (STORAGE_DIR)

    HW->>App: Fill vitals, flags, voice (mandatory), video (optional), notes, location; tap Save checkup log
    alt No internet or NETWORK_ERROR
        App->>App: OfflineSyncService.enqueueLog() + OfflineCacheService
        App-->>HW: Show "No internet - saved locally till internet is available."
    else Online
        App->>Server: POST /api/v1/patient-logs (client UUIDv4 id)
        Server->>DB: findPatientOwnership + findLogByIdWithRecordings
        alt Patient missing or not assigned to worker
            Server-->>App: 404 NOT_FOUND or 403 PATIENT_NOT_ASSIGNED
        else UUID already belongs to another patient or worker
            Server-->>App: 409 LOG_ALREADY_EXISTS
        else Same patient and worker retry
            Server-->>App: 200 existing PatientLogDto
        else New checkup log
            Server->>DB: insertLog + insertAuditEvent(log.created)
            Server-->>App: 201 PatientLogDto
        end

        loop For voice (kind=voice) and optional video (kind=video)
            App->>Server: POST /api/v1/recordings/upload-url (logId, kind, sizeBytes, sha256, durationMs)
            alt Duration or size over limit, or duplicate kind for log
                Server-->>App: 422 RECORDING_TOO_LONG / 413 RECORDING_TOO_LARGE / 409 RECORDING_ALREADY_EXISTS
            else Valid upload request
                Server->>DB: insertRecording(upload_status = 0)
                Server-->>App: 201 { recordingId, uploadUrl, expiresAt }
                App->>Server: PUT /api/v1/storage/upload/:token (binary body)
                Server->>FS: LocalStorageAdapter.writeObject (temp .tmp -> fsync -> rename)
                Server-->>App: 204 No Content
                App->>Server: POST /api/v1/recordings/:recordingId/complete
                Server->>FS: LocalStorageAdapter.headObject(storageKey)
                alt Size or SHA-256 mismatch
                    Server->>DB: updateUploadStatus(2 FAILED)
                    Server-->>App: 422 RECORDING_VERIFICATION_FAILED
                else Verified
                    Server->>FS: Trigger async normalizeMediaFileInPlace (ffmpeg)
                    Server->>DB: updateUploadStatus(1 UPLOADED, uploadedAt) + insertAuditEvent
                    Server-->>App: 200 RecordingSummary
                end
            end
        end
    end
```

## 3. Playing Back a Recording

```mermaid
sequenceDiagram
    actor User as Administrator / Health Worker
    participant App as Flutter mobile / web app
    participant Server as Backend Server (patientLogs / recordings / storage)
    participant DB as PostgreSQL (patient_logs / recordings / audit_events)
    participant FS as Local File Storage (STORAGE_DIR)

    User->>App: Open a Checkup log (LogDetailContent)
    App->>Server: GET /api/v1/patient-logs/:logId
    Server->>DB: findLogByIdWithRecordings
    alt Worker not owner and not assigned to patient
        Server-->>App: 403 PATIENT_NOT_ASSIGNED
    else Authorized
        Server-->>App: 200 PatientLogDto (includes recordings list)
    end

    loop For each recording with uploadStatus = 1
        App->>Server: GET /api/v1/recordings/:recordingId/playback-url
        Server->>DB: RecordingsRepository.findByIdWithOwnership
        alt Recording missing or unauthorized
            Server-->>App: 404 NOT_FOUND or 403 PATIENT_NOT_ASSIGNED
        else uploadStatus != 1
            Server-->>App: 409 RECORDING_NOT_UPLOADED
        else Uploaded
            Server->>FS: Await in-flight normalization; probe/transcode video to H.264 if needed
            Server->>DB: insertAuditEvent(recording.playback_url.issued)
            Server-->>App: 200 { recordingId, playbackUrl, expiresAt, mimeType, durationMs }
            App->>Server: GET /api/v1/storage/download/:token (optional Range header)
            Server->>FS: LocalStorageAdapter.readObject(storageKey)
            alt File missing on disk
                Server-->>App: 404 NOT_FOUND
            else File exists
                Server-->>App: 200 OK or 206 Partial Content (audio/video stream)
            end
        end
    end
```

## 4. Bulk Patient Assignment

```mermaid
sequenceDiagram
    actor Admin as Administrator
    participant App as Flutter web / mobile app
    participant Server as Backend Server (assignmentsRoutes / AssignmentsService)
    participant DB as PostgreSQL (users / patients / audit_events)

    Admin->>App: Select 1..200 patients, tap Assign to... (or Clear assignment)
    alt Assign to worker
        App->>Server: POST /api/v1/admin/assignments { patientIds, healthWorkerId }
        Server->>Server: requireAccessLevel(20)
        alt Caller accessLevel > 20
            Server-->>App: 403 FORBIDDEN
        else Admin authorized
            Server->>DB: AssignmentsRepository.findUserById(healthWorkerId)
            alt Worker missing / accessLevel != 40 / isActive = false
                Server-->>App: 404 NOT_FOUND / 422 INVALID_ASSIGNEE_ROLE / 409 WORKER_INACTIVE
            else Active health worker
                Server->>DB: Transaction: SELECT FOR UPDATE on patients, verify all IDs exist, UPDATE assigned_worker_id
                alt One or more patientIds missing
                    Server-->>App: 404 NOT_FOUND (rollback)
                else All updated
                    Server->>DB: insertAuditEvent(patients.assigned)
                    Server-->>App: 200 { updatedCount, patients }
                end
            end
        end
    else Unassign
        App->>Server: POST /api/v1/admin/assignments/unassign { patientIds }
        Server->>DB: Transaction: SELECT FOR UPDATE on patients, UPDATE assigned_worker_id = null
        Server->>DB: insertAuditEvent(patients.unassigned)
        Server-->>App: 200 { updatedCount, patients }
    end
```

## Legend

| Symbol | Meaning |
|---|---|
| Solid arrow (`->>`) | Request or command sent to target participant |
| Dashed arrow (`-->>`) | Response or error returned to caller |
| `alt` / `else` | Conditional success and error execution paths |
| `loop` | Repeated step per recording or attachment |
