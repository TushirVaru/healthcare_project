# Task: Mobile demo: patient-centred flow with voice note and video note

## Scope
This change applies only to the mobile demo in `mobile/`. Do not change `backend/`, `web/`, `docs/sql/` or any database file.

Read `docs/PRD.md` (revision 0.4) before starting. It is the source of truth for scope and rules.

Summary of the change:
- Households are removed. Patients carry their address. Logs belong to patients.
- A health worker sees only assigned patients, opens a patient to see details and previous logs, and creates checkup logs.
- Each log holds checkup data, location captured at creation, consent, an optional **voice note**, and an optional **video note**.
- Admin screens are only changed so they still compile. Admin patient lists, filters and assignment are not built in this step.

## Rules
- Allowed new packages: `expo-camera` and `expo-video`, installed with `npx expo install expo-camera expo-video`. Also keep `expo-audio`, `expo-file-system`, `expo-router`, `react-native`, `@expo/vector-icons` and the Expo template packages. Do not add any other library.
- Mock-only. No `fetch`, `AsyncStorage`, `expo-secure-store` or `expo-location`. Location stays a mock reading.
- Fictional names only. Never store anything that looks like real patient data.
- Use the existing theme, components and validation style.
- Run `npx expo lint --fix` before finishing.
- Check the installed versions' official docs for the exact API (`CameraView`, `recordAsync`, `stopRecording`, `useVideoPlayer`, `VideoView`, `requestCameraPermissionsAsync`, `requestMicrophonePermissionsAsync`). Follow the docs if they differ from this prompt, and tell me what changed.

## 1. Data model (`src/types/models.ts`)

**Remove** `Household` and every household reference in types, mocks, stores, screens and features.

**Patient** (metadata only):
- `id`, `fullName`, `ageYears`, `sex` (0 not known, 1 male, 2 female, 9 not applicable), `phone` (optional)
- `addressLine`, `locality`, `city`, `postalCode`, each separate
- `assignedWorkerId` (one worker at a time)

**PatientLog** (checkup data only):
- `id`, `patientId`, `healthWorkerId`, `clientCreatedAt`
- `chiefComplaint` (optional, max 500), `notes` (optional, max 1000)
- Vitals, all optional, each labelled with its SI unit:
  - `spo2Percent`, 0 to 100, label "SpO₂ (%)"
  - `bpSystolicMmHg`, 50 to 300, and `bpDiastolicMmHg`, 30 to 200, label "Blood pressure (mmHg)"
  - `heartRateBpm`, 20 to 300, label "Heart rate (bpm)"
  - `bloodGlucoseMmolL`, 0.5 to 50, label "Blood glucose (mmol/L)"
- `isUrgent`, `followUpRequired`, `followUpDate` (required when follow-up is on, not before today)
- `consentGiven` (required before save), `consentAt`
- Location captured at creation: `latitude`, `longitude`, `locationAccuracyM`, `locationCapturedAt`, `locationStatus` (0 ok, 1 low accuracy, 2 no fix, 3 permission denied), `locationIsMocked`
- `voiceNote` (optional): `localUri`, `durationMs`, `sizeBytes`, `uploadStatus`
- `videoNote` (optional): `localUri`, `durationMs`, `sizeBytes`, `uploadStatus`
- `syncStatus`: `pending`, `synced`, `failed`

Keep every code as a named constant in `src/constants/`. No bare numbers in screens.

## 2. Mock data (`src/mock/`)
- **Users**: unchanged (Asha Devi, level 40; Ravi Admin, level 20).
- **Workers**: four, unchanged.
- **Patients**: about 10, all in one city, across three localities and two postal codes. Asha has 6. Mix of ages and sexes. One patient has no phone.
- **Logs**: about 15. Asha's patients have 1 to 4 logs each. Include:
  - two urgent logs
  - two with follow-up dates
  - one with no location (status 2)
  - one with a voice note
  - one with a video note
  - one with only SpO₂ recorded

## 3. Routes and folders

```
mobile/app/
├── _layout.tsx
├── index.tsx
├── login.tsx
├── (health)/                          # Health Worker (40), main flow
│   ├── _layout.tsx                    # Tabs: Patients, Map, Stats, Account
│   ├── patients/
│   │   ├── _layout.tsx                # Stack
│   │   ├── index.tsx                  # assigned patients
│   │   └── [patientId]/
│   │       ├── index.tsx              # patient details + previous logs
│   │       └── logs/
│   │           ├── new.tsx            # new checkup log
│   │           └── [logId].tsx        # log detail, read-only
│   ├── map.tsx
│   ├── stats.tsx
│   └── account.tsx
└── (admin)/                           # Administrator (20), landing only
    ├── _layout.tsx
    ├── index.tsx                      # summary, workers, recent logs
    ├── workers/new.tsx
    └── logs/[logId].tsx               # read-only log report
```

- **Delete** `app/(health)/households/` and every household screen in `src/screens/`.
- Add to `src/constants/routes.ts`: `routes.patients()`, `routes.patientDetail(id)`, `routes.newLog(patientId)`, `routes.logDetail(patientId, logId)`. No hard-coded paths in screens.
- The route guard is unchanged. A health worker lands on `/(health)/patients`.

## 4. Health worker screens

**Patients (tab)**
- Header "Hello, Asha" and today's date.
- Shows **only** patients whose `assignedWorkerId` is the logged-in worker.
- Search by name. Filter chips for locality, built from the assigned patients.
- Each card: name, age and sex, locality and city, date of latest log (or "No logs yet"). Badges: "Urgent" if the latest log is urgent, "Follow-up" if a follow-up is due.
- Empty state: "No patients assigned yet. Your administrator assigns patients."

**Patient detail**
- Read-only: full name, age, sex label, phone (or "No phone"), and the address as one block (address line, locality, city, postal code, with line breaks).
- Primary button "New checkup log".
- "Previous logs", newest first. Each row: date and time, urgent and follow-up badges, a vitals summary (for example "SpO₂ 97 % · HR 82 bpm"), the truncated complaint, and icons showing whether it has a voice note and a video.
- Note under the list: "All logs for this patient are shown. Admin permissions for viewing logs will be added later."

**New checkup log** (the main screen), top to bottom:
1. **Patient** (read-only header): name and age.
2. **Complaint and notes**: complaint (optional, with character count), notes (optional).
3. **Vitals**: SpO₂ (%), blood pressure (mmHg) as systolic and diastolic side by side, heart rate (bpm), blood glucose (mmol/L, decimal keyboard). All optional. Inline range validation. Helper text: "Leave blank any value you did not measure."
4. **Flags**: urgent toggle, follow-up toggle. Follow-up reveals a date field (`YYYY-MM-DD`, not before today).
5. **Voice note** (optional): the voice recording panel. Not gated by consent.
6. **Video note** (optional): the video capture panel (§5). Not gated by consent.
7. **Location**: "Capturing location…", then a mock reading with accuracy and `LocationStatusBadge`. "Save without location" sets status 2.
8. **Consent**: required toggle, "Patient agreed to this visit, and to the voice and video notes being recorded." Save is blocked until it is on. Consent does **not** control whether recording is possible.
9. **Save**: runs `validatePatientLog()`. Errors show inline, and the first one scrolls into view. On success the log is added with `syncStatus: 'pending'`, recordings are attached, "Saved to outbox" appears with `SyncStatusBadge`, and the app returns to patient detail with the new log at the top.
10. **Discard**: confirms first if there are changes.

**Log detail** (read-only)
- Date and time, device time and receipt time (mock), all vitals with units ("Not recorded" when empty), complaint, notes, flags, consent with time, location with accuracy and status, voice note player, video player.
- Synced logs: "Synced logs are read-only." Pending logs: disabled "Edit (coming soon)" button.

**Map (tab)**
- Dots for this worker's log locations, on `MapPlaceholder`.
- Date range: Today, 7 days, 30 days, All time.
- Tapping a dot opens a card with the patient's name, log date, vitals summary, and a button to open the patient.
- Note: "Map preview. The live map is added in the integration phase."

**Stats (tab)**
- Tiles: total logs, patients seen, logs with a voice note (%), logs with a video (%), logs with good location (%), urgent logs, follow-ups due.
- Logs per day for the last 7 days, as `View` bars.
- Average SpO₂ and blood pressure for the selected range, shown only when values exist.

**Account (tab)**: unchanged.

## 5. Recording

### Voice note (existing, one per log)
- No consent gate. The record button is enabled once microphone permission is granted. Remove any "consent must be on" state.
- No permission switch on this screen.
- Keep: record, pause, resume, stop, play, re-record, background stop, moving the file to the document folder.
- Limits: warning at 13:00 and hard stop at 15:00. In `__DEV__`, use 20 s and 30 s.
- Use `expo-audio`, as before.

### Video note (new, one per log)
- Use `expo-camera` for capture and `expo-video` for playback.
- Permissions: request camera permission, then microphone permission. If either is denied, show a message and a way to open Settings. Keep the controls disabled.
- Show a live camera preview inside the card before recording starts. Use the front or back camera, chosen by a toggle.
- Controls: **Record** (large button), **Stop**, **Play**, **Re-record**. **No pause for video.**
- Recording quality: 720p. Check the installed `expo-camera` docs for the exact option.
- Limit: 2 minutes, enforced by `maxDuration`. Show elapsed time as `mm:ss / 02:00`. Show a warning at 1:30. In `__DEV__`, use 20 seconds.
- Stop automatically on app background, with the message "Video was stopped when the app was backgrounded".
- After stopping, move the file to `documents/recordings/video/`, the same way as the voice note. Return `{ localUri, durationMs, sizeBytes }`.
- Playback in the review step and in log detail uses `VideoView` with `useVideoPlayer`.
- Re-record deletes the previous file first.
- Do not compute checksums. That is for the sync step.

### Shared rules
- One voice note and one video note per log. Adding either to a saved log is not allowed in this step.
- Turning consent off does not delete recordings. Consent is only checked at save.
- Put a placeholder thumbnail, or just a "Video recorded" card, in the list views. Do not autoplay.

**Expo Go note:** `expo-camera` and `expo-audio` should both work in Expo Go. If video recording works only in a development build, report the exact error and the platform. Do not work around it silently.

## 6. Validation (`src/features/logs/validatePatientLog.ts`)
Pure functions, no React imports:
- Consent must be `true`.
- Each entered vital must be a number within its range.
- Diastolic must be lower than systolic when both are given.
- Follow-up date required and not before today when follow-up is on.
- Complaint max 500, notes max 1000.
- Location present, or explicitly skipped (status 2).
- Voice note and video note are each optional. If present, they must have a `localUri`.

## 7. Admin changes (compile only)
- Admin home: remove household counts. Use patient counts from `computeAdminStats()`.
- Admin log report: patient name, vitals, location, voice note player, video player. No household fields.
- No patient lists, filters or assignment in this step.

## 8. Verification
1. `npx tsc --noEmit`: zero errors.
2. `npx expo lint`: zero errors, zero warnings in new code.
3. `npx expo-doctor`: no new issues.
4. Search the code for `household` (case-insensitive). Only comments explaining the removal may remain.
5. `npx expo start`, then on a real phone:
   - Asha lands on Patients, sees only her 6 patients. Search and locality filter work.
   - Patient detail shows the address and previous logs, newest first, with voice and video icons.
   - New checkup log: header shows name and age. Vitals show units. Out-of-range values show inline errors. Save is blocked until consent is on.
   - Voice note: records, pauses, resumes, stops, plays back. Warning at 20 s, stop at 30 s.
   - Video note: camera preview shows. Records, stops, plays back. Warning at 15 s, stop at 20 s. Front and back camera both work. Re-record replaces the file.
   - Background the app during a video recording. It stops with the message.
   - Save adds the log at the top of the patient's list, with both recordings attached.
   - Log detail plays both recordings.
   - Map dots open the patient. Stats update.
   - Ravi lands on the admin home with no errors.
   - Guards still redirect correctly.
6. No red screens or yellow warnings in Metro.

## 9. Report back
- Final `mobile/app/` and `mobile/src/` trees, two levels deep.
- All routes, grouped by role.
- Output of the checks in §8.
- Installed versions of `expo-camera`, `expo-video`, `expo-audio`, `expo-file-system` and the Expo SDK.
- Anything you changed from this prompt, and why.