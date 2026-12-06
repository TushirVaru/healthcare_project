# Use Case Diagram

Shows the four user classes defined in `AccessLevel` and the implemented system use cases grouped inside the Community Care Logger boundary (Flutter mobile app, Flutter web app, and Backend Server).

```mermaid
flowchart LR
    HW["Actor: Health Worker (Level 40)"]
    SUP["Actor: Supervisor (Level 30 - routes to /health/patients)"]
    ADM["Actor: Administrator (Level 20)"]
    SADM["Actor: Super Administrator (Level 10 - level <= 20)"]

    subgraph Sys["System Boundary: Community Care Logger (Flutter mobile app, Flutter web app, Backend Server)"]
        subgraph AuthUC["Authentication and Session"]
            UC_Login(["Sign in (Phone + Password / OTP)"])
            UC_ChangePwd(["Change password"])
            UC_Logout(["Sign out"])
            UC_Login -.->|"<<extend>> (when mustChangePassword=true)"| UC_ChangePwd
        end

        subgraph WorkerUC["Field Patient and Visit Logging (/health/*)"]
            UC_MyPts(["View assigned patients and filter by locality"])
            UC_ReqPt(["Submit new patient request"])
            UC_PtDetail(["View patient details and past checkup logs"])
            UC_NewLog(["Create checkup log"])
            UC_Voice(["Record mandatory voice note"])
            UC_Video(["Record optional video note"])
            UC_GPS(["Capture GPS location or Save without location"])
            UC_Offline(["Queue and sync offline checkup logs"])
            UC_MyMap(["View personal Visit map"])
            UC_MyStats(["View My stats"])

            UC_NewLog -.->|"<<include>>"| UC_Voice
            UC_NewLog -.->|"<<include>>"| UC_GPS
            UC_NewLog -.->|"<<extend>> (if video attached)"| UC_Video
            UC_NewLog -.->|"<<extend>> (when offline)"| UC_Offline
        end

        subgraph AdminUC["Administration and Reporting (/admin/*)"]
            UC_Overview(["View Admin overview and Area/Age/Disease reports"])
            UC_Approvals(["Approve or reject patient requests"])
            UC_AdminPts(["Search and filter all patients"])
            UC_Assign(["Assign or clear patient assignments"])
            UC_Workers(["List and view health workers"])
            UC_CreateWorker(["Create health worker account"])
            UC_ToggleWorker(["Activate or deactivate health worker"])
            UC_AdminLogs(["Search and filter all checkup logs"])
            UC_PtReport(["View Patient report"])
            UC_Alerts(["View Notifications (Requests and Urgent logs)"])
            UC_AdminMap(["View All patients map"])
            UC_Export(["Export CSV and PDF reports"])
        end

        subgraph SharedUC["Shared Read and Media Playback"]
            UC_LogDetail(["View Checkup log detail"])
            UC_PlayMedia(["Play uploaded voice and video notes"])
            UC_LogDetail -.->|"<<extend>> (when uploadStatus=1)"| UC_PlayMedia
        end
    end

    HW --> UC_Login
    HW --> UC_Logout
    HW --> UC_MyPts
    HW --> UC_ReqPt
    HW --> UC_PtDetail
    HW --> UC_NewLog
    HW --> UC_MyMap
    HW --> UC_MyStats
    HW --> UC_LogDetail

    SUP --> UC_Login
    SUP --> UC_Logout
    SUP --> UC_MyPts
    SUP --> UC_MyMap
    SUP --> UC_MyStats

    ADM --> UC_Login
    ADM --> UC_Logout
    ADM --> UC_Overview
    ADM --> UC_Approvals
    ADM --> UC_AdminPts
    ADM --> UC_Assign
    ADM --> UC_Workers
    ADM --> UC_CreateWorker
    ADM --> UC_ToggleWorker
    ADM --> UC_AdminLogs
    ADM --> UC_PtReport
    ADM --> UC_Alerts
    ADM --> UC_AdminMap
    ADM --> UC_Export
    ADM --> UC_LogDetail

    SADM -.->|"Inherits accessLevel <= 20"| ADM
```

## Legend

| Symbol | Meaning |
|---|---|
| `Actor: ...` | User class defined by `AccessLevel` (`10`, `20`, `30`, `40`) |
| Rounded oval (`([...])`) | System use case implemented in Flutter screens and backend routes |
| Solid arrow (`-->`) | Actor initiates or accesses use case |
| Dashed `<<include>>` | Mandatory sub-step executed by the base use case |
| Dashed `<<extend>>` | Conditional sub-step executed when a condition applies |
