/* ==========================================================================
   Moser Mix & Make — Recipe Add/Edit Form, Tag-Chip Autocomplete & JSON Import
   ========================================================================== */

(function () {
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function stepsToLines(steps) {
    const out = [];
    (steps || []).forEach((step) => {
      if (typeof step === "string") {
        if (step.trim()) out.push(step.trim());
      } else if (step && step.text) {
        out.push(step.text.trim());
        (step.substeps || []).forEach((sub) => {
          if (String(sub).trim()) out.push(`  - ${String(sub).trim()}`);
        });
      }
    });
    return out.join("\n");
  }

  function linesToSteps(text) {
    const steps = [];
    String(text || "")
      .split(/\r?\n/)
      .forEach((rawLine) => {
        if (!rawLine.trim()) return;
        const isSubstep = /^(\s{2,}|\t|-\s+|\*\s+)/.test(rawLine);
        const cleaned = rawLine
          .replace(/^\s*[-*•]\s+/, "")
          .replace(/^\s*\d+[.)]\s+/, "")
          .trim();
        if (!cleaned) return;

        if (isSubstep && steps.length > 0) {
          const prev = steps[steps.length - 1];
          if (!Array.isArray(prev.substeps)) prev.substeps = [];
          prev.substeps.push(cleaned);
        } else {
          steps.push({ text: cleaned });
        }
      });
    return steps;
  }

  function linesToIngredients(text) {
    return String(text || "")
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*([-*•]|\[[ xX]?\])\s*/, "").trim())
      .filter(Boolean);
  }

  const MAX_IMAGE_DATA_BYTES = 700 * 1024; // 700 KB safe cap for inline base64 images
  const MAX_DOC_BYTES = 950 * 1024; // Safe cap under Firestore's 1 MiB document limit

  const TITLE_STOP_WORDS = new Set([
    "the", "a", "an", "and", "or", "of", "with", "for", "in", "on", "to", "my", "our",
    "best", "easy", "simple", "quick", "homemade", "classic", "favorite", "recipe", "recipes",
    "mom", "moms", "grandma", "grandmas", "style", "super", "ultimate", "perfect",
  ]);

  function stemTitleWord(word) {
    if (word.length <= 3) return word;
    if (word.endsWith("ies") && word.length > 4) return word.slice(0, -3) + "y";
    if (/(ches|shes|sses|xes|zes|oes)$/.test(word) && word.length > 5) return word.slice(0, -2);
    if (word.endsWith("s") && !word.endsWith("ss") && !word.endsWith("us")) return word.slice(0, -1);
    return word;
  }

  function normalizeTitleTokens(title) {
    const stripped = String(title || "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
    const allWords = stripped ? stripped.split(" ").map(stemTitleWord) : [];
    const sigWords = allWords.filter((w) => w.length >= 2 && !TITLE_STOP_WORDS.has(w));
    return { stripped, sigSet: new Set(sigWords.length ? sigWords : allWords) };
  }

  function findSimilarRecipes(title, existingRecipes, excludeId = "") {
    const cleanTitle = String(title || "").trim();
    if (!cleanTitle || !Array.isArray(existingRecipes) || !existingRecipes.length) return [];

    const slug = window.MoserDB?.slugify
      ? window.MoserDB.slugify(cleanTitle)
      : cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const a = normalizeTitleTokens(cleanTitle);
    const hits = [];

    for (const r of existingRecipes) {
      if (!r || (excludeId && r.id === excludeId)) continue;
      const b = normalizeTitleTokens(r.title);
      if (!b.stripped) continue;

      if ((slug && r.id === slug) || a.stripped === b.stripped) {
        hits.push({ recipe: r, kind: "exact", score: 1 });
        continue;
      }

      let overlap = 0;
      for (const w of a.sigSet) {
        if (b.sigSet.has(w)) overlap++;
      }
      const minLen = Math.min(a.sigSet.size, b.sigSet.size);
      const ratio = minLen > 0 ? overlap / minLen : 0;

      const shorter = a.stripped.length <= b.stripped.length ? a.stripped : b.stripped;
      const longer = a.stripped.length > b.stripped.length ? a.stripped : b.stripped;
      const isSub = shorter.length >= 6 && longer.includes(shorter);

      const singleStrongWord =
        minLen === 1 && overlap === 1 && [...a.sigSet].some((w) => b.sigSet.has(w) && w.length >= 5);

      if ((overlap >= 2 && ratio >= 0.6) || singleStrongWord || isSub) {
        hits.push({
          recipe: r,
          kind: "similar",
          score: isSub ? Math.max(ratio, 0.85) : ratio,
        });
      }
    }

    hits.sort((x, y) => {
      if (x.kind !== y.kind) return x.kind === "exact" ? -1 : 1;
      return y.score - x.score;
    });
    return hits.slice(0, 3);
  }

  function makeUniqueRecipeId(title, existingRecipes) {
    const base = window.MoserDB?.slugify
      ? window.MoserDB.slugify(title)
      : String(title || "recipe").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const used = new Set((existingRecipes || []).map((r) => r.id));
    if (!used.has(base)) return base;
    let n = 2;
    while (used.has(`${base}-${n}`)) n++;
    return `${base}-${n}`;
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Selected file is not a valid image."));
        img.onload = () => {
          const attempts = [
            { maxWidth: 720, quality: 0.78 },
            { maxWidth: 560, quality: 0.62 },
            { maxWidth: 440, quality: 0.5 },
          ];
          let out = "";
          for (const { maxWidth, quality } of attempts) {
            const scale = img.width > maxWidth ? maxWidth / img.width : 1;
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            canvas.getContext("2d").drawImage(img, 0, 0, w, h);
            out = canvas.toDataURL("image/jpeg", quality);
            if (out.length <= 450 * 1024) break;
          }
          if (out.length > MAX_IMAGE_DATA_BYTES) {
            reject(
              new Error(
                "That photo is still too large for Firestore's 1 MB document limit. Try a smaller photo or paste an image URL instead."
              )
            );
            return;
          }
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderRecipeForm({ recipe, isEdit, canEdit, existingRecipes }) {
    if (!canEdit) {
      return `
        <a class="back-link" href="#recipes">← Back to Recipes</a>
        <div class="callout-note">
          <strong>Editor Access Required:</strong> Sign in with an authorized Google account to add or edit recipes.
          <div style="margin-top:0.85rem;">
            <button type="button" class="btn btn--primary" data-open-auth>Sign In</button>
          </div>
        </div>
      `;
    }

    const r = recipe || {
      id: "",
      title: "",
      subtitle: "",
      tags: [],
      showOnMenu: true,
      imageUrl: "",
      meta: { prepTime: "", cookTime: "", yield: "", sourceName: "", sourceUrl: "" },
      ingredientGroups: [{ label: "", items: [] }],
      instructionGroups: [{ label: "", steps: [] }],
      notes: "",
    };

    const meta = r.meta || {};
    const hasMeta = Boolean(meta.prepTime || meta.cookTime || meta.yield || meta.sourceName || meta.sourceUrl);
    const ingGroups = r.ingredientGroups?.length ? r.ingredientGroups : [{ label: "", items: [] }];
    const instGroups = r.instructionGroups?.length ? r.instructionGroups : [{ label: "", steps: [] }];

    return `
      <div class="editor-sticky-bar">
        <a class="btn btn--ghost btn--sm" href="${isEdit ? `#recipe/${encodeURIComponent(r.id)}` : "#recipes"}">Cancel</a>
        <span class="editor-sticky-bar__title">${isEdit ? "Edit Recipe" : "New Recipe"}</span>
        <button type="submit" form="recipe-editor-form" class="btn btn--primary btn--sm" data-rf-save-btn>
          ${isEdit ? "Save" : "Save Recipe"}
        </button>
      </div>

      <header class="page-head">
        <h1 class="page-title">${isEdit ? "Edit Recipe" : "New Recipe"}</h1>
        <p class="page-subtitle">Matches our household format — only Title is required; everything else stays lightweight.</p>
      </header>

      <form id="recipe-editor-form" class="recipe-form" novalidate>
        <div class="form-section">
          <label class="field-label">
            <span>Recipe Title *</span>
            <input type="text" id="rf-title" class="field-input field-input--serif" value="${escapeHtml(r.title)}" placeholder="e.g. Grandma Moser Spaghetti" required />
          </label>
          <div id="rf-dup-warn" class="dup-warning" role="status" hidden></div>

          <label class="field-label" id="rf-subtitle-wrap" ${r.menuOnly ? "hidden" : ""}>
            <span>Short Description <span class="field-opt">(optional)</span></span>
            <input type="text" id="rf-subtitle" class="field-input" value="${escapeHtml(r.subtitle)}" placeholder="Quick summary shown on the Recipe list & recipe header" />
          </label>

          <div class="toggle-group">
            <label class="toggle-row">
              <input type="checkbox" id="rf-show-menu" ${r.showOnMenu !== false ? "checked" : ""} />
              <strong>Show on Menu</strong>
            </label>

            <label class="toggle-row toggle-row--nested" id="rf-menu-only-wrap" ${r.showOnMenu !== false ? "" : "hidden"}>
              <input type="checkbox" id="rf-menu-only" ${r.menuOnly && r.showOnMenu !== false ? "checked" : ""} />
              <strong>Menu Only</strong>
            </label>
          </div>
        </div>

        <!-- Tag-Chip Autocomplete -->
        <div class="form-section">
          <label class="field-label" for="rf-tag-input">
            <span>Tags <span class="field-opt">(pick existing or type a new tag and press Enter)</span></span>
          </label>
          <div class="tag-picker" id="rf-tag-picker">
            <div class="tag-picker__chips" id="rf-tag-chips"></div>
            <input
              type="text"
              id="rf-tag-input"
              class="tag-picker__input"
              placeholder="Add tag…"
              autocomplete="off"
              aria-autocomplete="list"
              aria-controls="rf-tag-menu"
            />
            <div class="tag-picker__menu" id="rf-tag-menu" role="listbox" hidden></div>
          </div>
        </div>

        <!-- Photo (Upload or URL) -->
        <div class="form-section">
          ${(() => {
            const builtInArt =
              r.id && window.MoserDishIcons?.MENU_IMAGES?.[r.id]
                ? window.MoserDishIcons.MENU_IMAGES[r.id]
                : "";
            const activePreview = r.imageUrl || builtInArt;
            const showingBuiltIn = !r.imageUrl && Boolean(builtInArt);
            return `
              <span class="field-label"><span>Dish Photo <span class="field-opt">(shown on the Recipe page &amp; Menu)</span></span></span>
              <div class="photo-picker">
                <div class="photo-picker__preview" id="rf-photo-preview" ${activePreview ? "" : "hidden"}>
                  <img id="rf-photo-img" src="${escapeHtml(activePreview)}" alt="Recipe preview" />
                  <div>
                    <span class="tag" id="rf-photo-source-badge" ${showingBuiltIn ? "" : "hidden"}>Built-in Artwork</span>
                    <button type="button" class="btn btn--ghost" id="rf-photo-remove" ${r.imageUrl ? "" : "hidden"}>Remove photo</button>
                  </div>
                </div>
                <div class="photo-picker__controls">
                  <label class="btn" style="cursor:pointer;">
                    Upload / Snap Photo
                    <input type="file" id="rf-photo-file" accept="image/*" hidden />
                  </label>
                  <input type="text" id="rf-image-url" class="field-input" value="${escapeHtml(r.imageUrl)}" placeholder="…or paste an image URL / path" />
                </div>
              </div>
            `;
          })()}
        </div>

        <!-- Ingredients -->
        ${(() => {
          const isSourdoughLocked = !r.menuOnly && r.framework?.type === "sourdough";
          return `
        <div class="form-section">
          <div class="form-section__head">
            <h2 class="recipe-section-title" style="margin:0; border:0; padding:0;">Ingredients</h2>
            <button type="button" class="btn btn--ghost btn--sm" id="rf-add-ing-group" ${isSourdoughLocked ? "hidden" : ""}>+ Add Ingredient Group</button>
          </div>
          <div class="callout-note rf-lock-banner" id="rf-fw-ing-lock-banner" ${isSourdoughLocked ? "" : "hidden"}>
            <div class="rf-lock-banner__row">
              <div>
                <strong>Managed by Sourdough Baker's Calculator.</strong>
                Edit flour ratios, hydration, and inclusions in the calculator so everything stays in sync.
                ${isEdit && r.id ? "" : " Save this recipe first, then open it in the calculator to adjust ratios."}
                <span class="rf-lock-banner__hint">Switch <em>Linked Framework</em> below to <strong>None</strong> if you ever want to edit ingredients manually.</span>
              </div>
              ${
                isEdit && r.id
                  ? `<a class="btn btn--sm btn--primary" href="#framework/sourdough?recipe=${encodeURIComponent(r.id)}">Open in Calculator →</a>`
                  : ""
              }
            </div>
          </div>
          <p class="field-hint" id="rf-menu-only-ing-hint" ${r.menuOnly ? "" : "hidden"}>List the key staples (e.g. Bread, Peanut butter, Jelly) so they land on your Menu Ingredient List and cross-check against your Pantry.</p>
          <div id="rf-ing-groups" class="group-stack ${isSourdoughLocked ? "is-locked" : ""}">
            ${ingGroups.map((g, idx) => renderIngredientGroupEditor(g, idx, ingGroups.length > 1)).join("")}
          </div>
        </div>`;
        })()}

        <!-- Instructions -->
        <div class="form-section" id="rf-instructions-section" ${r.menuOnly ? "hidden" : ""}>
          <div class="form-section__head">
            <h2 class="recipe-section-title" style="margin:0; border:0; padding:0;">Instructions</h2>
            <button type="button" class="btn btn--ghost btn--sm" id="rf-add-inst-group">+ Add Instruction Section</button>
          </div>
          <p class="field-hint">One step per line. Start a line with <code>- </code> or two spaces to nest it as a sub-step. Type <code>@</code> to link a recipe or <code>#</code> for a pantry item.</p>
          <div id="rf-inst-groups" class="group-stack">
            ${instGroups.map((g, idx) => renderInstructionGroupEditor(g, idx, instGroups.length > 1)).join("")}
          </div>
        </div>

        <!-- Notes -->
        <div class="form-section" id="rf-notes-section" ${r.menuOnly ? "hidden" : ""}>
          <label class="field-label">
            <span>Notes &amp; Tips <span class="field-opt">(optional · type <code>@</code> for a recipe or <code>#</code> for pantry)</span></span>
            <textarea id="rf-notes" class="field-textarea" rows="4" data-mention-enabled placeholder="Variations, storage tips, or notes for next time…">${escapeHtml(r.notes)}</textarea>
          </label>
        </div>

        <!-- Optional Metadata & Linked Framework -->
        <details class="form-details" id="rf-details-section" ${hasMeta || r.framework?.type ? "open" : ""} ${r.menuOnly ? "hidden" : ""}>
          <summary>Optional Details (Time, Yield, Source, Linked Framework)</summary>
          <div class="form-grid-3">
            <label class="field-label">
              <span>Prep Time</span>
              <input type="text" id="rf-prep" class="field-input" value="${escapeHtml(meta.prepTime)}" placeholder="e.g. 15 min" />
            </label>
            <label class="field-label">
              <span>Cook Time</span>
              <input type="text" id="rf-cook" class="field-input" value="${escapeHtml(meta.cookTime)}" placeholder="e.g. 30 min" />
            </label>
            <label class="field-label">
              <span>Yield</span>
              <input type="text" id="rf-yield" class="field-input" value="${escapeHtml(meta.yield)}" placeholder="e.g. 4 servings" />
            </label>
          </div>
          <div class="form-grid-3" style="margin-top:0.75rem;">
            <div class="field-label">
              <label for="rf-source-name"><span>Source Name</span></label>
              <div class="tag-picker tag-picker--single" id="rf-source-picker">
                <input
                  type="text"
                  id="rf-source-name"
                  class="tag-picker__input"
                  value="${escapeHtml(meta.sourceName)}"
                  placeholder="Pick or type a source…"
                  autocomplete="off"
                  aria-autocomplete="list"
                  aria-controls="rf-source-menu"
                />
                <button
                  type="button"
                  class="tag-picker__clear"
                  id="rf-source-clear"
                  aria-label="Clear source"
                  title="Clear source"
                  ${meta.sourceName ? "" : "hidden"}
                >×</button>
                <div class="tag-picker__menu" id="rf-source-menu" role="listbox" hidden></div>
              </div>
            </div>
            <label class="field-label">
              <span>Source URL</span>
              <input type="url" id="rf-source-url" class="field-input" value="${escapeHtml(meta.sourceUrl)}" placeholder="https://…" />
            </label>
            <label class="field-label">
              <span>Linked Framework</span>
              <select id="rf-framework-type" class="field-input">
                <option value="">None</option>
                <option value="sourdough" ${r.framework?.type === "sourdough" ? "selected" : ""}>Sourdough Baker's Calculator</option>
              </select>
            </label>
          </div>
        </details>

        <p class="modal-error" id="rf-error" role="alert" hidden></p>

        <div class="form-actions">
          <div class="form-actions__left">
            <button type="submit" class="btn btn--primary" data-rf-save-btn>
              ${isEdit ? "Save Changes" : "Save Recipe"}
            </button>
            <a class="btn btn--ghost" href="${isEdit ? `#recipe/${encodeURIComponent(r.id)}` : "#recipes"}">Cancel</a>
          </div>
          ${isEdit ? `<button type="button" class="btn btn--danger" id="rf-delete-btn">Delete Recipe</button>` : ""}
        </div>
      </form>
    `;
  }

  function renderIngredientGroupEditor(group, index, showRemove) {
    const itemsText = (group.items || []).join("\n");
    return `
      <div class="group-box" data-ing-group>
        <div class="group-box__top">
          <input
            type="text"
            class="field-input field-input--sm"
            data-group-label
            value="${escapeHtml(group.label || "")}"
            placeholder="Optional group heading (e.g. Mix, Sauce, Dough)"
          />
          ${showRemove ? `<button type="button" class="btn btn--ghost btn--sm" data-remove-group>Remove</button>` : ""}
        </div>
        <textarea
          class="field-textarea"
          rows="6"
          data-group-items
          data-mention-enabled
          placeholder="One ingredient per line (type @ for recipe or # for pantry)&#10;e.g. 1 lb #Ground Beef"
        >${escapeHtml(itemsText)}</textarea>
      </div>
    `;
  }

  function renderInstructionGroupEditor(group, index, showRemove) {
    const stepsText = stepsToLines(group.steps);
    return `
      <div class="group-box" data-inst-group>
        <div class="group-box__top">
          <input
            type="text"
            class="field-input field-input--sm"
            data-group-label
            value="${escapeHtml(group.label || "")}"
            placeholder="Optional section heading (e.g. Freezer Instructions)"
          />
          ${showRemove ? `<button type="button" class="btn btn--ghost btn--sm" data-remove-group>Remove</button>` : ""}
        </div>
        <textarea
          class="field-textarea"
          rows="7"
          data-group-steps
          data-mention-enabled
          placeholder="One step per line (type @ for recipe or # for pantry)&#10;1. Mix dry ingredients&#10;2. At the same time:&#10;  - Boil pasta&#10;  - Brown beef"
        >${escapeHtml(stepsText)}</textarea>
      </div>
    `;
  }

  function bindRecipeForm(stage, { recipe, isEdit, masterTags, existingRecipes, pantry, onSaved, onDeleted }) {
    const form = stage.querySelector("#recipe-editor-form");
    if (!form) return { isDirty: () => false, markClean: () => {}, cleanup: () => {} };

    /* --- Unsaved Changes Guard & @Recipe / #Pantry Mention Picker --- */
    let dirty = false;
    const markDirty = () => {
      dirty = true;
    };
    const mentionPicker = window.MoserMentions
      ? window.MoserMentions.attachMentionPicker(stage, {
          getRecipes: () => existingRecipes || [],
          getPantry: () => pantry || [],
          excludeRecipeId: recipe?.id || null,
          onInserted: markDirty,
        })
      : { close: () => {}, cleanup: () => {} };
    const onBeforeUnload = (e) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    form.addEventListener("input", markDirty);
    form.addEventListener("change", markDirty);

    /* --- Live Similar / Duplicate Recipe Warning --- */
    const titleInput = stage.querySelector("#rf-title");
    const dupWarnEl = stage.querySelector("#rf-dup-warn");
    const updateDupWarning = () => {
      if (!dupWarnEl) return;
      const matches = findSimilarRecipes(titleInput.value, existingRecipes || [], isEdit ? recipe?.id : "");
      if (!matches.length) {
        dupWarnEl.hidden = true;
        dupWarnEl.innerHTML = "";
        return;
      }
      const hasExact = matches.some((m) => m.kind === "exact");
      const links = matches
        .map(
          (m) =>
            `<a href="#recipe/${encodeURIComponent(m.recipe.id)}" target="_blank" rel="noopener">${escapeHtml(m.recipe.title)}</a>`
        )
        .join(", ");
      dupWarnEl.innerHTML = hasExact
        ? `<strong>Already in your cookbook:</strong> ${links}. ${
            isEdit ? "" : "Saving will ask before creating a separate copy so nothing gets overwritten."
          }`
        : `<strong>Similar recipe${matches.length === 1 ? "" : "s"} found:</strong> ${links} <span class="field-opt">(opens in new tab)</span>`;
      dupWarnEl.hidden = false;
    };
    titleInput?.addEventListener("input", updateDupWarning);
    updateDupWarning();

    /* --- Show on Menu -> Menu Only (Basic Meal) Simplified Mode --- */
    const showMenuCb = stage.querySelector("#rf-show-menu");
    const menuOnlyWrap = stage.querySelector("#rf-menu-only-wrap");
    const menuOnlyCb = stage.querySelector("#rf-menu-only");
    const subtitleWrap = stage.querySelector("#rf-subtitle-wrap");
    const instSection = stage.querySelector("#rf-instructions-section");
    const notesSection = stage.querySelector("#rf-notes-section");
    const detailsSection = stage.querySelector("#rf-details-section");
    const menuOnlyIngHint = stage.querySelector("#rf-menu-only-ing-hint");

    const syncMenuOnlyUI = () => {
      const onMenu = Boolean(showMenuCb?.checked);
      if (menuOnlyWrap) menuOnlyWrap.hidden = !onMenu;
      if (!onMenu && menuOnlyCb) menuOnlyCb.checked = false;
      const isMenuOnly = onMenu && Boolean(menuOnlyCb?.checked);
      if (subtitleWrap) subtitleWrap.hidden = isMenuOnly;
      if (instSection) instSection.hidden = isMenuOnly;
      if (notesSection) notesSection.hidden = isMenuOnly;
      if (detailsSection) detailsSection.hidden = isMenuOnly;
      if (menuOnlyIngHint) menuOnlyIngHint.hidden = !isMenuOnly;
      syncFrameworkLockUI();
    };

    const fwTypeSelect = stage.querySelector("#rf-framework-type");
    const fwLockBanner = stage.querySelector("#rf-fw-ing-lock-banner");
    const addIngGroupBtn = stage.querySelector("#rf-add-ing-group");
    const ingGroupsEl = stage.querySelector("#rf-ing-groups");

    function syncFrameworkLockUI() {
      const isMenuOnly = Boolean(showMenuCb?.checked && menuOnlyCb?.checked);
      const locked = !isMenuOnly && fwTypeSelect?.value === "sourdough";
      if (fwLockBanner) fwLockBanner.hidden = !locked;
      if (addIngGroupBtn) addIngGroupBtn.hidden = locked;
      if (ingGroupsEl) {
        ingGroupsEl.classList.toggle("is-locked", locked);
        ingGroupsEl.querySelectorAll("input, textarea, button").forEach((el) => {
          el.disabled = locked;
        });
      }
    }

    showMenuCb?.addEventListener("change", syncMenuOnlyUI);
    menuOnlyCb?.addEventListener("change", syncMenuOnlyUI);
    fwTypeSelect?.addEventListener("change", syncFrameworkLockUI);
    syncMenuOnlyUI();

    /* --- Tag-Chip Autocomplete & Source Autocomplete (Unified Dropdown) --- */
    const selectedTags = [...(recipe?.tags || [])];
    const allSuggestions = [...new Set([...(masterTags || []), ...selectedTags])];
    const chipsEl = stage.querySelector("#rf-tag-chips");
    const tagInput = stage.querySelector("#rf-tag-input");
    const tagMenu = stage.querySelector("#rf-tag-menu");
    const tagPicker = stage.querySelector("#rf-tag-picker");

    const knownSources = [
      ...new Set(
        (existingRecipes || [])
          .map((item) => String(item?.meta?.sourceName || "").trim())
          .filter(Boolean)
      ),
    ].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    const sourcePicker = stage.querySelector("#rf-source-picker");
    const sourceInput = stage.querySelector("#rf-source-name");
    const sourceClear = stage.querySelector("#rf-source-clear");
    const sourceMenu = stage.querySelector("#rf-source-menu");

    function positionPickerMenu(pickerEl, menuEl) {
      if (!pickerEl || !menuEl || typeof window === "undefined") return;
      const rect = pickerEl.getBoundingClientRect();
      const spaceBelow = (window.innerHeight || 800) - rect.bottom;
      menuEl.classList.toggle("is-up", spaceBelow < 190 && rect.top > spaceBelow);
    }

    function closeTagMenu(blurInput = false) {
      if (tagMenu) tagMenu.hidden = true;
      if (blurInput && tagInput) tagInput.blur();
    }

    function closeSourceMenu(blurInput = false) {
      if (sourceMenu) sourceMenu.hidden = true;
      if (blurInput && sourceInput) sourceInput.blur();
    }

    function renderChips() {
      chipsEl.innerHTML = selectedTags
        .map(
          (t) => `
          <span class="tag-chip">
            <span>${escapeHtml(t)}</span>
            <button type="button" class="tag-chip__remove" data-remove-tag="${escapeHtml(t)}" aria-label="Remove ${escapeHtml(t)}">×</button>
          </span>`
        )
        .join("");
    }

    function addTag(raw) {
      const clean = String(raw || "").trim().replace(/,+$/, "");
      if (!clean) return;
      const existing = allSuggestions.find((t) => t.toLowerCase() === clean.toLowerCase());
      const canonical = existing || clean;
      if (!selectedTags.some((t) => t.toLowerCase() === canonical.toLowerCase())) {
        selectedTags.push(canonical);
        markDirty();
      }
      if (!existing) allSuggestions.push(canonical);
      tagInput.value = "";
      renderChips();
      renderTagDropdown();
    }

    function renderTagDropdown() {
      const q = tagInput.value.trim().toLowerCase();
      const matches = allSuggestions.filter(
        (t) =>
          !selectedTags.some((s) => s.toLowerCase() === t.toLowerCase()) &&
          (!q || t.toLowerCase().includes(q))
      );
      const exactExists = allSuggestions.some((t) => t.toLowerCase() === q);

      if (!matches.length && (!q || exactExists)) {
        closeTagMenu(false);
        return;
      }

      const itemsHtml = matches
        .slice(0, 12)
        .map(
          (t) => `
          <button type="button" class="tag-picker__option" role="option" data-pick-tag="${escapeHtml(t)}">
            ${escapeHtml(t)}
          </button>`
        )
        .join("");

      const createHtml =
        q && !exactExists
          ? `<button type="button" class="tag-picker__option tag-picker__option--create" role="option" data-pick-tag="${escapeHtml(tagInput.value.trim())}">
               + Create tag "<strong>${escapeHtml(tagInput.value.trim())}</strong>"
             </button>`
          : "";

      tagMenu.innerHTML =
        `<div class="tag-picker__menu-head"><span>Tags</span><button type="button" class="tag-picker__close" data-close-tag-menu>Done</button></div>` +
        `<div class="tag-picker__menu-list">${itemsHtml}${createHtml}</div>`;
      positionPickerMenu(tagPicker, tagMenu);
      tagMenu.hidden = false;
    }

    function syncSourceClear() {
      if (sourceClear && sourceInput) {
        sourceClear.hidden = !sourceInput.value.trim();
      }
    }

    function renderSourceDropdown() {
      if (!sourceInput || !sourceMenu) return;
      const rawVal = sourceInput.value.trim();
      const q = rawVal.toLowerCase();
      const matches = knownSources.filter((s) => !q || s.toLowerCase().includes(q));
      const exactExists = knownSources.some((s) => s.toLowerCase() === q);

      if (!matches.length && (!q || exactExists)) {
        closeSourceMenu(false);
        return;
      }

      const itemsHtml = matches
        .map(
          (s) => `
          <button type="button" class="tag-picker__option ${s.toLowerCase() === q ? "is-selected" : ""}" role="option" data-pick-source="${escapeHtml(s)}">
            ${escapeHtml(s)}
          </button>`
        )
        .join("");

      const createHtml =
        rawVal && !exactExists
          ? `<button type="button" class="tag-picker__option tag-picker__option--create" role="option" data-pick-source="${escapeHtml(rawVal)}">
               + Use source "<strong>${escapeHtml(rawVal)}</strong>"
             </button>`
          : "";

      sourceMenu.innerHTML =
        `<div class="tag-picker__menu-head"><span>Sources</span><button type="button" class="tag-picker__close" data-close-source-menu>Done</button></div>` +
        `<div class="tag-picker__menu-list">${itemsHtml}${createHtml}</div>`;
      positionPickerMenu(sourcePicker, sourceMenu);
      sourceMenu.hidden = false;
    }

    function selectSource(val) {
      if (!sourceInput) return;
      const clean = String(val || "").trim();
      sourceInput.value = clean;
      if (clean && !knownSources.some((s) => s.toLowerCase() === clean.toLowerCase())) {
        knownSources.push(clean);
        knownSources.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
      }
      syncSourceClear();
      markDirty();
      closeSourceMenu(true);
    }

    chipsEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-remove-tag]");
      if (!btn) return;
      e.stopPropagation();
      const idx = selectedTags.indexOf(btn.dataset.removeTag);
      if (idx >= 0) {
        selectedTags.splice(idx, 1);
        markDirty();
      }
      renderChips();
      if (!tagMenu.hidden) renderTagDropdown();
    });

    tagPicker.addEventListener("click", (e) => {
      if (e.target.closest(".tag-picker__menu") || e.target.closest("[data-remove-tag]")) return;
      tagInput.focus();
      renderTagDropdown();
    });
    tagInput.addEventListener("focus", () => {
      closeSourceMenu(false);
      renderTagDropdown();
    });
    tagInput.addEventListener("input", renderTagDropdown);
    tagInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === ",") {
        e.preventDefault();
        if (tagInput.value.trim()) addTag(tagInput.value);
      } else if (e.key === "Backspace" && !tagInput.value && selectedTags.length) {
        selectedTags.pop();
        renderChips();
        renderTagDropdown();
      } else if (e.key === "Escape") {
        closeTagMenu(true);
      }
    });

    tagMenu.addEventListener("mousedown", (e) => {
      const closeBtn = e.target.closest("[data-close-tag-menu]");
      if (closeBtn) {
        e.preventDefault();
        e.stopPropagation();
        closeTagMenu(true);
        return;
      }
      const opt = e.target.closest("[data-pick-tag]");
      if (!opt) return;
      e.preventDefault();
      addTag(opt.dataset.pickTag);
    });

    if (sourcePicker && sourceInput && sourceMenu) {
      sourcePicker.addEventListener("click", (e) => {
        if (e.target.closest(".tag-picker__menu") || e.target.closest("#rf-source-clear")) return;
        sourceInput.focus();
        renderSourceDropdown();
      });
      sourceInput.addEventListener("focus", () => {
        closeTagMenu(false);
        renderSourceDropdown();
      });
      sourceInput.addEventListener("input", () => {
        syncSourceClear();
        renderSourceDropdown();
      });
      sourceInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          selectSource(sourceInput.value);
        } else if (e.key === "Escape") {
          closeSourceMenu(true);
        }
      });
      sourceClear?.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        sourceInput.value = "";
        syncSourceClear();
        markDirty();
        closeSourceMenu(false);
      });
      sourceMenu.addEventListener("mousedown", (e) => {
        const closeBtn = e.target.closest("[data-close-source-menu]");
        if (closeBtn) {
          e.preventDefault();
          e.stopPropagation();
          closeSourceMenu(true);
          return;
        }
        const opt = e.target.closest("[data-pick-source]");
        if (!opt) return;
        e.preventDefault();
        selectSource(opt.dataset.pickSource);
      });
      syncSourceClear();
    }

    const onDocPointerDown = (e) => {
      if (tagPicker && !tagPicker.contains(e.target)) closeTagMenu(false);
      if (sourcePicker && !sourcePicker.contains(e.target)) closeSourceMenu(false);
    };
    document.addEventListener("pointerdown", onDocPointerDown, { passive: true });

    renderChips();

    /* --- Photo Upload / URL Preview --- */
    const photoFile = stage.querySelector("#rf-photo-file");
    const imageUrlInput = stage.querySelector("#rf-image-url");
    const previewBox = stage.querySelector("#rf-photo-preview");
    const previewImg = stage.querySelector("#rf-photo-img");
    const removePhotoBtn = stage.querySelector("#rf-photo-remove");
    const photoBadge = stage.querySelector("#rf-photo-source-badge");
    const builtInArt =
      recipe?.id && window.MoserDishIcons?.MENU_IMAGES?.[recipe.id]
        ? window.MoserDishIcons.MENU_IMAGES[recipe.id]
        : "";
    const errEl = stage.querySelector("#rf-error");

    const showErr = (msg) => {
      errEl.textContent = msg;
      errEl.hidden = !msg;
    };

    function syncPhotoPreview(url) {
      const clean = String(url || "").trim();
      const displaySrc = clean || builtInArt;
      if (displaySrc) {
        previewImg.src = displaySrc;
        previewBox.hidden = false;
      } else {
        previewImg.removeAttribute("src");
        previewBox.hidden = true;
      }
      if (removePhotoBtn) removePhotoBtn.hidden = !clean;
      if (photoBadge) photoBadge.hidden = Boolean(clean) || !builtInArt;
    }

    photoFile?.addEventListener("change", async () => {
      const file = photoFile.files?.[0];
      if (!file) return;
      showErr("");
      try {
        const compressed = await compressImageFile(file);
        imageUrlInput.value = compressed;
        syncPhotoPreview(compressed);
        markDirty();
      } catch (err) {
        showErr(err?.message || "Could not process photo.");
      }
    });

    imageUrlInput?.addEventListener("input", () => {
      const val = imageUrlInput.value.trim();
      if (val.length > MAX_IMAGE_DATA_BYTES) {
        showErr("That image is too large for Firebase's 1 MB limit. Upload it via 'Upload / Snap Photo' to compress it, or use a web image URL.");
      } else {
        showErr("");
      }
      syncPhotoPreview(val);
    });
    removePhotoBtn?.addEventListener("click", () => {
      imageUrlInput.value = "";
      if (photoFile) photoFile.value = "";
      syncPhotoPreview("");
      showErr("");
      markDirty();
    });

    /* --- Dynamic Ingredient / Instruction Groups --- */
    const ingContainer = stage.querySelector("#rf-ing-groups");
    const instContainer = stage.querySelector("#rf-inst-groups");

    stage.querySelector("#rf-add-ing-group")?.addEventListener("click", () => {
      ingContainer.insertAdjacentHTML(
        "beforeend",
        renderIngredientGroupEditor({ label: "", items: [] }, ingContainer.children.length, true)
      );
      markDirty();
    });

    stage.querySelector("#rf-add-inst-group")?.addEventListener("click", () => {
      instContainer.insertAdjacentHTML(
        "beforeend",
        renderInstructionGroupEditor({ label: "", steps: [] }, instContainer.children.length, true)
      );
      markDirty();
    });

    [ingContainer, instContainer].forEach((box) => {
      box.addEventListener("click", (e) => {
        const rm = e.target.closest("[data-remove-group]");
        if (!rm) return;
        if (box.children.length > 1) {
          rm.closest(".group-box")?.remove();
          markDirty();
        }
      });
    });

    /* --- Menu Dish Icon Picker --- */
    const iconInput = stage.querySelector("#rf-illustration");
    const iconSummary = stage.querySelector("#rf-icon-summary");
    stage.querySelectorAll("[data-pick-icon]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.pickIcon || "";
        if (iconInput) iconInput.value = val;
        if (iconSummary) iconSummary.textContent = `(${btn.dataset.pickLabel || "Auto from title"})`;
        stage.querySelectorAll("[data-pick-icon]").forEach((b) => b.classList.toggle("is-selected", b === btn));
        markDirty();
      });
    });

    /* --- Submit Save --- */
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      showErr("");

      // Commit any half-typed tag in the input box
      if (tagInput.value.trim()) addTag(tagInput.value);

      const title = stage.querySelector("#rf-title").value.trim();
      if (!title) {
        showErr("Please enter a recipe title.");
        stage.querySelector("#rf-title").focus();
        return;
      }

      const ingredientGroups = [...ingContainer.querySelectorAll("[data-ing-group]")]
        .map((el) => ({
          label: el.querySelector("[data-group-label]").value.trim(),
          items: linesToIngredients(el.querySelector("[data-group-items]").value),
        }))
        .filter((g) => g.items.length > 0 || g.label);

      const instructionGroups = [...instContainer.querySelectorAll("[data-inst-group]")]
        .map((el) => ({
          label: el.querySelector("[data-group-label]").value.trim(),
          steps: linesToSteps(el.querySelector("[data-group-steps]").value),
        }))
        .filter((g) => g.steps.length > 0 || g.label);

      const showOnMenuVal = stage.querySelector("#rf-show-menu").checked;
      const menuOnlyVal = showOnMenuVal && Boolean(stage.querySelector("#rf-menu-only")?.checked);
      const notesVal = menuOnlyVal ? "" : stage.querySelector("#rf-notes").value.trim();

      const fwType = stage.querySelector("#rf-framework-type")?.value || "";
      let fwParams = recipe?.framework?.type === fwType ? { ...(recipe.framework.params || {}) } : {};
      if (fwType === "sourdough" && Object.keys(fwParams).length) {
        fwParams = { ...fwParams, notes: notesVal };
      }
      const framework = fwType
        ? {
            type: fwType,
            params: fwParams,
          }
        : null;

      let recipeId = isEdit && recipe?.id ? recipe.id : window.MoserDB.slugify(title);
      if (!isEdit && Array.isArray(existingRecipes)) {
        const exactExisting = existingRecipes.find((r) => r.id === recipeId);
        if (exactExisting) {
          const ok = window.confirm(
            `A recipe named "${exactExisting.title}" already exists.\n\nClick OK to save this as a separate new copy (without overwriting the existing recipe), or Cancel to edit the title.`
          );
          if (!ok) {
            titleInput?.focus();
            return;
          }
          recipeId = makeUniqueRecipeId(title, existingRecipes);
        }
      }

      const imageVal = imageUrlInput.value.trim();
      if (imageVal.length > MAX_IMAGE_DATA_BYTES) {
        showErr("Photo data is too large for Firebase's 1 MB document limit. Re-upload via 'Upload / Snap Photo' to compress it, or use an image URL.");
        return;
      }

      const payload = {
        id: recipeId,
        title,
        subtitle: menuOnlyVal ? "" : stage.querySelector("#rf-subtitle").value.trim(),
        tags: selectedTags,
        showOnMenu: showOnMenuVal,
        menuOnly: menuOnlyVal,
        favorite: Boolean(recipe?.favorite),
        illustration: stage.querySelector("#rf-illustration")?.value.trim() || "",
        imageUrl: imageVal,
        framework: menuOnlyVal ? null : framework,
        meta: menuOnlyVal
          ? { prepTime: "", cookTime: "", yield: "", sourceName: "", sourceUrl: "" }
          : {
              prepTime: stage.querySelector("#rf-prep").value.trim(),
              cookTime: stage.querySelector("#rf-cook").value.trim(),
              yield: stage.querySelector("#rf-yield").value.trim(),
              sourceName: stage.querySelector("#rf-source-name").value.trim(),
              sourceUrl: stage.querySelector("#rf-source-url").value.trim(),
            },
        ingredientGroups,
        instructionGroups: menuOnlyVal ? [] : instructionGroups,
        notes: notesVal,
        cookLog: Array.isArray(recipe?.cookLog) ? recipe.cookLog : [],
        createdAt: isEdit ? recipe?.createdAt : undefined,
      };

      const docBytes = new Blob([JSON.stringify(payload)]).size;
      if (docBytes > MAX_DOC_BYTES) {
        showErr(
          `This recipe (${Math.round(docBytes / 1024)} KB) is too large for Firebase's 1 MB document limit. Try removing or re-uploading the dish photo.`
        );
        return;
      }

      const saveBtns = [...stage.querySelectorAll("[data-rf-save-btn]")];
      saveBtns.forEach((b) => {
        b.disabled = true;
        b.dataset.origLabel = b.textContent;
        b.textContent = "Saving…";
      });

      try {
        const saved = await window.MoserDB.saveRecipe(payload);
        dirty = false;
        mentionPicker.cleanup();
        document.removeEventListener("pointerdown", onDocPointerDown);
        window.removeEventListener("beforeunload", onBeforeUnload);
        onSaved(saved);
      } catch (err) {
        showErr(err?.message || "Could not save recipe to Firebase.");
        saveBtns.forEach((b) => {
          b.disabled = false;
          b.textContent = b.dataset.origLabel || "Save";
        });
      }
    });

    /* --- Delete Recipe --- */
    stage.querySelector("#rf-delete-btn")?.addEventListener("click", async () => {
      if (!recipe?.id) return;
      if (!window.confirm(`Delete "${recipe.title}" permanently?`)) return;
      try {
        await window.MoserDB.deleteRecipe(recipe.id);
        dirty = false;
        mentionPicker.cleanup();
        document.removeEventListener("pointerdown", onDocPointerDown);
        window.removeEventListener("beforeunload", onBeforeUnload);
        onDeleted(recipe.id);
      } catch (err) {
        showErr(err?.message || "Could not delete recipe.");
      }
    });

    return {
      isDirty: () => dirty,
      markClean: () => {
        dirty = false;
      },
      cleanup: () => {
        dirty = false;
        mentionPicker.cleanup();
        document.removeEventListener("pointerdown", onDocPointerDown);
        window.removeEventListener("beforeunload", onBeforeUnload);
      },
    };
  }

  window.MoserRecipeForm = {
    renderRecipeForm,
    bindRecipeForm,
    findSimilarRecipes,
    makeUniqueRecipeId,
  };
})();
