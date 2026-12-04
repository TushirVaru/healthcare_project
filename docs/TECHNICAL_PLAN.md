# Technical Plan — Healthcare Field Logging App

| | |
|---|---|
| **Status** | Draft v0.2 — Phase 1, demo build (native PostgreSQL, local file storage) |
| **Read with** | `PRD.md` (what), `DB_DESIGN.md` (data) |

> Context for AI coding agents. Library choices below were checked against official docs in Dec 2026. Always confirm exact APIs against the linked docs for the installed version before writing code.

---

## 1. Architecture overview

```
┌──────────────────────┐         ┌──────────────────────┐
│  mobile/ (Expo RN)   │         │  web/ (React+Vite)   │
│  Health Worker app   │         │  Admin dashboard     │
│  - expo-sqlite outbox│         │  - MapLibre GL JS    │
│  - expo-location     │         │  - TanStack Query    │
│  - expo-audio        │         │                      │
│  - MapLibre RN       │         │                      │
└─────────┬────────────┘         └──────────┬───────────┘
          │ HTTPS / JSON (REST /api/v1)     │
          ▼                                  ▼
┌─────────────────────────────────────────────────────┐
│ backend/ — Node.js + TypeScript (Fastify)            │
│ auth · users · households · patient-logs ·           │
│ recordings · sync · reports · audit                  │
└─────────┬──────────────────────────┬────────────────┘
          ▼                          ▼
┌──────────────────────┐   ┌───────────────────────────┐
│ PostgreSQL 16+       │   │ File storage (StorageAdapter)│
│ (native, no PostGIS) │   │ demo: local folder         │
│ data, reports        │   │ later: S3-compatible bucket│
└──────────────────────┘   └───────────────────────────┘
```

Key decisions:
- **Audio files never go in the database.** They go to file storage (a local folder in the demo, an S3-compatible bucket later); the DB stores the storage key, size, duration and checksum.
- **Offline-first mobile.** The phone is the source of truth until sync. IDs are generated on the device (UUIDv7) so retries are idempotent.
- **Plain latitude/longitude columns** (WGS84) for all location data. Bounding-box filters run in PostgreSQL on a btree index, and distance uses a `haversine_m()` SQL function. PostGIS remains an optional upgrade (DB_DESIGN §7). This keeps the demo to one native Postgres install.
- **Storage behind an interface.** Backend code talks to a `StorageAdapter`. The `local` driver serves the demo; an `s3` driver is added later with no change to routes or the mobile app.
- **One REST API** (`/api/v1`) serves both clients; access level decides what each user can call.

## 2. Backend stack

| Concern | Choice | Why |
|---|---|---|
| Runtime | Node.js LTS, TypeScript (strict) | Team stack |
| Framework | **Fastify** | Fast, schema-first, good plugin model, built-in pino logging |
| Validation | **Zod** (+ `fastify-type-provider-zod`) | One schema for validation, types and OpenAPI |
| ORM / migrations | **Drizzle ORM + drizzle-kit** | SQL-first, typed schema; custom SQL migrations for the contrib extensions |
| DB driver | `pg` (node-postgres) pool | Standard |
| Auth | JWT access token (15 min) + opaque refresh token (30 days, hashed in DB, rotated) | Works offline-friendly on mobile |
| Password hashing | `argon2` (Argon2id) | Current best practice |
| File storage | `StorageAdapter` interface. `local` driver for the demo (folder on disk, HMAC-signed URLs served by the API). `s3` driver later (`@aws-sdk/client-s3` + presigner) | No extra services to run for the demo; S3 later is a config change |
| API docs | `@fastify/swagger` + `@fastify/swagger-ui` | Generated from Zod schemas |
| Security | `@fastify/helmet`, `@fastify/cors`, `@fastify/rate-limit` | Baseline hardening |
| Tests | Vitest + Fastify `inject()`; a `healthcare_test` database on the same native Postgres | Fast, realistic |
| Local infra | Native PostgreSQL 16+ (contrib: `pg_trgm`, `citext`) + a storage folder. No Docker in the demo | Fewest moving parts. Docker, PostGIS and S3 can be added later without changing the API |

Drizzle note: Drizzle does not create extensions itself — `CREATE EXTENSION pg_trgm;` and `CREATE EXTENSION citext;` go in a custom migration (`drizzle-kit generate --custom`). UUIDv7 IDs are generated in code (`uuid` package, `v7()`), not by a database default.

## 3. API surface (Phase 1)

All routes under `/api/v1`. JSON. Auth via `Authorization: Bearer <access token>`. Access levels: **AD** = Administrator (20), **HW** = Health Worker (40). "Own" = rows where `health_worker_id = current user`.

### 3.1 Auth
| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/auth/login` | public | Phone + password → access + refresh token, user profile incl. `accessLevel`, `accessTitle` |
| POST | `/auth/refresh` | public (refresh token) | Rotate tokens |
| POST | `/auth/logout` | any | Revoke refresh token |
| GET | `/auth/me` | any | Current user profile |
| POST | `/auth/change-password` | any | Required when `mustChangePassword` |

### 3.2 Administrator — user management
| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/users` | List health workers (search, status, pagination) |
| POST | `/admin/users` | Create health worker (temp password) |
| GET | `/admin/users/:id` | Detail |
| PATCH | `/admin/users/:id` | Edit name/phone |
| POST | `/admin/users/:id/deactivate` · `/reactivate` | Toggle access, revoke tokens |
| POST | `/admin/users/:id/reset-password` | New temp password |

### 3.3 Health worker — field data
| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/sync` | HW | **Primary write path.** Batch upsert of households + patient logs + recording metadata created offline. Idempotent on client IDs. Returns per-item status. |
| GET | `/households` | HW (own) | List/search own households |
| GET | `/households/:id` | HW (own), AD | Detail + its logs |
| GET | `/patient-logs` | HW (own), AD (all) | List with filters (`from`, `to`, `householdId`, `workerId`, `urgent`, `followUp`, `q`) |
| GET | `/patient-logs/:id` | HW (own), AD | Detail (AD view is audited) |
| POST | `/recordings/:id/upload-url` | HW (own) | Short-lived signed upload URL for the audio file (see note below) |
| POST | `/recordings/:id/complete` | HW (own) | Confirm upload; server verifies object exists, size, checksum |
| GET | `/recordings/:id/playback-url` | HW (own), AD | Short-lived signed playback URL (AD access audited) |

Single-item `POST /households` and `POST /patient-logs` can exist as thin wrappers over the same service used by `/sync`, but the mobile app should always write through `/sync`.

**Recording URLs.** `upload-url` and `playback-url` always return a short-lived URL (upload 15 min, playback 5 min). With the `s3` driver these are presigned S3 URLs. With the `local` driver they point at the API itself (`PUT /api/v1/storage/upload/:token` and `GET /api/v1/storage/download/:token`), where the token is an HMAC-signed, single-purpose, expiring claim naming one storage key. The mobile app never sees which driver is in use, so the API contract is identical in both.

### 3.4 Maps
| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/me/map/households` | HW | GeoJSON FeatureCollection of own households, property `visits` = log count in range. Query: `from`, `to`, `bbox` |
| GET | `/admin/map/visits` | AD | GeoJSON of log points (or households with counts). Query: `from`, `to`, `bbox`, `workerId`, `urgent`, `followUp`, `mode=points|households` |

### 3.5 Reports
| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/me/stats` | HW | Personal KPIs (PRD §6.1) for `from`/`to` |
| GET | `/admin/reports/summary` | AD | Cumulative KPIs + time series (PRD §6.2) |
| GET | `/admin/reports/workers` | AD | Per-worker KPI table (leaderboard) |
| GET | `/admin/reports/workers/:id` | AD | Single worker report |
| GET | `/admin/reports/patient-logs/:id` | AD | Individual log report (PRD §6.3), audited |

### 3.6 System
`GET /health` (liveness), `GET /health/ready` (DB + storage reachable), `GET /docs` (Swagger UI, disabled in production or protected).

## 4. Logging the geo reference

**Library:** `expo-location` (foreground permission only — "while using the app"). No background location, which also avoids extra app-store review for background location.

**When to capture** — "on create of the log" is right, with one refinement: GPS needs a few seconds to get accurate, so start early and keep the best fix.

1. When the worker taps **New patient log**, request permission (if not granted) and start `watchPositionAsync` with high accuracy.
2. Keep the reading with the **best (lowest) accuracy** while the form is open.
3. On **Save**, stop watching and attach the best reading. If no reading yet, wait up to ~10 s for one; then save without location and set `location_status = no_fix`.
4. Households take their location from the reading at household creation (same logic). A household's location is not overwritten by later visits in Phase 1.

**What to store per log** (see `DB_DESIGN.md`):
- `latitude`, `longitude` — `double precision`, WGS84 degrees, as separate named columns. Mixing these up is the most common geo bug, so every API payload names both fields explicitly and never uses a bare `[lon, lat]` pair outside GeoJSON.
- `location_accuracy_m` — horizontal accuracy in metres.
- `location_captured_at` — the fix's own timestamp (not save time).
- `location_is_mocked` — Android reports whether the location came from a mock provider; flag it for admin review.
- `location_status` — 0 = ok, 1 = low accuracy (> 50 m), 2 = no fix, 3 = permission denied.

**Data quality rules** (feed the "Location quality" KPI): accuracy ≤ 50 m is good; flag logs > 200 m away from their household's point.

## 5. Maps & heatmaps

### 5.1 Recommendation: MapLibre on both clients
- **Mobile:** `@maplibre/maplibre-react-native`. It has an Expo config plugin and a native `HeatmapLayer`. It does **not** run in Expo Go — use a development build (`npx expo run:android` or EAS Build). Plan for this from day one.
- **Web:** `maplibre-gl` via `react-map-gl` (its MapLibre entry point). MapLibre GL JS has a native `heatmap` layer type. `deck.gl`'s `HeatmapLayer` is the upgrade path if you need GPU aggregation of very large datasets.
- **Why not Google Maps' heatmap?** The Maps JavaScript API Heatmap Layer was deprecated in May 2025 and became unavailable in May 2026; Google itself points to deck.gl as the replacement. On mobile, `react-native-maps` heatmaps tie you to the Google provider and its billing. MapLibre is open source, identical on web and mobile, and has no per-map-load fee from the library itself.

### 5.2 Map tiles (the actual cost decision)
MapLibre renders tiles; you still need a tile source:
| Option | Notes |
|---|---|
| **OpenFreeMap** | Free, no API key, vector tiles. Good default for Phase 1. |
| **MapTiler / Stadia Maps** | Hosted vector tiles with free tiers and paid SLAs; includes satellite options. |
| **Self-hosted** (Protomaps PMTiles on object storage) | Cheapest at scale, full control, works for offline packs later. |
| ❌ `tile.openstreetmap.org` | Not allowed for production app traffic under OSM's tile usage policy. |

Put the style URL in config (`EXPO_PUBLIC_MAP_STYLE_URL`, `VITE_MAP_STYLE_URL`) so the provider can be swapped without code changes. Confirm current free-tier limits and terms before launch.

### 5.3 How the heatmap is built
1. **Backend** returns GeoJSON (built from the `longitude`/`latitude` columns) filtered by date range, user scope and the map's current `bbox` (`latitude BETWEEN … AND longitude BETWEEN …` uses the btree index). The bbox filter does not handle a map view that crosses the 180° meridian, which is irrelevant for the demo region.
2. Each feature carries a numeric **weight** — e.g. `visits` (log count) for households.
3. **Client** loads it into a GeoJSON source and adds a heatmap layer:
   - `heatmap-weight` ← `visits` (interpolated, capped so one busy house doesn't dominate)
   - `heatmap-radius` and `heatmap-intensity` ← interpolate by zoom
   - `heatmap-opacity` fades out at high zoom while a **circle/pin layer** fades in, so zoomed-in users see individual houses.
4. **Mobile "My heatmap" can work offline** by building the GeoJSON from the local SQLite data instead of the API (tiles still need network in Phase 1).

### 5.4 Scaling path [Future]
- < ~50k points: send raw points (Phase 1).
- Larger: aggregate in Postgres — `GROUP BY` a rounded lat/lon grid per zoom level, or H3 hexagons (`h3-pg` extension) — and send counts.
- Very large / many users: serve vector tiles from PostGIS (`ST_AsMVT`, which needs the PostGIS upgrade) via Martin or pg_tileserv.

## 6. Voice recording pipeline

**Library:** `expo-audio` (`useAudioRecorder`, `useAudioRecorderState`, `setAudioModeAsync`, `AudioModule.requestRecordingPermissionsAsync`). Configure microphone permission text via its config plugin. `expo-av` is the legacy API — don't use it.

1. **Consent gate:** recording button disabled until consent = yes.
2. **Record** with speech-optimised custom options (mono, ~16–22 kHz sample rate, ~32–64 kbps AAC in `.m4a`) rather than the `HIGH_QUALITY` preset — speech stays clear and files are ~0.25–0.5 MB/min.
3. **Persist** the file in the app's document directory (not cache — the OS can clear cache). Recent `expo-audio` versions accept a `directory: 'document'` recording option; otherwise move the file with `expo-file-system` right after `stop()`.
4. Save recording metadata (client UUID, duration, size, SHA-256 checksum, local path) in SQLite in the same transaction as the log.
5. **Upload (when online):** after the log is synced → `POST /recordings/:id/upload-url` → `PUT` file to the signed URL → `POST /recordings/:id/complete`. Retry with exponential backoff. Delete the local file only after `complete` succeeds (keep a configurable grace period).
6. **Storage key format:** `recordings/{yyyy}/{mm}/{healthWorkerId}/{recordingId}.m4a`. Storage is private: the local folder is outside any web-served path, and the S3 bucket (later) has server-side encryption on.
7. **Playback** always via short-lived signed URLs (5 min, §3.3).

Max recording length: 15 min (configurable). Show elapsed time and a warning at 13 min.

## 7. Offline sync design

- **Local store:** `expo-sqlite` with tables mirroring `households`, `patient_logs`, `recordings`, plus `sync_state` columns (`pending | syncing | synced | failed`, `attempts`, `last_error`). Evaluate `expo-sqlite`'s SQLCipher option to encrypt the local DB at rest.
- **IDs:** generate **UUIDv7** on the device (`uuid` package `v7()`; React Native needs a `crypto.getRandomValues` polyfill such as `react-native-get-random-values` or `expo-crypto`). The server uses the client ID as the primary key → retries are safe (`INSERT … ON CONFLICT (id) DO NOTHING`).
- **Order:** households → patient logs → recording metadata → audio files.
- **Trigger:** on app foreground, on connectivity regained (`@react-native-community/netinfo`), after each save, and on manual "Sync now".
- **Batch size:** ≤ 50 items per `/sync` call; server processes each item independently in its own savepoint and returns per-item results.
- **Timestamps:** store both `client_created_at` (device clock) and `created_at`/`synced_at` (server clock). Reports use `client_created_at` for "when the visit happened" and flag drift > 10 min.
- **Immutability:** a log can be edited on the device until it's synced. After sync it is read-only in Phase 1.

## 8. Security & privacy checklist (Phase 1)
- TLS only; HSTS on web.
- Argon2id password hashing; temporary passwords force change on first login; login rate limiting + lockout after repeated failures.
- RBAC middleware on every route by `access_level`; ownership checks in the service layer (workers → own rows only).
- Refresh tokens stored hashed; rotated on use; revoked on logout/deactivation.
- Mobile tokens in `expo-secure-store`, never AsyncStorage.
- Private storage; short-lived signed URLs; never return file paths or bucket URLs to clients.
- `audit_events` row for: login, user create/update/deactivate, password reset, admin view of a patient log, recording playback.
- No patient data in server logs (pino redaction for request bodies on patient routes).
- Database backups (daily, encrypted) and a tested restore procedure before go-live.
- Define retention and deletion policy with the programme owner (PRD open question).

## 9. Mobile app size practices
- Ship **AAB** to Play Store (EAS production builds); measure Play Console download size, not the local APK.
- `expo-build-properties`: `enableMinifyInReleaseBuilds` + `enableShrinkResourcesInReleaseBuilds` (test release builds for R8 stripping issues).
- Keep assets lean (WebP, vector icons, few font weights); audit dependencies before adding native modules. MapLibre is the largest native dependency in this app — budget for it.

## 10. Web (admin) stack additions
- Routing: React Router; data: TanStack Query; forms: React Hook Form + Zod (share schemas with backend later via a `packages/shared` workspace — [Future]).
- Charts: a lightweight chart library (e.g. Recharts) for KPI trends.
- Map: `react-map-gl` + `maplibre-gl`.

## 11. Environments & config
| Var | Where | Example |
|---|---|---|
| `DATABASE_URL` | backend | `postgres://app:***@localhost:5432/healthcare` |
| `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL`, `REFRESH_TOKEN_TTL_DAYS` | backend | |
| `STORAGE_DRIVER`, `STORAGE_DIR`, `STORAGE_SIGNING_SECRET` | backend | `local`, `./storage-data`, ≥ 32 random chars (demo) |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | backend | [Future] only when `STORAGE_DRIVER=s3` |
| `BOOTSTRAP_ADMIN_PHONE`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME` | backend (seed only) | |
| `CORS_ORIGINS` | backend | `http://localhost:5173` |
| `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_MAP_STYLE_URL` | mobile | |
| `VITE_API_URL`, `VITE_MAP_STYLE_URL` | web | |

## 12. Build order (after setup prompts are done)
1. Backend auth + user management + seed admin.
2. Web: login, role routing, health worker management.
3. Mobile: login, secure session, role routing.
4. Mobile: SQLite outbox, households, patient log form, geo capture.
5. Backend `/sync`; mobile sync engine.
6. Recording capture + upload pipeline.
7. Maps: mobile "My heatmap", admin map.
8. Reports: `/me/stats`, admin summary/worker/log reports.
9. Audit log views, hardening, release build size check.
