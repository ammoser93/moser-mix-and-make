/* ==========================================================================
   Moser Mix & Make — Weekly Menu Illustrations & Clean Plate Fallback
   Maps Weekly Menu recipe IDs to lightweight storybook watercolor JPEGs in
   images/menu/ (zero Firestore/backup bloat), falling back to a single clean
   plate, fork & knife icon for any brand-new recipe without a picture yet.
   ========================================================================== */

(function () {
  const MENU_IMAGES = {
    "au-gratin-potatoes": "images/menu/au-gratin-potatoes.jpg",
    "banana-bread-no-refined-sugar": "images/menu/banana-bread-no-refined-sugar.jpg",
    "basic-box-mac-cheese": "images/menu/basic-box-mac-cheese.jpg",
    "basic-burgers": "images/menu/basic-burgers.jpg",
    "basic-buttered-noodles": "images/menu/basic-buttered-noodles.jpg",
    "basic-chicken-nuggets-frozen": "images/menu/basic-chicken-nuggets-frozen.jpg",
    "basic-corn": "images/menu/basic-corn.jpg",
    "basic-corn-dogs-frozen": "images/menu/basic-corn-dogs-frozen.jpg",
    "basic-deli-meat-sandwiches": "images/menu/basic-deli-meat-sandwiches.jpg",
    "basic-eggs-bacon-toast": "images/menu/basic-eggs-bacon-toast.jpg",
    "basic-eggs-sausage": "images/menu/basic-eggs-sausage.jpg",
    "basic-english-muffin-naan-pizzas": "images/menu/basic-english-muffin-naan-pizzas.jpg",
    "basic-fish-sticks": "images/menu/basic-fish-sticks.jpg",
    "basic-french-toast-sticks": "images/menu/basic-french-toast-sticks.jpg",
    "basic-frozen-pizza": "images/menu/basic-frozen-pizza.jpg",
    "basic-grilled-cheese": "images/menu/basic-grilled-cheese.jpg",
    "basic-hot-dogs": "images/menu/basic-hot-dogs.jpg",
    "basic-mixed-veggies": "images/menu/basic-mixed-veggies.jpg",
    "basic-oatmeal": "images/menu/basic-oatmeal.jpg",
    "basic-pancake-sausage-on-a-stick": "images/menu/basic-pancake-sausage-on-a-stick.jpg",
    "basic-pancakes": "images/menu/basic-pancakes.jpg",
    "basic-peas": "images/menu/basic-peas.jpg",
    "basic-potato-wedges": "images/menu/basic-potato-wedges.jpg",
    "basic-pulled-pork-sandwiches": "images/menu/basic-pulled-pork-sandwiches.jpg",
    "basic-quesadillas": "images/menu/basic-quesadillas.jpg",
    "basic-rotisserie-chicken": "images/menu/basic-rotisserie-chicken.jpg",
    "basic-shrimp-night": "images/menu/basic-shrimp-night.jpg",
    "basic-snack-plate-kid-charcuterie": "images/menu/basic-snack-plate-kid-charcuterie.jpg",
    "basic-tacos": "images/menu/basic-tacos.jpg",
    "basic-yogurt-granola-parfaits": "images/menu/basic-yogurt-granola-parfaits.jpg",
    "breakfast-pizza": "images/menu/breakfast-pizza.jpg",
    "cajun-chicken-pasta": "images/menu/cajun-chicken-pasta.jpg",
    "cheeseburger-casserole": "images/menu/cheeseburger-casserole.jpg",
    "chicken-enchiladas": "images/menu/chicken-enchiladas.jpg",
    "chicken-spaghetti": "images/menu/chicken-spaghetti.jpg",
    "chocolate-chip-pancakes": "images/menu/chocolate-chip-pancakes.jpg",
    "crockpot-mac-and-cheese": "images/menu/crockpot-mac-and-cheese.jpg",
    "dlgs-chicken-tenders": "images/menu/dlgs-chicken-tenders.jpg",
    "egg-casserole": "images/menu/egg-casserole.jpg",
    "french-toast": "images/menu/french-toast.jpg",
    "goulash": "images/menu/goulash.jpg",
    "granola-cereal": "images/menu/granola-cereal.jpg",
    "ground-beef-sausage-gravy": "images/menu/ground-beef-sausage-gravy.jpg",
    "hamburger-helper": "images/menu/hamburger-helper.jpg",
    "hamburger-noodle-bake": "images/menu/hamburger-noodle-bake.jpg",
    "homemade-fries": "images/menu/homemade-fries.jpg",
    "jess-spicy-whipped-sweet-potatoes": "images/menu/jess-spicy-whipped-sweet-potatoes.jpg",
    "lasagna": "images/menu/lasagna.jpg",
    "macaroni-and-tomato-juice": "images/menu/macaroni-and-tomato-juice.jpg",
    "maple-glazed-chicken": "images/menu/maple-glazed-chicken.jpg",
    "no-bake-energy-bites": "images/menu/no-bake-energy-bites.jpg",
    "no-prep-sourdough-discard-pizza": "images/menu/no-prep-sourdough-discard-pizza.jpg",
    "peanut-butter-and-jelly": "images/menu/peanut-butter-and-jelly.jpg",
    "pizza-dough-50-50": "images/menu/pizza-dough-50-50.jpg",
    "pizza-dough-regular-flour": "images/menu/pizza-dough-regular-flour.jpg",
    "pollyeyes-breadsticks": "images/menu/pollyeyes-breadsticks.jpg",
    "quick-drop-biscuits": "images/menu/quick-drop-biscuits.jpg",
    "roasted-sweet-potato-wedges": "images/menu/roasted-sweet-potato-wedges.jpg",
    "sausage-and-cheese-muffins": "images/menu/sausage-and-cheese-muffins.jpg",
    "sausage-gravy": "images/menu/sausage-gravy.jpg",
    "scalloped-potatoes-and-ham": "images/menu/scalloped-potatoes-and-ham.jpg",
    "school-chili": "images/menu/school-chili.jpg",
    "simple-meatballs": "images/menu/simple-meatballs.jpg",
    "sourdough-discard-pancakes": "images/menu/sourdough-discard-pancakes.jpg",
    "spaghetti-grandma-moser-spurghetti": "images/menu/spaghetti-grandma-moser-spurghetti.jpg",
    "spinach-alfredo-lasagna": "images/menu/spinach-alfredo-lasagna.jpg",
    "sweet-and-sour-meatloaf": "images/menu/sweet-and-sour-meatloaf.jpg",
    "the-best-green-beans": "images/menu/the-best-green-beans.jpg",
    "waffles": "images/menu/waffles.jpg",
    "whole-food-stovetop-chili": "images/menu/whole-food-stovetop-chili.jpg",
    "zucchini-bread-tina": "images/menu/zucchini-bread-tina.jpg",
  };

  const FALLBACK_SVG = `
    <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
      <rect width="320" height="200" fill="var(--bg-subtle)"/>
      <!-- Plate -->
      <circle cx="160" cy="100" r="62" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="2.2"/>
      <circle cx="160" cy="100" r="44" stroke="var(--rule)" stroke-width="1.5"/>
      <!-- Fork (left) -->
      <g stroke="var(--ink-muted)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M70 52 L70 84 C70 92, 76 96, 82 96 C88 96, 94 92, 94 84 L94 52"/>
        <path d="M78 52 L78 82"/>
        <path d="M86 52 L86 82"/>
        <path d="M82 96 L82 150"/>
      </g>
      <!-- Knife (right) -->
      <g stroke="var(--ink-muted)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M238 150 L238 52 C248 56, 252 72, 250 96 C249 102, 244 106, 238 108"/>
      </g>
    </svg>`;

  function escapeAttr(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function getMenuImageUrl(recipe) {
    if (!recipe) return "";
    if (recipe.imageUrl) return recipe.imageUrl;
    if (recipe.id && MENU_IMAGES[recipe.id]) return MENU_IMAGES[recipe.id];
    return "";
  }

  function renderIcon() {
    return FALLBACK_SVG;
  }

  function renderMenuMedia(recipe) {
    const src = getMenuImageUrl(recipe);
    if (src) {
      return `<img class="menu-card__art" src="${escapeAttr(src)}" alt="${escapeAttr(recipe?.title || "")}" loading="lazy" style="object-fit:cover;" />`;
    }
    return FALLBACK_SVG;
  }

  window.MoserDishIcons = {
    MENU_IMAGES,
    FALLBACK_SVG,
    getMenuImageUrl,
    renderIcon,
    renderMenuMedia,
  };
})();
