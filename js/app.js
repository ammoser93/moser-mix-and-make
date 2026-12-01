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
    menuCategory: "All",
    showGroceryList: false,
    checkedItems: new Set(),
    checkedGroceryKeys: new Set(),
    weeklyPicks: loadWeeklyPicks(),
    recipes: (window.MOSER_SAMPLE_DATA?.recipes || []).map((r) => ({ ...r })),
    masterTags: [...(window.MOSER_SAMPLE_DATA?.masterTags || [])],
    pantry: (window.MOSER_SAMPLE_DATA?.pantry || []).map((item) => ({ ...item })),
    admins: [],
    pantryUI: { search: "", location: "All", flag: "all", showForm: false, editingId: null },
    importerUI: { tab: "url", url: "", rawText: "", draftRecipe: null, error: "" },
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
        render();
      }, onErr)
    );

    liveUnsubs.push(
      window.MoserDB.subscribeMasterTags((tags) => {
        markLive();
        state.masterTags = tags;
        render();
      }, onErr)
    );

    liveUnsubs.push(
      window.MoserDB.subscribeWeeklyMenu((menu) => {
        markLive();
        if (state.isAdmin || (menu.recipeIds && menu.recipeIds.length)) {
          state.weeklyPicks = new Set(menu.recipeIds || []);
        }
        state.checkedGroceryKeys = new Set(menu.checkedGroceryKeys || []);
        render();
      }, onErr)
    );

    liveUnsubs.push(
      window.MoserDB.subscribePantry((items) => {
        markLive();
        state.pantry = items;
        render();
      }, onErr)
    );
  }

  const SECTION_LABELS = {
    home: "Home",
    menu: "Weekly Menu",
    recipes: "Recipes",
    recipe: "Recipes",
    "recipe-new": "New Recipe",
    "recipe-edit": "Edit Recipe",
    pantry: "Pantry & Freezer",
    frameworks: "Frameworks",
    framework: "Frameworks",
    import: "Recipe Importer",
    admin: "Admin",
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
      navigator.serviceWorker.register("./sw.js").catch(() => {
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
          ? "Moser Mix & Make · Editor Mode (Synced)"
          : isLive()
          ? "Moser Mix & Make · Read-Only"
          : "Moser Mix & Make · Offline Preview";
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
        footerStatus.textContent = isLive()
          ? "Moser Mix & Make · Read-Only"
          : "Moser Mix & Make · Preview Mode";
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
        if (state.isAdmin) {
          adminUnsub = window.MoserDB.subscribeAdmins(
            (list) => {
              state.admins = list;
              if (state.route === "admin") render();
            },
            () => {}
          );
        } else {
          state.admins = [];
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
      return { route: "recipe-new", recipeId: null, frameworkId: null, frameworkRecipeId: null };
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
    const valid = ["home", "menu", "recipes", "pantry", "frameworks", "import", "admin"];
    return {
      route: valid.includes(pathPart) ? pathPart : "home",
      recipeId: null,
      frameworkId: null,
      frameworkRecipeId: null,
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

  function renderDishArtwork(kind) {
    const art = {
      chicken: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <circle cx="160" cy="104" r="68" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="2"/>
          <circle cx="160" cy="104" r="56" stroke="var(--rule)" stroke-width="1.2" stroke-dasharray="3 4"/>
          <ellipse cx="144" cy="100" rx="30" ry="20" transform="rotate(-14 144 100)" fill="#B86B43" opacity="0.88"/>
          <ellipse cx="140" cy="96" rx="18" ry="9" transform="rotate(-14 140 96)" fill="#D99B66" opacity="0.7"/>
          <circle cx="192" cy="88" r="15" fill="#E8C55A" stroke="#C59D31" stroke-width="2"/>
          <circle cx="192" cy="88" r="10" stroke="#FDFBF7" stroke-width="1.4" stroke-dasharray="4 3"/>
          <path d="M128 130 C148 122, 178 124, 198 134" stroke="#4F7454" stroke-width="5" stroke-linecap="round"/>
          <path d="M138 140 C158 132, 182 135, 202 142" stroke="#648B69" stroke-width="4.5" stroke-linecap="round"/>
          <circle cx="122" cy="116" r="7" fill="#D5A664"/>
          <circle cx="182" cy="118" r="8" fill="#CCA05E"/>
        </svg>`,
      tacos: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <ellipse cx="160" cy="146" rx="92" ry="18" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <path d="M92 134 C92 84, 168 84, 168 134 Z" fill="#DDB46D" stroke="#A67C37" stroke-width="2"/>
          <path d="M102 114 C118 100, 146 100, 158 114" stroke="#537B58" stroke-width="6" stroke-linecap="round"/>
          <circle cx="124" cy="112" r="4" fill="#B64937"/>
          <circle cx="142" cy="110" r="4" fill="#B64937"/>
          <path d="M148 140 C148 88, 228 88, 228 140 Z" fill="#E6C27D" stroke="#A67C37" stroke-width="2"/>
          <path d="M160 118 C178 102, 204 102, 216 118" stroke="#537B58" stroke-width="6" stroke-linecap="round"/>
          <path d="M168 122 C182 114, 198 114, 210 122" stroke="#E0A53C" stroke-width="4" stroke-linecap="round"/>
          <circle cx="184" cy="115" r="4" fill="#B64937"/>
          <circle cx="198" cy="118" r="3.5" fill="#B64937"/>
        </svg>`,
      pasta: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <rect x="74" y="64" width="172" height="84" rx="20" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="2"/>
          <rect x="86" y="74" width="148" height="64" rx="14" fill="#B94E38" opacity="0.88"/>
          <rect x="104" y="88" width="26" height="11" rx="5" transform="rotate(-18 104 88)" fill="#E9CFA0"/>
          <rect x="142" y="84" width="28" height="11" rx="5" transform="rotate(14 142 84)" fill="#F1DDA9"/>
          <rect x="180" y="92" width="26" height="11" rx="5" transform="rotate(-12 180 92)" fill="#E9CFA0"/>
          <rect x="122" y="109" width="28" height="11" rx="5" transform="rotate(8 122 109)" fill="#F1DDA9"/>
          <rect x="166" y="110" width="26" height="11" rx="5" transform="rotate(-16 166 110)" fill="#E9CFA0"/>
          <circle cx="136" cy="96" r="12" fill="#FDF8EE" opacity="0.85"/>
          <circle cx="176" cy="106" r="13" fill="#FDF8EE" opacity="0.85"/>
          <ellipse cx="158" cy="98" rx="9" ry="5" transform="rotate(-24 158 98)" fill="#4D7452"/>
          <ellipse cx="166" cy="102" rx="8" ry="4.5" transform="rotate(20 166 102)" fill="#628C67"/>
        </svg>`,
      sourdough: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <ellipse cx="160" cy="144" rx="94" ry="18" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.6"/>
          <path d="M84 132 C84 68, 236 68, 236 132 C236 146, 84 146, 84 132 Z" fill="#B57441" stroke="#854E24" stroke-width="2"/>
          <path d="M108 104 C132 82, 188 82, 212 104" stroke="#F4E7CF" stroke-width="4" stroke-linecap="round"/>
          <path d="M126 112 C146 98, 174 98, 194 112" stroke="#854E24" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="140" cy="86" r="2.2" fill="#F4E7CF" opacity="0.8"/>
          <circle cx="160" cy="82" r="2.5" fill="#F4E7CF" opacity="0.8"/>
          <circle cx="182" cy="87" r="2" fill="#F4E7CF" opacity="0.8"/>
        </svg>`,
      pancakes: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <ellipse cx="160" cy="146" rx="88" ry="18" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <ellipse cx="160" cy="134" rx="64" ry="15" fill="#C98A49" stroke="#9A642E" stroke-width="1.6"/>
          <ellipse cx="160" cy="120" rx="62" ry="15" fill="#D49654" stroke="#9A642E" stroke-width="1.6"/>
          <ellipse cx="160" cy="106" rx="60" ry="15" fill="#DFAA67" stroke="#9A642E" stroke-width="1.6"/>
          <path d="M138 100 C150 96, 176 96, 184 104 C188 112, 182 126, 178 126 C174 126, 172 114, 166 114 C158 114, 156 122, 150 122 C144 122, 142 110, 138 100 Z" fill="#8C4A27" opacity="0.85"/>
          <rect x="149" y="92" width="22" height="12" rx="3" fill="#F4DF8F" stroke="#C9AE4F" stroke-width="1.5"/>
        </svg>`,
      broccoli: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <circle cx="160" cy="104" r="64" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="2"/>
          <path d="M148 118 L142 140 M172 118 L178 138" stroke="#6E946B" stroke-width="7" stroke-linecap="round"/>
          <circle cx="142" cy="96" r="19" fill="#4B7250"/>
          <circle cx="164" cy="86" r="21" fill="#58825D"/>
          <circle cx="182" cy="102" r="18" fill="#466B4B"/>
          <circle cx="158" cy="110" r="17" fill="#5D8862"/>
          <circle cx="146" cy="88" r="4" fill="#2E4431" opacity="0.7"/>
          <circle cx="174" cy="94" r="4.5" fill="#2E4431" opacity="0.7"/>
          <circle cx="196" cy="126" r="11" fill="#E8C55A" stroke="#C59D31" stroke-width="1.6"/>
        </svg>`,
    };
    return art[kind] || art.chicken;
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
        const prefill = state.importedDraftForEditor;
        stage.innerHTML =
          banner +
          window.MoserRecipeForm.renderRecipeForm({
            recipe: prefill,
            isEdit: false,
            canEdit: canEdit(),
          });
        window.MoserRecipeForm.bindRecipeForm(stage, {
          recipe: prefill,
          isEdit: false,
          masterTags: state.masterTags,
          onSaved: (saved) => {
            state.importedDraftForEditor = null;
            window.location.hash = `#recipe/${encodeURIComponent(saved.id)}`;
          },
          onDeleted: () => {
            state.importedDraftForEditor = null;
            window.location.hash = "#recipes";
          },
        });
        break;
      }
      case "recipe-edit": {
        const existing = state.recipes.find((r) => r.id === state.recipeId) || null;
        stage.innerHTML =
          banner +
          window.MoserRecipeForm.renderRecipeForm({
            recipe: existing,
            isEdit: Boolean(existing),
            canEdit: canEdit(),
          });
        window.MoserRecipeForm.bindRecipeForm(stage, {
          recipe: existing,
          isEdit: Boolean(existing),
          masterTags: state.masterTags,
          onSaved: (saved) => {
            window.location.hash = `#recipe/${encodeURIComponent(saved.id)}`;
          },
          onDeleted: () => {
            window.location.hash = "#recipes";
          },
        });
        break;
      }
      case "pantry":
        stage.innerHTML =
          banner +
          window.MoserPantry.renderView({
            items: state.pantry,
            uiState: state.pantryUI,
            canEdit: canEdit(),
            isLive: isLive(),
          });
        window.MoserPantry.bindEvents(stage, {
          items: state.pantry,
          uiState: state.pantryUI,
          canEdit: canEdit(),
          onRerender: () => render(),
          onSaveItem: async (item) => {
            if (canEdit() && window.MoserDB) {
              await window.MoserDB.savePantryItem(item);
            } else {
              const idx = state.pantry.findIndex((p) => String(p.id) === String(item.id));
              if (idx >= 0) state.pantry[idx] = { ...state.pantry[idx], ...item };
              else state.pantry.push({ ...item, id: item.id || `local-${Date.now()}` });
              render();
            }
          },
          onDeleteItem: async (id) => {
            if (canEdit() && window.MoserDB) {
              await window.MoserDB.deletePantryItem(id);
            } else {
              state.pantry = state.pantry.filter((p) => String(p.id) !== String(id));
              render();
            }
          },
          onImportItems: async (list) => {
            await window.MoserDB.batchImportPantry(list);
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
        if (state.frameworkId === "sourdough") {
          stage.innerHTML =
            banner +
            window.MoserFrameworks.renderSourdoughView({
              recipes: state.recipes,
              linkedRecipeId: state.frameworkRecipeId,
              canEdit: canEdit(),
              justUpdated: Boolean(state.frameworkJustUpdated),
            });
          window.MoserFrameworks.bindSourdoughEvents(stage, {
            recipes: state.recipes,
            linkedRecipeId: state.frameworkRecipeId,
            canEdit: canEdit(),
            onSelectRecipeId,
            onUpdateRecipe,
            onSaveAsNewRecipe,
          });
        } else {
          stage.innerHTML =
            banner +
            window.MoserFrameworks.renderChiliView({
              recipes: state.recipes,
              pantry: state.pantry,
              linkedRecipeId: state.frameworkRecipeId,
              canEdit: canEdit(),
              justUpdated: Boolean(state.frameworkJustUpdated),
            });
          window.MoserFrameworks.bindChiliEvents(stage, {
            recipes: state.recipes,
            linkedRecipeId: state.frameworkRecipeId,
            canEdit: canEdit(),
            onSelectRecipeId,
            onUpdateRecipe,
            onSaveAsNewRecipe,
          });
        }
        break;
      }
      case "import":
        stage.innerHTML =
          banner +
          window.MoserImporter.renderView({
            uiState: state.importerUI,
            canEdit: canEdit(),
          });
        window.MoserImporter.bindEvents(stage, {
          uiState: state.importerUI,
          onRerender: () => render(),
          onOpenInEditor: (draft) => {
            state.importedDraftForEditor = draft;
            window.location.hash = "#recipe-new";
          },
          onSaveDraft: async (draft) => window.MoserDB.saveRecipe(draft),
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
            masterTags: state.masterTags,
            admins: state.admins,
            weeklyPicks: state.weeklyPicks,
          });
        window.MoserAdmin.bindEvents(stage, {
          masterTags: state.masterTags,
          onResetMenu: async () => {
            state.weeklyPicks.clear();
            state.checkedGroceryKeys.clear();
            state.showGroceryList = false;
            saveWeeklyPicks();
            render();
          },
        });
        break;
      default:
        stage.innerHTML = banner + renderHomeView();
        break;
    }

    stage.querySelectorAll("[data-open-auth]").forEach((btn) => {
      btn.addEventListener("click", openAuthModal);
    });

    syncNavUI();
    syncAuthUI();
  }

  function renderHomeView() {
    const recipesCount = state.recipes.length;
    const lowCount = state.pantry.filter((p) => p.status !== "ok").length;
    const picksCount = state.weeklyPicks.size;
    const firstRecipe = state.recipes[0];

    return `
      <header class="home-hero">
        <svg class="home-hero__emblem" viewBox="0 0 44 44" fill="none" aria-hidden="true">
          <rect x="1.5" y="1.5" width="41" height="41" rx="9" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.5"/>
          <path d="M31 1.5 H36 C39.5 1.5 42.5 4.5 42.5 8 V13 L31 1.5 Z" fill="var(--accent)"/>
          <text x="21.5" y="30.5" text-anchor="middle" font-family="Literata, Georgia, serif" font-size="24" font-weight="600" fill="var(--ink-primary)">M</text>
        </svg>
        <div>
          <h1 class="home-hero__title">Moser Mix <span class="home-hero__amp">&amp;</span> Make</h1>
          <p class="home-hero__sub">Household recipes, weekly family menu, pantry list, and cooking frameworks.</p>
        </div>
      </header>

      <section aria-label="Main sections">
        <p class="section-label">Library</p>
        <ul class="home-nav-list">
          <li class="home-nav-item">
            <a class="home-nav-link" href="#menu">
              <div>
                <span class="home-nav-link__title">Weekly Menu</span>
                <span class="home-nav-link__desc">Visual meal picker for the kids + combined grocery list</span>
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
                <span class="home-nav-link__desc">Import recipes from website URLs, pasted text, or JSON files</span>
              </div>
              <span class="home-nav-link__right">Open →</span>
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
        <p class="section-label">Quick Access</p>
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
            <p class="eink-card__body">Tap any status badge to cycle between In Stock, Running Low, and Out.</p>
          </a>
        </div>
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     Weekly Family Menu (#menu)
     ------------------------------------------------------------------------ */

  function getRecipeTags(recipe) {
    return Array.isArray(recipe.tags) ? recipe.tags : [];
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
    const availableTags = ["All", ...new Set(menuRecipes.flatMap((r) => getRecipeTags(r)))];
    const filtered = menuRecipes.filter(
      (r) => state.menuCategory === "All" || getRecipeTags(r).includes(state.menuCategory)
    );

    const pickedRecipes = menuRecipes.filter((r) => state.weeklyPicks.has(r.id));
    const pickedNames = pickedRecipes.map((r) => r.title).join(" · ");

    return `
      <header class="page-head page-head--row">
        <div>
          <h1 class="page-title">Weekly Menu</h1>
          <p class="page-subtitle">Tap any meal to add it to this week's menu and build an ingredient list. Only recipes with <em>Show on Menu</em> enabled appear here.</p>
        </div>
        ${
          pickedRecipes.length
            ? `<button type="button" class="btn btn--primary" id="toggle-grocery-top">
                 ${state.showGroceryList ? "Hide Ingredient List" : `Ingredient List (${pickedRecipes.length})`}
               </button>`
            : ""
        }
      </header>

      <div class="toolbar">
        <div class="pill-bar" role="group" aria-label="Filter menu by tag">
          ${availableTags
            .map(
              (tag) => `
            <button type="button" class="pill ${state.menuCategory === tag ? "is-active" : ""}" data-menu-cat="${escapeHtml(tag)}">
              ${escapeHtml(tag)}
            </button>`
            )
            .join("")}
        </div>
      </div>

      <div class="menu-grid">
        ${
          filtered.length
            ? filtered
                .map((r) => {
                  const picked = state.weeklyPicks.has(r.id);
                  const timeLabel = formatMetaTime(r.meta);
                  const primaryTag = getRecipeTags(r)[0] || "Recipe";
                  const mediaHtml = r.imageUrl
                    ? `<img class="menu-card__art" src="${escapeHtml(r.imageUrl)}" alt="${escapeHtml(r.title)}" style="object-fit:cover;" />`
                    : renderDishArtwork(r.illustration);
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
                        <p class="menu-card__desc">${escapeHtml(r.subtitle || "")}</p>
                        <div class="menu-card__actions">
                          <button
                            type="button"
                            class="pick-btn"
                            data-pick-recipe="${escapeHtml(r.id)}"
                            aria-pressed="${picked}"
                          >
                            ${picked ? "✓ Picked!" : "+ Pick This Meal"}
                          </button>
                          <a class="menu-card__view-link" href="#recipe/${encodeURIComponent(r.id)}">Recipe →</a>
                        </div>
                      </div>
                    </article>`;
                })
                .join("")
            : `<p class="empty-state" style="grid-column:1/-1;">${isLive() ? "Connected to Firebase! No menu recipes yet — we'll import your Google Drive recipes in Phase 5." : "No meals match this filter."}</p>`
        }
      </div>

      ${
        pickedRecipes.length
          ? `
        <div class="menu-tray" id="menu-tray">
          <div class="menu-tray__summary">
            <span class="menu-tray__title">This Week's Picks (${pickedRecipes.length})</span>
            <span class="menu-tray__meals">${escapeHtml(pickedNames)}</span>
          </div>
          <div class="menu-tray__actions">
            <button type="button" class="btn btn--ghost" id="clear-picks">Clear</button>
            <button type="button" class="btn btn--primary" id="toggle-grocery-tray">
              ${state.showGroceryList ? "Hide Ingredients" : "View Ingredient List"}
            </button>
          </div>
        </div>`
          : ""
      }

      ${state.showGroceryList && pickedRecipes.length ? renderWeeklyGroceryPanel(pickedRecipes) : ""}
    `;
  }

  function stemFoodWord(word) {
    let w = String(word || "").toLowerCase();
    if (w.length <= 3) return w;
    if (w.endsWith("ies") && w.length > 4) return `${w.slice(0, -3)}y`;
    if (/(?:ch|sh|x|z|o)es$/.test(w) && w.length > 4) return w.slice(0, -2);
    if (w.endsWith("s") && !/(?:ss|us|is)$/.test(w)) return w.slice(0, -1);
    return w;
  }

  function tokenizeFoodWords(text) {
    const STOP = new Set(["dry", "mix", "raw", "fresh", "frozen", "and", "the", "for", "with"]);
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !STOP.has(w))
      .map(stemFoodWord);
  }

  function findPantryMatch(ingredientLine) {
    const ingWords = new Set(tokenizeFoodWords(ingredientLine));
    if (!ingWords.size || !state.pantry.length) return null;

    let best = null;
    let bestScore = 0;

    for (const item of state.pantry) {
      const itemWords = tokenizeFoodWords(item.name);
      if (!itemWords.length) continue;

      const allPresent = itemWords.every((w) => ingWords.has(w));
      if (!allPresent) continue;

      // Prefer more specific multi-word matches, then longer names, then in-stock over out
      const stockBonus = item.status === "out" || Number(item.qty) === 0 ? 0 : 0.5;
      const score = itemWords.length * 100 + itemWords.join("").length + stockBonus;

      if (score > bestScore) {
        bestScore = score;
        best = item;
      }
    }
    return best;
  }

  function renderPantryMatchBadge(match) {
    if (!match) return "";
    if (match.useSoon) {
      return `<span class="pantry-match-badge pantry-match-badge--low">${escapeHtml(match.location)} · Use Soon</span>`;
    }
    if (match.status === "out" || Number(match.qty) === 0) {
      return `<span class="pantry-match-badge pantry-match-badge--out">Out in ${escapeHtml(match.location)}</span>`;
    }
    const qtyLabel = Number(match.qty) > 0 ? ` (${match.qty}${match.unit ? ` ${match.unit}` : ""})` : "";
    const cls = match.status === "low" ? "pantry-match-badge--low" : "pantry-match-badge--ok";
    return `<span class="pantry-match-badge ${cls}">In ${escapeHtml(match.location)}${escapeHtml(qtyLabel)}</span>`;
  }

  function renderWeeklyGroceryPanel(pickedRecipes) {
    return `
      <section class="grocery-panel" id="grocery-panel" aria-labelledby="grocery-heading">
        <div class="grocery-panel__head">
          <div>
            <p class="section-label" style="margin-bottom: 0.25rem;">Generated From ${pickedRecipes.length} Picked Meal${pickedRecipes.length === 1 ? "" : "s"}${canEdit() ? " · Synced with Firebase" : ""}</p>
            <h2 id="grocery-heading" class="eink-card__title" style="margin:0;">Weekly Ingredient List</h2>
          </div>
          <div class="header-btn-group">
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
                  const match = findPantryMatch(ing);
                  return `
                    <li class="check-list__item ${checked ? "is-checked" : ""}" data-grocery-key="${key}" role="checkbox" aria-checked="${checked}" tabindex="0">
                      <span class="check-box" aria-hidden="true">✓</span>
                      <span class="check-list__text">${escapeHtml(ing)}${renderPantryMatchBadge(match)}</span>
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

  function bindMenuEvents(stage) {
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

    const toggleGrocery = () => {
      state.showGroceryList = !state.showGroceryList;
      render();
      if (state.showGroceryList) {
        const panel = document.getElementById("grocery-panel");
        if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };

    stage.querySelector("#toggle-grocery-top")?.addEventListener("click", toggleGrocery);
    stage.querySelector("#toggle-grocery-tray")?.addEventListener("click", toggleGrocery);
    stage.querySelector("#close-grocery")?.addEventListener("click", () => {
      state.showGroceryList = false;
      render();
    });

    stage.querySelector("#clear-picks")?.addEventListener("click", () => {
      state.weeklyPicks.clear();
      state.checkedGroceryKeys.clear();
      state.showGroceryList = false;
      saveWeeklyPicks();
      render();
    });

    stage.querySelector("#copy-grocery")?.addEventListener("click", async () => {
      const picked = state.recipes.filter((r) => state.weeklyPicks.has(r.id));
      const lines = [];
      picked.forEach((r) => {
        lines.push(`${r.title}:`);
        getRecipeAllIngredients(r).forEach((ing, i) => {
          const done = state.checkedGroceryKeys.has(`grocery:${r.id}:${i}`);
          if (!done) lines.push(`- ${ing}`);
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
      el.addEventListener("click", () => toggleGroceryItem(el));
      el.addEventListener("keydown", (e) => {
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
    const recipes = state.recipes;
    const allTags = ["All", ...new Set(recipes.flatMap((r) => getRecipeTags(r)))];
    const q = state.recipeSearch.trim().toLowerCase();

    const filtered = recipes
      .filter((r) => {
        const tags = getRecipeTags(r);
        const tagOk = state.recipeCategory === "All" || tags.includes(state.recipeCategory);
        const searchOk =
          !q ||
          r.title.toLowerCase().includes(q) ||
          (r.subtitle || "").toLowerCase().includes(q) ||
          tags.some((t) => t.toLowerCase().includes(q));
        return tagOk && searchOk;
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

    const rows = filtered.length
      ? filtered
          .map((r) => {
            const tags = getRecipeTags(r);
            const timeLabel = formatMetaTime(r.meta);
            return `
          <li class="recipe-row">
            <a class="recipe-row__link" href="#recipe/${encodeURIComponent(r.id)}">
              <div>
                <div class="recipe-row__title">${escapeHtml(r.title)}</div>
                ${r.subtitle ? `<p class="recipe-row__blurb">${escapeHtml(r.subtitle)}</p>` : ""}
              </div>
              <div class="recipe-row__meta">
                <span class="tag-row">${tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</span>
                ${timeLabel ? `<span>${escapeHtml(timeLabel)}</span>` : ""}
              </div>
            </a>
          </li>`;
          })
          .join("")
      : `<li class="empty-state">${
          recipes.length === 0 && isLive()
            ? "Connected to Firebase! Your recipe book is empty and ready for Phase 5's Google Drive import & Add Recipe form."
            : `No recipes match "${escapeHtml(state.recipeSearch)}".`
        }</li>`;

    return `
      <header class="page-head page-head--row">
        <div>
          <h1 class="page-title">Recipes</h1>
          <p class="page-subtitle">${isLive() ? `${recipes.length} recipe${recipes.length === 1 ? "" : "s"} in the household collection.` : "Sample entries — connecting to Firebase."}</p>
        </div>
        ${
          canEdit()
            ? `<div class="header-btn-group">
                 <label class="btn" style="cursor:pointer;" title="Bulk import recipes from a JSON file">
                   Import JSON
                   <input type="file" id="recipes-json-import" accept=".json,application/json" hidden />
                 </label>
                 <a class="btn btn--primary" href="#recipe-new">+ Add Recipe</a>
               </div>`
            : ""
        }
      </header>

      <div class="toolbar">
        <div class="toolbar__controls">
          <input
            type="search"
            id="recipe-search"
            class="search-input"
            placeholder="Search recipes by title or tag…"
            value="${escapeHtml(state.recipeSearch)}"
            aria-label="Search recipes"
          />
          <select id="recipe-sort" class="sort-select" aria-label="Sort recipes">
            <option value="name-asc" ${state.recipeSort === "name-asc" ? "selected" : ""}>Sort: Name (A–Z)</option>
            <option value="name-desc" ${state.recipeSort === "name-desc" ? "selected" : ""}>Sort: Name (Z–A)</option>
            <option value="date-desc" ${state.recipeSort === "date-desc" ? "selected" : ""}>Sort: Newest Added</option>
            <option value="date-asc" ${state.recipeSort === "date-asc" ? "selected" : ""}>Sort: Oldest Added</option>
            <option value="updated-desc" ${state.recipeSort === "updated-desc" ? "selected" : ""}>Sort: Recently Updated</option>
          </select>
        </div>
        <div class="pill-bar" role="group" aria-label="Filter by tag">
          ${allTags
            .map(
              (tag) => `
            <button type="button" class="pill ${state.recipeCategory === tag ? "is-active" : ""}" data-cat="${escapeHtml(tag)}">
              ${escapeHtml(tag)}
            </button>`
            )
            .join("")}
        </div>
      </div>

      <ul class="recipe-index">${rows}</ul>
    `;
  }

  function bindRecipesEvents(stage) {
    const search = stage.querySelector("#recipe-search");
    if (search) {
      search.addEventListener("input", (e) => {
        state.recipeSearch = e.target.value;
        render();
        const nextInput = document.getElementById("recipe-search");
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
        }
      });
    }

    stage.querySelector("#recipe-sort")?.addEventListener("change", (e) => {
      state.recipeSort = e.target.value;
      render();
    });

    stage.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.recipeCategory = btn.dataset.cat;
        render();
      });
    });

    stage.querySelector("#recipes-json-import")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const count = await window.MoserRecipeForm.handleJsonImportFile(file);
        alert(`Imported ${count} recipes into Firebase!`);
      } catch (err) {
        alert(err?.message || "Failed to import JSON file.");
      } finally {
        e.target.value = "";
      }
    });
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
            recipe.framework?.type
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

      ${
        recipe.imageUrl
          ? `<div class="recipe-hero-photo"><img src="${escapeHtml(recipe.imageUrl)}" alt="${escapeHtml(recipe.title)}" /></div>`
          : ""
      }

      <header class="page-head">
        <h1 class="page-title">${escapeHtml(recipe.title)}</h1>
        ${recipe.subtitle ? `<p class="page-subtitle">${escapeHtml(recipe.subtitle)}</p>` : ""}
        ${
          tags.length || metaItems.length
            ? `<div class="recipe-meta-strip">
                 ${tags.length ? `<span class="tag-row">${tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</span>` : ""}
                 ${metaItems.join("")}
               </div>`
            : ""
        }
      </header>

      <div class="recipe-layout">
        <section aria-labelledby="ingredients-heading">
          <h2 id="ingredients-heading" class="recipe-section-title">Ingredients</h2>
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
                        <span class="check-list__text">${escapeHtml(ing)}</span>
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
                          <span>${escapeHtml(text)}</span>
                          ${
                            substeps.length
                              ? `<ul class="substep-list">${substeps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>`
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
                   <strong>Notes:</strong> ${escapeHtml(notesText).replace(/\n/g, "<br />")}
                 </aside>`
              : ""
          }
        </section>
      </div>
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
      el.addEventListener("click", () => toggle(el));
      el.addEventListener("keydown", (e) => {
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
  }

  /* ------------------------------------------------------------------------
     Bootstrap
     ------------------------------------------------------------------------ */

  function handleRouteChange() {
    const parsed = parseHash();
    if (state.route === "recipe" && parsed.route !== "recipe") {
      releaseWakeLock();
    }
    if (state.route === "recipe-new" && parsed.route !== "recipe-new") {
      state.importedDraftForEditor = null;
    }
    state.route = parsed.route;
    state.recipeId = parsed.recipeId;
    state.frameworkId = parsed.frameworkId;
    state.frameworkRecipeId = parsed.frameworkRecipeId;
    render();
    window.scrollTo(0, 0);
  }

  async function initBuildVersion() {
    const el = document.getElementById("footer-version");
    if (!el) return;
    try {
      const res = await fetch("./version.json", { cache: "no-store" });
      if (!res.ok) return;
      const info = await res.json();
      if (!info?.sha || info.sha.includes("{{")) return;

      let label = info.sha;
      let dt = null;
      if (info.deployedAt && !info.deployedAt.includes("{{")) {
        const parsed = new Date(info.deployedAt);
        if (!Number.isNaN(parsed.getTime())) {
          dt = parsed;
          const datePart = `${dt.getMonth() + 1}/${dt.getDate()}`;
          const timePart = dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
          label = `${datePart} ${timePart} · ${info.sha}`;
        }
      }

      el.textContent = label;
      if (info.fullSha && info.repoUrl && !info.fullSha.includes("{{")) {
        el.href = `${info.repoUrl}/commit/${info.fullSha}`;
      }
      const parts = [];
      if (info.message) parts.push(info.message);
      if (dt) parts.push(`Deployed ${dt.toLocaleString()}`);
      if (parts.length) el.title = parts.join(" — ");
    } catch {
      /* ignore when opened directly via file:// or unrendered local front matter */
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    applyPrefs();
    initReaderPopover();
    initPWA();
    initBuildVersion();
    initAuth();
    handleRouteChange();
    window.addEventListener("hashchange", handleRouteChange);
  });
})();
