/* ==========================================================================
   Moser Mix & Make — Features 20 & 21: @Recipe & #Pantry Mentions + Picker
   - Type `@...` to search & insert clickable recipe links:  @[Title](recipe-id)
   - Type `#...` to search & insert color-coded pantry links: #[Name](pantry-id)
   ========================================================================== */

(function () {
  const MENTION_RE = /@\[([^\]]+)\]\(([a-z0-9-]+)\)/g;
  const PANTRY_MENTION_RE = /#\[([^\]]+)\]\(([A-Za-z0-9_-]+)\)/g;
  const COMBINED_MENTION_RE = /(@)\[([^\]]+)\]\(([a-z0-9-]+)\)|(#)\[([^\]]+)\]\(([A-Za-z0-9_-]+)\)/g;
  const TRIGGER_RE = /(^|[\s(\[—–-])([@#])([^\n@#\]]{0,40})$/;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function findRecipeById(recipes, id) {
    if (!Array.isArray(recipes) || !id) return null;
    return recipes.find((r) => r && r.id === id) || null;
  }

  function findPantryById(pantry, id) {
    if (!Array.isArray(pantry) || !id) return null;
    return pantry.find((p) => p && String(p.id) === String(id)) || null;
  }

  function getPantryStockState(item) {
    if (!item) return "missing";
    const qty = Number(item.qty);
    if (!Number.isFinite(qty) || qty <= 0) return "out";
    if (qty <= 1 || item.useSoon) return "low";
    return "ok";
  }

  function formatPantryStockLabel(item) {
    if (!item) return "Removed";
    const state = getPantryStockState(item);
    if (state === "out") return "Out";
    if (item.useSoon) return "Use Soon";
    if (state === "low") return "Low";
    return "In Stock";
  }

  function stripMentionsToPlainText(str, recipes, pantry) {
    return String(str || "").replace(COMBINED_MENTION_RE, (_, rSig, rFallback, rId, pSig, pFallback, pId) => {
      if (rSig) {
        const live = findRecipeById(recipes, rId);
        return live?.title || rFallback;
      }
      const livePantry = findPantryById(pantry, pId);
      return livePantry?.name || pFallback;
    });
  }

  function renderTextWithMentions(str, recipes, { preserveNewlines = false, pantry = [] } = {}) {
    const raw = String(str || "");
    const parts = [];
    let lastIndex = 0;

    COMBINED_MENTION_RE.lastIndex = 0;
    let match;
    while ((match = COMBINED_MENTION_RE.exec(raw)) !== null) {
      if (match.index > lastIndex) {
        const plain = escapeHtml(raw.slice(lastIndex, match.index));
        parts.push(preserveNewlines ? plain.replace(/\n/g, "<br />") : plain);
      }

      if (match[1] === "@") {
        const fallbackTitle = match[2];
        const id = match[3];
        const live = findRecipeById(recipes, id);
        const label = live?.title || fallbackTitle;
        parts.push(
          `<a class="recipe-mention-link" href="#recipe/${encodeURIComponent(id)}" data-recipe-mention="${escapeHtml(id)}" title="Open recipe: ${escapeHtml(label)}">${escapeHtml(label)}</a>`
        );
      } else {
        const fallbackName = match[5];
        const id = match[6];
        const liveItem = findPantryById(pantry, id);
        const label = liveItem?.name || fallbackName;
        const stockState = getPantryStockState(liveItem);
        const stockLabel = formatPantryStockLabel(liveItem);
        const titleHint = liveItem
          ? `${label} (${liveItem.location} · ${stockLabel}) — tap to view or update stock`
          : `${label} (not found in Pantry)`;
        parts.push(
          `<button type="button" class="pantry-mention-link is-${stockState}" data-pantry-mention="${escapeHtml(id)}" title="${escapeHtml(titleHint)}">${escapeHtml(label)}</button>`
        );
      }

      lastIndex = COMBINED_MENTION_RE.lastIndex;
    }

    if (lastIndex < raw.length) {
      const tail = escapeHtml(raw.slice(lastIndex));
      parts.push(preserveNewlines ? tail.replace(/\n/g, "<br />") : tail);
    }

    return parts.join("");
  }

  function searchMentionCandidates(query, recipes, excludeRecipeId) {
    const q = String(query || "").trim().toLowerCase();
    const pool = (Array.isArray(recipes) ? recipes : []).filter(
      (r) => r && r.id && !r.menuOnly && r.id !== excludeRecipeId
    );

    const scored = [];
    for (const r of pool) {
      const title = String(r.title || "");
      const low = title.toLowerCase();
      if (!q) {
        scored.push({ recipe: r, score: 1 });
        continue;
      }
      if (low === q) scored.push({ recipe: r, score: 100 });
      else if (low.startsWith(q)) scored.push({ recipe: r, score: 80 });
      else if (low.includes(` ${q}`)) scored.push({ recipe: r, score: 60 });
      else if (low.includes(q)) scored.push({ recipe: r, score: 40 });
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.recipe.title || "").localeCompare(String(b.recipe.title || ""), undefined, {
        sensitivity: "base",
      });
    });

    return scored.slice(0, 8).map((s) => s.recipe);
  }

  function searchPantryCandidates(query, pantry) {
    const q = String(query || "").trim().toLowerCase();
    const pool = (Array.isArray(pantry) ? pantry : []).filter((p) => p && p.id && p.name);

    const scored = [];
    for (const p of pool) {
      const name = String(p.name || "");
      const low = name.toLowerCase();
      const loc = String(p.location || "").toLowerCase();
      if (!q) {
        scored.push({ item: p, score: 1 });
        continue;
      }
      if (low === q) scored.push({ item: p, score: 100 });
      else if (low.startsWith(q)) scored.push({ item: p, score: 80 });
      else if (low.includes(` ${q}`)) scored.push({ item: p, score: 60 });
      else if (low.includes(q)) scored.push({ item: p, score: 40 });
      else if (loc.includes(q)) scored.push({ item: p, score: 20 });
    }

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.item.name || "").localeCompare(String(b.item.name || ""), undefined, {
        sensitivity: "base",
      });
    });

    return scored.slice(0, 8).map((s) => s.item);
  }

  function detectActiveMention(textarea) {
    if (!textarea || textarea.disabled || textarea.readOnly) return null;
    const caret = typeof textarea.selectionStart === "number" ? textarea.selectionStart : 0;
    const before = textarea.value.slice(0, caret);
    const m = before.match(TRIGGER_RE);
    if (!m) return null;
    const kind = m[2] === "#" ? "pantry" : "recipe";
    const query = m[3];
    const startIndex = caret - query.length - 1; // index of '@' or '#'
    return { kind, startIndex, endIndex: caret, query };
  }

  function attachMentionPicker(container, { getRecipes, getPantry, excludeRecipeId, onInserted } = {}) {
    if (!container || typeof document === "undefined") {
      return { close: () => {}, cleanup: () => {} };
    }

    const menu = document.createElement("div");
    menu.className = "mention-menu";
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", "Link a recipe or pantry item");
    menu.hidden = true;
    document.body.appendChild(menu);

    let activeTextarea = null;
    let activeSpan = null;
    let currentItems = [];
    let highlightedIdx = 0;

    function close() {
      menu.hidden = true;
      menu.innerHTML = "";
      activeTextarea = null;
      activeSpan = null;
      currentItems = [];
      highlightedIdx = 0;
    }

    function positionMenu(textarea) {
      if (!textarea || menu.hidden) return;
      const rect = textarea.getBoundingClientRect();
      const vw = window.innerWidth || 1024;
      const vh = window.innerHeight || 768;
      const width = Math.min(Math.max(rect.width, 260), Math.min(440, vw - 24));
      const left = Math.max(12, Math.min(rect.left, vw - width - 12));
      const menuH = Math.min(menu.offsetHeight || 240, 260);
      const spaceBelow = vh - rect.bottom;
      const top =
        spaceBelow >= menuH + 10 || spaceBelow >= rect.top
          ? Math.min(rect.bottom + 6, vh - menuH - 8)
          : Math.max(8, rect.top - menuH - 6);

      menu.style.width = `${Math.round(width)}px`;
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;
    }

    function renderMenu() {
      if (!activeTextarea || !activeSpan) {
        close();
        return;
      }

      const isPantry = activeSpan.kind === "pantry";
      const sigil = isPantry ? "#" : "@";

      if (!currentItems.length) {
        menu.innerHTML = `<div class="mention-menu__empty">No matching ${isPantry ? "pantry items" : "recipes"} for "${sigil}${escapeHtml(activeSpan.query)}"</div>`;
        menu.hidden = false;
        positionMenu(activeTextarea);
        return;
      }

      const headerLabel = activeSpan.query
        ? `Link ${isPantry ? "pantry item" : "recipe"} matching "${sigil}${escapeHtml(activeSpan.query)}"`
        : `Link a ${isPantry ? "pantry item" : "recipe"} — type to filter`;

      menu.innerHTML =
        `<div class="mention-menu__head">${headerLabel}</div>` +
        currentItems
          .map((item, idx) => {
            if (isPantry) {
              const stockState = getPantryStockState(item);
              const stockLabel = formatPantryStockLabel(item);
              return `
                <button
                  type="button"
                  class="mention-menu__item ${idx === highlightedIdx ? "is-highlighted" : ""}"
                  role="option"
                  aria-selected="${idx === highlightedIdx}"
                  data-mention-idx="${idx}"
                >
                  <span class="mention-menu__title">${escapeHtml(item.name)}</span>
                  <span class="mention-menu__badges">
                    ${item.location ? `<span class="tag">${escapeHtml(item.location)}</span>` : ""}
                    <span class="pantry-stock-pill is-${stockState}">${escapeHtml(stockLabel)}</span>
                  </span>
                </button>`;
            }
            const tag = Array.isArray(item.tags) && item.tags.length ? item.tags[0] : "";
            return `
              <button
                type="button"
                class="mention-menu__item ${idx === highlightedIdx ? "is-highlighted" : ""}"
                role="option"
                aria-selected="${idx === highlightedIdx}"
                data-mention-idx="${idx}"
              >
                <span class="mention-menu__title">${escapeHtml(item.title)}</span>
                ${tag ? `<span class="tag">${escapeHtml(tag)}</span>` : ""}
              </button>`;
          })
          .join("");

      menu.hidden = false;
      positionMenu(activeTextarea);

      const hl = menu.querySelector(".mention-menu__item.is-highlighted");
      if (hl && hl.scrollIntoView) hl.scrollIntoView({ block: "nearest" });
    }

    function insertItem(item) {
      if (!activeTextarea || !activeSpan || !item) return;
      const ta = activeTextarea;
      const token =
        activeSpan.kind === "pantry"
          ? `#[${item.name}](${item.id})`
          : `@[${item.title}](${item.id})`;
      const before = ta.value.slice(0, activeSpan.startIndex);
      const after = ta.value.slice(activeSpan.endIndex);
      const needsSpace = after && !/^[\s.,;:!?)]/.test(after);
      const insertion = needsSpace ? `${token} ` : token;

      ta.value = before + insertion + after;
      const nextCaret = before.length + insertion.length;
      ta.focus();
      if (typeof ta.setSelectionRange === "function") {
        ta.setSelectionRange(nextCaret, nextCaret);
      }

      close();
      if (typeof onInserted === "function") onInserted(item, ta);
    }

    function updateFromTextarea(ta) {
      const span = detectActiveMention(ta);
      if (!span) {
        close();
        return;
      }
      if (span.kind === "pantry" && typeof getPantry !== "function") {
        close();
        return;
      }
      activeTextarea = ta;
      activeSpan = span;
      if (span.kind === "pantry") {
        const pantry = getPantry() || [];
        currentItems = searchPantryCandidates(span.query, pantry);
      } else {
        const recipes = typeof getRecipes === "function" ? getRecipes() : [];
        currentItems = searchMentionCandidates(span.query, recipes, excludeRecipeId);
      }
      highlightedIdx = 0;
      renderMenu();
    }

    const onInput = (e) => {
      const ta = e.target.closest("textarea[data-mention-enabled]");
      if (!ta || !container.contains(ta)) return;
      updateFromTextarea(ta);
    };

    const onKeyDown = (e) => {
      const ta = e.target.closest("textarea[data-mention-enabled]");
      if (!ta || !container.contains(ta)) return;
      if (menu.hidden || activeTextarea !== ta) return;

      if (e.key === "ArrowDown" && currentItems.length) {
        e.preventDefault();
        highlightedIdx = (highlightedIdx + 1) % currentItems.length;
        renderMenu();
      } else if (e.key === "ArrowUp" && currentItems.length) {
        e.preventDefault();
        highlightedIdx = (highlightedIdx - 1 + currentItems.length) % currentItems.length;
        renderMenu();
      } else if ((e.key === "Enter" || e.key === "Tab") && currentItems.length) {
        e.preventDefault();
        insertItem(currentItems[highlightedIdx]);
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };

    const onClickTextarea = (e) => {
      const ta = e.target.closest("textarea[data-mention-enabled]");
      if (!ta || !container.contains(ta)) return;
      updateFromTextarea(ta);
    };

    const onMenuMouseDown = (e) => {
      const item = e.target.closest("[data-mention-idx]");
      if (!item) return;
      e.preventDefault();
      const idx = Number(item.dataset.mentionIdx);
      if (currentItems[idx]) insertItem(currentItems[idx]);
    };

    const onDocPointerDown = (e) => {
      if (menu.hidden) return;
      if (menu.contains(e.target)) return;
      if (activeTextarea && e.target === activeTextarea) return;
      close();
    };

    const onViewportChange = () => {
      if (!menu.hidden && activeTextarea) positionMenu(activeTextarea);
    };

    container.addEventListener("input", onInput);
    container.addEventListener("keydown", onKeyDown);
    container.addEventListener("click", onClickTextarea);
    menu.addEventListener("mousedown", onMenuMouseDown);
    document.addEventListener("mousedown", onDocPointerDown);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);

    return {
      close,
      cleanup: () => {
        container.removeEventListener("input", onInput);
        container.removeEventListener("keydown", onKeyDown);
        container.removeEventListener("click", onClickTextarea);
        menu.removeEventListener("mousedown", onMenuMouseDown);
        document.removeEventListener("mousedown", onDocPointerDown);
        window.removeEventListener("scroll", onViewportChange, true);
        window.removeEventListener("resize", onViewportChange);
        menu.remove();
      },
    };
  }

  window.MoserMentions = {
    MENTION_RE,
    PANTRY_MENTION_RE,
    getPantryStockState,
    formatPantryStockLabel,
    stripMentionsToPlainText,
    renderTextWithMentions,
    searchMentionCandidates,
    searchPantryCandidates,
    attachMentionPicker,
  };
})();
