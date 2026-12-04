# Project docs — Healthcare Field Logging App (demo build)

Put this folder at `healthcare-project/docs/` and commit it. AI agents (Google Antigravity) should read these before writing code.

**Demo build scope:** one native PostgreSQL 16+ install, plus recording files on local disk. No Docker, no PostGIS, no SeaweedFS. Locations are plain latitude/longitude columns. The API is the same one the production build will use, so moving to PostGIS or S3 later does not change the mobile app.

| File | What it is |
|---|---|
| `PRD.md` | Product requirements: users, access levels, Phase 1 scope, KPIs, future scope, open questions |
| `TECHNICAL_PLAN.md` | Architecture, stack, API surface, geo capture, maps & heatmaps, audio pipeline, offline sync, security |
| `DB_DESIGN.md` | Data model, ERD, access-level design, coded values, reference queries, future migrations |
| `sql/001_initial_schema.sql` | Reference PostgreSQL 16+ schema (no PostGIS). Source of truth for the Drizzle schema |
| `prompts/01_BACKEND_SETUP.md` | Antigravity prompt: backend base template, storage interface (run first) |
| `prompts/02_DB_SETUP.md` | Antigravity prompt: native database setup, Drizzle schema, migrations, local storage, seed (run second) |

**Order of work:** commit `docs/` → run prompt 01 → review & commit → run prompt 02 → review & commit → feature work, following `TECHNICAL_PLAN.md` §12.

**Tip for Antigravity:** start each new feature task with "Read `docs/PRD.md`, `docs/TECHNICAL_PLAN.md` and `docs/DB_DESIGN.md` first. Phase 1 only; do not build anything marked [Future]. Demo build: no Docker, PostGIS or S3."
