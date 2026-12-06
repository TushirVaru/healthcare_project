# Community Care Logger — Page-by-Page Guide

All pages are shared across the mobile app and the web app. The main layout differences are:
- **Navigation menu:** Shown as a **bottom bar on mobile** (scrollable horizontally for administrators because there are 7 tabs) and a **left sidebar on web/tablet** (with labels and branding on wider screens).
- **Assign-to-worker popup (Admin Patients):** Opens as a bottom sheet on mobile and a centered popup dialog on web/tablet.
- **Map viewer:** Shorter (340 px) on mobile and taller (440 px) on web/tablet, with a full-screen button on both.

---

## 1. Shared Sign-In & Navigation

### Sign In
- **What this page is for:** Lets health workers and administrators log into their account.
- **Components:**
  - App logo, title (**Community Care Logger**), and short instruction text.
  - **Phone number** box (with country code, e.g. `+91...`).
  - **Password** box (masked text).
  - Error banner if credentials are missing or wrong.
  - **Sign in** button.
  - Footer banner ("Powered by IIIT Vadodara for Research and Development").

### Change Password (First Login)
- **What this page is for:** Shown automatically on first login when an account has a temporary password, so the user must set a personal password before using the app.
- **Components:**
  - Welcome message with the user's name.
  - **Current password** box (for the temporary password).
  - **New password** box (minimum 8 characters, must differ from current password).
  - **Confirm new password** box.
  - Error banner for validation or update issues.
  - **Update password** button.
  - **Sign out** button.

### App Navigation Shell
- **What this is:** Wraps all logged-in pages so users can switch between main sections.
- **Mobile vs. Web:** Bottom bar on mobile screens; left sidebar on web/tablet screens.
- **Health Worker tabs (4):** Patients, Map, Stats, Account.
- **Administrator tabs (7):** Overview, Patients, Map, Workers, Logs, Alerts, Account.

---

## 2. Health Worker Pages

### My Patients
- **What this page is for:** Home screen for health workers showing all patients assigned to them, with search, filters, offline status, and a button to request adding a new patient.
- **Components:**
  - Page title (**My patients**) and total assigned patient count.
  - **Add patient** button (opens the New Patient Request form).
  - **Offline sync banner** (appears when checkup logs are saved locally without internet, with a **Sync now** button).
  - **Search** box (searches by name, locality, address, or phone).
  - **Locality filter pills** (**All localities** plus each locality present).
  - **Offline mode banner** (shown when viewing saved device data without internet) and **Error banner** with **Retry**.
  - **Patient cards** showing patient avatar, full name, age, sex, locality/city, and latest checkup date (or "No checkups yet"). Tapping opens Patient Details.
  - Pull-to-refresh support (and empty-state message if no patients match).

### Add Patient (New Patient Request)
- **What this page is for:** Lets a health worker submit a new patient's details for administrator approval.
- **Components:**
  - Form header explaining that the patient is added after admin approval.
  - **Full name** (required), **Age (years)** (required, 0–130), and **Phone** (optional, with `+` country code).
  - **Sex** selector pills (**Female**, **Male**, **Not known**).
  - **Address line**, **Locality**, **City**, and **Postal code** (all required).
  - Error banner / inline field errors.
  - **Submit for admin approval** button.
  - **Confirmation view** after submitting ("Patient submitted for approval") with a **Back to My patients** button.

### Patient Detail
- **What this page is for:** Displays a patient's profile and their full checkup visit history, and lets the worker start a new checkup log.
- **Components:**
  - Offline banner (if loaded from local device cache) or error banner.
  - **Patient info card:** avatar, full name, age, sex, phone, full address, and last checkup date/time.
  - **New checkup log** button (opens the checkup form for this patient).
  - **Checkup logs** list showing count and clickable **Log cards** (each showing date/time, vitals summary, voice/video icons, upload status badge, address, up to 2 lines of notes, and Urgent / Red flag / Follow-up badges).

### New Checkup Log
- **What this page is for:** Form used during a patient visit to record vitals, flags, a mandatory voice note, an optional video clip, written notes, and GPS location.
- **Components:**
  - **Patient summary card** at the top (avatar, name, age, sex).
  - **Vitals card** (all optional): **SpO2 (%)** (0–100), **Systolic BP** (50–300 mmHg), **Diastolic BP** (30–200 mmHg), **Heart rate** (20–300 bpm), and **Blood glucose** (0.5–50.0 mmol/L).
  - **Flags card:**
    - **Mark as urgent** toggle switch.
    - **Follow-up required** toggle switch — turning it on reveals a **Follow-up date (YYYY-MM-DD)** box and a **Set to today** button.
  - **Voice note (Mandatory) panel:**
    - Status dot + label (Ready to record, Recording, Paused, Voice note saved) and live timer (`mm:ss / 15:00`), with a "2 minutes left" warning near the limit.
    - Red **Microphone** button to start, **Pause** / **Resume** / **Stop** buttons while recording, and audio player + **Re-record** button once saved.
  - **Video note (Optional) panel:**
    - Status dot + label and `Max 20s` indicator.
    - Red **Camera** button to record directly (on mobile; falls back to file chooser if camera isn't available on desktop/web) and a **Choose video file** button.
    - Video player preview + **Re-record** button once captured.
  - **Notes card:** Multi-line text box with live character counter (`0 / 1000`).
  - **Location card:**
    - Status badge (searching, fix acquired, skipped, denied, or no fix) with loading spinner.
    - Readable street address (if resolved), GPS coordinates, and accuracy in meters.
    - **Save without location** / **Retry GPS** button (hidden if location permission was denied, with a warning banner instead).
  - **Upload/Save status & actions:**
    - Progress bar/box when saving log or uploading audio/video.
    - Offline warning banner with **Back to patient** button if saved locally without internet.
    - If media upload fails after the log saves: error message plus **Retry voice upload**, **Retry video upload**, **Open log detail**, and **Retry failed uploads** buttons.
    - **Save checkup log** button.

### Checkup Log Detail (Health Worker & Admin)
- **What this page is for:** Shows the full details of a saved checkup visit, including red-flag alerts, GPS location, and audio/video playback.
- **Components:**
  - Offline banner (when loaded from cache without internet).
  - **Visit header card:** patient name, device time, server received time, and name of the health worker who recorded it.
  - **Vitals card** (plus a red **Red flag alert** banner if any vitals are out of normal range: low SpO2, high BP, high/low heart rate, or high/low blood glucose).
  - **Flags & notes card:** Urgent / Routine badge, Follow-up badge (with date if set), and full written notes.
  - **Location card:** status badge, resolved address, coordinates, accuracy, and capture timestamp.
  - **Voice note card(s):** upload status badge and **Audio player** (Play/Pause button, progress bar, current/total time, `0% / 25% / 50% / 75%` quick-jump buttons, and file size).
  - **Video note card(s):** upload status badge and **Video player** (browser video controls on web; video preview with Play/Pause buttons on mobile, plus duration and file size).

### Visit Map (Health Worker) / All Patients Map (Admin)
- **What this page is for:** Displays assigned patients (for health workers) or all patients (for admins) on an interactive street map based on checkup GPS locations or neighborhood addresses.
- **Components:**
  - Page title (**Visit map** for workers; **All patients map** for admins), patient/geocoded log count, and **Refresh map** icon button.
  - **Worker filter pills (Admin only):** **All workers**, **Unassigned**, and one pill per active worker.
  - **Interactive map:** OpenStreetMap view with numbered patient pins (red border if urgent, larger/dark border when selected), plus top-right control buttons for **Zoom in**, **Zoom out**, **Show all pins**, and **Full screen**.
  - **Patient quick-select pills** below the map (when more than 1 patient is shown).
  - **Selected patient card:** avatar, patient name, **Urgent** badge (if applicable), assigned worker name (Admin only), address, latest checkup date, coordinates, and **Open patient** button.

### My Stats (Health Worker)
- **What this page is for:** Gives a health worker a summary of their checkup activity and vitals averages over a chosen time period.
- **Components:**
  - Time range selector (**Today**, **7 days**, **30 days**, **All**).
  - **4 Summary stat tiles:** Checkup logs, Patients seen, Urgent logs (highlighted red if > 0), and Follow-ups.
  - **Quality & averages card:** Active days, Voice coverage (%), Video coverage (%), Good GPS fix (%), Average SpO2 (%), and Average Blood Pressure.
  - **Daily checkups card:** Date-by-date list of how many checkups were logged each day.

### Account (Health Worker & Admin)
- **What this page is for:** Displays the signed-in user's profile details and lets them sign out.
- **Components:**
  - **Profile card:** Full name, role badge, Worker ID, Phone, Email, Role & Access Level, Account Status (Active/Inactive), Last login date/time, and Account created date/time.
  - **Worker summary card (Health Workers only):** Total checkup logs, Patients seen, Active days, Urgent logs, and Follow-ups due.
  - **Sign out** button (red) and security note about stored session tokens.
  - **Powered by IIIT Vadodara** footer banner.

---

## 3. Administrator Pages

### Admin Overview
- **What this page is for:** Main dashboard showing overall program numbers, pending patient approvals, area/age/disease breakdowns, top health workers, and recent checkups.
- **Components:**
  - Page title and signed-in administrator's name.
  - **Patient approvals banner** (showing count of pending worker-submitted requests) with **Open Patient Approvals** button.
  - **4 Summary stat tiles:** Total patients, Unassigned patients (highlighted amber if > 0), Active workers, and Urgent logs (highlighted red if > 0).
  - **System totals card:** Total checkup logs, Assigned patients, Follow-ups due, Voice coverage (%), Video coverage (%), and Good GPS fix (%).
  - **Reports (Area, Age, Disease) section:**
    - **Export CSV** and **Export PDF** buttons.
    - Category switch (**Area**, **Age**, **Disease**).
    - Breakdown card showing patient count, log count, and red-flag count per row.
  - **Top health workers list** (up to 5 workers showing name, assigned patient count, log count, and Active/Inactive badge; tapping opens Worker Detail).
  - **Recent checkup logs list** (up to 5 recent log cards; tapping opens Log Detail).

### Patient Approvals
- **What this page is for:** Dedicated screen for reviewing new patient requests submitted by health workers.
- **Components:**
  - Success/error feedback banners.
  - **Pending approval section:** Cards for each pending request showing patient name, Pending badge, age, sex, phone, full address, submitting worker's name, submission time, and **Approve & Add** / **Reject** buttons.
  - **Reviewed section:** List of previously approved or rejected requests with status badges.

### Patients (Admin List & Bulk Assignment)
- **What this page is for:** Full searchable, filterable directory of all patients where admins can approve pending requests, export patient lists, view patient reports, and assign or unassign patients to health workers in bulk.
- **Components:**
  - Header showing total patients and current page (`Page X of Y`), plus **Export CSV**, **Export PDF**, and **Filters** / **Hide filters** buttons.
  - **Pending patient approvals card** (appears at top if any requests are pending, with inline **Approve & Add** and **Reject** buttons).
  - **Search** box (searches name, locality, address, phone).
  - **Collapsible Filters panel:** filter pills for **Assignment** (All, Unassigned, Assigned, or specific worker), **Locality**, **City**, **Postal code**, **Sex** (All, Female, Male), plus **Min age** and **Max age** boxes.
  - Selection controls: **Select all on this page** / **Unselect page** and **Clear selection**.
  - **Patient cards:** selection checkbox on the left, avatar, name, age, sex, locality/postal code, and assigned worker badge (or "Unassigned"). Tapping the card opens the Patient Report.
  - **Sticky bottom action bar** (appears when 1+ patients are selected): shows selected count, **Assign to…** button (opens worker picker as a bottom sheet on mobile or dialog on web), and **Clear assignment** button.
  - **Previous** / **Next** pagination buttons when there are multiple pages.

### Patient Report (Admin)
- **What this page is for:** Shows a single patient's complete profile, who they are assigned to, and all of their past checkup logs.
- **Components:**
  - **Patient summary card:** avatar, full name, age, sex, phone, full address, **Assigned worker** badge (worker name or "Unassigned"), and last checkup date/time.
  - **Checkup history** section with total log count and clickable **Log cards** (opening Checkup Log Detail).

### Workers (Admin List)
- **What this page is for:** Directory of all health worker accounts, with search, status filters, exports, and a button to create a new worker.
- **Components:**
  - **New worker** button (opens the New Worker form).
  - **Export CSV** and **Export PDF** buttons (exports workers along with their assigned patients).
  - **Search** box (name or phone) and status filter pills (**All**, **Active**, **Inactive**).
  - **Worker cards:** full name, phone number, Active/Inactive badge, assigned patient count, and checkup log count. Tapping opens Worker Detail.

### New Worker
- **What this page is for:** Lets an administrator create a new health worker account.
- **Components:**
  - **Full name** box (required), **Phone** box (required, with `+` country code), and **Temporary password** box (optional — auto-generated if left blank).
  - **Create worker** button.
  - **Account created view:** shows the worker's name, phone, a highlighted box displaying the **Temporary password** (with a warning that it cannot be viewed again later), a **Copy password** button, and a **Done** button.

### Worker Detail (Admin)
- **What this page is for:** Shows a health worker's account details, lets an admin activate or deactivate them, and lists/exports their assigned patients.
- **Components:**
  - **Worker profile card:** full name, phone, Active/Inactive badge, Role, Assigned patients count, Total logs count, Last login date/time, and Password status ("Must change password" or "Set by user").
  - **Deactivate worker** / **Activate worker** button (opens a confirmation dialog explaining whether the worker will be signed out or allowed to sign in again).
  - **Assigned patients section:** patient count, **Export CSV** / **Export PDF** buttons, and clickable **Patient cards** showing name, age, sex, locality, and attendance status ("Attended · [date]" or "Assigned · Not attended yet").

### Checkup Logs (Admin)
- **What this page is for:** Searchable, filterable list of all checkup visits across all health workers and patients, with CSV/PDF export.
- **Components:**
  - Header showing total log count and current page, plus **Export CSV** and **Export PDF** buttons.
  - **Search** box (searches patient name or visit notes).
  - Filter pills: **Urgent only**, **Follow-up only**, and **Red flags only**.
  - Offline mode banner (when showing locally cached logs).
  - Clickable **Log cards** (each showing patient name, date/time, vitals, voice/video icons, upload status badge, address, notes preview, and badges). Tapping opens Checkup Log Detail.
  - **Previous** / **Next** pagination buttons when multiple pages exist.

### Notifications / Alerts (Admin)
- **What this page is for:** Central inbox for new patient requests waiting for approval and urgent checkup alerts.
- **Components:**
  - Header showing active alert counts (total, patient requests, urgent logs) and a **Refresh** icon button.
  - Category filter switch (**All**, **New Patients**, **Urgent**).
  - **New patient requests list:** cards showing patient name, age, sex, Pending approval badge, address, and requesting worker. Tapping opens a review dialog with **Close**, **Reject**, and **Approve & Add** buttons.
  - **Urgent checkup requests list:** cards showing warning icon, patient name, Urgent badge, date/time, worker name, any vital red flags in red text, and notes preview. Tapping opens Checkup Log Detail.
