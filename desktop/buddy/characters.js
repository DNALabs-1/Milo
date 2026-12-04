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
  C.sparky = { name: 'Sparky', blurb: 'A tiny spirit of pure electricity', svg: `
    <circle class="ch-glow" cx="50" cy="50" r="46" fill="url(#spkGlow)"/>
    <g class="ch-body">
      <g class="ch-tail2 spk-tail"><path d="M38 70 L30 78 L37 79 L24 94 L33 92 L28 99 L46 82 L39 81 L48 72z" fill="url(#spkBolt)"/></g>
      <g class="ch-acc"><path d="M38 30 L33 16 L38 18 L36 8 L44 24 L39 23 L42 30z" fill="url(#spkBolt)"/><path d="M62 30 L67 16 L62 18 L64 8 L56 24 L61 23 L58 30z" fill="url(#spkBolt)"/></g>
      <circle cx="50" cy="52" r="25" fill="url(#spkShell)"/>
      <circle cx="50" cy="52" r="26.5" fill="none" stroke="#7FE9FF" stroke-width="3" opacity=".35"/><circle cx="50" cy="52" r="25" fill="none" stroke="#DFFBFF" stroke-width="1.1" opacity=".85"/>
      <g class="spk-fil"><polyline class="f1" points="50,52 44,44 46,40 38,32"/><polyline class="f2" points="50,52 59,47 62,49 72,44"/><polyline class="f3" points="50,52 55,61 52,64 58,74"/><polyline class="f4" points="50,52 41,57 38,55 28,60"/><polyline class="f5" points="50,52 49,62 45,66 44,76"/></g>
      <circle cx="50" cy="52" r="9" fill="url(#spkCore)"/>
      <g class="ch-eyes"><ellipse cx="42" cy="49" rx="3.4" ry="4.2" fill="#FFFFFF"/><ellipse cx="58" cy="49" rx="3.4" ry="4.2" fill="#FFFFFF"/><ellipse cx="42.6" cy="50" rx="1.7" ry="2.3" fill="#2A2F9E"/><ellipse cx="58.6" cy="50" rx="1.7" ry="2.3" fill="#2A2F9E"/></g>
      <path class="ch-mouth" d="M46.5 58 Q50 61.5 53.5 58" stroke="#2A2F9E" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <ellipse cx="42" cy="38" rx="7" ry="3.5" fill="#fff" opacity=".45"/>
      <g class="spk-arcs"><polyline class="a1" points="18,40 24,45 20,49 27,54"/><polyline class="a2" points="82,38 76,44 81,48 73,54"/><polyline class="a3" points="78,72 70,70 73,77 64,76"/></g>
      <g class="spk-dots"><circle class="d1" cx="22" cy="28" r="1.5"/><circle class="d2" cx="80" cy="24" r="1.2"/><circle class="d3" cx="86" cy="60" r="1.4"/><circle class="d4" cx="14" cy="62" r="1.1"/></g>
    </g>
    <defs><radialGradient id="spkGlow"><stop offset="0" stop-color="#7FE9FF" stop-opacity=".7"/><stop offset=".45" stop-color="#5B6CFF" stop-opacity=".25"/><stop offset="1" stop-color="#5B6CFF" stop-opacity="0"/></radialGradient>
      <radialGradient id="spkShell" cx=".45" cy=".4" r=".65"><stop offset="0" stop-color="#E8FDFF" stop-opacity=".95"/><stop offset=".45" stop-color="#6FE3FF" stop-opacity=".85"/><stop offset=".8" stop-color="#3D7BFF" stop-opacity=".9"/><stop offset="1" stop-color="#6A3DFF"/></radialGradient>
      <radialGradient id="spkCore"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#FFFFFF" stop-opacity=".7"/><stop offset="1" stop-color="#BFF7FF" stop-opacity="0"/></radialGradient>
      <linearGradient id="spkBolt" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#7FE9FF"/><stop offset="1" stop-color="#6A5BFF"/></linearGradient></defs>
` };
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
    <g class="fx-talk"><path d="M93 44 l6 -4"/><path d="M94 52 h6"/><path d="M93 60 l6 4"/></g>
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
