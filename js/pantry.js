/* ==========================================================================
   Moser Mix & Make — Feature 7: Pantry & Freezer Manager (window.MoserPantry)
   Includes quick +/- quantity steppers, Use Soon & To Make flags, search,
   location filters, Add/Edit/Delete modal, and 1-click Pantry JSON import.
   ========================================================================== */

(function () {
  const LOCATIONS = ["Pantry", "Freezer", "Fridge", "Spices", "FD"];
  const LOCATION_LABELS = {
    FD: "FD (Freeze-Dried)",
  };

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatQty(qty) {
    const n = Number(qty);
    if (!Number.isFinite(n)) return "0";
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
  }

  function deriveStatus(qty) {
    const n = Number(qty);
    if (!Number.isFinite(n) || n <= 0) return "out";
    if (n <= 1) return "low";
    return "ok";
  }

  function renderView({ items, recipes = [], locations, groceryItemNames = new Set(), uiState, canEdit, isLive }) {
    const activeLocations =
      Array.isArray(locations) && locations.length ? locations : LOCATIONS;
    if (uiState.location !== "All" && !activeLocations.includes(uiState.location)) {
      uiState.location = "All";
    }
    const recipeById = new Map((recipes || []).map((r) => [r.id, r]));
    const useSoonCount = items.filter((i) => i.useSoon).length;
    const toMakeCount = items.filter((i) => i.toMake).length;
    const lowOutCount = items.filter((i) => deriveStatus(i.qty) !== "ok").length;

    const q = (uiState.search || "").trim().toLowerCase();
    const filtered = items
      .filter((item) => {
        if (uiState.location !== "All" && item.location !== uiState.location) return false;
        if (uiState.flag === "useSoon" && !item.useSoon) return false;
        if (uiState.flag === "toMake" && !item.toMake) return false;
        if (uiState.flag === "lowOut" && deriveStatus(item.qty) === "ok") return false;
        if (q) {
          const extraLoc = item.location === "FD" ? "freeze dried freeze-dried" : "";
          const hay = `${item.name} ${item.unit} ${item.notes} ${item.location} ${extraLoc}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Float Use Soon to top when viewing All/Use Soon, then alphabetical
        if (uiState.flag === "useSoon" || uiState.sort === "useSoon") {
          if (a.useSoon !== b.useSoon) return a.useSoon ? -1 : 1;
        }
        return (a.name || "").localeCompare(b.name || "", undefined, { sensitivity: "base" });
      });

    const statusMeta = {
      ok: { label: "In Stock", cls: "status-btn--ok" },
      low: { label: "Low", cls: "status-btn--low" },
      out: { label: "Out", cls: "status-btn--out" },
    };

    const editingItem = uiState.editingId
      ? items.find((i) => String(i.id) === String(uiState.editingId)) || null
      : null;
    const editingInFiltered = Boolean(
      editingItem && filtered.some((i) => String(i.id) === String(editingItem.id))
    );
    const showTopForm = Boolean(uiState.showForm && canEdit && (!editingItem || !editingInFiltered));

    return `
      <header class="page-head page-head--row">
        <div>
          <h1 class="page-title">Pantry &amp; Freezer</h1>
          <p class="page-subtitle">
            ${items.length} tracked item${items.length === 1 ? "" : "s"}
            ${useSoonCount ? ` · <strong>${useSoonCount}</strong> use soon` : ""}
            ${toMakeCount ? ` · <strong>${toMakeCount}</strong> to make` : ""}
          </p>
        </div>
        ${
          canEdit
            ? `<div class="header-btn-group">
                 <label class="btn" style="cursor:pointer;" title="Import pantry & freezer items from JSON">
                   Import JSON
                   <input type="file" id="pantry-json-import" accept=".json,application/json" hidden />
                 </label>
                 <button type="button" class="btn btn--primary" id="pantry-add-btn">+ Add Item</button>
               </div>`
            : ""
        }
      </header>

      ${showTopForm ? renderItemForm(editingItem, recipes, activeLocations) : ""}

      <div class="toolbar toolbar--recipes">
        <div class="toolbar__top">
          <input
            type="search"
            id="pantry-search"
            class="search-input"
            placeholder="Search pantry & freezer…"
            value="${escapeHtml(uiState.search || "")}"
            aria-label="Search pantry items"
          />
        </div>

        <div class="pill-bar pill-bar--scroll" role="group" aria-label="Filter by location">
          ${["All", ...activeLocations]
            .map(
              (loc) => `
            <button type="button" class="pill ${uiState.location === loc ? "is-active" : ""}" data-pantry-loc="${escapeHtml(loc)}" ${loc === "FD" ? 'title="Freeze-Dried"' : ""}>
              ${escapeHtml(loc)}
            </button>`
            )
            .join("")}
        </div>

        <div class="pill-bar pill-bar--scroll" role="group" aria-label="Quick status flags">
          <button type="button" class="pill ${uiState.flag === "all" ? "is-active" : ""}" data-pantry-flag="all">All</button>
          <button type="button" class="pill ${uiState.flag === "useSoon" ? "is-active" : ""}" data-pantry-flag="useSoon">
            Use Soon${useSoonCount ? ` (${useSoonCount})` : ""}
          </button>
          <button type="button" class="pill ${uiState.flag === "toMake" ? "is-active" : ""}" data-pantry-flag="toMake">
            To Make${toMakeCount ? ` (${toMakeCount})` : ""}
          </button>
          <button type="button" class="pill ${uiState.flag === "lowOut" ? "is-active" : ""}" data-pantry-flag="lowOut">
            Low / Out${lowOutCount ? ` (${lowOutCount})` : ""}
          </button>
        </div>
      </div>

      <div class="pantry-list">
        ${
          filtered.length
            ? filtered
                .map((item) => {
                  if (uiState.showForm && canEdit && editingItem && String(item.id) === String(editingItem.id)) {
                    return renderItemForm(editingItem, recipes, activeLocations);
                  }
                  const s = statusMeta[deriveStatus(item.qty)] || statusMeta.ok;
                  const linkedRecipe = item.recipeId ? recipeById.get(item.recipeId) : null;
                  return `
                    <article class="pantry-row ${item.useSoon ? "pantry-row--use-soon" : ""}" data-item-id="${escapeHtml(item.id)}">
                      <div class="pantry-row__main">
                        <div class="pantry-row__title-line">
                          <span class="pantry-row__name">${escapeHtml(item.name)}</span>
                          <span class="tag">${escapeHtml(item.location)}</span>
                          ${item.unit ? `<span class="pantry-row__unit">${escapeHtml(item.unit)}</span>` : ""}
                          ${
                            linkedRecipe
                              ? `<a class="recipe-mention-link pantry-row__recipe-link" href="#recipe/${encodeURIComponent(linkedRecipe.id)}" title="Open linked recipe: ${escapeHtml(linkedRecipe.title)}">Recipe</a>`
                              : ""
                          }
                        </div>
                        ${item.notes ? `<p class="pantry-row__notes">${escapeHtml(item.notes)}</p>` : ""}
                      </div>

                      <div class="pantry-row__controls">
                        <div class="qty-stepper" aria-label="Quantity for ${escapeHtml(item.name)}">
                          ${
                            canEdit
                              ? `<button type="button" class="qty-btn" data-qty-delta="-1" data-pantry-id="${escapeHtml(item.id)}" aria-label="Decrease quantity">−</button>`
                              : ""
                          }
                          <span class="qty-value">${formatQty(item.qty)}</span>
                          ${
                            canEdit
                              ? `<button type="button" class="qty-btn" data-qty-delta="1" data-pantry-id="${escapeHtml(item.id)}" aria-label="Increase quantity">+</button>`
                              : ""
                          }
                        </div>

                        <button
                          type="button"
                          class="flag-pill ${item.useSoon ? "flag-pill--warn is-on" : ""}"
                          data-toggle-flag="useSoon"
                          data-pantry-id="${escapeHtml(item.id)}"
                          ${canEdit ? "" : "disabled"}
                          title="Flag item to use up soon"
                        >
                          Use Soon
                        </button>

                        <button
                          type="button"
                          class="flag-pill ${item.toMake ? "flag-pill--accent is-on" : ""}"
                          data-toggle-flag="toMake"
                          data-pantry-id="${escapeHtml(item.id)}"
                          ${canEdit ? "" : "disabled"}
                          title="Flag item to make or restock"
                        >
                          To Make
                        </button>

                        <span
                          class="status-badge ${s.cls}"
                          title="Auto-calculated from quantity (0 = Out, 1 = Low, 2+ = In Stock)"
                        >
                          ${s.label}
                        </span>

                        ${(() => {
                          const onList = groceryItemNames.has(String(item.name || "").trim().toLowerCase());
                          if (canEdit && onList) {
                            return `<a class="pantry-on-list-badge" href="#lists" title="Already on your Grocery list">✓ On List</a>`;
                          }
                          if (canEdit && deriveStatus(item.qty) !== "ok") {
                            return `<button type="button" class="btn btn--ghost btn--sm" data-pantry-add-list="${escapeHtml(item.name)}" title="Add to Grocery list">+ List</button>`;
                          }
                          return "";
                        })()}

                        ${
                          canEdit
                            ? `<button type="button" class="btn btn--ghost btn--sm" data-edit-pantry="${escapeHtml(item.id)}" title="Edit item">Edit</button>`
                            : ""
                        }
                      </div>
                    </article>`;
                })
                .join("")
            : `<p class="empty-state">${
                items.length === 0 && isLive
                  ? "Your pantry list is empty. Click <strong>+ Add Item</strong> or <strong>Import JSON</strong> (using <code>import/pantry-import.json</code>) to load your 89 Pantry &amp; Freezer items."
                  : "No pantry items match this filter."
              }</p>`
        }
      </div>
    `;
  }

  function renderItemForm(item, recipes = [], activeLocations = LOCATIONS) {
    const isEdit = Boolean(item);
    const defaultLoc = activeLocations[0] || "Pantry";
    const val = item || {
      id: "",
      name: "",
      location: defaultLoc,
      qty: 1,
      unit: "",
      status: "ok",
      useSoon: false,
      toMake: false,
      notes: "",
      recipeId: "",
    };
    const locOptions = activeLocations.includes(val.location)
      ? activeLocations
      : [...activeLocations, val.location];
    const recipeOptions = (recipes || [])
      .filter((r) => r && r.id && !r.menuOnly)
      .sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" }));

    return `
      <form id="pantry-item-form" class="inline-editor-card">
        <div class="inline-editor-card__head">
          <h2 class="eink-card__title" style="margin:0;">${isEdit ? "Edit Pantry Item" : "Add Pantry Item"}</h2>
          <button type="button" class="btn btn--ghost btn--sm" id="pantry-form-cancel">Cancel</button>
        </div>

        <div class="form-grid-3">
          <label class="field-label">
            <span>Item Name *</span>
            <input type="text" id="pf-name" class="field-input" value="${escapeHtml(val.name)}" placeholder="e.g. Chicken Stock" required />
          </label>
          <label class="field-label">
            <span>Location</span>
            <select id="pf-location" class="field-input">
              ${locOptions
                .map((l) => {
                  const hiddenNote = !activeLocations.includes(l) ? " (hidden filter)" : "";
                  const label = (LOCATION_LABELS[l] || l) + hiddenNote;
                  return `<option value="${escapeHtml(l)}" ${val.location === l ? "selected" : ""}>${escapeHtml(label)}</option>`;
                })
                .join("")}
            </select>
          </label>
          <label class="field-label">
            <span>Quantity <span class="field-opt">(0 Out · 1 Low · 2+ In Stock)</span></span>
            <input type="number" id="pf-qty" class="field-input" step="any" min="0" value="${formatQty(val.qty)}" />
          </label>
        </div>

        <div class="form-grid-2" style="margin-top:0.75rem;">
          <label class="field-label">
            <span>Unit / Pack Size</span>
            <input type="text" id="pf-unit" class="field-input" value="${escapeHtml(val.unit)}" placeholder="e.g. pint, quart, 2 lb, 8 oz" />
          </label>
          <label class="field-label">
            <span>Notes</span>
            <input type="text" id="pf-notes" class="field-input" value="${escapeHtml(val.notes)}" placeholder="Optional note…" />
          </label>
        </div>

        <div style="margin-top:0.75rem;">
          <label class="field-label">
            <span>Linked Recipe <span class="field-opt">(optional — e.g. link Taco Seasoning to its recipe so the stock pop-up can jump straight to making it)</span></span>
            <select id="pf-recipe" class="field-input">
              <option value="">None</option>
              ${recipeOptions
                .map(
                  (r) =>
                    `<option value="${escapeHtml(r.id)}" ${val.recipeId === r.id ? "selected" : ""}>${escapeHtml(r.title)}</option>`
                )
                .join("")}
            </select>
          </label>
        </div>

        <div class="inline-checks" style="margin-top:0.85rem;">
          <label class="inline-check">
            <input type="checkbox" id="pf-use-soon" ${val.useSoon ? "checked" : ""} />
            <span><strong>Use Soon</strong> (needs to be used up)</span>
          </label>
          <label class="inline-check">
            <input type="checkbox" id="pf-to-make" ${val.toMake ? "checked" : ""} />
            <span><strong>To Make</strong> (restock / make a batch)</span>
          </label>
        </div>

        <div class="form-actions" style="margin-top:1rem; padding-top:0.85rem;">
          <div class="form-actions__left">
            <button type="submit" class="btn btn--primary btn--sm" id="pf-save">${isEdit ? "Save Item" : "Add Item"}</button>
            <button type="button" class="btn btn--ghost btn--sm" id="pantry-form-cancel-2">Cancel</button>
          </div>
          ${isEdit ? `<button type="button" class="btn btn--danger btn--sm" id="pf-delete">Delete</button>` : ""}
        </div>
      </form>
    `;
  }

  function bindEvents(stage, { items, uiState, canEdit, onRerender, onSaveItem, onDeleteItem, onImportItems, onAddToList }) {
    const search = stage.querySelector("#pantry-search");
    if (search) {
      search.addEventListener("input", (e) => {
        uiState.search = e.target.value;
        onRerender({ resetScroll: true });
        const next = document.getElementById("pantry-search");
        if (next) {
          next.focus();
          next.setSelectionRange(next.value.length, next.value.length);
        }
      });
    }

    stage.querySelectorAll("[data-pantry-loc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.location = btn.dataset.pantryLoc;
        onRerender({ resetScroll: true });
      });
    });

    stage.querySelectorAll("[data-pantry-flag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.flag = btn.dataset.pantryFlag;
        onRerender({ resetScroll: true });
      });
    });

    stage.querySelector("#pantry-add-btn")?.addEventListener("click", () => {
      uiState.showForm = true;
      uiState.editingId = null;
      onRerender({ resetScroll: true });
      document.getElementById("pf-name")?.focus();
    });

    stage.querySelectorAll("[data-edit-pantry]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.returnScrollY = window.scrollY;
        uiState.showForm = true;
        uiState.editingId = btn.dataset.editPantry;
        onRerender();
        const formEl = document.getElementById("pantry-item-form");
        formEl?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        document.getElementById("pf-name")?.focus({ preventScroll: true });
      });
    });

    const closeForm = () => {
      const targetY = typeof uiState.returnScrollY === "number" ? uiState.returnScrollY : null;
      const lastId = uiState.editingId;
      uiState.returnScrollY = null;
      uiState.showForm = false;
      uiState.editingId = null;
      onRerender({ restoreY: targetY, focusItemId: lastId });
    };
    stage.querySelector("#pantry-form-cancel")?.addEventListener("click", closeForm);
    stage.querySelector("#pantry-form-cancel-2")?.addEventListener("click", closeForm);

    stage.querySelector("#pantry-item-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = stage.querySelector("#pf-name").value.trim();
      if (!name) return;
      const qtyVal = parseFloat(stage.querySelector("#pf-qty").value);
      const cleanQty = Number.isFinite(qtyVal) && qtyVal >= 0 ? qtyVal : 0;
      const targetY = typeof uiState.returnScrollY === "number" ? uiState.returnScrollY : null;
      const item = {
        id: uiState.editingId || undefined,
        name,
        location: stage.querySelector("#pf-location").value,
        qty: cleanQty,
        unit: stage.querySelector("#pf-unit").value.trim(),
        status: deriveStatus(cleanQty),
        useSoon: stage.querySelector("#pf-use-soon").checked,
        toMake: stage.querySelector("#pf-to-make").checked,
        notes: stage.querySelector("#pf-notes").value.trim(),
        recipeId: stage.querySelector("#pf-recipe")?.value || "",
      };
      uiState.returnScrollY = null;
      uiState.showForm = false;
      uiState.editingId = null;
      await onSaveItem(item, { restoreY: targetY });
    });

    stage.querySelector("#pf-delete")?.addEventListener("click", async () => {
      if (!uiState.editingId) return;
      const target = items.find((i) => String(i.id) === String(uiState.editingId));
      if (!window.confirm(`Remove "${target?.name || "this item"}" from Pantry?`)) return;
      const id = uiState.editingId;
      const targetY = typeof uiState.returnScrollY === "number" ? uiState.returnScrollY : null;
      uiState.returnScrollY = null;
      uiState.showForm = false;
      uiState.editingId = null;
      await onDeleteItem(id, { restoreY: targetY });
    });

    if (canEdit) {
      // Quick +/- quantity buttons
      stage.querySelectorAll("[data-qty-delta]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.pantryId;
          const delta = Number(btn.dataset.qtyDelta);
          const item = items.find((p) => String(p.id) === String(id));
          if (!item) return;
          const nextQty = Math.max(0, Number(((Number(item.qty) || 0) + delta).toFixed(2)));
          onSaveItem({ ...item, qty: nextQty, status: deriveStatus(nextQty) });
        });
      });

      // Toggle Use Soon / To Make flags
      stage.querySelectorAll("[data-toggle-flag]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const id = btn.dataset.pantryId;
          const field = btn.dataset.toggleFlag;
          const item = items.find((p) => String(p.id) === String(id));
          if (!item) return;
          onSaveItem({ ...item, [field]: !item[field] });
        });
      });

      // Quick + List button on Low / Out items (adds name only, no quantity tie-in)
      stage.querySelectorAll("[data-pantry-add-list]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const itemName = btn.dataset.pantryAddList;
          if (itemName && typeof onAddToList === "function") {
            onAddToList(itemName);
          }
        });
      });

      // Import Pantry JSON
      stage.querySelector("#pantry-json-import")?.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          const list = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed.pantry)
            ? parsed.pantry
            : null;
          if (!list || !list.length) {
            throw new Error("JSON file must contain an array or a { pantry: [...] } object.");
          }
          await onImportItems(list);
          alert(`Imported ${list.length} pantry & freezer items into Firebase!`);
        } catch (err) {
          alert(err?.message || "Could not import pantry JSON.");
        } finally {
          e.target.value = "";
        }
      });
    }
  }

  window.MoserPantry = {
    LOCATIONS,
    renderView,
    bindEvents,
  };
})();
