# Moser Mix & Make — Remaining To-Do List

> A living roadmap for **Moser Mix & Make** (`moser-mix-and-make`), a Kindle e-reader-inspired household kitchen app for recipes, family menu picking, pantry/freezer tracking, and interactive cooking frameworks.  
> **Stack:** HTML, CSS, JavaScript (frontend) + Firebase (database, auth & storage).  
> *(Completed Features 1–12, 15–16, and 19–21 have been cleared from this list.)*

---

## Feature 13: Follow Up
- [ ] **Go through confidence scores and validate recipes** — mark key recipes with `Validate` and confirm correctness *(reports in `import/confidence scores/`)*

## Feature 14: Future Cooking Frameworks
- [ ] **Finalize the Chili Framework** — revisit Chili Batch Scaler once the unified recipe/scaling approach is decided (currently standalone/read-only)
- [ ] **Universal Scalable Recipes (Dynamic Batch Scaler)** — base recipe × scale factor + optional swap toggles living directly inside recipe data so recipes and scaling stay unified instead of maintaining separate hardcoded frameworks
- [ ] **Pizza Dough Batch Scaler** — pick number of pizzas (1–8), crust size (10"/12"/14"), and blend (`50/50 Fresh-Milled`, `100% AP`, or `Sourdough Discard`) to output exact gram weights & par-bake freezer notes
- [ ] **Pan / Sheet-Pan Roast & Soup Base Builder** — pick meat/veggie weight on hand to scale stock, aromatics, seasoning, and roasting time/temp

## Feature 17: Pantry (Data)
- [x] **Go through the pantry list** — manual review & cleanup (plus optional `#pantry` tagging via **Admin → `#pantry` Helper**)

## Feature 18: Recipes to Find
- [ ] **Find these family recipes and add them to the database:**
  - chicken fajitas
  - mini corn dogs
  - warm deli sandwich rolls that Haley makes
  - breakfast sausages muffins
  - egg muffins

## Feature 22: Shopping & Household Lists (`#lists` — AnyList-Style) *(Ready for Local Testing)*
- [x] **New `Lists` tab (`#lists`) synced live to Firebase (`lists/{listId}`, admin read/write only)** — flat AnyList-style checklist starting with **Grocery** + `+ New List` (Costco, Target, etc.), swapped into mobile bottom nav (`Import` stays on desktop top nav & Home)
- [x] **Fast item entry, per-list Favorites & Recents, flexible ordering** — single quick-add input with live suggestions, per-list `★ Favorites` & `Recent` 1-tap drawers, optional inline edit/notes, touch/mouse drag-to-reorder (`⠿` handle) + `A–Z` / `Newest` sorting, collapsible `Checked` section with `Clear Checked`, inline `+ New List` pill, and full JSON Backup & Restore support
- [x] **Add to List from Recipes, Menu, and Pantry** — Recipe Detail has `+ Add to List` bottom-sheet checklist (pre-unchecking `#pantry` In Stock items); Menu Ingredient List has `Send to Grocery`; Pantry Low/Out rows and Stock Pop-Up have `+ List` that flips to `✓ On List` / `✓ On Grocery List →` once added (name only, no qty coupling)
- [ ] **Publish updated `firebase/firestore.rules` in Firebase Console & test locally before pushing**
