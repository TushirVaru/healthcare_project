Yes, admin becomes a single landing page, so the health worker flows get the depth. I've read "keep admin as the landing page" as a lightweight admin home, not the first screen every user sees. Tell me if you meant something different.

**Is the DB well configured for your purpose?**

The design matches what you described:
- Users have a numeric `access_level` (10, 20, 30, 40). Titles live in an `access_levels` table and are joined in the `v_users` view, so no text role names are stored on users.
- One health worker has many households, one household has many patient logs, and each log stores its own recording reference. Patient data is inside each log, with no patient master, as you asked.
- Every log stores latitude, longitude, accuracy, capture time, mock-location flag and status, captured when the log is created.
- The planned upgrades (patient master, organisations, partitioning, PostGIS) are documented but not built, so the schema stays minimal.

It is **designed correctly but not proven running yet**. Antigravity's database checks have not been run on your machine. There's also one known mismatch in index ordering (`DESC NULLS LAST` vs `DESC`), which doesn't change behaviour. So the honest status is: design good, live database unverified.

**Can the demo record audio, with pause, stop and so on?**

Not yet. The previous prompt simulated recording, so the timer and playback were fake. The real version uses `expo-audio`, which is Expo's own package and is the one in our technical plan. It should record in Expo Go, but I'd verify on a real phone, since microphone behaviour differs by device. The revised prompt below replaces the simulated recording with real recording, pause, resume, stop, playback and re-record, plus a 13-minute warning and 15-minute hard stop. For testing, the warning and stop run at 20 and 30 seconds in development builds so you don't have to wait 15 minutes.

Paste this into Antigravity:

````markdown
# Task: Mobile demo with real voice recording, health worker as the main flow, admin as a landing page

## Context
The Expo app lives in `mobile/` (TypeScript, Expo Router). Read `docs/PRD.md` (§4.1, §4.2, §7), `docs/TECHNICAL_PLAN.md` §4 and §6, and `docs/DB_DESIGN.md` §3 and §4 first.

This is a **frontend-only demo**. There are no network calls and no database. All data is mock data held in memory. Real device features are limited to:
- **Microphone recording** (`expo-audio`) with real pause, resume, stop, playback and re-record.
- **Local file storage** (`expo-file-system`) for the recorded audio.

Location capture stays a mock for now.

The two roles:
- **Health Worker** (level 40): the main flow. Full screens. Lands on Households after login.
- **Administrator** (level 20): a single landing page with a summary, a worker list, a create-worker form and read-only log reports. Keep it minimal so the demo's focus stays on the health worker.

## Rules
- Allowed libraries: the Expo template packages, `expo-audio`, `expo-file-system`, `@expo/vector-icons`. Install the Expo packages with `npx expo install expo-audio expo-file-system`, so the versions match the SDK. No other libraries.
- Use `StyleSheet` and a theme file. No NativeWind, UI kits, form libraries or charting libraries.
- Use React Context with `useReducer` for the mock store and the session.
- No `fetch`, `AsyncStorage` or `expo-secure-store`. No `expo-location` in this step.
- Use fictional names only. Never store anything that looks like real patient data.
- Touch targets at least 48 px. Every icon-only button has an `accessibilityLabel`. Light theme only.
- Keep the repo's ESLint and Prettier settings. Finish with `npx expo lint --fix`.

## 1. Folder structure

Route files in `app/` are thin: they read params and render a screen from `src/screens/`.

```
mobile/
├── app/
│   ├── _layout.tsx                    # root Stack, providers, route guard
│   ├── index.tsx                      # redirects by session and role
│   ├── login.tsx
│   ├── (health)/                      # Health Worker (40): main flow
│   │   ├── _layout.tsx                # Tabs: Households, Map, Stats, Account
│   │   ├── households/
│   │   │   ├── _layout.tsx            # Stack
│   │   │   ├── index.tsx              # household list
│   │   │   ├── new.tsx
│   │   │   └── [householdId]/
│   │   │       ├── index.tsx          # household detail + its logs
│   │   │       └── logs/
│   │   │           ├── new.tsx        # new patient log + recording
│   │   │           └── [logId].tsx    # log detail (read-only)
│   │   ├── map.tsx
│   │   ├── stats.tsx
│   │   └── account.tsx
│   └── (admin)/                       # Administrator (20): landing only
│       ├── _layout.tsx                # Stack, no tabs
│       ├── index.tsx                  # admin landing: summary, workers, logs
│       ├── workers/new.tsx            # create health worker
│       └── logs/[logId].tsx           # read-only patient report
└── src/
    ├── constants/
    │   ├── access.ts                  # AccessLevel, AccessTitle
    │   ├── routes.ts                  # typed paths: routes.householdDetail(id) etc.
    │   └── recording.ts               # limits and dev test overrides (see §5)
    ├── types/models.ts                # User, Household, PatientLog, Recording, Worker, Stats
    ├── mock/                          # users, households, logs, workers, stats
    ├── store/
    │   ├── AuthContext.tsx            # session { userId, accessLevel } or null
    │   ├── DataContext.tsx            # households, logs, workers in memory
    │   └── reducers.ts
    ├── auth/
    │   ├── mockAuth.ts
    │   └── roles.ts                   # isHealthWorker(), isAdministrator(), homeFor(level)
    ├── recording/
    │   ├── useVoiceRecorder.ts        # real recording state machine (see §5)
    │   ├── useAudioPlayback.ts        # play, pause, progress
    │   └── storage.ts                 # move recordings into the app's document folder; delete
    ├── screens/
    │   ├── auth/LoginScreen.tsx
    │   ├── health/                    # one file per screen listed in §4
    │   └── admin/                     # AdminHomeScreen, NewWorkerScreen, AdminLogDetailScreen
    ├── components/
    │   ├── ui/                        # Screen, Card, Button, TextField, RadioGroup, SwitchRow,
    │   │                              # Badge, StatTile, SectionHeader, EmptyState, Row, Segmented
    │   └── map/MapPlaceholder.tsx     # dot-based preview, not a real map
    ├── features/
    │   ├── households/                # HouseholdCard, validateHousehold()
    │   ├── logs/                      # LogCard, LocationStatusBadge, SyncStatusBadge,
    │   │                              # RecordingPanel, validatePatientLog()
    │   └── stats/                     # computeWorkerStats(), computeAdminStats()
    └── theme/                         # colors.ts, spacing.ts, typography.ts
```

## 2. Routing and guard
- `_layout.tsx` wraps the app in `AuthProvider` and `DataProvider`. It renders a `Stack` with `headerShown: false`.
- Guard: no session and not on `/login` → go to `/login`. Health worker opening `(admin)` → `/(health)/households`. Administrator opening `(health)` → `/(admin)`.
- `index.tsx` sends a logged-out user to `/login`, and a logged-in user to `homeFor(level)`. For health workers that is the Households list. For administrators it is the admin landing page.
- Build every path from `src/constants/routes.ts`. Do not hard-code path strings in screens.
- Use `router.replace` for login, logout and redirects. Use `router.push` for drill-down.
- Logout clears the session and replaces the route with `/login`.

## 3. Mock data
Fictional and internally consistent. IDs look like `w-001`, `h-001`, `l-001`.
- **Users:** Health worker "Asha Devi", `+919876543210`, password `demo1234`, level 40. Administrator "Ravi Admin", `+910000000000`, password `admin1234`, level 20. Both have `accessTitle` from `AccessTitle`.
- **Workers:** four, with name, phone, status `active` or `inactive`, created date.
- **Households:** six owned by Asha, two owned by others, all within one district (around Bengaluru). Each has label, address, locality, latitude, longitude, `locationStatus` (0 ok, 1 low accuracy, 2 no fix, 3 permission denied) and accuracy.
- **Logs:** about 12 across the households. Each has the fields in `DB_DESIGN.md` §2 (`patient_logs`): patient name, age, sex (0, 1, 2, 9), complaint, urgent and follow-up flags, consent and consent time, location fields, `clientCreatedAt`, `syncStatus` (`pending`, `synced`, `failed`), and an optional recording (`durationMs`, `sizeBytes`, `uploadStatus` 0 pending / 1 uploaded / 2 failed, `localUri`). Include urgent and follow-up cases and one log with no location.
- **Stats:** derived from the mock data by `computeWorkerStats()` and `computeAdminStats()`. Do not hard-code totals in screens.

Store the numeric codes as named constants, never as bare numbers in screens.

## 4. Screens

### Login
- App name. Phone field (`phone-pad`, E.164 check: `+` then 7 to 15 digits) and a password field with show and hide.
- Wrong credentials show "Phone or password is incorrect". Do not say which one.
- On success, store the session and `replace` to `homeFor(level)`.
- A "Demo accounts" card, visible only when `__DEV__` is true, lists both demo accounts.
- "Forgot password? Contact your administrator". No reset flow.

### Health Worker (main flow)
- **Households** (tab): header "Hello, Asha" and today's date. Summary row: households covered, visits this week. List of cards (label, locality, visit count, location badge). Floating "+" to New household. Empty state. Pull to refresh (short delay, same data).
- **New household**: label (required, max 100), address, locality. "Capture location" shows "Capturing…" for about 2 seconds, then a fixed mock reading with accuracy and status. "Skip location" saves status 2. Save validates and returns to the list.
- **Household detail**: label, locality, location badge, visit count, last visit. "Patient logs" list, newest first: patient name, age, sex label, truncated complaint, time, urgent and follow-up badges. Primary button "New patient log".
- **New patient log**: the main screen. See §5 for recording. Sections:
  - *Patient*: name (required), age (0 to 130), sex radio group, phone (optional).
  - *Visit*: complaint (max 500, with a counter), urgent toggle, follow-up toggle. Follow-up reveals a date field (`YYYY-MM-DD`, not before today).
  - *Consent*: toggle with the text "Patient agreed to the voice recording". The recording controls stay disabled until consent is on. Turning consent off while a recording exists asks for confirmation, then deletes the recording file.
  - *Recording*: §5.
  - *Location*: "Capturing location…", then a mock fix with accuracy and `LocationStatusBadge`. "Save without location" sets status 2.
  - *Save*: `validatePatientLog()`. Errors show inline and the first one scrolls into view. On success: the log is added with `syncStatus: 'pending'`, the recording is attached with its local file path, and "Saved to outbox" shows with `SyncStatusBadge` "Pending". Return to household detail.
  - *Discard*: confirms first if the form has changes.
- **Log detail** (read-only, PRD §7): patient details, complaint, flags, consent with time, location with accuracy and status, recording player (real playback, §5), sync badge. For synced logs, show "Synced logs are read-only". For pending logs, show a disabled "Edit (coming soon)" button.
- **Map** (tab): date range segmented control (Today, 7 days, 30 days), `MapPlaceholder` of this worker's households and visit counts, a note "Map preview. The live map is added in the integration phase.", tap a dot to see a card with a button to open the household.
- **Stats** (tab): tiles for total visits, households, active days, recording coverage %, good-location %, urgent cases, follow-ups due. A bar list of visits per day for 7 days, drawn with `View`s. Date range control at the top.
- **Account** (tab): name, phone, title "Health Worker", logout with confirmation.

### Administrator (landing only)
- **Admin home** (`(admin)/index`): header "Hello, Ravi" and the title "Administrator". Summary tiles: total visits, active health workers, urgent cases, recording coverage %. Two sections:
  - *Health workers*: a list with name, status badge and visit count. "+ New health worker" opens the create form. Tapping a worker shows only its name and totals, no separate screen.
  - *Recent logs*: the five newest logs, read-only. Tapping one opens the admin report.
- **New health worker**: full name, phone (E.164), temporary password (min 8) with "Generate". Note: "The worker must change this password on first login." On save, show the password once with "Copy", then return to the landing page.
- **Admin log report** (`(admin)/logs/[logId]`): patient details, visit details (worker, household, time, device time vs server time), consent, flags, location, recording player, sync events. Opening it adds "Viewed by Ravi Admin" to the audit trail, shown at the bottom.
- The admin screens must not import anything from `features/` that is health-only. Keep them removable.

## 5. Recording (real, with `expo-audio`)

Build this in `src/recording/`. It replaces any simulated recording.

**Permissions and audio mode**
- Request microphone permission with `AudioModule.requestRecordingPermissionsAsync()` before the first recording. If denied, show a message with the way to open Settings, and keep the controls disabled.
- Configure the audio mode with `setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })` before recording, and reset it when leaving the screen.
- Add the microphone permission text in `app.json` through the `expo-audio` config plugin (for example: "Used to record voice notes during patient visits").

**Recorder options (speech profile, from `TECHNICAL_PLAN.md` §6)**
- Mono, about 16 kHz, AAC in an `.m4a` container, about 32 kbps. Do not use the high-quality preset.

**`useVoiceRecorder`**
- Use `useAudioRecorder` and `useAudioRecorderState` from `expo-audio`, and check the current docs for the installed version.
- States: `idle`, `recording`, `paused`, `stopped`. Transitions: idle → recording (Record). Recording → paused (Pause). Paused → recording (Resume). Recording or paused → stopped (Stop). Stopped → idle (Re-record, which deletes the file first).
- Elapsed time comes from the recorder state, not a JavaScript timer, so it stays accurate when paused.
- At **warning time** (13:00 in production) show a banner "2 minutes left". At **hard limit** (15:00 in production) stop automatically and keep the recording.
- Also stop automatically if the app goes to the background, and show "Recording was stopped when the app was backgrounded". Use `AppState`.

**`storage.ts`**
- When the recording stops, move the file from the recorder's temporary location into the app's document directory, under `recordings/`. Use the current `expo-file-system` API from the docs for the installed version. Document storage is used because the OS can clear the cache folder.
- Return `{ localUri, durationMs, sizeBytes }`. Provide `deleteRecording(localUri)`.
- Do not compute the SHA-256 checksum in this step. Note it for the sync step.

**Playback (`useAudioPlayback`)**
- Use `useAudioPlayer` and `useAudioPlayerStatus` to play, pause and seek. Show a progress bar and `mm:ss` times.
- Playback works on the saved file and on the file during review, before save.

**`RecordingPanel` UI**
- Large circular record button (56 px or bigger). Changes to Pause and Stop while recording.
- Pause, Resume, Stop, Play, and Re-record buttons appear in the states where they apply.
- Elapsed time and total limit, for example `04:12 / 15:00`.
- A level indicator is optional. Skip it if it complicates the build.
- Colour-coded states: idle grey, recording red with a pulsing dot, paused amber, stopped green.
- Disabled, with a short explanation, until consent is on.

**Test overrides**
- `src/constants/recording.ts` exports `WARNING_MS` and `HARD_LIMIT_MS`, set to 13 min and 15 min.
- In `__DEV__`, use 20 seconds and 30 seconds, so the warning and stop can be tested quickly. Mark this clearly in a comment.

**Expo Go note:** `expo-audio` recording should work in Expo Go. If microphone recording fails only in Expo Go, report the exact error and the platform. Do not work around it silently. The fix may be a development build (`npx expo run:android`).

## 6. Shared components and theme
- Theme: primary colour (teal or blue), surface, border, text primary and secondary, success, warning, danger, muted. Spacing 4, 8, 12, 16, 24, 32. Typography: title, heading, body, caption, label, and a numeric style for tiles.
- `Button`: variants primary, secondary, danger, ghost. 48 px minimum. Disabled and loading states.
- `TextField`: label, helper and error text, optional right element.
- `RadioGroup`, `Segmented`, `SwitchRow`, `Badge` (neutral, success, warning, danger, info), `StatTile`, `EmptyState`, `Row`, `Card`, `SectionHeader`, `Screen` (safe area, optional scroll and pull to refresh).
- `LocationStatusBadge`: "Good", "Low accuracy", "No fix", "Permission denied".
- `SyncStatusBadge`: "Pending", "Synced", "Failed".
- `MapPlaceholder`: takes `{ id, latitude, longitude, weight }`, normalises the coordinates into a fixed box, and draws circles sized and faded by weight. It is not a real map.

## 7. Validation (`src/features/*/validate*.ts`)
Pure functions, no React imports:
- `validatePhone`: `+` then 7 to 15 digits.
- `validateHousehold`: label required, max 100.
- `validatePatientLog`: name required (max 150), age integer 0 to 130, sex in {0, 1, 2, 9}, consent required, follow-up date not before today when follow-up is on, complaint max 500, location present or explicitly skipped.
- `canStartRecording(consentGiven)`: true only with consent.

## 8. Session and store
- `AuthContext` holds the session. It does not persist across restarts in this demo. Add a comment saying so.
- `DataContext` holds households, logs, workers and audit events, with actions to add a household, add a log (with its recording), add a worker, change a worker's status and add an audit event. Seed from `src/mock/`.
- Filter and aggregate with `src/features/stats/`. Do not compute stats inside screens.

## 9. Verification
1. `npx tsc --noEmit`: zero errors.
2. `npx expo lint`: zero errors and zero warnings in new code.
3. `npx expo-doctor`: no new issues.
4. `npx expo start`, then open on a **real phone** (microphone behaviour differs in simulators):
   - Fresh launch goes to Login.
   - Asha logs in and lands on Households. All four tabs work.
   - Create a household. It appears in the list.
   - New patient log: record is disabled until consent is on. With consent on, record, pause, resume, stop, and play back. Check the timer stops while paused. Check that a banner appears at 20 s and the recording stops at 30 s (dev override). Re-record replaces the file. Save shows "Saved to outbox", and the log appears on the household detail.
   - Open the saved log, and play it back.
   - Turn off consent with a recording present. It asks first, then deletes the file.
   - Put the app in the background while recording. It stops and the message appears.
   - Log out. Login appears.
   - Ravi logs in and lands on the admin home. Create a worker. Open a log report. "Viewed by" appears in the audit trail.
   - Opening a health route as Ravi (and the reverse) redirects correctly.
5. No red screens or yellow warnings in the Metro console.

## 10. Report back
- Final `mobile/app/` and `mobile/src/` trees, two levels deep.
- All routes, grouped by role.
- Which parts are real (recording, playback, file storage) and which are mocked (login, data, location, map).
- The verification output.
- The versions of `expo-audio` and `expo-file-system` installed, and the Expo SDK.
- Anything you changed from this prompt and why.
````