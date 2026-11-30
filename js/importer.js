/* ==========================================================================
   Moser Mix & Make — Feature 9: No-AI Recipe Importer (URL, Text, JSON)
   Extracts Schema.org JSON-LD recipes from blog URLs (no AI needed), parses
   pasted plain-text recipes, and handles single/batch JSON recipe imports.
   ========================================================================== */

(function () {
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function decodeEntities(str) {
    const ta = document.createElement("textarea");
    ta.innerHTML = String(str || "").replace(/<[^>]+>/g, " ");
    return ta.value.replace(/\s+/g, " ").trim();
  }

  function isoDuration(iso) {
    if (!iso || typeof iso !== "string") return "";
    const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?$/i);
    if (!m) return iso;
    const h = Number(m[1] || 0);
    const min = Number(m[2] || 0);
    if (h && min) return `${h} hr ${min} min`;
    if (h) return `${h} hr`;
    if (min) return `${min} min`;
    return "";
  }

  /* ------------------------------------------------------------------------
     No-AI Schema.org JSON-LD Extractor (works on ~90% of recipe blogs)
     ------------------------------------------------------------------------ */

  function findRecipeNode(obj) {
    if (!obj || typeof obj !== "object") return null;
    if (Array.isArray(obj)) {
      for (const item of obj) {
        const hit = findRecipeNode(item);
        if (hit) return hit;
      }
      return null;
    }
    const t = obj["@type"];
    if (t === "Recipe" || (Array.isArray(t) && t.includes("Recipe"))) return obj;
    if (obj["@graph"]) return findRecipeNode(obj["@graph"]);
    return null;
  }

  function parseHtmlForRecipe(html, sourceUrl) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    let rec = null;

    for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const parsed = JSON.parse(script.textContent || "");
        rec = findRecipeNode(parsed);
        if (rec) break;
      } catch {
        /* try next JSON-LD block */
      }
    }

    if (!rec) {
      throw new Error(
        "No structured recipe data (Schema.org JSON-LD) found on that page. Try copying the recipe text and using the 'Paste Text' tab!"
      );
    }

    // Try WPRM grouped ingredients first for richer grouping
    const ingredientGroups = [];
    const wprmGroups = doc.querySelectorAll(".wprm-recipe-ingredient-group");
    if (wprmGroups.length) {
      wprmGroups.forEach((grp) => {
        const label = decodeEntities(grp.querySelector("h4, .wprm-recipe-group-name")?.textContent || "").replace(/:$/, "");
        const items = [...grp.querySelectorAll(".wprm-recipe-ingredient")]
          .map((li) => decodeEntities(li.textContent).replace(/^[▢☐□]\s*/, "").trim())
          .filter(Boolean);
        if (items.length) ingredientGroups.push({ label, items });
      });
    }
    if (!ingredientGroups.length && Array.isArray(rec.recipeIngredient)) {
      ingredientGroups.push({
        label: "",
        items: rec.recipeIngredient.map((x) => decodeEntities(x)).filter(Boolean),
      });
    }

    // Instructions (supports HowToSection groups)
    const instructionGroups = [];
    const rawInst = Array.isArray(rec.recipeInstructions)
      ? rec.recipeInstructions
      : rec.recipeInstructions
      ? [rec.recipeInstructions]
      : [];
    for (const item of rawInst) {
      if (item && item["@type"] === "HowToSection") {
        const label = decodeEntities(item.name || "").replace(/:$/, "");
        const steps = (item.itemListElement || [])
          .map((st) => ({ text: decodeEntities(typeof st === "string" ? st : st.text) }))
          .filter((s) => s.text);
        if (steps.length) instructionGroups.push({ label, steps });
      } else {
        const text = decodeEntities(typeof item === "string" ? item : item?.text);
        if (!text) continue;
        if (!instructionGroups.length || instructionGroups[instructionGroups.length - 1].label !== "") {
          instructionGroups.push({ label: "", steps: [] });
        }
        instructionGroups[instructionGroups.length - 1].steps.push({ text });
      }
    }

    const title = decodeEntities(rec.name) || "Imported Recipe";
    const imageVal = Array.isArray(rec.image)
      ? typeof rec.image[0] === "string"
        ? rec.image[0]
        : rec.image[0]?.url || ""
      : typeof rec.image === "object"
      ? rec.image?.url || ""
      : rec.image || "";
    const yieldVal = Array.isArray(rec.recipeYield) ? rec.recipeYield[0] : rec.recipeYield || "";
    const authorName = Array.isArray(rec.author)
      ? rec.author[0]?.name || ""
      : typeof rec.author === "object"
      ? rec.author?.name || ""
      : rec.author || "";

    let hostName = "";
    try {
      hostName = new URL(sourceUrl).hostname.replace(/^www\./, "");
    } catch {
      /* ignore */
    }

    return {
      id: window.MoserDB.slugify(title),
      title,
      subtitle: decodeEntities(rec.description).slice(0, 180),
      tags: [],
      showOnMenu: true,
      imageUrl: imageVal,
      framework: null,
      meta: {
        prepTime: isoDuration(rec.prepTime),
        cookTime: isoDuration(rec.cookTime),
        yield: decodeEntities(yieldVal),
        sourceName: decodeEntities(authorName) || hostName,
        sourceUrl,
      },
      ingredientGroups,
      instructionGroups,
      notes: "",
    };
  }

  async function fetchRecipeFromUrl(url) {
    const cleanUrl = String(url || "").trim();
    if (!/^https?:\/\//i.test(cleanUrl)) {
      throw new Error("Please enter a full URL starting with https://");
    }

    // Try lightweight read-only CORS proxies so a static GitHub Pages app can fetch recipe blogs
    const endpoints = [
      `https://api.allorigins.win/raw?url=${encodeURIComponent(cleanUrl)}`,
      `https://corsproxy.io/?url=${encodeURIComponent(cleanUrl)}`,
    ];

    let lastErr = null;
    for (const ep of endpoints) {
      try {
        const res = await fetch(ep);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const html = await res.text();
        if (html && html.length > 500) {
          return parseHtmlForRecipe(html, cleanUrl);
        }
      } catch (err) {
        lastErr = err;
      }
    }

    throw new Error(
      `That site blocked direct browser fetching (${lastErr?.message || "CORS"}). Copy the recipe text from the site and drop it into the 'Paste Text' tab instead!`
    );
  }

  /* ------------------------------------------------------------------------
     Deterministic Plain-Text Recipe Parser (Zero AI, Works Offline)
     ------------------------------------------------------------------------ */

  function parsePlainTextRecipe(rawText, sourceUrl = "") {
    const lines = String(rawText || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (!lines.length) throw new Error("Paste some recipe text first.");

    let title = lines[0].replace(/^recipe:\s*/i, "").replace(/^#+\s*/, "").trim();
    const ingGroups = [];
    const instGroups = [];
    const notes = [];
    let section = "header";
    let curIng = null;
    let curInst = null;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      const low = line.toLowerCase().replace(/[*#:]/g, "").trim();

      if (/^ingredients?$/.test(low)) {
        section = "ingredients";
        curIng = { label: "", items: [] };
        ingGroups.push(curIng);
        continue;
      }
      if (/^(instructions?|directions?|method|steps?)$/.test(low)) {
        section = "instructions";
        curInst = { label: "", steps: [] };
        instGroups.push(curInst);
        continue;
      }
      if (/^(notes?|tips?)$/.test(low)) {
        section = "notes";
        continue;
      }

      if (section === "header") {
        if (/^(\d|½|¼|¾|⅓|⅔|[-*•▢])/.test(line)) {
          section = "ingredients";
          curIng = { label: "", items: [] };
          ingGroups.push(curIng);
        } else {
          continue;
        }
      }

      if (section === "ingredients") {
        if (/^\d+[.)]\s+/.test(line)) {
          section = "instructions";
          curInst = { label: "", steps: [] };
          instGroups.push(curInst);
          curInst.steps.push({ text: line.replace(/^\d+[.)]\s+/, "").trim() });
          continue;
        }
        if (line.endsWith(":") && line.length < 48 && !/^\d/.test(line)) {
          curIng = { label: line.replace(/:$/, ""), items: [] };
          ingGroups.push(curIng);
          continue;
        }
        const cleaned = line.replace(/^([-*•▢☐□]|\[[ xX]?\])\s*/, "").trim();
        if (cleaned) curIng.items.push(cleaned);
        continue;
      }

      if (section === "instructions") {
        const cleaned = line.replace(/^(\d+[.)]\s+|[-*•]\s+)/, "").trim();
        if (cleaned) curInst.steps.push({ text: cleaned });
        continue;
      }

      if (section === "notes") notes.push(line);
    }

    return {
      id: window.MoserDB.slugify(title),
      title,
      subtitle: "",
      tags: [],
      showOnMenu: true,
      imageUrl: "",
      framework: null,
      meta: { prepTime: "", cookTime: "", yield: "", sourceName: "", sourceUrl: sourceUrl.trim() },
      ingredientGroups: ingGroups.filter((g) => g.items.length),
      instructionGroups: instGroups.filter((g) => g.steps.length),
      notes: notes.join("\n"),
    };
  }

  /* ------------------------------------------------------------------------
     Render & Bind (#import)
     ------------------------------------------------------------------------ */

  function renderView({ uiState, canEdit }) {
    const tab = uiState.tab || "url";
    const draft = uiState.draftRecipe;

    return `
      <header class="page-head">
        <h1 class="page-title">Recipe Importer</h1>
        <p class="page-subtitle">Pull structured recipes from cooking websites (no AI required), paste plain text, or import JSON bundles.</p>
      </header>

      ${
        !canEdit
          ? `<div class="callout-note" style="margin-top:0; margin-bottom:1.25rem;">
               <strong>Read-Only Mode:</strong> You can preview imports below, and sign in as an Editor to save recipes to Firebase.
             </div>`
          : ""
      }

      <div class="toolbar">
        <div class="pill-bar" role="tablist" aria-label="Import method">
          <button type="button" class="pill ${tab === "url" ? "is-active" : ""}" data-imp-tab="url">From Website URL</button>
          <button type="button" class="pill ${tab === "text" ? "is-active" : ""}" data-imp-tab="text">Paste Recipe Text</button>
          <button type="button" class="pill ${tab === "json" ? "is-active" : ""}" data-imp-tab="json">Import JSON File</button>
        </div>
      </div>

      ${tab === "url" ? renderUrlTab(uiState) : ""}
      ${tab === "text" ? renderTextTab(uiState) : ""}
      ${tab === "json" ? renderJsonTab(canEdit) : ""}

      <p class="modal-error" id="imp-error" role="alert" ${uiState.error ? "" : "hidden"}>${escapeHtml(uiState.error || "")}</p>

      ${draft ? renderDraftPreview(draft, canEdit) : ""}
    `;
  }

  function renderUrlTab(uiState) {
    return `
      <form id="imp-url-form" class="inline-editor-card">
        <label class="field-label">
          <span>Recipe Website URL</span>
          <div class="photo-picker__controls" style="margin-top:0.2rem;">
            <input
              type="url"
              id="imp-url-input"
              class="field-input"
              value="${escapeHtml(uiState.url || "")}"
              placeholder="https://scientificallysweet.com/best-cinnamon-rolls/"
              required
            />
            <button type="submit" class="btn btn--primary" id="imp-url-btn">Fetch Recipe</button>
          </div>
        </label>
        <p class="field-hint" style="margin-top:0.55rem;">
          Reads standard Schema.org recipe data embedded in most recipe blogs (no AI key needed). If a blog blocks proxies, copy the recipe text into the <strong>Paste Recipe Text</strong> tab.
        </p>
      </form>
    `;
  }

  function renderTextTab(uiState) {
    return `
      <form id="imp-text-form" class="inline-editor-card">
        <label class="field-label">
          <span>Paste Recipe Text (Title, Ingredients, Instructions, Notes)</span>
          <textarea
            id="imp-text-input"
            class="field-textarea"
            rows="9"
            placeholder="Cajun Chicken Pasta&#10;&#10;Ingredients:&#10;- 1 lb chicken breast&#10;- 2 Tbsp Cajun seasoning&#10;&#10;Instructions:&#10;1. Put olive oil in pot...&#10;2. Add chicken and seasoning..."
          >${escapeHtml(uiState.rawText || "")}</textarea>
        </label>
        <div class="form-actions" style="margin-top:0.85rem; padding-top:0.85rem;">
          <button type="submit" class="btn btn--primary">Parse into Recipe</button>
        </div>
      </form>
    `;
  }

  function renderJsonTab(canEdit) {
    return `
      <div class="drop-frame">
        <h2 class="drop-frame__title">Import Single or Batch Recipe JSON</h2>
        <p class="drop-frame__hint">
          Upload a JSON file generated from Google Drive, a recipe URL, or a handwritten card batch (e.g. <code>best-cinnamon-rolls.json</code> or <code>whole-food-chili-recipe.json</code>).
        </p>
        ${
          canEdit
            ? `<label class="btn btn--primary" style="cursor:pointer;">
                 Choose JSON File
                 <input type="file" id="imp-json-file" accept=".json,application/json" hidden />
               </label>`
            : `<button type="button" class="btn btn--primary" data-open-auth>Sign In to Import</button>`
        }
      </div>
    `;
  }

  function renderDraftPreview(draft, canEdit) {
    const ingCount = (draft.ingredientGroups || []).reduce((s, g) => s + (g.items?.length || 0), 0);
    const stepCount = (draft.instructionGroups || []).reduce((s, g) => s + (g.steps?.length || 0), 0);

    return `
      <section class="grocery-panel" style="margin-top:1.5rem;">
        <div class="grocery-panel__head">
          <div>
            <p class="section-label" style="margin-bottom:0.2rem;">Extracted Preview</p>
            <h2 class="eink-card__title" style="margin:0;">${escapeHtml(draft.title)}</h2>
          </div>
          <div class="header-btn-group">
            ${
              canEdit
                ? `<button type="button" class="btn btn--sm" id="imp-open-editor">Review in Editor</button>
                   <button type="button" class="btn btn--primary btn--sm" id="imp-save-now">Save to Recipes</button>`
                : `<button type="button" class="btn btn--primary btn--sm" data-open-auth>Sign In to Save</button>`
            }
          </div>
        </div>

        <div class="recipe-meta-strip" style="margin-top:0; margin-bottom:1rem;">
          <span><strong>Ingredients:</strong> ${ingCount}</span>
          <span><strong>Steps:</strong> ${stepCount}</span>
          ${draft.meta?.yield ? `<span><strong>Yield:</strong> ${escapeHtml(draft.meta.yield)}</span>` : ""}
          ${draft.meta?.sourceName ? `<span><strong>Source:</strong> ${escapeHtml(draft.meta.sourceName)}</span>` : ""}
        </div>

        ${
          draft.imageUrl
            ? `<img src="${escapeHtml(draft.imageUrl)}" alt="${escapeHtml(draft.title)}" style="max-height:160px; border-radius:8px; border:1px solid var(--rule); margin-bottom:1rem;" />`
            : ""
        }

        <div class="recipe-layout">
          <div>
            <h3 class="recipe-section-title">Ingredients</h3>
            ${(draft.ingredientGroups || [])
              .map(
                (g) => `
              ${g.label ? `<p class="recipe-group__label">${escapeHtml(g.label)}</p>` : ""}
              <ul class="substep-list" style="margin-bottom:0.75rem;">
                ${(g.items || []).map((it) => `<li>${escapeHtml(it)}</li>`).join("")}
              </ul>`
              )
              .join("")}
          </div>
          <div>
            <h3 class="recipe-section-title">Instructions</h3>
            ${(draft.instructionGroups || [])
              .map(
                (g) => `
              ${g.label ? `<p class="recipe-group__label">${escapeHtml(g.label)}</p>` : ""}
              <ol style="padding-left:1.25rem; margin:0 0 0.75rem;">
                ${(g.steps || []).map((st) => `<li style="margin-bottom:0.4rem;">${escapeHtml(st.text)}</li>`).join("")}
              </ol>`
              )
              .join("")}
          </div>
        </div>
      </section>
    `;
  }

  function bindEvents(stage, { uiState, onRerender, onOpenInEditor, onSaveDraft }) {
    stage.querySelectorAll("[data-imp-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.tab = btn.dataset.impTab;
        uiState.error = "";
        onRerender();
      });
    });

    stage.querySelector("#imp-url-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = stage.querySelector("#imp-url-input");
      const btn = stage.querySelector("#imp-url-btn");
      uiState.url = input.value.trim();
      uiState.error = "";
      btn.disabled = true;
      btn.textContent = "Fetching…";
      try {
        uiState.draftRecipe = await fetchRecipeFromUrl(uiState.url);
        onRerender();
      } catch (err) {
        uiState.error = err?.message || "Failed to fetch recipe.";
        onRerender();
      }
    });

    stage.querySelector("#imp-text-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const ta = stage.querySelector("#imp-text-input");
      uiState.rawText = ta.value;
      uiState.error = "";
      try {
        uiState.draftRecipe = parsePlainTextRecipe(uiState.rawText);
        onRerender();
      } catch (err) {
        uiState.error = err?.message || "Could not parse recipe text.";
        onRerender();
      }
    });

    stage.querySelector("#imp-json-file")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const count = await window.MoserRecipeForm.handleJsonImportFile(file);
        alert(`Imported ${count} recipe${count === 1 ? "" : "s"} into Firebase!`);
        window.location.hash = "#recipes";
      } catch (err) {
        uiState.error = err?.message || "Could not import JSON file.";
        onRerender();
      } finally {
        e.target.value = "";
      }
    });

    stage.querySelector("#imp-open-editor")?.addEventListener("click", () => {
      if (uiState.draftRecipe) onOpenInEditor(uiState.draftRecipe);
    });

    stage.querySelector("#imp-save-now")?.addEventListener("click", async () => {
      if (!uiState.draftRecipe) return;
      const btn = stage.querySelector("#imp-save-now");
      btn.disabled = true;
      btn.textContent = "Saving…";
      try {
        const saved = await onSaveDraft(uiState.draftRecipe);
        uiState.draftRecipe = null;
        window.location.hash = `#recipe/${encodeURIComponent(saved.id)}`;
      } catch (err) {
        uiState.error = err?.message || "Failed to save recipe.";
        onRerender();
      }
    });
  }

  window.MoserImporter = {
    renderView,
    bindEvents,
  };
})();
