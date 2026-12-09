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

  function renderView({ canEdit, authUser, recipes, pantry, masterTags, admins, weeklyPicks }) {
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
    (recipes || []).forEach((r) => {
      (r.tags || []).forEach((t) => {
        tagUsage[t] = (tagUsage[t] || 0) + 1;
      });
      const src = String(r.meta?.sourceName || "").trim();
      if (src) sourceUsage[src] = (sourceUsage[src] || 0) + 1;
    });
    const sortedSources = Object.keys(sourceUsage).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" })
    );

    return `
      <header class="page-head">
        <h1 class="page-title">Admin</h1>
        <p class="page-subtitle">Manage master tags, recipe sources, authorized editors, menu state, and database backups.</p>
      </header>

      <!-- 1. Backup & Restore (Feature 11 Manual Parts) -->
      <section class="admin-section">
        <div class="admin-section__head">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Backup &amp; Restore (JSON)</h2>
            <p class="eink-card__body">Download a complete snapshot of ${recipes.length} recipes, ${pantry.length} pantry items, tags, and menu picks — or restore from any previous backup file.</p>
          </div>
        </div>
        <div class="header-btn-group" style="margin-top:0.85rem;">
          <button type="button" class="btn btn--primary" id="admin-backup-btn">Back Up Now (Download JSON)</button>
          <label class="btn" style="cursor:pointer;">
            Restore from Backup JSON
            <input type="file" id="admin-restore-file" accept=".json,application/json" hidden />
          </label>
        </div>
        <p class="field-hint" id="admin-backup-status" style="margin-top:0.6rem;"></p>
      </section>

      <!-- 2. Master Tag Manager -->
      <section class="admin-section">
        <div class="admin-section__head">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Master Tag Manager</h2>
            <p class="eink-card__body">Drag tags (or tap ↑ / ↓ on mobile) to set the exact filter pill order on <strong>Recipes</strong> and <strong>Menu</strong>. Renaming updates <code>settings/tags</code> and every matching recipe in one batch.</p>
          </div>
        </div>

        <form id="admin-add-tag-form" class="photo-picker__controls" style="margin:0.85rem 0;">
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
      </section>

      <!-- 2b. Source Manager -->
      <section class="admin-section">
        <div class="admin-section__head">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Source Manager</h2>
            <p class="eink-card__body">Consolidate or rename recipe sources across your collection. Renaming a source to an existing name merges them across all matching recipes in one batch.</p>
          </div>
        </div>

        ${
          sortedSources.length
            ? `<ul class="admin-list" style="margin-top:0.85rem;">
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
            : `<p class="field-hint" style="margin-top:0.75rem;">No recipe sources recorded yet.</p>`
        }
      </section>

      <!-- 3. Authorized Editors (admins/{email}) -->
      <section class="admin-section">
        <div class="admin-section__head">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Authorized Editors</h2>
            <p class="eink-card__body">Google accounts listed here have full edit access (enforced by <code>firestore.rules</code>). Everyone else stays read-only.</p>
          </div>
        </div>

        <form id="admin-add-editor-form" class="form-grid-3" style="margin:0.85rem 0; align-items:end;">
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
      </section>

      <!-- 4. Menu Maintenance -->
      <section class="admin-section">
        <div class="admin-section__head">
          <div>
            <h2 class="eink-card__title" style="margin:0;">Menu Tools</h2>
            <p class="eink-card__body">Currently <strong>${weeklyPicks.size}</strong> meal${weeklyPicks.size === 1 ? "" : "s"} selected on this week's menu.</p>
          </div>
          <button type="button" class="btn btn--sm" id="admin-reset-menu" ${weeklyPicks.size === 0 ? "disabled" : ""}>Reset Menu</button>
        </div>
      </section>
    `;
  }

  function bindEvents(stage, { masterTags, onResetMenu }) {
    const statusEl = stage.querySelector("#admin-backup-status");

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

    // Reset Weekly Menu
    stage.querySelector("#admin-reset-menu")?.addEventListener("click", async () => {
      if (!window.confirm("Clear all picked meals and checked grocery items for this week?")) return;
      await onResetMenu();
    });
  }

  window.MoserAdmin = {
    renderView,
    bindEvents,
  };
})();
