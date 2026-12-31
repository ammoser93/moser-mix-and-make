/* ==========================================================================
   Moser Mix & Make — Navigation, Aa Controls & Interactive Prototype Views
   ========================================================================== */

(function () {
  const PREFS_KEY = "moser_reader_prefs_v2";
  const PICKS_KEY = "moser_weekly_picks_v1";

  const state = {
    route: "home",
    recipeId: null,
    frameworkId: null,
    frameworkRecipeId: null,
    recipeSearch: "",
    recipeCategory: "All",
    recipeSort: "name-asc",
    recipeScope: "recipes", // "recipes" | "menu" | "basics"
    recipeFavoritesOnly: false,
    recipeSource: "All",
    newRecipeMenuOnly: false,
    menuCategory: "All",
    showGroceryList: false,
    checkedItems: new Set(),
    checkedGroceryKeys: new Set(),
    weeklyPicks: loadWeeklyPicks(),
    recipes: (window.MOSER_SAMPLE_DATA?.recipes || []).map((r) => ({ ...r })),
    masterTags: [...(window.MOSER_SAMPLE_DATA?.masterTags || [])],
    pantryLocations: [...(window.MoserDB?.DEFAULT_PANTRY_LOCATIONS || ["Pantry", "Freezer", "Fridge", "Spices", "FD"])],
    frameworkDefaults: {},
    pantry: (window.MOSER_SAMPLE_DATA?.pantry || []).map((item) => ({ ...item })),
    lists: [],
    listsError: null,
    listsUI: { activeListId: "grocery", drawer: null, editingItemId: null, reorderMode: false, checkedOpen: false, draftInput: "" },
    activePantryModalId: null,
    activeAddToListRecipeId: null,
    admins: [],
    pantryUI: { search: "", location: "All", flag: "all", showForm: false, editingId: null },
    importerUI: { tab: "text", rawText: "", draftRecipe: null, draftBatch: null, error: "" },
    importedDraftForEditor: null,
    prefs: loadPrefs(),
    authUser: null,
    isAdmin: false,
    authChecked: false,
    syncMode: "connecting", // "connecting" | "live" | "preview"
    syncError: null,
  };

  let liveUnsubs = [];
  let adminUnsub = null;
  let listsUnsub = null;
  let activeEditorGuard = null;
  let activeDetailMentions = null;
  let lastCommittedHash = window.location.hash || "#home";
  let suppressNextHashGuard = false;
  const SCROLL_STORAGE_KEY = "moser_scroll_memory_v1";
  const SCROLL_MEMORY_ROUTES = new Set(["recipes", "menu", "pantry", "lists"]);
  const scrollMemory = (() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SCROLL_STORAGE_KEY) || "{}");
      return {
        recipes: Number(saved.recipes) || 0,
        menu: Number(saved.menu) || 0,
        pantry: Number(saved.pantry) || 0,
        lists: Number(saved.lists) || 0,
      };
    } catch {
      return { recipes: 0, menu: 0, pantry: 0, lists: 0 };
    }
  })();
  let isRestoringScroll = false;

  function saveScrollForRoute(route, y) {
    if (!SCROLL_MEMORY_ROUTES.has(route)) return;
    scrollMemory[route] = Math.max(0, Math.round(y || 0));
    try {
      sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(scrollMemory));
    } catch {
      /* ignore */
    }
  }

  function restoreScrollForRoute(route) {
    const targetY = SCROLL_MEMORY_ROUTES.has(route) ? scrollMemory[route] || 0 : 0;
    isRestoringScroll = true;
    const apply = () => window.scrollTo(0, targetY);
    if (targetY === 0) {
      apply();
      window.setTimeout(() => {
        isRestoringScroll = false;
      }, 60);
      return;
    }
    requestAnimationFrame(() => {
      apply();
      requestAnimationFrame(() => {
        apply();
        window.setTimeout(() => {
          apply();
          isRestoringScroll = false;
        }, 80);
      });
    });
  }

  window.addEventListener(
    "scroll",
    () => {
      if (isRestoringScroll) return;
      if (SCROLL_MEMORY_ROUTES.has(state.route)) {
        saveScrollForRoute(state.route, window.scrollY);
      }
    },
    { passive: true }
  );

  function renderPreservingScroll(forceY = null) {
    const preserveY =
      forceY !== null
        ? forceY
        : SCROLL_MEMORY_ROUTES.has(state.route)
        ? window.scrollY
        : null;
    render();
    if (preserveY !== null && preserveY > 0) {
      isRestoringScroll = true;
      window.scrollTo(0, preserveY);
      requestAnimationFrame(() => {
        window.scrollTo(0, preserveY);
        isRestoringScroll = false;
      });
    }
  }

  function renderUnlessEditing() {
    if (activeEditorGuard && activeEditorGuard.isDirty()) return;
    if (state.route === "pantry" && state.pantryUI.showForm) return;
    if (state.route === "lists" && state.listsUI.editingItemId) return;
    renderPreservingScroll();
  }

  function isLive() {
    return state.syncMode === "live";
  }

  function canEdit() {
    return isLive() && state.isAdmin;
  }

  function stopLiveListeners() {
    liveUnsubs.forEach((fn) => {
      try {
        fn();
      } catch {
        /* ignore */
      }
    });
    liveUnsubs = [];
  }

  function startPublicLiveListeners() {
    if (!window.MoserDB || !window.MoserDB.init()) {
      state.syncMode = "preview";
      return;
    }

    stopLiveListeners();
    state.syncError = null;

    let connectedOnce = false;
    const markLive = () => {
      if (!connectedOnce) {
        connectedOnce = true;
        state.syncMode = "live";
      }
    };

    const onErr = (err) => {
      state.syncError =
        err?.code === "permission-denied"
          ? "Firestore permission denied — publish firestore.rules in Firebase Console to enable public read access."
          : err?.message || "Could not connect to Firebase.";
      state.syncMode = "preview";
      render();
    };

    liveUnsubs.push(
      window.MoserDB.subscribeRecipes((list) => {
        markLive();
        state.syncError = null;
        state.recipes = list;
        renderUnlessEditing();
      }, onErr)
    );

    liveUnsubs.push(
      window.MoserDB.subscribeMasterTags((tags) => {
        markLive();
        state.masterTags = tags;
        renderUnlessEditing();
      }, onErr)
    );

    liveUnsubs.push(
      window.MoserDB.subscribePantryLocations((locs) => {
        markLive();
        state.pantryLocations = locs;
        renderUnlessEditing();
      }, onErr)
    );

    liveUnsubs.push(
      window.MoserDB.subscribeFrameworkDefaults((defaults) => {
        markLive();
        state.frameworkDefaults = defaults || {};
        renderUnlessEditing();
      }, onErr)
    );

    liveUnsubs.push(
      window.MoserDB.subscribeWeeklyMenu((menu) => {
        markLive();
        if (state.isAdmin || (menu.recipeIds && menu.recipeIds.length)) {
          state.weeklyPicks = new Set(menu.recipeIds || []);
        }
        state.checkedGroceryKeys = new Set(menu.checkedGroceryKeys || []);
        renderUnlessEditing();
      }, onErr)
    );

    liveUnsubs.push(
      window.MoserDB.subscribePantry((items) => {
        markLive();
        state.pantry = items;
        renderUnlessEditing();
        if (state.activePantryModalId) renderPantryStockModal();
      }, onErr)
    );
  }

  const SECTION_LABELS = {
    home: "Home",
    menu: "Menu",
    recipes: "Recipes",
    recipe: "Recipes",
    "recipe-new": "New Recipe",
    "recipe-edit": "Edit Recipe",
    lists: "Lists",
    pantry: "Pantry & Freezer",
    frameworks: "Frameworks",
    framework: "Frameworks",
    import: "Recipe Importer",
    admin: "Admin",
    guide: "App Guide & README",
  };

  /* ------------------------------------------------------------------------
     Screen Wake Lock (Keep Screen Awake While Cooking)
     ------------------------------------------------------------------------ */

  let wakeLockSentinel = null;
  let wakeLockDesired = false;

  async function requestWakeLock() {
    if (!("wakeLock" in navigator)) return false;
    try {
      wakeLockSentinel = await navigator.wakeLock.request("screen");
      wakeLockDesired = true;
      wakeLockSentinel.addEventListener("release", () => {
        wakeLockSentinel = null;
        syncWakeLockButton();
      });
      syncWakeLockButton();
      return true;
    } catch {
      wakeLockDesired = false;
      syncWakeLockButton();
      return false;
    }
  }

  async function releaseWakeLock() {
    wakeLockDesired = false;
    if (wakeLockSentinel) {
      try {
        await wakeLockSentinel.release();
      } catch {
        /* ignore */
      }
      wakeLockSentinel = null;
    }
    syncWakeLockButton();
  }

  function syncWakeLockButton() {
    const btn = document.getElementById("wake-lock-btn");
    if (!btn) return;
    const active = Boolean(wakeLockSentinel);
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
    btn.textContent = active ? "Screen Awake: On" : "Keep Screen Awake";
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && wakeLockDesired && state.route === "recipe") {
      requestWakeLock();
    }
  });

  /* ------------------------------------------------------------------------
     Persistence (Display Settings & Weekly Menu Picks)
     ------------------------------------------------------------------------ */

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      return {
        theme: saved.theme || "paper",
        size: saved.size || "standard",
        spacing: saved.spacing || "standard",
      };
    } catch {
      return { theme: "paper", size: "standard", spacing: "standard" };
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs));
    } catch {
      /* ignore storage restrictions */
    }
  }

  function loadWeeklyPicks() {
    try {
      const arr = JSON.parse(localStorage.getItem(PICKS_KEY) || "[]");
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function saveWeeklyPicks() {
    if (canEdit() && window.MoserDB) {
      window.MoserDB
        .saveWeeklyMenu({
          recipeIds: [...state.weeklyPicks],
          checkedGroceryKeys: [...state.checkedGroceryKeys],
        })
        .catch((err) => {
          state.syncError = err?.message || "Could not save weekly menu.";
          render();
        });
      return;
    }
    try {
      localStorage.setItem(PICKS_KEY, JSON.stringify([...state.weeklyPicks]));
    } catch {
      /* ignore storage restrictions */
    }
  }

  const THEME_COLORS = {
    paper: "#F6F2E9",
    sepia: "#EFE5D1",
    night: "#191816",
  };

  let deferredInstallPrompt = null;

  function applyPrefs() {
    const root = document.documentElement;
    root.dataset.theme = state.prefs.theme;
    root.dataset.size = state.prefs.size;
    root.dataset.spacing = state.prefs.spacing;

    const themeMeta = document.getElementById("theme-color-meta");
    if (themeMeta) {
      themeMeta.setAttribute("content", THEME_COLORS[state.prefs.theme] || THEME_COLORS.paper);
    }

    document.querySelectorAll("[data-pref-group]").forEach((btn) => {
      const group = btn.dataset.prefGroup;
      const val = btn.dataset.prefValue;
      const isSelected = state.prefs[group] === val;
      btn.classList.toggle("is-selected", isSelected);
      btn.setAttribute("aria-pressed", String(isSelected));
    });
  }

  function initPWA() {
    if (
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" || window.location.protocol === "http:")
    ) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloadingForUpdate = false;

      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || reloadingForUpdate) return;
        if (activeEditorGuard && activeEditorGuard.isDirty()) return;
        reloadingForUpdate = true;
        window.location.reload();
      });

      navigator.serviceWorker
        .register("./sw.js", { updateViaCache: "none" })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {
          /* ignore registration errors in local dev */
        });
    }

    const wrap = document.getElementById("pwa-install-wrap");
    const btn = document.getElementById("pwa-install-btn");
    if (!wrap || !btn) return;

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      wrap.hidden = false;
    });

    btn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try {
        await deferredInstallPrompt.userChoice;
      } finally {
        deferredInstallPrompt = null;
        wrap.hidden = true;
      }
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      wrap.hidden = true;
    });
  }

  function openAuthModal() {
    const modal = document.getElementById("auth-modal");
    const errEl = document.getElementById("auth-error");
    if (!modal) return;
    if (errEl) {
      errEl.hidden = true;
      errEl.textContent = "";
    }
    syncAuthUI();
    modal.hidden = false;
  }

  function closeAuthModal() {
    const modal = document.getElementById("auth-modal");
    if (modal) modal.hidden = true;
  }

  function syncAuthUI() {
    const trigger = document.getElementById("auth-trigger");
    const footerStatus = document.getElementById("footer-sync-status");
    const signedOutView = document.getElementById("auth-signed-out-view");
    const signedInView = document.getElementById("auth-signed-in-view");
    const emailEl = document.getElementById("auth-user-email");
    const roleEl = document.getElementById("auth-user-role");
    const hintEl = document.getElementById("auth-role-hint");
    const titleEl = document.getElementById("auth-modal-title");

    if (state.authUser) {
      const shortName =
        state.authUser.displayName?.split(" ")[0] ||
        state.authUser.email?.split("@")[0] ||
        "Account";

      if (trigger) {
        trigger.classList.add("is-signed-in");
        trigger.innerHTML = `<span class="account-dot" aria-hidden="true"></span><span>${escapeHtml(shortName)}</span>`;
      }
      if (footerStatus) {
        footerStatus.textContent = canEdit()
          ? "Editor · Synced"
          : isLive()
          ? "Read-Only"
          : "Offline";
      }
      if (signedOutView) signedOutView.hidden = true;
      if (signedInView) signedInView.hidden = false;
      if (titleEl) titleEl.textContent = "Account";
      if (emailEl) emailEl.textContent = state.authUser.email || "";
      if (roleEl) roleEl.textContent = state.isAdmin ? "Admin (Edit Access)" : "Read-Only";
      if (hintEl) {
        hintEl.textContent = state.isAdmin
          ? "You have full edit access — changes sync live across devices."
          : "Signed in with read-only access. Only accounts listed in Firebase's admins collection can make edits.";
      }
      const adminLink = document.getElementById("auth-admin-link");
      if (adminLink) adminLink.hidden = !state.isAdmin;
    } else {
      if (trigger) {
        trigger.classList.remove("is-signed-in");
        trigger.textContent = "Sign in";
      }
      if (footerStatus) {
        footerStatus.textContent = isLive() ? "Read-Only" : "Preview";
      }
      if (signedOutView) signedOutView.hidden = false;
      if (signedInView) signedInView.hidden = true;
      if (titleEl) titleEl.textContent = "Editor Sign In";
    }

    document.querySelectorAll("[data-admin-only]").forEach((el) => {
      el.hidden = !canEdit();
    });
  }

  function initAuth() {
    const trigger = document.getElementById("auth-trigger");
    const modal = document.getElementById("auth-modal");
    const closeBtn = document.getElementById("auth-modal-close");
    const googleBtn = document.getElementById("auth-google-btn");
    const signOutBtn = document.getElementById("auth-signout-btn");
    const errEl = document.getElementById("auth-error");

    const showErr = (msg) => {
      if (!errEl) return;
      errEl.textContent = msg;
      errEl.hidden = !msg;
    };

    trigger?.addEventListener("click", openAuthModal);
    closeBtn?.addEventListener("click", closeAuthModal);
    modal?.addEventListener("click", (e) => {
      if (e.target === modal) closeAuthModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal && !modal.hidden) closeAuthModal();
    });

    googleBtn?.addEventListener("click", async () => {
      showErr("");
      try {
        await window.MoserDB.signInWithGoogle();
        closeAuthModal();
      } catch (err) {
        showErr(err?.message || "Google sign-in failed.");
      }
    });

    document.getElementById("auth-admin-link")?.addEventListener("click", closeAuthModal);

    signOutBtn?.addEventListener("click", async () => {
      await window.MoserDB.signOut();
      closeAuthModal();
    });

    startPublicLiveListeners();

    if (window.MoserDB) {
      window.MoserDB.onAuthChange(({ user, isAdmin, error }) => {
        state.authChecked = true;
        state.authUser = user;
        state.isAdmin = Boolean(isAdmin);
        if (error) state.syncError = error;

        if (adminUnsub) {
          adminUnsub();
          adminUnsub = null;
        }
        if (listsUnsub) {
          listsUnsub();
          listsUnsub = null;
        }
        if (state.isAdmin) {
          adminUnsub = window.MoserDB.subscribeAdmins(
            (list) => {
              state.admins = list;
              if (state.route === "admin") render();
            },
            () => {}
          );
          listsUnsub = window.MoserDB.subscribeLists(
            (listDocs) => {
              state.lists = listDocs;
              state.listsError = null;
              renderUnlessEditing();
            },
            (err) => {
              state.listsError =
                err?.code === "permission-denied"
                  ? "Publish the updated firebase/firestore.rules in Firebase Console to enable private admin-only Lists sync."
                  : err?.message || "Could not load Lists from Firebase.";
              if (state.route === "lists") render();
            }
          );
        } else {
          state.admins = [];
          state.lists = [];
          state.listsError = null;
        }

        syncAuthUI();
        render();
      });
    }
  }

  function renderStatusBanner() {
    if (state.syncError) {
      return `
        <div class="status-banner" role="status">
          <span><strong>Firebase Notice:</strong> ${escapeHtml(state.syncError)}</span>
          <button type="button" class="btn" data-open-auth>Account</button>
        </div>`;
    }

    return "";
  }

  function initReaderPopover() {
    const toggleBtn = document.getElementById("aa-toggle");
    const popover = document.getElementById("aa-popover");
    if (!toggleBtn || !popover) return;

    function setOpen(open) {
      popover.hidden = !open;
      toggleBtn.setAttribute("aria-expanded", String(open));
    }

    toggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setOpen(popover.hidden);
    });

    popover.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pref-group]");
      if (!btn) return;
      state.prefs[btn.dataset.prefGroup] = btn.dataset.prefValue;
      applyPrefs();
      savePrefs();
    });

    document.addEventListener("click", (e) => {
      if (!popover.hidden && !popover.contains(e.target) && e.target !== toggleBtn) {
        setOpen(false);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !popover.hidden) {
        setOpen(false);
        toggleBtn.focus();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Hash Router & Nav Sync
     ------------------------------------------------------------------------ */

  function parseHash() {
    const raw = (window.location.hash || "#home").replace(/^#/, "");
    const [pathPart, queryPart] = raw.split("?");
    const params = new URLSearchParams(queryPart || "");

    if (pathPart === "recipe-new") {
      return {
        route: "recipe-new",
        recipeId: null,
        frameworkId: null,
        frameworkRecipeId: null,
        menuOnlyPrefill: params.get("menuOnly") === "1",
      };
    }
    if (pathPart.startsWith("recipe-edit/")) {
      return {
        route: "recipe-edit",
        recipeId: decodeURIComponent(pathPart.slice("recipe-edit/".length)),
        frameworkId: null,
        frameworkRecipeId: null,
      };
    }
    if (pathPart.startsWith("recipe/")) {
      return {
        route: "recipe",
        recipeId: decodeURIComponent(pathPart.slice("recipe/".length)),
        frameworkId: null,
        frameworkRecipeId: null,
      };
    }
    if (pathPart.startsWith("framework/")) {
      return {
        route: "framework",
        recipeId: null,
        frameworkId: decodeURIComponent(pathPart.slice("framework/".length)),
        frameworkRecipeId: params.get("recipe") || null,
      };
    }
    const valid = ["home", "menu", "recipes", "lists", "pantry", "frameworks", "import", "admin", "guide"];
    return {
      route: valid.includes(pathPart) ? pathPart : "home",
      recipeId: null,
      frameworkId: null,
      frameworkRecipeId: null,
      importData: pathPart === "import" ? params.get("data") : null,
    };
  }

  function syncNavUI() {
    const activeSection =
      state.route === "recipe" || state.route === "recipe-new" || state.route === "recipe-edit"
        ? "recipes"
        : state.route === "framework"
        ? "frameworks"
        : state.route;
    document.querySelectorAll("[data-nav]").forEach((link) => {
      link.classList.toggle("is-active", link.dataset.nav === activeSection);
    });

    const footerSection = document.getElementById("footer-section");
    if (footerSection) {
      footerSection.textContent = SECTION_LABELS[state.route] || "Home";
    }

    const count = state.weeklyPicks.size;
    document.querySelectorAll("[data-menu-count]").forEach((badge) => {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    });
  }

  /* ------------------------------------------------------------------------
     Helpers & Editorial Dish Illustrations (Placeholder Art for Menu Cards)
     ------------------------------------------------------------------------ */

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMentionText(str, { preserveNewlines = false } = {}) {
    if (window.MoserMentions) {
      return window.MoserMentions.renderTextWithMentions(str, state.recipes, {
        preserveNewlines,
        pantry: state.pantry,
      });
    }
    const safe = escapeHtml(str);
    return preserveNewlines ? safe.replace(/\n/g, "<br />") : safe;
  }

  function plainMentionText(str) {
    if (window.MoserMentions) {
      return window.MoserMentions.stripMentionsToPlainText(str, state.recipes, state.pantry);
    }
    return String(str || "");
  }

  function derivePantryStatus(qty) {
    if (window.MoserDB?.derivePantryStatus) return window.MoserDB.derivePantryStatus(qty);
    const n = Number(qty);
    if (!Number.isFinite(n) || n <= 0) return "out";
    if (n <= 1) return "low";
    return "ok";
  }

  function formatPantryQty(qty) {
    const n = Number(qty);
    if (!Number.isFinite(n)) return "0";
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
  }

  async function savePantryItemLive(item) {
    if (canEdit() && window.MoserDB) {
      await window.MoserDB.savePantryItem(item);
      return;
    }
    const idx = state.pantry.findIndex((p) => String(p.id) === String(item.id));
    if (idx >= 0) state.pantry[idx] = { ...state.pantry[idx], ...item };
    else state.pantry.push({ ...item, id: item.id || `local-${Date.now()}` });
    render();
    if (state.activePantryModalId) renderPantryStockModal();
  }

  function openPantryStockModal(pantryId) {
    const modal = document.getElementById("pantry-stock-modal");
    if (!modal || !pantryId) return;
    state.activePantryModalId = String(pantryId);
    renderPantryStockModal();
    modal.hidden = false;
  }

  function closePantryStockModal() {
    const modal = document.getElementById("pantry-stock-modal");
    if (modal) modal.hidden = true;
    state.activePantryModalId = null;
  }

  function renderPantryStockModal() {
    const modal = document.getElementById("pantry-stock-modal");
    const titleEl = document.getElementById("pantry-modal-title");
    const bodyEl = document.getElementById("pantry-modal-body");
    if (!modal || !bodyEl || !state.activePantryModalId) return;

    const item = state.pantry.find((p) => String(p.id) === String(state.activePantryModalId)) || null;
    if (!item) {
      if (titleEl) titleEl.textContent = "Pantry Item Not Found";
      bodyEl.innerHTML = `
        <p class="modal-card__sub">This item is no longer in your Pantry &amp; Freezer list.</p>
        <div class="pantry-modal__footer">
          <a href="#pantry" class="btn btn--primary modal-full-btn" data-pantry-modal-nav>Open Pantry &amp; Freezer →</a>
        </div>`;
      return;
    }

    const derivedStatus = derivePantryStatus(item.qty);
    const stockState = window.MoserMentions ? window.MoserMentions.getPantryStockState(item) : derivedStatus;
    const statusLabels = { ok: "In Stock", low: "Low", out: "Out" };
    const statusLabel = statusLabels[derivedStatus] || "In Stock";
    const linkedRecipe = item.recipeId ? state.recipes.find((r) => r.id === item.recipeId) : null;
    const editable = canEdit();

    if (titleEl) titleEl.textContent = item.name;

    bodyEl.innerHTML = `
      <div class="pantry-modal__meta">
        <span class="tag">${escapeHtml(item.location)}</span>
        <span class="pantry-stock-pill is-${escapeHtml(stockState)}">${escapeHtml(statusLabel)}</span>
        ${item.useSoon ? `<span class="flag-pill flag-pill--warn is-on">Use Soon</span>` : ""}
        ${item.toMake ? `<span class="flag-pill flag-pill--accent is-on">To Make</span>` : ""}
      </div>

      <div class="pantry-modal__stock-row">
        <div>
          <span class="pantry-modal__label">On Hand</span>
          <div class="pantry-modal__qty-text">
            <strong>${escapeHtml(formatPantryQty(item.qty))}</strong>${item.unit ? ` ${escapeHtml(item.unit)}` : ""}
          </div>
        </div>
        ${
          editable
            ? `<div class="qty-stepper" aria-label="Adjust quantity">
                 <button type="button" class="qty-btn" data-pm-qty="-1" aria-label="Decrease quantity">−</button>
                 <span class="qty-value">${escapeHtml(formatPantryQty(item.qty))}</span>
                 <button type="button" class="qty-btn" data-pm-qty="1" aria-label="Increase quantity">+</button>
               </div>`
            : ""
        }
      </div>

      ${item.notes ? `<p class="pantry-modal__notes">${escapeHtml(item.notes)}</p>` : ""}

      ${
        editable
          ? `<div class="pantry-modal__quick-actions">
               <button type="button" class="flag-pill ${item.useSoon ? "flag-pill--warn is-on" : ""}" data-pm-flag="useSoon">Use Soon</button>
               <button type="button" class="flag-pill ${item.toMake ? "flag-pill--accent is-on" : ""}" data-pm-flag="toMake">To Make</button>
             </div>`
          : ""
      }

      <div class="pantry-modal__footer">
        ${(() => {
          if (!editable) return "";
          const onGrocery = getGroceryItemNameSet().has(String(item.name || "").trim().toLowerCase());
          return onGrocery
            ? `<a href="#lists" class="btn modal-full-btn pantry-modal__on-list" data-pantry-modal-nav>✓ On Grocery List →</a>`
            : `<button type="button" class="btn modal-full-btn" data-pm-add-list="${escapeHtml(item.name)}">+ Add to Grocery List</button>`;
        })()}
        ${
          linkedRecipe
            ? `<a href="#recipe/${encodeURIComponent(linkedRecipe.id)}" class="btn btn--primary modal-full-btn" data-pantry-modal-nav>View Recipe: ${escapeHtml(linkedRecipe.title)} →</a>`
            : ""
        }
        <button type="button" class="btn ${linkedRecipe ? "" : "btn--primary"} modal-full-btn" data-pm-open-pantry="${escapeHtml(item.name)}">Open in Pantry →</button>
      </div>
    `;
  }

  function initPantryStockModal() {
    const modal = document.getElementById("pantry-stock-modal");
    const closeBtn = document.getElementById("pantry-modal-close");
    const bodyEl = document.getElementById("pantry-modal-body");
    if (!modal || !bodyEl) return;

    closeBtn?.addEventListener("click", closePantryStockModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closePantryStockModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) closePantryStockModal();
    });

    bodyEl.addEventListener("click", (e) => {
      const item = state.pantry.find((p) => String(p.id) === String(state.activePantryModalId));

      const qtyBtn = e.target.closest("[data-pm-qty]");
      if (qtyBtn && item && canEdit()) {
        const delta = Number(qtyBtn.dataset.pmQty);
        const nextQty = Math.max(0, Number(((Number(item.qty) || 0) + delta).toFixed(2)));
        savePantryItemLive({ ...item, qty: nextQty, status: derivePantryStatus(nextQty) });
        return;
      }

      const flagBtn = e.target.closest("[data-pm-flag]");
      if (flagBtn && item && canEdit()) {
        const field = flagBtn.dataset.pmFlag;
        savePantryItemLive({ ...item, [field]: !item[field] });
        return;
      }

      const addListBtn = e.target.closest("[data-pm-add-list]");
      if (addListBtn && canEdit()) {
        const name = addListBtn.dataset.pmAddList;
        if (name) {
          addEntriesToHouseholdList([{ text: name }]).then(() => {
            if (state.activePantryModalId) renderPantryStockModal();
          });
        }
        return;
      }

      const openPantryBtn = e.target.closest("[data-pm-open-pantry]");
      if (openPantryBtn) {
        state.pantryUI.search = openPantryBtn.dataset.pmOpenPantry || "";
        state.pantryUI.location = "All";
        state.pantryUI.flag = "all";
        closePantryStockModal();
        window.location.hash = "#pantry";
        return;
      }

      if (e.target.closest("[data-pantry-modal-nav]")) {
        closePantryStockModal();
      }
    });

    // Global delegated handler for tapping any #pantry link across Recipes, Cook Log, and Menu Ingredient List
    document.getElementById("reader-stage")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-pantry-mention]");
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      openPantryStockModal(btn.dataset.pantryMention);
    });
  }

  /* ------------------------------------------------------------------------
     Feature 22: Shared Add-to-List Helper & Recipe Ingredients Sheet
     ------------------------------------------------------------------------ */

  function getGroceryItemNameSet() {
    if (!window.MoserLists) return new Set();
    const grocery = window.MoserLists.getActiveList(state.lists, "grocery");
    return new Set(
      (grocery?.items || [])
        .filter((it) => !it.checked && it.text)
        .map((it) => String(it.text).trim().toLowerCase())
    );
  }

  async function saveHouseholdList(list) {
    if (canEdit() && window.MoserDB) {
      const saved = await window.MoserDB.saveList(list);
      const idx = state.lists.findIndex((l) => l.id === saved.id);
      if (idx >= 0) state.lists[idx] = saved;
      else state.lists.push(saved);
      return saved;
    }
    const idx = state.lists.findIndex((l) => l.id === list.id);
    if (idx >= 0) state.lists[idx] = list;
    else state.lists.push(list);
    renderPreservingScroll();
    return list;
  }

  async function addEntriesToHouseholdList(entries, { listId = null } = {}) {
    if (!canEdit() || !window.MoserLists) {
      openAuthModal();
      return null;
    }
    const allLists = window.MoserLists.ensureLists(state.lists);
    const targetList = window.MoserLists.getActiveList(allLists, listId || "grocery");
    const res = window.MoserLists.addItemsToList(targetList, entries);
    const totalAdded = res.addedCount + res.uncheckedCount;

    if (totalAdded > 0) {
      try {
        await saveHouseholdList(res.nextList);
        const msg =
          totalAdded === 1
            ? `Added to ${targetList.name}`
            : `Added ${totalAdded} items to ${targetList.name}`;
        showAppToast(res.skippedCount ? `${msg} (${res.skippedCount} already on list)` : msg);
      } catch (err) {
        showAppToast(
          err?.code === "permission-denied"
            ? "Publish firestore.rules in Firebase Console to save Lists"
            : err?.message || "Could not save to list"
        );
      }
    } else if (res.skippedCount > 0) {
      showAppToast(
        res.skippedCount === 1
          ? `Already on ${targetList.name}`
          : `All ${res.skippedCount} items already on ${targetList.name}`
      );
    }
    return res;
  }

  function isIngredientInPantryStock(rawIngredient) {
    if (!window.MoserMentions || !state.pantry.length) return false;
    const re = new RegExp(window.MoserMentions.PANTRY_MENTION_RE.source, "g");
    let m;
    while ((m = re.exec(String(rawIngredient || ""))) !== null) {
      const pItem = state.pantry.find((p) => String(p.id) === String(m[2]));
      if (pItem && derivePantryStatus(pItem.qty) === "ok") return true;
    }
    return false;
  }

  function openAddToListModal(recipeId) {
    const modal = document.getElementById("add-to-list-modal");
    const bodyEl = document.getElementById("atl-modal-body");
    const titleEl = document.getElementById("atl-modal-title");
    if (!modal || !bodyEl) return;

    const recipe = state.recipes.find((r) => r.id === recipeId);
    if (!recipe) return;

    state.activeAddToListRecipeId = recipeId;
    const allLists = window.MoserLists ? window.MoserLists.ensureLists(state.lists) : [{ id: "grocery", name: "Grocery" }];
    const defaultList = window.MoserLists ? window.MoserLists.getActiveList(allLists, state.listsUI.activeListId || "grocery") : allLists[0];
    const items = getRecipeAllIngredients(recipe);

    if (titleEl) titleEl.textContent = `Add from ${recipe.title}`;

    const rowsHtml = items
      .map((raw, idx) => {
        const clean = plainMentionText(raw).trim();
        const inStock = isIngredientInPantryStock(raw);
        return `
          <label class="atl-item">
            <input type="checkbox" class="atl-cb" data-atl-text="${escapeHtml(clean)}" ${inStock ? "" : "checked"} />
            <span class="atl-item__text">${escapeHtml(clean)}</span>
            ${inStock ? `<span class="pantry-stock-pill is-ok">In Pantry</span>` : ""}
          </label>`;
      })
      .join("");

    const initialChecked = items.filter((raw) => !isIngredientInPantryStock(raw)).length;

    bodyEl.innerHTML = `
      <div class="atl-controls">
        <label class="field-label atl-list-select-wrap">
          <span>Target List</span>
          <select id="atl-target-list" class="field-input field-input--sm">
            ${allLists
              .map(
                (l) =>
                  `<option value="${escapeHtml(l.id)}" ${l.id === defaultList.id ? "selected" : ""}>${escapeHtml(l.name)}</option>`
              )
              .join("")}
          </select>
        </label>
        <div class="header-btn-group">
          <button type="button" class="btn btn--ghost btn--sm" id="atl-select-all">All</button>
          <button type="button" class="btn btn--ghost btn--sm" id="atl-select-none">None</button>
        </div>
      </div>

      <div class="atl-list" id="atl-list">${rowsHtml || `<p class="field-hint">No ingredients found on this recipe.</p>`}</div>

      <div class="pantry-modal__footer">
        <button type="button" class="btn btn--primary modal-full-btn" id="atl-confirm-btn" ${initialChecked === 0 ? "disabled" : ""}>
          Add to ${escapeHtml(defaultList.name)} (${initialChecked})
        </button>
      </div>
    `;

    modal.hidden = false;
  }

  function closeAddToListModal() {
    const modal = document.getElementById("add-to-list-modal");
    if (modal) modal.hidden = true;
    state.activeAddToListRecipeId = null;
  }

  function initAddToListModal() {
    const modal = document.getElementById("add-to-list-modal");
    const closeBtn = document.getElementById("atl-modal-close");
    const bodyEl = document.getElementById("atl-modal-body");
    if (!modal || !bodyEl) return;

    const syncBtn = () => {
      const btn = bodyEl.querySelector("#atl-confirm-btn");
      const sel = bodyEl.querySelector("#atl-target-list");
      const count = bodyEl.querySelectorAll(".atl-cb:checked").length;
      const listName = sel?.options?.[sel.selectedIndex]?.text || "List";
      if (btn) {
        btn.textContent = `Add to ${listName} (${count})`;
        btn.disabled = count === 0;
      }
    };

    closeBtn?.addEventListener("click", closeAddToListModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeAddToListModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) closeAddToListModal();
    });

    bodyEl.addEventListener("change", (e) => {
      if (e.target.matches(".atl-cb, #atl-target-list")) syncBtn();
    });

    bodyEl.addEventListener("click", async (e) => {
      if (e.target.closest("#atl-select-all")) {
        bodyEl.querySelectorAll(".atl-cb").forEach((cb) => (cb.checked = true));
        syncBtn();
        return;
      }
      if (e.target.closest("#atl-select-none")) {
        bodyEl.querySelectorAll(".atl-cb").forEach((cb) => (cb.checked = false));
        syncBtn();
        return;
      }
      if (e.target.closest("#atl-confirm-btn")) {
        const recipe = state.recipes.find((r) => r.id === state.activeAddToListRecipeId);
        const sel = bodyEl.querySelector("#atl-target-list");
        const targetListId = sel?.value || "grocery";
        const entries = [...bodyEl.querySelectorAll(".atl-cb:checked")]
          .map((cb) => ({
            text: cb.dataset.atlText || "",
            source: recipe?.title || "",
          }))
          .filter((x) => x.text);
        closeAddToListModal();
        if (entries.length) {
          await addEntriesToHouseholdList(entries, { listId: targetListId });
        }
      }
    });
  }

  function renderHeartSvg(filled) {
    return filled
      ? `<svg class="icon-inline" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 20.5s-7.5-4.7-9.6-9.2C.9 8.1 2.7 4.5 6.3 4.5c2.1 0 3.7 1.1 4.7 2.6 1-1.5 2.6-2.6 4.7-2.6 3.6 0 5.4 3.6 3.9 6.8-2.1 4.5-9.6 9.2-9.6 9.2z"/></svg>`
      : `<svg class="icon-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-7.5-4.7-9.6-9.2C.9 8.1 2.7 4.5 6.3 4.5c2.1 0 3.7 1.1 4.7 2.6 1-1.5 2.6-2.6 4.7-2.6 3.6 0 5.4 3.6 3.9 6.8-2.1 4.5-9.6 9.2-9.6 9.2z"/></svg>`;
  }

  function renderShareSvg() {
    return `<svg class="icon-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>`;
  }

  async function toggleRecipeFavorite(recipeId) {
    if (!canEdit()) return;
    const rec = state.recipes.find((r) => r.id === recipeId);
    if (!rec) return;
    const next = !Boolean(rec.favorite);
    rec.favorite = next;
    // Update all matching heart buttons in place so we don't lose scroll or flash the list
    document.querySelectorAll(`[data-fav-toggle="${CSS.escape(recipeId)}"]`).forEach((btn) => {
      btn.classList.toggle("is-fav", next);
      btn.setAttribute("aria-pressed", String(next));
      btn.setAttribute("title", next ? "Remove from favorites" : "Mark as favorite");
      btn.innerHTML = renderHeartSvg(next);
    });
    if (window.MoserDB) {
      try {
        await window.MoserDB.setRecipeFavorite(recipeId, next);
      } catch (err) {
        rec.favorite = !next;
        render();
        alert(err?.message || "Could not update favorite.");
      }
    }
  }

  function renderDishArtwork(recipeOrKind) {
    if (window.MoserDishIcons) {
      return window.MoserDishIcons.renderIcon(recipeOrKind);
    }
    return "";
  }

  function spawnPickBurst(originEl) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const rect = originEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const colors = ["#8C4A32", "#C88263", "#46664C", "#D4A65E", "#B86B43"];
    const count = 16;

    for (let i = 0; i < count; i++) {
      const p = document.createElement("span");
      const shape = i % 3 === 0 ? "pick-particle--star" : i % 2 === 0 ? "pick-particle--dot" : "";
      p.className = `pick-particle ${shape}`;
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const dist = 48 + Math.random() * 58;
      const dx = `${Math.cos(angle) * dist}px`;
      const dy = `${Math.sin(angle) * dist - 14}px`;
      const rot = `${Math.round((Math.random() - 0.5) * 280)}deg`;

      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      p.style.backgroundColor = colors[i % colors.length];
      p.style.setProperty("--dx", dx);
      p.style.setProperty("--dy", dy);
      p.style.setProperty("--rot", rot);
      document.body.appendChild(p);

      window.setTimeout(() => p.remove(), 760);
    }
  }

  /* ------------------------------------------------------------------------
     Page Renderers
     ------------------------------------------------------------------------ */

  function render() {
    const stage = document.getElementById("reader-stage");
    if (!stage) return;

    if (activeDetailMentions) {
      activeDetailMentions.cleanup();
      activeDetailMentions = null;
    }

    const isWide =
      state.route === "menu" ||
      state.route === "recipe" ||
      state.route === "pantry" ||
      state.route === "framework";
    stage.classList.toggle("reader-stage--wide", isWide);

    const banner = renderStatusBanner();

    switch (state.route) {
      case "menu":
        stage.innerHTML = banner + renderMenuView();
        bindMenuEvents(stage);
        break;
      case "recipes":
        stage.innerHTML = banner + renderRecipesView();
        bindRecipesEvents(stage);
        break;
      case "recipe":
        stage.innerHTML = banner + renderRecipeDetailView(state.recipeId);
        bindRecipeDetailEvents(stage);
        break;
      case "recipe-new": {
        if (activeEditorGuard) activeEditorGuard.cleanup();
        const prefill =
          state.importedDraftForEditor ||
          (state.newRecipeMenuOnly ? { showOnMenu: true, menuOnly: true } : null);
        stage.innerHTML =
          banner +
          window.MoserRecipeForm.renderRecipeForm({
            recipe: prefill,
            isEdit: false,
            canEdit: canEdit(),
            existingRecipes: state.recipes,
          });
        activeEditorGuard = window.MoserRecipeForm.bindRecipeForm(stage, {
          recipe: prefill,
          isEdit: false,
          masterTags: state.masterTags,
          existingRecipes: state.recipes,
          pantry: state.pantry,
          onSaved: (saved) => {
            activeEditorGuard = null;
            state.importedDraftForEditor = null;
            state.newRecipeMenuOnly = false;
            window.location.hash = saved.menuOnly ? "#menu" : `#recipe/${encodeURIComponent(saved.id)}`;
          },
          onDeleted: () => {
            activeEditorGuard = null;
            state.importedDraftForEditor = null;
            state.newRecipeMenuOnly = false;
            window.location.hash = "#recipes";
          },
        });
        break;
      }
      case "recipe-edit": {
        if (activeEditorGuard) activeEditorGuard.cleanup();
        const existing = state.recipes.find((r) => r.id === state.recipeId) || null;
        stage.innerHTML =
          banner +
          window.MoserRecipeForm.renderRecipeForm({
            recipe: existing,
            isEdit: Boolean(existing),
            canEdit: canEdit(),
            existingRecipes: state.recipes,
          });
        activeEditorGuard = window.MoserRecipeForm.bindRecipeForm(stage, {
          recipe: existing,
          isEdit: Boolean(existing),
          masterTags: state.masterTags,
          existingRecipes: state.recipes,
          pantry: state.pantry,
          onSaved: (saved) => {
            activeEditorGuard = null;
            window.location.hash = saved.menuOnly ? "#menu" : `#recipe/${encodeURIComponent(saved.id)}`;
          },
          onDeleted: () => {
            activeEditorGuard = null;
            window.location.hash = existing?.menuOnly ? "#menu" : "#recipes";
          },
        });
        break;
      }
      case "lists":
        stage.innerHTML =
          banner +
          window.MoserLists.renderView({
            lists: state.lists,
            uiState: state.listsUI,
            canEdit: canEdit(),
            listsError: state.listsError,
          });
        window.MoserLists.bindEvents(stage, {
          lists: state.lists,
          uiState: state.listsUI,
          canEdit: canEdit(),
          onRerender: () => renderPreservingScroll(),
          onSaveList: async (nextList) => {
            await saveHouseholdList(nextList);
          },
          onDeleteList: async (id) => {
            if (canEdit() && window.MoserDB) {
              await window.MoserDB.deleteList(id);
            }
            state.lists = state.lists.filter((l) => l.id !== id);
            renderPreservingScroll();
          },
          onToast: (msg) => showAppToast(msg),
        });
        break;
      case "pantry":
        stage.innerHTML =
          banner +
          window.MoserPantry.renderView({
            items: state.pantry,
            recipes: state.recipes,
            locations: state.pantryLocations,
            groceryItemNames: getGroceryItemNameSet(),
            uiState: state.pantryUI,
            canEdit: canEdit(),
            isLive: isLive(),
          });
        window.MoserPantry.bindEvents(stage, {
          items: state.pantry,
          uiState: state.pantryUI,
          canEdit: canEdit(),
          onRerender: ({ resetScroll = false, restoreY = null, focusItemId = null } = {}) => {
            if (resetScroll) {
              saveScrollForRoute("pantry", 0);
              render();
              window.scrollTo(0, 0);
            } else {
              const targetY = typeof restoreY === "number" ? restoreY : null;
              if (targetY !== null) saveScrollForRoute("pantry", targetY);
              renderPreservingScroll(targetY);
              if (focusItemId) {
                requestAnimationFrame(() => {
                  const row = document.querySelector(`[data-item-id="${CSS.escape(String(focusItemId))}"]`);
                  if (row) {
                    const rect = row.getBoundingClientRect();
                    if (rect.top < 72 || rect.bottom > window.innerHeight - 72) {
                      row.scrollIntoView({ block: "nearest" });
                    }
                  }
                });
              }
            }
          },
          onSaveItem: async (item, { restoreY = null } = {}) => {
            const y = typeof restoreY === "number" ? restoreY : window.scrollY;
            saveScrollForRoute("pantry", y);
            let savedId = item.id || null;
            if (canEdit() && window.MoserDB) {
              const saved = await window.MoserDB.savePantryItem(item);
              if (saved?.id) savedId = saved.id;
              renderPreservingScroll(y);
            } else {
              const idx = state.pantry.findIndex((p) => String(p.id) === String(item.id));
              if (idx >= 0) state.pantry[idx] = { ...state.pantry[idx], ...item };
              else {
                savedId = item.id || `local-${Date.now()}`;
                state.pantry.push({ ...item, id: savedId });
              }
              renderPreservingScroll(y);
            }
            if (savedId && typeof restoreY === "number") {
              requestAnimationFrame(() => {
                const row = document.querySelector(`[data-item-id="${CSS.escape(String(savedId))}"]`);
                if (row) {
                  const rect = row.getBoundingClientRect();
                  if (rect.top < 72 || rect.bottom > window.innerHeight - 72) {
                    row.scrollIntoView({ block: "nearest" });
                  }
                }
              });
            }
          },
          onDeleteItem: async (id, { restoreY = null } = {}) => {
            const y = typeof restoreY === "number" ? restoreY : window.scrollY;
            saveScrollForRoute("pantry", y);
            if (canEdit() && window.MoserDB) {
              await window.MoserDB.deletePantryItem(id);
              renderPreservingScroll(y);
            } else {
              state.pantry = state.pantry.filter((p) => String(p.id) !== String(id));
              renderPreservingScroll(y);
            }
          },
          onImportItems: async (list) => {
            await window.MoserDB.batchImportPantry(list);
          },
          onAddToList: async (itemName) => {
            await addEntriesToHouseholdList([{ text: itemName }]);
            renderPreservingScroll();
          },
        });
        break;
      case "frameworks":
        stage.innerHTML = banner + window.MoserFrameworks.renderHub({ recipes: state.recipes });
        break;
      case "framework": {
        const onUpdateRecipe = async (updatedRecipe) => {
          state.frameworkRecipeId = updatedRecipe.id;
          state.frameworkJustUpdated = true;
          clearTimeout(state._fwFlashTimer);
          state._fwFlashTimer = setTimeout(() => {
            state.frameworkJustUpdated = false;
            const btn = document.getElementById("fw-update-recipe-btn");
            if (btn) btn.textContent = "Update Recipe";
          }, 2000);
          await window.MoserDB.saveRecipe(updatedRecipe);
        };
        const onSaveAsNewRecipe = (draft) => {
          state.importedDraftForEditor = draft;
          window.location.hash = "#recipe-new";
        };
        const onSelectRecipeId = (id) => {
          state.frameworkRecipeId = id || null;
        };
        const fwId = state.frameworkId === "sourdough" ? "sourdough" : "chili";
        const defaultRecipeId = state.frameworkDefaults?.[fwId] || null;
        const onSetDefaultRecipe = async (recipeId) => {
          const next = recipeId || null;
          state.frameworkDefaults = { ...(state.frameworkDefaults || {}), [fwId]: next };
          if (canEdit() && window.MoserDB) {
            await window.MoserDB.setFrameworkDefault(fwId, next);
          }
        };
        const onLogBatch = async (recipeId, { date, notes }) => {
          const target = state.recipes.find((r) => r.id === recipeId);
          if (!target) throw new Error("Linked recipe not found.");
          state.frameworkRecipeId = recipeId;
          state.frameworkJustLogged = true;
          clearTimeout(state._fwLogFlashTimer);
          state._fwLogFlashTimer = setTimeout(() => {
            state.frameworkJustLogged = false;
            const btn = document.getElementById("fw-log-batch-btn");
            if (btn) btn.textContent = "Log This Batch";
          }, 2000);
          const entry = {
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            date: String(date || getLocalTodayIso()).trim().slice(0, 10),
            notes: String(notes || "").trim(),
            createdAt: new Date().toISOString(),
          };
          const nextLogs = [entry, ...(Array.isArray(target.cookLog) ? target.cookLog : [])];
          target.cookLog = nextLogs;
          if (canEdit() && window.MoserDB) {
            await window.MoserDB.saveRecipeCookLog(recipeId, nextLogs);
          }
        };
        if (state.frameworkId === "sourdough") {
          stage.innerHTML =
            banner +
            window.MoserFrameworks.renderSourdoughView({
              recipes: state.recipes,
              linkedRecipeId: state.frameworkRecipeId,
              defaultRecipeId,
              canEdit: canEdit(),
              justUpdated: Boolean(state.frameworkJustUpdated),
              justLogged: Boolean(state.frameworkJustLogged),
            });
          window.MoserFrameworks.bindSourdoughEvents(stage, {
            recipes: state.recipes,
            linkedRecipeId: state.frameworkRecipeId,
            defaultRecipeId,
            canEdit: canEdit(),
            onSelectRecipeId,
            onSetDefaultRecipe,
            onLogBatch,
            onUpdateRecipe,
            onSaveAsNewRecipe,
          });
        } else {
          stage.innerHTML =
            banner +
            window.MoserFrameworks.renderChiliView({
              pantry: state.pantry,
            });
          window.MoserFrameworks.bindChiliEvents(stage);
        }
        break;
      }
      case "import":
        stage.innerHTML =
          banner +
          window.MoserImporter.renderView({
            uiState: state.importerUI,
            canEdit: canEdit(),
            existingRecipes: state.recipes,
          });
        window.MoserImporter.bindEvents(stage, {
          uiState: state.importerUI,
          existingRecipes: state.recipes,
          onRerender: () => render(),
          onOpenInEditor: (draft) => {
            state.importedDraftForEditor = draft;
            window.location.hash = "#recipe-new";
          },
          onSaveDraft: async (draft) => window.MoserDB.saveRecipe(draft),
          onBatchImport: async (list) => window.MoserDB.batchImportRecipes(list),
        });
        break;
      case "admin":
        stage.innerHTML =
          banner +
          window.MoserAdmin.renderView({
            canEdit: canEdit(),
            authUser: state.authUser,
            recipes: state.recipes,
            pantry: state.pantry,
            lists: state.lists,
            masterTags: state.masterTags,
            pantryLocations: state.pantryLocations,
            admins: state.admins,
            weeklyPicks: state.weeklyPicks,
          });
        window.MoserAdmin.bindEvents(stage, {
          masterTags: state.masterTags,
          pantryLocations: state.pantryLocations,
          recipes: state.recipes,
          pantry: state.pantry,
          lists: state.lists,
          onResetMenu: async () => {
            state.weeklyPicks.clear();
            state.checkedGroceryKeys.clear();
            state.showGroceryList = false;
            saveWeeklyPicks();
            render();
          },
        });
        break;
      case "guide":
        stage.innerHTML = banner + window.MoserGuide.renderView();
        window.MoserGuide.bindEvents(stage, {
          onRerender: () => {
            if (state.route === "guide") render();
          },
        });
        break;
      default:
        stage.innerHTML = banner + renderHomeView();
        bindHomeEvents(stage);
        break;
    }

    stage.querySelectorAll("[data-open-auth]").forEach((btn) => {
      btn.addEventListener("click", openAuthModal);
    });

    syncNavUI();
    syncAuthUI();
  }

  function renderHomeView() {
    const fullRecipes = state.recipes.filter((r) => !r.menuOnly);
    const recipesCount = fullRecipes.length;
    const lowCount = state.pantry.filter((p) => derivePantryStatus(p.qty) !== "ok").length;
    const picksCount = state.weeklyPicks.size;
    const firstRecipe = fullRecipes[0] || state.recipes[0];

    return `
      <header class="home-hero">
        <svg class="home-hero__emblem" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="41" height="41" rx="9" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.5"/>
          <path d="M31 1.5 H36 C39.5 1.5 42.5 4.5 42.5 8 V13 L31 1.5 Z" fill="var(--accent)"/>
          <text x="21.5" y="30.5" text-anchor="middle" font-family="Literata, Georgia, serif" font-size="24" font-weight="600" fill="var(--ink-primary)">M</text>
        </svg>
        <div>
          <h1 class="home-hero__title">Moser Mix <span class="home-hero__amp">&amp;</span> Make</h1>
          <p class="home-hero__sub">Household recipes, family menu, pantry list, and cooking frameworks.</p>
        </div>
      </header>

      <section aria-label="Main sections">
        <p class="section-label">Library</p>
        <ul class="home-nav-list">
          <li class="home-nav-item">
            <a class="home-nav-link" href="#menu">
              <div>
                <span class="home-nav-link__title">Menu</span>
                <span class="home-nav-link__desc">Visual meal picker for the kids + combined ingredient list</span>
              </div>
              <span class="home-nav-link__right">${picksCount ? `${picksCount} picked` : "Pick meals"} →</span>
            </a>
          </li>
          <li class="home-nav-item">
            <a class="home-nav-link" href="#recipes">
              <div>
                <span class="home-nav-link__title">Recipes</span>
                <span class="home-nav-link__desc">Browse, search, and cook from distraction-free recipe pages</span>
              </div>
              <span class="home-nav-link__right">${recipesCount} ${isLive() ? "saved" : "samples"} →</span>
            </a>
          </li>
          ${
            canEdit()
              ? (() => {
                  const groceryList = window.MoserLists
                    ? window.MoserLists.getActiveList(state.lists, "grocery")
                    : null;
                  const uncheckedCount = (groceryList?.items || []).filter((i) => !i.checked).length;
                  return `<li class="home-nav-item">
                    <a class="home-nav-link" href="#lists">
                      <div>
                        <span class="home-nav-link__title">Lists</span>
                        <span class="home-nav-link__desc">Shared grocery &amp; shopping lists with staples and quick-add</span>
                      </div>
                      <span class="home-nav-link__right">${uncheckedCount ? `${uncheckedCount} to buy` : "Open"} →</span>
                    </a>
                  </li>`;
                })()
              : ""
          }
          <li class="home-nav-item">
            <a class="home-nav-link" href="#pantry">
              <div>
                <span class="home-nav-link__title">Pantry &amp; Freezer</span>
                <span class="home-nav-link__desc">Track what's stocked, running low, or out</span>
              </div>
              <span class="home-nav-link__right">${state.pantry.length} items →</span>
            </a>
          </li>
          <li class="home-nav-item">
            <a class="home-nav-link" href="#frameworks">
              <div>
                <span class="home-nav-link__title">Frameworks</span>
                <span class="home-nav-link__desc">Sourdough Baker's Calculator &amp; Chili Batch Scaler</span>
              </div>
              <span class="home-nav-link__right">2 calculators →</span>
            </a>
          </li>
          <li class="home-nav-item">
            <a class="home-nav-link" href="#import">
              <div>
                <span class="home-nav-link__title">Recipe Importer</span>
                <span class="home-nav-link__desc">Import recipes via 1-click bookmarklet, pasted text, or JSON files</span>
              </div>
              <span class="home-nav-link__right">Open →</span>
            </a>
          </li>
          <li class="home-nav-item">
            <a class="home-nav-link" href="#guide">
              <div>
                <span class="home-nav-link__title">App Guide &amp; README</span>
                <span class="home-nav-link__desc">How every page works, menu art prompts, local setup, and weekly backups</span>
              </div>
              <span class="home-nav-link__right">Read →</span>
            </a>
          </li>
          ${
            canEdit()
              ? `<li class="home-nav-item">
                   <a class="home-nav-link" href="#admin">
                     <div>
                       <span class="home-nav-link__title">Admin</span>
                       <span class="home-nav-link__desc">Master tag manager, authorized editors, and JSON backup / restore</span>
                     </div>
                     <span class="home-nav-link__right">Manage →</span>
                   </a>
                 </li>`
              : ""
          }
        </ul>
      </section>

      <hr class="divider-rule" />

      <section aria-label="Quick access">
        <div class="home-section-head">
          <p class="section-label">Quick Access</p>
          <button
            type="button"
            class="btn btn--sm home-copy-prompt-btn"
            id="home-copy-ai-prompt"
            title="Copy the AI Recipe-to-JSON prompt &amp; template from the App Guide"
          >
            <svg class="home-copy-prompt-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            <span class="home-copy-prompt-btn__label">Copy AI Recipe Prompt</span>
          </button>
        </div>
        <div class="card-grid">
          <a class="eink-card eink-card--interactive eink-card--accent" href="#menu">
            <span class="eink-card__meta">Kid-Friendly Picker</span>
            <h3 class="eink-card__title">${picksCount ? `${picksCount} Meal${picksCount === 1 ? "" : "s"} Picked This Week` : "Build This Week's Menu"}</h3>
            <p class="eink-card__body">Tap recipe cards to pick meals for the week and pull a combined ingredient list.</p>
          </a>
          <a class="eink-card eink-card--interactive" href="${firstRecipe ? `#recipe/${encodeURIComponent(firstRecipe.id)}` : "#recipes"}">
            <span class="eink-card__meta">${isLive() ? "Recipe Book" : "Cooking View Preview"}</span>
            <h3 class="eink-card__title">${firstRecipe ? escapeHtml(firstRecipe.title) : "Ready for Your Recipes"}</h3>
            <p class="eink-card__body">${firstRecipe ? "Check off ingredients and steps as you cook, and test the Aa display controls." : "Connected to Firebase! Import your Google Drive recipes in Phase 5."}</p>
          </a>
          <a class="eink-card eink-card--interactive" href="#pantry">
            <span class="eink-card__meta">Pantry Snapshot</span>
            <h3 class="eink-card__title">${lowCount} Items Running Low or Out</h3>
            <p class="eink-card__body">Use − / + to track quantities — status updates automatically (0 Out, 1 Low, 2+ In Stock).</p>
          </a>
        </div>
      </section>
    `;
  }

  async function copyTextToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        /* fall back to execCommand below */
      }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.pointerEvents = "none";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    } finally {
      document.body.removeChild(ta);
    }
    return ok;
  }

  let homePromptCopyTimer = null;
  function bindHomeEvents(stage) {
    window.MoserGuide?.preload?.();

    const copyBtn = stage.querySelector("#home-copy-ai-prompt");
    if (!copyBtn) return;

    copyBtn.addEventListener("click", async () => {
      const promptText = window.MoserGuide?.getAiRecipePrompt?.() || "";
      if (!promptText) {
        showAppToast("Could not load AI Recipe prompt.");
        return;
      }

      const copied = await copyTextToClipboard(promptText);
      const labelEl = copyBtn.querySelector(".home-copy-prompt-btn__label");
      if (copied) {
        copyBtn.classList.add("is-copied");
        if (labelEl) labelEl.textContent = "Copied!";
        showAppToast("AI Recipe-to-JSON prompt copied!");
        clearTimeout(homePromptCopyTimer);
        homePromptCopyTimer = setTimeout(() => {
          copyBtn.classList.remove("is-copied");
          if (labelEl) labelEl.textContent = "Copy AI Recipe Prompt";
        }, 1800);
      } else {
        showAppToast("Copy failed — open App Guide & README to copy manually.");
      }
    });
  }

  /* ------------------------------------------------------------------------
     Weekly Family Menu (#menu)
     ------------------------------------------------------------------------ */

  function getRecipeTags(recipe) {
    return Array.isArray(recipe.tags) ? recipe.tags : [];
  }

  function sortTagsByMasterOrder(tags) {
    const unique = [...new Set((tags || []).filter(Boolean))];
    const order = new Map();
    (state.masterTags || []).forEach((t, idx) => {
      if (!order.has(t)) order.set(t, idx);
    });
    return unique.sort((a, b) => {
      const ia = order.has(a) ? order.get(a) : Number.POSITIVE_INFINITY;
      const ib = order.has(b) ? order.get(b) : Number.POSITIVE_INFINITY;
      if (ia !== ib) return ia - ib;
      return String(a).localeCompare(String(b), undefined, { sensitivity: "base" });
    });
  }

  function getRecipeAllIngredients(recipe) {
    if (Array.isArray(recipe.ingredientGroups)) {
      return recipe.ingredientGroups.flatMap((g) => g.items || []);
    }
    return Array.isArray(recipe.ingredients) ? recipe.ingredients : [];
  }

  function formatMetaTime(meta) {
    if (!meta) return "";
    if (meta.prepTime && meta.cookTime) return `${meta.prepTime} + ${meta.cookTime}`;
    return meta.cookTime || meta.prepTime || meta.yield || "";
  }

  function renderMenuView() {
    const allRecipes = state.recipes;
    const menuRecipes = allRecipes.filter((r) => r.showOnMenu !== false);
    const pickedRecipes = menuRecipes.filter((r) => state.weeklyPicks.has(r.id));
    const favMenuCount = menuRecipes.filter((r) => r.favorite).length;
    const hasBasics = menuRecipes.some((r) => r.menuOnly);
    const PICKED_CAT = "__picked__";
    const FAVORITES_CAT = "__favorites__";
    const availableTags = [
      "All",
      PICKED_CAT,
      FAVORITES_CAT,
      ...(hasBasics ? ["Quick & Basics"] : []),
      ...sortTagsByMasterOrder(menuRecipes.flatMap((r) => getRecipeTags(r))),
    ];
    if (!availableTags.includes(state.menuCategory)) state.menuCategory = "All";

    const filtered = menuRecipes.filter((r) => {
      if (state.menuCategory === "All") return true;
      if (state.menuCategory === PICKED_CAT) return state.weeklyPicks.has(r.id);
      if (state.menuCategory === FAVORITES_CAT) return Boolean(r.favorite);
      if (state.menuCategory === "Quick & Basics") return Boolean(r.menuOnly);
      return getRecipeTags(r).includes(state.menuCategory);
    });

    return `
      <header class="page-head page-head--row">
        <div>
          <h1 class="page-title">Menu</h1>
          <p class="page-subtitle">Tap any meal to pick it for this week and build an ingredient list. Only recipes with <em>Show on Menu</em> enabled appear here.</p>
        </div>
        <div class="header-btn-group">
          ${
            canEdit()
              ? `<a class="btn" href="#recipe-new?menuOnly=1">+ Add Basic</a>`
              : ""
          }
          ${
            pickedRecipes.length
              ? `<button type="button" class="btn btn--primary" id="jump-to-picks-top">
                   Picks &amp; List (${pickedRecipes.length}) ↓
                 </button>`
              : ""
          }
        </div>
      </header>

      <div class="toolbar">
        <div class="pill-bar pill-bar--scroll" role="group" aria-label="Filter menu by tag">
          ${availableTags
            .map((tag) => {
              const label =
                tag === PICKED_CAT
                  ? pickedRecipes.length
                    ? `Picked (${pickedRecipes.length})`
                    : "Picked"
                  : tag === FAVORITES_CAT
                  ? favMenuCount
                    ? `♥ Favorites (${favMenuCount})`
                    : "♥ Favorites"
                  : tag;
              const extraClass = tag === FAVORITES_CAT ? " pill--fav" : "";
              return `
            <button type="button" class="pill${extraClass} ${state.menuCategory === tag ? "is-active" : ""}" data-menu-cat="${escapeHtml(tag)}">
              ${escapeHtml(label)}
            </button>`;
            })
            .join("")}
        </div>
      </div>

      <div class="menu-grid">
        ${
          filtered.length
            ? filtered
                .map((r) => {
                  const picked = state.weeklyPicks.has(r.id);
                  const isBasic = Boolean(r.menuOnly);
                  const timeLabel = formatMetaTime(r.meta);
                  const primaryTag = getRecipeTags(r)[0] || (isBasic ? "Quick Basic" : "Recipe");
                  const mediaHtml = window.MoserDishIcons
                    ? window.MoserDishIcons.renderMenuMedia(r)
                    : r.imageUrl
                    ? `<img class="menu-card__art" src="${escapeHtml(r.imageUrl)}" alt="${escapeHtml(r.title)}" style="object-fit:cover;" />`
                    : renderDishArtwork(r);
                  const trailingAction = isBasic
                    ? canEdit()
                      ? `<a class="menu-card__view-link" href="#recipe-edit/${encodeURIComponent(r.id)}">Edit</a>`
                      : ""
                    : `<a class="menu-card__view-link" href="#recipe/${encodeURIComponent(r.id)}">Recipe →</a>`;
                  return `
                    <article class="menu-card ${picked ? "is-picked" : ""}" data-menu-card="${escapeHtml(r.id)}">
                      <div class="menu-card__media">
                        ${mediaHtml}
                        <span class="menu-card__stamp" aria-hidden="${!picked}">✓ On This Week's Menu</span>
                      </div>
                      <div class="menu-card__body">
                        <div class="menu-card__top-meta">
                          <span class="tag">${escapeHtml(primaryTag)}</span>
                          ${timeLabel ? `<span>${escapeHtml(timeLabel)}</span>` : ""}
                        </div>
                        <h2 class="menu-card__title">${escapeHtml(r.title)}</h2>
                        <div class="menu-card__actions">
                          <button
                            type="button"
                            class="pick-btn"
                            data-pick-recipe="${escapeHtml(r.id)}"
                            aria-pressed="${picked}"
                          >
                            ${picked ? "✓ Picked!" : "+ Pick This Meal"}
                          </button>
                          ${trailingAction}
                        </div>
                      </div>
                    </article>`;
                })
                .join("")
            : `<p class="empty-state" style="grid-column:1/-1;">${
                state.menuCategory === PICKED_CAT
                  ? "No meals picked for this week yet — switch to All and tap any meal to pick it."
                  : "No meals match this filter."
              }</p>`
        }
      </div>

      ${
        pickedRecipes.length
          ? `
        <div class="menu-tray menu-tray--slim" id="menu-tray">
          <span class="menu-tray__count">
            <span class="menu-tray__dot" aria-hidden="true">✓</span>
            <strong>${pickedRecipes.length}</strong> ${pickedRecipes.length === 1 ? "meal" : "meals"} picked
          </span>
          <button type="button" class="btn btn--primary btn--sm" id="jump-to-picks">
            View Picks &amp; List ↓
          </button>
        </div>

        <section class="menu-picks-panel" id="menu-picks-panel" aria-labelledby="menu-picks-heading">
          <div class="menu-picks-panel__head">
            <h2 id="menu-picks-heading" class="eink-card__title" style="margin:0;">
              This Week's Picks (${pickedRecipes.length})
            </h2>
            <div class="header-btn-group">
              <button type="button" class="btn btn--ghost btn--sm" id="clear-picks">Clear</button>
              <button type="button" class="btn btn--primary btn--sm" id="toggle-grocery-tray">
                ${state.showGroceryList ? "Hide Ingredients" : "Ingredient List"}
              </button>
            </div>
          </div>
          <div class="menu-picks-chips">
            ${pickedRecipes
              .map((r) => {
                const label = r.menuOnly
                  ? `<span>${escapeHtml(r.title)}</span>`
                  : `<a class="menu-pick-chip__link" href="#recipe/${encodeURIComponent(r.id)}">${escapeHtml(r.title)}</a>`;
                return `
                  <span class="menu-pick-chip">
                    ${label}
                    <button type="button" class="menu-pick-chip__remove" data-unpick-recipe="${escapeHtml(r.id)}" aria-label="Remove ${escapeHtml(r.title)}" title="Remove">×</button>
                  </span>`;
              })
              .join("")}
          </div>
        </section>`
          : ""
      }

      ${state.showGroceryList && pickedRecipes.length ? renderWeeklyGroceryPanel(pickedRecipes) : ""}
    `;
  }

  function renderWeeklyGroceryPanel(pickedRecipes) {
    return `
      <section class="grocery-panel" id="grocery-panel" aria-labelledby="grocery-heading">
        <div class="grocery-panel__head">
          <div>
            <p class="section-label" style="margin-bottom: 0.25rem;">Generated From ${pickedRecipes.length} Picked Meal${pickedRecipes.length === 1 ? "" : "s"}${canEdit() ? " · Synced with Firebase" : ""}</p>
            <h2 id="grocery-heading" class="eink-card__title" style="margin:0;">Ingredient List</h2>
          </div>
          <div class="header-btn-group">
            ${
              canEdit()
                ? `<button type="button" class="btn btn--primary btn--sm" id="send-grocery-to-list">Send to Grocery</button>`
                : ""
            }
            <button type="button" class="btn btn--sm" id="copy-grocery">Copy List</button>
            <button type="button" class="btn btn--ghost btn--sm" id="close-grocery">Close</button>
          </div>
        </div>

        ${pickedRecipes
          .map((r) => {
            const items = getRecipeAllIngredients(r);
            return `
          <div class="grocery-group">
            <h3 class="grocery-group__title">${escapeHtml(r.title)}</h3>
            <ul class="check-list">
              ${items
                .map((ing, i) => {
                  const key = `grocery:${r.id}:${i}`;
                  const checked = state.checkedGroceryKeys.has(key);
                  return `
                    <li class="check-list__item ${checked ? "is-checked" : ""}" data-grocery-key="${key}" role="checkbox" aria-checked="${checked}" tabindex="0">
                      <span class="check-box" aria-hidden="true">✓</span>
                      <span class="check-list__text">${renderMentionText(ing)}</span>
                    </li>`;
                })
                .join("")}
            </ul>
          </div>`;
          })
          .join("")}
      </section>
    `;
  }

  function revealActiveScrollPill(stage) {
    stage.querySelectorAll(".pill-bar--scroll").forEach((bar) => {
      if (bar.scrollWidth <= bar.clientWidth + 2) return;
      const active = bar.querySelector(".pill.is-active");
      if (!active) return;
      const targetLeft = active.offsetLeft - Math.max(0, (bar.clientWidth - active.offsetWidth) / 2);
      bar.scrollLeft = Math.max(0, Math.min(targetLeft, bar.scrollWidth - bar.clientWidth));
    });
  }

  function bindMenuEvents(stage) {
    revealActiveScrollPill(stage);

    stage.querySelectorAll("[data-menu-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.menuCategory = btn.dataset.menuCat;
        render();
      });
    });

    stage.querySelectorAll("[data-pick-recipe]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.pickRecipe;
        const wasPicked = state.weeklyPicks.has(id);

        if (wasPicked) {
          state.weeklyPicks.delete(id);
          if (state.weeklyPicks.size === 0) state.showGroceryList = false;
        } else {
          state.weeklyPicks.add(id);
          spawnPickBurst(btn);
        }

        saveWeeklyPicks();
        render();

        if (!wasPicked) {
          const card = document.querySelector(`[data-menu-card="${CSS.escape(id)}"]`);
          if (card) {
            card.classList.add("just-picked");
            card.addEventListener("animationend", () => card.classList.remove("just-picked"), { once: true });
          }
          const tray = document.getElementById("menu-tray");
          if (tray) {
            tray.classList.add("is-bumping");
            tray.addEventListener("animationend", () => tray.classList.remove("is-bumping"), { once: true });
          }
        }
      });
    });

    const jumpToPicks = () => {
      state.showGroceryList = true;
      render();
      const target = document.getElementById("menu-picks-panel") || document.getElementById("grocery-panel");
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const toggleGrocery = () => {
      state.showGroceryList = !state.showGroceryList;
      render();
      if (state.showGroceryList) {
        const panel = document.getElementById("grocery-panel");
        if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };

    stage.querySelector("#jump-to-picks")?.addEventListener("click", jumpToPicks);
    stage.querySelector("#jump-to-picks-top")?.addEventListener("click", jumpToPicks);
    stage.querySelector("#toggle-grocery-tray")?.addEventListener("click", toggleGrocery);
    stage.querySelector("#close-grocery")?.addEventListener("click", () => {
      state.showGroceryList = false;
      render();
    });

    stage.querySelectorAll("[data-unpick-recipe]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.unpickRecipe;
        state.weeklyPicks.delete(id);
        if (state.weeklyPicks.size === 0) state.showGroceryList = false;
        saveWeeklyPicks();
        render();
      });
    });

    stage.querySelector("#clear-picks")?.addEventListener("click", () => {
      const count = state.weeklyPicks.size;
      const label = count === 1 ? "1 picked meal" : `all ${count} picked meals`;
      if (!window.confirm(`Clear ${label} and checked grocery items for this week?`)) {
        return;
      }
      state.weeklyPicks.clear();
      state.checkedGroceryKeys.clear();
      state.showGroceryList = false;
      saveWeeklyPicks();
      render();
    });

    stage.querySelector("#send-grocery-to-list")?.addEventListener("click", async () => {
      const picked = state.recipes.filter((r) => state.weeklyPicks.has(r.id));
      const entries = [];
      picked.forEach((r) => {
        getRecipeAllIngredients(r).forEach((ing, i) => {
          const done = state.checkedGroceryKeys.has(`grocery:${r.id}:${i}`);
          if (!done) {
            const clean = plainMentionText(ing).trim();
            if (clean) entries.push({ text: clean, source: r.title });
          }
        });
      });
      if (!entries.length) {
        showAppToast("All Menu ingredients are already checked off");
        return;
      }
      await addEntriesToHouseholdList(entries, { listId: "grocery" });
    });

    stage.querySelector("#copy-grocery")?.addEventListener("click", async () => {
      const picked = state.recipes.filter((r) => state.weeklyPicks.has(r.id));
      const lines = [];
      picked.forEach((r) => {
        lines.push(`${r.title}:`);
        getRecipeAllIngredients(r).forEach((ing, i) => {
          const done = state.checkedGroceryKeys.has(`grocery:${r.id}:${i}`);
          if (!done) lines.push(`- ${plainMentionText(ing)}`);
        });
        lines.push("");
      });
      try {
        await navigator.clipboard.writeText(lines.join("\n").trim());
        const b = stage.querySelector("#copy-grocery");
        b.textContent = "Copied!";
        setTimeout(() => (b.textContent = "Copy List"), 1800);
      } catch {
        alert(lines.join("\n"));
      }
    });

    // Synced grocery check-offs
    const toggleGroceryItem = (el) => {
      const key = el.dataset.groceryKey;
      if (!key) return;
      if (state.checkedGroceryKeys.has(key)) state.checkedGroceryKeys.delete(key);
      else state.checkedGroceryKeys.add(key);
      const checked = state.checkedGroceryKeys.has(key);
      el.classList.toggle("is-checked", checked);
      el.setAttribute("aria-checked", String(checked));
      saveWeeklyPicks();
    };

    stage.querySelectorAll("[data-grocery-key]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("a.recipe-mention-link, button.pantry-mention-link")) return;
        toggleGroceryItem(el);
      });
      el.addEventListener("keydown", (e) => {
        if (e.target.closest("a.recipe-mention-link, button.pantry-mention-link")) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleGroceryItem(el);
        }
      });
    });

    bindCheckableItems(stage);
  }

  /* ------------------------------------------------------------------------
     Recipes Index & Cooking View (#recipes, #recipe/:id)
     ------------------------------------------------------------------------ */

  function renderRecipesView() {
    const allRecipes = state.recipes;
    const fullRecipes = allRecipes.filter((r) => !r.menuOnly);
    const menuRecipes = allRecipes.filter((r) => r.showOnMenu !== false);
    const basicRecipes = allRecipes.filter((r) => r.menuOnly);

    const fullCount = fullRecipes.length;
    const menuCount = menuRecipes.length;
    const basicsCount = basicRecipes.length;

    if (basicsCount === 0 && state.recipeScope === "basics") state.recipeScope = "recipes";
    const scope = state.recipeScope === "menu" || state.recipeScope === "basics" ? state.recipeScope : "recipes";
    const scopeRecipes = scope === "menu" ? menuRecipes : scope === "basics" ? basicRecipes : fullRecipes;
    const scopeLabel = scope === "menu" ? "Menu" : scope === "basics" ? "Basics" : "Recipes";

    const favInScopeCount = scopeRecipes.filter((r) => r.favorite).length;

    const sourceCounts = {};
    let noSourceCount = 0;
    scopeRecipes.forEach((r) => {
      const src = String(r.meta?.sourceName || "").trim();
      if (src) sourceCounts[src] = (sourceCounts[src] || 0) + 1;
      else noSourceCount += 1;
    });
    const sortedSources = Object.keys(sourceCounts).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" })
    );
    const hasAnySources = sortedSources.length > 0;
    if (
      state.recipeSource !== "All" &&
      state.recipeSource !== "__none__" &&
      !sourceCounts[state.recipeSource]
    ) {
      state.recipeSource = "All";
    }
    if (state.recipeSource === "__none__" && (!hasAnySources || noSourceCount === 0)) {
      state.recipeSource = "All";
    }

    const allTags = ["All", ...sortTagsByMasterOrder(scopeRecipes.flatMap((r) => getRecipeTags(r)))];
    if (!allTags.includes(state.recipeCategory)) state.recipeCategory = "All";
    const q = state.recipeSearch.trim().toLowerCase();

    const filtered = scopeRecipes
      .filter((r) => {
        const tags = getRecipeTags(r);
        const src = String(r.meta?.sourceName || "").trim();
        const favOk = !state.recipeFavoritesOnly || Boolean(r.favorite);
        const sourceOk =
          state.recipeSource === "All" ||
          (state.recipeSource === "__none__" ? !src : src === state.recipeSource);
        const tagOk = state.recipeCategory === "All" || tags.includes(state.recipeCategory);
        const searchOk =
          !q ||
          r.title.toLowerCase().includes(q) ||
          (r.subtitle || "").toLowerCase().includes(q) ||
          src.toLowerCase().includes(q) ||
          tags.some((t) => t.toLowerCase().includes(q));
        return favOk && sourceOk && tagOk && searchOk;
      })
      .sort((a, b) => {
        const nameCmp = (a.title || "").localeCompare(b.title || "", undefined, { sensitivity: "base" });
        const createdA = a.createdAt || "";
        const createdB = b.createdAt || "";
        const updatedA = a.updatedAt || createdA;
        const updatedB = b.updatedAt || createdB;

        switch (state.recipeSort) {
          case "name-desc":
            return -nameCmp;
          case "date-desc":
            return createdB.localeCompare(createdA) || nameCmp;
          case "date-asc":
            return createdA.localeCompare(createdB) || nameCmp;
          case "updated-desc":
            return updatedB.localeCompare(updatedA) || nameCmp;
          default:
            return nameCmp;
        }
      });

    const activeChips = [];
    if (scope !== "recipes") activeChips.push({ key: "scope", label: scopeLabel });
    if (state.recipeFavoritesOnly) activeChips.push({ key: "favorites", label: "♥ Favorites" });
    if (state.recipeSource !== "All") {
      activeChips.push({
        key: "source",
        label: state.recipeSource === "__none__" ? "Source: None" : `Source: ${state.recipeSource}`,
      });
    }
    if (state.recipeCategory !== "All") activeChips.push({ key: "category", label: state.recipeCategory });
    if (q) activeChips.push({ key: "search", label: `"${state.recipeSearch.trim()}"` });

    const rows = filtered.length
      ? filtered
          .map((r) => {
            const tags = getRecipeTags(r);
            const timeLabel = formatMetaTime(r.meta);
            const sourceName = String(r.meta?.sourceName || "").trim();
            const isFav = Boolean(r.favorite);
            const isBasic = Boolean(r.menuOnly);
            const rowHref = isBasic && canEdit() ? `#recipe-edit/${encodeURIComponent(r.id)}` : `#recipe/${encodeURIComponent(r.id)}`;
            const blurb = isBasic ? "" : r.subtitle || "";
            const favHtml = canEdit()
              ? `<button type="button" class="icon-action-btn fav-btn ${isFav ? "is-fav" : ""}" data-fav-toggle="${escapeHtml(r.id)}" aria-pressed="${isFav}" aria-label="${isFav ? "Remove from favorites" : "Mark as favorite"}" title="${isFav ? "Remove from favorites" : "Mark as favorite"}">${renderHeartSvg(isFav)}</button>`
              : isFav
              ? `<span class="fav-indicator" title="Favorite" aria-label="Favorite">${renderHeartSvg(true)}</span>`
              : "";
            const bylineParts = [];
            if (sourceName) bylineParts.push(`<span class="recipe-row__source">${escapeHtml(sourceName)}</span>`);
            if (timeLabel) bylineParts.push(`<span class="recipe-row__time">${escapeHtml(timeLabel)}</span>`);
            return `
          <li class="recipe-row">
            <div class="recipe-row__inner">
              <a class="recipe-row__link" href="${rowHref}">
                <div class="recipe-row__main">
                  <div class="recipe-row__title">${escapeHtml(r.title)}</div>
                  ${blurb ? `<p class="recipe-row__blurb">${escapeHtml(blurb)}</p>` : ""}
                </div>
                <div class="recipe-row__meta">
                  ${
                    isBasic || tags.length
                      ? `<span class="tag-row">
                           ${isBasic ? `<span class="tag">Menu Only</span>` : ""}
                           ${tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}
                         </span>`
                      : ""
                  }
                  ${
                    bylineParts.length
                      ? `<span class="recipe-row__byline">${bylineParts.join(`<span class="recipe-row__sep" aria-hidden="true">·</span>`)}</span>`
                      : ""
                  }
                </div>
              </a>
              ${favHtml}
            </div>
          </li>`;
          })
          .join("")
      : `<li class="empty-state">
          ${
            allRecipes.length === 0 && isLive()
              ? "Connected to Firebase! Your recipe book is empty and ready for your recipes."
              : `<div>No ${scope === "basics" ? "basics" : "recipes"} match the current filters.</div>
                 ${activeChips.length ? `<div style="margin-top:0.75rem;"><button type="button" class="btn btn--sm" data-clear-all-filters>Clear Filters</button></div>` : ""}`
          }
        </li>`;

    return `
      <header class="page-head page-head--row">
        <div>
          <h1 class="page-title">Recipes</h1>
          <p class="page-subtitle">${isLive() ? `${fullCount} recipe${fullCount === 1 ? "" : "s"} in the household collection${basicsCount ? ` (${basicsCount} menu-only basic${basicsCount === 1 ? "" : "s"})` : ""}.` : "Sample entries — connecting to Firebase."}</p>
        </div>
        ${
          canEdit()
            ? `<a class="btn btn--primary" href="#recipe-new">+ Add Recipe</a>`
            : ""
        }
      </header>

      <div class="toolbar toolbar--recipes">
        <div class="toolbar__top">
          <input
            type="search"
            id="recipe-search"
            class="search-input"
            placeholder="Search recipes, tags, or sources…"
            value="${escapeHtml(state.recipeSearch)}"
            aria-label="Search recipes"
          />
          <div class="toolbar__selects">
            ${
              hasAnySources
                ? `<select id="recipe-source" class="sort-select" aria-label="Filter by source">
                     <option value="All" ${state.recipeSource === "All" ? "selected" : ""}>All Sources</option>
                     ${sortedSources
                       .map(
                         (src) =>
                           `<option value="${escapeHtml(src)}" ${state.recipeSource === src ? "selected" : ""}>${escapeHtml(src)} (${sourceCounts[src]})</option>`
                       )
                       .join("")}
                     ${
                       noSourceCount > 0
                         ? `<option value="__none__" ${state.recipeSource === "__none__" ? "selected" : ""}>No Source (${noSourceCount})</option>`
                         : ""
                     }
                   </select>`
                : ""
            }
            <select id="recipe-sort" class="sort-select" aria-label="Sort recipes">
              <option value="name-asc" ${state.recipeSort === "name-asc" ? "selected" : ""}>Sort: Name (A–Z)</option>
              <option value="name-desc" ${state.recipeSort === "name-desc" ? "selected" : ""}>Sort: Name (Z–A)</option>
              <option value="date-desc" ${state.recipeSort === "date-desc" ? "selected" : ""}>Sort: Newest Added</option>
              <option value="date-asc" ${state.recipeSort === "date-asc" ? "selected" : ""}>Sort: Oldest Added</option>
              <option value="updated-desc" ${state.recipeSort === "updated-desc" ? "selected" : ""}>Sort: Recently Updated</option>
            </select>
          </div>
        </div>

        <div class="toolbar__quick-row">
          <div class="scope-seg" role="group" aria-label="Recipe collection">
            <button type="button" class="scope-seg__btn ${scope === "recipes" ? "is-active" : ""}" data-recipe-scope="recipes" aria-pressed="${scope === "recipes"}">
              Recipes <span class="scope-seg__count">${fullCount}</span>
            </button>
            <button type="button" class="scope-seg__btn ${scope === "menu" ? "is-active" : ""}" data-recipe-scope="menu" aria-pressed="${scope === "menu"}">
              Menu <span class="scope-seg__count">${menuCount}</span>
            </button>
            ${
              basicsCount > 0
                ? `<button type="button" class="scope-seg__btn ${scope === "basics" ? "is-active" : ""}" data-recipe-scope="basics" aria-pressed="${scope === "basics"}">
                     Basics <span class="scope-seg__count">${basicsCount}</span>
                   </button>`
                : ""
            }
          </div>
          <button type="button" class="pill pill--fav ${state.recipeFavoritesOnly ? "is-active" : ""}" id="toggle-fav-filter" aria-pressed="${Boolean(state.recipeFavoritesOnly)}">
            ♥ Favorites${favInScopeCount ? ` (${favInScopeCount})` : ""}
          </button>
        </div>

        ${
          allTags.length > 1
            ? `<div class="pill-bar pill-bar--scroll" role="group" aria-label="Filter by tag">
                 ${allTags
                   .map(
                     (tag) => `
                   <button type="button" class="pill ${state.recipeCategory === tag ? "is-active" : ""}" data-cat="${escapeHtml(tag)}">
                     ${escapeHtml(tag)}
                   </button>`
                   )
                   .join("")}
               </div>`
            : ""
        }
      </div>

      ${
        activeChips.length
          ? `<div class="filter-summary" aria-live="polite">
               <span class="filter-summary__count">Showing ${filtered.length} of ${scopeRecipes.length}</span>
               <div class="filter-summary__chips">
                 ${activeChips
                   .map(
                     (c) => `
                   <button type="button" class="filter-chip" data-clear-filter="${escapeHtml(c.key)}" title="Remove filter">
                     <span>${escapeHtml(c.label)}</span>
                     <span class="filter-chip__x" aria-hidden="true">×</span>
                   </button>`
                   )
                   .join("")}
                 <button type="button" class="filter-summary__clear" data-clear-all-filters>Clear all</button>
               </div>
             </div>`
          : ""
      }

      <ul class="recipe-index">${rows}</ul>
    `;
  }

  function bindRecipesEvents(stage) {
    revealActiveScrollPill(stage);

    const search = stage.querySelector("#recipe-search");
    if (search) {
      search.addEventListener("input", (e) => {
        state.recipeSearch = e.target.value;
        saveScrollForRoute("recipes", 0);
        render();
        const nextInput = document.getElementById("recipe-search");
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
        }
      });
    }

    stage.querySelector("#recipe-source")?.addEventListener("change", (e) => {
      state.recipeSource = e.target.value;
      saveScrollForRoute("recipes", 0);
      render();
    });

    stage.querySelector("#recipe-sort")?.addEventListener("change", (e) => {
      state.recipeSort = e.target.value;
      saveScrollForRoute("recipes", 0);
      render();
    });

    stage.querySelectorAll("[data-recipe-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.recipeScope;
        if (state.recipeScope === next) return;
        state.recipeScope = next;
        saveScrollForRoute("recipes", 0);
        render();
      });
    });

    stage.querySelector("#toggle-fav-filter")?.addEventListener("click", () => {
      state.recipeFavoritesOnly = !state.recipeFavoritesOnly;
      saveScrollForRoute("recipes", 0);
      render();
    });

    stage.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.recipeCategory = btn.dataset.cat;
        saveScrollForRoute("recipes", 0);
        render();
      });
    });

    stage.querySelectorAll("[data-clear-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.clearFilter;
        if (key === "scope") state.recipeScope = "recipes";
        else if (key === "favorites") state.recipeFavoritesOnly = false;
        else if (key === "source") state.recipeSource = "All";
        else if (key === "category") state.recipeCategory = "All";
        else if (key === "search") state.recipeSearch = "";
        saveScrollForRoute("recipes", 0);
        render();
      });
    });

    stage.querySelectorAll("[data-clear-all-filters]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.recipeScope = "recipes";
        state.recipeFavoritesOnly = false;
        state.recipeSource = "All";
        state.recipeCategory = "All";
        state.recipeSearch = "";
        saveScrollForRoute("recipes", 0);
        render();
      });
    });

    stage.querySelectorAll("[data-fav-toggle]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleRecipeFavorite(btn.dataset.favToggle);
      });
    });
  }

  function getLocalTodayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatLogDate(isoDate) {
    if (!isoDate) return "Undated";
    const parsed = new Date(`${isoDate}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    return parsed.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function renderCookLogSection(recipe) {
    const logs = Array.isArray(recipe.cookLog) ? recipe.cookLog : [];
    const editable = canEdit();
    if (!logs.length && !editable) return "";

    const lastDateLabel = logs.length && logs[0].date ? ` · Last cooked ${formatLogDate(logs[0].date)}` : "";

    return `
      <details class="cook-log" id="cook-log-details" ${logs.length > 0 ? "open" : ""}>
        <summary class="cook-log__summary">
          <div class="cook-log__summary-left">
            <span class="cook-log__title">Cook Log</span>
            <span class="tag">${logs.length}</span>
            ${lastDateLabel ? `<span class="cook-log__last">${escapeHtml(lastDateLabel)}</span>` : ""}
          </div>
        </summary>

        <div class="cook-log__body">
          ${
            editable
              ? `
            <div class="cook-log__toolbar">
              <button type="button" class="btn btn--sm" id="cook-log-add-btn">+ Log a Cook</button>
            </div>
            <form class="cook-log__form" id="cook-log-form" hidden>
              <input type="hidden" id="cook-log-edit-id" value="" />
              <div class="cook-log__form-row">
                <label class="field-label" style="max-width:190px;">
                  <span>Date</span>
                  <input type="date" id="cook-log-date" class="field-input field-input--sm" value="${escapeHtml(getLocalTodayIso())}" required />
                </label>
              </div>
              <label class="field-label">
                <span>What did you tweak, swap, or notice? <span class="field-opt">(type <code>@</code> for a recipe or <code>#</code> for pantry)</span></span>
                <textarea id="cook-log-notes" class="field-textarea" rows="3" data-mention-enabled placeholder="e.g. Swapped brown sugar for 1/2 cup maple syrup; used #Taco Seasoning…" required></textarea>
              </label>
              <div class="cook-log__form-actions">
                <button type="submit" class="btn btn--primary btn--sm" id="cook-log-save-btn">Save Entry</button>
                <button type="button" class="btn btn--ghost btn--sm" id="cook-log-cancel-btn">Cancel</button>
              </div>
            </form>`
              : ""
          }

          ${
            logs.length
              ? `<ol class="cook-log__list">
                  ${logs
                    .map(
                      (entry) => `
                    <li class="cook-log__entry" data-log-id="${escapeHtml(entry.id)}">
                      <div class="cook-log__entry-head">
                        <time class="cook-log__date" datetime="${escapeHtml(entry.date)}">${escapeHtml(formatLogDate(entry.date))}</time>
                        ${
                          editable
                            ? `<div class="cook-log__entry-actions">
                                 <button type="button" class="btn btn--ghost btn--sm" data-log-edit="${escapeHtml(entry.id)}">Edit</button>
                                 <button type="button" class="btn btn--ghost btn--sm" data-log-delete="${escapeHtml(entry.id)}">Delete</button>
                               </div>`
                            : ""
                        }
                      </div>
                      <p class="cook-log__notes">${renderMentionText(entry.notes, { preserveNewlines: true })}</p>
                    </li>`
                    )
                    .join("")}
                </ol>`
              : `<p class="cook-log__empty">No cooks logged yet — use <strong>+ Log a Cook</strong> to track swaps, tweaks, and results over time.</p>`
          }
        </div>
      </details>
    `;
  }

  function renderRecipeDetailView(recipeId) {
    const recipes = state.recipes;
    const recipe = recipes.find((r) => r.id === recipeId) || recipes[0];
    if (!recipe) return `<p class="empty-state">Recipe not found.</p>`;

    const tags = getRecipeTags(recipe);
    const meta = recipe.meta || {};
    const metaItems = [
      meta.prepTime ? `<span><strong>Prep:</strong> ${escapeHtml(meta.prepTime)}</span>` : "",
      meta.cookTime ? `<span><strong>Cook:</strong> ${escapeHtml(meta.cookTime)}</span>` : "",
      meta.yield ? `<span><strong>Yield:</strong> ${escapeHtml(meta.yield)}</span>` : "",
      meta.sourceUrl
        ? `<span><strong>Source:</strong> <a href="${escapeHtml(meta.sourceUrl)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">${escapeHtml(meta.sourceName || "Link")}</a></span>`
        : meta.sourceName
        ? `<span><strong>Source:</strong> ${escapeHtml(meta.sourceName)}</span>`
        : "",
    ].filter(Boolean);

    const ingGroups = Array.isArray(recipe.ingredientGroups) ? recipe.ingredientGroups : [];
    const instGroups = Array.isArray(recipe.instructionGroups) ? recipe.instructionGroups : [];
    const notesText = (recipe.notes || "").trim();
    const wakeSupported = "wakeLock" in navigator;

    return `
      <div class="recipe-top-bar">
        <a class="back-link" href="#recipes">← Back to Recipes</a>
        <div class="recipe-top-actions">
          ${
            wakeSupported
              ? `<button type="button" id="wake-lock-btn" class="btn btn--sm wake-btn ${wakeLockSentinel ? "is-active" : ""}" aria-pressed="${Boolean(wakeLockSentinel)}">
                   ${wakeLockSentinel ? "Screen Awake: On" : "Keep Screen Awake"}
                 </button>`
              : ""
          }
          ${
            recipe.framework?.type === "sourdough"
              ? `<a class="btn btn--primary btn--sm" href="#framework/${encodeURIComponent(recipe.framework.type)}?recipe=${encodeURIComponent(recipe.id)}">Open in Calculator →</a>`
              : ""
          }
          ${
            canEdit()
              ? `<a class="btn btn--sm" href="#recipe-edit/${encodeURIComponent(recipe.id)}">Edit</a>`
              : ""
          }
        </div>
      </div>

      ${(() => {
        const heroImg = window.MoserDishIcons?.getMenuImageUrl(recipe) || recipe.imageUrl;
        return heroImg
          ? `<div class="recipe-hero-photo"><img src="${escapeHtml(heroImg)}" alt="${escapeHtml(recipe.title)}" /></div>`
          : "";
      })()}

      <header class="page-head">
        <div class="recipe-title-row">
          <h1 class="page-title">${escapeHtml(recipe.title)}</h1>
          <div class="recipe-title-actions">
            ${
              canEdit()
                ? `<button type="button" class="icon-action-btn fav-btn ${recipe.favorite ? "is-fav" : ""}" data-fav-toggle="${escapeHtml(recipe.id)}" aria-pressed="${Boolean(recipe.favorite)}" aria-label="${recipe.favorite ? "Remove from favorites" : "Mark as favorite"}" title="${recipe.favorite ? "Remove from favorites" : "Mark as favorite"}">${renderHeartSvg(Boolean(recipe.favorite))}</button>`
                : recipe.favorite
                ? `<span class="fav-indicator" title="Favorite" aria-label="Favorite">${renderHeartSvg(true)}</span>`
                : ""
            }
            <button type="button" class="icon-action-btn share-btn" id="recipe-share-btn" data-share-id="${escapeHtml(recipe.id)}" data-share-title="${escapeHtml(recipe.title)}" aria-label="Share recipe link" title="Share recipe link">${renderShareSvg()}</button>
            <span class="share-feedback" id="recipe-share-feedback" role="status" aria-live="polite" hidden>Copied!</span>
          </div>
        </div>
        ${recipe.subtitle ? `<p class="page-subtitle">${escapeHtml(recipe.subtitle)}</p>` : ""}
        ${(() => {
          const linkedPantryItems = state.pantry.filter((p) => p.recipeId === recipe.id);
          const pantryChips = linkedPantryItems
            .map((p) => {
              const st = window.MoserMentions ? window.MoserMentions.getPantryStockState(p) : p.status || "ok";
              const stLabel = window.MoserMentions ? window.MoserMentions.formatPantryStockLabel(p) : p.status || "In Stock";
              const qtyPart = Number(p.qty) > 0 ? ` · ${formatPantryQty(p.qty)}${p.unit ? ` ${p.unit}` : ""}` : "";
              return `<button type="button" class="recipe-pantry-chip is-${escapeHtml(st)}" data-pantry-mention="${escapeHtml(p.id)}" title="Tap to view or update pantry stock">Pantry: ${escapeHtml(p.name)} · ${escapeHtml(stLabel)}${escapeHtml(qtyPart)}</button>`;
            })
            .join("");
          return tags.length || metaItems.length || pantryChips
            ? `<div class="recipe-meta-strip">
                 ${tags.length ? `<span class="tag-row">${tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</span>` : ""}
                 ${pantryChips}
                 ${metaItems.join("")}
               </div>`
            : "";
        })()}
      </header>

      <div class="recipe-layout">
        <section aria-labelledby="ingredients-heading">
          <div class="recipe-section-head">
            <h2 id="ingredients-heading" class="recipe-section-title">Ingredients</h2>
            ${
              canEdit() && getRecipeAllIngredients(recipe).length
                ? `<button type="button" class="btn btn--ghost btn--sm" id="recipe-add-to-list-btn">+ Add to List</button>`
                : ""
            }
          </div>
          ${ingGroups
            .map(
              (group, gi) => `
            <div class="recipe-group">
              ${group.label ? `<h3 class="recipe-group__label">${escapeHtml(group.label)}</h3>` : ""}
              <ul class="check-list">
                ${(group.items || [])
                  .map((ing, i) => {
                    const key = `${recipe.id}:ing:${gi}:${i}`;
                    const checked = state.checkedItems.has(key);
                    return `
                      <li class="check-list__item ${checked ? "is-checked" : ""}" data-check-key="${key}" role="checkbox" aria-checked="${checked}" tabindex="0">
                        <span class="check-box" aria-hidden="true">✓</span>
                        <span class="check-list__text">${renderMentionText(ing)}</span>
                      </li>`;
                  })
                  .join("")}
              </ul>
            </div>`
            )
            .join("")}
        </section>

        <section aria-labelledby="instructions-heading">
          <h2 id="instructions-heading" class="recipe-section-title">Instructions</h2>
          ${instGroups
            .map(
              (group, gi) => `
            <div class="recipe-group">
              ${group.label ? `<h3 class="recipe-group__label">${escapeHtml(group.label)}</h3>` : ""}
              <ol class="step-list">
                ${(group.steps || [])
                  .map((step, i) => {
                    const text = typeof step === "string" ? step : step.text;
                    const substeps = typeof step === "object" && Array.isArray(step.substeps) ? step.substeps : [];
                    const key = `${recipe.id}:step:${gi}:${i}`;
                    const checked = state.checkedItems.has(key);
                    return `
                      <li class="step-item ${checked ? "is-checked" : ""}" data-check-key="${key}" role="checkbox" aria-checked="${checked}" tabindex="0">
                        <div>
                          <span>${renderMentionText(text)}</span>
                          ${
                            substeps.length
                              ? `<ul class="substep-list">${substeps.map((s) => `<li>${renderMentionText(s)}</li>`).join("")}</ul>`
                              : ""
                          }
                        </div>
                      </li>`;
                  })
                  .join("")}
              </ol>
            </div>`
            )
            .join("")}

          ${
            notesText
              ? `<aside class="callout-note">
                   <strong>Notes:</strong> ${renderMentionText(notesText, { preserveNewlines: true })}
                 </aside>`
              : ""
          }
        </section>
      </div>

      ${renderCookLogSection(recipe)}
    `;
  }

  function bindCheckableItems(stage) {
    const toggle = (el) => {
      const key = el.dataset.checkKey;
      if (!key) return;
      if (state.checkedItems.has(key)) {
        state.checkedItems.delete(key);
      } else {
        state.checkedItems.add(key);
      }
      const checked = state.checkedItems.has(key);
      el.classList.toggle("is-checked", checked);
      el.setAttribute("aria-checked", String(checked));
    };

    stage.querySelectorAll("[data-check-key]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("a.recipe-mention-link, button.pantry-mention-link")) return;
        toggle(el);
      });
      el.addEventListener("keydown", (e) => {
        if (e.target.closest("a.recipe-mention-link, button.pantry-mention-link")) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle(el);
        }
      });
    });
  }

  function bindRecipeDetailEvents(stage) {
    bindCheckableItems(stage);
    stage.querySelector("#wake-lock-btn")?.addEventListener("click", () => {
      if (wakeLockSentinel) {
        releaseWakeLock();
      } else {
        requestWakeLock();
      }
    });

    stage.querySelectorAll("[data-fav-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => toggleRecipeFavorite(btn.dataset.favToggle));
    });

    // Feature 22: Add recipe ingredients to list sheet
    stage.querySelector("#recipe-add-to-list-btn")?.addEventListener("click", () => {
      if (state.recipeId) openAddToListModal(state.recipeId);
    });

    const shareBtn = stage.querySelector("#recipe-share-btn");
    const shareFeedback = stage.querySelector("#recipe-share-feedback");
    shareBtn?.addEventListener("click", async () => {
      const id = shareBtn.dataset.shareId || "";
      const title = shareBtn.dataset.shareTitle || "Moser Mix & Make Recipe";
      const base = `${window.location.origin}${window.location.pathname}`;
      const shareUrl = `${base}#recipe/${encodeURIComponent(id)}`;

      if (navigator.share) {
        try {
          await navigator.share({ title, url: shareUrl });
          return;
        } catch (err) {
          if (err && err.name === "AbortError") return;
        }
      }

      try {
        await navigator.clipboard.writeText(shareUrl);
        if (shareFeedback) {
          shareFeedback.textContent = "Link copied!";
          shareFeedback.hidden = false;
          setTimeout(() => (shareFeedback.hidden = true), 1800);
        }
      } catch {
        window.prompt("Copy recipe link:", shareUrl);
      }
    });

    /* --- Cook Log Add / Edit / Delete --- */
    const recipe = state.recipes.find((r) => r.id === state.recipeId);
    if (canEdit() && window.MoserMentions) {
      activeDetailMentions = window.MoserMentions.attachMentionPicker(stage, {
        getRecipes: () => state.recipes,
        getPantry: () => state.pantry,
        excludeRecipeId: recipe?.id || null,
      });
    }
    const logDetails = stage.querySelector("#cook-log-details");
    const logForm = stage.querySelector("#cook-log-form");
    const logAddBtn = stage.querySelector("#cook-log-add-btn");
    const logEditId = stage.querySelector("#cook-log-edit-id");
    const logDateInput = stage.querySelector("#cook-log-date");
    const logNotesInput = stage.querySelector("#cook-log-notes");
    const logSaveBtn = stage.querySelector("#cook-log-save-btn");
    const logCancelBtn = stage.querySelector("#cook-log-cancel-btn");

    const openLogForm = (entry = null) => {
      if (!logForm) return;
      if (logDetails) logDetails.open = true;
      logForm.hidden = false;
      if (logAddBtn) logAddBtn.hidden = true;
      if (logEditId) logEditId.value = entry ? entry.id : "";
      if (logDateInput) logDateInput.value = entry?.date || getLocalTodayIso();
      if (logNotesInput) logNotesInput.value = entry?.notes || "";
      if (logSaveBtn) logSaveBtn.textContent = entry ? "Update Entry" : "Save Entry";
      logNotesInput?.focus();
    };

    const closeLogForm = () => {
      if (!logForm) return;
      logForm.hidden = true;
      if (logAddBtn) logAddBtn.hidden = false;
      if (logEditId) logEditId.value = "";
      if (logNotesInput) logNotesInput.value = "";
    };

    logAddBtn?.addEventListener("click", () => openLogForm(null));
    logCancelBtn?.addEventListener("click", closeLogForm);

    logForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!recipe || !canEdit()) return;
      const notes = (logNotesInput?.value || "").trim();
      const date = (logDateInput?.value || getLocalTodayIso()).trim().slice(0, 10);
      if (!notes) {
        logNotesInput?.focus();
        return;
      }

      const editId = logEditId?.value || "";
      const prevLogs = Array.isArray(recipe.cookLog) ? [...recipe.cookLog] : [];
      let nextLogs;
      if (editId) {
        nextLogs = prevLogs.map((item) => (item.id === editId ? { ...item, date, notes } : item));
      } else {
        nextLogs = [
          {
            id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            date,
            notes,
            createdAt: new Date().toISOString(),
          },
          ...prevLogs,
        ];
      }

      if (logSaveBtn) {
        logSaveBtn.disabled = true;
        logSaveBtn.textContent = "Saving…";
      }
      try {
        const saved =
          window.MoserDB && isLive()
            ? await window.MoserDB.saveRecipeCookLog(recipe.id, nextLogs)
            : nextLogs;
        recipe.cookLog = saved;
        render();
      } catch (err) {
        alert(err?.message || "Could not save Cook Log entry.");
        if (logSaveBtn) {
          logSaveBtn.disabled = false;
          logSaveBtn.textContent = editId ? "Update Entry" : "Save Entry";
        }
      }
    });

    stage.querySelectorAll("[data-log-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!recipe) return;
        const entry = (recipe.cookLog || []).find((x) => x.id === btn.dataset.logEdit);
        if (entry) {
          openLogForm(entry);
          logForm?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      });
    });

    stage.querySelectorAll("[data-log-delete]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!recipe || !canEdit()) return;
        if (!window.confirm("Delete this Cook Log entry?")) return;
        const targetId = btn.dataset.logDelete;
        const nextLogs = (recipe.cookLog || []).filter((x) => x.id !== targetId);
        try {
          const saved =
            window.MoserDB && isLive()
              ? await window.MoserDB.saveRecipeCookLog(recipe.id, nextLogs)
              : nextLogs;
          recipe.cookLog = saved;
          render();
        } catch (err) {
          alert(err?.message || "Could not delete Cook Log entry.");
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------ */

  function handleRouteChange() {
    if (suppressNextHashGuard) {
      suppressNextHashGuard = false;
      return;
    }

    const nextHash = window.location.hash || "#home";
    if (activeEditorGuard && activeEditorGuard.isDirty() && nextHash !== lastCommittedHash) {
      const leave = window.confirm("You have unsaved recipe changes. Leave without saving?");
      if (!leave) {
        suppressNextHashGuard = true;
        window.location.hash = lastCommittedHash;
        return;
      }
    }

    if (activeEditorGuard) {
      activeEditorGuard.cleanup();
      activeEditorGuard = null;
    }

    if (SCROLL_MEMORY_ROUTES.has(state.route)) {
      saveScrollForRoute(state.route, window.scrollY);
    }

    lastCommittedHash = nextHash;
    const parsed = parseHash();
    if (state.route === "recipe" && parsed.route !== "recipe") {
      releaseWakeLock();
    }
    if (state.route === "recipe-new" && parsed.route !== "recipe-new") {
      state.importedDraftForEditor = null;
    }
    if (state.route === "admin" && parsed.route !== "admin" && window.MoserAdmin?.resetOpenSections) {
      window.MoserAdmin.resetOpenSections();
    }
    state.route = parsed.route;
    state.recipeId = parsed.recipeId;
    state.frameworkId = parsed.frameworkId;
    state.frameworkRecipeId = parsed.frameworkRecipeId;
    state.newRecipeMenuOnly = Boolean(parsed.menuOnlyPrefill);

    if (parsed.route === "import" && parsed.importData && window.MoserImporter?.decodeBookmarkletPayload) {
      try {
        state.importerUI.draftRecipe = window.MoserImporter.decodeBookmarkletPayload(parsed.importData);
        state.importerUI.draftBatch = null;
        state.importerUI.error = "";
      } catch (err) {
        state.importerUI.error = err?.message || "Could not read recipe data sent from bookmarklet.";
      }
      if (window.history?.replaceState) {
        window.history.replaceState(null, "", "#import");
      }
    }

    render();
    restoreScrollForRoute(state.route);
  }

  let toastTimer = null;
  function showAppToast(message, durationMs = 2600) {
    const el = document.getElementById("app-toast");
    if (!el || !message) return;
    el.textContent = message;
    el.hidden = false;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("is-visible");
      setTimeout(() => {
        if (!el.classList.contains("is-visible")) el.hidden = true;
      }, 180);
    }, durationMs);
  }

  function getBuildInfo() {
    const info = window.MOSER_BUILD_INFO || {};
    return {
      version: String(info.version || "v1.0").trim(),
      updatedAt: String(info.updatedAt || "").trim(),
      notes: String(info.notes || "").trim(),
    };
  }

  function checkPostUpdateToast() {
    const url = new URL(window.location.href);
    if (url.searchParams.has("updated")) {
      url.searchParams.delete("updated");
      const cleanUrl = url.pathname + url.search + url.hash;
      window.history.replaceState({}, "", cleanUrl);
    }

    let prevVersion = null;
    try {
      prevVersion = sessionStorage.getItem("moser_prev_version");
      if (prevVersion) sessionStorage.removeItem("moser_prev_version");
    } catch {
      /* ignore */
    }
    if (!prevVersion) return;

    const current = getBuildInfo().version;
    if (prevVersion !== current) {
      showAppToast(`Updated to ${current}!`);
    } else {
      showAppToast(`Up to date (${current})`);
    }
  }

  function initFooterUpdateButton() {
    const btn = document.getElementById("footer-update-btn");
    const labelEl = document.getElementById("footer-update-label");
    if (!btn || !labelEl) return;

    btn.addEventListener("click", async () => {
      if (activeEditorGuard && activeEditorGuard.isDirty()) {
        if (!window.confirm("You have unsaved recipe changes. Reload to check for updates anyway?")) {
          return;
        }
      }

      btn.disabled = true;
      btn.classList.add("is-busy");
      labelEl.textContent = "Checking…";

      try {
        const probe = await fetch(`./js/version.js?t=${Date.now()}`, { cache: "no-store" });
        if (!probe.ok) throw new Error("Offline");
        await probe.text();
      } catch {
        btn.classList.remove("is-busy");
        labelEl.textContent = "Offline";
        showAppToast("Offline — using saved app");
        setTimeout(() => {
          labelEl.textContent = "Update";
          btn.disabled = false;
        }, 2000);
        return;
      }

      labelEl.textContent = "Updating…";
      try {
        sessionStorage.setItem("moser_prev_version", getBuildInfo().version);
      } catch {
        /* ignore */
      }

      try {
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
        if ("serviceWorker" in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch {
        /* proceed to cache-busted reload */
      }

      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set("updated", String(Date.now()));
      window.location.replace(nextUrl.toString());
    });
  }

  async function initBuildVersion() {
    const el = document.getElementById("footer-version");
    if (!el) return;
    const build = getBuildInfo();
    el.textContent = build.updatedAt ? `${build.version} · ${build.updatedAt}` : build.version;
    if (build.notes) el.title = `${build.version} — ${build.notes}`;

    try {
      const res = await fetch("./version.json", { cache: "no-store" });
      if (!res.ok) return;
      const info = await res.json();
      if (!info?.sha || info.sha.includes("{{")) return;

      if (info.fullSha && info.repoUrl && !info.fullSha.includes("{{")) {
        el.href = `${info.repoUrl}/commit/${info.fullSha}`;
      }
      const parts = [build.version];
      if (build.notes) parts.push(build.notes);
      parts.push(`Commit ${info.sha}`);
      if (info.deployedAt && !info.deployedAt.includes("{{")) {
        const dt = new Date(info.deployedAt);
        if (!Number.isNaN(dt.getTime())) parts.push(`Deployed ${dt.toLocaleString()}`);
      }
      el.title = parts.join(" — ");
    } catch {
      /* ignore when opened locally or unrendered Jekyll front matter */
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    applyPrefs();
    initReaderPopover();
    initPantryStockModal();
    initAddToListModal();
    initPWA();
    initBuildVersion();
    initFooterUpdateButton();
    checkPostUpdateToast();
    initAuth();
    handleRouteChange();
    window.addEventListener("hashchange", handleRouteChange);
  });
})();
