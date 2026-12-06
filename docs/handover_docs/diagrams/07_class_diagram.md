# Class Diagram

Shows the main classes, interfaces, and types on the backend server (grouped by module) and the Flutter client services and data model classes, with inheritance, implementation, and dependency relationships declared in the code.

## 1. Backend Server Modules, Storage, and Errors

```mermaid
classDiagram
    %% Shared Errors & Database Types
    class Error {
    }
    class AppError {
        +number statusCode
        +ErrorCode code
        +unknown[] details
    }
    Error <|-- AppError

    class Database {
        <<type>>
    }

    %% Auth Module
    class AuthRepository {
        -Database db
        +findUserByPhone(phone) Promise~UserAuthRow~
        +findUserById(userId) Promise~UserAuthRow~
        +recordFailedLogin(userId, count, lockedUntil) Promise~void~
        +recordSuccessfulLogin(userId, now) Promise~void~
        +rotateRefreshToken(input) Promise~boolean~
        +updatePasswordAndRevokeTokens(userId, hash) Promise~void~
    }
    class AuthService {
        -AuthRepository repo
        -AuditService audit
        -AuthServiceOptions options
        +login(input, meta) Promise~AuthSessionData~
        +loginAndSendOtp(input, meta) Promise~object~
        +verifyOtp(input, meta) Promise~AuthSessionData~
        +refresh(refreshToken, meta) Promise~AuthSessionData~
        +logout(userId, refreshToken, meta) Promise~void~
        +changePassword(userId, input, meta) Promise~UserProfile~
    }
    class UserAuthRow {
        <<interface>>
        +string id
        +number accessLevel
        +string phone
        +boolean isActive
        +boolean mustChangePassword
    }
    class RefreshTokenRow {
        <<interface>>
        +string id
        +string userId
        +string tokenHash
        +Date expiresAt
        +Date revokedAt
    }
    AuthService --> AuthRepository
    AuthService --> AuditService
    AuthRepository --> Database
    AuthRepository ..> UserAuthRow
    AuthRepository ..> RefreshTokenRow

    %% Users Module
    class UsersRepository {
        -Database db
        +listWorkers(filter) Promise~object~
        +findWorkerById(workerId) Promise~WorkerRow~
        +insertWorker(input) Promise~void~
        +updateWorkerStatus(workerId, isActive) Promise~void~
    }
    class UsersService {
        -UsersRepository repo
        -AuditService audit
        +listWorkers(query) Promise~object~
        +getWorker(workerId) Promise~WorkerSummary~
        +createWorker(actorId, input, meta) Promise~CreateWorkerData~
        +updateWorkerStatus(actorId, workerId, status, meta) Promise~WorkerSummary~
    }
    class WorkerRow {
        <<interface>>
        +string id
        +string fullName
        +string phone
        +boolean isActive
        +number assignedPatientCount
        +number logCount
    }
    UsersService --> UsersRepository
    UsersService --> AuditService
    UsersRepository --> Database
    UsersRepository ..> WorkerRow

    %% Patients & Assignments Modules
    class PatientsRepository {
        -Database db
        +listAdminPatients(filter) Promise~object~
        +listWorkerPatients(filter) Promise~object~
        +findPatientById(patientId) Promise~PatientDbRow~
        +getFilterFacets() Promise~object~
        +listLogsForPatient(patientId, page, pageSize) Promise~object~
    }
    class PatientsService {
        -PatientsRepository repo
        +listAdminPatients(query) Promise~object~
        +listMyPatients(workerId, query) Promise~object~
        +getPatient(patientId, actor) Promise~PatientDto~
        +getPatientLogs(patientId, actor, pagination) Promise~object~
    }
    class PatientDbRow {
        <<interface>>
        +string id
        +string fullName
        +number ageYears
        +number sex
        +string assignedWorkerId
    }
    class AssignmentsRepository {
        -Database db
        -PatientsRepository patientsRepo
        +findUserById(userId) Promise~AssigneeUserRow~
        +bulkSetAssignment(patientIds, workerId) Promise~PatientDbRow[]~
    }
    class AssignmentsService {
        -AssignmentsRepository repo
        -AuditService audit
        +assignPatients(actorId, patientIds, workerId, meta) Promise~AssignmentResultData~
        +unassignPatients(actorId, patientIds, meta) Promise~AssignmentResultData~
    }
    PatientsService --> PatientsRepository
    PatientsRepository --> Database
    PatientsRepository ..> PatientDbRow
    AssignmentsService --> AssignmentsRepository
    AssignmentsService --> AuditService
    AssignmentsRepository --> Database
    AssignmentsRepository --> PatientsRepository

    %% PatientLogs Module
    class PatientLogsRepository {
        -Database db
        +findPatientOwnership(patientId) Promise~PatientOwnershipRow~
        +findLogByIdWithRecordings(logId) Promise~object~
        +insertLog(input) Promise~void~
        +updateLocationAddress(logId, address) Promise~void~
        +listAdminLogs(filter) Promise~object~
    }
    class PatientLogsService {
        -PatientLogsRepository repo
        -AuditService audit
        +createOrGetIdempotent(actor, input, meta) Promise~object~
        +getLogById(logId, actor, meta) Promise~PatientLogDto~
        +listAdminLogs(query) Promise~object~
    }
    class PatientLogDbRow {
        <<interface>>
        +string id
        +string patientId
        +string healthWorkerId
        +number locationStatus
        +Date clientCreatedAt
    }
    class PatientLogWithOwnership {
        <<interface>>
        +string assignedWorkerId
    }
    PatientLogDbRow <|-- PatientLogWithOwnership
    PatientLogsService --> PatientLogsRepository
    PatientLogsService --> AuditService
    PatientLogsRepository --> Database
    PatientLogsRepository ..> PatientLogWithOwnership

    %% Recordings & Storage Modules
    class StorageAdapter {
        <<interface>>
        +string driver
        +ping() Promise~void~
        +createUploadUrl(key, options) Promise~SignedUrlResult~
        +createDownloadUrl(key, options) Promise~SignedUrlResult~
        +writeObject(key, data, options) Promise~StorageWriteResult~
        +readObject(key) Promise~StorageReadResult~
        +headObject(key) Promise~StorageObjectMetadata~
        +deleteObject(key) Promise~void~
    }
    class LocalStorageAdapter {
        +string driver
        +string rootDir
        +ping() Promise~void~
        +createUploadUrl(key, options) Promise~SignedUrlResult~
        +createDownloadUrl(key, options) Promise~SignedUrlResult~
        +writeObject(key, data, options) Promise~StorageWriteResult~
        +readObject(key) Promise~StorageReadResult~
        +headObject(key) Promise~StorageObjectMetadata~
        +deleteObject(key) Promise~void~
    }
    class RecordingsRepository {
        -Database db
        +findLogOwnership(logId) Promise~LogOwnershipRow~
        +findByLogAndKind(logId, kind) Promise~object~
        +insertRecording(input) Promise~void~
        +findByIdWithOwnership(recordingId) Promise~RecordingWithOwnership~
        +updateUploadStatus(recordingId, status, uploadedAt) Promise~RecordingDbRow~
    }
    class RecordingsService {
        -RecordingsRepository repo
        -StorageAdapter storage
        -AuditService audit
        +createUploadUrl(actor, input) Promise~UploadUrlData~
        +completeUpload(actor, recordingId, meta) Promise~RecordingSummary~
        +getPlaybackUrl(actor, recordingId, meta) Promise~PlaybackUrlData~
    }
    class RecordingDbRow {
        <<interface>>
        +string id
        +string patientLogId
        +number kind
        +number uploadStatus
    }
    class RecordingWithOwnership {
        <<interface>>
        +string healthWorkerId
        +string storageKey
        +string sha256
    }
    StorageAdapter <|.. LocalStorageAdapter
    RecordingDbRow <|-- RecordingWithOwnership
    RecordingsService --> RecordingsRepository
    RecordingsService --> StorageAdapter
    RecordingsService --> AuditService
    RecordingsRepository --> Database
    RecordingsRepository ..> RecordingWithOwnership

    %% Maps, Reports & Audit Modules
    class MapsRepository {
        -Database db
        +listMapLogs(filter) Promise~MapLogRow[]~
    }
    class MapsService {
        -MapsRepository repo
        +getWorkerMapLogs(workerId, query) Promise~GeoJsonFeatureCollection~
        +getAdminMapLogs(query) Promise~GeoJsonFeatureCollection~
    }
    class ReportsRepository {
        -Database db
        -PatientsRepository patientsRepo
        +getAggregateSummary(range) Promise~LogAggregateSummary~
        +getDailyLogCounts(range) Promise~DailyLogCountRow[]~
        +getPatientAndWorkerTotals() Promise~PatientTotalsRow~
        +getWorkerLeaderboard(range) Promise~WorkerLeaderboardDbRow[]~
        +getPatientReportData(patientId, range) Promise~object~
    }
    class ReportsService {
        -ReportsRepository repo
        -AuditService audit
        +getMyStats(workerId, query) Promise~WorkerStatsData~
        +getAdminSummary(query) Promise~AdminSummaryData~
        +getWorkerLeaderboard(query) Promise~WorkerLeaderboardRow[]~
        +getPatientReport(patientId, query, actor) Promise~PatientReportData~
    }
    class AuditService {
        -Database db
        +log(input, tx) Promise~void~
    }
    MapsService --> MapsRepository
    MapsRepository --> Database
    ReportsService --> ReportsRepository
    ReportsService --> AuditService
    ReportsRepository --> Database
    ReportsRepository --> PatientsRepository
    AuditService --> Database
```

## 2. Flutter Client Services and Data Models

```mermaid
classDiagram
    class Exception {
        <<interface>>
    }
    class ChangeNotifier {
    }
    class ApiError {
        +String code
        +String message
        +int status
        +String requestId
    }
    class ApiClient {
        +String baseUrl
        +request(path, method, body, query) Future~T~
        +listRequest(path, query) Future~ApiListResult~
    }
    class AuthService {
        +UserProfile currentUser
        +bool isSignedIn
        +signIn(phone, password) Future~UserProfile~
        +changePassword(current, next) Future~UserProfile~
        +signOut() Future~void~
        +restoreSession() Future~void~
    }
    class OfflineSyncService {
        +int pendingCount
        +bool isSyncing
        +enqueueLog(payload, voiceFile, videoFile) Future~void~
        +syncPendingLogs() Future~int~
    }
    class OfflineCacheService {
        +cachePatients(key, patients) Future~void~
        +loadCachedPatients(key) Future~List~
        +cacheRecentLogs(logs) Future~void~
    }
    class VisitLocationController {
        +int status
        +LocationReading bestReading
        +start() Future~void~
        +skipLocation() void
        +stopAndBuildInput() LocationInput
    }
    class RecordingUploadService {
        +uploadRecording(logId, kind, file) Future~RecordingSummary~
    }
    class ExportService {
        +exportPatientsCsv(patients) Future~String~
        +exportPatientsPdf(patients) Future~String~
        +exportLogsCsv(logs) Future~String~
        +exportLogsPdf(logs) Future~String~
    }

    Exception <|.. ApiError
    ChangeNotifier <|-- AuthService
    ChangeNotifier <|-- OfflineSyncService
    ChangeNotifier <|-- VisitLocationController

    class UserProfile {
        +String id
        +String fullName
        +String phone
        +int accessLevel
        +bool mustChangePassword
    }
    class AuthSessionData {
        +String accessToken
        +String refreshToken
        +int expiresInSeconds
        +UserProfile user
    }
    class PatientDto {
        +String id
        +String fullName
        +int ageYears
        +int sex
        +AssignedWorkerSummary assignedWorker
    }
    class PatientRequestDto {
        +String id
        +String requestedByWorkerId
        +String fullName
        +String status
    }
    class PatientLogDto {
        +String id
        +String patientId
        +String healthWorkerId
        +int locationStatus
        +List~RecordingSummary~ recordings
    }
    class LocationInput {
        +double latitude
        +double longitude
        +int status
        +bool isMocked
    }
    class RecordingSummary {
        +String id
        +String patientLogId
        +String kind
        +int uploadStatus
    }
    class WorkerSummary {
        +String id
        +String fullName
        +String phone
        +bool isActive
        +int assignedPatientCount
    }
    class WorkerStatsData {
        +int totalLogs
        +int patientsSeen
        +double voiceCoveragePct
        +List~DailyLogCount~ dailyLogs
    }
    class AdminSummaryData {
        +int totalLogs
        +int totalPatients
        +int unassignedPatients
        +int activeWorkers
    }
    class PatientReportData {
        +PatientDto patient
        +List~PatientLogDto~ logs
    }
    class GeoJsonLogFeature {
        +String id
        +String patientId
        +double latitude
        +double longitude
    }

    ApiClient ..> ApiError
    AuthService --> ApiClient
    AuthService ..> AuthSessionData
    AuthService ..> UserProfile
    AuthSessionData --> UserProfile
    OfflineSyncService --> ApiClient
    OfflineSyncService --> RecordingUploadService
    RecordingUploadService --> ApiClient
    RecordingUploadService ..> RecordingSummary
    VisitLocationController ..> LocationInput
    PatientLogDto --> RecordingSummary
    PatientReportData --> PatientDto
    PatientReportData --> PatientLogDto
    ExportService ..> PatientDto
    ExportService ..> PatientLogDto
    ExportService ..> WorkerSummary
```

## Legend

| Symbol | Meaning |
|---|---|
| `<\|--` | Inheritance (`extends`) |
| `<\|..` | Interface implementation (`implements`) |
| `-->` | Composition or held reference |
| `..>` | Dependency or returned/constructed type |
| `<<interface>>` | TypeScript interface or abstract Dart interface |
| `<<type>>` | TypeScript type alias |
