# Local Infrastructure Setup (Demo Build)

This project runs **natively** on **PostgreSQL 16+** (with the `pg_trgm` and `citext` contrib extensions) and local disk storage. **No Docker, no PostGIS, and no SeaweedFS** are used in the Phase 1 demo build.

## 1. Install PostgreSQL 16+

Install PostgreSQL 16 or newer (including `psql` and the server contrib extensions) from the official PostgreSQL downloads for your OS:

- **macOS / Windows / Linux:** https://www.postgresql.org/download/

> Verify during or after installation that `psql` is on your `PATH` and the `pg_trgm` and `citext` extensions are available.

## 2. Create the Local Role and Databases

Run [`setup-local-db.sql`](setup-local-db.sql) once as your local PostgreSQL superuser (replace `postgres` if your install uses a different superuser role name):

```bash
psql -U postgres -f infra/setup-local-db.sql
```

This creates:
- Role `app` with development-only default password `'app_dev_password'` (change this outside local development)
- Databases `healthcare` and `healthcare_test`, owned by `app`, with `public` schema ownership transferred to `app`

`pg_trgm` and `citext` are trusted extensions in PostgreSQL 13+, so the `app` role creates them itself during migrations (`npm run db:migrate`).

## 3. Reset Local Databases

To wipe and recreate both local databases from scratch, connect as a superuser and run:

```sql
DROP DATABASE IF EXISTS healthcare;
DROP DATABASE IF EXISTS healthcare_test;
CREATE DATABASE healthcare      OWNER app;
CREATE DATABASE healthcare_test OWNER app;
\c healthcare
ALTER SCHEMA public OWNER TO app;
\c healthcare_test
ALTER SCHEMA public OWNER TO app;
```

Then re-run migrations and seed from `backend/`:

```bash
cd backend
npm run db:migrate
npm run db:migrate:test
npm run db:seed
```

## 4. Reset Local File Storage

Audio recordings in the demo build are stored on local disk inside `backend/storage-data/` (configured via `STORAGE_DIR`). To reset local file storage:

```bash
rm -rf backend/storage-data
cd backend && npm run storage:init
```
