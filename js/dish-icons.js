/* ==========================================================================
   Moser Mix & Make — Weekly Menu Illustrations & Clean Plate Fallback
   Maps Weekly Menu recipe IDs to lightweight storybook watercolor JPEGs in
   assets/menu/ (zero Firestore/backup bloat), falling back to a single clean
   plate, fork & knife icon for any brand-new recipe without a picture yet.
   ========================================================================== */

(function () {
  const MENU_IMAGES = {
    "au-gratin-potatoes": "assets/menu/au-gratin-potatoes.jpg",
    "banana-bread-no-refined-sugar": "assets/menu/banana-bread-no-refined-sugar.jpg",
    "basic-box-mac-cheese": "assets/menu/basic-box-mac-cheese.jpg",
    "basic-burgers": "assets/menu/basic-burgers.jpg",
    "basic-buttered-noodles": "assets/menu/basic-buttered-noodles.jpg",
    "basic-chicken-nuggets-frozen": "assets/menu/basic-chicken-nuggets-frozen.jpg",
    "basic-corn": "assets/menu/basic-corn.jpg",
    "basic-corn-dogs-frozen": "assets/menu/basic-corn-dogs-frozen.jpg",
    "basic-deli-meat-sandwiches": "assets/menu/basic-deli-meat-sandwiches.jpg",
    "basic-eggs-bacon-toast": "assets/menu/basic-eggs-bacon-toast.jpg",
    "basic-eggs-sausage": "assets/menu/basic-eggs-sausage.jpg",
    "basic-english-muffin-naan-pizzas": "assets/menu/basic-english-muffin-naan-pizzas.jpg",
    "basic-fish-sticks": "assets/menu/basic-fish-sticks.jpg",
    "basic-french-toast-sticks": "assets/menu/basic-french-toast-sticks.jpg",
    "basic-frozen-pizza": "assets/menu/basic-frozen-pizza.jpg",
    "basic-grilled-cheese": "assets/menu/basic-grilled-cheese.jpg",
    "basic-hot-dogs": "assets/menu/basic-hot-dogs.jpg",
    "basic-mixed-veggies": "assets/menu/basic-mixed-veggies.jpg",
    "basic-oatmeal": "assets/menu/basic-oatmeal.jpg",
    "basic-pancake-sausage-on-a-stick": "assets/menu/basic-pancake-sausage-on-a-stick.jpg",
    "basic-pancakes": "assets/menu/basic-pancakes.jpg",
    "basic-peas": "assets/menu/basic-peas.jpg",
    "basic-potato-wedges": "assets/menu/basic-potato-wedges.jpg",
    "basic-pulled-pork-sandwiches": "assets/menu/basic-pulled-pork-sandwiches.jpg",
    "basic-quesadillas": "assets/menu/basic-quesadillas.jpg",
    "basic-rotisserie-chicken": "assets/menu/basic-rotisserie-chicken.jpg",
    "basic-shrimp-night": "assets/menu/basic-shrimp-night.jpg",
    "basic-snack-plate-kid-charcuterie": "assets/menu/basic-snack-plate-kid-charcuterie.jpg",
    "basic-tacos": "assets/menu/basic-tacos.jpg",
    "basic-yogurt-granola-parfaits": "assets/menu/basic-yogurt-granola-parfaits.jpg",
    "brad-s-chili": "assets/menu/brad-s-chili.jpg",
    "breakfast-pizza": "assets/menu/breakfast-pizza.jpg",
    "cajun-chicken-pasta": "assets/menu/cajun-chicken-pasta.jpg",
    "cheeseburger-casserole": "assets/menu/cheeseburger-casserole.jpg",
    "chicken-enchiladas": "assets/menu/chicken-enchiladas.jpg",
    "chicken-spaghetti": "assets/menu/chicken-spaghetti.jpg",
    "chocolate-chip-pancakes": "assets/menu/chocolate-chip-pancakes.jpg",
    "copycat-condensed-tomato-soup": "assets/menu/copycat-condensed-tomato-soup.jpg",
    "crockpot-mac-and-cheese": "assets/menu/crockpot-mac-and-cheese.jpg",
    "dad-s-sloppy-joe": "assets/menu/dad-s-sloppy-joe.jpg",
    "dlgs-chicken-tenders": "assets/menu/dlgs-chicken-tenders.jpg",
    "dough-guy-pizza": "assets/menu/dough-guy-pizza.jpg",
    "egg-casserole": "assets/menu/egg-casserole.jpg",
    "english-muffins": "assets/menu/english-muffins.jpg",
    "french-toast": "assets/menu/french-toast.jpg",
    "golden-immune-boosting-chicken-noodle-soup": "assets/menu/golden-immune-boosting-chicken-noodle-soup.jpg",
    "goulash": "assets/menu/goulash.jpg",
    "granola-cereal": "assets/menu/granola-cereal.jpg",
    "ground-beef-sausage-gravy": "assets/menu/ground-beef-sausage-gravy.jpg",
    "hamburger-helper": "assets/menu/hamburger-helper.jpg",
    "hamburger-noodle-bake": "assets/menu/hamburger-noodle-bake.jpg",
    "homemade-fries": "assets/menu/homemade-fries.jpg",
    "jess-spicy-whipped-sweet-potatoes": "assets/menu/jess-spicy-whipped-sweet-potatoes.jpg",
    "lasagna": "assets/menu/lasagna.jpg",
    "macaroni-and-tomato-juice": "assets/menu/macaroni-and-tomato-juice.jpg",
    "maple-glazed-chicken": "assets/menu/maple-glazed-chicken.jpg",
    "no-bake-energy-bites": "assets/menu/no-bake-energy-bites.jpg",
    "no-prep-sourdough-discard-pizza": "assets/menu/no-prep-sourdough-discard-pizza.jpg",
    "peanut-butter-and-jelly": "assets/menu/peanut-butter-and-jelly.jpg",
    "pizza-dough-50-50": "assets/menu/pizza-dough-50-50.jpg",
    "pizza-dough-regular-flour": "assets/menu/pizza-dough-regular-flour.jpg",
    "pollyeyes-breadsticks": "assets/menu/pollyeyes-breadsticks.jpg",
    "quick-drop-biscuits": "assets/menu/quick-drop-biscuits.jpg",
    "roasted-sweet-potato-wedges": "assets/menu/roasted-sweet-potato-wedges.jpg",
    "salted-maple-espresso-cinnamon-rolls": "assets/menu/salted-maple-espresso-cinnamon-rolls.jpg",
    "sausage-and-cheese-muffins": "assets/menu/sausage-and-cheese-muffins.jpg",
    "sausage-gravy": "assets/menu/sausage-gravy.jpg",
    "scalloped-potatoes-and-ham": "assets/menu/scalloped-potatoes-and-ham.jpg",
    "school-chili": "assets/menu/school-chili.jpg",
    "simple-meatballs": "assets/menu/simple-meatballs.jpg",
    "sourdough-discard-mini-muffins": "assets/menu/sourdough-discard-mini-muffins.jpg",
    "sourdough-discard-pancakes": "assets/menu/sourdough-discard-pancakes.jpg",
    "spaghetti-grandma-moser-spurghetti": "assets/menu/spaghetti-grandma-moser-spurghetti.jpg",
    "spinach-alfredo-lasagna": "assets/menu/spinach-alfredo-lasagna.jpg",
    "sweet-and-sour-meatloaf": "assets/menu/sweet-and-sour-meatloaf.jpg",
    "the-best-ever-fluffy-pancakes": "assets/menu/the-best-ever-fluffy-pancakes.jpg",
    "the-best-green-beans": "assets/menu/the-best-green-beans.jpg",
    "waffles": "assets/menu/waffles.jpg",
    "whole-food-stovetop-chili": "assets/menu/whole-food-stovetop-chili.jpg",
    "zucchini-bread-tina": "assets/menu/zucchini-bread-tina.jpg",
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
