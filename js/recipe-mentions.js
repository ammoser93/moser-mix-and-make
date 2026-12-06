/* ==========================================================================
   Moser Mix & Make — Feature 20: @Recipe Mentions & Inline Picker
   Allows typing `@...` in recipe Ingredients, Instructions, Notes, and Cook
   Log fields to search & insert clickable references (`@[Title](recipe-id)`).
   ========================================================================== */

(function () {
  const MENTION_RE = /@\[([^\]]+)\]\(([a-z0-9-]+)\)/g;
  const TRIGGER_RE = /(^|[\s(\[—–-])@([^\n@\]]{0,40})$/;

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

  function stripMentionsToPlainText(str, recipes) {
    return String(str || "").replace(MENTION_RE, (_, fallbackTitle, id) => {
      const live = findRecipeById(recipes, id);
      return live?.title || fallbackTitle;
    });
  }

  function renderTextWithMentions(str, recipes, { preserveNewlines = false } = {}) {
    const raw = String(str || "");
    const parts = [];
    let lastIndex = 0;

    MENTION_RE.lastIndex = 0;
    let match;
    while ((match = MENTION_RE.exec(raw)) !== null) {
      if (match.index > lastIndex) {
        const plain = escapeHtml(raw.slice(lastIndex, match.index));
        parts.push(preserveNewlines ? plain.replace(/\n/g, "<br />") : plain);
      }
      const fallbackTitle = match[1];
      const id = match[2];
      const live = findRecipeById(recipes, id);
      const label = live?.title || fallbackTitle;
      parts.push(
        `<a class="recipe-mention-link" href="#recipe/${encodeURIComponent(id)}" data-recipe-mention="${escapeHtml(id)}" title="Open recipe: ${escapeHtml(label)}">${escapeHtml(label)}</a>`
      );
      lastIndex = MENTION_RE.lastIndex;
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

  function detectActiveMention(textarea) {
    if (!textarea || textarea.disabled || textarea.readOnly) return null;
    const caret = typeof textarea.selectionStart === "number" ? textarea.selectionStart : 0;
    const before = textarea.value.slice(0, caret);
    const m = before.match(TRIGGER_RE);
    if (!m) return null;
    const query = m[2];
    const startIndex = caret - query.length - 1; // index of '@'
    return { startIndex, endIndex: caret, query };
  }

  function attachMentionPicker(container, { getRecipes, excludeRecipeId, onInserted } = {}) {
    if (!container || typeof document === "undefined") {
      return { close: () => {}, cleanup: () => {} };
    }

    const menu = document.createElement("div");
    menu.className = "mention-menu";
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", "Link a recipe");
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

      if (!currentItems.length) {
        menu.innerHTML = `<div class="mention-menu__empty">No matching recipes for "@${escapeHtml(activeSpan.query)}"</div>`;
        menu.hidden = false;
        positionMenu(activeTextarea);
        return;
      }

      const headerLabel = activeSpan.query
        ? `Link recipe matching "@${escapeHtml(activeSpan.query)}"`
        : "Link a recipe — type to filter";

      menu.innerHTML =
        `<div class="mention-menu__head">${headerLabel}</div>` +
        currentItems
          .map((r, idx) => {
            const tag = Array.isArray(r.tags) && r.tags.length ? r.tags[0] : "";
            return `
              <button
                type="button"
                class="mention-menu__item ${idx === highlightedIdx ? "is-highlighted" : ""}"
                role="option"
                aria-selected="${idx === highlightedIdx}"
                data-mention-idx="${idx}"
              >
                <span class="mention-menu__title">${escapeHtml(r.title)}</span>
                ${tag ? `<span class="tag">${escapeHtml(tag)}</span>` : ""}
              </button>`;
          })
          .join("");

      menu.hidden = false;
      positionMenu(activeTextarea);

      const hl = menu.querySelector(".mention-menu__item.is-highlighted");
      if (hl && hl.scrollIntoView) hl.scrollIntoView({ block: "nearest" });
    }

    function insertRecipe(recipe) {
      if (!activeTextarea || !activeSpan || !recipe) return;
      const ta = activeTextarea;
      const token = `@[${recipe.title}](${recipe.id})`;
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
      if (typeof onInserted === "function") onInserted(recipe, ta);
    }

    function updateFromTextarea(ta) {
      const span = detectActiveMention(ta);
      if (!span) {
        close();
        return;
      }
      activeTextarea = ta;
      activeSpan = span;
      const recipes = typeof getRecipes === "function" ? getRecipes() : [];
      currentItems = searchMentionCandidates(span.query, recipes, excludeRecipeId);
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
        insertRecipe(currentItems[highlightedIdx]);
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
      if (currentItems[idx]) insertRecipe(currentItems[idx]);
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
    stripMentionsToPlainText,
    renderTextWithMentions,
    searchMentionCandidates,
    attachMentionPicker,
  };
})();
