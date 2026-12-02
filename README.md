# Moser Mix & Make

A Kindle-inspired household kitchen book for **recipes**, **weekly family menu picking & shopping lists**, **pantry & freezer inventory**, **interactive cooking frameworks** (Sourdough Baker's Calculator & Chili Batch Scaler), and **no-AI recipe importing** (1-click browser bookmarklet, pasted text, and JSON).

## Project Docs
- [`TODO.md`](./TODO.md) — Feature roadmap and progress checklist
- [`design.md`](./design.md) — Living Kindle e-reader theme and design system
- [`schema.md`](./schema.md) — Firestore data model and mass-update workflow
- [`scripts/google-drive-backup.gs`](./scripts/google-drive-backup.gs) — Automated weekly Google Drive backup script (Google Apps Script)

## Running Locally (With Real Firebase Login)
Firebase Google Sign-In requires `http://localhost` (it won't run on `file://`).
- Double-click **`serve.cmd`** (or run `.\serve.ps1` in PowerShell) to launch a zero-dependency local server at **`http://localhost:8080`** and open it in your browser.
- `localhost` is authorized by Firebase Auth by default, so you can sign in with Google and test real Firestore reads/writes locally before pushing!

## Automated Weekly Google Drive Backups (Google Apps Script)
Because `recipes`, `pantry`, `settings`, and `weeklyMenu` are public read-only in Firestore, backups run natively in Google's cloud via **Google Apps Script** — no GitHub Secrets, no OAuth tokens, and no PC needed.

### One-Time Setup (~2 Minutes)
1. Open [script.google.com](https://script.google.com) (signed into the Google account where you want backups stored) and click **New project**.
2. Name the project **Moser Mix & Make Weekly Backup**.
3. Copy the full contents of [`scripts/google-drive-backup.gs`](./scripts/google-drive-backup.gs) into `Code.gs` and press **Ctrl + S** to save.
4. *(Optional)* To save into a specific Drive folder (like `Recipes/Backups`), open that folder in Google Drive, copy the ID from its URL (`.../folders/<FOLDER_ID>`), and paste it into `DRIVE_FOLDER_ID` at the top of `Code.gs`. Leave `DRIVE_FOLDER_ID` blank to automatically create/use a **`Moser Mix & Make Backups`** folder in My Drive.
5. Select **`runBackup`** in the top toolbar and click **Run** once to approve Google Drive access and verify your first `moser-mix-and-make-backup-YYYY-MM-DD.json` file appears in Drive.
6. Set the weekly schedule: click **Triggers** (clock icon on the left sidebar) → **+ Add Trigger**:
   - **Choose which function to run:** `runBackup`
   - **Select event source:** `Time-driven`
   - **Select type of time based trigger:** `Week timer`
   - **Select day & time:** `Every Sunday`, `11pm to midnight`
   - Click **Save**.

By default, the script keeps the latest **4 weekly backups** (~1 month) and moves older snapshots to Trash (`KEEP_LATEST_BACKUPS = 4`).

### Restoring From Any Backup
1. Download any `moser-mix-and-make-backup-YYYY-MM-DD.json` file from Google Drive (or use a manual snapshot from **Admin → Back Up Now**).
2. In **Moser Mix & Make**, sign in as an Editor, open **Admin** (`#admin`), and upload the JSON file under **Restore from Backup JSON**.
