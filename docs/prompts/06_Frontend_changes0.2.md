# Task: Mobile app: integration with the backend, admin pages, health worker changes

## Role
Act as a senior mobile engineer. Keep the code structured: thin routes, feature modules, one API client, one error path, typed contracts. Prefer simple code that a second developer can follow.

## Read first
- `docs/PRD.md` (rev 0.5, §3, §4.2, §4.3, §5, §8)
- `packages/contracts/` (prompt 03). Use its schemas and constants. Do not redefine them in `mobile/`.
- `docs/TECHNICAL_PLAN.md` §4, §6, §8
- The current `mobile/` code

Prompt 03 must be finished first. If `packages/contracts` does not exist, stop and tell me.

## Ground rules
- Keep only these packages in addition to the current ones: `expo-location`, `expo-secure-store`, `expo-camera`, `expo-video`, `expo-audio`, `expo-file-system`, `@healthcare/contracts`. Install Expo packages with `npx expo install`.
- No React Query, no Redux, no form library. Use Context and `useReducer` for session and small screen state, and plain `fetch` wrapped in one client.
- Use the official docs for the installed SDK for every Expo API. If an API differs from this prompt, follow the docs and report it.
- Use fictional names in any test or screenshot data.
- `npx expo lint --fix` must pass before you finish.

## 1. Remove from the health worker side
- **Every consent switch, toggle and gate.** Consent is not collected anywhere in the app. Recording and saving never depend on it.
- **The chief complaint field**, from the form, the detail screen, summaries and filters.
- **The permission switch** on the audio section, if still present.
- **The household screens and their routes.**
- **The mock data files and mock store** for patients, logs and workers. Everything comes from the API now. Keep fixtures only in tests.

## 2. New log form (`(health)/patients/[patientId]/logs/new`)

Top to bottom:
1. **Patient card**, with a circular profile avatar on the left. The avatar shows the patient's initials on a coloured circle. The colour is chosen deterministically from the patient's ID, so the same patient always gets the same colour. Next to the avatar: full name, age and sex label.
2. **Vitals**, each with its SI unit in the label:
   - SpO₂ (%)
   - Blood pressure (mmHg): systolic and diastolic side by side
   - Heart rate (bpm)
   - Blood glucose (mmol/L)
   All optional. Inline validation from `@healthcare/contracts`. Helper: "Leave blank any value you did not measure."
3. **Flags**: urgent toggle and follow-up toggle. These are real checkup flags, not consent. Follow-up shows a date picker (`YYYY-MM-DD`, not before today).
4. **Voice note**: the recording panel (§5).
5. **Video note**: the video panel (§5).
6. **Notes**: optional, max 1000 characters, with a character count. Moved here from the top, after the video note.
7. **Location**: captured when the screen opens, see §4. A status badge and an accuracy line. "Save without location" sets status 2.
8. **Save**. Validation runs first. Errors show inline and the first one scrolls into view.

There is no consent section and no chief complaint field.

On save: the app first creates the log through `POST /patient-logs`, then uploads any recordings through the upload-URL flow, then completes each upload. Show progress: "Saving log…", "Uploading voice note…", "Uploading video…". If an upload fails, the log stays saved, the recording shows "Upload failed" with a Retry button, and the worker can retry from the log detail screen. The log is never lost because a recording failed.

## 3. Timestamps
- Times are generated on the device with `new Date()` and sent as UTC ISO-8601 strings (`toISOString()`).
- Display uses the device's time zone through `Intl.DateTimeFormat` (no extra library).
- The server stores its own `received_at`. Log detail shows both device time and server receipt time, labelled clearly.

## 4. Location (`expo-location`)
- Use foreground permission only ("while using the app"). Use `requestForegroundPermissionsAsync()` and `watchPositionAsync` with high accuracy.
- Keep the reading with the best accuracy while the form is open. On save, stop watching. If there is no reading after about 10 seconds, save with status 2.
- Map the reading to the contract: `latitude`, `longitude`, `accuracyM` (`coords.accuracy`), `capturedAt` (ISO from the fix's `timestamp`), `isMocked` (`mocked` if provided, otherwise false).
- Status: 0 when accuracy is 50 m or better, 1 when worse than 50 m, 2 with no fix, 3 when permission is denied. Show the matching `LocationStatusBadge`.
- Denied permission: show a message with a button to open Settings. The log can still be saved with status 3.

## 5. Recording (`expo-audio` and `expo-camera`)

**Voice note**
- Keep the state machine, file moving and background stop from before. Remove any consent gate.
- Limits from `@healthcare/contracts`: warning at 13 minutes, hard stop at 15 minutes. Development builds may override these with 20 and 30 seconds, using a single constant and a comment.
- Profile: mono, AAC, about 32 kbps, `.m4a`.

**Video note**
- **Back camera only.** No front or back toggle.
- **Maximum 20 seconds**, from `VIDEO_MAX_MS`. Show elapsed time as `ss / 20`. Show a warning at 15 seconds. Stop automatically at 20 seconds. Use the camera's own duration limit where the docs provide one, and keep the timer check as a second guard.
- Controls: Record, Stop, Play, Re-record. No pause.
- Stop automatically when the app goes to the background, with the message "Video was stopped when the app was backgrounded."
- Request camera and microphone permissions, and show a Settings button if denied.
- Use 720p, as the docs describe for the installed version.
- After recording, move the file to `documents/recordings/video/`. Re-record deletes the previous file.
- Playback in the review step and in log detail uses `VideoView` with `useVideoPlayer`.

**Uploads**
- Compute the SHA-256 of the file before uploading, with a streaming or chunked method if the installed library supports it. Check the file size against `VOICE_MAX_BYTES` or `VIDEO_MAX_BYTES` before creating the upload.
- Flow: `POST /recordings/upload-url` → `PUT` the file to `uploadUrl` with `Content-Type` set to the declared MIME type → `POST /recordings/:recordingId/complete`.
- After a successful `complete`, delete the local copy. Keep the local copy until then.

## 6. Session and API client

- `src/api/client.ts`: one function, `apiRequest<T>(path, options)`. It adds the access token, parses the envelope, and throws a typed `ApiError` with `code`, `message` and `requestId` on any error response. Base URL comes from `EXPO_PUBLIC_API_URL`.
- Token refresh: on `AUTH_TOKEN_EXPIRED`, call `/auth/refresh` once and retry the request. If refresh fails, log out.
- Session: the access token is kept in memory. The refresh token is stored with `expo-secure-store` and restored on app start. The session now survives restarts.
- Error messages shown to the user come from `@healthcare/contracts` error messages. Never display raw server text or stack traces.
- If `must_change_password` is true, show the change-password screen before anything else. It is the only screen available until the password changes.

## 7. Routes

```
mobile/app/
├── _layout.tsx                        # providers, guard
├── index.tsx                          # redirect by session and level
├── login.tsx
├── change-password.tsx                # when must_change_password is true
├── (health)/
│   ├── _layout.tsx                    # tabs: Patients, Map, Stats, Account
│   ├── patients/
│   │   ├── _layout.tsx
│   │   ├── index.tsx                  # my patients
│   │   └── [patientId]/
│   │       ├── index.tsx              # patient details + logs
│   │       └── logs/
│   │           ├── new.tsx
│   │           └── [logId].tsx        # log detail, read-only
│   ├── map.tsx
│   ├── stats.tsx
│   └── account.tsx
└── (admin)/
    ├── _layout.tsx                    # tabs: Overview, Patients, Workers, Logs, Account
    ├── index.tsx                      # overview: KPIs, recent logs, top workers
    ├── patients/
    │   ├── _layout.tsx
    │   ├── index.tsx                  # filtered list + multi-select + assign
    │   └── [patientId].tsx            # patient report (audited)
    ├── workers/
    │   ├── _layout.tsx
    │   ├── index.tsx                  # list
    │   ├── new.tsx                    # create worker
    │   └── [workerId].tsx             # detail, assigned patients, status
    ├── logs/
    │   ├── _layout.tsx
    │   ├── index.tsx                  # filtered log list
    │   └── [logId].tsx                # log report (audited)
    └── account.tsx
```

Route files are thin. Screens live in `src/screens/`. Paths come from `src/constants/routes.ts`. The guard sends each level to its own group.

## 8. Health worker screens

- **Patients (tab)**: `GET /me/patients`. Search by name and filter by locality (the list of localities comes from the loaded patients). Cards show name, age, sex, locality, and the date of the latest log.
- **Patient detail**: patient fields read-only, address as one block, "New checkup log" button, and the list of logs from `GET /patients/:id/logs`, newest first. Each row shows date and time, a vitals summary, urgent and follow-up badges, notes truncated, and icons for voice and video.
- **Log detail**: read-only. Shows device time and server receipt time, vitals with units ("Not recorded" when empty), flags, notes, location with accuracy and status, voice and video players, and upload status for each recording. Show "Retry upload" for failed recordings.
- **Map (tab)**: `GET /me/map/logs`, plotted with `MapPlaceholder`. Tapping a point opens the patient.
- **Stats (tab)**: `GET /me/stats`, with a date range control.
- **Account (tab)**: name, phone, title from the server, logout.

## 9. Admin screens (mobile demo)

These screens are for the demo, so the admin can assign patients. The web dashboard will reuse the same endpoints later. Keep them in `src/screens/admin/` and `(admin)`.

- **Overview**: KPIs from `GET /admin/reports/summary`. Recent logs (five). Top workers from `GET /admin/reports/workers`.
- **Patients**:
  - Filter bar: search, locality, city, postal code, age range (min and max), sex, assigned (all, unassigned, or a specific worker).
  - Filters populate from `GET /admin/patients/filters`.
  - Multi-select with a "Select all on this page" action.
  - Bottom action bar: "Assign to…" opens a worker picker (active workers only), then calls `POST /admin/assignments`. Show the count and the result. Show a "Clear assignment" action that calls `DELETE /admin/assignments`.
  - Each row: name, age, sex, locality, postal code, and the assigned worker or "Unassigned".
  - Paginate with the server's `meta`.
- **Patient report** (`(admin)/patients/[patientId]`): patient details, assignment, and all logs with their vitals and recordings. Opening it is audited on the server.
- **Workers**: list with status and visit counts. Create worker form (name, phone, temporary password) calls `POST /admin/workers`. The temporary password is shown once, with a Copy button. Detail page shows the worker's assigned patients (`GET /admin/patients?assigned=<id>`), and an activate or deactivate action with confirmation.
- **Logs**: filtered list from `GET /admin/logs`, and the log report page, which is audited.
- The admin screens do not import anything from health-only feature folders. Keep shared UI in `src/components/ui/`.

## 10. Map placeholder
`MapPlaceholder` stays as the stand-in for the real map, which comes in the integration phase with MapLibre in a development build. Feed it the points from the API. Label it "Map preview. The live map is added later."

## 11. Verification
1. `npx tsc --noEmit`: zero errors. `npx expo lint`: zero errors and zero warnings in new code. `npx expo-doctor`: no new issues.
2. Search the mobile code for `consent`, `complaint`, `household`, `mock` in runtime code. Only tests and comments may match.
3. On a real phone, with the backend running on the same network (`EXPO_PUBLIC_API_URL` set to your PC's LAN address):
   - Login as Asha (password from `DEMO_WORKER_PASSWORD`). Expect `change-password` on first login. Change it, then Asha lands on Patients and sees her 8 patients.
   - Open a patient, see the previous logs, and create a new log. The avatar shows initials. The fields appear in this order: vitals, flags, voice, video, notes, location, save. There is no consent switch and no complaint field.
   - Record a voice note, then a video note of up to 20 seconds, using the back camera. Video stops at 20 seconds and shows the warning at 15.
   - Save. The progress messages appear, the log appears at the top of the list, and both recordings play back.
   - Check the backend disk: the files are under `STORAGE_DIR/recordings/...`.
   - Kill the network during a voice upload. The log stays saved, the recording shows Upload failed, and Retry works when the network returns.
   - Restart the app. Asha stays logged in.
   - Login as Ravi. Overview loads. Filter patients by locality `Koramangala`, select two unassigned patients, assign them to Meera, and confirm they disappear from the unassigned filter.
   - Open an admin patient report. Confirm the audit event on the server.
   - Deactivate a worker. Confirm they cannot log in.
4. No red screens or yellow warnings in Metro.

## 12. Report back
- Final `mobile/app/` and `mobile/src/` trees, two levels deep.
- Route list, grouped by role.
- Output of the checks in §11.
- Installed versions of Expo SDK, `expo-location`, `expo-camera`, `expo-video`, `expo-audio`, `expo-file-system`, `expo-secure-store`.
- Anything changed from this prompt, and why.