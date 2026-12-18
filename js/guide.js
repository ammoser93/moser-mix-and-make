/* ==========================================================================
   Moser Mix & Make — In-App Guide & README Reader (#guide)
   Fetches ./README.md (single source of truth) and renders it cleanly in the
   Kindle e-reader theme with smooth section jump links and 1-click Copy
   buttons on code/prompt blocks.
   ========================================================================== */

(function () {
  const REPO_BLOB_BASE = "https://github.com/ammoser93/moser-mix-and-make/blob/main/";
  const REPO_README_URL = `${REPO_BLOB_BASE}README.md`;
  const AI_RECIPE_PROMPT_SLUG = "ai-recipe-to-json-prompt--template";

  // Fallback used only before README.md finishes preloading or when opened via file://
  const FALLBACK_AI_RECIPE_PROMPT = `Convert the recipe we just built into a single valid JSON object (or a JSON array if there are multiple recipes) matching the exact Moser Mix & Make schema below. Return ONLY valid JSON so I can paste it straight into my app's JSON importer.

Rules:
- "id": lowercase kebab-case slug derived from the title (e.g. "slow-cooker-chicken-fajitas").
- "title": clean recipe title (no "Recipe:" prefix).
- "subtitle": optional 1-sentence short summary (or "").
- "tags": pick 1-3 matching tags ONLY from this household list when applicable:
  ["Entrees", "Sides", "Breakfast", "Bread & Dough", "Sourdough", "Dessert", "Mixes & Sauces", "Canning & Pickles", "Freezer-Friendly", "Validate"]
- "showOnMenu": true for meals/breakfasts/sides/snacks kids might pick on the Weekly Menu; false for spice mixes, sauces, or canning staples.
- "menuOnly": false for full recipes (only true for quick staples with no steps).
- "ingredientGroups": array of { "label": "", "items": ["..."] }. Use label "" for a single group, or named labels like "Marinade" / "Sauce" for multi-part recipes. Keep each ingredient as one clean plain-text string with amounts and notes.
- "instructionGroups": array of { "label": "", "steps": [{ "text": "..." }] }. Use label "" for main steps, or named labels like "Freezer Instructions" for extra sections. Optional "substeps": ["..."] may be added inside a step object if helpful.
- "notes": freeform tips, storage, or substitution notes (use "\\n" for line breaks, or "").
- "meta": { "prepTime": "", "cookTime": "", "yield": "", "sourceName": "", "sourceUrl": "" } (leave unknown fields as "").
- "imageUrl": "" (leave blank unless a direct image URL was provided).
- "framework": null (unless explicitly linked to "sourdough" or "chili").

Exact JSON shape:
{
  "id": "example-recipe-slug",
  "title": "Example Recipe Title",
  "subtitle": "",
  "tags": ["Entrees"],
  "showOnMenu": true,
  "menuOnly": false,
  "ingredientGroups": [
    {
      "label": "",
      "items": [
        "1 lb chicken breast, diced",
        "1 Tbsp olive oil"
      ]
    }
  ],
  "instructionGroups": [
    {
      "label": "",
      "steps": [
        { "text": "Heat oil in a large skillet over medium-high heat." },
        {
          "text": "Cook until golden, then finish:",
          "substeps": [
            "Stir in seasoning",
            "Simmer 5 minutes until thickened"
          ]
        }
      ]
    }
  ],
  "notes": "",
  "meta": {
    "prepTime": "15 min",
    "cookTime": "25 min",
    "yield": "4 servings",
    "sourceName": "",
    "sourceUrl": ""
  },
  "imageUrl": "",
  "framework": null
}`;

  let cachedMarkdown = null;
  let loadError = "";
  let isLoading = false;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function slugifyHeading(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[`*_~]/g, "")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/ /g, "-");
  }

  function renderInline(raw) {
    // Protect inline code spans first so markdown characters inside them stay literal
    const codeTokens = [];
    let text = String(raw || "").replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${escapeHtml(code)}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    text = escapeHtml(text);

    // Markdown links: [label](href)
    text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, rawHref) => {
      const href = rawHref.trim();
      if (href.startsWith("#")) {
        const slug = href.slice(1);
        return `<a href="#guide" class="guide-jump-link" data-guide-jump="${escapeHtml(slug)}">${label}</a>`;
      }
      if (/^https?:\/\//i.test(href)) {
        return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
      }
      const cleanRel = href.replace(/^\.\//, "");
      return `<a href="${escapeHtml(REPO_BLOB_BASE + cleanRel)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });

    // Bold & italic
    text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");

    // Restore code spans
    text = text.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || "");
    return text;
  }

  function renderMarkdown(md) {
    const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let i = 0;
    let codeBlockIdx = 0;

    function isBlockBoundary(line) {
      return (
        !line.trim() ||
        /^#{1,4}\s+/.test(line) ||
        /^```/.test(line.trim()) ||
        /^---+$/.test(line.trim()) ||
        /^>\s?/.test(line) ||
        /^\s*[-*]\s+/.test(line) ||
        /^\s*\d+\.\s+/.test(line)
      );
    }

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        i++;
        continue;
      }

      // Horizontal rule
      if (/^---+$/.test(trimmed)) {
        out.push('<hr class="divider-rule guide-hr" />');
        i++;
        continue;
      }

      // Fenced code block
      if (trimmed.startsWith("```")) {
        const lang = trimmed.slice(3).trim();
        const fenceIndent = (line.match(/^(\s*)/) || ["", ""])[1].length;
        const codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("```")) {
          const rawLine = lines[i];
          codeLines.push(fenceIndent > 0 && rawLine.startsWith(" ".repeat(fenceIndent)) ? rawLine.slice(fenceIndent) : rawLine);
          i++;
        }
        if (i < lines.length) i++;
        const rawCode = codeLines.join("\n");
        const blockId = `guide-code-${codeBlockIdx++}`;
        const label = lang === "text" ? "Prompt" : lang || "Snippet";
        out.push(`
          <div class="guide-code-wrap">
            <div class="guide-code-bar">
              <span class="guide-code-lang">${escapeHtml(label)}</span>
              <button type="button" class="btn btn--small guide-copy-btn" data-copy-target="${blockId}">Copy</button>
            </div>
            <pre class="guide-pre"><code id="${blockId}">${escapeHtml(rawCode)}</code></pre>
          </div>`);
        continue;
      }

      // Headings
      const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const text = hMatch[2].trim();
        const slug = slugifyHeading(text);
        if (level === 1) {
          // Skip duplicating the top H1 since the Guide page renders its own Kindle header
          i++;
          continue;
        }
        out.push(`<h${level} id="guide-sec-${escapeHtml(slug)}" class="guide-h${level}">${renderInline(text)}</h${level}>`);
        i++;
        continue;
      }

      // Blockquote
      if (/^>\s?/.test(trimmed)) {
        const quoteLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i++;
        }
        out.push(`<blockquote class="guide-quote">${renderInline(quoteLines.join(" "))}</blockquote>`);
        continue;
      }

      // Lists (supports 1 level of nested sub-bullets cleanly)
      if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
        const ordMatch = line.match(/^\s*(\d+)\.\s+/);
        const isOrdered = Boolean(ordMatch);
        const startNum = ordMatch ? Number(ordMatch[1]) : 1;
        const tag = isOrdered ? "ol" : "ul";
        const itemsHtml = [];

        while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
          const cur = lines[i];
          const baseIndent = cur.match(/^(\s*)/)[1].length;
          const itemIsOrdered = /^\s*\d+\.\s+/.test(cur);
          if (baseIndent === 0 && itemIsOrdered !== isOrdered) break;

          const itemText = cur.replace(/^\s*([-*]|\d+\.)\s+/, "");
          i++;

          const subItems = [];
          while (i < lines.length && /^\s{2,}[-*]\s+/.test(lines[i])) {
            subItems.push(`<li>${renderInline(lines[i].replace(/^\s*[-*]\s+/, ""))}</li>`);
            i++;
          }

          const nested = subItems.length ? `<ul class="guide-sublist">${subItems.join("")}</ul>` : "";
          itemsHtml.push(`<li>${renderInline(itemText)}${nested}</li>`);
        }

        const startAttr = isOrdered && startNum > 1 ? ` start="${startNum}"` : "";
        out.push(`<${tag} class="guide-list guide-list--${tag}"${startAttr}>${itemsHtml.join("")}</${tag}>`);
        continue;
      }

      // Paragraph
      const paraLines = [trimmed];
      i++;
      while (i < lines.length && !isBlockBoundary(lines[i])) {
        paraLines.push(lines[i].trim());
        i++;
      }
      out.push(`<p class="guide-p">${renderInline(paraLines.join(" "))}</p>`);
    }

    return out.join("\n");
  }

  function renderView() {
    let bodyHtml = "";
    if (cachedMarkdown !== null) {
      bodyHtml = `<article class="guide-doc">${renderMarkdown(cachedMarkdown)}</article>`;
    } else if (loadError) {
      bodyHtml = `
        <div class="eink-card">
          <h2 class="eink-card__title">Could Not Load Local README</h2>
          <p class="eink-card__body">${escapeHtml(loadError)}</p>
          <div style="margin-top:0.85rem; display:flex; gap:0.5rem; flex-wrap:wrap;">
            <button type="button" class="btn btn--primary" id="guide-retry-btn">Retry</button>
            <a class="btn" href="${REPO_README_URL}" target="_blank" rel="noopener noreferrer">Open README on GitHub ↗</a>
          </div>
        </div>`;
    } else {
      bodyHtml = `<p class="guide-loading">Loading guide…</p>`;
    }

    return `
      <div class="guide-topbar">
        <a class="back-link" href="#home">← Back to Home</a>
        <a class="btn btn--small" href="${REPO_README_URL}" target="_blank" rel="noopener noreferrer">View on GitHub ↗</a>
      </div>

      <header class="page-header">
        <div>
          <h1 class="page-header__title">App Guide &amp; README</h1>
          <p class="page-header__sub">How every page works, menu art prompts, local setup, and weekly backups.</p>
        </div>
      </header>

      ${bodyHtml}
    `;
  }

  async function ensureLoaded(onLoaded) {
    if (cachedMarkdown !== null || isLoading) return;
    isLoading = true;
    loadError = "";
    try {
      const resp = await fetch("./README.md", { cache: "no-cache" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      cachedMarkdown = await resp.text();
    } catch (err) {
      loadError =
        "README.md couldn't be fetched directly (if you opened index.html via file://, run serve.cmd or open the live GitHub Pages site).";
    } finally {
      isLoading = false;
      if (typeof onLoaded === "function") onLoaded();
    }
  }

  function bindEvents(stage, { onRerender }) {
    if (cachedMarkdown === null && !loadError && !isLoading) {
      ensureLoaded(onRerender);
    }

    stage.querySelector("#guide-retry-btn")?.addEventListener("click", () => {
      cachedMarkdown = null;
      loadError = "";
      onRerender();
      ensureLoaded(onRerender);
    });

    stage.querySelectorAll("[data-guide-jump]").forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const slug = link.dataset.guideJump;
        const target = document.getElementById(`guide-sec-${slug}`);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });
    });

    stage.querySelectorAll("[data-copy-target]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const codeEl = document.getElementById(btn.dataset.copyTarget);
        if (!codeEl) return;
        const text = codeEl.textContent || "";
        try {
          await navigator.clipboard.writeText(text);
          const orig = btn.textContent;
          btn.textContent = "Copied!";
          window.setTimeout(() => {
            btn.textContent = orig;
          }, 1600);
        } catch {
          btn.textContent = "Copy failed";
          window.setTimeout(() => {
            btn.textContent = "Copy";
          }, 1600);
        }
      });
    });
  }

  function extractSectionCodeBlock(md, targetSlug) {
    const lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    let inSection = false;
    let sectionLevel = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const hMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const slug = slugifyHeading(hMatch[2].trim());
        if (inSection && level <= sectionLevel) break;
        if (!inSection && slug === targetSlug) {
          inSection = true;
          sectionLevel = level;
        }
        continue;
      }

      if (inSection && line.trim().startsWith("```")) {
        const fenceIndent = (line.match(/^(\s*)/) || ["", ""])[1].length;
        const codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("```")) {
          const rawLine = lines[i];
          codeLines.push(
            fenceIndent > 0 && rawLine.startsWith(" ".repeat(fenceIndent)) ? rawLine.slice(fenceIndent) : rawLine
          );
          i++;
        }
        return codeLines.join("\n");
      }
    }

    return "";
  }

  function getAiRecipePrompt() {
    if (cachedMarkdown !== null) {
      const extracted = extractSectionCodeBlock(cachedMarkdown, AI_RECIPE_PROMPT_SLUG);
      if (extracted) return extracted;
    }
    return FALLBACK_AI_RECIPE_PROMPT;
  }

  function preload() {
    if (cachedMarkdown === null && !isLoading) {
      ensureLoaded();
    }
  }

  window.MoserGuide = {
    renderView,
    bindEvents,
    renderMarkdown,
    extractSectionCodeBlock,
    getAiRecipePrompt,
    preload,
  };
})();
