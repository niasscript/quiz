# OUTSMART — Powered by NEXT IAS (Team Registration Web App)

A production-ready **Registration-Only Web App** built with **Google Apps Script + Google Sheets** for **OUTSMART — Powered by NEXT IAS**, an inter-college quiz sub-program of NEXT IAS.

> **Scope Note:** This portal handles **3-member team registrations only**. It intentionally contains no quiz, exam timer, grading, or test-taking modules.

---

## Project Files

- `appsscript.json` — Apps Script V8 manifest (`Asia/Kolkata` timezone, public web app access)
- `Code.gs` — Google Apps Script backend (`setupSheets()`, `doGet(e)`, `checkSlugAvailability()`, `createGroupAndCaptain()`, `joinExistingGroup()`, `LockService` concurrency locks, Zoho CRM webhook hook)
- `Index.html` — Co-branded landing page header, hero, dynamic registration/invite container, sidebar lookup, and NEXT IAS institutional footer
- `Styles.html` — Academic/professional CSS theme (`#0B2C5D` navy, `#134286` blue, `#EA580C` saffron-orange accents)
- `Scripts.html` — Debounced slug availability checker, College autocomplete + free-text fallback, Copy Link & WhatsApp share actions, and client-side validation

---

## Google Sheet Tabs (Auto-Created via `setupSheets()`)

1. **`Groups`**
   `Group Slug`, `Group Name`, `Primary College`, `Status` (`INCOMPLETE` / `READY`), `Member Count`, `Captain Email`, `Created At`, `Completed At`, `CRM Synced`
2. **`Members`**
   `Group Slug`, `Role` (`Captain` / `Member`), `Full Name`, `Email`, `Phone`, `College / University`, `Stream`, `Year`, `Joined At`
3. **`Colleges`**
   `College Name`, `City`

---

## Setup & Deployment Instructions

### 1. Create the Google Sheet & Apps Script Project
1. Create a new Google Sheet in Google Drive (e.g., `OUTSMART Team Registrations`).
2. Open **Extensions → Apps Script**.
3. Copy the contents of:
   - `Code.gs` into the default `Code.gs` file
   - Create HTML files named `Index`, `Styles`, and `Scripts` (without `.html` when naming in the Apps Script editor) and paste `Index.html`, `Styles.html`, and `Scripts.html` respectively.
   - In **Project Settings**, enable **"Show `appsscript.json` manifest file in editor"** and replace it with `appsscript.json`.

*(Alternatively, push all files directly using [`clasp`](https://github.com/google/clasp).)*

### 2. Configure Constants in `Code.gs`
At the top of `Code.gs`:
- `ZOHO_WEBHOOK_URL` — Paste your Zoho CRM / Zoho Flow incoming webhook URL (fires via `POST` JSON when a team transitions from `2/3` to `3/3` `READY`).
- `NEXTIAS_LOGO_URL` — *(Optional)* Direct image URL for the official NEXT IAS logo. If left empty or unreachable, the header automatically displays a crisp inline SVG NEXT IAS emblem + wordmark.
- `SPREADSHEET_ID` — Leave `''` if the script is bound to the Google Sheet; set the Sheet ID if deploying standalone.
- `APP_URL_OVERRIDE` — Leave `''` to auto-resolve `ScriptApp.getService().getUrl()`.

### 3. Initialize Sheet Tabs
1. In the Apps Script editor, select **`setupSheets`** from the function dropdown and click **Run** (grant permissions on first run).
2. Reload the Google Sheet — you will also see an **OUTSMART Admin** menu (`Setup / Verify Sheet Tabs`, `Retry Pending Zoho CRM Syncs`).

### 4. Deploy as a Web App
1. Click **Deploy → New deployment**.
2. Select type: **Web app**.
3. Set:
   - **Execute as:** `Me` (`USER_DEPLOYING`)
   - **Who has access:** `Anyone` (`ANYONE_ANONYMOUS`)
4. Click **Deploy** and open the generated `/exec` URL.

---

## Zoho CRM Webhook Payload (Fired on `2/3 → 3/3` Transition)

```json
{
  "lead_source": "OUTSMART Quiz",
  "program": "OUTSMART — Powered by NEXT IAS",
  "event_type": "TEAM_READY",
  "group_slug": "team_chanakya",
  "group_name": "Team Chanakya",
  "primary_college": "Hindu College, University of Delhi",
  "status": "READY",
  "member_count": 3,
  "captain_email": "captain@college.edu",
  "created_at": "2026-12-17 16:30:00 IST",
  "completed_at": "2026-12-17 16:42:10 IST",
  "invite_url": "https://script.google.com/macros/s/.../exec?join=team_chanakya",
  "members": [
    {
      "role": "Captain",
      "full_name": "...",
      "email": "...",
      "phone": "9876543210",
      "college": "...",
      "stream": "Arts / Humanities",
      "year": "2nd Year",
      "joined_at": "..."
    }
  ]
}
```
