// Milo in your language: the app's words are translated by your own AI the first time they appear,
// then saved on your computer so they show instantly. Your own content (chats, files, code) is never touched.
const SKIP = '[data-no-tr],pre,code,textarea,input,select,option,script,style,.mono,.msgs,.mh-you,.mh-milo,.ov-reply,.tree,.mgprompt,.qrbox,svg';
const ok = (t) => t.length > 1 && t.length <= 300 && /\p{L}{2}/u.test(t) && !/\d/.test(t) && !/[\\/@]|https?:|\.\w{2,4}\b/.test(t);

export function makeI18n({ api, skip }) {
  const T = { lang: 'en', dict: {}, queue: new Set(), timer: 0, obs: null };
  const apply = (root) => {
    if (T.lang === 'en') return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n; const nodes = [];
    while ((n = walker.nextNode())) nodes.push(n);
    for (const node of nodes) {
      const el = node.parentElement; if (!el || el.closest(SKIP)) continue;
      const raw = node.__en ?? node.nodeValue; const t = raw.trim(); if (!ok(t) || (skip && skip(t))) continue;
      if (node.__en === undefined) node.__en = raw;
      const tr = T.dict[t];
      if (tr) { const v = raw.replace(t, tr); if (node.nodeValue !== v) node.nodeValue = v; }
      else T.queue.add(t);
    }
    const els = root.querySelectorAll ? root.querySelectorAll('[placeholder],[title],[aria-label]') : [];
    for (const el of els) {
      if (el.closest('[data-no-tr]')) continue;
      for (const a of ['placeholder', 'title', 'aria-label']) {
        const key = '__en_' + a; const raw = el[key] ?? el.getAttribute(a); if (!raw) continue; const t = raw.trim(); if (!ok(t)) continue;
        if (el[key] === undefined) el[key] = raw;
        if (T.dict[t]) { if (el.getAttribute(a) !== T.dict[t]) el.setAttribute(a, T.dict[t]); } else T.queue.add(t);
      }
    }
    if (T.queue.size) { clearTimeout(T.timer); T.timer = setTimeout(flush, 900); }
  };
  async function flush() {
    const batch = [...T.queue].slice(0, 120); batch.forEach((x) => T.queue.delete(x));
    if (!batch.length) return;
    try { const r = await api('/api/i18n', { method: 'POST', body: { lang: T.lang, strings: batch } }); Object.assign(T.dict, r.dict || {}); apply(document.body); } catch {}
    if (T.queue.size) T.timer = setTimeout(flush, 1500);
  }
  async function set(lang) {
    const was = T.lang; T.lang = lang || 'en';
    document.documentElement.lang = T.lang; document.documentElement.dir = ['ar', 'he'].includes(T.lang) ? 'rtl' : 'ltr';
    if (T.lang === 'en') { if (T.obs) T.obs.disconnect(); T.obs = null; if (was !== 'en') location.reload(); return; }
    try { T.dict = (await api('/api/i18n/' + T.lang)).dict || {}; } catch { T.dict = {}; }
    apply(document.body);
    if (!T.obs) { T.obs = new MutationObserver((ms) => { for (const m of ms) for (const nd of m.addedNodes) { if (nd.nodeType === 1) apply(nd); else if (nd.nodeType === 3 && nd.parentElement) apply(nd.parentElement); } }); T.obs.observe(document.body, { childList: true, subtree: true }); }
  }
  return { set, lang: () => T.lang };
}
