/* ==========================================================================
   Moser Mix & Make — Kid-Friendly Menu Dish Icons (SVG Library + Auto-Match)
   Lightweight inline SVGs designed in the warm Kindle palette so kids can
   instantly recognize meals on the Weekly Menu with zero image bloat.
   ========================================================================== */

(function () {
  const ICONS = [
    {
      id: "pizza",
      label: "Pizza",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <circle cx="160" cy="102" r="70" fill="#D59A54" stroke="#9B662B" stroke-width="2.5"/>
          <circle cx="160" cy="102" r="59" fill="#B94832"/>
          <circle cx="160" cy="102" r="54" fill="#F2D07D"/>
          <path d="M160 32 L160 172 M90 102 L230 102 M111 53 L209 151 M209 53 L111 151" stroke="#9B662B" stroke-width="1.5" opacity="0.5"/>
          <circle cx="138" cy="76" r="10" fill="#B63F2E" stroke="#8F2D20" stroke-width="1.4"/>
          <circle cx="182" cy="74" r="10" fill="#B63F2E" stroke="#8F2D20" stroke-width="1.4"/>
          <circle cx="192" cy="112" r="10" fill="#B63F2E" stroke="#8F2D20" stroke-width="1.4"/>
          <circle cx="158" cy="134" r="10" fill="#B63F2E" stroke="#8F2D20" stroke-width="1.4"/>
          <circle cx="126" cy="116" r="10" fill="#B63F2E" stroke="#8F2D20" stroke-width="1.4"/>
          <circle cx="158" cy="98" r="9" fill="#B63F2E" stroke="#8F2D20" stroke-width="1.4"/>
          <ellipse cx="164" cy="64" rx="7" ry="4" transform="rotate(-20 164 64)" fill="#4D7A52"/>
          <ellipse cx="142" cy="116" rx="7" ry="4" transform="rotate(25 142 116)" fill="#4D7A52"/>
          <ellipse cx="178" cy="128" rx="7" ry="4" transform="rotate(-30 178 128)" fill="#4D7A52"/>
        </svg>`,
    },
    {
      id: "chili",
      label: "Chili & Soup",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <path d="M134 52 C128 42, 140 34, 134 24" stroke="var(--ink-muted)" stroke-width="2.5" stroke-linecap="round" opacity="0.65"/>
          <path d="M160 48 C154 36, 166 28, 160 18" stroke="var(--ink-muted)" stroke-width="2.5" stroke-linecap="round" opacity="0.75"/>
          <path d="M186 52 C180 42, 192 34, 186 24" stroke="var(--ink-muted)" stroke-width="2.5" stroke-linecap="round" opacity="0.65"/>
          <ellipse cx="160" cy="156" rx="78" ry="14" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <path d="M84 96 C84 148, 114 160, 160 160 C206 160, 236 148, 236 96 Z" fill="#8C4A32" stroke="#5E2F1E" stroke-width="2.4"/>
          <ellipse cx="160" cy="96" rx="76" ry="22" fill="#A83E28" stroke="#5E2F1E" stroke-width="2.2"/>
          <ellipse cx="160" cy="97" rx="68" ry="17" fill="#94321F"/>
          <circle cx="126" cy="98" r="6" fill="#6E281B"/>
          <circle cx="192" cy="96" r="6" fill="#6E281B"/>
          <circle cx="144" cy="105" r="5" fill="#7D321E"/>
          <path d="M132 90 L146 95 M172 90 L186 94 M142 102 L156 104 M168 102 L182 100" stroke="#F0BE4C" stroke-width="3.2" stroke-linecap="round"/>
          <ellipse cx="160" cy="94" rx="16" ry="9" fill="#FDF9F0" stroke="#E5D8C0" stroke-width="1.4"/>
          <circle cx="156" cy="93" r="2.2" fill="#4E7A52"/>
          <circle cx="164" cy="95" r="2.2" fill="#4E7A52"/>
          <circle cx="160" cy="90" r="2" fill="#4E7A52"/>
        </svg>`,
    },
    {
      id: "spaghetti",
      label: "Spaghetti & Pasta",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <ellipse cx="160" cy="126" rx="92" ry="44" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="2"/>
          <ellipse cx="160" cy="126" rx="76" ry="34" stroke="var(--rule)" stroke-width="1.2"/>
          <path d="M98 124 C112 88, 208 88, 222 124 C210 144, 110 144, 98 124 Z" fill="#ECC975" stroke="#C59C43" stroke-width="2"/>
          <path d="M108 118 C132 102, 188 102, 212 118 M112 128 C140 116, 180 116, 208 128 M120 108 C145 96, 175 96, 200 108" stroke="#C59C43" stroke-width="2.2" stroke-linecap="round"/>
          <ellipse cx="160" cy="112" rx="44" ry="18" fill="#BD432D" opacity="0.94"/>
          <circle cx="136" cy="106" r="14" fill="#7C4128" stroke="#532A18" stroke-width="1.8"/>
          <circle cx="170" cy="98" r="15" fill="#88482D" stroke="#532A18" stroke-width="1.8"/>
          <circle cx="186" cy="116" r="13" fill="#7C4128" stroke="#532A18" stroke-width="1.8"/>
          <circle cx="152" cy="114" r="3" fill="#F8EED8"/>
          <circle cx="164" cy="118" r="2.5" fill="#F8EED8"/>
          <circle cx="144" cy="98" r="2.5" fill="#F8EED8"/>
          <ellipse cx="160" cy="84" rx="10" ry="5" transform="rotate(-18 160 84)" fill="#4D7A52"/>
          <ellipse cx="171" cy="85" rx="9" ry="4.5" transform="rotate(22 171 85)" fill="#629067"/>
        </svg>`,
    },
    {
      id: "casserole",
      label: "Skillet & Casserole",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <rect x="228" y="96" width="50" height="16" rx="8" fill="#3B3A37"/>
          <circle cx="268" cy="104" r="3.5" fill="var(--bg-subtle)"/>
          <rect x="64" y="54" width="174" height="100" rx="28" fill="#3B3A37" stroke="#252422" stroke-width="2"/>
          <rect x="76" y="66" width="150" height="76" rx="20" fill="#E39D46"/>
          <rect x="86" y="76" width="130" height="56" rx="14" fill="#D47032" opacity="0.72"/>
          <path d="M98 92 C110 82, 124 98, 136 88 C148 78, 162 96, 174 86 C186 78, 198 94, 206 88" stroke="#F6DC8C" stroke-width="6" stroke-linecap="round"/>
          <path d="M98 114 C112 104, 128 122, 144 112 C160 102, 174 120, 190 110 C198 105, 204 112, 208 110" stroke="#F6DC8C" stroke-width="6" stroke-linecap="round"/>
          <circle cx="118" cy="102" r="6" fill="#7A4024"/>
          <circle cx="152" cy="102" r="7" fill="#7A4024"/>
          <circle cx="186" cy="99" r="6" fill="#7A4024"/>
          <circle cx="136" cy="120" r="5" fill="#B8432E"/>
          <circle cx="172" cy="118" r="5" fill="#B8432E"/>
          <ellipse cx="160" cy="100" rx="7" ry="3.8" transform="rotate(-15 160 100)" fill="#4D7A52"/>
        </svg>`,
    },
    {
      id: "burger",
      label: "Burger & Cheeseburger",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <ellipse cx="160" cy="154" rx="88" ry="15" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <rect x="92" y="132" width="136" height="20" rx="9" fill="#D59A54" stroke="#9B662B" stroke-width="2"/>
          <rect x="86" y="112" width="148" height="22" rx="10" fill="#6F3C23" stroke="#4D2715" stroke-width="2"/>
          <path d="M88 112 L232 112 L208 128 L178 112 L146 128 L114 112 Z" fill="#F2C349" stroke="#C69422" stroke-width="1.6"/>
          <rect x="92" y="102" width="136" height="11" rx="5" fill="#C44530"/>
          <path d="M84 102 C96 92, 110 108, 124 98 C138 88, 152 108, 166 98 C180 88, 194 108, 208 98 C220 90, 230 102, 236 98" stroke="#538457" stroke-width="8" stroke-linecap="round"/>
          <path d="M90 96 C90 48, 230 48, 230 96 Z" fill="#DDA15B" stroke="#9B662B" stroke-width="2.2"/>
          <ellipse cx="132" cy="70" rx="4" ry="2.2" transform="rotate(-18 132 70)" fill="#FBF3DF"/>
          <ellipse cx="160" cy="64" rx="4.2" ry="2.2" fill="#FBF3DF"/>
          <ellipse cx="188" cy="70" rx="4" ry="2.2" transform="rotate(18 188 70)" fill="#FBF3DF"/>
          <ellipse cx="146" cy="80" rx="3.8" ry="2" transform="rotate(12 146 80)" fill="#FBF3DF"/>
          <ellipse cx="176" cy="80" rx="3.8" ry="2" transform="rotate(-12 176 80)" fill="#FBF3DF"/>
        </svg>`,
    },
    {
      id: "tacos",
      label: "Tacos",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <ellipse cx="160" cy="150" rx="96" ry="18" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <path d="M84 138 C84 82, 174 82, 174 138 Z" fill="#DDB46D" stroke="#A67C37" stroke-width="2.2"/>
          <path d="M96 116 C114 98, 146 98, 162 116" stroke="#537B58" stroke-width="7" stroke-linecap="round"/>
          <circle cx="118" cy="112" r="4.5" fill="#B64937"/>
          <circle cx="138" cy="109" r="4.5" fill="#B64937"/>
          <path d="M144 144 C144 86, 236 86, 236 144 Z" fill="#E9C57E" stroke="#A67C37" stroke-width="2.2"/>
          <path d="M158 120 C178 102, 206 102, 222 120" stroke="#537B58" stroke-width="7" stroke-linecap="round"/>
          <path d="M168 124 C184 114, 200 114, 214 124" stroke="#E8B03F" stroke-width="4.5" stroke-linecap="round"/>
          <circle cx="182" cy="115" r="4.5" fill="#B64937"/>
          <circle cx="202" cy="118" r="4" fill="#B64937"/>
          <circle cx="170" cy="130" r="2.2" fill="#A67C37" opacity="0.5"/>
          <circle cx="196" cy="133" r="2.2" fill="#A67C37" opacity="0.5"/>
        </svg>`,
    },
    {
      id: "chicken",
      label: "Chicken & Roast",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <circle cx="160" cy="104" r="68" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="2"/>
          <circle cx="160" cy="104" r="56" stroke="var(--rule)" stroke-width="1.2" stroke-dasharray="3 4"/>
          <path d="M180 112 L206 124" stroke="#F3E9D2" stroke-width="11" stroke-linecap="round"/>
          <circle cx="208" cy="120" r="6" fill="#F3E9D2" stroke="#C9BCA0" stroke-width="1.2"/>
          <circle cx="204" cy="129" r="6" fill="#F3E9D2" stroke="#C9BCA0" stroke-width="1.2"/>
          <ellipse cx="148" cy="98" rx="38" ry="25" transform="rotate(18 148 98)" fill="#BA6B3C" stroke="#854520" stroke-width="2"/>
          <ellipse cx="142" cy="92" rx="20" ry="9" transform="rotate(18 142 92)" fill="#DC9A63" opacity="0.72"/>
          <circle cx="192" cy="78" r="15" fill="#EBC85B" stroke="#C59D31" stroke-width="2"/>
          <circle cx="192" cy="78" r="10" stroke="#FDFBF7" stroke-width="1.4" stroke-dasharray="4 3"/>
          <path d="M118 134 C140 126, 168 128, 188 138" stroke="#4F7454" stroke-width="5.5" stroke-linecap="round"/>
          <circle cx="122" cy="120" r="8" fill="#D5A664"/>
        </svg>`,
    },
    {
      id: "fries",
      label: "Fries & Potatoes",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <rect x="116" y="42" width="14" height="78" rx="4" transform="rotate(-12 116 42)" fill="#E7B94B" stroke="#B68724" stroke-width="1.8"/>
          <rect x="134" y="34" width="14" height="84" rx="4" transform="rotate(-4 134 34)" fill="#F2CA5E" stroke="#B68724" stroke-width="1.8"/>
          <rect x="153" y="30" width="14" height="88" rx="4" fill="#E7B94B" stroke="#B68724" stroke-width="1.8"/>
          <rect x="171" y="35" width="14" height="84" rx="4" transform="rotate(5 171 35)" fill="#F2CA5E" stroke="#B68724" stroke-width="1.8"/>
          <rect x="188" y="44" width="14" height="76" rx="4" transform="rotate(13 188 44)" fill="#E7B94B" stroke="#B68724" stroke-width="1.8"/>
          <path d="M104 94 L216 94 L200 162 C199 166, 195 168, 190 168 L130 168 C125 168, 121 166, 120 162 Z" fill="#B84530" stroke="#852B1B" stroke-width="2.2"/>
          <path d="M104 94 C128 110, 192 110, 216 94" fill="#9E3724"/>
          <rect x="132" y="122" width="56" height="22" rx="6" fill="#F6F2E9" opacity="0.9"/>
          <ellipse cx="236" cy="154" rx="22" ry="12" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <ellipse cx="236" cy="152" rx="16" ry="8" fill="#BD3B28"/>
        </svg>`,
    },
    {
      id: "pancakes",
      label: "Pancakes",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <ellipse cx="160" cy="150" rx="90" ry="18" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <ellipse cx="160" cy="136" rx="66" ry="16" fill="#C98A49" stroke="#9A642E" stroke-width="1.8"/>
          <ellipse cx="160" cy="120" rx="64" ry="16" fill="#D69755" stroke="#9A642E" stroke-width="1.8"/>
          <ellipse cx="160" cy="104" rx="62" ry="16" fill="#E3AD6A" stroke="#9A642E" stroke-width="1.8"/>
          <path d="M134 98 C148 92, 178 92, 188 102 C192 112, 186 128, 181 128 C176 128, 174 114, 168 114 C160 114, 158 124, 151 124 C144 124, 140 110, 134 98 Z" fill="#8C4A27" opacity="0.88"/>
          <rect x="148" y="88" width="24" height="13" rx="3" fill="#F7E28B" stroke="#C9AE4F" stroke-width="1.6"/>
        </svg>`,
    },
    {
      id: "waffles",
      label: "Waffles",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <circle cx="160" cy="104" r="70" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="2"/>
          <circle cx="160" cy="104" r="58" fill="#E0A554" stroke="#A66F28" stroke-width="2.4"/>
          <g fill="#B97D32">
            <rect x="128" y="64" width="16" height="16" rx="3"/>
            <rect x="152" y="64" width="16" height="16" rx="3"/>
            <rect x="176" y="64" width="16" height="16" rx="3"/>
            <rect x="116" y="86" width="16" height="16" rx="3"/>
            <rect x="140" y="86" width="16" height="16" rx="3"/>
            <rect x="164" y="86" width="16" height="16" rx="3"/>
            <rect x="188" y="86" width="16" height="16" rx="3"/>
            <rect x="116" y="110" width="16" height="16" rx="3"/>
            <rect x="140" y="110" width="16" height="16" rx="3"/>
            <rect x="164" y="110" width="16" height="16" rx="3"/>
            <rect x="188" y="110" width="16" height="16" rx="3"/>
            <rect x="128" y="132" width="16" height="15" rx="3"/>
            <rect x="152" y="132" width="16" height="15" rx="3"/>
            <rect x="176" y="132" width="16" height="15" rx="3"/>
          </g>
          <rect x="147" y="92" width="26" height="22" rx="4" transform="rotate(10 147 92)" fill="#F9E58F" stroke="#C8A93F" stroke-width="1.8"/>
          <circle cx="188" cy="76" r="10" fill="#C44134"/>
          <ellipse cx="188" cy="66" rx="6" ry="3" fill="#4E7A52"/>
        </svg>`,
    },
    {
      id: "cookies",
      label: "Cookies",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <ellipse cx="160" cy="154" rx="92" ry="16" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <circle cx="122" cy="112" r="38" fill="#D49A5A" stroke="#9B662E" stroke-width="2.2"/>
          <circle cx="110" cy="100" r="5" fill="#4A2E1E"/>
          <circle cx="132" cy="96" r="4.5" fill="#4A2E1E"/>
          <circle cx="114" cy="122" r="5.5" fill="#4A2E1E"/>
          <circle cx="136" cy="118" r="4.5" fill="#4A2E1E"/>
          <circle cx="198" cy="114" r="36" fill="#C98E4F" stroke="#9B662E" stroke-width="2.2"/>
          <circle cx="186" cy="102" r="5" fill="#4A2E1E"/>
          <circle cx="210" cy="104" r="4.5" fill="#4A2E1E"/>
          <circle cx="196" cy="124" r="5" fill="#4A2E1E"/>
          <circle cx="214" cy="122" r="4" fill="#4A2E1E"/>
          <circle cx="160" cy="92" r="40" fill="#E0A868" stroke="#9B662E" stroke-width="2.4"/>
          <circle cx="144" cy="80" r="5.5" fill="#4A2E1E"/>
          <circle cx="166" cy="72" r="5" fill="#4A2E1E"/>
          <circle cx="180" cy="90" r="5.5" fill="#4A2E1E"/>
          <circle cx="158" cy="96" r="5" fill="#4A2E1E"/>
          <circle cx="144" cy="108" r="4.5" fill="#4A2E1E"/>
          <circle cx="170" cy="112" r="5" fill="#4A2E1E"/>
        </svg>`,
    },
    {
      id: "brownies",
      label: "Brownies & Cake",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <ellipse cx="160" cy="154" rx="90" ry="16" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <path d="M98 118 L160 100 L222 118 L222 146 L160 160 L98 146 Z" fill="#4E2B1C" stroke="#30180E" stroke-width="2"/>
          <path d="M98 118 L160 100 L222 118 L160 132 Z" fill="#6B3D28"/>
          <path d="M110 82 L166 66 L214 82 L214 110 L166 124 L110 110 Z" fill="#5A3220" stroke="#30180E" stroke-width="2.2"/>
          <path d="M110 82 L166 66 L214 82 L166 96 Z" fill="#7A4831"/>
          <path d="M132 78 L152 86 M160 72 L182 82 M146 86 L170 90" stroke="#A17056" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/>
          <circle cx="162" cy="80" r="2.2" fill="#FBF6EA" opacity="0.85"/>
          <circle cx="176" cy="84" r="1.8" fill="#FBF6EA" opacity="0.85"/>
          <circle cx="148" cy="82" r="1.8" fill="#FBF6EA" opacity="0.85"/>
        </svg>`,
    },
    {
      id: "bread",
      label: "Bread & Biscuits",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <ellipse cx="160" cy="148" rx="94" ry="18" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <path d="M82 134 C82 68, 238 68, 238 134 C238 148, 82 148, 82 134 Z" fill="#BE7B44" stroke="#854E24" stroke-width="2.2"/>
          <path d="M108 106 C132 82, 188 82, 212 106" stroke="#F6E9D2" stroke-width="4.5" stroke-linecap="round"/>
          <path d="M126 114 C146 100, 174 100, 194 114" stroke="#854E24" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="140" cy="86" r="2.5" fill="#F6E9D2" opacity="0.85"/>
          <circle cx="160" cy="82" r="2.8" fill="#F6E9D2" opacity="0.85"/>
          <circle cx="182" cy="87" r="2.2" fill="#F6E9D2" opacity="0.85"/>
        </svg>`,
    },
    {
      id: "cinnamon-rolls",
      label: "Cinnamon Rolls",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <circle cx="160" cy="104" r="68" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="2"/>
          <circle cx="160" cy="104" r="54" fill="#D59858" stroke="#965F29" stroke-width="2.4"/>
          <path d="M160 104 C160 94, 174 94, 174 104 C174 118, 146 122, 142 104 C138 82, 180 74, 190 102 C198 128, 152 144, 128 122 C110 104, 124 64, 162 62 C194 60, 206 90, 202 114" stroke="#7D431D" stroke-width="4.5" stroke-linecap="round" fill="none"/>
          <path d="M124 78 C142 96, 178 96, 198 84 M118 106 C144 120, 176 116, 202 108 M132 132 C154 138, 174 136, 190 128" stroke="#FDFBF6" stroke-width="7" stroke-linecap="round" opacity="0.9"/>
        </svg>`,
    },
    {
      id: "granola",
      label: "Granola & Cereal",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <path d="M198 92 L242 52" stroke="#B6B0A4" stroke-width="7" stroke-linecap="round"/>
          <ellipse cx="160" cy="154" rx="76" ry="13" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="1.8"/>
          <path d="M86 98 C86 146, 114 158, 160 158 C206 158, 234 146, 234 98 Z" fill="#4F7454" stroke="#345038" stroke-width="2.2"/>
          <ellipse cx="160" cy="98" rx="74" ry="22" fill="#FBF6EB" stroke="#345038" stroke-width="2"/>
          <circle cx="132" cy="96" r="8" fill="#D59A50"/>
          <circle cx="148" cy="104" r="7" fill="#C4863C"/>
          <circle cx="168" cy="94" r="8" fill="#D59A50"/>
          <circle cx="186" cy="102" r="7" fill="#C4863C"/>
          <circle cx="156" cy="90" r="6" fill="#E3B26C"/>
          <circle cx="122" cy="102" r="5" fill="#4B5F8A"/>
          <circle cx="142" cy="92" r="5" fill="#4B5F8A"/>
          <circle cx="178" cy="92" r="5.5" fill="#C44536"/>
          <circle cx="166" cy="106" r="5.5" fill="#C44536"/>
        </svg>`,
    },
    {
      id: "broccoli",
      label: "Veggies & Sides",
      svg: `
        <svg class="menu-card__art" viewBox="0 0 320 200" fill="none" aria-hidden="true">
          <rect width="320" height="200" fill="var(--bg-subtle)"/>
          <circle cx="160" cy="104" r="66" fill="var(--bg-surface)" stroke="var(--rule-strong)" stroke-width="2"/>
          <path d="M148 118 L142 142 M172 118 L178 140" stroke="#6E946B" stroke-width="8" stroke-linecap="round"/>
          <circle cx="140" cy="96" r="20" fill="#4B7250"/>
          <circle cx="164" cy="84" r="22" fill="#58825D"/>
          <circle cx="184" cy="102" r="19" fill="#466B4B"/>
          <circle cx="158" cy="110" r="18" fill="#5D8862"/>
          <circle cx="196" cy="126" r="13" fill="#E07B39" stroke="#B65B20" stroke-width="1.8"/>
          <circle cx="120" cy="126" r="11" fill="#E07B39" stroke="#B65B20" stroke-width="1.8"/>
          <circle cx="196" cy="126" r="5" fill="#F4A86A"/>
        </svg>`,
    },
  ];

  const ICON_MAP = Object.fromEntries(ICONS.map((ic) => [ic.id, ic]));

  const AUTO_RULES = [
    { id: "pizza", re: /\b(pizzas?|calzones?|flatbreads?)\b/i },
    { id: "chili", re: /\b(chili|soups?|stews?|chowders?|gumbo|broth)\b/i },
    { id: "cinnamon-rolls", re: /\b(cinnamon\s*rolls?|sticky\s*buns?|sweet\s*rolls?)\b/i },
    { id: "waffles", re: /\bwaffles?\b/i },
    { id: "pancakes", re: /\b(pancakes?|crepes?|flapjacks?|french\s*toast)\b/i },
    { id: "cookies", re: /\b(cookies?|snickerdoodles?|shortbread|macaroons?)\b/i },
    { id: "brownies", re: /\b(brownies?|cakes?|cupcakes?|fudge|cobblers?|pies?|tarts?|muffins?)\b/i },
    { id: "fries", re: /\b(fries|fry|taters?|hash\s*browns?|potatoe?s?)\b/i },
    { id: "tacos", re: /\b(tacos?|burritos?|enchiladas?|quesadillas?|fajitas?|nachos?|tamales?)\b/i },
    { id: "casserole", re: /\b(hamburger\s*helper|macaroni|mac\s*(and|&)\s*cheese)\b/i },
    { id: "burger", re: /\b(cheeseburgers?|burgers?|sliders?|sandwiche?s?|meatloaf|sloppy\s*joes?)\b/i },
    { id: "spaghetti", re: /\b(spaghetti|spurghetti|pasta|lasagna|alfredo|ravioli|noodles?|ziti|penne|fettuccine)\b/i },
    { id: "casserole", re: /\b(casseroles?|skillets?|bakes?)\b/i },
    { id: "granola", re: /\b(granola|oatmeal|oats|cereal|yogurt|parfaits?|smoothies?)\b/i },
    { id: "chicken", re: /\b(chicken|turkey|roasts?|steaks?|pork|beef|meatballs?|ribs?|brisket|salmon|fish|shrimp)\b/i },
    { id: "bread", re: /\b(breads?|loaves|loaf|boules?|biscuits?|scones?|bagels?|english\s*muffins?|rolls?|buns?|sourdough|focaccia|pretzels?)\b/i },
    { id: "broccoli", re: /\b(broccoli|salads?|veggies?|vegetables?|beans?|corn|carrots?|asparagus|zucchini|slaw)\b/i },
  ];

  // Backwards-compatible aliases from early placeholder data
  const ALIASES = {
    pasta: "spaghetti",
    sourdough: "bread",
  };

  function guessIconForRecipe(recipe) {
    if (!recipe) return "chicken";
    if (recipe.illustration) {
      const aliased = ALIASES[recipe.illustration] || recipe.illustration;
      if (ICON_MAP[aliased]) return aliased;
    }
    const title = String(recipe.title || "");
    const tags = Array.isArray(recipe.tags) ? recipe.tags.join(" ") : "";

    for (const rule of AUTO_RULES) {
      if (rule.re.test(title)) return rule.id;
    }
    for (const rule of AUTO_RULES) {
      if (rule.re.test(tags)) return rule.id;
    }
    if (/\bdessert\b/i.test(tags)) return "cookies";
    if (/\bbreakfast\b/i.test(tags)) return "pancakes";
    if (/\bside/i.test(tags)) return "broccoli";
    return "casserole";
  }

  function renderIcon(iconIdOrRecipe) {
    let id = typeof iconIdOrRecipe === "string" ? iconIdOrRecipe : guessIconForRecipe(iconIdOrRecipe);
    id = ALIASES[id] || id;
    return (ICON_MAP[id] || ICON_MAP.chicken).svg;
  }

  window.MoserDishIcons = {
    ICONS,
    guessIconForRecipe,
    renderIcon,
  };
})();
