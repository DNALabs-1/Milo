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
  C.owl = { name: 'Owl', blurb: 'A great horned owl, calm and watchful', svg: `
    <rect x="18" y="88" width="64" height="5" rx="2.5" fill="#5a4330"/>
    <g class="ch-body">
      <g class="ch-acc"><path d="M30 30 C28 22 26 16 24 10 C30 14 34 20 38 26z" fill="#4a3624"/><path d="M70 30 C72 22 74 16 76 10 C70 14 66 20 62 26z" fill="#4a3624"/></g>
      <path d="M50 22 C68 22 78 38 78 58 C78 78 66 89 50 89 C34 89 22 78 22 58 C22 38 32 22 50 22z" fill="#6f5439"/>
      <path d="M24 52 C20 66 24 82 34 88 C32 76 30 62 30 50z" fill="#4e3a27"/><path d="M76 52 C80 66 76 82 66 88 C68 76 70 62 70 50z" fill="#4e3a27"/>
      <path d="M25 62 l5 2 M25 69 l6 2 M26 76 l6 2 M75 62 l-5 2 M75 69 l-6 2 M74 76 l-6 2" stroke="#2f2216" stroke-width="1.2" stroke-linecap="round"/>
      <ellipse cx="50" cy="68" rx="17" ry="18" fill="#cdb58e"/>
      <path d="M38 60 q3 2 6 0 q3 2 6 0 q3 2 6 0 q3 2 6 0 M37 67 q3 2 6 0 q3 2 6 0 q3 2 6 0 q3 2 6 0 M38 74 q3 2 6 0 q3 2 6 0 q3 2 6 0 q3 2 6 0 M41 81 q3 2 6 0 q3 2 6 0 q3 2 6 0" stroke="#7d6446" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <path d="M50 30 C40 28 30 32 29 42 C28 52 38 56 50 52 C62 56 72 52 71 42 C70 32 60 28 50 30z" fill="#b8925f"/>
      <path d="M50 31 C43 30 36 33 35 41 M50 31 C57 30 64 33 65 41" stroke="#3a2a1a" stroke-width="1.2" fill="none"/>
      <path d="M38 34 l4 3 M62 34 l-4 3" stroke="#3a2a1a" stroke-width="1.6" stroke-linecap="round"/>
      <g class="ch-eyes"><circle cx="40" cy="42" r="6" fill="#f0a21a"/><circle cx="60" cy="42" r="6" fill="#f0a21a"/><circle cx="40" cy="42" r="3.2" fill="#120c06"/><circle cx="60" cy="42" r="3.2" fill="#120c06"/><circle cx="41.4" cy="40.6" r="1" fill="#fff"/><circle cx="61.4" cy="40.6" r="1" fill="#fff"/></g>
      <path class="ch-mouth" d="M48 46 C48 44 52 44 52 46 L50 52z" fill="#3b3833"/>
      <path d="M40 88 l-2 3 M43 88 v3 M46 88 l2 3 M54 88 l-2 3 M57 88 v3 M60 88 l2 3" stroke="#3b3833" stroke-width="1.6" stroke-linecap="round"/>
    </g>` };
  C.fox = { name: 'Fox', blurb: 'A red fox, quick and clever', svg: `
    <ellipse class="ch-shadow" cx="54" cy="94" rx="26" ry="3" fill="#000" opacity=".25"/>
    <g class="ch-acc ch-tail"><path d="M60 92 C80 94 94 82 90 66 C88 58 82 55 79 58 C86 68 82 82 62 86z" fill="#d1612a"/><path d="M90 66 C88 58 82 55 79 58 C81 61 85 63 90 66z" fill="#f3ece2"/></g>
    <g class="ch-body">
      <path d="M36 93 C34 76 38 62 50 57 C62 62 66 76 64 93z" fill="#d1612a"/>
      <path d="M44 93 C43 78 46 66 50 61 C54 66 57 78 56 93z" fill="#f3ece2"/>
      <rect x="41" y="81" width="5" height="12" rx="2" fill="#2b1d15"/><rect x="54" y="81" width="5" height="12" rx="2" fill="#2b1d15"/>
      <g class="ch-acc"><path d="M33 30 L30 6 L46 22z" fill="#c4561f"/><path d="M35 26 L33 12 L42 22z" fill="#f1e2cc"/><path d="M30 6 L32 14 L35 11z" fill="#2b1d15"/>
        <path d="M67 30 L70 6 L54 22z" fill="#c4561f"/><path d="M65 26 L67 12 L58 22z" fill="#f1e2cc"/><path d="M70 6 L68 14 L65 11z" fill="#2b1d15"/></g>
      <path d="M29 34 C31 24 40 19 50 19 C60 19 69 24 71 34 C73 42 65 49 57 55 L50 62 L43 55 C35 49 27 42 29 34z" fill="#d1612a"/>
      <path d="M29 36 C31 44 36 48 42 50 C38 46 36 42 35 38z M71 36 C69 44 64 48 58 50 C62 46 64 42 65 38z" fill="#f3ece2"/>
      <path d="M38 44 C42 50 46 54 50 62 C54 54 58 50 62 44 C58 48 54 49 50 49 C46 49 42 48 38 44z" fill="#f3ece2"/>
      <g class="ch-eyes"><path d="M37 36.5 Q41.5 32.5 46 36 Q41.5 39 37 36.5z" fill="#e1a12a"/><path d="M63 36.5 Q58.5 32.5 54 36 Q58.5 39 63 36.5z" fill="#e1a12a"/><ellipse cx="41.6" cy="36" rx=".9" ry="2" fill="#120c06"/><ellipse cx="58.4" cy="36" rx=".9" ry="2" fill="#120c06"/>
        <path d="M37 36.5 Q41.5 32.5 46 36 M63 36.5 Q58.5 32.5 54 36" stroke="#2b1d15" stroke-width="1.1" fill="none"/></g>
      <ellipse cx="50" cy="59.5" rx="2.6" ry="1.9" fill="#1a1210"/>
      <path class="ch-mouth" d="M48 63 Q50 64.6 52 63" stroke="#2b1d15" stroke-width="1.1" fill="none" stroke-linecap="round"/>
    </g>` };
  C.cat = { name: 'Cat', blurb: 'A tabby cat that naps and swats at news', svg: `
    <ellipse class="ch-shadow" cx="52" cy="94" rx="26" ry="3" fill="#000" opacity=".25"/>
    <g class="ch-acc ch-tail"><path d="M62 91 C78 93 88 86 86 74 C85 68 80 66 78 69 C82 74 82 84 64 86z" fill="#8f7d69"/><path d="M84 72 l-4 2 M86 78 l-4 1 M84 84 l-4 0" stroke="#5a4c3e" stroke-width="2" stroke-linecap="round"/></g>
    <g class="ch-body">
      <path d="M35 93 C31 76 36 60 50 57 C64 60 69 76 65 93z" fill="#8f7d69"/>
      <path d="M44 93 C43 80 46 68 50 64 C54 68 57 80 56 93z" fill="#d9cbb6"/>
      <path d="M36 72 l6 2 M35 79 l7 1 M64 72 l-6 2 M65 79 l-7 1" stroke="#5a4c3e" stroke-width="2" stroke-linecap="round"/>
      <ellipse cx="44" cy="91" rx="5" ry="2.6" fill="#d9cbb6"/><ellipse cx="56" cy="91" rx="5" ry="2.6" fill="#d9cbb6"/>
      <g class="ch-acc"><path d="M36 33 L34 14 L47 24z" fill="#8f7d69"/><path d="M37.5 29 L36.5 19 L43.5 24.5z" fill="#c7a196"/><path d="M64 33 L66 14 L53 24z" fill="#8f7d69"/><path d="M62.5 29 L63.5 19 L56.5 24.5z" fill="#c7a196"/></g>
      <path d="M33 40 C33 28 41 22 50 22 C59 22 67 28 67 40 C67 50 59 57 50 57 C41 57 33 50 33 40z" fill="#8f7d69"/>
      <path d="M45 24 l1 6 M50 23 v7 M55 24 l-1 6 M34 42 l5 1 M66 42 l-5 1" stroke="#5a4c3e" stroke-width="1.6" stroke-linecap="round"/>
      <ellipse cx="50" cy="48" rx="7" ry="5" fill="#d9cbb6"/>
      <g class="ch-eyes"><path d="M38.5 39 Q43 35 47 39 Q43 42 38.5 39z" fill="#a9cf62"/><path d="M61.5 39 Q57 35 53 39 Q57 42 61.5 39z" fill="#a9cf62"/><ellipse cx="42.8" cy="38.8" rx=".8" ry="2.5" fill="#111"/><ellipse cx="57.2" cy="38.8" rx=".8" ry="2.5" fill="#111"/>
        <path d="M38.5 39 Q43 35 47 39 M61.5 39 Q57 35 53 39" stroke="#3b3128" stroke-width="1" fill="none"/></g>
      <path d="M48.4 45 h3.2 l-1.6 2.2z" fill="#c98a84"/>
      <path class="ch-mouth" d="M47 49.5 Q48.5 51 50 49 Q51.5 51 53 49.5" stroke="#4a3f35" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <path d="M43 47 l-11 -1 M43 49 l-11 2 M57 47 l11 -1 M57 49 l11 2" stroke="#efe7da" stroke-width=".7" stroke-linecap="round" opacity=".85"/>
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
