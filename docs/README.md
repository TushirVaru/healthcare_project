# Project Docs — Healthcare Field Logging App

This folder contains the handover and architecture documentation for the **Healthcare Field Logging App** (`c:\Work\healthcare_logging`).

**Current build scope:**
- **Unified Client (`flutter_app/`):** Flutter application (Android, Web, Windows) serving both **Health Workers** and **Administrators** based on their `accessLevel`.
- **Backend (`backend/`):** Node.js + TypeScript + Fastify REST API (`/api/v1`) backed by PostgreSQL (`drizzle-orm`) and local signed disk storage (`StorageAdapter`).
- **Shared Contracts (`packages/contracts/`):** `@healthcare/contracts` Zod schemas, domain limits, error catalogue, and numeric codes.
- **Legacy Prototypes (`mobile/`, `web/`):** Initial Phase 1 React Native / Vite scaffolds superseded by `flutter_app/`.

| File | What it covers |
|---|---|
| `PRD.md` | Product requirements: user roles, implemented features (worker & admin), KPIs, and future scope |
| `API.md` | Complete REST API reference (`/api/v1`), error catalogue, validation limits, and request/response contracts |
| `DB_DESIGN.md` | PostgreSQL data model, ERD, access levels, coded values, and Drizzle schema reference |
| `TECHNICAL_PLAN.md` | System architecture, Flutter & backend stacks, geo/reverse-geocoding, media pipeline, offline sync, and configuration |
