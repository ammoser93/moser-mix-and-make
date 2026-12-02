/**
 * Moser Mix & Make — Automated Weekly Google Drive Backup (Google Apps Script)
 *
 * Pulls the 4 public-read Firestore collections (recipes, pantry, settings/tags,
 * weeklyMenu/current) via the Firestore REST API — zero Firebase keys or OAuth
 * secrets needed — and writes a timestamped JSON snapshot into Google Drive that
 * is 100% compatible with Admin -> Restore from Backup JSON.
 *
 * One-time setup (~2 minutes):
 *   1. Open https://script.google.com and click "New project".
 *   2. Paste this entire file into Code.gs and click Save (Ctrl+S).
 *   3. (Optional) Paste a specific Google Drive folder ID into DRIVE_FOLDER_ID
 *      below (e.g. your "Recipes/Backups" folder). Leave blank to auto-create
 *      a "Moser Mix & Make Backups" folder in My Drive.
 *   4. Click Run -> runBackup once and approve the Google Drive permission prompt.
 *   5. In the left sidebar, open Triggers (clock icon) -> Add Trigger:
 *        - Function: runBackup
 *        - Event source: Time-driven
 *        - Type: Week timer -> Every Sunday, 11pm to midnight
 */

const PROJECT_ID = "moser-mix-and-make";
const DRIVE_FOLDER_ID = ""; // Optional: paste a Drive folder ID from its URL (/folders/<ID>)
const DEFAULT_FOLDER_NAME = "Moser Mix & Make Backups";
const KEEP_LATEST_BACKUPS = 4; // Keeps the latest 4 weekly backups (~1 month); set 0 to keep forever

const FIRESTORE_BASE =
  "https://firestore.googleapis.com/v1/projects/" +
  PROJECT_ID +
  "/databases/(default)/documents";

function runBackup() {
  const exportedAt = new Date().toISOString();
  const dateStamp = Utilities.formatDate(
    new Date(),
    Session.getScriptTimeZone(),
    "yyyy-MM-dd"
  );

  const recipes = fetchCollection_("recipes");
  const pantry = fetchCollection_("pantry");
  const tagsDoc = fetchDoc_("settings/tags") || { items: [] };
  const menuDoc = fetchDoc_("weeklyMenu/current") || {
    recipeIds: [],
    checkedGroceryKeys: [],
  };

  const bundle = {
    schemaVersion: 1,
    app: "moser-mix-and-make",
    exportedAt: exportedAt,
    recipes: recipes,
    pantry: pantry,
    settings: { tags: tagsDoc },
    weeklyMenu: menuDoc,
  };

  const folder = getTargetFolder_();
  const fileName = "moser-mix-and-make-backup-" + dateStamp + ".json";
  const jsonText = JSON.stringify(bundle, null, 2);

  // Overwrite if a backup with today's date already exists
  const existing = folder.getFilesByName(fileName);
  if (existing.hasNext()) {
    existing.next().setContent(jsonText);
  } else {
    folder.createFile(fileName, jsonText, MimeType.PLAIN_TEXT);
  }

  if (KEEP_LATEST_BACKUPS > 0) {
    pruneOldBackups_(folder, KEEP_LATEST_BACKUPS);
  }

  Logger.log(
    "Backup complete: " +
      fileName +
      " (" +
      recipes.length +
      " recipes, " +
      pantry.length +
      " pantry items)"
  );
}

/* --------------------------------------------------------------------------
   Firestore REST Helpers (Public Read-Only — Zero Credentials Needed)
   -------------------------------------------------------------------------- */

function fetchCollection_(collectionName) {
  const docs = [];
  let pageToken = "";

  do {
    let url = FIRESTORE_BASE + "/" + collectionName + "?pageSize=300";
    if (pageToken) {
      url += "&pageToken=" + encodeURIComponent(pageToken);
    }

    const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const code = res.getResponseCode();
    if (code !== 200) {
      throw new Error(
        "Firestore REST error (" + code + ") reading " + collectionName + ": " + res.getContentText()
      );
    }

    const data = JSON.parse(res.getContentText());
    if (Array.isArray(data.documents)) {
      data.documents.forEach(function (doc) {
        docs.push(unwrapDoc_(doc));
      });
    }
    pageToken = data.nextPageToken || "";
  } while (pageToken);

  return docs;
}

function fetchDoc_(docPath) {
  const url = FIRESTORE_BASE + "/" + docPath;
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  const code = res.getResponseCode();
  if (code === 404) return null;
  if (code !== 200) {
    throw new Error(
      "Firestore REST error (" + code + ") reading " + docPath + ": " + res.getContentText()
    );
  }
  const doc = JSON.parse(res.getContentText());
  const obj = unwrapDoc_(doc);
  delete obj.id;
  return obj;
}

function unwrapDoc_(doc) {
  const out = {};
  const id = doc.name ? doc.name.split("/").pop() : "";
  if (id) out.id = id;
  const fields = doc.fields || {};
  Object.keys(fields).forEach(function (key) {
    out[key] = unwrapValue_(fields[key]);
  });
  return out;
}

function unwrapValue_(val) {
  if (!val || typeof val !== "object") return null;
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("stringValue" in val) return val.stringValue;
  if ("timestampValue" in val) return val.timestampValue;
  if ("arrayValue" in val) {
    const vals = val.arrayValue && Array.isArray(val.arrayValue.values)
      ? val.arrayValue.values
      : [];
    return vals.map(unwrapValue_);
  }
  if ("mapValue" in val) {
    const obj = {};
    const fields = (val.mapValue && val.mapValue.fields) || {};
    Object.keys(fields).forEach(function (k) {
      obj[k] = unwrapValue_(fields[k]);
    });
    return obj;
  }
  return null;
}

/* --------------------------------------------------------------------------
   Google Drive Folder & Retention Helpers
   -------------------------------------------------------------------------- */

function getTargetFolder_() {
  if (DRIVE_FOLDER_ID && DRIVE_FOLDER_ID.trim()) {
    return DriveApp.getFolderById(DRIVE_FOLDER_ID.trim());
  }
  const matches = DriveApp.getFoldersByName(DEFAULT_FOLDER_NAME);
  if (matches.hasNext()) return matches.next();
  return DriveApp.createFolder(DEFAULT_FOLDER_NAME);
}

function pruneOldBackups_(folder, keepCount) {
  const backups = [];
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (/^moser-mix-and-make-backup-\d{4}-\d{2}-\d{2}\.json$/.test(file.getName())) {
      backups.push(file);
    }
  }
  // Sort newest filename first (YYYY-MM-DD sorts lexicographically)
  backups.sort(function (a, b) {
    return b.getName().localeCompare(a.getName());
  });
  for (let i = keepCount; i < backups.length; i++) {
    backups[i].setTrashed(true);
  }
}
