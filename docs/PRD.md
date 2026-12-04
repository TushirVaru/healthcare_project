# Product Requirements Document — Healthcare Field Logging App

| | |
|---|---|
| **Status** | Draft v0.1 — Phase 1 scope |
| **Repo** | `healthcare-project/` (`mobile/`, `web/`, `backend/`) |
| **Stack** | React Native (Expo) · React + Tailwind (Vite) · Node.js (TypeScript) · PostgreSQL (native) |
| **Related docs** | `TECHNICAL_PLAN.md`, `DB_DESIGN.md`, `prompts/` |

> This document is written to be used as project context by AI coding agents (e.g. Google Antigravity). Sections marked **[Phase 1]** are in scope now. Sections marked **[Future]** must NOT be built yet, but the design must not block them.

---

## 1. Problem & purpose

Community health workers go door to door, meet patients at their homes, and record what they find. Today this information is scattered or paper-based, so administrators can't see coverage, workload or patient trends.

This app lets a health worker, on a phone in the field:
1. Log a patient's basic metadata.
2. Record a voice recording of the interaction.
3. Automatically capture the GPS location of the interaction.

Administrators get a web dashboard to manage health workers and see cumulative and individual reports.

## 2. Users & access levels

Access is defined by a **numeric access level** stored on each user, with a human-readable title held in a lookup table (see `DB_DESIGN.md`). Lower number = more privilege. Gaps are intentional so new roles can be inserted later without renumbering.

| Level | Title | Phase | Primary client | Summary |
|---|---|---|---|---|
| 10 | Super Administrator | **[Future]** | Web | Manages administrators, system settings |
| 20 | Administrator | **[Phase 1]** | Web | Creates/manages health workers, views all reports |
| 30 | Supervisor | **[Future]** | Web / Mobile | Oversees a subset of workers |
| 40 | Health Worker | **[Phase 1]** | Mobile | Logs households, patients, recordings |

**Two landings.** After login, the client reads the user's access level and routes to the matching landing:
- Health Worker → mobile app home (today's visits, "New visit", my map, my stats).
- Administrator → web dashboard home (KPI summary, worker list, map).
- A Health Worker logging into the web portal, or an Administrator logging into the mobile app, sees a clear "this app is for X — please use Y" screen in Phase 1.

## 3. Data model (conceptual)

```
Administrator ──creates/manages──▶ Health Worker
Health Worker ──1:N──▶ Household
Household     ──1:N──▶ Patient Log (one per patient interaction)
Patient Log   ──1:N──▶ Voice Recording
```

- **Household**: a house visited by a health worker, with a GPS point.
- **Patient Log**: one patient interaction at a household. Holds the patient's metadata *inside the log* (no patient master record in Phase 1), the GPS point of the interaction, and a timestamp.
- **Voice Recording**: an audio file attached to a log. The file lives in object storage (a local folder in the demo build); the database stores a reference.

**Phase 1 rule:** logs are independent entities. The same real person visited twice produces two unrelated logs. Linking logs to a single patient identity is **[Future]** (see §8).

## 4. Phase 1 scope — functional requirements

### 4.1 Authentication [Phase 1]
- FR-A1: Users log in with phone number + password. No self-registration.
- FR-A2: Accounts are created by an Administrator with a temporary password; the user must change it on first login.
- FR-A3: Sessions use short-lived access tokens + refresh tokens. Logout revokes the refresh token.
- FR-A4: Deactivated users cannot log in, and their refresh tokens are revoked.
- FR-A5: The mobile app keeps the health worker logged in across app restarts (secure storage), so they can work offline.

### 4.2 Health Worker — mobile app [Phase 1]
- FR-H1 **Households**: create a household (house number/label, address, locality, optional notes). GPS is captured automatically at creation. List and search my households.
- FR-H2 **New patient log**: from a household, start a new patient log. Fields:
  - Patient name (required), age in years (required), sex (required, coded), phone (optional)
  - Chief complaint / reason for visit (short text)
  - Notes (free text)
  - Follow-up required (yes/no) + follow-up date
  - Urgent flag (yes/no)
  - **Consent to record** (yes/no) — required before recording can start
- FR-H3 **Voice recording**: record, pause/resume, stop, play back, re-record before saving. Recording works with the screen locked is **[Future]**; Phase 1 records in the foreground only.
- FR-H4 **Geo reference**: the app captures the device's GPS location when the log is started and refines it on save, storing latitude, longitude, accuracy (metres), capture time and a "mock location" flag. If the location is unavailable the log can still be saved, flagged as "no location".
- FR-H5 **Offline first**: every create action works with no network. Data is saved on the device and synced automatically when connectivity returns. The UI shows sync status per log (pending / synced / failed) and a global "X items waiting to sync" indicator.
- FR-H6 **My logs**: list my logs (newest first) with filters by date and household; open a log to view details and play the recording.
- FR-H7 **My heatmap**: a map showing a heatmap of the households I've visited, with a date-range filter (today / 7 days / 30 days / custom). Tapping in zoomed-in view shows individual household pins.
- FR-H8 **My stats**: simple personal KPIs (see §6.1).
- FR-H9 Health workers can only see their own households and logs.

### 4.3 Administrator — web dashboard [Phase 1]
- FR-W1 **Health worker management**: create a health worker (name, phone, temporary password), view list, edit details, deactivate/reactivate, reset password.
- FR-W2 **Cumulative report**: dashboard of KPIs across all health workers, with date-range and worker filters (see §6.2). In Phase 1 every administrator sees all health workers; the creating admin is recorded as the worker's manager so scoping can be added later.
- FR-W3 **Per-worker report**: drill into one health worker — KPIs, logs list, map.
- FR-W4 **Individual patient-log report**: full detail of one log — patient metadata, location on a map, recording playback, timestamps, sync and data-quality info.
- FR-W5 **Map view**: heatmap of all visits with filters (date range, worker, urgent only, follow-up only). Switch between heatmap and pin view.
- FR-W6 **Search**: find logs by patient name, phone, household, worker, date.
- FR-W7 Every time an administrator opens a patient log or plays a recording, it is written to the audit log.

## 5. Non-functional requirements [Phase 1]

| Area | Requirement |
|---|---|
| **Offline** | Full create flow works offline. No data loss if the app is killed mid-sync. Sync is idempotent (retries never create duplicates). |
| **Privacy & security** | Patient data is sensitive health data. TLS everywhere; passwords hashed with Argon2id; role checks on every endpoint; workers see only their own data; recordings accessed only via short-lived signed URLs; audit log for viewing patient data. Comply with the health-data and data-protection law of the jurisdiction the app runs in. |
| **Consent** | No recording without a recorded consent flag. |
| **Location** | Foreground ("while using the app") location permission only. No background location tracking. |
| **Audio size** | Speech-optimised recording (mono, low bitrate AAC) — target ≤ ~0.5 MB per minute. |
| **App size** | Follow the size practices in `TECHNICAL_PLAN.md` §9. |
| **Performance** | Mobile list screens render in < 1s with 1,000 local logs. Admin map handles 50,000 points in Phase 1 (server-side aggregation beyond that — [Future]). |
| **Device support** | Android first (low/mid-range devices, Android 9+ suggested); iOS supported by Expo but secondary. |
| **Language** | English UI in Phase 1; strings externalised so localisation is a drop-in [Future]. |
| **Observability** | Structured server logs, request IDs, health endpoint, client crash reporting [Future]. |

## 6. KPIs

### 6.1 Health worker KPIs (mobile "My stats" + admin per-worker report)
| KPI | Definition |
|---|---|
| Visits (logs) | Patient logs created in period |
| Households covered | Distinct households with ≥ 1 log in period |
| New households | Households created in period |
| Revisit rate | % of households in period that had logs on ≥ 2 different days |
| Patients per household | Logs ÷ households covered |
| Active days | Days with ≥ 1 log |
| Avg visits per active day | Logs ÷ active days |
| Avg interaction length | Mean recording duration |
| Recording coverage | % of logs with ≥ 1 uploaded recording |
| Consent rate | % of logs where consent = yes |
| Follow-ups flagged / due / overdue | From follow-up fields |
| Urgent cases flagged | Logs with urgent flag |
| Location quality | % of logs with GPS accuracy ≤ 50 m; count of "no location" and mocked-location logs |
| Sync lag | Median time between log creation on device and arrival on server |
| Working hours span | First and last log time per day (median) |
| Coverage area | Area (km²) of the convex hull of visited households |

### 6.2 Cumulative / administrator KPIs
| KPI | Definition |
|---|---|
| Total logs, households, active workers | In period, with trend vs previous period |
| Daily/weekly visit trend | Time series of logs |
| Worker leaderboard | Workers ranked by visits, coverage, data quality |
| Inactive workers | Active accounts with 0 logs in last N days |
| Demographics | Logs by age band (0–5, 6–17, 18–39, 40–59, 60+) and sex |
| Top chief complaints | Most frequent complaints (normalised text, Phase 1 best-effort) |
| Urgent & follow-up load | Counts, overdue follow-ups by worker |
| Data quality score | Composite of location quality, recording coverage, consent rate, completeness of optional fields |
| Pending uploads | Recordings created but not yet uploaded |
| Geographic density | Heatmap; logs per locality |

### 6.3 Individual patient-log report
Patient metadata, visit time, worker, household, map pin with accuracy circle, recording player with duration, consent status, follow-up/urgent flags, device vs server timestamps, sync history, audit trail of who viewed it. In Phase 1 the report also lists **other logs at the same household with a similar name** as a hint (not a confirmed link).

## 7. Out of scope for Phase 1
- Patient master records / de-duplication (see §8)
- Super Administrator and Supervisor roles, multi-organisation tenancy
- Speech-to-text transcription or AI summaries of recordings
- Background audio recording, background location
- CSV/PDF export, scheduled reports, notifications
- Offline map tiles
- Editing/deleting logs after sync (Phase 1: logs are immutable once synced; corrections are a [Future] amendment flow)

## 8. Future scope (design must allow these)
1. **Patient master**: a `patients` table; logs gain a nullable `patient_id`. Matching/merging tools to link historical logs. Longitudinal per-patient reports.
2. **User management**: Super Administrator, Supervisor roles; admin-to-worker assignment changes; organisations/regions (multi-tenant); bulk import of workers.
3. **Household reassignment** between workers.
4. **Log amendments** with versioning and audit.
5. **Transcription & summaries** of recordings; structured symptom capture.
6. **Server-side map aggregation** (grid/H3 hexagons, vector tiles) for very large datasets.
7. **Exports** (CSV/PDF), scheduled email reports, push notifications for follow-ups.
8. **Offline map tiles** for areas with no connectivity.
9. **Localisation** into regional languages.
10. **Patient assignment history**: Backend and database should keep a history of patient assignments in a schema table that logs when a patient was assigned to a health worker (for now, not shown anywhere in the UI).

## 9. Open questions
1. Do administrators ever need the mobile app, or only the web portal? (Assumed: web only.)
2. Login identifier: phone number (assumed) or employee ID?
3. Should a worker be able to edit a log before it syncs? After? (Assumed: before sync only.)
4. Data retention period for recordings and logs?
5. Is there a maximum recording length? (Suggested: 15 minutes.)
6. Which patient fields are mandatory in your programme (e.g. ID numbers)? Any fields that must NOT be collected?
7. Map tile provider and budget (see `TECHNICAL_PLAN.md` §5).
