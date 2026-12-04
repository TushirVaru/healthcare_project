# Healthcare Project

Monorepo containing the client applications and backend workspace for the Healthcare Project.

## Repository Structure

```text
healthcare-project/
├── mobile/     # React Native mobile application (Expo + TypeScript + Expo Router)
├── web/        # Web frontend application (React + TypeScript + Vite + Tailwind CSS)
└── backend/    # Node.js + TypeScript (Fastify) REST API
```

- **`mobile/`** — Cross-platform mobile app built with Expo and React Native.
- **`web/`** — Browser-based web application built with React, Vite, and Tailwind CSS.
- **`backend/`** — Fastify + TypeScript REST API (see [backend/README.md](backend/README.md)).

## Prerequisites

- **Node.js (LTS)** and **npm**
- **Expo Go** app on iOS/Android, or an **iOS Simulator / Android Emulator** (for running `mobile/`)

## Running the Apps

### Mobile (`mobile/`)

```bash
cd mobile && npx expo start
```

Additional useful commands inside `mobile/`:
- `npm run lint` (`npx expo lint`) — run ESLint
- `npm run format` — format code with Prettier
- `npx tsc --noEmit` — run TypeScript typechecking

### Web (`web/`)

```bash
cd web && npm run dev
```

Additional useful commands inside `web/`:
- `npm run build` — typecheck and build for production
- `npm run lint` — run ESLint
- `npm run format` — format code with Prettier

### Backend (`backend/`)

The Phase 1 demo build runs natively on **PostgreSQL 16+** and local disk storage **with no Docker**. See [backend/README.md](backend/README.md) and [infra/README.md](infra/README.md) for prerequisites, database setup, scripts, and conventions.

```bash
cd backend && npm run dev
```

## Environment Variables

- **Never commit `.env` or `.env.*` files** containing secrets, API keys, or credentials.
- Document required environment variables in `.env.example` (which is safe to commit) and copy it locally to `.env`.

## Healthcare Data Safety

This is a healthcare project. **Never commit real patient data, PHI/PII, database dumps, or clinical exports** into this repository, test fixtures, or logs. The root `.gitignore` blocks `.sql`, `.dump`, `/data/`, and `/exports/` by default.
