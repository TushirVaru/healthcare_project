# Technical Plan — Healthcare Field Logging App

| | |
|---|---|
| **Status** | Current Architecture (Handover Baseline) |
| **Read with** | `PRD.md`, `API.md`, `DB_DESIGN.md` |

---

## 1. Architecture Overview

```text
┌──────────────────────────────────────────────────────────┐
│  flutter_app/ (Flutter: Android · Web · Windows)         │
│  Unified client routed by accessLevel (Worker / Admin)   │
│  - go_router · http · shared_preferences                 │
│  - connectivity_plus (OfflineSyncService + Cache)        │
│  - geolocator + Nominatim reverse geocoding              │
│  - record · audioplayers · image_picker · video_player   │
│  - flutter_map · pdf · printing · file_saver             │
└───────────────────────────┬──────────────────────────────┘
                            │ HTTPS/HTTP JSON (/api/v1)
                            ▼
┌──────────────────────────────────────────────────────────┐
│  backend/ — Node.js + TypeScript (Fastify + Zod)         │
│  auth · users · patients · patient-requests ·            │
│  assignments · patient-logs · recordings · maps ·        │
│  reports · storage · health · audit                      │
└──────────┬──────────────────────────────┬────────────────┘
           ▼                              ▼
┌──────────────────────┐    ┌──────────────────────────────┐
│ PostgreSQL 16+       │    │ StorageAdapter               │
│ (Drizzle ORM)        │    │ Demo: local disk + HMAC URLs │
│ Data, audit, reports │    │ Future: S3-compatible bucket │
└──────────────────────┘    └──────────────────────────────┘
```

Key decisions:
- **Shared Contracts (`packages/contracts/`):** Zod schemas, error catalogue, numeric codes, and limits are defined once in `@healthcare/contracts` and consumed by `backend/`.
- **Media files stay out of PostgreSQL:** Voice (`.m4a`) and video (`.mp4`) files are written to `StorageAdapter` via signed `PUT /api/v1/storage/upload/:token` URLs, verified by byte size + SHA-256 checksum, and streamed via signed `GET /api/v1/storage/download/:token` URLs.
- **Offline-first worker flow:** `OfflineSyncService` + `OfflineCacheService` persist queued checkup logs and local media file references in `SharedPreferences`, auto-syncing via `connectivity_plus` and a 15s background retry loop using idempotent client-generated UUIDs.
- **Plain WGS84 coordinates + readable address:** `latitude` and `longitude` are stored as `double precision` columns alongside `location_accuracy_m`, `location_captured_at`, `location_status`, `location_is_mocked`, and `location_address` (reverse-geocoded via Nominatim on client or server fallback).

---

## 2. Backend Stack (`backend/`)

| Concern | Choice | Notes |
|---|---|---|
| Runtime | Node.js LTS, TypeScript (strict) | ESM (`"type": "module"`) |
| Framework | Fastify + `fastify-type-provider-zod` | Schema-first validation & OpenAPI generation |
| ORM / DB | Drizzle ORM + `pg` pool | PostgreSQL 16+ (`pg_trgm`, `citext`) |
| Auth | JWT access token (15m) + rotating opaque refresh token (30d) | Argon2id password hashing; reuse detection |
| Storage | `StorageAdapter` (`local` driver) | HMAC-signed upload (15m) & download (5m) URLs |
| API Docs | `@fastify/swagger` + `@fastify/swagger-ui` | Served at `GET /docs` and `GET /docs/json` |
| Security | `@fastify/helmet`, `@fastify/cors`, `@fastify/rate-limit` | Pino body redaction on sensitive routes |
| Tests | Vitest + `app.inject()` | Unit tests + PostgreSQL integration/contract tests |

---

## 3. Flutter Client Architecture (`flutter_app/`)

- **Routing (`lib/router/app_router.dart`):** `go_router` redirects based on `AuthService` state and `accessLevel` (`<= 20` Admin shell, `> 20` Health Worker shell), enforcing `mustChangePassword` when required.
- **API Client (`lib/services/api_client.dart`):** Configured via `--dart-define=API_BASE_URL=...` (or runtime override). Handles bearer injection, automatic `POST /auth/refresh` on `401`, and typed `ApiError` mapping. Media upload/playback URLs normalize scheme/host/port against `ApiClient.instance.baseUrl` so physical devices reach the server seamlessly.
- **Offline Cache & Sync (`lib/services/offline_cache_service.dart`, `offline_sync_service.dart`):**
  - Caches assigned patients and per-patient checkup logs locally so workers can browse and create checkup logs offline.
  - Queues offline checkup logs + local voice/video file paths (`_pendingMedia`) and syncs automatically when internet returns.
- **Geo & Reverse Geocoding (`lib/services/location_service.dart`):**
  - `VisitLocationController` starts foreground GPS tracking (`geolocator`) when opening `NewCheckupLogScreen` and retains the highest-accuracy reading.
  - `VisitLocationController.reverseGeocode(lat, lon)` resolves coordinates to a readable `locationAddress` via Nominatim with an in-memory + `SharedPreferences` cache (`reverse_geocode_cache_v1`).
- **Voice & Video Pipeline (`lib/widgets/logs/`):**
  - **Voice (mandatory):** `VoiceRecorderController` (`record` + `audioplayers`) records `.m4a` audio (max 15 min / 10 MiB). Checkup logs cannot be saved without a recorded voice note.
  - **Video (optional):** `VideoRecorderController` (`image_picker` + `video_player`) captures up to 20 s (50 MiB max) and dynamically probes video duration.
  - **Playback:** `LogDetailContent` (shared by `LogDetailScreen` for workers and `AdminLogDetailScreen` for admins) fetches `/recordings/:id/playback-url` in parallel for every uploaded recording on the log and renders `AudioPlaybackCard` and `VideoPlaybackCard`.
- **Maps (`lib/screens/health/map_screen.dart`):**
  - Uses `flutter_map` with full-screen toggle, instant rendering of geocoded logs + persisted area-geocode cache (`geocode_area_cache_v1`), and parallel Nominatim lookups for uncached patient areas.
- **Exports (`lib/services/export_service.dart`):**
  - Admin CSV and PDF (`pdf` + `printing` + `file_saver`) exports for checkup logs and worker summaries.

---

## 4. Environments & Running Locally

### Backend (`backend/.env`)
| Variable | Purpose | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgres://app:password@localhost:5432/healthcare` |
| `JWT_ACCESS_SECRET` | JWT signing secret | `>= 32 random chars` |
| `STORAGE_DRIVER` | Storage backend | `local` |
| `STORAGE_DIR` | Local folder for recordings | `./storage-data` |
| `STORAGE_SIGNING_SECRET` | HMAC secret for upload/download URLs | `>= 32 random chars` |
| `PUBLIC_API_BASE` | Public base URL for signed URLs | `http://localhost:3000` |
| `CORS_ORIGINS` | Allowed web origins | `http://localhost:5173` |

### Running Commands
- **Start backend:** `cd backend && npm run dev` (or `npm start` after `npm run build`).
- **Run Flutter on Android (Samsung / physical device):**
  ```powershell
  cd flutter_app
  flutter run --dart-define=API_BASE_URL=http://<PC_LAN_IP>:3000/api/v1
  ```
- **Verify:**
  - Contracts: `cd packages/contracts && npm run build`
  - Backend: `cd backend && npx tsc --noEmit && npm test`
  - Flutter: `cd flutter_app && flutter analyze && flutter test`
