/* ==========================================================================
   Moser Mix & Make — Feature 8: Interactive Kitchen Frameworks
   Includes:
   - Frameworks Hub (#frameworks) + extensible FRAMEWORK_REGISTRY
   - Sourdough Baker's Calculator (#framework/sourdough) ported from
     SourdoughBakingCalculator into the Kindle e-reader theme
   - Whole-Food Chili Batch Scaler (#framework/chili) ported from
     chili_batch_scaler.html into the Kindle e-reader theme
   - Recipe <-> Framework linking (load initial params from any linked recipe,
     or save updated defaults back to the linked recipe as Admin)
   ========================================================================== */

(function () {
  const SOURDOUGH_DRAFT_KEY = "moser_sourdough_calc_draft_v1";
  const CHILI_DRAFT_KEY = "moser_chili_calc_draft_v1";
  const CORE_ORDER = ["water", "salt", "starter"];

  const REGISTRY = [
    {
      id: "sourdough",
      title: "Sourdough Baker's Calculator",
      meta: "Baker's Percentages · Grams",
      description:
        "Scale total flour or total dough weight, auto-balance multi-flour blends to 100%, tweak hydration/salt/starter bidirectionally, and add inclusions.",
    },
    {
      id: "chili",
      title: "Whole-Food Chili Batch Scaler",
      meta: "Meat Weight · Pantry Setup",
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
          const linkedCount = (recipes || []).filter((r) => r.framework?.type === fw.id).length;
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
      totalFlour: 500,
      flours: [{ id: "flour-primary", name: "Bread Flour", pct: 100, isPrimary: true }],
      core: {
        water: { name: "Water", pct: 68 },
        salt: { name: "Salt", pct: 2 },
        starter: { name: "Starter", pct: 20 },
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

  function renderSourdoughView({ recipes, linkedRecipeId, canEdit }) {
    const linkedRecipes = (recipes || []).filter(
      (r) =>
        r.framework?.type === "sourdough" ||
        (r.tags || []).some((t) => t.toLowerCase().includes("sourdough"))
    );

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
        frameworkType: "sourdough",
        linkedRecipes,
        linkedRecipeId,
        canEdit,
      })}

      <section class="calc-hero">
        <div class="calc-hero__flour">
          <label for="sd-total-flour" class="section-label" style="margin-bottom:0.35rem; display:block;">Total Flour</label>
          <div class="calc-hero__row">
            <div class="unit-box unit-box--lg">
              <input type="number" id="sd-total-flour" inputmode="decimal" min="0" step="any" placeholder="500" />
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
            <span class="calc-metric__val" id="sd-m-hydration">68%</span>
          </div>
          <div class="calc-metric">
            <span class="calc-metric__label">Starter</span>
            <span class="calc-metric__val" id="sd-m-starter">20%</span>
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
          <span class="calc-total-pct" id="sd-total-pct">195%</span>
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

  function bindSourdoughEvents(stage, { recipes, linkedRecipeId, canEdit, onSavePresetToRecipe }) {
    let activeRecipe = linkedRecipeId ? (recipes || []).find((r) => r.id === linkedRecipeId) : null;
    let dough =
      activeRecipe?.framework?.type === "sourdough" && activeRecipe.framework.params
        ? sanitizeSourdough(activeRecipe.framework.params)
        : loadSourdoughDraft();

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
      dough.flours.push({ id: makeId("flour"), name: "Whole Wheat", pct: 0, isPrimary: false });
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
    stage.querySelector("#sd-reset-btn").addEventListener("click", () => {
      dough = defaultSourdoughState();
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

    bindRecipeLinkBar(stage, {
      frameworkType: "sourdough",
      recipes,
      canEdit,
      onPickRecipe: (rec) => {
        activeRecipe = rec;
        if (rec?.framework?.type === "sourdough" && rec.framework.params) {
          dough = sanitizeSourdough(rec.framework.params);
          renderRows();
          saveDraft();
        }
      },
      onSavePreset: async (rec) => {
        if (!rec) return;
        await onSavePresetToRecipe(rec, { type: "sourdough", params: dough });
      },
    });

    renderRows();
  }

  /* ========================================================================
     3. WHOLE-FOOD CHILI BATCH SCALER (#framework/chili)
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

  function renderChiliView({ recipes, pantry, linkedRecipeId, canEdit }) {
    const linkedRecipes = (recipes || []).filter(
      (r) => r.framework?.type === "chili" || (r.title || "").toLowerCase().includes("chili")
    );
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
        <h1 class="page-title">Whole-Food Chili Batch Scaler</h1>
        <p class="page-subtitle">Sugar-free, bean-free Dutch oven chili scaled to your meat weight and pantry setup.</p>
      </header>

      ${renderRecipeLinkBar({
        frameworkType: "chili",
        linkedRecipes,
        linkedRecipeId,
        canEdit,
      })}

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

  function bindChiliEvents(stage, { recipes, linkedRecipeId, canEdit, onSavePresetToRecipe }) {
    let activeRecipe = linkedRecipeId ? (recipes || []).find((r) => r.id === linkedRecipeId) : null;
    let cs = {
      meatLbs: 2,
      meatType: "ground",
      thickness: "extra",
      spiceMode: "jar",
    };

    try {
      const draft = JSON.parse(localStorage.getItem(CHILI_DRAFT_KEY) || "null");
      if (draft) cs = { ...cs, ...draft };
    } catch {
      /* ignore */
    }
    if (activeRecipe?.framework?.type === "chili" && activeRecipe.framework.params) {
      cs = { ...cs, ...activeRecipe.framework.params };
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
        `Whole-Food Chili (${formatChiliUnit(cs.meatLbs, "lb")} · ${b.bowls} bowls)`,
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

    bindRecipeLinkBar(stage, {
      frameworkType: "chili",
      recipes,
      canEdit,
      onPickRecipe: (rec) => {
        activeRecipe = rec;
        if (rec?.framework?.type === "chili" && rec.framework.params) {
          cs = { ...cs, ...rec.framework.params };
          update();
          saveDraft();
        }
      },
      onSavePreset: async (rec) => {
        if (!rec) return;
        await onSavePresetToRecipe(rec, { type: "chili", params: cs });
      },
    });

    update();
  }

  /* ========================================================================
     Shared Recipe <-> Framework Link Bar
     ======================================================================== */

  function renderRecipeLinkBar({ frameworkType, linkedRecipes, linkedRecipeId, canEdit }) {
    if (!linkedRecipes.length) return "";
    const active = linkedRecipes.find((r) => r.id === linkedRecipeId) || null;
    return `
      <div class="fw-link-bar">
        <div class="fw-link-bar__left">
          <label for="fw-recipe-select" class="section-label" style="margin:0;">Linked Recipe:</label>
          <select id="fw-recipe-select" class="sort-select">
            <option value="">— Default starting values —</option>
            ${linkedRecipes
              .map(
                (r) =>
                  `<option value="${escapeHtml(r.id)}" ${r.id === linkedRecipeId ? "selected" : ""}>${escapeHtml(r.title)}</option>`
              )
              .join("")}
          </select>
        </div>
        <div class="fw-link-bar__actions">
          <a id="fw-view-recipe-link" class="btn btn--ghost btn--sm" href="${active ? `#recipe/${encodeURIComponent(active.id)}` : "#recipes"}" ${active ? "" : "hidden"}>Open Full Recipe →</a>
          ${
            canEdit
              ? `<button type="button" id="fw-save-preset-btn" class="btn btn--sm" ${active ? "" : "hidden"}>Save Values to Recipe</button>`
              : ""
          }
        </div>
      </div>
    `;
  }

  function bindRecipeLinkBar(stage, { recipes, onPickRecipe, onSavePreset }) {
    const sel = stage.querySelector("#fw-recipe-select");
    const link = stage.querySelector("#fw-view-recipe-link");
    const saveBtn = stage.querySelector("#fw-save-preset-btn");
    if (!sel) return;

    const getSelected = () => (recipes || []).find((r) => r.id === sel.value) || null;

    sel.addEventListener("change", () => {
      const rec = getSelected();
      if (link) {
        link.hidden = !rec;
        if (rec) link.href = `#recipe/${encodeURIComponent(rec.id)}`;
      }
      if (saveBtn) saveBtn.hidden = !rec;
      onPickRecipe(rec);
    });

    saveBtn?.addEventListener("click", async () => {
      const rec = getSelected();
      if (!rec) return;
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
      try {
        await onSavePreset(rec);
        saveBtn.textContent = "Saved!";
        setTimeout(() => {
          saveBtn.disabled = false;
          saveBtn.textContent = "Save Values to Recipe";
        }, 1800);
      } catch (err) {
        alert(err?.message || "Could not save starting values to recipe.");
        saveBtn.disabled = false;
        saveBtn.textContent = "Save Values to Recipe";
      }
    });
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
