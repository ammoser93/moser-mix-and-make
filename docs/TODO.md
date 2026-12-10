# Moser Mix & Make — Features & To-Do List

> A living roadmap for **Moser Mix & Make** (`moser-mix-and-make`), a Kindle e-reader-inspired household kitchen app for recipes, weekly family menu picking, pantry/freezer tracking, and interactive cooking frameworks.  
> **Stack:** HTML, CSS, JavaScript (frontend) + Firebase (database, auth & storage).

---

## Feature 1: Project Setup
- [x] **Come up with a repo name** — `moser-mix-and-make` *(Display: Moser Mix & Make)*
- [x] **Create the project folder / Git repo** — `C:\Projects\moser-mix-and-make`
- [x] **Add `TODO.md` and `design.md` to the repo root**

## Feature 2: Kindle E-Reader Theme & Starter Shell
- [x] **Draft `design.md`** defining the Kindle e-reader aesthetic (Paper/Sepia/Night palettes, `Literata` + `Inter` typography, `Aa` display settings, custom `M` monogram icon, and kitchen ergonomics)
- [x] **Build navigation & multi-page layout prototype** (HTML/CSS/JS)
- [x] **Refine e-reader shell** — Home view, fixed `Aa` text size scaling, `M` monogram icon, and Weekly Menu preview
- [x] **Final theme sign-off** *(v0.2 recorded in `design.md`)*

## Feature 3: Recipe Format & Google Drive Reference
- [x] **Pull and review existing recipes from Google Drive** — inspected template + 6 sample recipes across 30 root `"Recipe: ..."` docs
- [x] **Finalize the household recipe format / data schema** — documented in `schema.md` (`tags[]`, `showOnMenu`, `ingredientGroups`, `instructionGroups` with sub-steps, optional `meta`, `framework` link, `settings/tags`)

## Feature 4: Firebase Backend & Household Security
- [x] **Create Firebase project (`moser-mix-and-make`)** with Firestore and Google Sign-In enabled
- [x] **Finalize simplified Security Rules** (`firestore.rules` & `storage.rules`: public read-only, verified Google `admins/{email}` write access, zero personal emails in Git)
- [x] **Wire up Firebase SDK and JS data layer** (`js/firebase-config.js`, `js/db.js`, Google-only sign-in modal & live public-read / admin-write Firestore sync)
- [x] **Verify live sign-in & sync + local dev server (`serve.cmd`)**

## Feature 5: Recipe Book
- [x] **Recipe library view** (browse, search, sort by name/date added/recently updated, filter by tags — live from Firestore)
- [x] **Distraction-free cooking / reading view** (checkable ingredients/steps, Screen Wake Lock toggle, Edit button for admins, dish photo header, linked Calculator button)
- [x] **Add & edit recipe forms** (`js/recipe-form.js`) with sticky Save/Cancel bar, **tag-chip autocomplete input**, photo upload/compression, grouped ingredients & instructions, nested sub-steps, optional linked framework, and safe bottom Delete button
- [x] **Export, parse, & import all 30 root `"Recipe: ..."` Google Drive docs** into Firebase

## Feature 6: Weekly Family Menu & Shopping List
- [x] **Kid-friendly visual Menu page** showing `showOnMenu: true` recipes with photos/illustrations and celebratory pick animation
- [x] **Shared weekly pick & grocery check-off state synced to Firebase** (`weeklyMenu/current`)
- [x] **Auto-generated combined Weekly Ingredient List** with **Pantry/Freezer cross-check badges** (`In Pantry`, `Use Soon`, `Out`), **Copy List**, and **Clear / Reset Week**

## Feature 7: Pantry & Freezer Inventory
- [x] **Pantry & Freezer view** (`js/pantry.js`) organized by location (`Pantry`, `Freezer`, `Fridge`, `Spices`) with search and quick filters (`Use Soon`, `To Make`, `Low / Out`)
- [x] **Quick `− / +` quantity steppers**, 1-tap **Use Soon** & **To Make** toggles, status cycling, and full **Add / Edit / Delete** inline editor synced to Firebase
- [x] **Exported 89 starter items from `2 - Pantry` Google Sheet** into `import/pantry-import.json` + 1-click **Import JSON** button on Pantry page
- [x] **Imported starting Pantry & Freezer list into Firebase** — Feature 7 complete!

## Feature 8: Interactive Cooking Frameworks
- [x] **Frameworks hub & extensible registry** (`js/frameworks.js`) in the shared Kindle e-reader theme
- [x] **Sourdough Baker's Calculator** (`#framework/sourdough`) — ported from `SourdoughBakingCalculator` (multi-flour auto-balancing to 100%, bidirectional `%`/`g` editing, inclusions, editable total weight, `×½`/`×2`, copy summary)
- [x] **Chili Batch Scaler** (`#framework/chili`) — ported from `chili_batch_scaler.html` (1–6 lb meat slider, Raw Ground Beef vs. Leftover Roast, Extra Thick vs. Standard, Pint-Jar Blend vs. Individual Spices, live freezer-meat hint, copy batch) + generated `import/whole-food-chili-recipe.json`
- [x] **Recipe ↔ Framework linking** — link any recipe to a framework, launch straight into the calculator from the recipe (`Open in Calculator →`), or load/save starting values inside the calculator

## Feature 9: No-AI Recipe Importer (Bookmarklet, Text & JSON)
- [x] **1-Click Browser Bookmarklet ("Send to Mix & Make")** (`js/importer.js`) — runs inside any recipe website's own tab (bypassing CORS & Cloudflare), extracts Schema.org JSON-LD + WPRM groups, and opens `#import` with the full recipe preview ready to review or save
- [x] **Plain-text recipe parser** (`js/importer.js`) — paste any recipe text, preview extracted ingredients & steps, open directly in the Recipe Editor, or save straight to Firebase
- [x] **Single & batch JSON file importer** — preview Moser Mix & Make recipe JSON bundles before importing (removed duplicate Import JSON button from Recipes page)
- [x] *(Dropped web-side photo OCR & CORS-proxy URL fetching; handwritten recipe cards handled directly via agent chat + bulk scanning workflow ideas documented in review report)*

## Feature 10: Admin Page
- [x] **Admin page** (`#admin`, `js/admin.js`) restricted to authorized editors in `admins/{email}`
- [x] **Master Tag Manager** — add, rename/merge (atomic batch across all recipes), and delete tags in `settings/tags`
- [x] **Authorized Editors Manager** — add/remove authorized Google emails in `admins/{email}` with self-lockout safeguard
- [x] **Weekly Menu Reset** button

## Feature 11: Backups & Restore
- [x] **Back Up Now (Download JSON)** — 1-click full Firestore snapshot download (`recipes`, `pantry`, `settings`, `weeklyMenu`) on the Admin page
- [x] **Restore from Backup JSON** — upload any snapshot to merge-restore cleanly via atomic batches
- [x] **Automated periodic Google Drive backup script** — [`scripts/google-drive-backup.gs`](../scripts/google-drive-backup.gs) (Google Apps Script using public Firestore REST API, keeps latest 4 weekly snapshots, documented in [`README.md`](../README.md))
- [x] **Activate weekly trigger in `script.google.com`** *(pasted `scripts/google-drive-backup.gs`, ran test backup, and enabled Sunday 11pm–midnight weekly trigger)*

## Feature 12: Polish & Household Deployment
- [x] **PWA installability** — `manifest.webmanifest`, PNG icons, service worker (`sw.js`), mobile safe-area insets, dynamic status-bar color, live GitHub Pages deploy timestamp in footer
- [x] **Tested on both phones** *(additional tablet/device testing ongoing as you use it)*

## Feature 13: Follow Up
- [x] **Menu dish icons** — 16 kid-friendly Kindle SVG icons (`js/dish-icons.js`) with smart auto-matching and visual Recipe Editor picker *(easy to add more later once all recipes are in)*
- [x] **Duplicate checker & editor validation** — live similar/duplicate recipe warnings in Recipe Editor & Importer, same-ID overwrite guard (`-2`, `-3`), photo/1 MB Firestore size guard, and unsaved-changes leave confirmation
- [x] **Importing Recipes needs more** — Batch Import Preview shows per-row action (`Add New` / `Skip` / `Save as New Copy` / `Overwrite Existing`), Include checkboxes, `Skip All Duplicates`, and clickable match badges; Single Preview shows explicit action on save
- [ ] **Go through confidence scores and validate recipes** - mark key recipes with validate and confirm correctness
- [x] **Favorite recipes** — Admin-only 1-tap heart (`♥`) toggle on both Recipes list and Recipe detail view, persisted to Firestore (`favorite`)
- [x] **Share icon** — subtle share icon next to recipe title (`navigator.share` on mobile PWA, copy-link fallback on desktop) *(built & desktop verified — pending mobile PWA test after push)*
- [x] **Back to recipes page location** — remembers and restores scroll position on Recipes and Weekly Menu across Back to Recipes, browser Back, and mobile swipe
- [x] **Chili & Sourdough Framework sync** — Sourdough locks Ingredients in the Recipe Editor (with direct `Open in Calculator →` link), syncs Notes cleanly both ways, protects custom Yield, and adds a 1-tap `★` Default recipe pin (`settings/frameworks`); Chili Batch Scaler made standalone/read-only (recipe link removed) while rethinking unified recipe scaling in Feature 14

## Feature 14: Future Cooking Frameworks
- [ ] **Finalize the Chili Framework** — revisit Chili Batch Scaler once the unified recipe/scaling approach is decided (currently standalone/read-only)
- [ ] **Universal Scalable Recipes (Dynamic Batch Scaler)** — base recipe × scale factor + optional swap toggles living directly inside recipe data so recipes and scaling stay unified instead of maintaining separate hardcoded frameworks
- [ ] **Pizza Dough Batch Scaler** — pick number of pizzas (1–8), crust size (10"/12"/14"), and blend (`50/50 Fresh-Milled`, `100% AP`, or `Sourdough Discard`) to output exact gram weights & par-bake freezer notes
- [ ] **Pickle & Brine Ratio Calculator** — pick jar count/size (pints/quarts) + brine style (refrigerator dill, pickled red onions, cowboy candy) to calculate exact water, vinegar, salt, and sugar ratios
- [ ] **Pan / Sheet-Pan Roast & Soup Base Builder** — pick meat/veggie weight on hand to scale stock, aromatics, seasoning, and roasting time/temp
- [ ] **Bulk Spice Jar Refill Scaler** — pick jar size (`4 oz`, `8 oz`, `16 oz pint`) for Taco Seasoning, Rib Rub, Fajita Mix, or Chili Blend to scale exact cup/Tbsp amounts to fill the jar cleanly
- [ ] **Fresh-Milled Grain / Flour Converter** — convert volume cup recipes to gram weights + hydration adjustment for fresh-milled wheat berries

## Feature 15: Additional Filtering
- [x] **Filter by favorites** — 1-tap `♥ Favorites` toggle pill on both `#recipes` (combinable with scope, source, tag & search) and `#menu` (Menu)
- [x] **Filter by Source** — native Source dropdown with counts on `#recipes`, search-by-source support, subtle source attribution on recipe rows, Recipe Editor source autocomplete (`<datalist>` allowing existing or new sources), and Admin **Source Manager** (Rename/Merge & Clear in atomic batches) for manual source consolidation
- [x] **Filter by Menu & Basics + Pill Order & Kid-Friendly Menu Bar** — 3-way collection switcher on `#recipes` (`Recipes` · `Menu` · `Basics`), renamed `Weekly Menu` → `Menu` across the UI, Admin **Master Tag Manager** drag-and-drop / `↑↓` tag pill ordering synced to `#recipes` and `#menu`, slim kid-friendly `#menu` sticky count bar (`N meals picked` + `View Picks & List ↓`) with full picks & ingredient list at the bottom, mobile-first horizontal-scroll tag bars, and active filter summary bar with 1-tap `Clear all`

## Feature 16: Build the Weekly Menu (Data)
- [x] **Go through the list of recipes and start adding ones we want to the weekly menu** - manual *(71 meals on Weekly Menu: 40 full recipes + 31 Basics)*
- [x] **Establish unique storybook illustrations (`assets/menu/`)** — all 71/71 Weekly Menu illustrations generated, compressed (`2.1 MB` total), unified across Weekly Menu / Recipe Detail / Recipe Editor, and wired into `js/dish-icons.js`
- [x] **Basics (`Menu Only` meals)** — `Menu Only` simplified editor mode, `Quick & Basics` Weekly Menu filter, `+ Add Basic` button, exclusive `Show Menu Only` toggle on Recipes, and 29 household staples imported into Firebase

## Feature 17: Pantry (Data)
- [ ] **Go through the pantry list** - manual

## Feature 18: Recipes to find
- [ ] **Find these family recipes and add them to the database**:
    - chicken fajitas
    - mini corn dogs
    - warm deli sandwich rolls that Haley makes
    - breakfast sausages muffins
    - egg muffins

## Feature 19: Cook Log & Recipe Iteration Journal
- [x] **Cook Log on every recipe (`cookLog[]`)** — dated kitchen journal at the bottom of every recipe page (auto-expanded when entries exist; Date + Notes with add, inline edit, and delete synced to Firestore via `saveRecipeCookLog`, preserved across Recipe Editor edits)
- [x] **Log This Batch from Sourdough Calculator** — 1-tap `Log This Batch` in the Linked Recipe bar pre-fills a readable flour/hydration/starter/inclusions summary + date and saves straight into the linked recipe's Cook Log

## Feature 20: @Recipe Tagging & Cross-Linking
- [x] **Tag another recipe in the database (`@recipe`)** — typing `@` in Recipe Editor (Ingredients, Instructions, Notes) or Cook Log opens a live autocomplete picker inserting `@[Title](recipe-id)`; renders as clickable Kindle links (`↗`) on Recipe Detail, Cook Log, and Weekly Shopping List (stripping cleanly to plain text for Pantry cross-checks and Copy List)

## Feature 21: `#Pantry` Item Tagging & Interactive Stock Pop-Up
- [x] **Tag pantry items (`#pantry`)** — typing `#` in Recipe Editor (Ingredients, Instructions, Notes) or Cook Log opens a live autocomplete picker inserting `#[Name](pantry-id)` (parallel to `@recipe` tagging; removed automatic fuzzy matching on the Menu Ingredient List)
- [x] **Color-coded stock links & Interactive Stock Pop-Up** — `#pantry` links display color-coded stock status (`In Stock` green, `Low` / `Use Soon` amber, `Out` rust) and open a mobile bottom-sheet / desktop pop-up showing live quantity, location, flags, notes, quick Editor `− / +` & status controls, and `Open in Pantry →`
- [x] **Pantry ↔ Recipe bridge (e.g. Taco Seasoning)** — optional **Linked Recipe** selector on Pantry items so tapping `#Taco Seasoning` shows live stock *and* a 1-tap `View Recipe →` button, while the linked recipe page displays a tappable Pantry Stock chip and Pantry rows show a `Recipe ↗` link
- [x] **Admin `#pantry` Tagging Helper** — collapsible reviewable checklist on `#admin` to scan Menu recipes (or all recipes) for untagged pantry matches, pre-checking strong matches and applying selected `#[Item](id)` tags in one atomic batch
