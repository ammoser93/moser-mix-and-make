# Moser Mix & Make

A Kindle e-reader-inspired household kitchen book for **recipes**, **kid-friendly weekly family menu picking & shopping lists**, **pantry & freezer inventory**, **interactive cooking frameworks**, and **no-AI recipe importing**.

Built as a fast, zero-build **HTML / CSS / JavaScript** Progressive Web App (PWA) hosted on **GitHub Pages** and backed by **Firebase** (Firestore + Google Sign-In).

---

## Quick Links

- [How Every Page Works](#how-every-page-works)
- [AI Recipe-to-JSON Prompt & Template](#ai-recipe-to-json-prompt--template)
- [Storybook Menu Art Workflow & Prompt](#storybook-menu-art-workflow--prompt)
- [Running Locally](#running-locally-with-real-firebase-login)
- [Deploying Updates](#deploying-updates-github-pages--pwa-cache)
- [Firebase Security & Editor Access](#firebase-security--editor-access)
- [Automated Weekly Google Drive Backups](#automated-weekly-google-drive-backups-google-apps-script)
- [Project Docs & File Map](#project-docs--file-map)

---

## Architecture & Everyday Ergonomics

- **Kindle E-Reader Theme:** Warm Paper (`#F6F2E9`), Sepia, and Night themes with `Literata` reading serif and `Inter` UI chrome. Tap **`Aa`** in the top-right toolbar at any time to adjust **Page Theme**, **Text Size** (`A−` / `Standard` / `A+`), and **Line Spacing** (`Compact` / `Standard` / `Relaxed`). Settings save locally per device.
- **Public Read-Only, Verified Admin Writes:** Anyone with the link (family, guests, tablets) can browse recipes, check off ingredients while cooking, and view the pantry without signing in. Signing in with an authorized Google account (`Sign in` in the top toolbar) unlocks full live-synced editing across every device.
- **Installable PWA:** Installable on phones and tablets via browser **Add to Home Screen** (or **Install App** inside the `Aa` popover). Uses a network-first Service Worker (`sw.js`) so updates appear automatically while keeping the app shell available offline.
- **Scroll Position Memory:** Leaving the **Recipes** or **Menu** list to view a recipe and returning via **Back** (or mobile swipe-back) restores your exact scroll position.

---

## How Every Page Works

### 1. Home (`#home`)

Your quiet e-reader table of contents and household snapshot:

- **Library List:** One-tap links to **Menu** (with live pick count), **Recipes** (live full-recipe count), **Lists** (admin-only, live grocery count), **Pantry & Freezer** (item count), **Frameworks**, **Recipe Importer**, **App Guide & README** (`#guide`), and **Admin** (shown when signed in as an Editor).
- **Quick Access Cards & 1-Tap AI Prompt Copy:** Highlights this week's picked meals, a quick recipe jump-in, a live count of pantry items currently running **Low** or **Out**, and a **`Copy AI Recipe Prompt`** button that copies the full [AI Recipe-to-JSON Prompt & Template](#ai-recipe-to-json-prompt--template) straight to your clipboard.

### 2. Menu & Ingredient List (`#menu`)

Designed for young kids (including non-readers) to help pick the family's meals for the week, paired with an automatic ingredient list:

- **Visual Meal Picker:** Displays every recipe or basic staple marked **`Show on Menu`** with its storybook watercolor illustration (`assets/menu/`) and compact title. Tap any card to pick or unpick it — picked meals play a celebratory burst animation and stamp a checkmark.
- **Filter Pills:** Narrow choices by **`All`**, **`Picked (N)`**, **`♥ Favorites (N)`**, **`Quick & Basics`** (simple everyday meals marked `Menu Only`), or any recipe tag (ordered by your **Admin → Master Tag Manager** order) — horizontally swipeable on mobile.
- **`+ Add Basic` Shortcut (Editors):** Quickly adds a simple household staple (e.g., *Grilled Cheese*, *Hot Dogs*, *Fish Sticks*) using the simplified `Menu Only` editor — no full step-by-step instructions required.
- **Slim Kid-Friendly Bar + Bottom Picks & Ingredient List:** While browsing, a compact single-line floating bar shows just the picked count and a **`View Picks & List ↓`** button so cards stay front and center for kids. Tapping it jumps smoothly to the bottom **This Week's Picks** panel (with removable chips, **Clear**, and the combined checkable **Ingredient List**).
  - **Live `#Pantry` Stock Links:** Any ingredient tagged with `#pantry` appears color-coded by live stock status (green = In Stock, amber = Low / Use Soon, rust = Out) and opens the interactive **Pantry Stock Pop-Up** when tapped.
  - **Synced Check-Offs, Copy & Reset:** Checked grocery items sync to Firebase (`weeklyMenu/current`). Use **Copy List** to paste clean plain text into a notes/grocery app, or **Clear** when starting a fresh week.

### 3. Recipes (`#recipes`, `#recipe/<id>`, `#recipe-new`, `#recipe-edit`)

Your full searchable household recipe book and distraction-free cooking view:

- **Browsing & Filtering (`#recipes`):**
  - Search live by title, subtitle, tag, or source.
  - **Collection Switcher:** Switch cleanly between **`Recipes`** (full recipes), **`Menu`** (all meals enabled on the Menu), and **`Basics`** (simplified `Menu Only` staples).
  - **Composable Filters:** Combine **`♥ Favorites`**, the **`Source`** dropdown (with live counts + `No Source`), tag pills (following **Master Tag Manager** order; single-row horizontal swipe on mobile), and **Sort** (**Name A–Z / Z–A**, **Newest**, **Oldest**, or **Recently Updated**). An active filter summary bar shows match counts with 1-tap chip removal and **`Clear all`**.
  - **Favorites (`♥`):** Authorized editors can 1-tap the heart icon on any recipe row or recipe detail header to mark/unmark favorites (read-only viewers see a filled heart indicator). Each recipe row also shows subtle italic source attribution alongside tags and time.
- **Distraction-Free Cooking View (`#recipe/<id>`):**
  - Shows the dish illustration or custom photo, prep/cook/yield metadata, tags, source attribution, and notes.
  - Tap any ingredient or step to check it off locally while cooking.
  - **Keep Screen Awake:** Uses the browser Screen Wake Lock API so your phone/tablet screen won't dim mid-recipe.
  - **Share Icon:** Next to the recipe title — opens the native share sheet on mobile PWA, or copies the direct `#recipe/<id>` link on desktop.
  - **Cook Log (`cookLog[]`):** Dated kitchen journal at the bottom of every recipe (expanded automatically when entries exist) for logging ingredient swaps, refined-sugar-free experiments, and baking tweaks over time — with add, edit, and delete right on the recipe page.
  - **Open in Calculator →:** Appears automatically on recipes linked to the Sourdough Baker's Calculator.
- **Recipe Editor (`#recipe-new`, `#recipe-edit`):**
  - **Duplicate Detection:** Live warnings as you type if an exact or very similar recipe title already exists, plus overwrite protection (auto-generating `-2`, `-3` slugs when needed).
  - **`Show on Menu` & `Menu Only`:** Checking **`Show on Menu`** reveals a compact **`Menu Only`** option for quick staples, collapsing the form down to Title, Tags, Photo, and Ingredients.
  - **Tag-Chip & Source Autocomplete:** Pick from master tags (`settings/tags`) or type a new tag on the fly, and pick from existing recipe sources (or type a brand-new source) in the **Source Name** field.
  - **`@Recipe` & `#Pantry` Linking:** Type `@` inside **Ingredients**, **Instructions**, **Notes**, or **Cook Log** entries to link another recipe (`@[Title](recipe-id)`), or type `#` to link a **Pantry & Freezer** item (`#[Name](pantry-id)`). Recipe links open the linked recipe (`↗`); pantry links are color-coded by live stock status and open an interactive **Pantry Stock Pop-Up** where you can check or adjust stock (and jump to a pantry item's linked recipe, e.g. *Taco Seasoning*). Both strip cleanly to plain text when copying the Menu Ingredient List.
  - **Unified Photo / Artwork Preview:** Shows the active dish picture whether it comes from a custom uploaded/URL `imageUrl` or built-in storybook art (`Built-in Artwork` badge from `MENU_IMAGES`). Uploaded photos are automatically compressed in-browser with a 700 KB image / 950 KB Firestore document size guard.
  - **Unsaved-Changes Protection:** Prompts before accidentally navigating away or closing the tab with unsaved edits, and pauses background Firestore re-renders while you are typing.

### 4. Pantry & Freezer (`#pantry`) & Shopping Lists (`#lists`)

- **Shopping & Household Lists (`#lists`, Admin Read & Write Only):**
  - Simplified AnyList-style flat checklist starting with **`Grocery`** plus **`+ New List`** (Costco, Target, Hardware, etc.), synced live via private Firestore `lists/{listId}` rules (`allow read, write: if isAdmin()`).
  - Type anything into the quick-add bar (with live autocomplete from that list's **`★ Favorites`** and **`Recent`** items), star household staples for 1-tap re-adding, tap **`✎`** on any row to add an optional note/qty, drag the **`⠿`** handle on mobile or desktop to reorder manually (or sort **`A–Z`** / **`Newest`**), and cross items off into a collapsible **`Checked`** section with **`Clear Checked`**.
  - **1-Tap Add from Recipes, Menu & Pantry:** Use **`+ Add to List`** on `#recipe/<id>` (multi-select sheet that pre-unchecks `#pantry` In Stock items), **`Send to Grocery`** on the Menu Ingredient List, or **`+ List`** on Pantry `Low` / `Out` items and the Stock Pop-Up (automatically showing **`✓ On List`** once added).

**Pantry & Freezer (`#pantry`):** Tracks everything stocked across your kitchen so weekly meal planning and grocery shopping stay accurate:

- **Locations:** Organized by **`Pantry`**, **`Freezer`**, **`Fridge`**, **`Spices`**, and **`FD`** (Freeze-Dried), with live search across all items.
- **Quick Filters:** Filter instantly by **`Use Soon`**, **`To Make`**, or **`Low / Out`**.
- **Fast Kitchen Controls (Editors):**
  - **`− / +` Quantity Steppers** to bump counts with one tap.
  - **Automatic Stock Status:** Status updates automatically from quantity (**`0` = Out**, **`<= 1` = Low**, **`> 1` = In Stock**), keeping Pantry rows, the Stock Pop-Up, and `#pantry` recipe link colors always in sync.
  - **1-Tap Flags:** Toggle **`Use Soon`** (highlights ingredients to prioritize in this week's menu) and **`To Make`** (restock reminder for homemade staples like broth, mixes, or bread).
  - **Inline Editor, Linked Recipe & JSON Import:** Add, edit, or delete items inline, optionally link a Pantry item to its homemade recipe (e.g., *Taco Seasoning* → *Taco Seasoning* recipe, surfacing a **`View Recipe →`** button inside the Stock Pop-Up and a tappable stock chip on the recipe page), or bulk-import pantry items from a JSON file.

### 5. Cooking Frameworks (`#frameworks`, `#framework/sourdough`, `#framework/chili`)

Interactive kitchen calculators built in the same Kindle e-reader theme:

- **Sourdough Baker's Calculator (`#framework/sourdough`):**
  - Multi-flour auto-balancing to 100%, bidirectional percentage (`%`) and gram (`g`) editing, starter/water/salt/honey defaults (`100% / 60% / 2% / 10% / 5%`), custom inclusions, editable total dough weight, `×½` / `×2` quick scaling, **Reset**, and **Copy Summary**.
  - **Recipe ↔ Calculator Linking:** Linked sourdough recipes (`framework.type === "sourdough"`) appear in the Linked Recipe selector. Pin your go-to loaf with the **1-tap Default Star (`★`)** so it opens first automatically (`settings/frameworks`). Use **Log This Batch** to save a dated, readable summary of your current dough weights/ratios directly into the recipe's Cook Log, **Update Recipe** to sync calculator ratios back to the recipe (preserving custom yields and syncing Notes both ways), or **Save as New Recipe** for variations. While linked to Sourdough, Ingredients are locked read-only in the Recipe Editor so everything stays in sync.
- **Chili Batch Scaler (`#framework/chili`):**
  - Standalone read-only batch scaler from **1 to 6 lb** of meat, toggling between **Raw Ground Beef** vs. **Leftover Roast**, **Standard** vs. **Extra Thick**, and **Individual Spices** vs. **Pint-Jar Blend**, with live freezer-meat hints from your Pantry and **Copy Batch**.

### 6. Recipe Importer (`#import`)

Zero-AI, browser-only recipe importing in three modes:

1. **Web Bookmarklet (`Send to Mix & Make`):**
   - Drag the **`Send to Mix & Make`** button from the **Web Bookmarklet** tab to your browser's bookmarks bar once (or copy the snippet on mobile).
   - When viewing any recipe blog, click the bookmarklet. Because it runs directly inside the recipe website's own tab, it **100% bypasses CORS and Cloudflare blocks**, reads structured Schema.org JSON-LD (including WPRM ingredient groups), and opens `#import?data=...` with the full parsed recipe ready to review or save.
   - When running on `localhost`, a **Localhost / Live Site** switcher lets you generate a bookmarklet targeting either environment.
2. **Paste Recipe Text:**
   - Copy and paste plain text from any website, document, or note. The parser automatically extracts title, metadata, grouped ingredients, and instructions into a live preview with **Review in Editor**, **Save to Recipes**, and **Clear** actions.
3. **Import JSON (Paste or File Upload):**
   - Paste JSON straight from another AI chat (Markdown code fences are stripped automatically) **or** upload any Moser Mix & Make single recipe or batch bundle `.json` file.
   - **Smart Duplicate Handling:** Batch previews inspect your live Firestore library and let you choose per-row actions (**`Add New`**, **`Skip (Omit)`**, **`Save as New Copy`**, or **`Overwrite Existing`**), with exact title matches defaulting safely to `Skip`, clickable match badges that open the existing recipe in a new tab, and 1-click **`Include All New`** / **`Skip All Duplicates`** controls.

### 7. Admin (`#admin`)

Visible only when signed in with an email listed in Firestore's private `admins/{email}` collection:

- **Master Tag Manager:** Add new master tags, drag-and-drop (or tap `↑` / `↓` on mobile) to control the exact filter pill order on **Recipes** and **Menu**, rename or merge a tag across every recipe in one atomic batch, or delete unused tags from `settings/tags`.
- **Pantry Locations Manager:** Add, remove, drag-and-drop / `↑↓` reorder, or rename/merge Pantry location filter pills (`settings/pantryLocations`), synced live to `#pantry` and included in JSON backups.
- **Source Manager:** Lists every recipe `meta.sourceName` with its count, with **Rename / Merge** (updates all matching recipes in an atomic batch) and **Clear** actions for easy source consolidation.
- **Tag Pantry Items in Recipes (`#pantry` Helper):** Scans untagged ingredients in Menu recipes (or all recipes) for matching Pantry items, pre-checking strong matches so you can review and apply `#[Item](id)` tags in one batch.
- **Authorized Editors:** Add or remove Google email addresses allowed to edit the household database (with a self-lockout safeguard so you can't accidentally remove yourself).
- **Menu Reset:** One-click reset of all picked meals and checked grocery items.
- **Manual Backups & Restore:**
  - **Back Up Now:** Downloads a complete timestamped JSON snapshot (`recipes`, `pantry`, `settings`, `weeklyMenu`).
  - **Restore from Backup JSON:** Upload any manual or Google Drive backup JSON to merge-restore cleanly via atomic Firestore batches.

---

## AI Recipe-to-JSON Prompt & Template

When you develop or tweak a recipe in another AI chat (ChatGPT, Gemini, Claude, etc.), paste the prompt below at the end of that conversation to get clean, ready-to-import JSON. Then copy the AI's JSON response straight into **Import → Import JSON → Paste Recipe JSON** (no need to save a `.json` file first!).

```text
Convert the recipe we just built into a single valid JSON object (or a JSON array if there are multiple recipes) matching the exact Moser Mix & Make schema below. Return ONLY valid JSON so I can paste it straight into my app's JSON importer.

Rules:
- "id": lowercase kebab-case slug derived from the title (e.g. "slow-cooker-chicken-fajitas").
- "title": clean recipe title (no "Recipe:" prefix).
- "subtitle": optional 1-sentence short summary (or "").
- "tags": pick 1-3 matching tags ONLY from this household list when applicable:
  ["Entrees", "Sides", "Breakfast", "Bread & Dough", "Sourdough", "Dessert", "Mixes & Sauces", "Canning & Pickles", "Freezer-Friendly", "Validate"]
- "showOnMenu": true for meals/breakfasts/sides/snacks kids might pick on the Weekly Menu; false for spice mixes, sauces, or canning staples.
- "menuOnly": false for full recipes (only true for quick staples with no steps).
- "ingredientGroups": array of { "label": "", "items": ["..."] }. Use label "" for a single group, or named labels like "Marinade" / "Sauce" for multi-part recipes. Keep each ingredient as one clean plain-text string with amounts and notes.
- "instructionGroups": array of { "label": "", "steps": [{ "text": "..." }] }. Use label "" for main steps, or named labels like "Freezer Instructions" for extra sections. Optional "substeps": ["..."] may be added inside a step object if helpful.
- "notes": freeform tips, storage, or substitution notes (use "\n" for line breaks, or "").
- "meta": { "prepTime": "", "cookTime": "", "yield": "", "sourceName": "", "sourceUrl": "" } (leave unknown fields as "").
- "imageUrl": "" (leave blank unless a direct image URL was provided).
- "framework": null (unless explicitly linked to "sourdough" or "chili").

Exact JSON shape:
{
  "id": "example-recipe-slug",
  "title": "Example Recipe Title",
  "subtitle": "",
  "tags": ["Entrees"],
  "showOnMenu": true,
  "menuOnly": false,
  "ingredientGroups": [
    {
      "label": "",
      "items": [
        "1 lb chicken breast, diced",
        "1 Tbsp olive oil"
      ]
    }
  ],
  "instructionGroups": [
    {
      "label": "",
      "steps": [
        { "text": "Heat oil in a large skillet over medium-high heat." },
        {
          "text": "Cook until golden, then finish:",
          "substeps": [
            "Stir in seasoning",
            "Simmer 5 minutes until thickened"
          ]
        }
      ]
    }
  ],
  "notes": "",
  "meta": {
    "prepTime": "15 min",
    "cookTime": "25 min",
    "yield": "4 servings",
    "sourceName": "",
    "sourceUrl": ""
  },
  "imageUrl": "",
  "framework": null
}
```

---

## Storybook Menu Art Workflow & Prompt

All Weekly Menu cards use cohesive, lightweight (`600×400` JPEG, ~30 KB each) storybook gouache & watercolor illustrations stored right in `assets/menu/` — keeping Firestore documents and JSON backups tiny and fast.

### How Recipe Pictures Resolve Across the App

Every surface (**Weekly Menu**, **Recipe Detail hero**, and **Recipe Editor preview**) uses the same priority order via `window.MoserDishIcons.getMenuImageUrl(recipe)`:

1. **`recipe.imageUrl`** — if a recipe has an uploaded photo or external URL saved in Firestore, that image always wins.
2. **`MENU_IMAGES[recipe.id]`** — otherwise, if the recipe ID is registered in `js/dish-icons.js`, it displays the built-in storybook artwork from `assets/menu/<id>.jpg` (labeled **`Built-in Artwork`** in the Recipe Editor).
3. **Clean Plate Fallback** — any brand-new Weekly Menu item without a picture yet gracefully shows a minimal Kindle-styled plate, fork & knife SVG.

### Master Style Prompt (Copy & Paste)

When adding new meals to the Weekly Menu, you can generate matching illustrations in any image-capable AI (Gemini, ChatGPT, Antigravity, etc.). Attach **1–2 existing finished images** from `assets/menu/` as visual style references — **`assets/menu/waffles.jpg`** and **`assets/menu/peanut-butter-and-jelly.jpg`** work great — and use this exact Master Style Prompt:

```text
Match the exact illustration style, warm cream paper background (#F6F2E9), soft lighting, and 3:2 landscape framing of the attached reference images. Warm storybook gouache and watercolor food illustration on a completely flat, solid warm cream paper background (#F6F2E9), slight 3/4 overhead angle, cozy hand-painted children's cookbook aesthetic, soft subtle shadow beneath the dish, bold unmistakable food shapes for young kids who can't read yet (include obvious ingredient cues right beside or on top of the dish), absolutely no text, no letters, no watermark, no frame, no hands.
```

Then add a 1–2 sentence dish description right after the style prompt.

### Non-Reader Kids Visual Guidelines

Because young kids pick meals visually before they can read, follow these household conventions when describing a dish:

- **Show obvious ingredient cues** whenever the cooked dish alone could look generic (e.g., bright yellow ripe bananas beside *Banana Bread*, a fresh green zucchini beside *Zucchini Bread*, a tiny glass maple syrup jug beside *Maple Glaze Chicken*, a bright lemon wedge beside *Fish Sticks*).
- **Differentiate similar dishes by vessel & color:**
  - *Sourdough versions* (pancakes, pizza) include a small glass Mason jar of bubbly sourdough starter tucked neatly beside the dish.
  - *Dinner pizzas* are plain cheese on distinct surfaces (metal pan, cast-iron skillet, wooden peel, ceramic plate); *Breakfast Pizza* clearly shows scrambled eggs, sausage crumbles, and white gravy.
  - *Sweet potatoes* use rich bright-orange color so kids immediately tell them apart from white potato wedges or fries.
- **Strictly zero text, letters, numbers, or labels** anywhere in the artwork.

### Step-by-Step: Adding New Menu Art to the Repo

1. **Find the recipe's exact ID:** Open the recipe in the app and look at the URL hash (`#recipe/<recipe-id>`), e.g., `chicken-fajitas` or `basic-sloppy-joes`.
2. **Generate the image** in `3:2` landscape using the **Master Style Prompt** + reference images above, and save it as `<recipe-id>.jpg`.
3. **Center-crop & compress to `600×400` JPEG (quality ~82, ~25–45 KB)** and place it in `assets/menu/<recipe-id>.jpg`.
   - *Tip:* If you're working in Antigravity, you can simply drop raw `.jpg`/`.png`/`.jfif` images named `<recipe-id>` into `import/menu-art-incoming/` (or a Google Drive folder) and ask the agent to compress and wire them in automatically.
4. **Register the ID in `js/dish-icons.js`:** Add an alphabetical entry to `MENU_IMAGES`:
   ```js
   "chicken-fajitas": "assets/menu/chicken-fajitas.jpg",
   ```
5. **Bump the Service Worker cache** in `sw.js` (`CACHE_NAME = "moser-mix-and-make-vXX"`) so phones and tablets pick up the updated `dish-icons.js` right away.
6. **Commit & push** to `main`.

---

## Running Locally (With Real Firebase Login)

Firebase Google Sign-In requires `http://localhost` (it will not run on `file://`).

1. Double-click **`serve.cmd`** (or run `.\scripts\serve.ps1` in PowerShell) from the project root (`C:\Projects\moser-mix-and-make`).
2. This launches a zero-dependency local server at **`http://localhost:8080`** and opens it in your browser.
3. Because `localhost` is authorized by Firebase Auth by default, you can sign in with Google and test live Firestore reads/writes locally before pushing.

---

## Deploying Updates (GitHub Pages & PWA Cache)

This repository uses **GitHub Pages direct branch deploy** from `main` (zero `.github/workflows/*.yml` CI/CD pipelines needed).

1. **Bump `CACHE_NAME` in `sw.js` and `version` / `updatedAt` in `js/version.js`** whenever you modify any cached `.js`, `.css`, `.html`, or `README.md` file so installed PWAs refresh cleanly on next open (or when tapping **`Update`** in the footer).
2. **Syntax-check modified JS** if desired (`node --check js/app.js`).
3. **Commit & push to `main`:**
   ```bash
   git add -A
   git commit -m "Describe your update"
   git push origin main
   ```
4. GitHub Pages automatically publishes within ~30–60 seconds and regenerates `version.json` (linking the footer version pill to the exact commit). On phones, tap **`Update`** in the quiet footer at any time for an offline-safe cache-busting refresh.

---

## Firebase Security & Editor Access

- **Public GitHub Repo Rule:** Never commit personal email addresses, private API secrets, or private Google Drive folder IDs into tracked files. (`import/` is gitignored for local staging and backup files.)
- **Firestore Security Rules (`firebase/firestore.rules`):**
  - `recipes`, `pantry`, `settings`, and `weeklyMenu` are **public read-only**.
  - All writes require an authenticated, email-verified Google user whose lowercase email exists as a document in the private `admins/{email}` collection.
  - The `admins` collection is readable/writable only by existing admins (never publicly readable).
- **Managing Editors:** Once signed in as an existing admin, add or remove authorized household Google emails directly on the **Admin (`#admin`)** page — no Firebase Console trip required.

---

## Automated Weekly Google Drive Backups (Google Apps Script)

Because `recipes`, `pantry`, `settings`, and `weeklyMenu` are public read-only in Firestore, backups run natively in Google's cloud via **Google Apps Script** — zero GitHub Secrets, zero OAuth tokens in the repo, and no PC needed.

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

---

## Project Docs & File Map

### Reference Docs

- [`docs/TODO.md`](./docs/TODO.md) — Living feature roadmap and completion checklist
- [`docs/design.md`](./docs/design.md) — Kindle e-reader design system, tokens, and ergonomics spec
- [`docs/schema.md`](./docs/schema.md) — Firestore data model and mass-update workflow
- [`scripts/google-drive-backup.gs`](./scripts/google-drive-backup.gs) — Automated weekly Google Drive backup script

### Key Files & Folders

- `index.html` — App shell, top/mobile navigation, `Aa` display popover, and Google Sign-In modal
- `css/tokens.css` & `css/styles.css` — Theme variables (`paper`, `sepia`, `night`) and component styles
- `js/app.js` — Hash router, Home, Weekly Menu & Shopping List, Recipes list & detail views, Wake Lock, scroll memory
- `js/db.js` & `js/firebase-config.js` — Firestore subscriptions, writes, favorites, admin management, backup/restore
- `js/dish-icons.js` — `MENU_IMAGES` illustration registry (`assets/menu/`) + clean plate fallback SVG
- `js/recipe-mentions.js` — `@recipe` autocomplete picker and clickable inline cross-recipe link renderer
- `js/recipe-form.js` — Add/Edit Recipe editor, `Menu Only` mode, tag-chip picker, duplicate & size guards
- `js/pantry.js` — Pantry & Freezer inventory view, steppers, flags, inline editor, JSON import
- `js/frameworks.js` — Sourdough Baker's Calculator & Chili Batch Scaler
- `js/importer.js` — Web Bookmarklet generator, Paste Text parser, and Single/Batch JSON importer
- `js/admin.js` — Master Tag Manager, Authorized Editors, Weekly Menu Reset, Backup & Restore
- `js/guide.js` — In-app Kindle-styled reader (`#guide`) that renders this `README.md` live
- `assets/icons/` & `assets/menu/` — PWA app icons and compressed `600×400` storybook JPEGs for Weekly Menu & Recipe views
- `docs/` — Project roadmap (`TODO.md`), design system (`design.md`), and Firestore schema (`schema.md`)
- `firebase/` — Security rules (`firestore.rules`, `storage.rules`) referenced by `firebase.json`
- `scripts/` — Local dev server (`serve.ps1`) and automated Drive backup script (`google-drive-backup.gs`)
- `sw.js`, `manifest.webmanifest`, `serve.cmd` — PWA offline cache, install manifest, and 1-click Windows dev launcher
