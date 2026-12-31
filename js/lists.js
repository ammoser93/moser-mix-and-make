/* ==========================================================================
   Moser Mix & Make — Feature 22: Shopping & Household Lists (window.MoserLists)
   Simplified AnyList-style flat checklist with multi-list support, per-list
   Favorites & Recents, flexible sorting/manual reorder, optional notes, and
   shared helpers for adding items from Recipes, Menu, and Pantry.
   ========================================================================== */

(function () {
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function makeDefaultGroceryList() {
    return {
      id: "grocery",
      name: "Grocery",
      order: 0,
      sortMode: "manual",
      items: [],
      favorites: [],
      recents: [],
      createdAt: "",
      updatedAt: "",
    };
  }

  function ensureLists(lists) {
    const arr = Array.isArray(lists) && lists.length ? lists : [makeDefaultGroceryList()];
    return arr;
  }

  function getActiveList(lists, activeListId) {
    const all = ensureLists(lists);
    if (activeListId) {
      const found = all.find((l) => l.id === activeListId);
      if (found) return found;
    }
    return all.find((l) => l.id === "grocery") || all[0];
  }

  function pushRecent(recents, text) {
    const clean = String(text || "").trim();
    if (!clean) return recents || [];
    const low = clean.toLowerCase();
    const next = [clean, ...(recents || []).filter((r) => String(r || "").trim().toLowerCase() !== low)];
    return next.slice(0, 30);
  }

  function isFavorite(list, text) {
    const low = String(text || "").trim().toLowerCase();
    if (!low) return false;
    return (list?.favorites || []).some((f) => String(f || "").trim().toLowerCase() === low);
  }

  function addItemsToList(list, entries) {
    const base = list ? { ...list } : makeDefaultGroceryList();
    const items = (base.items || []).map((it) => ({ ...it }));
    let recents = [...(base.recents || [])];
    let addedCount = 0;
    let uncheckedCount = 0;
    let skippedCount = 0;
    const now = new Date().toISOString();

    for (const rawEntry of Array.isArray(entries) ? entries : [entries]) {
      const entry = typeof rawEntry === "string" ? { text: rawEntry } : rawEntry || {};
      const text = String(entry.text || "").trim();
      const note = String(entry.note || "").trim();
      const source = String(entry.source || "").trim();
      if (!text) continue;

      const low = text.toLowerCase();
      const existing = items.find((it) => it.text.toLowerCase() === low);
      if (existing) {
        if (existing.checked) {
          existing.checked = false;
          existing.addedAt = now;
          if (note && !existing.note) existing.note = note;
          if (source && !existing.source) existing.source = source;
          recents = pushRecent(recents, existing.text);
          uncheckedCount += 1;
        } else {
          skippedCount += 1;
        }
        continue;
      }

      items.push({
        id: `li-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text,
        note,
        checked: false,
        addedAt: now,
        source,
      });
      recents = pushRecent(recents, text);
      addedCount += 1;
    }

    return {
      nextList: { ...base, items, recents },
      addedCount,
      uncheckedCount,
      skippedCount,
    };
  }

  function sortActiveItems(items, sortMode) {
    const list = [...(items || [])];
    if (sortMode === "alpha") {
      return list.sort((a, b) => a.text.localeCompare(b.text, undefined, { sensitivity: "base" }));
    }
    if (sortMode === "newest") {
      return list.sort((a, b) => String(b.addedAt || "").localeCompare(String(a.addedAt || "")));
    }
    return list;
  }

  function renderStarSvg(filled) {
    return filled
      ? `<svg class="icon-inline" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`
      : `<svg class="icon-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  }

  function renderView({ lists, uiState, canEdit, listsError }) {
    if (!canEdit) {
      return `
        <header class="page-head">
          <h1 class="page-title">Lists</h1>
          <p class="page-subtitle">Household grocery and shopping lists are private to authorized editors.</p>
        </header>
        <div class="callout-note">
          <strong>Editor Sign-In Required:</strong> Sign in with an authorized Google account to view and manage household lists.
          <div style="margin-top:0.85rem;">
            <button type="button" class="btn btn--primary" data-open-auth>Sign In</button>
          </div>
        </div>
      `;
    }

    const allLists = ensureLists(lists);
    const active = getActiveList(allLists, uiState.activeListId);
    uiState.activeListId = active.id;

    const uncheckedRaw = (active.items || []).filter((it) => !it.checked);
    const checkedItems = (active.items || []).filter((it) => it.checked);
    const activeItems = sortActiveItems(uncheckedRaw, active.sortMode);
    const onListSet = new Set(uncheckedRaw.map((it) => it.text.toLowerCase()));
    const favorites = active.favorites || [];
    const recents = active.recents || [];
    const isManual = active.sortMode === "manual";

    const errorBanner = listsError
      ? `<div class="callout-note" style="margin-bottom:1rem;">
           <strong>Firestore Rules Notice:</strong> ${escapeHtml(listsError)}
         </div>`
      : "";

    const listPillsHtml = allLists
      .map((l) => {
        const count = (l.items || []).filter((it) => !it.checked).length;
        return `
          <button type="button" class="pill ${l.id === active.id ? "is-active" : ""}" data-select-list="${escapeHtml(l.id)}">
            ${escapeHtml(l.name)}${count ? ` (${count})` : ""}
          </button>`;
      })
      .join("");

    const quickDrawerHtml =
      uiState.drawer === "favorites"
        ? `<div class="list-quick-drawer" id="list-quick-drawer">
             <div class="list-quick-drawer__head">
               <span>★ ${escapeHtml(active.name)} Favorites — tap to add</span>
               <button type="button" class="btn btn--ghost btn--sm" id="list-close-drawer">Done</button>
             </div>
             ${
               favorites.length
                 ? `<div class="list-chip-grid">
                      ${favorites
                        .map((fav) => {
                          const onList = onListSet.has(fav.toLowerCase());
                          return `
                            <span class="list-quick-chip ${onList ? "is-on-list" : ""}">
                              <button type="button" class="list-quick-chip__add" data-quick-add="${escapeHtml(fav)}">
                                ${onList ? "✓ " : "+ "}${escapeHtml(fav)}
                              </button>
                              <button type="button" class="list-quick-chip__rm" data-remove-fav="${escapeHtml(fav)}" aria-label="Remove ${escapeHtml(fav)} from favorites" title="Remove favorite">×</button>
                            </span>`;
                        })
                        .join("")}
                    </div>`
                 : `<p class="field-hint" style="margin:0;">Tap the <strong>☆</strong> star on any item to save your weekly staples here for 1-tap re-adding.</p>`
             }
           </div>`
        : uiState.drawer === "recents"
        ? `<div class="list-quick-drawer" id="list-quick-drawer">
             <div class="list-quick-drawer__head">
               <span>Recent on ${escapeHtml(active.name)} — tap to add</span>
               <div class="header-btn-group">
                 ${recents.length ? `<button type="button" class="btn btn--ghost btn--sm" id="list-clear-recents">Clear</button>` : ""}
                 <button type="button" class="btn btn--ghost btn--sm" id="list-close-drawer">Done</button>
               </div>
             </div>
             ${
               recents.length
                 ? `<div class="list-chip-grid">
                      ${recents
                        .map((rec) => {
                          const onList = onListSet.has(rec.toLowerCase());
                          return `
                            <button type="button" class="list-quick-chip list-quick-chip--btn ${onList ? "is-on-list" : ""}" data-quick-add="${escapeHtml(rec)}">
                              ${onList ? "✓ " : "+ "}${escapeHtml(rec)}
                            </button>`;
                        })
                        .join("")}
                    </div>`
                 : `<p class="field-hint" style="margin:0;">Items you add to ${escapeHtml(active.name)} will appear here for quick re-adding.</p>`
             }
           </div>`
        : "";

    const rowsHtml = activeItems.length
      ? activeItems
          .map((item, idx) => {
            const fav = isFavorite(active, item.text);
            const isEditing = uiState.editingItemId === item.id;
            if (isEditing) {
              return `
                <li class="list-row list-row--editing" data-list-item-id="${escapeHtml(item.id)}">
                  <form class="list-inline-edit" data-save-edit-item="${escapeHtml(item.id)}">
                    <input type="text" class="field-input field-input--sm" name="text" value="${escapeHtml(item.text)}" placeholder="Item name" required />
                    <input type="text" class="field-input field-input--sm" name="note" value="${escapeHtml(item.note)}" placeholder="Optional qty or note (e.g. 2 bags, unsalted)…" />
                    <div class="list-inline-edit__actions">
                      <div class="header-btn-group">
                        <button type="submit" class="btn btn--primary btn--sm">Save</button>
                        <button type="button" class="btn btn--ghost btn--sm" data-cancel-edit-item>Cancel</button>
                      </div>
                      <button type="button" class="btn btn--danger btn--sm" data-delete-item="${escapeHtml(item.id)}">Delete</button>
                    </div>
                  </form>
                </li>`;
            }
            return `
              <li class="list-row ${isManual ? "list-row--manual" : ""}" data-list-item-id="${escapeHtml(item.id)}" data-item-index="${idx}">
                ${isManual ? `<span class="list-drag-handle" data-drag-handle="${idx}" title="Drag to reorder" aria-label="Drag to reorder">⠿</span>` : ""}
                <button type="button" class="list-row__check-btn" data-toggle-item="${escapeHtml(item.id)}" role="checkbox" aria-checked="false">
                  <span class="check-box" aria-hidden="true">✓</span>
                  <span class="list-row__text-wrap">
                    <span class="list-row__text">${escapeHtml(item.text)}</span>
                    ${item.note ? `<span class="list-row__note">${escapeHtml(item.note)}</span>` : ""}
                    ${item.source ? `<span class="list-row__source">${escapeHtml(item.source)}</span>` : ""}
                  </span>
                </button>
                <div class="list-row__actions">
                  <button type="button" class="icon-action-btn list-star-btn ${fav ? "is-fav" : ""}" data-fav-item="${escapeHtml(item.text)}" aria-pressed="${fav}" aria-label="${fav ? "Remove from favorites" : "Add to favorites"}" title="${fav ? "Favorited staple" : "Favorite staple"}">${renderStarSvg(fav)}</button>
                  <button type="button" class="icon-action-btn list-edit-btn" data-edit-item="${escapeHtml(item.id)}" aria-label="Edit item" title="Edit item / add note">✎</button>
                </div>
              </li>`;
          })
          .join("")
      : `<li class="empty-state">Your ${escapeHtml(active.name)} list is clear — type an item above or pick from <strong>★ Favorites</strong> or <strong>Recent</strong>.</li>`;

    const checkedHtml = checkedItems.length
      ? `
        <details class="list-checked" id="list-checked-details" ${uiState.checkedOpen ? "open" : ""}>
          <summary class="list-checked__summary">
            <span>Checked (${checkedItems.length})</span>
            <button type="button" class="btn btn--ghost btn--sm" id="list-clear-checked">Clear Checked</button>
          </summary>
          <ul class="list-items list-items--checked">
            ${checkedItems
              .map(
                (item) => `
              <li class="list-row list-row--checked">
                <button type="button" class="list-row__check-btn is-checked" data-toggle-item="${escapeHtml(item.id)}" role="checkbox" aria-checked="true">
                  <span class="check-box" aria-hidden="true">✓</span>
                  <span class="list-row__text-wrap">
                    <span class="list-row__text">${escapeHtml(item.text)}</span>
                    ${item.note ? `<span class="list-row__note">${escapeHtml(item.note)}</span>` : ""}
                  </span>
                </button>
                <div class="list-row__actions">
                  <button type="button" class="icon-action-btn list-del-btn" data-delete-item="${escapeHtml(item.id)}" aria-label="Delete item" title="Remove">×</button>
                </div>
              </li>`
              )
              .join("")}
          </ul>
        </details>`
      : "";

    return `
      <header class="page-head page-head--compact">
        <h1 class="page-title">Lists</h1>
      </header>

      ${errorBanner}

      <div class="toolbar toolbar--recipes list-toolbar">
        <div class="pill-bar pill-bar--scroll" role="group" aria-label="Select list">
          ${listPillsHtml}
          <button type="button" class="pill pill--new-list" id="list-new-btn">+ New List</button>
        </div>

        <form id="list-add-form" class="list-add-bar" autocomplete="off">
          <div class="list-add-bar__field">
            <input
              type="text"
              id="list-add-input"
              class="search-input list-add-bar__input"
              placeholder="Add item to ${escapeHtml(active.name)}…"
              value="${escapeHtml(uiState.draftInput || "")}"
              aria-label="Add item to ${escapeHtml(active.name)}"
            />
            <div id="list-suggest-menu" class="tag-picker__menu" role="listbox" hidden></div>
          </div>
          <button type="submit" class="btn btn--primary">Add</button>
        </form>

        <div class="list-controls-row">
          <div class="list-controls-row__pills">
            <button type="button" class="pill ${uiState.drawer === "favorites" ? "is-active" : ""}" data-toggle-drawer="favorites">
              ★ Favorites${favorites.length ? ` (${favorites.length})` : ""}
            </button>
            <button type="button" class="pill ${uiState.drawer === "recents" ? "is-active" : ""}" data-toggle-drawer="recents">
              Recent${recents.length ? ` (${recents.length})` : ""}
            </button>
          </div>

          <select id="list-sort-select" class="sort-select sort-select--compact" aria-label="Sort list items">
            <option value="manual" ${active.sortMode === "manual" ? "selected" : ""}>Manual</option>
            <option value="alpha" ${active.sortMode === "alpha" ? "selected" : ""}>A–Z</option>
            <option value="newest" ${active.sortMode === "newest" ? "selected" : ""}>Newest</option>
          </select>
        </div>
      </div>

      ${quickDrawerHtml}

      <ul class="list-items" id="list-active-items">${rowsHtml}</ul>

      ${checkedHtml}
    `;
  }

  function bindEvents(stage, { lists, uiState, canEdit, onRerender, onSaveList, onDeleteList, onToast }) {
    if (!canEdit) return;
    const allLists = ensureLists(lists);
    const active = getActiveList(allLists, uiState.activeListId);

    const saveActive = async (nextList) => {
      await onSaveList(nextList);
    };

    // Switch list
    stage.querySelectorAll("[data-select-list]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.activeListId = btn.dataset.selectList;
        uiState.editingItemId = null;
        uiState.reorderMode = false;
        uiState.draftInput = "";
        onRerender();
      });
    });

    // + New List
    stage.querySelector("#list-new-btn")?.addEventListener("click", async () => {
      const raw = window.prompt("New list name (e.g. Costco, Target, Hardware):");
      if (!raw || !raw.trim()) return;
      const name = raw.trim();
      const slug = window.MoserDB?.slugify
        ? window.MoserDB.slugify(name)
        : name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      let id = slug || `list-${Date.now()}`;
      const used = new Set(allLists.map((l) => l.id));
      let n = 2;
      while (used.has(id)) {
        id = `${slug}-${n++}`;
      }
      const maxOrder = allLists.reduce((m, l) => Math.max(m, Number(l.order) || 0), 0);
      const created = {
        id,
        name,
        order: maxOrder + 1,
        sortMode: "manual",
        items: [],
        favorites: [],
        recents: [],
      };
      uiState.activeListId = id;
      uiState.drawer = null;
      await onSaveList(created);
      onToast?.(`Created "${name}" list`);
    });

    // Quick-Add input + suggestions from Favorites & Recents
    const addForm = stage.querySelector("#list-add-form");
    const addInput = stage.querySelector("#list-add-input");
    const suggestMenu = stage.querySelector("#list-suggest-menu");
    const onListSet = new Set((active.items || []).filter((i) => !i.checked).map((i) => i.text.toLowerCase()));

    const renderSuggestions = () => {
      if (!addInput || !suggestMenu) return;
      const q = addInput.value.trim().toLowerCase();
      if (!q) {
        suggestMenu.hidden = true;
        return;
      }
      const seen = new Set();
      const matches = [];
      for (const f of active.favorites || []) {
        const low = f.toLowerCase();
        if (low.includes(q) && !seen.has(low)) {
          seen.add(low);
          matches.push({ text: f, fav: true, onList: onListSet.has(low) });
        }
      }
      for (const r of active.recents || []) {
        const low = r.toLowerCase();
        if (low.includes(q) && !seen.has(low)) {
          seen.add(low);
          matches.push({ text: r, fav: false, onList: onListSet.has(low) });
        }
      }
      if (!matches.length) {
        suggestMenu.hidden = true;
        return;
      }
      suggestMenu.innerHTML =
        `<div class="tag-picker__menu-head"><span>Suggestions</span><button type="button" class="tag-picker__close" data-close-suggest>Done</button></div>` +
        `<div class="tag-picker__menu-list">` +
        matches
          .slice(0, 8)
          .map(
            (m) => `
          <button type="button" class="tag-picker__option list-suggest-opt" role="option" data-pick-suggest="${escapeHtml(m.text)}">
            <span>${m.fav ? "★ " : ""}${escapeHtml(m.text)}</span>
            ${m.onList ? `<span class="tag">On list</span>` : ""}
          </button>`
          )
          .join("") +
        `</div>`;
      suggestMenu.hidden = false;
    };

    const submitText = async (rawText, refocus = true) => {
      const clean = String(rawText || "").trim();
      if (!clean) return;
      const { nextList, skippedCount } = addItemsToList(active, [{ text: clean }]);
      uiState.draftInput = "";
      if (suggestMenu) suggestMenu.hidden = true;
      await saveActive(nextList);
      if (skippedCount) onToast?.(`"${clean}" is already on ${active.name}`);
      if (refocus) {
        requestAnimationFrame(() => document.getElementById("list-add-input")?.focus());
      }
    };

    addInput?.addEventListener("input", () => {
      uiState.draftInput = addInput.value;
      renderSuggestions();
    });
    addInput?.addEventListener("focus", renderSuggestions);
    addInput?.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && suggestMenu) suggestMenu.hidden = true;
    });

    suggestMenu?.addEventListener("mousedown", (e) => {
      if (e.target.closest("[data-close-suggest]")) {
        e.preventDefault();
        suggestMenu.hidden = true;
        addInput?.blur();
        return;
      }
      const opt = e.target.closest("[data-pick-suggest]");
      if (!opt) return;
      e.preventDefault();
      submitText(opt.dataset.pickSuggest, true);
    });

    addForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      submitText(addInput?.value || "", true);
    });

    // Drawers (Favorites / Recent)
    stage.querySelectorAll("[data-toggle-drawer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.toggleDrawer;
        uiState.drawer = uiState.drawer === next ? null : next;
        onRerender();
      });
    });

    stage.querySelector("#list-close-drawer")?.addEventListener("click", () => {
      uiState.drawer = null;
      onRerender();
    });

    stage.querySelectorAll("[data-quick-add]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const text = btn.dataset.quickAdd;
        const { nextList, skippedCount } = addItemsToList(active, [{ text }]);
        await saveActive(nextList);
        if (skippedCount) onToast?.(`"${text}" is already on ${active.name}`);
      });
    });

    stage.querySelectorAll("[data-remove-fav]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const target = btn.dataset.removeFav.toLowerCase();
        const nextFavs = (active.favorites || []).filter((f) => f.toLowerCase() !== target);
        await saveActive({ ...active, favorites: nextFavs });
      });
    });

    stage.querySelector("#list-clear-recents")?.addEventListener("click", async () => {
      if (!window.confirm(`Clear recent items for "${active.name}"?`)) return;
      await saveActive({ ...active, recents: [] });
    });

    // Sort mode
    stage.querySelector("#list-sort-select")?.addEventListener("change", async (e) => {
      await saveActive({ ...active, sortMode: e.target.value });
    });

    // Toggle check-off
    stage.querySelectorAll("[data-toggle-item]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.toggleItem;
        const nextItems = (active.items || []).map((it) =>
          it.id === id ? { ...it, checked: !it.checked } : it
        );
        await saveActive({ ...active, items: nextItems });
      });
    });

    // Star / Unstar favorite
    stage.querySelectorAll("[data-fav-item]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const text = String(btn.dataset.favItem || "").trim();
        if (!text) return;
        const low = text.toLowerCase();
        const exists = (active.favorites || []).some((f) => f.toLowerCase() === low);
        const nextFavs = exists
          ? (active.favorites || []).filter((f) => f.toLowerCase() !== low)
          : [...(active.favorites || []), text].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
        await saveActive({ ...active, favorites: nextFavs });
      });
    });

    // Inline Edit / Delete item
    stage.querySelectorAll("[data-edit-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.editingItemId = btn.dataset.editItem;
        onRerender();
        stage.querySelector('[data-save-edit-item] input[name="text"]')?.focus();
      });
    });

    stage.querySelector("[data-cancel-edit-item]")?.addEventListener("click", () => {
      uiState.editingItemId = null;
      onRerender();
    });

    stage.querySelector("[data-save-edit-item]")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const id = form.dataset.saveEditItem;
      const text = form.elements.text.value.trim();
      const note = form.elements.note.value.trim();
      if (!text) return;
      const nextItems = (active.items || []).map((it) => (it.id === id ? { ...it, text, note } : it));
      uiState.editingItemId = null;
      await saveActive({ ...active, items: nextItems, recents: pushRecent(active.recents, text) });
    });

    stage.querySelectorAll("[data-delete-item]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.deleteItem;
        if (uiState.editingItemId === id) uiState.editingItemId = null;
        const nextItems = (active.items || []).filter((it) => it.id !== id);
        await saveActive({ ...active, items: nextItems });
      });
    });

    // Checked section open state & Clear Checked
    const checkedDetails = stage.querySelector("#list-checked-details");
    checkedDetails?.addEventListener("toggle", () => {
      uiState.checkedOpen = checkedDetails.open;
    });

    stage.querySelector("#list-clear-checked")?.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const checkedCount = (active.items || []).filter((it) => it.checked).length;
      if (!checkedCount) return;
      if (!window.confirm(`Clear ${checkedCount} checked item${checkedCount === 1 ? "" : "s"} from "${active.name}"?`)) {
        return;
      }
      const nextItems = (active.items || []).filter((it) => !it.checked);
      uiState.checkedOpen = false;
      await saveActive({ ...active, items: nextItems });
    });

    // Unified Pointer/Touch Drag-to-Reorder on the ⠿ handle (works on both mobile & desktop!)
    const moveUncheckedItem = async (fromIdx, toIdx) => {
      const unchecked = (active.items || []).filter((it) => !it.checked);
      const checked = (active.items || []).filter((it) => it.checked);
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= unchecked.length || toIdx >= unchecked.length || fromIdx === toIdx) {
        return;
      }
      const [moved] = unchecked.splice(fromIdx, 1);
      unchecked.splice(toIdx, 0, moved);
      await saveActive({ ...active, items: [...unchecked, ...checked] });
    };

    const listEl = stage.querySelector("#list-active-items");
    if (listEl && active.sortMode === "manual") {
      listEl.querySelectorAll("[data-drag-handle]").forEach((handle) => {
        handle.addEventListener("pointerdown", (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          const sourceRow = handle.closest("[data-item-index]");
          if (!sourceRow) return;
          e.preventDefault();

          const fromIdx = Number(sourceRow.dataset.itemIndex);
          let targetIdx = fromIdx;
          const pointerId = e.pointerId;
          if (handle.setPointerCapture) {
            try {
              handle.setPointerCapture(pointerId);
            } catch {
              /* ignore */
            }
          }

          sourceRow.classList.add("is-dragging");
          const rows = [...listEl.querySelectorAll("[data-item-index]")];

          const clearHighlights = () => {
            rows.forEach((r) => r.classList.remove("is-drag-over", "is-drag-over-below"));
          };

          const onPointerMove = (ev) => {
            ev.preventDefault();
            const y = ev.clientY;
            let nextIdx = fromIdx;
            for (const r of rows) {
              const rect = r.getBoundingClientRect();
              const mid = rect.top + rect.height / 2;
              const rIdx = Number(r.dataset.itemIndex);
              if (y >= rect.top && y <= rect.bottom) {
                nextIdx = rIdx;
                break;
              }
              if (y < mid) {
                nextIdx = rIdx;
                break;
              }
              nextIdx = rIdx;
            }
            targetIdx = nextIdx;
            clearHighlights();
            const overRow = rows[targetIdx];
            if (overRow && targetIdx !== fromIdx) {
              overRow.classList.add(targetIdx > fromIdx ? "is-drag-over-below" : "is-drag-over");
            }
          };

          const finish = () => {
            handle.removeEventListener("pointermove", onPointerMove);
            handle.removeEventListener("pointerup", onPointerUp);
            handle.removeEventListener("pointercancel", onPointerCancel);
            sourceRow.classList.remove("is-dragging");
            clearHighlights();
            if (handle.releasePointerCapture) {
              try {
                handle.releasePointerCapture(pointerId);
              } catch {
                /* ignore */
              }
            }
          };

          const onPointerUp = () => {
            finish();
            if (targetIdx !== fromIdx) moveUncheckedItem(fromIdx, targetIdx);
          };

          const onPointerCancel = () => {
            finish();
          };

          handle.addEventListener("pointermove", onPointerMove);
          handle.addEventListener("pointerup", onPointerUp);
          handle.addEventListener("pointercancel", onPointerCancel);
        });
      });
    }
  }

  window.MoserLists = {
    makeDefaultGroceryList,
    ensureLists,
    getActiveList,
    addItemsToList,
    renderView,
    bindEvents,
  };
})();
