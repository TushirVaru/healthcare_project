# Deployment Details

| Field | Value |
|---|---|
| Document ID | DEPLOY-01 |
| Title | Deployment Details |
| Project | Healthcare Field Logging App |
| Version | 1.0 |
| Status | Draft |
| Date | 5 December 2026 |

---

## 1. Purpose and scope

This document explains how to build, configure and start the Healthcare Field Logging App. It covers the server, the database, the recording file storage, and the mobile and web apps.

It does not cover cloud provisioning, domain names, or HTTPS certificates. Those depend on where the system is hosted.

## 2. Components

| Component | What it does | How it is packaged | Runs on |
|---|---|---|---|
| Backend server | Serves the API, checks logins and permissions, saves records and recordings. | Compiled JavaScript in `backend/dist/`. Optional container image. | Node.js 22 or later |
| PostgreSQL database | Stores users, patients, checkup logs, recording details and audit records. | Standard PostgreSQL 16 install, or the `db` service in Docker Compose. | Database host |
| Recording storage | Stores uploaded voice (`.m4a`) and video (`.mp4`) files. | A folder on the server's disk (`STORAGE_DIR`). | Server machine |
| Mobile app | Used by health workers to log visits and record notes. | Android APK or AAB, or an iOS build. | Phones |
| Web app | Used by administrators to manage workers, patients and reports. | Static files in `flutter_app/build/web/`. | Any static web host |

The mobile and web apps are built from the same Flutter project.

## 3. Requirements

| Requirement | Version or detail |
|---|---|
| Node.js | 22 or later (the container image uses 22) |
| npm | Installed with Node.js |
| PostgreSQL | 16, with the `citext` and `pg_trgm` extensions |
| ffmpeg and ffprobe | Optional. Used to prepare uploaded audio and video for playback. |
| Dart SDK | 3.12 or later (Flutter SDK for building the apps) |
| Android builds | Java 17 and Gradle 9.1 (Gradle wrapper included) |
| iOS builds | macOS with Xcode |
| Docker and Docker Compose | Optional, only for the container setup |

## 4. Packaging

### Backend

Build the shared package first, then the server:

```bash
npm run build --workspace=@healthcare/contracts
npm run build --workspace=@healthcare/backend
```

Output: `backend/dist/server.js`.

### Mobile app

Replace `<server-url>` with the public address of the API, for example `https://api.example.org`.

```bash
flutter build apk --release --dart-define=API_URL=<server-url>
flutter build appbundle --release --dart-define=API_URL=<server-url>
flutter build ios --release --dart-define=API_URL=<server-url>
```

Outputs:
- Android APK: `flutter_app/build/app/outputs/flutter-apk/app-release.apk`
- Android bundle: `flutter_app/build/app/outputs/bundle/release/app-release.aab`
- iOS: `flutter_app/build/ios/`

### Web app

```bash
flutter build web --release --dart-define=API_URL=<server-url>
```

Output: `flutter_app/build/web/`. Serve the whole folder from a static web server. If the app is hosted under a sub-path, add `--base-href=/<subpath>/`.

## 5. Configuration

Create `backend/.env` from the template `backend/.env.example`. Never commit this file.

### Required

| Name | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string, for example `postgres://<user>:<password>@<host>:5432/<database>` |
| `JWT_ACCESS_SECRET` | Secret for login tokens. At least 32 characters. |
| `STORAGE_SIGNING_SECRET` | Secret for file links. At least 32 characters, and different from the JWT secret. |

### Common optional settings

| Name | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | Set to `production` for a live system. |
| `PORT` | `3000` | Port the server listens on. |
| `HOST` | `0.0.0.0` | Network address the server listens on. |
| `PUBLIC_API_BASE` | `http://localhost:3000` | Public address of the API. Used to build file links. |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated web addresses allowed to call the API. Set this to the web app's address. |
| `STORAGE_DIR` | `./storage-data` | Folder where recordings are saved. |
| `LOG_LEVEL` | `info` | How much the server logs. |
| `JWT_ACCESS_TTL` | `never` | How long a login stays valid. Set to `15m` or `1h` for production. |
| `REFRESH_TOKEN_TTL_DAYS` | `3650` | How long a refresh token stays valid, in days. |
| `FFMPEG_PATH`, `FFPROBE_PATH` | Found on `PATH` | Set these if ffmpeg is installed in a non-standard location. |

### Set only for initial setup

| Name | Purpose |
|---|---|
| `BOOTSTRAP_ADMIN_NAME` | Name of the first administrator. |
| `BOOTSTRAP_ADMIN_PHONE` | Phone number of the first administrator, in international format (for example `+15550100000`). |
| `BOOTSTRAP_ADMIN_PASSWORD` | Starting password of the first administrator. The user must change it at first login. |

### SMS login codes (optional)

`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_PHONE`, or `SMS_WEBHOOK_URL`. Used to send one-time login codes. If none are set, the codes are printed to the server log.

### Rules enforced by the server

- The server stops at startup if a required setting is missing or invalid.
- `STORAGE_DIR` must not be inside a `public` or `dist` folder.
- The demo data loader refuses to run when `NODE_ENV=production`.

## 6. Deployment steps

Run these on the server, in order.

1. **Install the runtime and database.** Install Node.js 22 or later and PostgreSQL 16 with its contrib extensions. Check with `node -v` and `psql --version`.

2. **Create the database and its user.** Run as a PostgreSQL superuser:

   ```sql
   CREATE ROLE <db-user> WITH LOGIN PASSWORD '<db-password>';
   CREATE DATABASE <db-name> OWNER <db-user>;
   \c <db-name>
   ALTER SCHEMA public OWNER TO <db-user>;
   CREATE EXTENSION IF NOT EXISTS citext;
   CREATE EXTENSION IF NOT EXISTS pg_trgm;
   ```

   Success: each command reports no error.

3. **Create the configuration file.** Copy `backend/.env.example` to `backend/.env` and fill in every value from Section 5. Use strong, unique secrets.

4. **Install dependencies.** From the repository root:

   ```bash
   npm ci
   ```

5. **Create the database tables.** From `backend/`:

   ```bash
   npm run db:migrate
   ```

   Success: the command finishes without errors and the tables exist.

6. **Create the first administrator.** From `backend/`:

   ```bash
   npm run db:seed
   ```

   Success: the output confirms the access levels and the administrator account were created.

   Do not run `npm run db:seed:demo` on a live system. It loads fictional sample data.

7. **Prepare the recording folder.** From `backend/`:

   ```bash
   npm run storage:init
   ```

   Success: the output says the folder is ready and writable.

8. **Build and start the server.** From the repository root:

   ```bash
   npm run build --workspace=@healthcare/contracts
   npm run build --workspace=@healthcare/backend
   npm start --workspace=@healthcare/backend
   ```

   Success: the log shows the server listening on the configured port.

9. **Check the server.**

   ```bash
   curl http://<server-address>:<port>/health
   curl http://<server-address>:<port>/health/ready
   ```

   Success: both return HTTP 200. The readiness check reports the database and storage as `ok`.

10. **Build and publish the apps.** Use the commands in Section 4, with `--dart-define=API_URL` set to the public server address. Give the APK or bundle to the health workers. Host the web folder and add its address to `CORS_ORIGINS`.

### Container option

The repository includes a `backend/Dockerfile` and a `docker-compose.yml`. From the repository root, `docker compose up -d --build` starts PostgreSQL and the server together.

## 7. Network and ports

| Port | Used by | Direction | Purpose |
|---|---|---|---|
| 3000 (or `PORT`) | Server | Incoming from phones and web browsers | API, file transfers, health checks |
| 5432 | PostgreSQL | Server to database only | Database connection. Do not expose to the internet. |
| 443 | Server and apps | Outgoing | Map tiles and address lookup (OpenStreetMap), and SMS (if configured) |

Phones and browsers must be able to reach the server's address. The apps also need outgoing HTTPS access to OpenStreetMap to show maps and addresses.

## 8. Data and backups

| What | Where | Backup |
|---|---|---|
| Database | The database named in `DATABASE_URL` | Back up regularly, for example with `pg_dump`. |
| Recordings | The folder set in `STORAGE_DIR` | Back up together with the database. The database records point to these files. |
| Server logs | Standard output of the server process | Keep according to your own policy. Logs do not contain passwords or tokens. |
