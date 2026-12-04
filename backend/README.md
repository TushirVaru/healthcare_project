# Healthcare Field Logging App — Backend

Fastify + TypeScript REST API for the Healthcare Field Logging App (Phase 1 demo build: native PostgreSQL + local file storage behind `StorageAdapter`).

## Prerequisites

- **Node.js** >= 22.0.0 (see `.nvmrc`) and **npm**
- **PostgreSQL 16+** (native install with `pg_trgm` and `citext` contrib extensions — required once database setup in Prompt 02 is applied)

## Setup

First-time setup (run in this order):

1. Install **PostgreSQL 16+** natively (including `psql` and contrib extensions `pg_trgm`, `citext` — see [../infra/README.md](../infra/README.md)).
2. Create the local `app` role and `healthcare` / `healthcare_test` databases (from the repo root):
   ```bash
   psql -U postgres -f infra/setup-local-db.sql
   ```
3. Copy the environment template and install dependencies (from `backend/`):
   ```bash
   cp .env.example .env
   npm install
   ```
4. Apply database migrations to both development and test databases:
   ```bash
   npm run db:migrate
   npm run db:migrate:test
   ```
5. Seed lookup rows and the bootstrap administrator:
   ```bash
   npm run db:seed
   ```
6. Initialize and verify local file storage:
   ```bash
   npm run storage:init
   ```
7. Start the development server:
   ```bash
   npm run dev
   ```

Update `JWT_ACCESS_SECRET`, `STORAGE_SIGNING_SECRET`, `DATABASE_URL`, and `BOOTSTRAP_ADMIN_PASSWORD` in `.env` before running in shared or production environments. Never commit `.env` or `storage-data/`.

## Migration Workflow & Reset

- **Schema changes:** Edit files under `src/db/schema/` → run `npm run db:generate` → inspect the generated SQL in `src/db/migrations/` → run `npm run db:migrate` (and `npm run db:migrate:test`). **Never edit an already-applied migration.**
- **Extensions / triggers / functions:** Add custom SQL via `npx drizzle-kit generate --custom --name=<name>`.
- **Reset local data:** See [../infra/README.md](../infra/README.md) to drop/recreate the local databases and remove `backend/storage-data/`.

## Scripts

| Script                    | Description                                       |
| ------------------------- | ------------------------------------------------- |
| `npm run dev`             | Start development server with `tsx watch`         |
| `npm run build`           | Compile TypeScript (`src/` → `dist/`)             |
| `npm start`               | Run compiled production server (`dist/server.js`) |
| `npm run typecheck`       | Run `tsc --noEmit`                                |
| `npm run lint`            | Run ESLint across the workspace                   |
| `npm run format`          | Format code with Prettier                         |
| `npm test`                | Run Vitest unit tests (`vitest run`)              |
| `npm run test:watch`      | Run Vitest in watch mode                          |
| `npm run db:generate`     | Generate Drizzle migrations                       |
| `npm run db:migrate`      | Apply Drizzle migrations to `DATABASE_URL`        |
| `npm run db:migrate:test` | Apply Drizzle migrations to `DATABASE_URL_TEST`   |
| `npm run db:seed`         | Seed `access_levels` and bootstrap administrator  |
| `npm run db:studio`       | Open Drizzle Studio                               |
| `npm run storage:init`    | Initialize and verify local storage directory     |

## Folder & Module Conventions

```text
src/
├── server.ts        # Entry point and graceful shutdown (close-with-grace)
├── app.ts           # buildApp(): Fastify setup, plugins, and route registration
├── config/          # Zod-validated environment configuration (env.ts)
├── plugins/         # Fastify plugins (security, swagger, db, storage, auth, error-handler)
├── modules/         # Feature modules (registered under /api/v1)
├── db/              # Drizzle client, schema/ (Prompt 02), migrations/
├── storage/         # StorageAdapter interface + local signed disk driver
├── shared/          # Constants, error helpers, Fastify/JWT type augmentations
└── scripts/         # One-off operational scripts (Prompt 02)
```

Each feature folder under `src/modules/<name>/` follows a 3-file convention:

- `<name>.routes.ts` — HTTP routing, Zod schemas, auth guards only
- `<name>.service.ts` — Business logic and ownership/RBAC checks
- `<name>.schemas.ts` — Zod request/response schemas

System routes (`GET /health`, `GET /health/ready`, and non-production Swagger UI at `GET /docs`) are mounted at the root without `/api/v1`.

## Access Levels

Defined in `src/shared/constants/access-levels.ts` (lower number = higher privilege):

| Constant                          | Value | Phase   |
| --------------------------------- | ----- | ------- |
| `AccessLevel.SUPER_ADMINISTRATOR` | `10`  | Future  |
| `AccessLevel.ADMINISTRATOR`       | `20`  | Phase 1 |
| `AccessLevel.SUPERVISOR`          | `30`  | Future  |
| `AccessLevel.HEALTH_WORKER`       | `40`  | Phase 1 |

Use `app.authenticate` and `app.requireAccessLevel(maxLevel)` rather than magic numbers.

## Standard Error Shape

All error responses (validation errors, `AppError`, 404s, rate limits, and internal errors) return:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human readable",
    "details": [],
    "requestId": "..."
  }
}
```
