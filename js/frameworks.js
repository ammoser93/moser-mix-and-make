/* ==========================================================================
   Moser Mix & Make — Feature 8: Interactive Kitchen Frameworks
   Includes:
   - Frameworks Hub (#frameworks) + extensible FRAMEWORK_REGISTRY
   - Sourdough Baker's Calculator (#framework/sourdough) ported from
     SourdoughBakingCalculator into the Kindle e-reader theme
   - Chili Batch Scaler (#framework/chili) ported from
     chili_batch_scaler.html into the Kindle e-reader theme
   - Recipe <-> Framework linking (load initial params from any linked recipe,
     or save updated defaults back to the linked recipe as Admin)
   ========================================================================== */

(function () {
  const SOURDOUGH_DRAFT_KEY = "moser_sourdough_calc_draft_v2";
  const CHILI_DRAFT_KEY = "moser_chili_calc_draft_v2";
  const CORE_ORDER = ["water", "salt", "starter"];

  const REGISTRY = [
    {
      id: "sourdough",
      title: "Sourdough Baker's Calculator",
      meta: "Baker's Percentages · Grams",
      supportsRecipeLink: true,
      description:
        "Scale total flour or total dough weight, auto-balance multi-flour blends to 100%, tweak hydration/salt/starter bidirectionally, and add inclusions.",
    },
    {
      id: "chili",
      title: "Chili Batch Scaler",
      meta: "Meat Weight · Standalone Scaler",
      supportsRecipeLink: false,
      description:
        "Sugar-free, bean-free Dutch oven chili scaled from 1–6 lbs of ground beef or leftover roast, with thickness & pint-jar spice toggles.",
    },
  ];

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function makeId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function formatNum(num, decimals) {
    if (!Number.isFinite(num)) return "0";
    const r = Number(num.toFixed(decimals));
    return Object.is(r, -0) ? "0" : String(r);
  }

  function parseNonNeg(raw) {
    if (raw === "" || raw === null || raw === undefined) return 0;
    const n = parseFloat(raw);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  }

  /* ========================================================================
     1. FRAMEWORKS HUB (#frameworks)
     ======================================================================== */

  function renderHub({ recipes }) {
    return `
      <header class="page-head">
        <h1 class="page-title">Frameworks</h1>
        <p class="page-subtitle">Interactive ratio-driven calculators styled in the same calm e-reader theme — and optionally tied to your saved recipes for starting values.</p>
      </header>

      <div class="card-grid">
        ${REGISTRY.map((fw) => {
          const linkedCount = fw.supportsRecipeLink
            ? (recipes || []).filter((r) => r.framework?.type === fw.id).length
            : 0;
          return `
            <a class="eink-card eink-card--interactive eink-card--accent" href="#framework/${fw.id}">
              <span class="eink-card__meta">${escapeHtml(fw.meta)}${linkedCount ? ` · ${linkedCount} linked recipe${linkedCount === 1 ? "" : "s"}` : ""}</span>
              <h2 class="eink-card__title">${escapeHtml(fw.title)}</h2>
              <p class="eink-card__body">${escapeHtml(fw.description)}</p>
              <span class="fw-card-cta">Open Calculator →</span>
            </a>`;
        }).join("")}
      </div>
    `;
  }

  /* ========================================================================
     2. SOURDOUGH BAKER'S CALCULATOR (#framework/sourdough)
     ======================================================================== */

  function defaultSourdoughState() {
    return {
      totalFlour: 0,
      flours: [{ id: "flour-primary", name: "Flour", pct: 100, isPrimary: true }],
      core: {
        water: { name: "Water", pct: 60 },
        salt: { name: "Salt", pct: 2 },
        starter: { name: "Starter", pct: 10 },
      },
      inclusions: [{ id: "inc-honey", name: "Honey", pct: 5 }],
      notes: "",
    };
  }

  function sanitizeSourdough(raw) {
    const def = defaultSourdoughState();
    if (!raw || typeof raw !== "object") return def;
    const totalFlour = parseNonNeg(raw.totalFlour);
    let flours =
      Array.isArray(raw.flours) && raw.flours.length
        ? raw.flours.map((f, idx) => ({
            id: f.id || makeId("flour"),
            name: typeof f.name === "string" ? f.name : `Flour ${idx + 1}`,
            pct: parseNonNeg(f.pct),
            isPrimary: Boolean(f.isPrimary),
          }))
        : def.flours;
    if (!flours.some((f) => f.isPrimary)) flours[0].isPrimary = true;

    const core = {};
    CORE_ORDER.forEach((k) => {
      core[k] = {
        name: def.core[k].name,
        pct: raw.core?.[k] !== undefined ? parseNonNeg(raw.core[k].pct) : def.core[k].pct,
      };
    });

    const inclusions = Array.isArray(raw.inclusions)
      ? raw.inclusions.map((inc) => ({
          id: inc.id || makeId("inc"),
          name: typeof inc.name === "string" ? inc.name : "",
          pct: parseNonNeg(inc.pct),
        }))
      : [];

    const out = {
      totalFlour,
      flours,
      core,
      inclusions,
      notes: typeof raw.notes === "string" ? raw.notes : "",
    };
    rebalancePrimaryFlour(out);
    return out;
  }

  function rebalancePrimaryFlour(dough) {
    const primary = dough.flours.find((f) => f.isPrimary) || dough.flours[0];
    if (!primary) return;
    const secSum = dough.flours.filter((f) => !f.isPrimary).reduce((s, f) => s + f.pct, 0);
    primary.pct = Math.max(0, 100 - secSum);
  }

  function sourdoughMetrics(dough) {
    const flourTotalPct = dough.flours.reduce((s, f) => s + f.pct, 0);
    const secondaryFloursPct = dough.flours.filter((f) => !f.isPrimary).reduce((s, f) => s + f.pct, 0);
    const corePct = CORE_ORDER.reduce((s, k) => s + dough.core[k].pct, 0);
    const incPct = dough.inclusions.reduce((s, i) => s + i.pct, 0);
    const totalPct = flourTotalPct + corePct + incPct;
    const totalWeight = (dough.totalFlour * totalPct) / 100;
    return {
      flourTotalPct,
      secondaryFloursPct,
      hydrationPct: dough.core.water.pct,
      starterPct: dough.core.starter.pct,
      totalPct,
      totalWeight,
    };
  }

  function loadSourdoughDraft() {
    try {
      const saved = JSON.parse(localStorage.getItem(SOURDOUGH_DRAFT_KEY) || "null");
      return saved ? sanitizeSourdough(saved) : defaultSourdoughState();
    } catch {
      return defaultSourdoughState();
    }
  }

  function sortLinkedRecipes(recipes, type, defaultRecipeId) {
    return (recipes || [])
      .filter((r) => r.framework?.type === type)
      .sort((a, b) => {
        if (defaultRecipeId) {
          if (a.id === defaultRecipeId && b.id !== defaultRecipeId) return -1;
          if (b.id === defaultRecipeId && a.id !== defaultRecipeId) return 1;
        }
        return String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" });
      });
  }

  function resolveInitialLinkedRecipe(linkedRecipes, linkedRecipeId, defaultRecipeId) {
    if (!linkedRecipes || !linkedRecipes.length) return null;
    if (linkedRecipeId) {
      const match = linkedRecipes.find((r) => r.id === linkedRecipeId);
      if (match) return match;
    }
    if (defaultRecipeId) {
      const defMatch = linkedRecipes.find((r) => r.id === defaultRecipeId);
      if (defMatch) return defMatch;
    }
    return linkedRecipes[0];
  }

  function buildSourdoughIngredientGroups(dough) {
    const pctToG = (pct) => (dough.totalFlour * pct) / 100;
    const fmtLine = (name, pct) => {
      const label = name || "Ingredient";
      const pctText = `${formatNum(pct, 1)}%`;
      return dough.totalFlour > 0
        ? `${formatNum(pctToG(pct), 1)}g ${label} (${pctText})`
        : `${label} (${pctText})`;
    };

    const groups = [
      {
        label: "Flours",
        items: dough.flours.map((f) => fmtLine(f.name || "Flour", f.pct)),
      },
      {
        label: "Core Dough",
        items: CORE_ORDER.map((k) => fmtLine(dough.core[k].name, dough.core[k].pct)),
      },
    ];
    if (dough.inclusions.length) {
      groups.push({
        label: "Inclusions",
        items: dough.inclusions.map((i) => fmtLine(i.name || "Inclusion", i.pct)),
      });
    }
    return groups;
  }

  function buildSourdoughNewRecipeDraft(dough) {
    const m = sourdoughMetrics(dough);
    const parts = [];
    if (dough.totalFlour > 0) parts.push(`${formatNum(dough.totalFlour, 0)}g flour`);
    parts.push(`${formatNum(m.hydrationPct, 0)}% hydration`);
    parts.push(`${formatNum(m.starterPct, 0)}% starter`);
    if (m.totalWeight > 0) parts.push(`${formatNum(m.totalWeight, 0)}g dough`);

    return {
      title: `Sourdough Loaf (${formatNum(m.hydrationPct, 0)}% Hydration)`,
      subtitle: parts.join(" · "),
      tags: ["Bread & Dough", "Sourdough"],
      showOnMenu: false,
      imageUrl: "",
      meta: {
        prepTime: "",
        cookTime: "",
        yield: m.totalWeight > 0 ? `${formatNum(m.totalWeight, 0)}g total dough` : "",
        sourceName: "Sourdough Baker's Calculator",
        sourceUrl: "",
      },
      ingredientGroups: buildSourdoughIngredientGroups(dough),
      instructionGroups: [{ label: "", steps: [] }],
      notes: dough.notes || "",
      framework: { type: "sourdough", params: sanitizeSourdough(dough) },
    };
  }

  function buildSourdoughBatchLogSummary(dough) {
    const clean = sanitizeSourdough(dough);
    const m = sourdoughMetrics(clean);
    const pctToG = (pct) => (clean.totalFlour * pct) / 100;
    const hasWeight = clean.totalFlour > 0;
    const fmtPart = (name, pct) =>
      hasWeight
        ? `${name} ${formatNum(pct, 1)}% (${formatNum(pctToG(pct), 0)}g)`
        : `${name} ${formatNum(pct, 1)}%`;

    const flourParts = clean.flours.map((f) => fmtPart(f.name || "Flour", f.pct)).join(" + ");
    const parts = [
      hasWeight ? `${formatNum(clean.totalFlour, 0)}g flour (${flourParts})` : flourParts,
      ...CORE_ORDER.map((k) => fmtPart(clean.core[k].name, clean.core[k].pct)),
      ...clean.inclusions
        .filter((i) => i.name || i.pct > 0)
        .map((i) => fmtPart(i.name || "Inclusion", i.pct)),
    ];

    const summaryLine = hasWeight
      ? `${parts.join(" · ")} → ${formatNum(m.totalWeight, 0)}g total dough`
      : `${parts.join(" · ")} (${formatNum(m.totalPct, 1)}% total)`;

    return clean.notes.trim() ? `${summaryLine}\n${clean.notes.trim()}` : summaryLine;
  }

  function buildSourdoughUpdatedRecipe(rec, dough) {
    const clean = sanitizeSourdough(dough);
    const m = sourdoughMetrics(clean);
    const prevYield = String(rec.meta?.yield || "").trim();
    const isAutoYield = !prevYield || /^\d+(?:\.\d+)?\s*g\s+total\s+dough$/i.test(prevYield);
    return {
      ...rec,
      meta: {
        ...(rec.meta || {}),
        yield:
          isAutoYield && m.totalWeight > 0
            ? `${formatNum(m.totalWeight, 0)}g total dough`
            : prevYield,
      },
      ingredientGroups: buildSourdoughIngredientGroups(clean),
      notes: clean.notes,
      framework: { type: "sourdough", params: clean },
    };
  }

  function renderSourdoughView({ recipes, linkedRecipeId, defaultRecipeId, canEdit, justUpdated, justLogged }) {
    const linkedRecipes = sortLinkedRecipes(recipes, "sourdough", defaultRecipeId);
    const activeRecipe = resolveInitialLinkedRecipe(linkedRecipes, linkedRecipeId, defaultRecipeId);

    return `
      <div class="recipe-top-bar">
        <a class="back-link" href="#frameworks">← All Frameworks</a>
        <div class="recipe-top-actions">
          <button type="button" class="btn btn--sm" id="sd-copy-btn">Copy Summary</button>
          <button type="button" class="btn btn--ghost btn--sm" id="sd-reset-btn">Reset</button>
        </div>
      </div>

      <header class="page-head">
        <h1 class="page-title">Sourdough Baker's Calculator</h1>
        <p class="page-subtitle">Edit any <strong>%</strong> or <strong>g</strong> field — everything recalculates live in baker's percentages.</p>
      </header>

      ${renderRecipeLinkBar({
        linkedRecipes,
        activeRecipe,
        defaultRecipeId,
        canEdit,
        allowReset: true,
        allowLogBatch: true,
        justUpdated,
        justLogged,
      })}

      <section class="calc-hero">
        <div class="calc-hero__flour">
          <label for="sd-total-flour" class="section-label" style="margin-bottom:0.35rem; display:block;">Total Flour</label>
          <div class="calc-hero__row">
            <div class="unit-box unit-box--lg">
              <input type="number" id="sd-total-flour" inputmode="decimal" min="0" step="any" placeholder="0" />
              <span>g</span>
            </div>
            <div class="pill-bar">
              <button type="button" class="pill" data-sd-scale="0.5">×½</button>
              <button type="button" class="pill" data-sd-scale="2">×2</button>
            </div>
          </div>
        </div>

        <div class="calc-metrics">
          <div class="calc-metric">
            <span class="calc-metric__label">Hydration</span>
            <span class="calc-metric__val" id="sd-m-hydration">60%</span>
          </div>
          <div class="calc-metric">
            <span class="calc-metric__label">Starter</span>
            <span class="calc-metric__val" id="sd-m-starter">10%</span>
          </div>
          <div class="calc-metric calc-metric--accent">
            <span class="calc-metric__label">Total Dough</span>
            <span class="calc-metric__val" id="sd-m-weight">0 g</span>
          </div>
        </div>
      </section>

      <section class="calc-sheet">
        <div class="calc-table-head">
          <span>Ingredient</span>
          <span>Baker's (%)</span>
          <span>Weight (g)</span>
          <span></span>
        </div>

        <div class="calc-group">
          <div class="calc-group__head">
            <div class="tag-row">
              <h2 class="recipe-section-title" style="margin:0; border:0; padding:0;">Flours</h2>
              <span class="tag" id="sd-flour-badge">100%</span>
            </div>
            <button type="button" class="btn btn--ghost btn--sm" id="sd-add-flour">+ Add Flour</button>
          </div>
          <div id="sd-flours-list" class="calc-rows"></div>
          <p id="sd-flour-warn" class="modal-error" hidden>Secondary flours exceed 100%. Reduce one to balance total flour.</p>
        </div>

        <div class="calc-group">
          <div class="calc-group__head">
            <h2 class="recipe-section-title" style="margin:0; border:0; padding:0;">Core Dough</h2>
          </div>
          <div id="sd-core-list" class="calc-rows"></div>
        </div>

        <div class="calc-group">
          <div class="calc-group__head">
            <h2 class="recipe-section-title" style="margin:0; border:0; padding:0;">Inclusions</h2>
            <button type="button" class="btn btn--ghost btn--sm" id="sd-add-inc">+ Add Inclusion</button>
          </div>
          <div id="sd-inc-list" class="calc-rows"></div>
          <p id="sd-inc-empty" class="field-hint" hidden>No inclusions added yet. Add honey, olive oil, butter, milk powder, or seeds.</p>
        </div>

        <div class="calc-total-row">
          <div>
            <strong>Total Dough Weight</strong>
            <span class="field-hint" style="display:block; margin:0;">Edit to scale whole batch</span>
          </div>
          <span class="calc-total-pct" id="sd-total-pct">177%</span>
          <div class="unit-box">
            <input type="number" id="sd-total-weight" inputmode="decimal" min="0" step="any" aria-label="Total dough weight in grams" />
            <span>g</span>
          </div>
          <span></span>
        </div>
      </section>

      <section class="form-section" style="margin-top:1.25rem;">
        <label class="field-label">
          <span>Baking Notes <span class="field-opt">(saved locally in this browser)</span></span>
          <textarea id="sd-notes" class="field-textarea" rows="3" placeholder="Oven temp, folding schedule, proofing times…"></textarea>
        </label>
      </section>
    `;
  }

  function bindSourdoughEvents(stage, { recipes, linkedRecipeId, defaultRecipeId, canEdit, onSelectRecipeId, onSetDefaultRecipe, onLogBatch, onUpdateRecipe, onSaveAsNewRecipe }) {
    const linkedRecipes = sortLinkedRecipes(recipes, "sourdough", defaultRecipeId);
    let activeRecipe = resolveInitialLinkedRecipe(linkedRecipes, linkedRecipeId, defaultRecipeId);

    const loadFromRecipe = (rec) => {
      const next =
        rec?.framework?.type === "sourdough" && rec.framework.params && Object.keys(rec.framework.params).length
          ? sanitizeSourdough(rec.framework.params)
          : defaultSourdoughState();
      // Keep recipe.notes as the canonical note so edits made in the Recipe Editor always flow in cleanly
      if (typeof rec?.notes === "string") next.notes = rec.notes;
      return next;
    };

    let dough = activeRecipe ? loadFromRecipe(activeRecipe) : loadSourdoughDraft();

    const saveDraft = () => {
      try {
        localStorage.setItem(SOURDOUGH_DRAFT_KEY, JSON.stringify(dough));
      } catch {
        /* ignore */
      }
    };

    const pctToG = (pct) => (dough.totalFlour * pct) / 100;

    const totalFlourInput = stage.querySelector("#sd-total-flour");
    const totalWeightInput = stage.querySelector("#sd-total-weight");
    const floursList = stage.querySelector("#sd-flours-list");
    const coreList = stage.querySelector("#sd-core-list");
    const incList = stage.querySelector("#sd-inc-list");
    const incEmpty = stage.querySelector("#sd-inc-empty");
    const notesInput = stage.querySelector("#sd-notes");

    function sync(skipEl) {
      const setVal = (el, val) => {
        if (el && el !== skipEl) el.value = val;
      };
      setVal(totalFlourInput, dough.totalFlour > 0 ? formatNum(dough.totalFlour, 1) : "");

      dough.flours.forEach((f) => {
        setVal(floursList.querySelector(`[data-role="fpct"][data-id="${CSS.escape(f.id)}"]`), formatNum(f.pct, 2));
        setVal(floursList.querySelector(`[data-role="fg"][data-id="${CSS.escape(f.id)}"]`), formatNum(pctToG(f.pct), 1));
      });
      CORE_ORDER.forEach((k) => {
        const it = dough.core[k];
        setVal(coreList.querySelector(`[data-role="cpct"][data-id="${k}"]`), formatNum(it.pct, 2));
        setVal(coreList.querySelector(`[data-role="cg"][data-id="${k}"]`), formatNum(pctToG(it.pct), 1));
      });
      dough.inclusions.forEach((it) => {
        setVal(incList.querySelector(`[data-role="ipct"][data-id="${CSS.escape(it.id)}"]`), formatNum(it.pct, 2));
        setVal(incList.querySelector(`[data-role="ig"][data-id="${CSS.escape(it.id)}"]`), formatNum(pctToG(it.pct), 1));
      });

      const m = sourdoughMetrics(dough);
      const isOver = m.secondaryFloursPct > 100.001;
      const badge = stage.querySelector("#sd-flour-badge");
      if (badge) badge.textContent = `${formatNum(m.flourTotalPct, 1)}%`;
      stage.querySelector("#sd-flour-warn").hidden = !isOver;
      stage.querySelector("#sd-total-pct").textContent = `${formatNum(m.totalPct, 1)}%`;
      setVal(totalWeightInput, m.totalWeight > 0 ? formatNum(m.totalWeight, 1) : "");
      stage.querySelector("#sd-m-hydration").textContent = `${formatNum(m.hydrationPct, 1)}%`;
      stage.querySelector("#sd-m-starter").textContent = `${formatNum(m.starterPct, 1)}%`;
      stage.querySelector("#sd-m-weight").textContent = `${formatNum(m.totalWeight, 0)} g`;
    }

    function handleFlourWeight(flour, newW) {
      if (flour.isPrimary) {
        const secs = dough.flours.filter((f) => !f.isPrimary).map((f) => ({ f, w: pctToG(f.pct) }));
        const secTotal = secs.reduce((s, x) => s + x.w, 0);
        const nextTotal = newW + secTotal;
        dough.totalFlour = nextTotal;
        if (nextTotal > 0) {
          secs.forEach(({ f, w }) => (f.pct = (w / nextTotal) * 100));
          rebalancePrimaryFlour(dough);
        } else {
          secs.forEach(({ f }) => (f.pct = 0));
          flour.pct = 100;
        }
        return;
      }
      const others = dough.flours
        .filter((f) => !f.isPrimary && f.id !== flour.id)
        .map((f) => ({ f, w: pctToG(f.pct) }));
      const otherTotal = others.reduce((s, x) => s + x.w, 0);
      if (dough.totalFlour > 0 && newW + otherTotal <= dough.totalFlour) {
        flour.pct = (newW / dough.totalFlour) * 100;
        rebalancePrimaryFlour(dough);
      } else {
        const expanded = newW + otherTotal;
        dough.totalFlour = expanded;
        if (expanded > 0) {
          others.forEach(({ f, w }) => (f.pct = (w / expanded) * 100));
          flour.pct = (newW / expanded) * 100;
        } else {
          others.forEach(({ f }) => (f.pct = 0));
          flour.pct = 0;
        }
        rebalancePrimaryFlour(dough);
      }
    }

    function renderRows() {
      // Flours
      floursList.innerHTML = dough.flours
        .map(
          (f) => `
          <div class="calc-row">
            <div class="calc-row__name">
              <input type="text" class="calc-name-input" data-fname="${escapeHtml(f.id)}" value="${escapeHtml(f.name)}" placeholder="Flour name" />
              ${f.isPrimary && dough.flours.length > 1 ? `<span class="tag">Auto</span>` : ""}
            </div>
            <div class="unit-box ${f.isPrimary ? "is-readonly" : ""}">
              <input type="number" inputmode="decimal" min="0" step="any" data-role="fpct" data-id="${escapeHtml(f.id)}" ${f.isPrimary ? "readonly tabindex='-1'" : ""} />
              <span>%</span>
            </div>
            <div class="unit-box">
              <input type="number" inputmode="decimal" min="0" step="any" data-role="fg" data-id="${escapeHtml(f.id)}" />
              <span>g</span>
            </div>
            <div>${!f.isPrimary ? `<button type="button" class="btn btn--ghost btn--sm" data-rm-flour="${escapeHtml(f.id)}" aria-label="Remove flour">×</button>` : ""}</div>
          </div>`
        )
        .join("");

      // Core
      coreList.innerHTML = CORE_ORDER.map((k) => {
        const it = dough.core[k];
        return `
          <div class="calc-row">
            <div class="calc-row__name"><span>${escapeHtml(it.name)}</span></div>
            <div class="unit-box">
              <input type="number" inputmode="decimal" min="0" step="any" data-role="cpct" data-id="${k}" />
              <span>%</span>
            </div>
            <div class="unit-box">
              <input type="number" inputmode="decimal" min="0" step="any" data-role="cg" data-id="${k}" />
              <span>g</span>
            </div>
            <div></div>
          </div>`;
      }).join("");

      // Inclusions
      incEmpty.hidden = dough.inclusions.length > 0;
      incList.innerHTML = dough.inclusions
        .map(
          (it) => `
          <div class="calc-row">
            <div class="calc-row__name">
              <input type="text" class="calc-name-input" data-iname="${escapeHtml(it.id)}" value="${escapeHtml(it.name)}" placeholder="e.g. Honey, Olive Oil, Seeds…" />
            </div>
            <div class="unit-box">
              <input type="number" inputmode="decimal" min="0" step="any" data-role="ipct" data-id="${escapeHtml(it.id)}" />
              <span>%</span>
            </div>
            <div class="unit-box">
              <input type="number" inputmode="decimal" min="0" step="any" data-role="ig" data-id="${escapeHtml(it.id)}" />
              <span>g</span>
            </div>
            <div><button type="button" class="btn btn--ghost btn--sm" data-rm-inc="${escapeHtml(it.id)}" aria-label="Remove inclusion">×</button></div>
          </div>`
        )
        .join("");

      notesInput.value = dough.notes;
      bindRowInputs();
      sync(null);
    }

    function bindRowInputs() {
      floursList.querySelectorAll("[data-fname]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const f = dough.flours.find((x) => x.id === inp.dataset.fname);
          if (f) { f.name = inp.value; saveDraft(); }
        });
      });
      floursList.querySelectorAll('[data-role="fpct"]').forEach((inp) => {
        if (inp.readOnly) return;
        inp.addEventListener("input", () => {
          const f = dough.flours.find((x) => x.id === inp.dataset.id);
          if (!f) return;
          f.pct = parseNonNeg(inp.value);
          rebalancePrimaryFlour(dough);
          sync(inp);
          saveDraft();
        });
        inp.addEventListener("blur", () => sync(null));
      });
      floursList.querySelectorAll('[data-role="fg"]').forEach((inp) => {
        inp.addEventListener("input", () => {
          const f = dough.flours.find((x) => x.id === inp.dataset.id);
          if (!f) return;
          handleFlourWeight(f, parseNonNeg(inp.value));
          sync(inp);
          saveDraft();
        });
        inp.addEventListener("blur", () => sync(null));
      });
      floursList.querySelectorAll("[data-rm-flour]").forEach((btn) => {
        btn.addEventListener("click", () => {
          dough.flours = dough.flours.filter((f) => f.id !== btn.dataset.rmFlour);
          rebalancePrimaryFlour(dough);
          renderRows();
          saveDraft();
        });
      });

      coreList.querySelectorAll('[data-role="cpct"]').forEach((inp) => {
        inp.addEventListener("input", () => {
          dough.core[inp.dataset.id].pct = parseNonNeg(inp.value);
          sync(inp);
          saveDraft();
        });
        inp.addEventListener("blur", () => sync(null));
      });
      coreList.querySelectorAll('[data-role="cg"]').forEach((inp) => {
        inp.addEventListener("input", () => {
          const item = dough.core[inp.dataset.id];
          const g = parseNonNeg(inp.value);
          if (dough.totalFlour > 0) item.pct = (g / dough.totalFlour) * 100;
          else if (item.pct > 0) dough.totalFlour = g / (item.pct / 100);
          sync(inp);
          saveDraft();
        });
        inp.addEventListener("blur", () => sync(null));
      });

      incList.querySelectorAll("[data-iname]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const it = dough.inclusions.find((x) => x.id === inp.dataset.iname);
          if (it) { it.name = inp.value; saveDraft(); }
        });
      });
      incList.querySelectorAll('[data-role="ipct"]').forEach((inp) => {
        inp.addEventListener("input", () => {
          const it = dough.inclusions.find((x) => x.id === inp.dataset.id);
          if (!it) return;
          it.pct = parseNonNeg(inp.value);
          sync(inp);
          saveDraft();
        });
        inp.addEventListener("blur", () => sync(null));
      });
      incList.querySelectorAll('[data-role="ig"]').forEach((inp) => {
        inp.addEventListener("input", () => {
          const it = dough.inclusions.find((x) => x.id === inp.dataset.id);
          if (!it) return;
          const g = parseNonNeg(inp.value);
          if (dough.totalFlour > 0) it.pct = (g / dough.totalFlour) * 100;
          else if (it.pct > 0) dough.totalFlour = g / (it.pct / 100);
          sync(inp);
          saveDraft();
        });
        inp.addEventListener("blur", () => sync(null));
      });
      incList.querySelectorAll("[data-rm-inc]").forEach((btn) => {
        btn.addEventListener("click", () => {
          dough.inclusions = dough.inclusions.filter((x) => x.id !== btn.dataset.rmInc);
          renderRows();
          saveDraft();
        });
      });
    }

    totalFlourInput.addEventListener("input", () => {
      dough.totalFlour = parseNonNeg(totalFlourInput.value);
      sync(totalFlourInput);
      saveDraft();
    });
    totalFlourInput.addEventListener("blur", () => sync(null));

    stage.querySelectorAll("[data-sd-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = parseFloat(btn.dataset.sdScale);
        if (f > 0) {
          dough.totalFlour = Number((dough.totalFlour * f).toFixed(1));
          sync(null);
          saveDraft();
        }
      });
    });

    totalWeightInput.addEventListener("input", () => {
      const target = parseNonNeg(totalWeightInput.value);
      const m = sourdoughMetrics(dough);
      if (m.totalPct > 0) dough.totalFlour = target / (m.totalPct / 100);
      sync(totalWeightInput);
      saveDraft();
    });
    totalWeightInput.addEventListener("blur", () => sync(null));

    stage.querySelector("#sd-add-flour").addEventListener("click", () => {
      dough.flours.push({ id: makeId("flour"), name: `Flour ${dough.flours.length + 1}`, pct: 0, isPrimary: false });
      renderRows();
      saveDraft();
    });
    stage.querySelector("#sd-add-inc").addEventListener("click", () => {
      dough.inclusions.push({ id: makeId("inc"), name: "", pct: 0 });
      renderRows();
      saveDraft();
    });
    notesInput.addEventListener("input", () => {
      dough.notes = notesInput.value;
      saveDraft();
    });
    const linkBar = bindRecipeLinkBar(stage, {
      recipes: linkedRecipes,
      initialRecipe: activeRecipe,
      defaultRecipeId,
      onPickRecipe: (rec) => {
        activeRecipe = rec;
        if (onSelectRecipeId) onSelectRecipeId(rec?.id || null);
        if (rec) {
          dough = loadFromRecipe(rec);
          renderRows();
          saveDraft();
        }
      },
      onSetDefault: async (nextDefaultId) => {
        if (onSelectRecipeId && activeRecipe) onSelectRecipeId(activeRecipe.id);
        if (onSetDefaultRecipe) await onSetDefaultRecipe(nextDefaultId);
      },
      getBatchLogSummary: () => buildSourdoughBatchLogSummary(dough),
      onLogBatch: async (rec, entry) => {
        if (!rec || !onLogBatch) return;
        if (onSelectRecipeId) onSelectRecipeId(rec.id);
        await onLogBatch(rec.id, entry);
      },
      onUpdate: async (rec) => {
        if (!rec) return;
        const updated = buildSourdoughUpdatedRecipe(rec, dough);
        await onUpdateRecipe(updated);
        activeRecipe = updated;
      },
      onSaveAsNew: () => {
        onSaveAsNewRecipe(buildSourdoughNewRecipeDraft(dough));
      },
    });

    stage.querySelector("#sd-reset-btn").addEventListener("click", () => {
      activeRecipe = null;
      if (onSelectRecipeId) onSelectRecipeId(null);
      dough = defaultSourdoughState();
      linkBar.setActiveRecipe(null);
      renderRows();
      saveDraft();
    });
    stage.querySelector("#sd-copy-btn").addEventListener("click", async () => {
      const m = sourdoughMetrics(dough);
      const lines = [
        activeRecipe ? `Sourdough — ${activeRecipe.title}` : "Sourdough Dough Formula",
        `Total Flour: ${formatNum(dough.totalFlour, 1)}g | Hydration: ${formatNum(m.hydrationPct, 1)}% | Total Dough: ${formatNum(m.totalWeight, 0)}g`,
        "",
        ...dough.flours.map((f) => `• ${f.name}: ${formatNum(pctToG(f.pct), 1)}g (${formatNum(f.pct, 1)}%)`),
        ...CORE_ORDER.map((k) => `• ${dough.core[k].name}: ${formatNum(pctToG(dough.core[k].pct), 1)}g (${formatNum(dough.core[k].pct, 1)}%)`),
        ...dough.inclusions.map((i) => `• ${i.name || "Inclusion"}: ${formatNum(pctToG(i.pct), 1)}g (${formatNum(i.pct, 1)}%)`),
        dough.notes ? `\nNotes: ${dough.notes}` : "",
      ];
      try {
        await navigator.clipboard.writeText(lines.join("\n"));
        const b = stage.querySelector("#sd-copy-btn");
        b.textContent = "Copied!";
        setTimeout(() => (b.textContent = "Copy Summary"), 1800);
      } catch {
        alert(lines.join("\n"));
      }
    });

    renderRows();
  }

  /* ========================================================================
     3. CHILI BATCH SCALER (#framework/chili)
     Ported directly from import/chili_batch_scaler.html into Kindle theme!
     ======================================================================== */

  function formatFraction(num) {
    const rounded = Math.round(num * 8) / 8;
    const whole = Math.floor(rounded);
    const rem = rounded - whole;
    const fracMap = { 0.125: "1/8", 0.25: "1/4", 0.375: "3/8", 0.5: "1/2", 0.625: "5/8", 0.75: "3/4", 0.875: "7/8" };
    const fracStr = fracMap[rem] || "";
    if (whole === 0 && fracStr) return fracStr;
    if (whole > 0 && fracStr) return `${whole} ${fracStr}`;
    return `${whole}`;
  }

  function formatChiliUnit(amount, unit) {
    if (unit === "tsp" && amount >= 3) return `${formatFraction(amount / 3)} Tbsp`;
    if (unit === "Tbsp" && amount >= 4 && amount % 4 === 0) {
      const cups = amount / 16;
      return `${formatFraction(cups)} ${cups === 1 ? "cup" : "cups"}`;
    }
    const label =
      unit === "cup" && amount !== 1
        ? "cups"
        : unit === "lb" && amount !== 1
        ? "lbs"
        : unit === "clove" && amount !== 1
        ? "cloves"
        : unit;
    return `${formatFraction(amount)} ${label}`;
  }

  function computeChiliBatch(cs) {
    const m = cs.meatLbs / 2;
    const isGround = cs.meatType === "ground";
    const isExtra = cs.thickness === "extra";

    const protein = [
      {
        name: isGround ? "Ground Beef (80/20 or 85/15)" : "Leftover Cooked Roast",
        amount: formatChiliUnit(2 * m, "lb"),
        note: isGround ? "Sear well; leave ~2 Tbsp fat in pot" : "Cubed or shredded; fold in at the end",
      },
      {
        name: "Mixed Aromatics",
        amount: formatChiliUnit(3 * m, "cup"),
        note: "Onion, sweet bell pepper, carrot (fresh or frozen)",
      },
    ];
    if (cs.spiceMode === "individual") {
      protein.push({
        name: "Garlic (Fresh or Dried)",
        amount: `${Math.round(5 * m)} cloves`,
        note: `Or ${formatChiliUnit(1.5 * m, "tsp")} granulated garlic`,
      });
    }

    const spices =
      cs.spiceMode === "jar"
        ? [
            {
              name: "Pint-Jar Chili Blend",
              amount: formatChiliUnit(0.5 * m, "cup"),
              note: "Shake jar before scooping; bloom 60 sec in fat",
            },
            {
              name: "Kosher Salt",
              amount: `${formatChiliUnit(1.5 * m, "tsp")}–${formatChiliUnit(2 * m, "tsp")}`,
              note: "Start lower if homemade stock is salted",
            },
          ]
        : [
            { name: "Ancho Chile Powder", amount: formatChiliUnit(3 * m, "Tbsp"), note: "Mild, fruity, kid-friendly base" },
            { name: "Smoked Paprika", amount: formatChiliUnit(1 * m, "Tbsp"), note: "Slow-cooked smoky depth" },
            { name: "Ground Cumin", amount: formatChiliUnit(1 * m, "Tbsp"), note: "Earthy warmth" },
            { name: "Dried Oregano", amount: formatChiliUnit(2 * m, "tsp"), note: "Crush between fingers when adding" },
            { name: "Unsweetened Cocoa Powder", amount: formatChiliUnit(1.5 * m, "tsp"), note: "Deepens beef flavor; zero sweetness" },
            {
              name: "Kosher Salt",
              amount: `${formatChiliUnit(1.5 * m, "tsp")}–${formatChiliUnit(2 * m, "tsp")}`,
              note: "Adjust to taste at the end",
            },
            { name: "Black Pepper", amount: formatChiliUnit(0.5 * m, "tsp"), note: "Freshly cracked" },
          ];

    const stockCups = isExtra ? 1.5 * m : 2 * m;
    const tomatoPowderTbsp = isExtra ? 2 * m : 1 * m;
    const liquids = [
      { name: "Canned Tomato Sauce", amount: formatChiliUnit(2 * m, "cup"), note: "Smooth garden/canned tomato base" },
      { name: "Beef or Bone Stock", amount: formatChiliUnit(stockCups, "cup"), note: "Optional: swap a splash for black coffee" },
      { name: "Freeze-Dried Tomato Powder", amount: formatChiliUnit(tomatoPowderTbsp, "Tbsp"), note: "Whisk in 1 Tbsp at a time during final 10 min" },
      { name: "Apple Cider Vinegar or Lime", amount: formatChiliUnit(2 * m, "tsp"), note: "Stir in off the heat to brighten flavors" },
    ];

    return {
      bowls: Math.round(3.5 * cs.meatLbs),
      simmer: isGround ? "30–45 min" : "15–20 min",
      methodTip: isGround
        ? "Brown ground beef hard, scoop onto a plate, sweat veggies in the leftover fat, bloom spices, add liquids and blitz smooth with an immersion blender, then stir beef back in to simmer."
        : "Sauté veggies in 1–2 Tbsp butter or tallow, bloom spices, add liquids and blitz smooth with an immersion blender, then fold in cubed/shredded cooked roast for the final 15–20 minutes.",
      protein,
      spices,
      liquids,
    };
  }

  function defaultChiliState() {
    return {
      meatLbs: 2,
      meatType: "ground",
      thickness: "extra",
      spiceMode: "individual",
    };
  }

  function buildChiliIngredientGroups(cs) {
    const b = computeChiliBatch(cs);
    const fmt = (i) => `${i.amount} ${i.name}`;
    return [
      { label: "Protein & Veggies", items: b.protein.map(fmt) },
      { label: "Spices & Depth", items: b.spices.map(fmt) },
      { label: "Liquids & Finish", items: b.liquids.map(fmt) },
    ];
  }

  function buildChiliInstructionGroups(cs) {
    const isGround = cs.meatType === "ground";
    const spiceStep =
      cs.spiceMode === "jar"
        ? "Add the Pint-Jar Chili Blend and kosher salt. Stir constantly for 30–60 seconds until deeply fragrant."
        : "Add the garlic, ancho chile powder, smoked paprika, cumin, oregano, cocoa powder, salt, and black pepper. Stir constantly for 30–60 seconds until deeply fragrant.";

    const steps = isGround
      ? [
          { text: "Brown the Beef: Heat a Dutch oven over medium-high heat and sear the ground beef hard until dark browned edges form. Drain excess grease leaving ~2 Tbsp in the pot, and transfer the beef to a plate." },
          { text: "Sweat the Veggies: Cook the chopped onion, sweet bell pepper, and carrot in the leftover fat for 5–8 minutes until softened and sweet." },
          { text: `Bloom the Spices: ${spiceStep}` },
          { text: "Deglaze & Blend: Pour in the beef stock and canned tomato sauce, scraping every browned bit off the bottom. Blitz the veggie-tomato base smooth with an immersion blender." },
          { text: "Simmer: Stir the browned beef back in, bring to a gentle bubble, drop heat to low, and simmer uncovered for 30–45 minutes." },
          { text: "Thicken & Brighten: During the final 10 minutes, whisk in the freeze-dried tomato powder 1 Tbsp at a time until thick. Remove from heat, stir in apple cider vinegar or lime juice, and adjust salt to taste." },
        ]
      : [
          { text: "Sweat the Veggies: Heat 1–2 Tbsp butter or tallow in a Dutch oven over medium heat. Cook the chopped onion, sweet bell pepper, and carrot for 5–8 minutes until softened." },
          { text: `Bloom the Spices: ${spiceStep}` },
          { text: "Deglaze & Blend: Pour in the beef stock and canned tomato sauce. Blitz the veggie-tomato base smooth with an immersion blender." },
          { text: "Simmer with Roast: Fold in the cubed or shredded leftover roast, bring to a gentle bubble, drop heat to low, and simmer uncovered for 15–20 minutes." },
          { text: "Thicken & Brighten: During the final 10 minutes, whisk in the freeze-dried tomato powder 1 Tbsp at a time until thick. Remove from heat, stir in apple cider vinegar or lime juice, and adjust salt to taste." },
        ];

    return [{ label: "Dutch Oven Method", steps }];
  }

  function buildChiliNewRecipeDraft(cs) {
    const b = computeChiliBatch(cs);
    const wt = formatChiliUnit(cs.meatLbs, "lb");
    const isGround = cs.meatType === "ground";
    const thickLabel = cs.thickness === "extra" ? "Extra thick" : "Standard thick";

    return {
      title: isGround ? `Dutch Oven Chili (${wt})` : `Leftover Roast Chili (${wt})`,
      subtitle: `${thickLabel} stovetop chili · ~${b.bowls} hearty bowls`,
      tags: ["Entrees", "Freezer-Friendly"],
      showOnMenu: true,
      imageUrl: "",
      meta: {
        prepTime: "15 min",
        cookTime: b.simmer,
        yield: `~${b.bowls} hearty bowls`,
        sourceName: "Chili Batch Scaler",
        sourceUrl: "",
      },
      ingredientGroups: buildChiliIngredientGroups(cs),
      instructionGroups: buildChiliInstructionGroups(cs),
      notes: "",
      framework: { type: "chili", params: { ...defaultChiliState(), ...cs } },
    };
  }

  function buildChiliUpdatedRecipe(rec, cs) {
    const clean = { ...defaultChiliState(), ...cs };
    const b = computeChiliBatch(clean);
    return {
      ...rec,
      meta: {
        ...(rec.meta || {}),
        cookTime: b.simmer,
        yield: `~${b.bowls} hearty bowls (${formatChiliUnit(clean.meatLbs, "lb")} meat)`,
      },
      ingredientGroups: buildChiliIngredientGroups(clean),
      framework: { type: "chili", params: clean },
    };
  }

  function renderChiliView({ pantry }) {
    const freezerBeef = (pantry || []).filter(
      (p) => p.location === "Freezer" && /beef|roast|venison/i.test(p.name || "") && Number(p.qty) > 0
    );

    return `
      <div class="recipe-top-bar">
        <a class="back-link" href="#frameworks">← All Frameworks</a>
        <div class="recipe-top-actions">
          <button type="button" class="btn btn--sm" id="ch-copy-btn">Copy Batch</button>
        </div>
      </div>

      <header class="page-head">
        <h1 class="page-title">Chili Batch Scaler</h1>
        <p class="page-subtitle">Standalone read-only scaler for sugar-free, bean-free Dutch oven chili — adjust meat weight and pantry toggles on the fly.</p>
      </header>

      ${
        freezerBeef.length
          ? `<div class="callout-note" style="margin-top:0; margin-bottom:1.25rem;">
               <strong>In Your Freezer Right Now:</strong>
               ${freezerBeef.map((b) => `${escapeHtml(b.name)} (${b.qty}${b.unit ? ` × ${escapeHtml(b.unit)}` : ""})`).join(" · ")}
             </div>`
          : ""
      }

      <section class="cs-controls-grid">
        <div class="cs-control-box">
          <div class="cs-control-box__top">
            <label for="ch-weight-slider" class="section-label" style="margin:0;">Meat Weight</label>
            <span class="slider-row__value" id="ch-weight-display">2 lbs</span>
          </div>
          <input type="range" id="ch-weight-slider" class="range-input" min="1" max="6" step="0.5" value="2" />
          <div class="cs-ticks"><span>1 lb</span><span>2 lbs</span><span>4 lbs</span><span>6 lbs</span></div>
        </div>

        <div class="cs-control-box">
          <span class="section-label" style="margin:0 0 0.45rem;">Meat Type</span>
          <div class="aa-segment" style="grid-template-columns:1fr 1fr;">
            <button type="button" class="aa-option" data-ch-group="meatType" data-ch-val="ground">Raw Ground Beef</button>
            <button type="button" class="aa-option" data-ch-group="meatType" data-ch-val="roast">Leftover Roast</button>
          </div>
        </div>

        <div class="cs-control-box">
          <span class="section-label" style="margin:0 0 0.45rem;">Thickness</span>
          <div class="aa-segment" style="grid-template-columns:1fr 1fr;">
            <button type="button" class="aa-option" data-ch-group="thickness" data-ch-val="extra">Extra Thick</button>
            <button type="button" class="aa-option" data-ch-group="thickness" data-ch-val="standard">Standard Thick</button>
          </div>
        </div>

        <div class="cs-control-box">
          <span class="section-label" style="margin:0 0 0.45rem;">Spice Format</span>
          <div class="aa-segment" style="grid-template-columns:1fr 1fr;">
            <button type="button" class="aa-option" data-ch-group="spiceMode" data-ch-val="jar">Pint-Jar Blend</button>
            <button type="button" class="aa-option" data-ch-group="spiceMode" data-ch-val="individual">Individual Spices</button>
          </div>
        </div>
      </section>

      <section class="callout-note" style="margin-top:1.25rem;">
        <div class="recipe-meta-strip" style="margin-top:0; margin-bottom:0.55rem;">
          <span><strong>Estimated Yield:</strong> <span id="ch-yield">7 hearty bowls</span></span>
          <span><strong>Simmer Window:</strong> <span id="ch-simmer">30–45 min</span></span>
        </div>
        <div><strong>Dutch Oven Order:</strong> <span id="ch-tip"></span></div>
      </section>

      <section class="card-grid" style="margin-top:1.25rem;">
        <div class="eink-card">
          <h2 class="recipe-section-title">Protein &amp; Veggies</h2>
          <ul class="cs-ing-list" id="ch-list-protein"></ul>
        </div>
        <div class="eink-card">
          <h2 class="recipe-section-title">Spices &amp; Depth</h2>
          <ul class="cs-ing-list" id="ch-list-spices"></ul>
        </div>
        <div class="eink-card">
          <h2 class="recipe-section-title">Liquids &amp; Finish</h2>
          <ul class="cs-ing-list" id="ch-list-liquids"></ul>
        </div>
      </section>
    `;
  }

  function bindChiliEvents(stage) {
    let cs = defaultChiliState();
    try {
      const draft = JSON.parse(localStorage.getItem(CHILI_DRAFT_KEY) || "null");
      if (draft) cs = { ...cs, ...draft };
    } catch {
      /* ignore */
    }

    const saveDraft = () => {
      try {
        localStorage.setItem(CHILI_DRAFT_KEY, JSON.stringify(cs));
      } catch {
        /* ignore */
      }
    };

    const slider = stage.querySelector("#ch-weight-slider");
    const renderItems = (el, items) => {
      el.innerHTML = items
        .map(
          (i) => `
          <li class="cs-ing-item">
            <div class="cs-ing-item__top">
              <span>${escapeHtml(i.name)}</span>
              <strong>${escapeHtml(i.amount)}</strong>
            </div>
            ${i.note ? `<small>${escapeHtml(i.note)}</small>` : ""}
          </li>`
        )
        .join("");
    };

    function update() {
      slider.value = String(cs.meatLbs);
      stage.querySelector("#ch-weight-display").textContent = formatChiliUnit(cs.meatLbs, "lb");

      stage.querySelectorAll("[data-ch-group]").forEach((btn) => {
        const active = cs[btn.dataset.chGroup] === btn.dataset.chVal;
        btn.classList.toggle("is-selected", active);
        btn.setAttribute("aria-pressed", String(active));
      });

      const batch = computeChiliBatch(cs);
      stage.querySelector("#ch-yield").textContent = `${batch.bowls} hearty bowls`;
      stage.querySelector("#ch-simmer").textContent = batch.simmer;
      stage.querySelector("#ch-tip").textContent = batch.methodTip;
      renderItems(stage.querySelector("#ch-list-protein"), batch.protein);
      renderItems(stage.querySelector("#ch-list-spices"), batch.spices);
      renderItems(stage.querySelector("#ch-list-liquids"), batch.liquids);
    }

    slider.addEventListener("input", () => {
      cs.meatLbs = parseFloat(slider.value);
      update();
      saveDraft();
    });

    stage.querySelectorAll("[data-ch-group]").forEach((btn) => {
      btn.addEventListener("click", () => {
        cs[btn.dataset.chGroup] = btn.dataset.chVal;
        update();
        saveDraft();
      });
    });

    stage.querySelector("#ch-copy-btn").addEventListener("click", async () => {
      const b = computeChiliBatch(cs);
      const lines = [
        `Chili Batch (${formatChiliUnit(cs.meatLbs, "lb")} · ${b.bowls} bowls)`,
        "",
        ...b.protein.map((i) => `• ${i.name}: ${i.amount}`),
        ...b.spices.map((i) => `• ${i.name}: ${i.amount}`),
        ...b.liquids.map((i) => `• ${i.name}: ${i.amount}`),
      ];
      try {
        await navigator.clipboard.writeText(lines.join("\n"));
        const btn = stage.querySelector("#ch-copy-btn");
        btn.textContent = "Copied!";
        setTimeout(() => (btn.textContent = "Copy Batch"), 1800);
      } catch {
        alert(lines.join("\n"));
      }
    });

    update();
  }

  /* ========================================================================
     Shared Recipe <-> Framework Link Bar
     ======================================================================== */

  function renderStarSvg(filled) {
    return filled
      ? `<svg class="icon-inline" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.5 14.9 8.6 21.6 9.5 16.7 14.2 17.9 20.9 12 17.7 6.1 20.9 7.3 14.2 2.4 9.5 9.1 8.6 12 2.5"/></svg>`
      : `<svg class="icon-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.5 14.9 8.6 21.6 9.5 16.7 14.2 17.9 20.9 12 17.7 6.1 20.9 7.3 14.2 2.4 9.5 9.1 8.6 12 2.5"/></svg>`;
  }

  function getLocalTodayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function renderRecipeLinkBar({ linkedRecipes, activeRecipe, defaultRecipeId, canEdit, allowReset, allowLogBatch, justUpdated, justLogged }) {
    if (!linkedRecipes.length && !canEdit) return "";

    const isStarred = Boolean(activeRecipe && defaultRecipeId && activeRecipe.id === defaultRecipeId);
    const showStarBtn = canEdit && linkedRecipes.length > 1;

    let leftHtml = "";
    if (!linkedRecipes.length) {
      leftHtml = `<span class="field-hint" style="margin:0;">No linked recipes yet — save your formula as a new recipe anytime.</span>`;
    } else if (linkedRecipes.length === 1 && !allowReset) {
      const only = linkedRecipes[0];
      leftHtml = `
        <span class="section-label" style="margin:0;">Linked Recipe:</span>
        <strong style="font-size:0.95rem;">${escapeHtml(only.title)}</strong>
        <input type="hidden" id="fw-recipe-select" value="${escapeHtml(only.id)}" />
      `;
    } else {
      leftHtml = `
        <label for="fw-recipe-select" class="section-label" style="margin:0;">Linked Recipe:</label>
        <select id="fw-recipe-select" class="sort-select">
          ${linkedRecipes
            .map((r) => {
              const label = defaultRecipeId && r.id === defaultRecipeId ? `★ ${r.title}` : r.title;
              return `<option value="${escapeHtml(r.id)}" data-raw-title="${escapeHtml(r.title)}" ${
                activeRecipe && r.id === activeRecipe.id ? "selected" : ""
              }>${escapeHtml(label)}</option>`;
            })
            .join("")}
        </select>
        ${
          showStarBtn
            ? `<button
                 type="button"
                 id="fw-default-btn"
                 class="icon-action-btn star-btn ${isStarred ? "is-starred" : ""}"
                 aria-pressed="${isStarred}"
                 aria-label="${isStarred ? "Default recipe (tap to clear)" : "Set as default recipe"}"
                 title="${isStarred ? "Default recipe for this calculator (tap to clear)" : "Set as default recipe for this calculator"}"
                 ${activeRecipe ? "" : "hidden"}
               >${renderStarSvg(isStarred)}</button>`
            : ""
        }
      `;
    }

    return `
      <div class="fw-link-bar">
        <div class="fw-link-bar__left">${leftHtml}</div>
        <div class="fw-link-bar__actions">
          <a id="fw-view-recipe-link" class="btn btn--ghost btn--sm" href="${activeRecipe ? `#recipe/${encodeURIComponent(activeRecipe.id)}` : "#recipes"}" ${activeRecipe ? "" : "hidden"}>Open Full Recipe →</a>
          ${
            canEdit
              ? `
                ${
                  allowLogBatch
                    ? `<button type="button" id="fw-log-batch-btn" class="btn btn--sm" ${activeRecipe ? "" : "hidden"}>${justLogged ? "Logged ✓" : "Log This Batch"}</button>`
                    : ""
                }
                <button type="button" id="fw-update-recipe-btn" class="btn btn--sm" ${activeRecipe ? "" : "hidden"}>${justUpdated ? "Updated ✓" : "Update Recipe"}</button>
                <button type="button" id="fw-save-new-btn" class="btn btn--primary btn--sm">Save as New Recipe</button>
              `
              : ""
          }
        </div>
      </div>
      ${
        canEdit && allowLogBatch
          ? `<form id="fw-log-drawer" class="cook-log__form fw-log-drawer" hidden>
               <div class="cook-log__form-row">
                 <label class="field-label" style="max-width:190px;">
                   <span>Bake Date</span>
                   <input type="date" id="fw-log-date" class="field-input field-input--sm" value="${escapeHtml(getLocalTodayIso())}" required />
                 </label>
                 <span class="field-hint" style="margin:0; align-self:flex-end;">Saves into this linked recipe's Cook Log.</span>
               </div>
               <label class="field-label">
                 <span>Batch Summary &amp; Notes</span>
                 <textarea id="fw-log-notes" class="field-textarea" rows="3" required></textarea>
               </label>
               <div class="cook-log__form-actions">
                 <button type="submit" class="btn btn--primary btn--sm" id="fw-log-save-btn">Save to Cook Log</button>
                 <button type="button" class="btn btn--ghost btn--sm" id="fw-log-cancel-btn">Cancel</button>
               </div>
             </form>`
          : ""
      }
    `;
  }

  function bindRecipeLinkBar(stage, { recipes, initialRecipe, defaultRecipeId, onPickRecipe, onSetDefault, getBatchLogSummary, onLogBatch, onUpdate, onSaveAsNew }) {
    const sel = stage.querySelector("#fw-recipe-select");
    const starBtn = stage.querySelector("#fw-default-btn");
    const link = stage.querySelector("#fw-view-recipe-link");
    const logBtn = stage.querySelector("#fw-log-batch-btn");
    const logDrawer = stage.querySelector("#fw-log-drawer");
    const logDateInput = stage.querySelector("#fw-log-date");
    const logNotesInput = stage.querySelector("#fw-log-notes");
    const logSaveBtn = stage.querySelector("#fw-log-save-btn");
    const logCancelBtn = stage.querySelector("#fw-log-cancel-btn");
    const updateBtn = stage.querySelector("#fw-update-recipe-btn");
    const saveNewBtn = stage.querySelector("#fw-save-new-btn");
    let current = initialRecipe || null;
    let currentDefaultId = defaultRecipeId || null;

    function syncStarUI() {
      if (!starBtn) return;
      starBtn.hidden = !current;
      const starred = Boolean(current && currentDefaultId && current.id === currentDefaultId);
      starBtn.classList.toggle("is-starred", starred);
      starBtn.setAttribute("aria-pressed", String(starred));
      starBtn.setAttribute("aria-label", starred ? "Default recipe (tap to clear)" : "Set as default recipe");
      starBtn.setAttribute(
        "title",
        starred ? "Default recipe for this calculator (tap to clear)" : "Set as default recipe for this calculator"
      );
      starBtn.innerHTML = renderStarSvg(starred);

      if (sel && sel.tagName === "SELECT") {
        sel.querySelectorAll("option[data-raw-title]").forEach((opt) => {
          const raw = opt.dataset.rawTitle || opt.textContent.replace(/^★\s*/, "");
          opt.textContent = currentDefaultId && opt.value === currentDefaultId ? `★ ${raw}` : raw;
        });
      }
    }

    function syncBarUI(rec) {
      current = rec || null;
      if (link) {
        link.hidden = !current;
        if (current) link.href = `#recipe/${encodeURIComponent(current.id)}`;
      }
      if (logBtn) logBtn.hidden = !current;
      if (logDrawer && !current) logDrawer.hidden = true;
      if (updateBtn) updateBtn.hidden = !current;
      if (sel && sel.tagName === "SELECT") {
        const existingPlaceholder = sel.querySelector("[data-reset-placeholder]");
        if (current) {
          if (existingPlaceholder) existingPlaceholder.remove();
          sel.value = current.id;
        } else {
          if (!existingPlaceholder) {
            const opt = document.createElement("option");
            opt.value = "";
            opt.disabled = true;
            opt.selected = true;
            opt.dataset.resetPlaceholder = "1";
            opt.textContent = "— Fresh Defaults —";
            sel.insertBefore(opt, sel.firstChild);
          }
          sel.value = "";
        }
      }
      syncStarUI();
    }

    logBtn?.addEventListener("click", () => {
      if (!current || !logDrawer) return;
      if (!logDrawer.hidden) {
        logDrawer.hidden = true;
        return;
      }
      if (logDateInput) logDateInput.value = getLocalTodayIso();
      if (logNotesInput) {
        logNotesInput.value = typeof getBatchLogSummary === "function" ? getBatchLogSummary() : "";
      }
      logDrawer.hidden = false;
      logNotesInput?.focus();
    });

    logCancelBtn?.addEventListener("click", () => {
      if (logDrawer) logDrawer.hidden = true;
    });

    logDrawer?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!current || !onLogBatch) return;
      const date = (logDateInput?.value || getLocalTodayIso()).trim().slice(0, 10);
      const notes = (logNotesInput?.value || "").trim();
      if (!notes) {
        logNotesInput?.focus();
        return;
      }
      if (logSaveBtn) {
        logSaveBtn.disabled = true;
        logSaveBtn.textContent = "Saving…";
      }
      try {
        await onLogBatch(current, { date, notes });
        logDrawer.hidden = true;
        if (logBtn) {
          logBtn.textContent = "Logged ✓";
          setTimeout(() => {
            logBtn.textContent = "Log This Batch";
          }, 2000);
        }
      } catch (err) {
        alert(err?.message || "Could not log batch.");
      } finally {
        if (logSaveBtn) {
          logSaveBtn.disabled = false;
          logSaveBtn.textContent = "Save to Cook Log";
        }
      }
    });

    if (sel && sel.tagName === "SELECT") {
      sel.addEventListener("change", () => {
        const rec = (recipes || []).find((r) => r.id === sel.value) || null;
        syncBarUI(rec);
        onPickRecipe(rec);
      });
    }

    starBtn?.addEventListener("click", async () => {
      if (!current || !onSetDefault) return;
      const prevDefault = currentDefaultId;
      const nextDefault = current.id === currentDefaultId ? null : current.id;
      currentDefaultId = nextDefault;
      syncStarUI();
      try {
        await onSetDefault(nextDefault);
      } catch (err) {
        currentDefaultId = prevDefault;
        syncStarUI();
        alert(err?.message || "Could not update default recipe.");
      }
    });

    updateBtn?.addEventListener("click", async () => {
      if (!current) return;
      updateBtn.disabled = true;
      updateBtn.textContent = "Updating…";
      try {
        await onUpdate(current);
        updateBtn.textContent = "Updated!";
        setTimeout(() => {
          updateBtn.disabled = false;
          updateBtn.textContent = "Update Recipe";
        }, 1800);
      } catch (err) {
        alert(err?.message || "Could not update recipe.");
        updateBtn.disabled = false;
        updateBtn.textContent = "Update Recipe";
      }
    });

    saveNewBtn?.addEventListener("click", () => {
      onSaveAsNew();
    });

    return { setActiveRecipe: syncBarUI };
  }

  window.MoserFrameworks = {
    REGISTRY,
    renderHub,
    renderSourdoughView,
    bindSourdoughEvents,
    renderChiliView,
    bindChiliEvents,
  };
})();
