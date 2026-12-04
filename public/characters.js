// Milo's characters: the orb, or a little friend that lives on your screen instead.
// Each one is a small drawing with named parts, so the same moods work for all of them:
//   .ch-body (breathes and bobs), .ch-eyes (blink, look around, close when asleep),
//   .ch-mouth (moves while Milo talks), .ch-acc (ears, tail, antenna, leaves: perks up and waves),
//   .ch-glow (the soft light behind it).
// Used by the corner orb in the app and by the desktop orb. Your own characters (made from a description,
// and a photo if you like) are drawings the same shape, made by your AI and cleaned before they're shown.
(function () {
  const C = {};
  const eyes = (lx, rx, y, r = 4.2, fill = '#04130f') => `<g class="ch-eyes"><ellipse cx="${lx}" cy="${y}" rx="${r}" ry="${r * 1.15}" fill="${fill}"/><ellipse cx="${rx}" cy="${y}" rx="${r}" ry="${r * 1.15}" fill="${fill}"/><circle cx="${lx + 1.3}" cy="${y - 1.4}" r="1.2" fill="#fff"/><circle cx="${rx + 1.3}" cy="${y - 1.4}" r="1.2" fill="#fff"/></g>`;
  C.byte = { name: 'Byte', blurb: 'A little floating robot', svg: `
    <ellipse class="ch-shadow" cx="50" cy="93" rx="20" ry="3.5" fill="#000" opacity=".25"/>
    <g class="ch-body">
      <g class="ch-acc"><line x1="50" y1="24" x2="50" y2="12" stroke="#9fb3c8" stroke-width="2.5" stroke-linecap="round"/><circle class="ch-light" cx="50" cy="10" r="4.5" fill="#5CFFE0"/></g>
      <rect x="22" y="24" width="56" height="46" rx="16" fill="#dfe8f1"/><rect x="22" y="24" width="56" height="46" rx="16" fill="url(#byteShade)"/>
      <rect x="29" y="31" width="42" height="30" rx="10" fill="#0b1a22"/>
      <g class="ch-eyes"><rect x="36" y="38" width="8" height="11" rx="4" fill="#5CFFE0"/><rect x="56" y="38" width="8" height="11" rx="4" fill="#5CFFE0"/></g>
      <rect class="ch-mouth" x="44" y="53" width="12" height="3" rx="1.5" fill="#5CFFE0" opacity=".85"/>
      <rect x="16" y="40" width="6" height="14" rx="3" fill="#b8c7d6"/><rect x="78" y="40" width="6" height="14" rx="3" fill="#b8c7d6"/>
      <path d="M38 70 h24 l-4 9 h-16z" fill="#b8c7d6"/><ellipse cx="50" cy="82" rx="7" ry="2.5" fill="#4CC9F0" opacity=".8"/>
    </g>
    <defs><linearGradient id="byteShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#7c8fa3" stop-opacity=".45"/></linearGradient></defs>` };
  C.wisp = { name: 'Wisp', blurb: 'A soft glowing spirit', svg: `
    <circle class="ch-glow" cx="50" cy="56" r="40" fill="url(#wispGlow)"/>
    <g class="ch-body">
      <path class="ch-acc" d="M50 8 C60 22 74 32 74 54 A24 24 0 0 1 26 54 C26 40 36 34 40 24 C43 32 46 34 48 34 C47 24 46 16 50 8z" fill="url(#wispG)"/>
      <path d="M50 36 C58 44 64 48 64 58 A14 14 0 0 1 36 58 C36 50 44 46 50 36z" fill="#fff" opacity=".35"/>
      ${eyes(42, 58, 58, 3.6, '#0b2530')}
      <path class="ch-mouth" d="M46 66 Q50 69 54 66" stroke="#0b2530" stroke-width="2" fill="none" stroke-linecap="round"/>
    </g>
    <defs><radialGradient id="wispGlow"><stop offset="0" stop-color="#5CFFE0" stop-opacity=".9"/><stop offset=".55" stop-color="#4CC9F0" stop-opacity=".3"/><stop offset="1" stop-color="#4CC9F0" stop-opacity="0"/></radialGradient><radialGradient id="wispG" cx=".5" cy=".72" r=".75"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".25" stop-color="#9BFFE9"/><stop offset=".55" stop-color="#2FE0C8"/><stop offset=".8" stop-color="#1FA8E8"/><stop offset="1" stop-color="#7B6CFF"/></radialGradient></defs>` };
  C.owl = { name: 'Owl', blurb: 'Wise, calm, big blinking eyes', svg: `
    <ellipse class="ch-shadow" cx="50" cy="94" rx="22" ry="3.5" fill="#000" opacity=".25"/>
    <g class="ch-body">
      <g class="ch-acc"><path d="M27 30 L22 12 L38 24z" fill="#7a5a3c"/><path d="M73 30 L78 12 L62 24z" fill="#7a5a3c"/></g>
      <ellipse cx="50" cy="56" rx="30" ry="36" fill="#8b6a48"/><ellipse cx="50" cy="66" rx="19" ry="22" fill="#e9d6b8"/>
      <path d="M50 68 l-3 5 3 3 3-3z" fill="#c78a3a" opacity=".5"/>
      <circle cx="38" cy="44" r="12" fill="#f6ecd8"/><circle cx="62" cy="44" r="12" fill="#f6ecd8"/>
      <g class="ch-eyes"><circle cx="38" cy="44" r="6.5" fill="#1b1206"/><circle cx="62" cy="44" r="6.5" fill="#1b1206"/><circle cx="40" cy="42" r="2" fill="#fff"/><circle cx="64" cy="42" r="2" fill="#fff"/></g>
      <path class="ch-mouth" d="M46 54 L54 54 L50 61z" fill="#f2a93b"/>
      <path d="M21 56 C16 66 20 78 28 82 C26 72 26 62 21 56z" fill="#6e5136"/><path d="M79 56 C84 66 80 78 72 82 C74 72 74 62 79 56z" fill="#6e5136"/>
      <path d="M40 90 v4 M44 90 v4 M56 90 v4 M60 90 v4" stroke="#f2a93b" stroke-width="2.5" stroke-linecap="round"/>
    </g>` };
  C.fox = { name: 'Fox', blurb: 'Quick, clever, friendly', svg: `
    <ellipse class="ch-shadow" cx="50" cy="94" rx="22" ry="3.5" fill="#000" opacity=".25"/>
    <path class="ch-acc ch-tail" d="M70 80 C90 78 96 58 86 46 C86 60 78 68 66 70z" fill="#f07a2a"/><path class="ch-tail" d="M86 46 C92 54 90 62 86 66 C86 60 86 52 86 46z" fill="#fff"/>
    <g class="ch-body">
      <path d="M32 92 C30 76 36 66 50 66 C64 66 70 76 68 92z" fill="#f07a2a"/><path d="M42 92 C42 80 46 74 50 74 C54 74 58 80 58 92z" fill="#fff"/>
      <g class="ch-acc ch-ears"><path d="M24 22 L30 46 L44 32z" fill="#f07a2a"/><path d="M28 28 L32 42 L40 34z" fill="#3a1f10"/><path d="M76 22 L70 46 L56 32z" fill="#f07a2a"/><path d="M72 28 L68 42 L60 34z" fill="#3a1f10"/></g>
      <path d="M50 28 C70 28 80 42 76 52 C72 62 60 70 50 72 C40 70 28 62 24 52 C20 42 30 28 50 28z" fill="#f07a2a"/>
      <path d="M24 52 C32 52 42 58 50 72 C40 70 28 62 24 52z M76 52 C68 52 58 58 50 72 C60 70 72 62 76 52z" fill="#fff"/>
      ${eyes(40, 60, 47, 3.6, '#1b0e05')}
      <ellipse cx="50" cy="62" rx="3.4" ry="2.6" fill="#1b0e05"/><path class="ch-mouth" d="M46 66 Q50 69 54 66" stroke="#1b0e05" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    </g>` };
  C.blob = { name: 'Blob', blurb: 'A squishy, happy jelly', svg: `
    <ellipse class="ch-shadow" cx="50" cy="93" rx="26" ry="4" fill="#000" opacity=".25"/>
    <g class="ch-body ch-squish">
      <path d="M50 22 C74 22 86 44 86 66 C86 84 72 90 50 90 C28 90 14 84 14 66 C14 44 26 22 50 22z" fill="url(#blobG)"/>
      <ellipse cx="36" cy="38" rx="9" ry="6" fill="#fff" opacity=".55" transform="rotate(-25 36 38)"/>
      ${eyes(40, 60, 58, 4.4, '#0b2530')}
      <ellipse cx="33" cy="68" rx="5" ry="3" fill="#ff7aa8" opacity=".45"/><ellipse cx="67" cy="68" rx="5" ry="3" fill="#ff7aa8" opacity=".45"/>
      <path class="ch-mouth" d="M44 68 Q50 75 56 68" stroke="#0b2530" stroke-width="2.4" fill="none" stroke-linecap="round"/>
      <path class="ch-acc" d="M50 22 C50 16 54 12 58 12" stroke="#3A9FE8" stroke-width="3" fill="none" stroke-linecap="round"/>
    </g>
    <defs><radialGradient id="blobG" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#E9FFF6"/><stop offset=".3" stop-color="#7CF5C8"/><stop offset=".7" stop-color="#2EC4E8"/><stop offset="1" stop-color="#3A6FE8"/></radialGradient></defs>` };
  C.cat = { name: 'Cat', blurb: 'Naps, stretches, swats at news', svg: `
    <ellipse class="ch-shadow" cx="50" cy="94" rx="24" ry="3.5" fill="#000" opacity=".25"/>
    <path class="ch-acc ch-tail" d="M72 86 C90 86 92 66 84 58 C82 56 80 58 82 60 C88 68 84 80 70 80z" fill="#3b3f4a"/>
    <g class="ch-body">
      <path d="M30 92 C28 74 36 64 50 64 C64 64 72 74 70 92z" fill="#3b3f4a"/><ellipse cx="50" cy="84" rx="10" ry="8" fill="#e9e3d6"/>
      <g class="ch-acc ch-ears"><path d="M26 30 L28 10 L44 24z" fill="#3b3f4a"/><path d="M29 26 L30 15 L39 23z" fill="#f2a6b8"/><path d="M74 30 L72 10 L56 24z" fill="#3b3f4a"/><path d="M71 26 L70 15 L61 23z" fill="#f2a6b8"/></g>
      <ellipse cx="50" cy="44" rx="28" ry="24" fill="#3b3f4a"/>
      <g class="ch-eyes"><ellipse cx="39" cy="42" rx="5" ry="6" fill="#b8f36a"/><ellipse cx="61" cy="42" rx="5" ry="6" fill="#b8f36a"/><ellipse cx="39" cy="42" rx="1.6" ry="5" fill="#111"/><ellipse cx="61" cy="42" rx="1.6" ry="5" fill="#111"/></g>
      <path d="M47.5 51 h5 l-2.5 3z" fill="#f2a6b8"/><path class="ch-mouth" d="M46 56 Q48 58 50 55 Q52 58 54 56" stroke="#e9e3d6" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <path d="M30 50 h-12 M30 54 l-11 3 M70 50 h12 M70 54 l11 3" stroke="#e9e3d6" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>
    </g>` };
  C.sprout = { name: 'Sprout', blurb: 'A little plant that grows with you', svg: `
    <ellipse class="ch-shadow" cx="50" cy="94" rx="20" ry="3" fill="#000" opacity=".25"/>
    <g class="ch-body">
      <g class="ch-acc ch-leaves"><path d="M50 50 C50 40 50 34 50 28" stroke="#3fa34d" stroke-width="3" fill="none" stroke-linecap="round"/>
        <path d="M50 34 C40 34 32 26 30 16 C42 16 50 22 50 34z" fill="#5cd16b"/><path d="M50 30 C60 30 68 22 70 12 C58 12 50 18 50 30z" fill="#7be08a"/>
        <path d="M50 34 C44 30 38 24 30 16" stroke="#3fa34d" stroke-width="1.2" fill="none" opacity=".6"/></g>
      <path d="M26 50 h48 l-6 40 h-36z" fill="#d9774a"/><rect x="23" y="46" width="54" height="10" rx="4" fill="#e8895b"/>
      ${eyes(41, 59, 68, 3.4, '#3a160a')}
      <ellipse cx="35" cy="75" rx="4" ry="2.5" fill="#ff9a8a" opacity=".55"/><ellipse cx="65" cy="75" rx="4" ry="2.5" fill="#ff9a8a" opacity=".55"/>
      <path class="ch-mouth" d="M46 76 Q50 79 54 76" stroke="#3a160a" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    </g>` };
  // Little signs that show the mood at a glance, for every character (yours too):
  // sound waves when listening, a thought bubble when thinking, speech lines when talking, a dot when there's news, Zzz when asleep.
  const FX = `<g class="ch-fx">
    <g class="fx-listen"><path d="M10 40 Q4 50 10 60" /><path d="M4 34 Q-4 50 4 66" /><path d="M90 40 Q96 50 90 60" /><path d="M96 34 Q104 50 96 66" /></g>
    <g class="fx-think"><circle cx="80" cy="22" r="2.4"/><circle cx="86" cy="13" r="3.4"/><ellipse cx="94" cy="2" rx="9" ry="6.5"/><circle class="d1" cx="90" cy="2" r="1.3"/><circle class="d2" cx="94" cy="2" r="1.3"/><circle class="d3" cx="98" cy="2" r="1.3"/></g>
    <g class="fx-talk"><path d="M84 44 l8 -5"/><path d="M86 52 h9"/><path d="M84 60 l8 5"/></g>
    <g class="fx-alert"><circle cx="86" cy="14" r="8"/><path d="M86 9 v6 M86 18.5 v.5"/></g>
    <g class="fx-zzz"><text x="74" y="20">z</text><text x="82" y="11">Z</text></g></g>`;
  const LIST = [{ id: 'orb', name: 'The Orb', blurb: 'Milo’s classic look' }, ...Object.entries(C).map(([id, c]) => ({ id, name: c.name, blurb: c.blurb }))];
  // An SVG for a character. Custom ones are already cleaned by Milo; this cleans them again, just in case.
  function clean(svg) {
    return String(svg || '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '').replace(/(href|xlink:href)\s*=\s*("|')\s*(?!#)[^"']*\2/gi, '').replace(/javascript:/gi, '');
  }
  let N = 0;
  function svg(id, custom) {
    const inner = custom ? clean(custom).replace(/^[\s\S]*?<svg[^>]*>/i, '').replace(/<\/svg>[\s\S]*$/i, '') : (C[id] || C.blob).svg;
    const u = 'c' + (++N); const body = inner.replace(/id="([\w-]+)"/g, `id="$1-${u}"`).replace(/url\(#([\w-]+)\)/g, `url(#$1-${u})`).replace(/href="#([\w-]+)"/g, `href="#$1-${u}"`);
    return `<svg class="chr chr-${custom ? 'custom' : id}" viewBox="0 0 100 100" aria-hidden="true">${body}${FX}</svg>`;
  }
  window.MiloChars = { list: LIST, svg, clean, has: (id) => !!C[id] };
})();
