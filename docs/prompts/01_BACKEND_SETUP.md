# Prompt 01 — Backend base template (Node.js + TypeScript + Fastify)

> Paste everything below the line into Google Antigravity. Run this **before** `02_DB_SETUP.md`.
>
> **Demo build:** no Docker, no PostGIS, no SeaweedFS. Recordings are stored on local disk behind a storage interface.

---

# Task: Scaffold the backend base template in `healthcare-project/backend/`

## Context — read first
This repo already contains `mobile/` (Expo), `web/` (React + Vite + Tailwind) and an empty `backend/`. Project documents are in `healthcare-project/docs/`. Before writing any code, read:
- `docs/PRD.md` — product scope (Phase 1 vs Future)
- `docs/TECHNICAL_PLAN.md` — architecture, stack, API surface (§2, §3, §8, §11)
- `docs/DB_DESIGN.md` — data model and access levels

Your job now is the **foundation only**: project structure, config, plugins, health checks, tooling and tests. **Do not implement feature endpoints** (auth login, users, households, logs, sync, reports). Those come later.

## Rules
- Use current stable versions; check each library's official docs for the installed version before using its API. If anything here conflicts with the docs, follow the docs and tell me what changed.
- TypeScript `strict: true`, ES modules (`"type": "module"`), Node.js LTS. Add an `engines.node` field and a `.nvmrc`.
- npm as the package manager. Do not add libraries beyond this list without asking.
- No secrets in Git. Only `.env.example` is committed.
- Never log patient data or secrets.
- Fix failures properly; don't silently work around them.

## 1. Initialise the package
Inside `backend/` (remove `.gitkeep`):
- `npm init -y`, set `"name": "@healthcare/backend"`, `"private": true`, `"type": "module"`.
- Create `.gitignore` entries for `node_modules/`, `dist/`, `.env`, and `storage-data/` (recording files must never be committed).
- Runtime dependencies:
  `fastify @fastify/helmet @fastify/cors @fastify/rate-limit @fastify/sensible @fastify/jwt @fastify/swagger @fastify/swagger-ui zod fastify-type-provider-zod drizzle-orm pg argon2 uuid dotenv close-with-grace`
  (`uuid` generates the UUIDv7 IDs in code. `@aws-sdk/*` is **not** installed in the demo build; it comes with the S3 driver later.)
- Dev dependencies:
  `typescript tsx @types/node @types/pg drizzle-kit vitest pino-pretty eslint @eslint/js typescript-eslint eslint-config-prettier prettier`
- `tsconfig.json`: target ES2022+, `module`/`moduleResolution` `NodeNext`, `strict`, `noUncheckedIndexedAccess`, `outDir: dist`, `rootDir: src`, `sourceMap`.

## 2. Folder structure
Create exactly this layout (empty modules get an `index.ts` placeholder with a TODO comment):

```
backend/
├── src/
│   ├── server.ts                 # starts the app, graceful shutdown (close-with-grace)
│   ├── app.ts                    # buildApp(): creates & configures Fastify, registers plugins + routes; used by tests
│   ├── config/
│   │   └── env.ts                # loads .env (dotenv), validates with Zod, exports typed `env`; exits with a clear message if invalid
│   ├── plugins/
│   │   ├── security.ts           # helmet, cors (CORS_ORIGINS), rate-limit
│   │   ├── swagger.ts            # OpenAPI from Zod schemas; UI at /docs only when NODE_ENV !== 'production'
│   │   ├── db.ts                 # pg Pool + Drizzle instance decorated as app.db; closes pool on shutdown
│   │   ├── storage.ts            # builds the StorageAdapter from env, decorated as app.storage; checks the folder exists
│   │   ├── auth.ts               # @fastify/jwt setup + decorators: app.authenticate, app.requireAccessLevel(maxLevel)
│   │   └── error-handler.ts      # consistent error shape (see §4)
│   ├── modules/
│   │   ├── health/               # health.routes.ts — implemented now
│   │   ├── storage/              # GET/PUT /api/v1/storage/:token — signed local file transfer (no auth header; token-scoped)
│   │   ├── auth/                 # placeholder
│   │   ├── users/                # placeholder
│   │   ├── households/           # placeholder
│   │   ├── patient-logs/         # placeholder
│   │   ├── recordings/           # placeholder
│   │   ├── sync/                 # placeholder
│   │   ├── maps/                 # placeholder
│   │   ├── reports/              # placeholder
│   │   └── audit/                # placeholder
│   ├── db/
│   │   ├── client.ts             # createDb(pool) helper
│   │   ├── schema/               # Drizzle schema — filled in by prompt 02
│   │   │   └── index.ts
│   │   └── migrations/           # drizzle-kit output — filled in by prompt 02
│   ├── storage/
│   │   ├── adapter.ts            # StorageAdapter interface (the only thing routes and services import)
│   │   ├── local-storage.ts      # demo driver: files in STORAGE_DIR, HMAC-signed URLs served by the API
│   │   ├── signing.ts            # HMAC token sign/verify (timing-safe)
│   │   └── key-validation.ts     # rejects absolute paths, '..', backslashes, empty segments
│   ├── shared/
│   │   ├── constants/
│   │   │   ├── access-levels.ts  # AccessLevel = { SUPER_ADMINISTRATOR: 10, ADMINISTRATOR: 20, SUPERVISOR: 30, HEALTH_WORKER: 40 } as const
│   │   │   └── codes.ts          # LocationStatus, PatientSex (ISO 5218), UploadStatus — values from docs/DB_DESIGN.md §4
│   │   ├── errors.ts             # AppError class + helpers (notFound, forbidden, conflict, validation)
│   │   └── types.ts              # FastifyRequest augmentation: request.user = { id, accessLevel }
│   └── scripts/                  # one-off scripts (seed, storage init) — filled in by prompt 02
├── test/
│   ├── helpers/build-test-app.ts
│   └── health.test.ts
├── drizzle.config.ts             # dialect postgresql, schema ./src/db/schema, out ./src/db/migrations, DATABASE_URL
├── eslint.config.js
├── .prettierrc                   # same as mobile/web: singleQuote, semi, trailingComma all, printWidth 100
├── .env.example
├── .nvmrc
├── tsconfig.json
├── vitest.config.ts
└── README.md
```

Module convention (document it in `backend/README.md`): each feature folder holds `<name>.routes.ts` (HTTP only), `<name>.service.ts` (business logic + ownership checks), `<name>.schemas.ts` (Zod). Routes are registered under the prefix `/api/v1`.

## 3. Configuration (`src/config/env.ts` and `.env.example`)
Validate with Zod and export a typed object. Variables (from `docs/TECHNICAL_PLAN.md` §11):

```
NODE_ENV=development
PORT=3000
HOST=0.0.0.0
LOG_LEVEL=info
CORS_ORIGINS=http://localhost:5173
DATABASE_URL=postgres://app:app_dev_password@localhost:5432/healthcare
DATABASE_URL_TEST=postgres://app:app_dev_password@localhost:5432/healthcare_test
JWT_ACCESS_SECRET=change-me-to-a-long-random-string-min-32-chars
JWT_ACCESS_TTL=15m
REFRESH_TOKEN_TTL_DAYS=30
STORAGE_DRIVER=local
STORAGE_DIR=./storage-data
STORAGE_SIGNING_SECRET=change-me-to-a-different-long-random-string
BOOTSTRAP_ADMIN_NAME=System Administrator
BOOTSTRAP_ADMIN_PHONE=+910000000000
BOOTSTRAP_ADMIN_PASSWORD=change-me-on-first-login
```

`JWT_ACCESS_SECRET` and `STORAGE_SIGNING_SECRET` must each be ≥ 32 chars. `CORS_ORIGINS` is a comma-separated list. `STORAGE_DRIVER` accepts only `local` for now; `s3` is added later without changing any route.

If the storage folder does not exist, the app creates it on startup with owner-only permissions (`0700`). `STORAGE_DIR` must not be inside any web-served folder.

## 4. Core behaviour
- **Logging:** Fastify's pino logger; `pino-pretty` only in development. Redact `req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.passwordHash`, and any request body (`req.body`) — patient data must never reach logs.
- **Request IDs:** generate a UUID per request, accept an incoming `x-request-id`, return it in the response header.
- **Zod type provider:** set `validatorCompiler` and `serializerCompiler` from `fastify-type-provider-zod` so route schemas are Zod and appear in OpenAPI.
- **Error shape** (every error response):
  ```json
  { "error": { "code": "VALIDATION_ERROR", "message": "Human readable", "details": [], "requestId": "..." } }
  ```
  Map Zod validation errors → 400 `VALIDATION_ERROR`; AppError → its status/code; unknown errors → 500 `INTERNAL_ERROR` with no stack trace in production.
- **Storage (demo):** routes and services use only the `StorageAdapter` interface (`src/storage/adapter.ts`): `ping`, `createUploadUrl`, `createDownloadUrl`, `writeObject`, `readObject`, `headObject`, `deleteObject`. Implement only the `local` driver now. Signed URLs are `<token>` = base64url(payload) + `.` + HMAC-SHA256, payload = `{ key, op: 'put'|'get', exp }`, verified with `crypto.timingSafeEqual`. Do not implement the S3 driver yet.
- **Auth plugin (scaffolding only):**
  - `app.authenticate` — preHandler that verifies the Bearer JWT and sets `request.user = { id, accessLevel }` (from claims `sub`, `lvl`).
  - `app.requireAccessLevel(maxLevel)` — preHandler factory: allow if `request.user.accessLevel <= maxLevel`, else 403 `FORBIDDEN`. Lower number = more privilege.
  - Do NOT implement login/refresh routes yet.
- **Health routes** (no auth, no `/api/v1` prefix):
  - `GET /health` → `200 { status: "ok", uptime, version }`
  - `GET /health/ready` → checks DB (`SELECT 1`) and storage (`adapter.ping()`: folder exists and is writable); `200` with per-check status if all pass, else `503` with which check failed. It must not crash if DB or storage is down.
- **Graceful shutdown:** on SIGINT/SIGTERM close Fastify and the pg pool (use `close-with-grace`).

## 5. Tooling
`package.json` scripts:
```
"dev": "tsx watch src/server.ts",
"build": "tsc -p tsconfig.json",
"start": "node dist/server.js",
"typecheck": "tsc --noEmit",
"lint": "eslint .",
"format": "prettier --write .",
"test": "vitest run",
"test:watch": "vitest",
"db:generate": "drizzle-kit generate",
"db:migrate": "drizzle-kit migrate",
"db:studio": "drizzle-kit studio"
```
(`db:seed` and `storage:init` are added by prompt 02.)

- ESLint flat config: `@eslint/js` recommended + `typescript-eslint` recommended, `eslint-config-prettier` last; ignore `dist/` and `src/db/migrations/`.
- Vitest: Node environment; `test/helpers/build-test-app.ts` builds the app via `buildApp()` for `app.inject()` tests.

## 6. Tests
`test/health.test.ts`:
- `GET /health` returns 200 and `status: "ok"`.
- An unknown route returns 404 in the standard error shape with a `requestId`.
- A route protected by `requireAccessLevel(20)` (register a test-only route inside the test) returns 401 without a token, 403 with a token whose `lvl` is 40, and 200 with `lvl` 20.

Tests must not require a running database or storage (mock or skip the readiness check in unit tests).

## 7. Verify
Run and confirm all pass:
1. `npm run typecheck`
2. `npm run lint`
3. `npm test`
4. `npm run build`
5. `npm run dev` → `curl localhost:3000/health` returns 200; `/docs` loads; `/health/ready` returns 503 cleanly (DB not set up yet — that's expected). Stop the server.

## 8. README & commit
- `backend/README.md`: purpose, prerequisites, setup (`cp .env.example .env`, `npm install`), scripts, folder/module conventions, access level constants, error shape.
- Update the root `README.md` backend section to point to `backend/README.md`.
- Commit from the repo root: `feat(backend): base fastify + typescript template`

## 9. Report back
- Final `backend/` tree (excluding node_modules)
- Installed versions of Node, Fastify, Zod, Drizzle ORM, drizzle-kit, TypeScript
- Anything you changed from this prompt because the docs said otherwise
- Any warnings and how you resolved them
