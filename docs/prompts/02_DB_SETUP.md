# Prompt 02 — Database & local storage setup (native PostgreSQL 16+, Drizzle, local file storage)

> Paste everything below the line into Google Antigravity. Run this **after** `01_BACKEND_SETUP.md` is complete and committed. Requires **PostgreSQL 16+ installed natively** (server, `psql`, and the `contrib` package). **No Docker, no PostGIS, no SeaweedFS.**

---

# Task: Set up the database, local file storage, schema, migrations and seed

## Context — read first
- `docs/DB_DESIGN.md` — data model, access levels, coded values, design decisions (§5.3 covers coordinates)
- `docs/sql/001_initial_schema.sql` — **the reference schema. The database your migrations produce must be equivalent to it** (same tables, columns, types, nullability, defaults, constraints, indexes, triggers, function, view and seed rows).
- `docs/TECHNICAL_PLAN.md` §2, §3.3 (recording URLs), §6, §11 — stack, storage, env vars
- `backend/` — the Fastify template from prompt 01 (Drizzle, `src/db/`, `src/storage/` already scaffolded)

## Rules
- Use current stable versions. Confirm APIs in the official docs for the installed version (Drizzle ORM, drizzle-kit, node-postgres, uuid). If anything here conflicts with the docs, follow the docs and tell me what changed.
- **Do not install or use Docker, PostGIS, or SeaweedFS.** If native PostgreSQL 16+ with contrib is not available, stop and tell me. Do not substitute containers.
- **Do not change the data model.** If you think something in the reference schema is wrong, stop and ask me.
- Every ID is a UUIDv7 generated in application code with `uuid`'s `v7()`. Do not use database UUID defaults.
- Coordinates are plain `latitude` / `longitude` columns (WGS84). Do not add PostGIS types or extensions.
- Never hard-code credentials in code; use env vars. Never commit `.env`.
- No patient data in seed scripts or test fixtures outside the test database. Only lookup rows and the bootstrap admin.

## 1. Local database — native PostgreSQL
1. Confirm the server is running and `psql` works. Confirm the contrib extensions exist:
   `SELECT name FROM pg_available_extensions WHERE name IN ('pg_trgm','citext');` must return 2 rows. If it does not, the contrib package is missing; tell me how to install it for this OS.
2. Create `infra/setup-local-db.sql` (repo root, committed). It creates the `app` role and two databases, and is safe to run once on a fresh server:
   ```sql
   CREATE ROLE app LOGIN PASSWORD 'app_dev_password';
   CREATE DATABASE healthcare      OWNER app;
   CREATE DATABASE healthcare_test OWNER app;
   \c healthcare
   ALTER SCHEMA public OWNER TO app;
   \c healthcare_test
   ALTER SCHEMA public OWNER TO app;
   ```
   Run it as the local superuser, for example `psql -U postgres -f infra/setup-local-db.sql`. Use the superuser name your install actually has. The password is the development default only, and the README must say so.
3. `pg_trgm` and `citext` are trusted extensions (PostgreSQL 13+), so the `app` role can create them in its own database. Confirm this in the migration step. If it fails, stop and tell me; do not run the migrations as a superuser.
4. `infra/README.md`: how to install PostgreSQL 16+ on macOS / Windows / Linux (point to the official downloads, do not guess commands), how to run `setup-local-db.sql`, how to reset (`DROP DATABASE healthcare; DROP DATABASE healthcare_test;` then re-run the setup and the migrations), and the storage reset (delete `backend/storage-data/`).

## 2. Drizzle schema — `backend/src/db/schema/`
One file per table, re-exported from `index.ts`:
`access-levels.ts`, `users.ts`, `refresh-tokens.ts`, `households.ts`, `patient-logs.ts`, `recordings.ts`, `audit-events.ts`.

Mapping rules:
- Column names are `snake_case` in the DB; TypeScript properties are `camelCase`. Use explicit column names everywhere so there is one way to read them.
- UUID PKs: **every** `uuid().primaryKey()` has **no default**. The application generates the value (`v7()` from `uuid`) before insert.
- Coordinates: `doublePrecision('latitude')` and `doublePrecision('longitude')`, both nullable, with `CHECK`s `latitude BETWEEN -90 AND 90` and `longitude BETWEEN -180 AND 180` (names `households_latitude_check`, `households_longitude_check`, and the same pattern for `patient_logs`).
- `location_accuracy_m`: `real`. `location_status`, `patient_sex`, `upload_status`: `smallint` with the same `CHECK … IN (…)` lists as the reference SQL.
- Btree index on coordinates, partial: `index('households_location_idx').on(t.latitude, t.longitude).where(sql\`latitude IS NOT NULL\`)`. Same for `patient_logs_location_idx`. **No GiST, no geometry type.**
- GIN trigram index on `patient_logs.patient_name` using `gin_trgm_ops` (see Drizzle docs for the operator-class syntax of the installed version).
- Other partial indexes (`WHERE is_active`, `WHERE follow_up_required`, `WHERE is_urgent`, `WHERE revoked_at IS NULL`, `WHERE upload_status <> 1`) exactly as in the reference SQL.
- BRIN index on `audit_events.created_at`.
- `audit_events.id`: `bigint` identity (`generatedAlwaysAsIdentity()`).
- `users.email`: `citext` via a Drizzle `customType`.
- `inet`, `char(64)`, `smallint`, `real`, `jsonb`, `date`, `timestamptz` (`timestamp({ withTimezone: true })`) as in the reference SQL.
- Every `CHECK` from the reference SQL via Drizzle's `check()`, with the **same constraint names** where the reference names them. Column-level checks that PostgreSQL auto-names (`<table>_<column>_check`) should use those names.
- Foreign keys with the same `ON DELETE` behaviour (only `refresh_tokens.user_id` cascades).
- Self-references on `users` (`manager_id`, `created_by`) and `refresh_tokens.replaced_by`.
- Export inferred types (`typeof users.$inferSelect`, `$inferInsert`) for every table.
- Use the constants in `src/shared/constants/` for coded values in TypeScript; never repeat magic numbers.

## 3. Migrations — `backend/src/db/migrations/`
Drizzle does not create extensions, functions, triggers or this view, so use custom migrations for those. Create them in this order:

1. **`0000_extensions`** (custom: `npx drizzle-kit generate --custom --name=extensions`):
   ```sql
   CREATE EXTENSION IF NOT EXISTS pg_trgm;
   CREATE EXTENSION IF NOT EXISTS citext;
   ```
2. **`0001_initial_tables`**: generated by `npm run db:generate` from the Drizzle schema.
3. **`0002_functions_triggers_views_seed`** (custom): the `set_updated_at()` function, the `haversine_m()` function, the four `*_set_updated_at` triggers, the `v_users` view, and the `access_levels` seed `INSERT … ON CONFLICT (level) DO NOTHING`. Copy them from the reference SQL.

Then run `npm run db:migrate` against `DATABASE_URL`, and again against `DATABASE_URL_TEST` (add a `db:migrate:test` script for this). Running either again must be a no-op.

## 4. Storage — `backend/src/storage/`
Implement the **`local` driver only**. Routes and services must use only the interface, so an S3 driver can be added later with no other change.

1. **`adapter.ts`**: the `StorageAdapter` interface from `TECHNICAL_PLAN.md` §2 and `01_BACKEND_SETUP.md` §4: `driver`, `ping()`, `createUploadUrl(key, { ttlSeconds, contentType? })`, `createDownloadUrl(key, { ttlSeconds })`, `writeObject(key, data)`, `readObject(key)`, `headObject(key)` (returns `{ sizeBytes }` or `null`), `deleteObject(key)`. Every method returns plain values and throws typed errors.
2. **`key-validation.ts`**: accept only relative keys made of safe segments (letters, digits, `-`, `_`, `.`, `/`). Reject absolute paths, `..`, `\`, empty segments, and NUL bytes. After joining with `STORAGE_DIR`, check with `path.resolve` that the result is still inside the storage root.
3. **`signing.ts`**: `sign(payload, secret)` and `verify(token, secret)`. Token = base64url(JSON payload) + `.` + base64url(HMAC-SHA256). Payload = `{ key, op: 'put' | 'get', exp }` (exp in epoch seconds). Verification uses `crypto.timingSafeEqual`, checks `op` and `exp`, and rejects tampered or malformed tokens with no detail in the error message.
4. **`local-storage.ts`**:
   - Root = `STORAGE_DIR` resolved to an absolute path. Create it if missing with mode `0700`.
   - `writeObject`: write to a temp file in the same folder, `fsync`, then rename. Files are created with mode `0600`. Parent folders are created with `0700`.
   - `readObject` and `headObject`: return `null` / throw `NotFound` cleanly for missing keys.
   - `createUploadUrl` / `createDownloadUrl`: return `{ url, expiresAt }` where `url` is `<PUBLIC_API_BASE>/api/v1/storage/upload/<token>` or `.../download/<token>`. Add `PUBLIC_API_BASE` to the env schema (default `http://localhost:3000`).
   - `ping()`: write, read back and delete `healthcheck/ping.txt`.
   - Files are never served by static middleware. They are only reachable through the signed routes.
5. **`src/modules/storage/storage.routes.ts`** (prefix `/api/v1/storage`, **no** `authenticate`, because the signed token is the credential):
   - `PUT /upload/:token`: verify the token (`op = 'put'`), accept a raw body (`application/octet-stream` and `audio/*`, parsed as a Buffer, body limit 25 MB), call `writeObject`, return `204`.
   - `GET /download/:token`: verify (`op = 'get'`), stream the file with status `200`, `Content-Type: audio/mp4`, `Cache-Control: no-store` and `Content-Disposition: inline`. Missing file → `404` in the standard error shape.
   - Both: rate-limited; invalid or expired tokens → `403 FORBIDDEN` with no detail; write no audit row here (the recordings module audits playback when it issues the URL).
6. **`src/plugins/storage.ts`**: build the adapter from env, `app.decorate('storage', adapter)`, and call `adapter.ping()` on startup (log a clear error if it fails, but do not crash the process).

Recordings module URL issuance (`POST /recordings/:id/upload-url`, `GET /recordings/:id/playback-url`) is **not** built in this prompt. Only the storage adapter and the signed routes are.

## 5. Prove equivalence with the reference schema
1. Create a scratch database: `createdb schema_reference` (as the superuser or as `app`). Load the reference SQL: `psql -d schema_reference -f docs/sql/001_initial_schema.sql`.
2. Dump both schemas, schema only, no owners or privileges, public schema only:
   `pg_dump --schema-only --no-owner --no-privileges -n public -d healthcare > /tmp/app.sql` and the same for `schema_reference`.
3. Diff them. Differences in ordering are fine. Differences in auto-generated names are fine **only** for indexes or constraints that the reference SQL does not name. Everything else must match. Fix the Drizzle schema until it does.
4. Show me the final diff (or confirm it's empty apart from acceptable ordering), then `DROP DATABASE schema_reference;`.

## 6. Scripts — `backend/src/scripts/`
**`seed.ts`** (`npm run db:seed`):
- Idempotently upsert the four `access_levels` rows.
- If no active user with `access_level = 20` exists, create the bootstrap administrator from `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_PHONE`, `BOOTSTRAP_ADMIN_PASSWORD`. Generate the `id` with `v7()`. Hash the password with `argon2` (Argon2id). Set `must_change_password = true` and `is_active = true`. Write an `audit_events` row with `action = 'user.bootstrap'`.
- Running it twice must not create a second admin. Print what it did, never the password.
- Refuse to run with the default example password when `NODE_ENV=production`.

**`storage-init.ts`** (`npm run storage:init`):
- Build the adapter from env, call `ping()`, print the resolved storage folder and its permissions. Fail with a clear message if the folder cannot be created or written.
- Do not create any recording files. The test file is removed at the end of `ping()`.

## 7. Verify
Run and confirm:
1. `psql -d healthcare -c "SELECT extname FROM pg_extension ORDER BY 1;"` shows `citext`, `pg_trgm`, `plpgsql` and nothing else (no `postgis`).
2. `npm run db:migrate` and `npm run db:migrate:test` succeed; running them again is a no-op.
3. `npm run db:seed` run twice — exactly one active administrator exists.
4. `npm run storage:init` succeeds; `backend/storage-data/` exists with mode `0700`.
5. In `psql` against `healthcare`:
   - `SELECT * FROM v_users;` shows the admin with `access_title = 'Administrator'`.
   - `SELECT haversine_m(12.9716, 77.5946, 13.0827, 80.2707) / 1000;` returns about 290.
   - Inserting a household with `latitude = 12.9716, longitude = 77.5946, location_status = 0` works. Inserting one with both coordinates NULL and `location_status = 0` fails on `households_location_consistent`. Inserting one with only latitude set fails the same way. Roll all three back.
   - `SET enable_seqscan = off;` then `EXPLAIN` a bounding-box query (`latitude BETWEEN 12.8 AND 13.1 AND longitude BETWEEN 77.5 AND 77.7`) on `households` uses `households_location_idx`.
6. Start the backend (`npm run dev`): `GET /health/ready` returns 200 with DB `ok` and storage `ok`.
7. Tests:
   - `test/storage.test.ts` (no database needed): write → read round trip; signed upload then download through `app.inject()`; a token with a changed payload is rejected; an expired token is rejected; keys like `../etc/x` and absolute paths are rejected.
   - `test/db.integration.test.ts` (runs against `DATABASE_URL_TEST`, skipped when that variable is missing): inserts and reads back a user, a household with coordinates, a patient log and a recording through Drizzle. Asserts that `latitude` and `longitude` round-trip exactly. Cleans up in `afterAll`.
   - `npm test` passes.

## 8. Docs & commit
- `backend/README.md`, first-time setup in this order: install PostgreSQL 16+ natively → `psql -U postgres -f infra/setup-local-db.sql` → `cp .env.example .env` → `npm install` → `npm run db:migrate` → `npm run db:migrate:test` → `npm run db:seed` → `npm run storage:init` → `npm run dev`. Also cover the migration workflow (edit schema → `db:generate` → review SQL → `db:migrate`; never edit an applied migration) and how to reset local data.
- Root `README.md`: note that the demo build runs with no Docker.
- Commit from the repo root: `feat(db): postgres schema, migrations, seed and local storage (demo build)`

## 9. Report back
- Output of `SELECT extname FROM pg_extension` and `SELECT * FROM v_users`
- List of migration files
- The schema diff result from §5
- Versions: PostgreSQL, Drizzle ORM, drizzle-kit, node-postgres, uuid, Fastify
- Anything you changed because the docs said otherwise, and any warnings
