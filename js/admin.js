/* ==========================================================================
   Moser Mix & Make — Features 10 & 11: Admin Page, Tag Manager,
   Authorized Editors, Weekly Menu Reset, Backup Now & Restore from JSON
   ========================================================================== */

(function () {
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeRegex(str) {
    return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function buildPantryTagSuggestions(recipes, pantry, { menuOnlyScope = true } = {}) {
    const validPantry = (pantry || [])
      .filter((p) => p && p.id && String(p.name || "").trim().length >= 3)
      .map((p) => ({
        id: String(p.id),
        name: String(p.name).trim(),
        location: p.location || "Pantry",
        wordCount: String(p.name).trim().split(/\s+/).length,
        re: new RegExp(`\\b${escapeRegex(String(p.name).trim())}\\b`, "i"),
      }))
      .sort((a, b) => b.name.length - a.name.length);

    if (!validPantry.length) return [];

    const suggestions = [];
    const targetRecipes = (recipes || [])
      .filter((r) => r && r.id && (!menuOnlyScope || r.showOnMenu !== false))
      .sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" }));

    for (const r of targetRecipes) {
      const groups = Array.isArray(r.ingredientGroups) ? r.ingredientGroups : [];
      groups.forEach((group, gi) => {
        const items = Array.isArray(group?.items) ? group.items : [];
        items.forEach((line, ii) => {
          const raw = String(line || "");
          if (!raw.trim() || raw.includes("#[") || raw.includes("@[")) return;

          for (const p of validPantry) {
            const m = p.re.exec(raw);
            if (!m) continue;
            const replaced = `${raw.slice(0, m.index)}#[${p.name}](${p.id})${raw.slice(m.index + m[0].length)}`;
            const isExactLine = raw.trim().toLowerCase() === p.name.toLowerCase();
            const strong = isExactLine || p.wordCount >= 2;
            suggestions.push({
              key: `${r.id}::${gi}::${ii}`,
              recipeId: r.id,
              recipeTitle: r.title || r.id,
              groupIdx: gi,
              itemIdx: ii,
              pantryId: p.id,
              pantryName: p.name,
              pantryLocation: p.location,
              before: raw,
              after: replaced,
              strong,
            });
            break;
          }
        });
      });
    }

    return suggestions;
  }

  let pantryTaggerScope = "menu";
  const openSections = new Set();

  function resetOpenSections() {
    openSections.clear();
  }

  function renderView({ canEdit, authUser, recipes, pantry, lists = [], masterTags, pantryLocations, admins, weeklyPicks }) {
    if (!canEdit) {
      return `
        <header class="page-head">
          <h1 class="page-title">Admin</h1>
          <p class="page-subtitle">Restricted to authorized household editors.</p>
        </header>
        <div class="callout-note">
          <strong>Editor Sign-In Required:</strong> Sign in with an authorized Google account listed in Firebase's <code>admins</code> collection to manage tags, editors, and backups.
          <div style="margin-top:0.85rem;">
            <button type="button" class="btn btn--primary" data-open-auth>Sign In</button>
          </div>
        </div>
      `;
    }

    const currentEmail = (authUser?.email || "").toLowerCase();
    const tagUsage = {};
    const sourceUsage = {};
    const locUsage = {};
    (recipes || []).forEach((r) => {
      (r.tags || []).forEach((t) => {
        tagUsage[t] = (tagUsage[t] || 0) + 1;
      });
      const src = String(r.meta?.sourceName || "").trim();
      if (src) sourceUsage[src] = (sourceUsage[src] || 0) + 1;
    });
    (pantry || []).forEach((p) => {
      const loc = String(p.location || "").trim();
      if (loc) locUsage[loc] = (locUsage[loc] || 0) + 1;
    });
    const activeLocs =
      Array.isArray(pantryLocations) && pantryLocations.length
        ? pantryLocations
        : ["Pantry", "Freezer", "Fridge", "Spices", "FD"];
    const managedLists =
      Array.isArray(lists) && lists.length
        ? lists
        : window.MoserLists
        ? window.MoserLists.ensureLists(lists)
        : [{ id: "grocery", name: "Grocery", order: 0, items: [] }];
    const sortedSources = Object.keys(sourceUsage).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" })
    );

    return `
      <header class="page-head">
        <h1 class="page-title">Admin</h1>
        <p class="page-subtitle">Manage master tags, recipe sources, authorized editors, menu state, and database backups.</p>
      </header>

      <!-- 1. Backup & Restore (Feature 11 Manual Parts) -->
      <details class="admin-section admin-collapsible" data-admin-section="backup" ${openSections.has("backup") ? "open" : ""}>
        <summary class="admin-collapsible__summary">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Backup &amp; Restore (JSON)</h2>
            <p class="eink-card__body" style="margin-top:0.2rem;">Download a complete snapshot of ${recipes.length} recipes, ${pantry.length} pantry items, tags, and menu picks — or restore from any previous backup file.</p>
          </div>
          <span class="admin-collapsible__right">
            <span class="tag">${recipes.length} recipes</span>
            <span class="admin-collapsible__chevron" aria-hidden="true">▸</span>
          </span>
        </summary>
        <div class="admin-collapsible__body">
          <div class="header-btn-group">
            <button type="button" class="btn btn--primary" id="admin-backup-btn">Back Up Now (Download JSON)</button>
            <label class="btn" style="cursor:pointer;">
              Restore from Backup JSON
              <input type="file" id="admin-restore-file" accept=".json,application/json" hidden />
            </label>
          </div>
          <p class="field-hint" id="admin-backup-status" style="margin-top:0.6rem;"></p>
        </div>
      </details>

      <!-- 2. Master Tag Manager -->
      <details class="admin-section admin-collapsible" data-admin-section="tags" ${openSections.has("tags") ? "open" : ""}>
        <summary class="admin-collapsible__summary">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Master Tag Manager</h2>
            <p class="eink-card__body" style="margin-top:0.2rem;">Drag tags (or tap ↑ / ↓ on mobile) to set the exact filter pill order on <strong>Recipes</strong> and <strong>Menu</strong>. Renaming updates <code>settings/tags</code> and every matching recipe in one batch.</p>
          </div>
          <span class="admin-collapsible__right">
            <span class="tag">${(masterTags || []).length} tag${(masterTags || []).length === 1 ? "" : "s"}</span>
            <span class="admin-collapsible__chevron" aria-hidden="true">▸</span>
          </span>
        </summary>
        <div class="admin-collapsible__body">
          <form id="admin-add-tag-form" class="photo-picker__controls" style="margin:0 0 0.85rem;">
            <input type="text" id="admin-new-tag-input" class="field-input" placeholder="New tag name (e.g. Grill, Slow Cooker)…" required />
            <button type="submit" class="btn btn--sm">Add Tag</button>
          </form>

          <ul class="admin-list" id="admin-tag-list">
            ${(masterTags || [])
              .map((t, idx, arr) => `
              <li class="admin-list__row admin-list__row--draggable" draggable="true" data-tag-index="${idx}" data-tag-name="${escapeHtml(t)}">
                <div class="admin-list__lead">
                  <span class="admin-drag-handle" title="Drag to reorder" aria-hidden="true">⠿</span>
                  <div>
                    <strong>${escapeHtml(t)}</strong>
                    <span class="field-hint" style="margin-left:0.45rem;">${tagUsage[t] || 0} recipe${tagUsage[t] === 1 ? "" : "s"}</span>
                  </div>
                </div>
                <div class="header-btn-group">
                  <span class="admin-order-btns">
                    <button type="button" class="btn btn--ghost btn--sm admin-order-btn" data-move-tag-up="${idx}" aria-label="Move ${escapeHtml(t)} up" title="Move up" ${idx === 0 ? "disabled" : ""}>↑</button>
                    <button type="button" class="btn btn--ghost btn--sm admin-order-btn" data-move-tag-down="${idx}" aria-label="Move ${escapeHtml(t)} down" title="Move down" ${idx === arr.length - 1 ? "disabled" : ""}>↓</button>
                  </span>
                  <button type="button" class="btn btn--ghost btn--sm" data-rename-tag="${escapeHtml(t)}">Rename / Merge</button>
                  <button type="button" class="btn btn--danger btn--sm" data-delete-tag="${escapeHtml(t)}">Delete</button>
                </div>
              </li>`)
              .join("")}
          </ul>
        </div>
      </details>

      <!-- 2a. Pantry Locations Manager -->
      <details class="admin-section admin-collapsible" data-admin-section="pantry-locations" ${openSections.has("pantry-locations") ? "open" : ""}>
        <summary class="admin-collapsible__summary">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Pantry Locations</h2>
            <p class="eink-card__body" style="margin-top:0.2rem;">Add, remove, or reorder the location filter pills on <strong>Pantry &amp; Freezer</strong> (drag or tap ↑ / ↓ on mobile). Rename to an existing location to merge items cleanly.</p>
          </div>
          <span class="admin-collapsible__right">
            <span class="tag">${activeLocs.length} location${activeLocs.length === 1 ? "" : "s"}</span>
            <span class="admin-collapsible__chevron" aria-hidden="true">▸</span>
          </span>
        </summary>
        <div class="admin-collapsible__body">
          <form id="admin-add-loc-form" class="photo-picker__controls" style="margin:0 0 0.85rem;">
            <input type="text" id="admin-new-loc-input" class="field-input" placeholder="Add location (e.g. Fridge, Spices, Cellar)…" required />
            <button type="submit" class="btn btn--sm">Add Location</button>
          </form>

          <ul class="admin-list" id="admin-loc-list">
            ${activeLocs
              .map((loc, idx, arr) => `
              <li class="admin-list__row admin-list__row--draggable" draggable="true" data-loc-index="${idx}" data-loc-name="${escapeHtml(loc)}">
                <div class="admin-list__lead">
                  <span class="admin-drag-handle" title="Drag to reorder" aria-hidden="true">⠿</span>
                  <div>
                    <strong>${escapeHtml(loc)}</strong>
                    <span class="field-hint" style="margin-left:0.45rem;">${locUsage[loc] || 0} item${locUsage[loc] === 1 ? "" : "s"}</span>
                  </div>
                </div>
                <div class="header-btn-group">
                  <span class="admin-order-btns">
                    <button type="button" class="btn btn--ghost btn--sm admin-order-btn" data-move-loc-up="${idx}" aria-label="Move ${escapeHtml(loc)} up" title="Move up" ${idx === 0 ? "disabled" : ""}>↑</button>
                    <button type="button" class="btn btn--ghost btn--sm admin-order-btn" data-move-loc-down="${idx}" aria-label="Move ${escapeHtml(loc)} down" title="Move down" ${idx === arr.length - 1 ? "disabled" : ""}>↓</button>
                  </span>
                  <button type="button" class="btn btn--ghost btn--sm" data-rename-loc="${escapeHtml(loc)}">Rename / Merge</button>
                  <button type="button" class="btn btn--danger btn--sm" data-delete-loc="${escapeHtml(loc)}" ${arr.length <= 1 ? "disabled" : ""}>Remove</button>
                </div>
              </li>`)
              .join("")}
          </ul>
        </div>
      </details>

      <!-- 2a2. Household Lists Manager -->
      <details class="admin-section admin-collapsible" data-admin-section="lists" ${openSections.has("lists") ? "open" : ""}>
        <summary class="admin-collapsible__summary">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Lists Manager</h2>
            <p class="eink-card__body" style="margin-top:0.2rem;">Rename, delete, or reorder your household lists on the <strong>Lists</strong> tab (drag or tap ↑ / ↓ on mobile).</p>
          </div>
          <span class="admin-collapsible__right">
            <span class="tag">${managedLists.length} list${managedLists.length === 1 ? "" : "s"}</span>
            <span class="admin-collapsible__chevron" aria-hidden="true">▸</span>
          </span>
        </summary>
        <div class="admin-collapsible__body">
          <ul class="admin-list" id="admin-lists-list">
            ${managedLists
              .map((l, idx, arr) => {
                const activeCount = (l.items || []).filter((it) => !it.checked).length;
                return `
              <li class="admin-list__row admin-list__row--draggable" draggable="true" data-mlist-index="${idx}" data-mlist-id="${escapeHtml(l.id)}">
                <div class="admin-list__lead">
                  <span class="admin-drag-handle" title="Drag to reorder" aria-hidden="true">⠿</span>
                  <div>
                    <strong>${escapeHtml(l.name)}</strong>
                    <span class="field-hint" style="margin-left:0.45rem;">${activeCount} item${activeCount === 1 ? "" : "s"}</span>
                  </div>
                </div>
                <div class="header-btn-group">
                  <span class="admin-order-btns">
                    <button type="button" class="btn btn--ghost btn--sm admin-order-btn" data-move-mlist-up="${idx}" aria-label="Move ${escapeHtml(l.name)} up" title="Move up" ${idx === 0 ? "disabled" : ""}>↑</button>
                    <button type="button" class="btn btn--ghost btn--sm admin-order-btn" data-move-mlist-down="${idx}" aria-label="Move ${escapeHtml(l.name)} down" title="Move down" ${idx === arr.length - 1 ? "disabled" : ""}>↓</button>
                  </span>
                  <button type="button" class="btn btn--ghost btn--sm" data-rename-mlist="${escapeHtml(l.id)}">Rename</button>
                  <button type="button" class="btn btn--danger btn--sm" data-delete-mlist="${escapeHtml(l.id)}" ${arr.length <= 1 ? "disabled" : ""}>Delete</button>
                </div>
              </li>`;
              })
              .join("")}
          </ul>
        </div>
      </details>

      <!-- 2b. Source Manager -->
      <details class="admin-section admin-collapsible" data-admin-section="sources" ${openSections.has("sources") ? "open" : ""}>
        <summary class="admin-collapsible__summary">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Source Manager</h2>
            <p class="eink-card__body" style="margin-top:0.2rem;">Consolidate or rename recipe sources across your collection. Renaming a source to an existing name merges them across all matching recipes in one batch.</p>
          </div>
          <span class="admin-collapsible__right">
            <span class="tag">${sortedSources.length} source${sortedSources.length === 1 ? "" : "s"}</span>
            <span class="admin-collapsible__chevron" aria-hidden="true">▸</span>
          </span>
        </summary>
        <div class="admin-collapsible__body">
          ${
            sortedSources.length
              ? `<ul class="admin-list">
                  ${sortedSources
                    .map(
                      (src) => `
                    <li class="admin-list__row">
                      <div>
                        <strong>${escapeHtml(src)}</strong>
                        <span class="field-hint" style="margin-left:0.45rem;">${sourceUsage[src]} recipe${sourceUsage[src] === 1 ? "" : "s"}</span>
                      </div>
                      <div class="header-btn-group">
                        <button type="button" class="btn btn--ghost btn--sm" data-rename-source="${escapeHtml(src)}">Rename / Merge</button>
                        <button type="button" class="btn btn--danger btn--sm" data-clear-source="${escapeHtml(src)}">Clear</button>
                      </div>
                    </li>`
                    )
                    .join("")}
                </ul>`
              : `<p class="field-hint">No recipe sources recorded yet.</p>`
          }
        </div>
      </details>

      <!-- 2c. Pantry Tag Backfill Helper (Feature 21) -->
      ${(() => {
        const suggestions = buildPantryTagSuggestions(recipes, pantry, {
          menuOnlyScope: pantryTaggerScope === "menu",
        });
        const strongCount = suggestions.filter((s) => s.strong).length;
        return `
      <details class="admin-section admin-collapsible" id="admin-pantry-tagger" data-admin-section="pantry-tagger" ${openSections.has("pantry-tagger") ? "open" : ""}>
        <summary class="admin-collapsible__summary">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Tag Pantry Items in Recipes (<code>#pantry</code> Helper)</h2>
            <p class="eink-card__body" style="margin-top:0.2rem;">Scan untagged ingredients for matching Pantry items, uncheck any false positives, and apply <code>#[Item](id)</code> tags in one batch.</p>
          </div>
          <span class="admin-collapsible__right">
            <span class="tag" data-tagger-count>${suggestions.length} match${suggestions.length === 1 ? "" : "es"}</span>
            <span class="admin-collapsible__chevron" aria-hidden="true">▸</span>
          </span>
        </summary>

        <div class="admin-collapsible__body">
          <div class="admin-tagger__controls">
            <div class="scope-seg" role="group" aria-label="Scan scope">
              <button type="button" class="scope-seg__btn ${pantryTaggerScope === "menu" ? "is-active" : ""}" data-tagger-scope="menu">Menu Recipes</button>
              <button type="button" class="scope-seg__btn ${pantryTaggerScope === "all" ? "is-active" : ""}" data-tagger-scope="all">All Recipes</button>
            </div>
            ${
              suggestions.length
                ? `<div class="header-btn-group">
                     <button type="button" class="btn btn--ghost btn--sm" id="tagger-select-strong">Strong (${strongCount})</button>
                     <button type="button" class="btn btn--ghost btn--sm" id="tagger-select-all">All</button>
                     <button type="button" class="btn btn--ghost btn--sm" id="tagger-select-none">None</button>
                     <button type="button" class="btn btn--primary btn--sm" id="tagger-apply-btn">Apply Selected (${strongCount})</button>
                   </div>`
                : ""
            }
          </div>

          ${
            suggestions.length
              ? `<ul class="admin-list admin-tagger__list" id="admin-tagger-list">
                  ${suggestions
                    .map(
                      (s) => `
                    <li class="admin-tagger__row">
                      <label class="admin-tagger__label">
                        <input type="checkbox" class="admin-tagger__cb" data-tagger-key="${escapeHtml(s.key)}" data-tagger-strong="${s.strong ? "1" : "0"}" ${s.strong ? "checked" : ""} />
                        <div class="admin-tagger__text">
                          <div class="admin-tagger__head">
                            <strong>${escapeHtml(s.recipeTitle)}</strong>
                            <span class="tag">${escapeHtml(s.pantryLocation)}</span>
                            ${s.strong ? `<span class="tag">Strong</span>` : `<span class="field-hint">Review</span>`}
                          </div>
                          <div class="admin-tagger__diff">
                            <span class="admin-tagger__before">${escapeHtml(s.before)}</span>
                            <span aria-hidden="true">→</span>
                            <span class="admin-tagger__after">${escapeHtml(s.after)}</span>
                          </div>
                        </div>
                      </label>
                    </li>`
                    )
                    .join("")}
                </ul>`
              : `<p class="field-hint" style="margin-top:0.75rem;">No untagged pantry matches found in ${pantryTaggerScope === "menu" ? "Menu recipes" : "all recipes"}.</p>`
          }
        </div>
      </details>`;
      })()}

      <!-- 3. Authorized Editors (admins/{email}) -->
      <details class="admin-section admin-collapsible" data-admin-section="editors" ${openSections.has("editors") ? "open" : ""}>
        <summary class="admin-collapsible__summary">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Authorized Editors</h2>
            <p class="eink-card__body" style="margin-top:0.2rem;">Google accounts listed here have full edit access (enforced by <code>firestore.rules</code>). Everyone else stays read-only.</p>
          </div>
          <span class="admin-collapsible__right">
            <span class="tag">${(admins || []).length} editor${(admins || []).length === 1 ? "" : "s"}</span>
            <span class="admin-collapsible__chevron" aria-hidden="true">▸</span>
          </span>
        </summary>
        <div class="admin-collapsible__body">
          <form id="admin-add-editor-form" class="form-grid-3" style="margin:0 0 0.85rem; align-items:end;">
            <label class="field-label">
              <span>Google Email</span>
              <input type="email" id="admin-editor-email" class="field-input" placeholder="name@gmail.com" required />
            </label>
            <label class="field-label">
              <span>Display Name</span>
              <input type="text" id="admin-editor-name" class="field-input" placeholder="e.g. Haley" />
            </label>
            <button type="submit" class="btn">Add Editor</button>
          </form>

          <ul class="admin-list">
            ${(admins || [])
              .map((a) => {
                const isSelf = a.email.toLowerCase() === currentEmail;
                return `
                  <li class="admin-list__row">
                    <div>
                      <strong>${escapeHtml(a.name || a.email)}</strong>
                      <span class="field-hint" style="margin-left:0.45rem;">${escapeHtml(a.email)}${isSelf ? " (you)" : ""}</span>
                    </div>
                    <div>
                      ${
                        isSelf
                          ? `<span class="tag">Current User</span>`
                          : `<button type="button" class="btn btn--danger btn--sm" data-remove-admin="${escapeHtml(a.email)}">Remove</button>`
                      }
                    </div>
                  </li>`;
              })
              .join("")}
          </ul>
        </div>
      </details>

      <!-- 4. Menu Maintenance -->
      <details class="admin-section admin-collapsible" data-admin-section="menu" ${openSections.has("menu") ? "open" : ""}>
        <summary class="admin-collapsible__summary">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Menu Tools</h2>
            <p class="eink-card__body" style="margin-top:0.2rem;">Currently <strong>${weeklyPicks.size}</strong> meal${weeklyPicks.size === 1 ? "" : "s"} selected on this week's menu.</p>
          </div>
          <span class="admin-collapsible__right">
            <span class="tag">${weeklyPicks.size} picked</span>
            <span class="admin-collapsible__chevron" aria-hidden="true">▸</span>
          </span>
        </summary>
        <div class="admin-collapsible__body">
          <button type="button" class="btn btn--sm" id="admin-reset-menu" ${weeklyPicks.size === 0 ? "disabled" : ""}>Reset Menu</button>
        </div>
      </details>
    `;
  }

  function bindEvents(stage, { masterTags, pantryLocations = [], recipes = [], pantry = [], lists = [], onResetMenu }) {
    const statusEl = stage.querySelector("#admin-backup-status");

    // Preserve open/closed state during live Firestore re-renders on Admin
    stage.querySelectorAll("details[data-admin-section]").forEach((det) => {
      det.addEventListener("toggle", () => {
        const key = det.dataset.adminSection;
        if (!key) return;
        if (det.open) openSections.add(key);
        else openSections.delete(key);
      });
    });

    // Back Up Now (Download JSON)
    stage.querySelector("#admin-backup-btn")?.addEventListener("click", async () => {
      const btn = stage.querySelector("#admin-backup-btn");
      btn.disabled = true;
      btn.textContent = "Exporting…";
      try {
        const snapshot = await window.MoserDB.exportAllData();
        const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const dateStr = new Date().toISOString().slice(0, 10);
        const a = document.createElement("a");
        a.href = url;
        a.download = `moser-mix-and-make-backup-${dateStr}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        if (statusEl) {
          statusEl.textContent = `Downloaded backup (${snapshot.recipes.length} recipes, ${snapshot.pantry.length} pantry items).`;
        }
      } catch (err) {
        alert(err?.message || "Backup export failed.");
      } finally {
        btn.disabled = false;
        btn.textContent = "Back Up Now (Download JSON)";
      }
    });

    // Restore from Backup JSON
    stage.querySelector("#admin-restore-file")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const bundle = JSON.parse(await file.text());
        const rCount = Array.isArray(bundle.recipes) ? bundle.recipes.length : 0;
        const pCount = Array.isArray(bundle.pantry) ? bundle.pantry.length : 0;
        const tCount = Array.isArray(bundle.settings?.tags?.items) ? bundle.settings.tags.items.length : 0;

        if (!rCount && !pCount && !tCount) {
          throw new Error("Backup file does not contain recipes, pantry items, or tags.");
        }

        const ok = window.confirm(
          `Restore from "${file.name}"?\n\nThis will merge:\n• ${rCount} recipes\n• ${pCount} pantry items\n• ${tCount} master tags\n\nExisting documents with matching IDs will be updated.`
        );
        if (!ok) return;

        const res = await window.MoserDB.restoreBackup(bundle);
        if (statusEl) {
          statusEl.textContent = `Restored ${res.recipes} recipes, ${res.pantry} pantry items, and ${res.tags} tags!`;
        }
      } catch (err) {
        alert(err?.message || "Restore failed.");
      } finally {
        e.target.value = "";
      }
    });

    // Add Tag
    stage.querySelector("#admin-add-tag-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = stage.querySelector("#admin-new-tag-input");
      const val = inp.value.trim();
      if (!val) return;
      try {
        await window.MoserDB.saveMasterTags([...(masterTags || []), val]);
        inp.value = "";
      } catch (err) {
        alert(err?.message || "Could not add tag.");
      }
    });

    // Reorder Master Tags (drag-and-drop + mobile up/down buttons)
    const reorderTags = async (fromIdx, toIdx) => {
      const list = [...(masterTags || [])];
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length || fromIdx === toIdx) return;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      try {
        await window.MoserDB.saveMasterTags(list);
      } catch (err) {
        alert(err?.message || "Could not reorder tags.");
      }
    };

    stage.querySelectorAll("[data-move-tag-up]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.moveTagUp);
        reorderTags(idx, idx - 1);
      });
    });

    stage.querySelectorAll("[data-move-tag-down]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.moveTagDown);
        reorderTags(idx, idx + 1);
      });
    });

    const tagList = stage.querySelector("#admin-tag-list");
    if (tagList) {
      let draggedIdx = null;
      tagList.querySelectorAll("[data-tag-index]").forEach((row) => {
        row.addEventListener("dragstart", (e) => {
          draggedIdx = Number(row.dataset.tagIndex);
          row.classList.add("is-dragging");
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", String(draggedIdx));
          }
        });
        row.addEventListener("dragover", (e) => {
          if (draggedIdx === null) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
          row.classList.add("is-drag-over");
        });
        row.addEventListener("dragleave", () => {
          row.classList.remove("is-drag-over");
        });
        row.addEventListener("drop", (e) => {
          e.preventDefault();
          row.classList.remove("is-drag-over");
          const targetIdx = Number(row.dataset.tagIndex);
          const fromIdx = draggedIdx;
          draggedIdx = null;
          if (fromIdx !== null && fromIdx !== targetIdx) {
            reorderTags(fromIdx, targetIdx);
          }
        });
        row.addEventListener("dragend", () => {
          draggedIdx = null;
          tagList.querySelectorAll(".is-dragging, .is-drag-over").forEach((el) => {
            el.classList.remove("is-dragging", "is-drag-over");
          });
        });
      });
    }

    // Rename / Merge Tag
    stage.querySelectorAll("[data-rename-tag]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const oldTag = btn.dataset.renameTag;
        const nextTag = window.prompt(`Rename or merge "${oldTag}" into:`, oldTag);
        if (!nextTag || nextTag.trim() === oldTag) return;
        try {
          const updated = await window.MoserDB.renameTag(oldTag, nextTag.trim());
          alert(`Renamed "${oldTag}" → "${nextTag.trim()}" across ${updated} recipe${updated === 1 ? "" : "s"}.`);
        } catch (err) {
          alert(err?.message || "Could not rename tag.");
        }
      });
    });

    // Delete Tag
    stage.querySelectorAll("[data-delete-tag]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const tag = btn.dataset.deleteTag;
        if (!window.confirm(`Delete tag "${tag}" from the master list and remove it from any recipes using it?`)) return;
        try {
          const updated = await window.MoserDB.deleteTag(tag, true);
          alert(`Deleted "${tag}" (updated ${updated} recipe${updated === 1 ? "" : "s"}).`);
        } catch (err) {
          alert(err?.message || "Could not delete tag.");
        }
      });
    });

    // Pantry Locations Manager (Add / Reorder / Rename-Merge / Remove)
    const activeLocs =
      Array.isArray(pantryLocations) && pantryLocations.length
        ? pantryLocations
        : ["Pantry", "Freezer", "Fridge", "Spices", "FD"];

    stage.querySelector("#admin-add-loc-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const inp = stage.querySelector("#admin-new-loc-input");
      const val = inp.value.trim();
      if (!val) return;
      try {
        await window.MoserDB.savePantryLocations([...activeLocs, val]);
        inp.value = "";
      } catch (err) {
        alert(err?.message || "Could not add location.");
      }
    });

    const reorderLocs = async (fromIdx, toIdx) => {
      const list = [...activeLocs];
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= list.length || toIdx >= list.length || fromIdx === toIdx) return;
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      try {
        await window.MoserDB.savePantryLocations(list);
      } catch (err) {
        alert(err?.message || "Could not reorder locations.");
      }
    };

    stage.querySelectorAll("[data-move-loc-up]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.moveLocUp);
        reorderLocs(idx, idx - 1);
      });
    });

    stage.querySelectorAll("[data-move-loc-down]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.moveLocDown);
        reorderLocs(idx, idx + 1);
      });
    });

    const locList = stage.querySelector("#admin-loc-list");
    if (locList) {
      let draggedLocIdx = null;
      locList.querySelectorAll("[data-loc-index]").forEach((row) => {
        row.addEventListener("dragstart", (e) => {
          draggedLocIdx = Number(row.dataset.locIndex);
          row.classList.add("is-dragging");
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", String(draggedLocIdx));
          }
        });
        row.addEventListener("dragover", (e) => {
          if (draggedLocIdx === null) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
          row.classList.add("is-drag-over");
        });
        row.addEventListener("dragleave", () => {
          row.classList.remove("is-drag-over");
        });
        row.addEventListener("drop", (e) => {
          e.preventDefault();
          row.classList.remove("is-drag-over");
          const targetIdx = Number(row.dataset.locIndex);
          const fromIdx = draggedLocIdx;
          draggedLocIdx = null;
          if (fromIdx !== null && fromIdx !== targetIdx) {
            reorderLocs(fromIdx, targetIdx);
          }
        });
        row.addEventListener("dragend", () => {
          draggedLocIdx = null;
          locList.querySelectorAll(".is-dragging, .is-drag-over").forEach((el) => {
            el.classList.remove("is-dragging", "is-drag-over");
          });
        });
      });
    }

    stage.querySelectorAll("[data-rename-loc]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const oldLoc = btn.dataset.renameLoc;
        const nextRaw = window.prompt(`Rename or merge location "${oldLoc}" into:`, oldLoc);
        if (nextRaw === null) return;
        const nextLoc = nextRaw.trim();
        if (!nextLoc || nextLoc === oldLoc) return;
        try {
          const updated = await window.MoserDB.renamePantryLocation(oldLoc, nextLoc);
          alert(`Updated "${oldLoc}" → "${nextLoc}" across ${updated} pantry item${updated === 1 ? "" : "s"}.`);
        } catch (err) {
          alert(err?.message || "Could not rename location.");
        }
      });
    });

    stage.querySelectorAll("[data-delete-loc]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const loc = btn.dataset.deleteLoc;
        if (activeLocs.length <= 1) return;
        const inUseCount = (pantry || []).filter((p) => String(p.location || "").trim() === loc).length;
        const msg = inUseCount
          ? `Remove "${loc}" from the Pantry filter bar?\n\n${inUseCount} item${inUseCount === 1 ? "" : "s"} currently use "${loc}" — they will stay intact under "All" (or use Rename / Merge first to move them).`
          : `Remove "${loc}" from the Pantry filter bar? You can add it back anytime.`;
        if (!window.confirm(msg)) return;
        try {
          await window.MoserDB.savePantryLocations(activeLocs.filter((l) => l !== loc));
        } catch (err) {
          alert(err?.message || "Could not remove location.");
        }
      });
    });

    // Household Lists Manager (Rename / Delete / Reorder)
    const managedLists =
      Array.isArray(lists) && lists.length
        ? lists
        : window.MoserLists
        ? window.MoserLists.ensureLists(lists)
        : [];

    const reorderManagedLists = async (fromIdx, toIdx) => {
      const next = [...managedLists];
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= next.length || toIdx >= next.length || fromIdx === toIdx) return;
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      try {
        await Promise.all(next.map((l, i) => window.MoserDB.saveList({ ...l, order: i })));
      } catch (err) {
        alert(err?.message || "Could not reorder lists.");
      }
    };

    stage.querySelectorAll("[data-move-mlist-up]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.moveMlistUp);
        reorderManagedLists(idx, idx - 1);
      });
    });

    stage.querySelectorAll("[data-move-mlist-down]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.moveMlistDown);
        reorderManagedLists(idx, idx + 1);
      });
    });

    const mlistEl = stage.querySelector("#admin-lists-list");
    if (mlistEl) {
      let draggedMlistIdx = null;
      mlistEl.querySelectorAll("[data-mlist-index]").forEach((row) => {
        row.addEventListener("dragstart", (e) => {
          draggedMlistIdx = Number(row.dataset.mlistIndex);
          row.classList.add("is-dragging");
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", String(draggedMlistIdx));
          }
        });
        row.addEventListener("dragover", (e) => {
          if (draggedMlistIdx === null) return;
          e.preventDefault();
          row.classList.add("is-drag-over");
        });
        row.addEventListener("dragleave", () => row.classList.remove("is-drag-over"));
        row.addEventListener("drop", (e) => {
          e.preventDefault();
          row.classList.remove("is-drag-over");
          const targetIdx = Number(row.dataset.mlistIndex);
          const fromIdx = draggedMlistIdx;
          draggedMlistIdx = null;
          if (fromIdx !== null && fromIdx !== targetIdx) reorderManagedLists(fromIdx, targetIdx);
        });
        row.addEventListener("dragend", () => {
          draggedMlistIdx = null;
          mlistEl.querySelectorAll(".is-dragging, .is-drag-over").forEach((el) => {
            el.classList.remove("is-dragging", "is-drag-over");
          });
        });
      });
    }

    stage.querySelectorAll("[data-rename-mlist]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.renameMlist;
        const target = managedLists.find((l) => l.id === id);
        if (!target) return;
        const nextRaw = window.prompt(`Rename "${target.name}" to:`, target.name);
        if (nextRaw === null) return;
        const nextName = nextRaw.trim();
        if (!nextName || nextName === target.name) return;
        try {
          await window.MoserDB.saveList({ ...target, name: nextName });
        } catch (err) {
          alert(err?.message || "Could not rename list.");
        }
      });
    });

    stage.querySelectorAll("[data-delete-mlist]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (managedLists.length <= 1) return;
        const id = btn.dataset.deleteMlist;
        const target = managedLists.find((l) => l.id === id);
        if (!target) return;
        if (!window.confirm(`Delete "${target.name}" and all its items?`)) return;
        try {
          await window.MoserDB.deleteList(id);
        } catch (err) {
          alert(err?.message || "Could not delete list.");
        }
      });
    });

    // Rename / Merge Source
    stage.querySelectorAll("[data-rename-source]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const oldSource = btn.dataset.renameSource;
        const nextRaw = window.prompt(`Rename or merge source "${oldSource}" into:`, oldSource);
        if (nextRaw === null) return;
        const nextSource = nextRaw.trim();
        if (!nextSource || nextSource === oldSource) return;
        try {
          const updated = await window.MoserDB.renameRecipeSource(oldSource, nextSource);
          alert(`Updated "${oldSource}" → "${nextSource}" across ${updated} recipe${updated === 1 ? "" : "s"}.`);
        } catch (err) {
          alert(err?.message || "Could not rename source.");
        }
      });
    });

    // Clear Source
    stage.querySelectorAll("[data-clear-source]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const src = btn.dataset.clearSource;
        if (!window.confirm(`Clear source "${src}" from all recipes that use it? (The recipes themselves stay untouched.)`)) return;
        try {
          const updated = await window.MoserDB.clearRecipeSource(src);
          alert(`Cleared source "${src}" from ${updated} recipe${updated === 1 ? "" : "s"}.`);
        } catch (err) {
          alert(err?.message || "Could not clear source.");
        }
      });
    });

    // Add Editor
    stage.querySelector("#admin-add-editor-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const email = stage.querySelector("#admin-editor-email").value.trim().toLowerCase();
      const name = stage.querySelector("#admin-editor-name").value.trim();
      if (!email) return;
      try {
        await window.MoserDB.saveAdmin(email, { name });
        stage.querySelector("#admin-add-editor-form").reset();
      } catch (err) {
        alert(err?.message || "Could not add editor.");
      }
    });

    // Remove Editor
    stage.querySelectorAll("[data-remove-admin]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const email = btn.dataset.removeAdmin;
        if (!window.confirm(`Remove edit access for ${email}?`)) return;
        try {
          await window.MoserDB.removeAdmin(email);
        } catch (err) {
          alert(err?.message || "Could not remove editor.");
        }
      });
    });

    // Reset Menu
    stage.querySelector("#admin-reset-menu")?.addEventListener("click", async () => {
      if (!window.confirm("Clear all picked meals and checked grocery items for this week?")) return;
      await onResetMenu();
    });

    // #pantry Tag Backfill Helper
    const taggerEl = stage.querySelector("#admin-pantry-tagger");
    if (taggerEl) {
      const updateApplyCount = () => {
        const checkedCount = taggerEl.querySelectorAll(".admin-tagger__cb:checked").length;
        const applyBtn = taggerEl.querySelector("#tagger-apply-btn");
        if (applyBtn) {
          applyBtn.textContent = `Apply Selected (${checkedCount})`;
          applyBtn.disabled = checkedCount === 0;
        }
      };

      taggerEl.querySelectorAll("[data-tagger-scope]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const next = btn.dataset.taggerScope;
          if (pantryTaggerScope === next) return;
          pantryTaggerScope = next;
          // Re-render admin panel cleanly via hash-preserving custom rerender by updating inner details
          const suggestions = buildPantryTagSuggestions(recipes, pantry, { menuOnlyScope: pantryTaggerScope === "menu" });
          const strongCount = suggestions.filter((s) => s.strong).length;
          const countBadge = taggerEl.querySelector("[data-tagger-count]");
          if (countBadge) countBadge.textContent = `${suggestions.length} match${suggestions.length === 1 ? "" : "es"}`;
          taggerEl.querySelectorAll("[data-tagger-scope]").forEach((b) => b.classList.toggle("is-active", b.dataset.taggerScope === next));
          const bodyWrap = taggerEl.querySelector(".admin-collapsible__body") || taggerEl;
          const listWrap = bodyWrap.querySelector("#admin-tagger-list") || bodyWrap.querySelector(".field-hint:last-child");
          const controls = bodyWrap.querySelector(".admin-tagger__controls");
          const oldBtns = controls.querySelector(".header-btn-group");
          if (oldBtns) oldBtns.remove();
          if (suggestions.length) {
            controls.insertAdjacentHTML(
              "beforeend",
              `<div class="header-btn-group">
                 <button type="button" class="btn btn--ghost btn--sm" id="tagger-select-strong">Strong (${strongCount})</button>
                 <button type="button" class="btn btn--ghost btn--sm" id="tagger-select-all">All</button>
                 <button type="button" class="btn btn--ghost btn--sm" id="tagger-select-none">None</button>
                 <button type="button" class="btn btn--primary btn--sm" id="tagger-apply-btn">Apply Selected (${strongCount})</button>
               </div>`
            );
          }
          if (listWrap) listWrap.remove();
          bodyWrap.insertAdjacentHTML(
            "beforeend",
            suggestions.length
              ? `<ul class="admin-list admin-tagger__list" id="admin-tagger-list">
                  ${suggestions
                    .map(
                      (s) => `
                    <li class="admin-tagger__row">
                      <label class="admin-tagger__label">
                        <input type="checkbox" class="admin-tagger__cb" data-tagger-key="${escapeHtml(s.key)}" data-tagger-strong="${s.strong ? "1" : "0"}" ${s.strong ? "checked" : ""} />
                        <div class="admin-tagger__text">
                          <div class="admin-tagger__head">
                            <strong>${escapeHtml(s.recipeTitle)}</strong>
                            <span class="tag">${escapeHtml(s.pantryLocation)}</span>
                            ${s.strong ? `<span class="tag">Strong</span>` : `<span class="field-hint">Review</span>`}
                          </div>
                          <div class="admin-tagger__diff">
                            <span class="admin-tagger__before">${escapeHtml(s.before)}</span>
                            <span aria-hidden="true">→</span>
                            <span class="admin-tagger__after">${escapeHtml(s.after)}</span>
                          </div>
                        </div>
                      </label>
                    </li>`
                    )
                    .join("")}
                </ul>`
              : `<p class="field-hint" style="margin-top:0.75rem;">No untagged pantry matches found in ${pantryTaggerScope === "menu" ? "Menu recipes" : "all recipes"}.</p>`
          );
          wireTaggerActions(suggestions);
        });
      });

      const wireTaggerActions = (suggestions) => {
        const byKey = new Map(suggestions.map((s) => [s.key, s]));
        taggerEl.querySelectorAll(".admin-tagger__cb").forEach((cb) => {
          cb.addEventListener("change", updateApplyCount);
        });
        taggerEl.querySelector("#tagger-select-strong")?.addEventListener("click", () => {
          taggerEl.querySelectorAll(".admin-tagger__cb").forEach((cb) => {
            cb.checked = cb.dataset.taggerStrong === "1";
          });
          updateApplyCount();
        });
        taggerEl.querySelector("#tagger-select-all")?.addEventListener("click", () => {
          taggerEl.querySelectorAll(".admin-tagger__cb").forEach((cb) => (cb.checked = true));
          updateApplyCount();
        });
        taggerEl.querySelector("#tagger-select-none")?.addEventListener("click", () => {
          taggerEl.querySelectorAll(".admin-tagger__cb").forEach((cb) => (cb.checked = false));
          updateApplyCount();
        });
        taggerEl.querySelector("#tagger-apply-btn")?.addEventListener("click", async () => {
          const picked = [...taggerEl.querySelectorAll(".admin-tagger__cb:checked")]
            .map((cb) => byKey.get(cb.dataset.taggerKey))
            .filter(Boolean);
          if (!picked.length) return;
          const byRecipe = new Map();
          picked.forEach((s) => {
            if (!byRecipe.has(s.recipeId)) byRecipe.set(s.recipeId, []);
            byRecipe.get(s.recipeId).push(s);
          });
          const ok = window.confirm(
            `Insert #pantry tags into ${picked.length} ingredient line${picked.length === 1 ? "" : "s"} across ${byRecipe.size} recipe${byRecipe.size === 1 ? "" : "s"}?`
          );
          if (!ok) return;

          const applyBtn = taggerEl.querySelector("#tagger-apply-btn");
          if (applyBtn) {
            applyBtn.disabled = true;
            applyBtn.textContent = "Applying…";
          }
          try {
            const updates = [];
            for (const [recipeId, list] of byRecipe.entries()) {
              const recipe = recipes.find((r) => r.id === recipeId);
              if (!recipe) continue;
              const nextGroups = (recipe.ingredientGroups || []).map((g) => ({
                label: g.label || "",
                items: [...(g.items || [])],
              }));
              list.forEach((s) => {
                if (nextGroups[s.groupIdx] && typeof nextGroups[s.groupIdx].items[s.itemIdx] === "string") {
                  nextGroups[s.groupIdx].items[s.itemIdx] = s.after;
                }
              });
              updates.push({ id: recipeId, ingredientGroups: nextGroups });
            }
            const updatedCount = await window.MoserDB.batchUpdateRecipeIngredients(updates);
            alert(`Tagged ${picked.length} pantry link${picked.length === 1 ? "" : "s"} across ${updatedCount} recipe${updatedCount === 1 ? "" : "s"}!`);
          } catch (err) {
            alert(err?.message || "Could not apply #pantry tags.");
            updateApplyCount();
          }
        });
        updateApplyCount();
      };

      const initialSuggestions = buildPantryTagSuggestions(recipes, pantry, {
        menuOnlyScope: pantryTaggerScope === "menu",
      });
      wireTaggerActions(initialSuggestions);
    }
  }

  window.MoserAdmin = {
    buildPantryTagSuggestions,
    resetOpenSections,
    renderView,
    bindEvents,
  };
})();
