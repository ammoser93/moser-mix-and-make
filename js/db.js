/* ==========================================================================
   Moser Mix & Make — Firebase Auth & Firestore Data Layer (window.MoserDB)
   Security model: public read-only; verified Google admins (stored in
   Firestore admins/{email}) have full edit access. Zero personal emails in code.
   ========================================================================== */

(function () {
  const DEFAULT_TAGS = [
    "Entrees",
    "Sides",
    "Breakfast",
    "Bread & Dough",
    "Sourdough",
    "Dessert",
    "Mixes & Sauces",
    "Canning & Pickles",
    "Freezer-Friendly",
  ];

  const DEFAULT_PANTRY_LOCATIONS = ["Pantry", "Freezer", "Fridge", "Spices", "FD"];

  let app = null;
  let auth = null;
  let db = null;
  let ready = false;
  let initError = null;

  function init() {
    if (ready) return true;
    if (typeof window.firebase === "undefined" || !window.MOSER_FIREBASE_CONFIG) {
      initError = "Firebase SDK not loaded (offline or blocked).";
      return false;
    }

    try {
      app = window.firebase.apps.length
        ? window.firebase.app()
        : window.firebase.initializeApp(window.MOSER_FIREBASE_CONFIG);
      auth = window.firebase.auth();
      db = window.firebase.firestore();

      // Enable offline persistence where supported
      db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

      ready = true;
      return true;
    } catch (err) {
      initError = err?.message || String(err);
      return false;
    }
  }

  function slugify(text) {
    return (
      String(text || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64) || `item-${Date.now()}`
    );
  }

  function nowIso() {
    return new Date().toISOString();
  }

  /* ------------------------------------------------------------------------
     Authentication (Google Sign-In) & Admin Check (admins/{email})
     ------------------------------------------------------------------------ */

  async function checkIsAdmin(user) {
    if (!user || !user.email) return false;
    const email = user.email.toLowerCase();
    try {
      const snap = await db.collection("admins").doc(email).get();
      return snap.exists;
    } catch (err) {
      if (err?.code === "permission-denied") return false;
      throw err;
    }
  }

  function onAuthChange(callback) {
    if (!init()) {
      callback({ user: null, isAdmin: false, ready: false, error: initError });
      return () => {};
    }

    return auth.onAuthStateChanged(async (user) => {
      if (!user) {
        callback({ user: null, isAdmin: false, ready: true, error: null });
        return;
      }

      try {
        const isAdmin = await checkIsAdmin(user);
        callback({ user, isAdmin, ready: true, error: null });
      } catch (err) {
        callback({ user, isAdmin: false, ready: true, error: err?.message || String(err) });
      }
    });
  }

  async function signInWithGoogle() {
    if (!init()) throw new Error(initError || "Firebase not initialized.");
    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    try {
      return await auth.signInWithPopup(provider);
    } catch (err) {
      if (
        err?.code === "auth/popup-blocked" ||
        err?.code === "auth/operation-not-supported-in-this-environment"
      ) {
        await auth.signInWithRedirect(provider);
        return null;
      }
      throw err;
    }
  }

  async function signOut() {
    if (!init()) return;
    return auth.signOut();
  }

  /* ------------------------------------------------------------------------
     Recipes Collection (recipes/{recipeId})
     ------------------------------------------------------------------------ */

  function normalizeCookLog(raw) {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((entry) => entry && typeof entry === "object")
      .map((entry, idx) => ({
        id: String(entry.id || `log-${idx}-${Date.now()}`),
        date: String(entry.date || "").trim().slice(0, 10),
        notes: String(entry.notes || "").trim(),
        createdAt: String(entry.createdAt || ""),
      }))
      .filter((entry) => entry.notes || entry.date)
      .sort((a, b) => {
        const dCmp = (b.date || "").localeCompare(a.date || "");
        if (dCmp !== 0) return dCmp;
        return (b.createdAt || "").localeCompare(a.createdAt || "");
      });
  }

  function normalizeRecipe(docId, data) {
    const raw = data || {};
    return {
      id: docId || raw.id || slugify(raw.title),
      title: raw.title || "Untitled Recipe",
      subtitle: raw.subtitle || "",
      tags: Array.isArray(raw.tags) ? raw.tags : [],
      showOnMenu: raw.showOnMenu !== false,
      menuOnly: Boolean(raw.menuOnly) && raw.showOnMenu !== false,
      favorite: Boolean(raw.favorite),
      illustration: raw.illustration || "",
      imageUrl: raw.imageUrl || "",
      framework:
        raw.framework && typeof raw.framework === "object" && raw.framework.type
          ? { type: String(raw.framework.type), params: raw.framework.params || {} }
          : null,
      meta: {
        prepTime: raw.meta?.prepTime || "",
        cookTime: raw.meta?.cookTime || "",
        yield: raw.meta?.yield || "",
        sourceName: raw.meta?.sourceName || "",
        sourceUrl: raw.meta?.sourceUrl || "",
      },
      ingredientGroups: Array.isArray(raw.ingredientGroups) ? raw.ingredientGroups : [],
      instructionGroups: Array.isArray(raw.instructionGroups) ? raw.instructionGroups : [],
      notes: raw.notes || "",
      cookLog: normalizeCookLog(raw.cookLog),
      createdAt: raw.createdAt || "",
      updatedAt: raw.updatedAt || "",
    };
  }

  function subscribeRecipes(onData, onError) {
    if (!init()) return () => {};
    return db
      .collection("recipes")
      .orderBy("title")
      .onSnapshot(
        (snap) => {
          const list = snap.docs.map((d) => normalizeRecipe(d.id, d.data()));
          onData(list);
        },
        (err) => onError && onError(err)
      );
  }

  async function saveRecipe(recipe) {
    if (!init()) throw new Error("Firebase not initialized.");
    const id = recipe.id ? slugify(recipe.id) : slugify(recipe.title);
    const now = nowIso();
    const tags = [...new Set((recipe.tags || []).map((t) => String(t).trim()).filter(Boolean))];

    const payload = {
      id,
      title: String(recipe.title || "").trim(),
      subtitle: String(recipe.subtitle || "").trim(),
      tags,
      showOnMenu: Boolean(recipe.showOnMenu),
      menuOnly: Boolean(recipe.menuOnly) && Boolean(recipe.showOnMenu),
      favorite: Boolean(recipe.favorite),
      illustration: String(recipe.illustration || "").trim(),
      imageUrl: String(recipe.imageUrl || "").trim(),
      framework:
        recipe.framework && recipe.framework.type
          ? { type: String(recipe.framework.type), params: recipe.framework.params || {} }
          : null,
      meta: {
        prepTime: String(recipe.meta?.prepTime || "").trim(),
        cookTime: String(recipe.meta?.cookTime || "").trim(),
        yield: String(recipe.meta?.yield || "").trim(),
        sourceName: String(recipe.meta?.sourceName || "").trim(),
        sourceUrl: String(recipe.meta?.sourceUrl || "").trim(),
      },
      ingredientGroups: recipe.ingredientGroups || [],
      instructionGroups: recipe.instructionGroups || [],
      notes: String(recipe.notes || "").trim(),
      createdAt: recipe.createdAt || now,
      updatedAt: now,
    };

    const batch = db.batch();
    batch.set(db.collection("recipes").doc(id), payload, { merge: true });

    if (tags.length) {
      batch.set(
        db.collection("settings").doc("tags"),
        {
          items: window.firebase.firestore.FieldValue.arrayUnion(...tags),
          updatedAt: now,
        },
        { merge: true }
      );
    }

    await batch.commit();
    return payload;
  }

  async function deleteRecipe(recipeId) {
    if (!init()) throw new Error("Firebase not initialized.");
    await db.collection("recipes").doc(recipeId).delete();
  }

  async function setRecipeFavorite(recipeId, favorite) {
    if (!init()) throw new Error("Firebase not initialized.");
    await db
      .collection("recipes")
      .doc(recipeId)
      .set({ favorite: Boolean(favorite) }, { merge: true });
  }

  async function saveRecipeCookLog(recipeId, cookLog) {
    if (!init()) throw new Error("Firebase not initialized.");
    const clean = normalizeCookLog(cookLog);
    await db
      .collection("recipes")
      .doc(recipeId)
      .set({ cookLog: clean, updatedAt: nowIso() }, { merge: true });
    return clean;
  }

  async function batchImportRecipes(recipes) {
    if (!init()) throw new Error("Firebase not initialized.");
    const now = nowIso();
    const allTags = new Set();
    const CHUNK = 400;

    for (let i = 0; i < recipes.length; i += CHUNK) {
      const slice = recipes.slice(i, i + CHUNK);
      const batch = db.batch();
      for (const r of slice) {
        const id = r.id ? slugify(r.id) : slugify(r.title);
        const tags = [...new Set((r.tags || []).map((t) => String(t).trim()).filter(Boolean))];
        tags.forEach((t) => allTags.add(t));
        batch.set(
          db.collection("recipes").doc(id),
          {
            ...normalizeRecipe(id, r),
            tags,
            createdAt: r.createdAt || now,
            updatedAt: now,
          },
          { merge: true }
        );
      }
      await batch.commit();
    }

    if (allTags.size) {
      await db
        .collection("settings")
        .doc("tags")
        .set(
          {
            items: window.firebase.firestore.FieldValue.arrayUnion(...allTags),
            updatedAt: now,
          },
          { merge: true }
        );
    }
  }

  /* ------------------------------------------------------------------------
     Master Tags (settings/tags)
     ------------------------------------------------------------------------ */

  function subscribeMasterTags(onData, onError) {
    if (!init()) return () => {};
    return db
      .collection("settings")
      .doc("tags")
      .onSnapshot(
        (snap) => {
          const items = snap.exists && Array.isArray(snap.data()?.items) ? snap.data().items : DEFAULT_TAGS;
          onData(items);
        },
        (err) => onError && onError(err)
      );
  }

  async function saveMasterTags(items) {
    if (!init()) throw new Error("Firebase not initialized.");
    const clean = [...new Set((items || []).map((t) => String(t).trim()).filter(Boolean))];
    await db.collection("settings").doc("tags").set({ items: clean, updatedAt: nowIso() }, { merge: true });
  }

  /* ------------------------------------------------------------------------
     Pantry Locations (settings/pantryLocations)
     ------------------------------------------------------------------------ */

  function subscribePantryLocations(onData, onError) {
    if (!init()) return () => {};
    return db
      .collection("settings")
      .doc("pantryLocations")
      .onSnapshot(
        (snap) => {
          const items =
            snap.exists && Array.isArray(snap.data()?.items) && snap.data().items.length
              ? snap.data().items
              : DEFAULT_PANTRY_LOCATIONS;
          onData(items);
        },
        (err) => onError && onError(err)
      );
  }

  async function savePantryLocations(items) {
    if (!init()) throw new Error("Firebase not initialized.");
    const clean = [...new Set((items || []).map((l) => String(l).trim()).filter(Boolean))];
    await db.collection("settings").doc("pantryLocations").set({ items: clean, updatedAt: nowIso() }, { merge: true });
  }

  async function renamePantryLocation(oldLoc, newLoc) {
    if (!init()) throw new Error("Firebase not initialized.");
    const from = String(oldLoc || "").trim();
    const to = String(newLoc || "").trim();
    if (!from || !to || from === to) return 0;

    const now = nowIso();
    const snap = await db.collection("pantry").get();
    const matching = snap.docs.filter((doc) => String(doc.data()?.location || "").trim() === from);

    const CHUNK = 400;
    for (let i = 0; i < matching.length; i += CHUNK) {
      const batch = db.batch();
      matching.slice(i, i + CHUNK).forEach((doc) => {
        batch.update(doc.ref, { location: to, updatedAt: now });
      });
      await batch.commit();
    }

    const locRef = db.collection("settings").doc("pantryLocations");
    const locSnap = await locRef.get();
    const current =
      locSnap.exists && Array.isArray(locSnap.data()?.items) && locSnap.data().items.length
        ? locSnap.data().items
        : DEFAULT_PANTRY_LOCATIONS;
    const nextList = [...new Set(current.map((l) => (l === from ? to : l)))];
    await locRef.set({ items: nextList, updatedAt: now }, { merge: true });

    return matching.length;
  }

  /* ------------------------------------------------------------------------
     Framework Defaults (settings/frameworks)
     ------------------------------------------------------------------------ */

  function subscribeFrameworkDefaults(onData, onError) {
    if (!init()) return () => {};
    return db
      .collection("settings")
      .doc("frameworks")
      .onSnapshot(
        (snap) => {
          const defaults =
            snap.exists && snap.data()?.defaults && typeof snap.data().defaults === "object"
              ? snap.data().defaults
              : {};
          onData(defaults);
        },
        (err) => onError && onError(err)
      );
  }

  async function setFrameworkDefault(frameworkId, recipeId) {
    if (!init()) throw new Error("Firebase not initialized.");
    const key = String(frameworkId || "").trim();
    if (!key) return;
    await db
      .collection("settings")
      .doc("frameworks")
      .set(
        {
          defaults: { [key]: recipeId ? String(recipeId) : null },
          updatedAt: nowIso(),
        },
        { merge: true }
      );
  }

  async function renameTag(oldTag, newTag) {
    if (!init()) throw new Error("Firebase not initialized.");
    const from = String(oldTag || "").trim();
    const to = String(newTag || "").trim();
    if (!from || !to || from === to) return 0;

    const now = nowIso();
    const snap = await db.collection("recipes").where("tags", "array-contains", from).get();
    const batch = db.batch();

    snap.docs.forEach((doc) => {
      const curr = Array.isArray(doc.data()?.tags) ? doc.data().tags : [];
      const next = [...new Set(curr.map((t) => (t === from ? to : t)))];
      batch.update(doc.ref, { tags: next, updatedAt: now });
    });

    const tagsRef = db.collection("settings").doc("tags");
    const tagsSnap = await tagsRef.get();
    const master = tagsSnap.exists && Array.isArray(tagsSnap.data()?.items) ? tagsSnap.data().items : DEFAULT_TAGS;
    const nextMaster = [...new Set(master.map((t) => (t === from ? to : t)))];
    batch.set(tagsRef, { items: nextMaster, updatedAt: now }, { merge: true });

    await batch.commit();
    return snap.size;
  }

  async function deleteTag(tagName, removeFromRecipes = true) {
    if (!init()) throw new Error("Firebase not initialized.");
    const target = String(tagName || "").trim();
    if (!target) return 0;

    const now = nowIso();
    const batch = db.batch();
    let count = 0;

    if (removeFromRecipes) {
      const snap = await db.collection("recipes").where("tags", "array-contains", target).get();
      count = snap.size;
      snap.docs.forEach((doc) => {
        const curr = Array.isArray(doc.data()?.tags) ? doc.data().tags : [];
        batch.update(doc.ref, { tags: curr.filter((t) => t !== target), updatedAt: now });
      });
    }

    const tagsRef = db.collection("settings").doc("tags");
    const tagsSnap = await tagsRef.get();
    const master = tagsSnap.exists && Array.isArray(tagsSnap.data()?.items) ? tagsSnap.data().items : DEFAULT_TAGS;
    batch.set(tagsRef, { items: master.filter((t) => t !== target), updatedAt: now }, { merge: true });

    await batch.commit();
    return count;
  }

  async function renameRecipeSource(oldSource, newSource) {
    if (!init()) throw new Error("Firebase not initialized.");
    const from = String(oldSource || "").trim();
    const to = String(newSource || "").trim();
    if (!from || from === to) return 0;

    const now = nowIso();
    const snap = await db.collection("recipes").get();
    const matching = snap.docs.filter((doc) => {
      const src = String(doc.data()?.meta?.sourceName || "").trim();
      return src === from;
    });

    const CHUNK = 400;
    for (let i = 0; i < matching.length; i += CHUNK) {
      const batch = db.batch();
      matching.slice(i, i + CHUNK).forEach((doc) => {
        batch.update(doc.ref, { "meta.sourceName": to, updatedAt: now });
      });
      await batch.commit();
    }

    return matching.length;
  }

  async function clearRecipeSource(sourceName) {
    return renameRecipeSource(sourceName, "");
  }

  async function batchUpdateRecipeIngredients(updates) {
    if (!init()) throw new Error("Firebase not initialized.");
    const list = Array.isArray(updates) ? updates.filter((u) => u && u.id && Array.isArray(u.ingredientGroups)) : [];
    if (!list.length) return 0;
    const now = nowIso();
    const CHUNK = 400;
    for (let i = 0; i < list.length; i += CHUNK) {
      const batch = db.batch();
      list.slice(i, i + CHUNK).forEach((u) => {
        batch.update(db.collection("recipes").doc(String(u.id)), {
          ingredientGroups: u.ingredientGroups,
          updatedAt: now,
        });
      });
      await batch.commit();
    }
    return list.length;
  }

  /* ------------------------------------------------------------------------
     Weekly Menu (weeklyMenu/current)
     ------------------------------------------------------------------------ */

  function subscribeWeeklyMenu(onData, onError) {
    if (!init()) return () => {};
    return db
      .collection("weeklyMenu")
      .doc("current")
      .onSnapshot(
        (snap) => {
          const data = snap.exists ? snap.data() : {};
          onData({
            recipeIds: Array.isArray(data.recipeIds) ? data.recipeIds : [],
            checkedGroceryKeys: Array.isArray(data.checkedGroceryKeys) ? data.checkedGroceryKeys : [],
          });
        },
        (err) => onError && onError(err)
      );
  }

  async function saveWeeklyMenu({ recipeIds, checkedGroceryKeys }) {
    if (!init()) throw new Error("Firebase not initialized.");
    const payload = { updatedAt: nowIso() };
    if (Array.isArray(recipeIds)) payload.recipeIds = recipeIds;
    if (Array.isArray(checkedGroceryKeys)) payload.checkedGroceryKeys = checkedGroceryKeys;
    await db.collection("weeklyMenu").doc("current").set(payload, { merge: true });
  }

  /* ------------------------------------------------------------------------
     Pantry & Freezer (pantry/{itemId})
     ------------------------------------------------------------------------ */

  function derivePantryStatus(qty) {
    const n = Number(qty);
    if (!Number.isFinite(n) || n <= 0) return "out";
    if (n <= 1) return "low";
    return "ok";
  }

  function normalizePantryItem(docId, data) {
    const raw = data || {};
    const numQty = typeof raw.qty === "number" && Number.isFinite(raw.qty)
      ? raw.qty
      : Number.isFinite(parseFloat(raw.qty))
      ? parseFloat(raw.qty)
      : 0;
    const clampedQty = Math.max(0, numQty);
    return {
      id: docId || raw.id || slugify(raw.name),
      name: String(raw.name || "").trim(),
      location: String(raw.location || "Pantry").trim(),
      qty: clampedQty,
      unit: String(raw.unit || "").trim(),
      status: derivePantryStatus(clampedQty),
      useSoon: Boolean(raw.useSoon),
      toMake: Boolean(raw.toMake),
      notes: String(raw.notes || "").trim(),
      recipeId: raw.recipeId ? String(raw.recipeId).trim() : "",
      updatedAt: raw.updatedAt || "",
    };
  }

  function subscribePantry(onData, onError) {
    if (!init()) return () => {};
    return db
      .collection("pantry")
      .orderBy("name")
      .onSnapshot(
        (snap) => {
          const items = snap.docs.map((d) => normalizePantryItem(d.id, d.data()));
          onData(items);
        },
        (err) => onError && onError(err)
      );
  }

  async function savePantryItem(item) {
    if (!init()) throw new Error("Firebase not initialized.");
    const id = item.id ? slugify(item.id) : slugify(`${item.location || "pantry"}-${item.name}`);
    const normalized = normalizePantryItem(id, item);
    const payload = {
      name: normalized.name,
      location: normalized.location,
      qty: normalized.qty,
      unit: normalized.unit,
      status: normalized.status,
      useSoon: normalized.useSoon,
      toMake: normalized.toMake,
      notes: normalized.notes,
      recipeId: normalized.recipeId,
      updatedAt: nowIso(),
    };
    await db.collection("pantry").doc(id).set(payload, { merge: true });
    return { id, ...payload };
  }

  async function deletePantryItem(id) {
    if (!init()) throw new Error("Firebase not initialized.");
    await db.collection("pantry").doc(String(id)).delete();
  }

  async function batchImportPantry(items) {
    if (!init()) throw new Error("Firebase not initialized.");
    const now = nowIso();
    const CHUNK = 400;
    for (let i = 0; i < items.length; i += CHUNK) {
      const slice = items.slice(i, i + CHUNK);
      const batch = db.batch();
      for (const raw of slice) {
        const id = raw.id ? slugify(raw.id) : slugify(`${raw.location || "pantry"}-${raw.name}`);
        const norm = normalizePantryItem(id, raw);
        batch.set(
          db.collection("pantry").doc(id),
          {
            name: norm.name,
            location: norm.location,
            qty: norm.qty,
            unit: norm.unit,
            status: norm.status,
            useSoon: norm.useSoon,
            toMake: norm.toMake,
            notes: norm.notes,
            recipeId: norm.recipeId,
            updatedAt: now,
          },
          { merge: true }
        );
      }
      await batch.commit();
    }
  }

  /* ------------------------------------------------------------------------
     Shopping & Household Lists (lists/{listId} — Admin Read/Write Only)
     ------------------------------------------------------------------------ */

  function normalizeListItem(raw, idx = 0) {
    const item = typeof raw === "string" ? { text: raw } : raw || {};
    return {
      id: String(item.id || `li-${Date.now()}-${idx}`),
      text: String(item.text || "").trim(),
      note: String(item.note || "").trim(),
      checked: Boolean(item.checked),
      addedAt: item.addedAt || "",
      source: String(item.source || "").trim(),
    };
  }

  function normalizeList(docId, data) {
    const raw = data || {};
    const items = (Array.isArray(raw.items) ? raw.items : [])
      .map((it, idx) => normalizeListItem(it, idx))
      .filter((it) => it.text);
    const dedupCI = (arr, limit = 100) => {
      const seen = new Set();
      const out = [];
      for (const v of Array.isArray(arr) ? arr : []) {
        const clean = String(v || "").trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(clean);
        if (out.length >= limit) break;
      }
      return out;
    };
    const sortMode = ["manual", "alpha", "newest"].includes(raw.sortMode) ? raw.sortMode : "manual";
    return {
      id: docId || raw.id || slugify(raw.name || "grocery"),
      name: String(raw.name || "Grocery").trim() || "Grocery",
      order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : 0,
      sortMode,
      items,
      favorites: dedupCI(raw.favorites, 120),
      recents: dedupCI(raw.recents, 35),
      createdAt: raw.createdAt || "",
      updatedAt: raw.updatedAt || "",
    };
  }

  function subscribeLists(onData, onError) {
    if (!init()) return () => {};
    return db.collection("lists").onSnapshot(
      (snap) => {
        const lists = snap.docs
          .map((d) => normalizeList(d.id, d.data()))
          .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
        onData(lists);
      },
      (err) => onError && onError(err)
    );
  }

  async function saveList(list) {
    if (!init()) throw new Error("Firebase not initialized.");
    const id = list.id ? slugify(list.id) : slugify(list.name || "list");
    const norm = normalizeList(id, list);
    const now = nowIso();
    const payload = {
      name: norm.name,
      order: norm.order,
      sortMode: norm.sortMode,
      items: norm.items,
      favorites: norm.favorites,
      recents: norm.recents,
      createdAt: norm.createdAt || now,
      updatedAt: now,
    };
    await db.collection("lists").doc(id).set(payload, { merge: true });
    return { id, ...payload };
  }

  async function deleteList(listId) {
    if (!init()) throw new Error("Firebase not initialized.");
    await db.collection("lists").doc(String(listId)).delete();
  }

  /* ------------------------------------------------------------------------
     Admin Editors (admins/{email}) & Full JSON Backup / Restore
     ------------------------------------------------------------------------ */

  function subscribeAdmins(onData, onError) {
    if (!init()) return () => {};
    return db.collection("admins").onSnapshot(
      (snap) => onData(snap.docs.map((d) => ({ email: d.id, ...d.data() }))),
      (err) => onError && onError(err)
    );
  }

  async function saveAdmin(email, { name = "" } = {}) {
    if (!init()) throw new Error("Firebase not initialized.");
    const cleanEmail = String(email || "").trim().toLowerCase();
    await db.collection("admins").doc(cleanEmail).set({ name, updatedAt: nowIso() }, { merge: true });
  }

  async function removeAdmin(email) {
    if (!init()) throw new Error("Firebase not initialized.");
    await db.collection("admins").doc(String(email || "").trim().toLowerCase()).delete();
  }

  async function exportAllData() {
    if (!init()) throw new Error("Firebase not initialized.");
    const [recipesSnap, pantrySnap, tagsSnap, locSnap, fwSnap, menuSnap, listsSnap] = await Promise.all([
      db.collection("recipes").get(),
      db.collection("pantry").get(),
      db.collection("settings").doc("tags").get(),
      db.collection("settings").doc("pantryLocations").get(),
      db.collection("settings").doc("frameworks").get(),
      db.collection("weeklyMenu").doc("current").get(),
      db.collection("lists").get().catch(() => ({ docs: [] })),
    ]);

    return {
      schemaVersion: 1,
      app: "moser-mix-and-make",
      exportedAt: nowIso(),
      recipes: recipesSnap.docs.map((d) => normalizeRecipe(d.id, d.data())),
      pantry: pantrySnap.docs.map((d) => normalizePantryItem(d.id, d.data())),
      lists: (listsSnap.docs || []).map((d) => normalizeList(d.id, d.data())),
      settings: {
        tags: tagsSnap.exists ? tagsSnap.data() : { items: DEFAULT_TAGS },
        pantryLocations: locSnap.exists ? locSnap.data() : { items: DEFAULT_PANTRY_LOCATIONS },
        frameworks: fwSnap.exists ? fwSnap.data() : { defaults: {} },
      },
      weeklyMenu: menuSnap.exists ? menuSnap.data() : { recipeIds: [], checkedGroceryKeys: [] },
    };
  }

  async function restoreBackup(bundle) {
    if (!init()) throw new Error("Firebase not initialized.");
    if (!bundle || typeof bundle !== "object") throw new Error("Invalid backup JSON.");

    const counts = { recipes: 0, pantry: 0, tags: 0, weeklyMenu: false };

    if (Array.isArray(bundle.recipes) && bundle.recipes.length) {
      await batchImportRecipes(bundle.recipes);
      counts.recipes = bundle.recipes.length;
    }

    if (Array.isArray(bundle.pantry) && bundle.pantry.length) {
      await batchImportPantry(bundle.pantry);
      counts.pantry = bundle.pantry.length;
    }

    if (Array.isArray(bundle.lists) && bundle.lists.length) {
      for (const l of bundle.lists) {
        await saveList(l);
      }
      counts.lists = bundle.lists.length;
    }

    const tagItems = bundle.settings?.tags?.items;
    if (Array.isArray(tagItems) && tagItems.length) {
      await saveMasterTags(tagItems);
      counts.tags = tagItems.length;
    }

    const locItems = bundle.settings?.pantryLocations?.items;
    if (Array.isArray(locItems) && locItems.length) {
      await savePantryLocations(locItems);
    }

    const fwDefaults = bundle.settings?.frameworks?.defaults;
    if (fwDefaults && typeof fwDefaults === "object") {
      await db
        .collection("settings")
        .doc("frameworks")
        .set({ defaults: fwDefaults, updatedAt: nowIso() }, { merge: true });
    }

    if (bundle.weeklyMenu && Array.isArray(bundle.weeklyMenu.recipeIds)) {
      await saveWeeklyMenu({
        recipeIds: bundle.weeklyMenu.recipeIds,
        checkedGroceryKeys: Array.isArray(bundle.weeklyMenu.checkedGroceryKeys)
          ? bundle.weeklyMenu.checkedGroceryKeys
          : [],
      });
      counts.weeklyMenu = true;
    }

    return counts;
  }

  window.MoserDB = {
    DEFAULT_TAGS,
    DEFAULT_PANTRY_LOCATIONS,
    init,
    slugify,
    onAuthChange,
    signInWithGoogle,
    signOut,
    subscribeRecipes,
    saveRecipe,
    deleteRecipe,
    setRecipeFavorite,
    saveRecipeCookLog,
    batchImportRecipes,
    subscribeMasterTags,
    saveMasterTags,
    subscribePantryLocations,
    savePantryLocations,
    renamePantryLocation,
    subscribeFrameworkDefaults,
    setFrameworkDefault,
    renameTag,
    deleteTag,
    renameRecipeSource,
    clearRecipeSource,
    batchUpdateRecipeIngredients,
    subscribeWeeklyMenu,
    saveWeeklyMenu,
    subscribePantry,
    derivePantryStatus,
    savePantryItem,
    deletePantryItem,
    batchImportPantry,
    normalizeList,
    subscribeLists,
    saveList,
    deleteList,
    subscribeAdmins,
    saveAdmin,
    removeAdmin,
    exportAllData,
    restoreBackup,
  };
})();
