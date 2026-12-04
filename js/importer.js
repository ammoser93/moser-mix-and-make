/* ==========================================================================
   Moser Mix & Make — Feature 9: No-AI Recipe Importer (Text & JSON)
   Parses pasted plain-text recipes and handles single/batch JSON recipe
   imports with live preview before editing or saving.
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

  /* ------------------------------------------------------------------------
     Recipe JSON Normalizer
     Supports Moser Mix & Make recipe JSON ({ recipes: [...] } / [...] / {...})
     and standard Schema.org Recipe JSON-LD objects.
     ------------------------------------------------------------------------ */

  function convertSchemaOrgRecipe(rec, sourceUrl = "") {
    const ingredientGroups = [];
    if (Array.isArray(rec.recipeIngredient)) {
      ingredientGroups.push({
        label: "",
        items: rec.recipeIngredient.map((x) => decodeEntities(x)).filter(Boolean),
      });
    }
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
    const yieldVal = Array.isArray(rec.recipeYield) ? rec.recipeYield[0] : rec.recipeYield || "";
    return {
      id: window.MoserDB.slugify(title),
      title,
      subtitle: decodeEntities(rec.description).slice(0, 180),
      tags: [],
      showOnMenu: true,
      imageUrl: "",
      framework: null,
      meta: {
        prepTime: isoDuration(rec.prepTime),
        cookTime: isoDuration(rec.cookTime),
        yield: decodeEntities(yieldVal),
        sourceName: "",
        sourceUrl,
      },
      ingredientGroups,
      instructionGroups,
      notes: "",
    };
  }

  function normalizeImportedRecipe(raw) {
    if (!raw || typeof raw !== "object") return null;
    const schemaNode = findRecipeNode(raw);
    if (schemaNode) return convertSchemaOrgRecipe(schemaNode);

    const title = String(raw.title || "").trim();
    if (!title) return null;

    return {
      ...raw,
      id: raw.id ? window.MoserDB.slugify(raw.id) : window.MoserDB.slugify(title),
      title,
      subtitle: String(raw.subtitle || "").trim(),
      tags: Array.isArray(raw.tags) ? raw.tags : [],
      showOnMenu: raw.showOnMenu !== false,
      imageUrl: String(raw.imageUrl || "").trim(),
      framework: raw.framework && raw.framework.type ? raw.framework : null,
      meta: {
        prepTime: String(raw.meta?.prepTime || "").trim(),
        cookTime: String(raw.meta?.cookTime || "").trim(),
        yield: String(raw.meta?.yield || "").trim(),
        sourceName: String(raw.meta?.sourceName || "").trim(),
        sourceUrl: String(raw.meta?.sourceUrl || "").trim(),
      },
      ingredientGroups: Array.isArray(raw.ingredientGroups) ? raw.ingredientGroups : [],
      instructionGroups: Array.isArray(raw.instructionGroups) ? raw.instructionGroups : [],
      notes: String(raw.notes || "").trim(),
    };
  }

  function stripJsonCodeFences(raw) {
    let text = String(raw || "").trim();
    const fenceMatch = text.match(/^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
    if (fenceMatch) text = fenceMatch[1].trim();
    return text;
  }

  function parseJsonPayload(parsed) {
    if (!parsed || typeof parsed !== "object") {
      throw new Error("JSON must be a recipe object, an array of recipes, or a { recipes: [...] } bundle.");
    }
    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.recipes)
      ? parsed.recipes
      : [parsed];

    const normalized = rawList.map(normalizeImportedRecipe).filter(Boolean);
    if (!normalized.length) {
      throw new Error(
        "No valid recipes found in that JSON. Expected Moser Mix & Make recipe JSON (with a 'title' field) or Schema.org Recipe JSON."
      );
    }
    return normalized;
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
     Browser Bookmarklet ("Send to Mix & Make")
     Runs inside the recipe blog's own tab — 100% bypasses CORS & Cloudflare.
     ------------------------------------------------------------------------ */

  const LIVE_APP_URL = "https://ammoser93.github.io/moser-mix-and-make/";

  function getCurrentBaseUrl() {
    if (typeof window === "undefined" || !window.location) return LIVE_APP_URL;
    const { origin, pathname } = window.location;
    if (!origin || origin === "null") return LIVE_APP_URL;
    return origin + pathname.replace(/index\.html$/i, "");
  }

  function isLocalHost() {
    if (typeof window === "undefined" || !window.location) return false;
    return /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || "");
  }

  function buildBookmarkletHref(baseUrl) {
    const cleanBase = String(baseUrl || getCurrentBaseUrl()).replace(/#.*$/, "");
    // Self-contained ES5 snippet that extracts Schema.org Recipe JSON-LD (plus WPRM groups)
    // directly inside the open recipe tab and opens #import?data=<url-safe-base64>.
    const code = `(function(){var B=${JSON.stringify(cleanBase)};function D(s){var t=document.createElement("textarea");t.innerHTML=String(s||"").replace(/<[^>]+>/g," ");return t.value.replace(/\\s+/g," ").trim();}function F(o){if(!o||typeof o!=="object")return null;if(Array.isArray(o)){for(var i=0;i<o.length;i++){var h=F(o[i]);if(h)return h;}return null;}var tp=o["@type"];if(tp==="Recipe"||(Array.isArray(tp)&&tp.indexOf("Recipe")>=0))return o;return o["@graph"]?F(o["@graph"]):null;}var R=null,S=document.querySelectorAll('script[type="application/ld+json"]');for(var i=0;i<S.length;i++){try{R=F(JSON.parse(S[i].textContent||""));if(R)break;}catch(e){}}if(!R){alert("No structured recipe found on this page. Copy the recipe text and paste it into Moser Mix & Make instead!");return;}var ig=[],W=document.querySelectorAll(".wprm-recipe-ingredient-group");if(W.length){W.forEach(function(g){var l=D((g.querySelector("h4,.wprm-recipe-group-name")||{}).textContent||"").replace(/:$/,""),a=[];g.querySelectorAll(".wprm-recipe-ingredient").forEach(function(li){var tx=D(li.textContent).replace(/^[\\u25A2\\u2610\\u25A1]\\s*/,"").trim();if(tx)a.push(tx);});if(a.length)ig.push([l,a]);});}if(!ig.length&&Array.isArray(R.recipeIngredient)){ig.push(["",R.recipeIngredient.map(D).filter(Boolean)]);}var st=[],I=Array.isArray(R.recipeInstructions)?R.recipeInstructions:R.recipeInstructions?[R.recipeInstructions]:[];I.forEach(function(x){if(x&&x["@type"]==="HowToSection"){var l=D(x.name||"").replace(/:$/,""),a=(x.itemListElement||[]).map(function(s){return D(typeof s==="string"?s:s&&s.text);}).filter(Boolean);if(a.length)st.push([l,a]);}else{var tx=D(typeof x==="string"?x:x&&x.text);if(!tx)return;if(!st.length||st[st.length-1][0]!=="")st.push(["",[]]);st[st.length-1][1].push(tx);}});var img=Array.isArray(R.image)?(typeof R.image[0]==="string"?R.image[0]:(R.image[0]&&R.image[0].url)||""):(typeof R.image==="object"&&R.image?R.image.url||"":R.image||"");var y=Array.isArray(R.recipeYield)?(R.recipeYield.find(function(v){return /[a-z]/i.test(String(v));})||R.recipeYield[0]||""):R.recipeYield||"";var au=Array.isArray(R.author)?(R.author[0]&&R.author[0].name)||"":(typeof R.author==="object"&&R.author?R.author.name||"":R.author||"");var P={t:D(R.name)||document.title,d:D(R.description).slice(0,180),img:img,pt:R.prepTime||"",ct:R.cookTime||"",y:D(y),sn:D(au)||location.hostname.replace(/^www\\./,""),su:location.href,ig:ig,st:st};var b=new TextEncoder().encode(JSON.stringify(P)),bin="";for(var j=0;j<b.length;j++)bin+=String.fromCharCode(b[j]);var u=B+"#import?data="+btoa(bin).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");var w=window.open(u,"_blank");if(!w)location.href=u;})();`;
    return `javascript:${code}`;
  }

  function decodeBookmarkletPayload(encoded) {
    if (!encoded) throw new Error("Empty bookmarklet payload.");
    const std = String(encoded).replace(/-/g, "+").replace(/_/g, "/");
    const pad = std.length % 4 ? "=".repeat(4 - (std.length % 4)) : "";
    const bin = atob(std + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const p = JSON.parse(json);

    const title = String(p.t || "Imported Recipe").trim();
    const ingredientGroups = Array.isArray(p.ig)
      ? p.ig
          .map((g) => ({
            label: String(g?.[0] || "").trim(),
            items: Array.isArray(g?.[1]) ? g[1].map((x) => String(x || "").trim()).filter(Boolean) : [],
          }))
          .filter((g) => g.items.length)
      : [];
    const instructionGroups = Array.isArray(p.st)
      ? p.st
          .map((g) => ({
            label: String(g?.[0] || "").trim(),
            steps: Array.isArray(g?.[1])
              ? g[1].map((tx) => ({ text: String(tx || "").trim() })).filter((s) => s.text)
              : [],
          }))
          .filter((g) => g.steps.length)
      : [];

    return {
      id: window.MoserDB.slugify(title),
      title,
      subtitle: String(p.d || "").trim(),
      tags: [],
      showOnMenu: true,
      imageUrl: String(p.img || "").trim(),
      framework: null,
      meta: {
        prepTime: isoDuration(p.pt),
        cookTime: isoDuration(p.ct),
        yield: String(p.y || "").trim(),
        sourceName: String(p.sn || "").trim(),
        sourceUrl: String(p.su || "").trim(),
      },
      ingredientGroups,
      instructionGroups,
      notes: "",
    };
  }

  /* ------------------------------------------------------------------------
     Render & Bind (#import)
     ------------------------------------------------------------------------ */

  function renderView({ uiState, canEdit, existingRecipes }) {
    const tab = ["text", "json", "bookmarklet"].includes(uiState.tab) ? uiState.tab : "text";
    const draft = uiState.draftRecipe;
    const batch = uiState.draftBatch;

    return `
      <header class="page-head">
        <h1 class="page-title">Recipe Importer</h1>
        <p class="page-subtitle">Paste plain-text recipes, upload JSON files, or send recipes straight from any cooking website with our 1-click bookmarklet.</p>
      </header>

      ${
        !canEdit
          ? `<div class="callout-note" style="margin-top:0; margin-bottom:1.25rem;">
               <strong>Read-Only Mode:</strong> You can preview imports below, and sign in as an Editor to save recipes to Firebase.
             </div>`
          : ""
      }

      ${draft ? renderDraftPreview(draft, canEdit, existingRecipes, uiState) : ""}
      ${batch && batch.length ? renderBatchPreview(batch, canEdit, existingRecipes, uiState) : ""}

      <div class="toolbar" ${draft || (batch && batch.length) ? 'style="margin-top:1.75rem;"' : ""}>
        <div class="pill-bar" role="tablist" aria-label="Import method">
          <button type="button" class="pill ${tab === "text" ? "is-active" : ""}" data-imp-tab="text">Paste Recipe Text</button>
          <button type="button" class="pill ${tab === "json" ? "is-active" : ""}" data-imp-tab="json">Import JSON</button>
          <button type="button" class="pill ${tab === "bookmarklet" ? "is-active" : ""}" data-imp-tab="bookmarklet">Web Bookmarklet</button>
        </div>
      </div>

      ${tab === "text" ? renderTextTab(uiState) : ""}
      ${tab === "json" ? renderJsonTab(uiState) : ""}
      ${tab === "bookmarklet" ? renderBookmarkletCard(uiState) : ""}

      <p class="modal-error" id="imp-error" role="alert" ${uiState.error ? "" : "hidden"}>${escapeHtml(uiState.error || "")}</p>
    `;
  }

  function renderBookmarkletCard(uiState) {
    const local = isLocalHost();
    const targetMode = local ? uiState.bookmarkletTarget || "local" : "live";
    return `
      <section class="inline-editor-card">
        <div class="grocery-panel__head" style="margin-bottom:0.5rem;">
          <div>
            <p class="section-label" style="margin-bottom:0.2rem;">From Any Recipe Website</p>
            <h2 class="eink-card__title" style="margin:0;">1-Click Browser Bookmarklet</h2>
          </div>
          ${
            local
              ? `<div class="pill-bar" role="group" aria-label="Bookmarklet destination">
                   <button type="button" class="pill ${targetMode === "local" ? "is-active" : ""}" data-bm-target="local">Localhost</button>
                   <button type="button" class="pill ${targetMode === "live" ? "is-active" : ""}" data-bm-target="live">Live Site</button>
                 </div>`
              : ""
          }
        </div>
        <p class="field-hint" style="margin-top:0; margin-bottom:0.9rem;">
          Drag the button below to your browser's bookmarks bar. When you're viewing any recipe blog (Sally's Baking Addiction, Budget Bytes, Allrecipes, etc.), click the bookmark to pull the recipe straight into this preview — zero proxies and no site blocks.
        </p>
        <div class="header-btn-group">
          <a id="imp-bookmarklet-link" class="btn btn--primary" href="#" draggable="true" title="Drag me to your bookmarks bar!">Send to Mix &amp; Make</a>
          <button type="button" class="btn btn--ghost" id="imp-bookmarklet-copy">Copy Bookmarklet Code</button>
        </div>
        <p class="field-hint" id="imp-bookmarklet-hint" style="margin-top:0.65rem; margin-bottom:0;" hidden></p>
      </section>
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
          <button type="button" class="btn btn--ghost" id="imp-text-clear">Clear</button>
        </div>
      </form>
    `;
  }

  function renderJsonTab(uiState) {
    return `
      <form id="imp-json-paste-form" class="inline-editor-card">
        <div class="grocery-panel__head" style="margin-bottom:0.5rem;">
          <div>
            <p class="section-label" style="margin-bottom:0.2rem;">From Another AI Chat or Clipboard</p>
            <h2 class="eink-card__title" style="margin:0;">Paste Recipe JSON</h2>
          </div>
          <a class="btn btn--ghost btn--small" href="#guide">AI Prompt Template →</a>
        </div>
        <label class="field-label">
          <span>Paste a single recipe object, a JSON array, or a <code>{ "recipes": [...] }</code> bundle (code fences are stripped automatically)</span>
          <textarea
            id="imp-json-input"
            class="field-textarea"
            rows="8"
            placeholder='{"title": "Slow Cooker Chicken Fajitas", "tags": ["Entrees"], "showOnMenu": true, "ingredientGroups": [...], "instructionGroups": [...]}'
          >${escapeHtml(uiState.rawJson || "")}</textarea>
        </label>
        <div class="form-actions" style="margin-top:0.85rem; padding-top:0.85rem;">
          <button type="submit" class="btn btn--primary">Parse Pasted JSON</button>
          <button type="button" class="btn btn--ghost" id="imp-json-clear">Clear</button>
        </div>
      </form>

      <div class="drop-frame" style="margin-top:1.1rem;">
        <h2 class="drop-frame__title">Or Upload a .json File</h2>
        <p class="drop-frame__hint">
          Upload a Moser Mix &amp; Make recipe JSON file (single recipe or batch bundle). You'll get a preview before saving.
        </p>
        <label class="btn btn--primary" style="cursor:pointer;">
          Choose JSON File
          <input type="file" id="imp-json-file" accept=".json,application/json" hidden />
        </label>
      </div>
    `;
  }

  function analyzeBatchMatch(r, existingRecipes) {
    const existing = existingRecipes || [];
    const slug = r.id || (window.MoserDB?.slugify ? window.MoserDB.slugify(r.title) : "");
    const exactById = existing.find((ex) => ex.id === slug) || null;
    const dupMatches = window.MoserRecipeForm?.findSimilarRecipes
      ? window.MoserRecipeForm.findSimilarRecipes(r.title, existing)
      : [];
    const exactMatch = exactById || dupMatches.find((m) => m.kind === "exact")?.recipe || null;
    const similarMatch = !exactMatch && dupMatches.length ? dupMatches[0].recipe : null;
    return { exactMatch, similarMatch, dupMatches };
  }

  function ensureBatchActions(uiState, existingRecipes) {
    const batch = uiState.draftBatch || [];
    if (!Array.isArray(uiState.batchActions) || uiState.batchActions.length !== batch.length) {
      uiState.batchActions = batch.map((r) => {
        const { exactMatch } = analyzeBatchMatch(r, existingRecipes);
        return exactMatch ? "skip" : "add";
      });
    }
    return uiState.batchActions;
  }

  function renderBatchPreview(batch, canEdit, existingRecipes, uiState) {
    const actions = ensureBatchActions(uiState, existingRecipes);
    const analyses = batch.map((r) => analyzeBatchMatch(r, existingRecipes));

    let addCount = 0;
    let overwriteCount = 0;
    let copyCount = 0;
    let skipCount = 0;
    let dupCount = 0;

    actions.forEach((act, idx) => {
      if (analyses[idx].exactMatch || analyses[idx].similarMatch) dupCount++;
      if (act === "skip") skipCount++;
      else if (act === "overwrite") overwriteCount++;
      else if (act === "copy") copyCount++;
      else addCount++;
    });

    const totalToImport = addCount + overwriteCount + copyCount;
    const summaryParts = [];
    if (addCount) summaryParts.push(`${addCount} new`);
    if (overwriteCount) summaryParts.push(`${overwriteCount} overwrite`);
    if (copyCount) summaryParts.push(`${copyCount} copy`);
    if (skipCount) summaryParts.push(`${skipCount} skipped`);

    return `
      <section class="grocery-panel" style="margin-top:1.5rem;">
        <div class="grocery-panel__head">
          <div>
            <p class="section-label" style="margin-bottom:0.2rem;">Batch Import Preview</p>
            <h2 class="eink-card__title" style="margin:0;">${totalToImport} of ${batch.length} Recipe${batch.length === 1 ? "" : "s"} Selected</h2>
            ${summaryParts.length ? `<p class="field-hint" style="margin:0.2rem 0 0;">${summaryParts.join(" · ")}</p>` : ""}
          </div>
          <div class="header-btn-group">
            <button type="button" class="btn btn--ghost btn--sm" id="imp-batch-clear">Clear</button>
            ${
              canEdit
                ? `<button type="button" class="btn btn--primary btn--sm" id="imp-batch-save" ${totalToImport === 0 ? "disabled" : ""}>Import ${totalToImport} Recipe${totalToImport === 1 ? "" : "s"}</button>`
                : `<button type="button" class="btn btn--primary btn--sm" data-open-auth>Sign In to Import</button>`
            }
          </div>
        </div>

        <div class="batch-toolbar">
          <button type="button" class="btn btn--ghost btn--sm" id="imp-batch-select-new">Include All New</button>
          ${dupCount ? `<button type="button" class="btn btn--ghost btn--sm" id="imp-batch-skip-dups">Skip All Duplicates (${dupCount})</button>` : ""}
        </div>

        <ul class="admin-list" style="margin-top:0.5rem;">
          ${batch
            .map((r, idx) => {
              const ingCount = (r.ingredientGroups || []).reduce((s, g) => s + (g.items?.length || 0), 0);
              const fwBadge =
                r.framework?.type === "sourdough"
                  ? " · Sourdough Calculator"
                  : r.framework?.type === "chili"
                  ? " · Chili Batch Scaler"
                  : "";
              const { exactMatch, similarMatch } = analyses[idx];
              const act = actions[idx];
              const isSkipped = act === "skip";

              const matchTarget = exactMatch || similarMatch;
              const dupHtml = matchTarget
                ? `<a class="dup-badge" href="#recipe/${encodeURIComponent(matchTarget.id)}" target="_blank" rel="noopener" title="Open existing recipe in new tab">${exactMatch ? "Exists" : "Similar"}: ${escapeHtml(matchTarget.title)} ↗</a>`
                : "";

              const actionSelectHtml = exactMatch
                ? `<select class="sort-select batch-action-select" data-imp-batch-action="${idx}" aria-label="Import action for ${escapeHtml(r.title)}">
                     <option value="skip" ${act === "skip" ? "selected" : ""}>Skip (Omit)</option>
                     <option value="copy" ${act === "copy" ? "selected" : ""}>Save as New Copy</option>
                     <option value="overwrite" ${act === "overwrite" ? "selected" : ""}>Overwrite Existing</option>
                   </select>`
                : `<select class="sort-select batch-action-select" data-imp-batch-action="${idx}" aria-label="Import action for ${escapeHtml(r.title)}">
                     <option value="add" ${act === "add" ? "selected" : ""}>Add New</option>
                     <option value="skip" ${act === "skip" ? "selected" : ""}>Skip (Omit)</option>
                   </select>`;

              return `
                <li class="admin-list__row batch-row ${isSkipped ? "is-skipped" : ""}">
                  <div class="batch-row__main">
                    <input type="checkbox" class="batch-row__check" data-imp-batch-toggle="${idx}" ${isSkipped ? "" : "checked"} aria-label="Include ${escapeHtml(r.title)}" />
                    <div>
                      <strong>${escapeHtml(r.title)}</strong> ${dupHtml}
                      <span class="field-hint" style="display:block; margin:0.1rem 0 0;">
                        ${ingCount} ingredients${r.subtitle ? ` · ${escapeHtml(r.subtitle)}` : ""}${fwBadge}
                      </span>
                    </div>
                  </div>
                  <div class="batch-row__controls">
                    ${actionSelectHtml}
                    ${
                      canEdit
                        ? `<button type="button" class="btn btn--ghost btn--sm" data-imp-batch-edit="${idx}">Review</button>`
                        : ""
                    }
                  </div>
                </li>`;
            })
            .join("")}
        </ul>
      </section>
    `;
  }

  function renderDraftPreview(draft, canEdit, existingRecipes, uiState) {
    const ingCount = (draft.ingredientGroups || []).reduce((s, g) => s + (g.items?.length || 0), 0);
    const stepCount = (draft.instructionGroups || []).reduce((s, g) => s + (g.steps?.length || 0), 0);
    const { exactMatch, dupMatches } = analyzeBatchMatch(draft, existingRecipes);
    const singleAction = uiState?.singleAction === "overwrite" ? "overwrite" : "copy";

    const dupHtml = dupMatches.length
      ? `<div class="dup-warning" role="status" style="margin-bottom:1rem;">
           <strong>${exactMatch ? "Already in your cookbook:" : "Similar recipe found:"}</strong>
           ${dupMatches
             .map(
               (m) =>
                 `<a href="#recipe/${encodeURIComponent(m.recipe.id)}" target="_blank" rel="noopener">${escapeHtml(m.recipe.title)}</a>`
             )
             .join(", ")}
           ${
             exactMatch && canEdit
               ? `<div class="dup-warning__action">
                    <label for="imp-single-action"><strong>Action on save:</strong></label>
                    <select id="imp-single-action" class="sort-select batch-action-select">
                      <option value="copy" ${singleAction === "copy" ? "selected" : ""}>Save as New Copy (keep existing)</option>
                      <option value="overwrite" ${singleAction === "overwrite" ? "selected" : ""}>Overwrite Existing Recipe</option>
                    </select>
                  </div>`
               : ""
           }
         </div>`
      : `<p class="field-hint" style="margin:0 0 0.85rem;"><strong>Action on save:</strong> Adds as a brand-new recipe.</p>`;

    return `
      <section class="grocery-panel" style="margin-top:1.5rem;">
        <div class="grocery-panel__head">
          <div>
            <p class="section-label" style="margin-bottom:0.2rem;">Extracted Preview</p>
            <h2 class="eink-card__title" style="margin:0;">${escapeHtml(draft.title)}</h2>
          </div>
          <div class="header-btn-group">
            <button type="button" class="btn btn--ghost btn--sm" id="imp-draft-clear">Clear</button>
            ${
              canEdit
                ? `<button type="button" class="btn btn--sm" id="imp-open-editor">Review in Editor</button>
                   <button type="button" class="btn btn--primary btn--sm" id="imp-save-now">${exactMatch ? (singleAction === "overwrite" ? "Overwrite Recipe" : "Save as New Copy") : "Save to Recipes"}</button>`
                : `<button type="button" class="btn btn--primary btn--sm" data-open-auth>Sign In to Save</button>`
            }
          </div>
        </div>

        ${dupHtml}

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

  function bindEvents(stage, { uiState, existingRecipes, onRerender, onOpenInEditor, onSaveDraft, onBatchImport }) {
    const applyNormalizedList = (list) => {
      uiState.batchActions = null;
      uiState.singleAction = "copy";
      if (list.length === 1) {
        uiState.draftRecipe = list[0];
        uiState.draftBatch = null;
      } else {
        uiState.draftRecipe = null;
        uiState.draftBatch = list;
        ensureBatchActions(uiState, existingRecipes);
      }
    };

    stage.querySelectorAll("[data-imp-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.tab = btn.dataset.impTab;
        uiState.error = "";
        onRerender();
      });
    });

    stage.querySelector("#imp-text-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const ta = stage.querySelector("#imp-text-input");
      uiState.rawText = ta.value;
      uiState.error = "";
      try {
        const trimmed = uiState.rawText.trim();
        if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
          throw new Error("That looks like JSON — use the 'Import JSON' tab to paste or upload recipe JSON.");
        }
        uiState.draftRecipe = parsePlainTextRecipe(uiState.rawText);
        uiState.draftBatch = null;
        onRerender();
      } catch (err) {
        uiState.error = err?.message || "Could not parse recipe text.";
        onRerender();
      }
    });

    stage.querySelector("#imp-json-paste-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      uiState.rawJson = stage.querySelector("#imp-json-input")?.value || "";
      uiState.error = "";
      try {
        const cleaned = stripJsonCodeFences(uiState.rawJson);
        if (!cleaned) throw new Error("Paste some recipe JSON first.");
        const parsed = JSON.parse(cleaned);
        applyNormalizedList(parseJsonPayload(parsed));
        onRerender();
      } catch (err) {
        uiState.error = err?.message || "Could not parse pasted JSON. Make sure it is valid JSON.";
        onRerender();
      }
    });

    stage.querySelector("#imp-json-file")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      uiState.error = "";
      try {
        const text = await file.text();
        const parsed = JSON.parse(stripJsonCodeFences(text));
        applyNormalizedList(parseJsonPayload(parsed));
        onRerender();
      } catch (err) {
        uiState.error = err?.message || "Could not read JSON file.";
        onRerender();
      } finally {
        e.target.value = "";
      }
    });

    const clearInputs = () => {
      uiState.url = "";
      uiState.rawText = "";
      uiState.rawJson = "";
      uiState.draftRecipe = null;
      uiState.batchActions = null;
      uiState.singleAction = "copy";
      uiState.error = "";
    };

    stage.querySelector("#imp-json-clear")?.addEventListener("click", () => {
      uiState.draftBatch = null;
      clearInputs();
      onRerender();
    });

    stage.querySelector("#imp-text-clear")?.addEventListener("click", () => {
      uiState.draftBatch = null;
      clearInputs();
      onRerender();
    });

    stage.querySelector("#imp-draft-clear")?.addEventListener("click", () => {
      uiState.draftBatch = null;
      clearInputs();
      onRerender();
    });

    stage.querySelector("#imp-open-editor")?.addEventListener("click", () => {
      const draft = uiState.draftRecipe;
      if (!draft) return;
      clearInputs();
      onOpenInEditor(draft);
    });

    stage.querySelector("#imp-single-action")?.addEventListener("change", (e) => {
      uiState.singleAction = e.target.value;
      onRerender();
    });

    stage.querySelector("#imp-save-now")?.addEventListener("click", async () => {
      if (!uiState.draftRecipe) return;
      let toSave = { ...uiState.draftRecipe };
      const { exactMatch } = analyzeBatchMatch(toSave, existingRecipes);
      if (exactMatch) {
        if (uiState.singleAction === "overwrite") {
          toSave.id = exactMatch.id;
        } else {
          toSave.id = window.MoserRecipeForm?.makeUniqueRecipeId
            ? window.MoserRecipeForm.makeUniqueRecipeId(toSave.title, existingRecipes)
            : `${exactMatch.id}-${Date.now().toString(36).slice(-3)}`;
        }
      }
      const btn = stage.querySelector("#imp-save-now");
      btn.disabled = true;
      btn.textContent = "Saving…";
      try {
        const saved = await onSaveDraft(toSave);
        clearInputs();
        window.location.hash = `#recipe/${encodeURIComponent(saved.id)}`;
      } catch (err) {
        uiState.error = err?.message || "Failed to save recipe.";
        onRerender();
      }
    });

    stage.querySelector("#imp-batch-clear")?.addEventListener("click", () => {
      uiState.draftBatch = null;
      clearInputs();
      onRerender();
    });

    stage.querySelector("#imp-batch-select-new")?.addEventListener("click", () => {
      const batch = uiState.draftBatch || [];
      const actions = ensureBatchActions(uiState, existingRecipes);
      batch.forEach((r, idx) => {
        const { exactMatch } = analyzeBatchMatch(r, existingRecipes);
        if (!exactMatch) actions[idx] = "add";
      });
      onRerender();
    });

    stage.querySelector("#imp-batch-skip-dups")?.addEventListener("click", () => {
      const batch = uiState.draftBatch || [];
      const actions = ensureBatchActions(uiState, existingRecipes);
      batch.forEach((r, idx) => {
        const { exactMatch, similarMatch } = analyzeBatchMatch(r, existingRecipes);
        if (exactMatch || similarMatch) actions[idx] = "skip";
      });
      onRerender();
    });

    stage.querySelectorAll("[data-imp-batch-toggle]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const idx = Number(cb.dataset.impBatchToggle);
        const actions = ensureBatchActions(uiState, existingRecipes);
        const rec = uiState.draftBatch?.[idx];
        const { exactMatch } = analyzeBatchMatch(rec, existingRecipes);
        actions[idx] = cb.checked ? (exactMatch ? "copy" : "add") : "skip";
        onRerender();
      });
    });

    stage.querySelectorAll("[data-imp-batch-action]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const idx = Number(sel.dataset.impBatchAction);
        const actions = ensureBatchActions(uiState, existingRecipes);
        actions[idx] = sel.value;
        onRerender();
      });
    });

    stage.querySelectorAll("[data-imp-batch-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rec = uiState.draftBatch?.[Number(btn.dataset.impBatchEdit)];
        if (rec) onOpenInEditor(rec);
      });
    });

    stage.querySelector("#imp-batch-save")?.addEventListener("click", async () => {
      const list = uiState.draftBatch;
      if (!list || !list.length) return;
      const actions = ensureBatchActions(uiState, existingRecipes);

      const resolved = [];
      const claimedIds = [...(existingRecipes || [])];
      let skipped = 0;

      list.forEach((r, idx) => {
        const act = actions[idx] || "add";
        if (act === "skip") {
          skipped++;
          return;
        }
        const { exactMatch } = analyzeBatchMatch(r, existingRecipes);
        const item = { ...r };
        if (act === "overwrite" && exactMatch) {
          item.id = exactMatch.id;
        } else if (act === "copy" || exactMatch) {
          item.id = window.MoserRecipeForm?.makeUniqueRecipeId
            ? window.MoserRecipeForm.makeUniqueRecipeId(item.title, claimedIds)
            : `${window.MoserDB.slugify(item.title)}-${idx + 2}`;
        }
        claimedIds.push({ id: item.id, title: item.title });
        resolved.push(item);
      });

      if (!resolved.length) return;

      const btn = stage.querySelector("#imp-batch-save");
      btn.disabled = true;
      btn.textContent = "Importing…";
      try {
        await onBatchImport(resolved);
        uiState.draftBatch = null;
        clearInputs();
        alert(
          `Imported ${resolved.length} recipe${resolved.length === 1 ? "" : "s"} into Firebase${
            skipped ? ` (${skipped} skipped)` : ""
          }!`
        );
        window.location.hash = "#recipes";
      } catch (err) {
        uiState.error = err?.message || "Failed to import batch.";
        onRerender();
      }
    });

    /* --- Browser Bookmarklet wiring --- */
    const bmLink = stage.querySelector("#imp-bookmarklet-link");
    const bmCopy = stage.querySelector("#imp-bookmarklet-copy");
    const bmHint = stage.querySelector("#imp-bookmarklet-hint");
    const targetMode = isLocalHost() ? uiState.bookmarkletTarget || "local" : "live";
    const bmHref = buildBookmarkletHref(targetMode === "local" ? getCurrentBaseUrl() : LIVE_APP_URL);

    if (bmLink) {
      bmLink.href = bmHref;
      bmLink.addEventListener("click", (e) => {
        e.preventDefault();
        if (bmHint) {
          bmHint.textContent = "Drag that button up to your browser's bookmarks bar (don't click it here), then click it while viewing any recipe site!";
          bmHint.hidden = false;
        }
      });
    }

    bmCopy?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(bmHref);
        bmCopy.textContent = "Copied!";
        if (bmHint) {
          bmHint.textContent = "Copied! Create any new bookmark in your browser and paste this code as its URL.";
          bmHint.hidden = false;
        }
        setTimeout(() => (bmCopy.textContent = "Copy Bookmarklet Code"), 2000);
      } catch {
        prompt("Copy this bookmarklet code and paste it as a bookmark URL:", bmHref);
      }
    });

    stage.querySelectorAll("[data-bm-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiState.bookmarkletTarget = btn.dataset.bmTarget;
        onRerender();
      });
    });
  }

  window.MoserImporter = {
    renderView,
    bindEvents,
    parseJsonPayload,
    stripJsonCodeFences,
    buildBookmarkletHref,
    decodeBookmarkletPayload,
  };
})();
