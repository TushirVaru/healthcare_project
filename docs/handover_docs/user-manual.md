# Community Care Logger — User Manual

A step-by-step guide for health workers and administrators using the Community Care Logger mobile and web app.

Last updated: 5 December 2026

## Contents

- [1. Before you start](#1-before-you-start)
- [2. Logging in](#2-logging-in)
- [3. For health workers](#3-for-health-workers)
- [4. For administrators](#4-for-administrators)
- [5. Reading the screens](#5-reading-the-screens)
- [6. Problems and what to do](#6-problems-and-what-to-do)
- [7. Keeping your information safe](#7-keeping-your-information-safe)
- [8. Getting help](#8-getting-help)

---

## 1. Before you start

Community Care Logger helps health workers record patient visits in the field and helps administrators review those visits. Health workers use it on a phone to view assigned patients, enter vital signs, record voice and video notes, and save visit locations even without internet. Administrators use it on a computer web browser or phone to manage health workers, assign patients, approve new patient requests, and view reports.

Before you start, you need:
- A smartphone (for health workers) or a computer with a web browser (for administrators).
- The Community Care Logger app installed on your phone, or the web address opened in your browser.
- Your phone number (including the country code, such as `+91`) and your password, given to you by your administrator.

## 2. Logging in

[Screenshot: login screen]

1. Open the Community Care Logger app on your phone, or open the web app in your computer browser.
2. Tap or click the **Phone number** box and type your phone number with the `+` and country code.
3. Tap or click the **Password** box and type your password.
4. Tap or click **Sign in**.

### Changing your password on first login

[Screenshot: change password screen]

If this is your first time signing in, the **Change password** screen opens automatically with the message: "You must set a new password before continuing."

1. Type your temporary password in **Current password**.
2. Type a new password in **New password** (at least 8 characters, and different from your current password).
3. Type the same new password again in **Confirm new password**.
4. Tap or click **Update password**.

### If you forget your password

The **Sign in** screen only asks you to **"Sign in with your assigned phone number and password."** and has no password reset button. Contact your administrator if you forget your password.

### When login fails

- **"Enter both your phone number and password."**: One of the boxes is empty. Type both and try again.
- **"Phone number or password is incorrect."**: Check your `+` country code, phone digits, and password spelling.
- **"Account is temporarily locked due to repeated failed login attempts. Try again later."**: Five wrong passwords in a row locked your account. Wait 15 minutes and try again.

## 3. For health workers

After you sign in, you see four tabs: **Patients**, **Map**, **Stats**, and **Account**.

### 3.1 Finding your patients

[Screenshot: my patients screen]

1. Tap the **Patients** tab to open **My patients**.
2. Type a name, locality, address, or phone number into the **Search** box to narrow the list.
3. Tap an area pill (such as **All localities** or a specific locality name) to filter by area.
4. Pull down on the list to refresh it when you are online.
5. If you want to suggest a new patient who is not listed, tap **Add patient**, fill in the required fields (**Full name**, **Age (years)** between 0 and 130, **Sex**, **Address line**, **Locality**, **City**, **Postal code**, and optional **Phone**), and tap **Submit for admin approval**.

### 3.2 Viewing a patient's details and past visits

[Screenshot: patient detail screen]

1. On **My patients**, tap a patient's card.
2. Read the patient's age, sex, **Phone**, **Address**, and **Last checkup** date at the top.
3. Scroll down to **Checkup logs** to see past visits for this patient.

### 3.3 Recording a checkup visit

[Screenshot: new checkup log screen]

1. Open a patient's screen and tap **New checkup log**.
2. **Enter vital signs (all optional)**:
   - **SpO₂ (%)**: oxygen level in blood, from `0` to `100`.
   - **Systolic BP (mmHg)**: top blood pressure number, from `50` to `300`.
   - **Diastolic BP (mmHg)**: bottom blood pressure number, from `30` to `200` (must be lower than systolic, and both BP boxes must be filled together).
   - **Heart rate (bpm)**: heartbeats per minute, from `20` to `300`.
   - **Blood glucose (mmol/L)**: blood sugar level, from `0.5` to `50.0`.
3. **Set flags**:
   - Turn on **Mark as urgent** if a supervisor should review the visit right away.
   - Turn on **Follow-up required** if the patient needs another visit. Enter **Follow-up date (YYYY-MM-DD)** (today or later), or tap **Set to today**.
4. **Record a voice note (mandatory)**:
   - Tap the red microphone button (**Tap to record voice note (mono AAC)**) to start recording.
   - Tap **Pause** to pause, **Resume** to continue, or **Stop** when finished.
   - A voice note can be up to 15 minutes long. At 13 minutes, a **"2 minutes left"** warning appears. At 15 minutes, it stops and shows **"Maximum recording duration reached and saved."**
   - After stopping, tap play to listen, or tap **Re-record** to replace it.
5. **Record a video note (optional)**:
   - Tap the red camera button (**720p · Back camera · Max 20 s**) to record with the back camera up to 20 seconds, or tap **Choose video file** to pick a video from your device.
   - After capturing, preview the video or tap **Re-record** to replace it.
6. **Add notes (optional)**:
   - Type visit observations in **Notes** (up to 1000 characters).
7. **Check location (the phone's GPS position)**:
   - Wait while the app finds your GPS position and address.
   - If GPS is unavailable or you do not want to wait, tap **Save without location** (you can tap **Retry GPS** to try again).
   - If location permission is refused, a warning appears and you can still save with status **Permission denied**.
8. **Save the visit**:
   - Tap **Save checkup log**.
   - If you have no internet, the app shows **"No internet — saved locally till internet is available."** Your visit stays on your phone and uploads automatically when internet returns, or when you tap **Sync now** on **My patients**.
   - If the visit saves but a recording upload fails, the visit is kept and you see **"Checkup log was saved, but one or more media uploads failed. Retry below or from the log detail screen."** Tap **Retry voice upload**, **Retry video upload**, or **Retry failed uploads**.

### 3.4 Viewing a past visit

[Screenshot: checkup log detail screen]

1. Open a patient's screen and tap any card under **Checkup logs**.
2. Read the visit's **Device time**, **Server received** time, **Vitals**, **Flags & notes**, **Location**, **Voice note**, and **Video note** (past visits cannot be edited).

### 3.5 Using the map of your visits

[Screenshot: worker visit map screen]

1. Tap the **Map** tab to open **Visit map**.
2. Tap a marker on the map or a patient name pill below the map to select a patient.
3. Read the **Selected patient** card and tap **Open patient** to view their details.

### 3.6 Viewing your statistics

[Screenshot: worker stats screen]

1. Tap the **Stats** tab to open **My stats**.
2. Choose **Today**, **7 days**, **30 days**, or **All**.
3. Review your numbers:
   - **Checkup logs**: total visits recorded.
   - **Patients seen**: number of distinct patients visited.
   - **Urgent logs**: visits marked urgent.
   - **Follow-ups**: visits marked for follow-up.
   - **Active days**: days with at least one visit.
   - **Voice coverage** and **Video coverage**: percentage of visits with an uploaded voice or video note.
   - **Good GPS fix**: percentage of visits with good location accuracy.
   - **Avg SpO₂** and **Avg BP**: your average oxygen and blood pressure readings.
   - **Daily checkups**: visit count per day.

### 3.7 Logging out

1. Tap the **Account** tab.
2. Scroll down and tap **Sign out**.

## 4. For administrators

After you sign in, you see seven tabs: **Overview**, **Patients**, **Map**, **Workers**, **Logs**, **Alerts**, and **Account**.

### 4.1 Viewing the overview

[Screenshot: admin overview screen]

1. Open the **Overview** tab to view **Admin overview**.
2. Check the summary tiles (**Total patients**, **Unassigned**, **Active workers**, **Urgent logs**) and totals (**Total checkup logs**, **Assigned patients**, **Follow-ups due**, **Voice coverage**, **Video coverage**, **Good GPS fix**).
3. If new patient requests are waiting, tap **Open Patient Approvals** to **Approve & Add** or **Reject** them.
4. Under **Reports (Area, Age, Disease)**, tap **Area**, **Age**, or **Disease** to switch views, or tap **Export CSV** or **Export PDF** to download the report.
5. Tap any card under **Top health workers** or **Recent checkup logs** to open details.

### 4.2 Finding patients with the filters

[Screenshot: admin patients filters screen]

1. Open the **Patients** tab.
2. Type a name, locality, address, or phone number in **Search**.
3. Tap **Filters** to open the filter options:
   - **Assignment**: **All**, **Unassigned**, **Assigned**, or a health worker's name.
   - **Locality**: **All** or a locality name.
   - **City**: **All** or a city name.
   - **Postal code**: **All** or a postal code.
   - **Sex**: **All**, **Female**, or **Male**.
   - **Min age** and **Max age**: age range from `0` to `130`.
4. Tap **Hide filters** to close the filter panel, or tap **Export CSV** / **Export PDF** to download the list.

### 4.3 Assigning patients to a health worker

A patient can only be assigned to one health worker at a time.

1. On the **Patients** tab, tap the checkbox next to each patient you want to assign (or tap **Select all on this page**).
2. Tap **Assign to…** in the bottom bar.
3. Tap the active health worker you want to assign those patients to.

### 4.4 Removing an assignment

1. On the **Patients** tab, select the patients you want to unassign.
2. Tap **Clear assignment** in the bottom bar.

### 4.5 Adding a new health worker

[Screenshot: new worker screen]

1. Open the **Workers** tab and tap **New worker**.
2. Fill in **Full name *** and **Phone (E.164) *** (must start with `+` and country code).
3. Optionally enter a **Temporary password (optional)** (at least 8 characters), or leave it blank so the server generates one.
4. Tap **Create worker**.
5. On the **Health worker created** screen, tap **Copy password** and share the **Temporary password** with the health worker. **It is shown only once and cannot be retrieved again after leaving this screen.**
6. Tap **Done**.

### 4.6 Activating and deactivating health workers

[Screenshot: worker detail screen]

1. Open the **Workers** tab (use **Search** or the **All**, **Active**, and **Inactive** pills to find someone) and tap a worker's card.
2. Tap **Deactivate worker** to block access, or **Activate worker** to restore access.
3. Confirm in the dialog. Deactivating a health worker signs them out and blocks them from logging in until reactivated.

### 4.7 Viewing a patient report and a visit report

1. For a **Patient report**, open the **Patients** tab and tap a patient's name. View their details, assigned worker, and **Checkup history**.
2. For a **Checkup log** (visit report), open the **Logs** tab (filter by **Search**, **Urgent only**, **Follow-up only**, or **Red flags only**, or tap **Export CSV** / **Export PDF**) and tap any log card.

### 4.8 Playing a voice or video note

1. Open any **Checkup log** from **Overview**, **Patients**, **Logs**, or **Alerts**.
2. Under **Voice note**, tap the play button to listen, or tap **0%**, **25%**, **50%**, or **75%** to jump to that part of the recording.
3. Under **Video note**, use the video player controls (or **Play** and **Pause** on mobile/desktop) to watch the video.

### 4.9 Viewing the map of visits

1. Open the **Map** tab to view **All patients map**.
2. Filter by **All workers**, **Unassigned**, or a specific health worker's name.
3. Tap a map pin or patient name pill, then tap **Open patient** on the **Selected patient** card to open their report.

### 4.10 Logging out

1. Open the **Account** tab.
2. Scroll down and tap **Sign out**.

## 5. Reading the screens

| Badge or label | Meaning | Where it appears |
|---|---|---|
| **Good** | GPS location was captured within 50 metres accuracy. | **New checkup log** (under **Location**) and **Checkup log** detail screen (under **Location**). |
| **Low accuracy** | GPS location was captured, but accuracy is worse than 50 metres. | **New checkup log** (under **Location**) and **Checkup log** detail screen (under **Location**). |
| **No fix** | No GPS coordinates were captured, or **Save without location** was tapped. | **New checkup log** (under **Location**) and **Checkup log** detail screen (under **Location**). |
| **Permission denied** | Location permission was denied on the phone or browser. | **New checkup log** (under **Location**) and **Checkup log** detail screen (under **Location**). |
| **Pending upload** | Recording metadata exists, but the audio or video file has not finished uploading. | Checkup log cards (**Patient**, **Admin overview**, **Checkup logs**, **Patient report**) and **Checkup log** detail screen (under **Voice note** / **Video note**). |
| **Uploaded** | Recording file uploaded and verified. | Checkup log cards (**Patient**, **Admin overview**, **Checkup logs**, **Patient report**) and **Checkup log** detail screen (under **Voice note** / **Video note**). |
| **Upload failed** | Recording upload or file check failed and needs retry. | Checkup log cards (**Patient**, **Admin overview**, **Checkup logs**, **Patient report**) and **Checkup log** detail screen (under **Voice note** / **Video note**). |
| **Offline log(s) saved locally** | Visit is saved on the phone waiting for internet to sync. | Top banner on **My patients**. |
| **Urgent** | Visit was marked urgent by the health worker. | Checkup log cards, **Checkup log** detail screen (under **Flags & notes**), **Notifications**, and **Selected patient** card on the map. |
| **Routine** | Visit was not marked urgent. | **Checkup log** detail screen (under **Flags & notes**). |
| **Follow-up \<date\>** | A follow-up visit is required on the shown date. | Checkup log cards and **Checkup log** detail screen (under **Flags & notes**). |
| **Red flag alert** | One or more vital signs crossed alert thresholds (SpO₂ under 94%, BP 140/90 or above, HR over 100 or under 50, glucose 7.8 or above or under 3.9). | **Checkup log** detail screen (under **Vitals**); individual flag pills appear on checkup log cards and in **Notifications**. |
| **Active** / **Inactive** | Whether a health worker account can sign in. | **Admin overview** (**Top health workers**), **Workers**, worker detail screen, and **Account**. |
| **Unassigned** | Patient does not have a health worker assigned yet. | **Admin overview**, **Patients** (admin), **Patient report**, and **All patients map** (**Selected patient** card). |

## 6. Problems and what to do

| What you see | What it means | What to do |
|---|---|---|
| **Phone number or password is incorrect.** | The phone number or password does not match an account. | Check the `+` country code, phone number, and password, or ask your administrator. |
| **Account is temporarily locked due to repeated failed login attempts. Try again later.** | Five wrong passwords locked the account for 15 minutes. | Wait 15 minutes and sign in again with the correct password. |
| **Authentication token has expired.** / **Session expired due to token reuse. Please sign in again.** | Your login session expired or was reset for safety. | Sign in again with your phone number and password. |
| **Offline mode — saving changes locally until internet is available.** | The app cannot reach the server right now. | Keep working if saving a visit locally, or check your internet connection and tap **Retry** or **Sync now**. |
| **Microphone access is required to record voice notes. Enable it in browser or device settings.** | Microphone permission was refused (or camera permission for video). | Open your phone or browser settings, allow microphone and camera access, and try again. |
| **Location permission was denied. You can still save this log with status Permission denied, or enable location access in browser/device settings.** / **No GPS fix acquired. Saving will record status No fix.** | The phone cannot get a GPS signal or permission is off. | Enable location access in settings and tap **Retry GPS**, or tap **Save without location**. |
| **Upload failed. You can retry from this screen or log detail.** / **Uploaded recording failed size or checksum verification.** | The audio or video file did not reach the server intact. | Check your internet connection and tap **Retry voice upload**, **Retry video upload**, or **Retry failed uploads**. |
| **Recording duration exceeds the maximum allowed limit.** / **Recording size exceeds the maximum allowed limit.** | The audio or video file is longer or larger than allowed (15 min / 10 MB voice; 20 s / 50 MB video). | Tap **Re-record** and record a shorter clip. |

## 7. Keeping your information safe

- Your account requires a personal password at least 8 characters long on first login (**Change password** screen).
- Five consecutive wrong passwords lock the account for 15 minutes.
- A new health worker's temporary password is shown only once when created and cannot be viewed again.
- Health workers can only view patients assigned to them ("This patient is not assigned to you.").
- Deactivating a health worker signs them out and stops them from logging in until reactivated.
- Always tap **Sign out** on the **Account** tab when finished on a shared device so your session tokens are cleared.

## 8. Getting help

If you cannot sign in, need a password reset, or do not see your assigned patients, contact your administrator:

- Administrator name: `<contact name>`
- Administrator phone: `<contact phone>`
