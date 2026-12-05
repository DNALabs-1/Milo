// Workflow board: each project's steps drawn as connected nodes, like a flow chart that runs.
// A step is a project task. A line from one step to another means "start this when that one is done".
// Drag the background to move around, scroll or pinch to zoom, drag a step to move it, drag from the
// little dot on a step's right edge onto another step to connect them. Plain JavaScript, no build step.

const W = 236, H = 96, HA = 76; // node width, task height, approval height
const STATE = {}; // per project: { x, y, k, sel, edge, draft }
let C = null; // what flowHtml() last drew: { p, ctx }

const ICONS = {
  task: 'M5 12h14M12 5l7 7-7 7',
  trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  write: 'M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4',
  image: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M9 9h.01',
  video: 'M4 6h11v12H4zM15 10l5-3v10l-5-3',
  check: 'M5 12l4 4L19 6',
  inbox: 'M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 2h4l1-2h5',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  chat: 'M5 5h14v10H9l-4 4z',
  report: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
  you: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6',
};
const ICON_LIST = ['task', 'write', 'search', 'trend', 'image', 'video', 'chat', 'inbox', 'box', 'report', 'check'];
const ico = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[k] || ICONS.task}"/></svg>`;

const hue = (s) => { let n = 0; for (const c of String(s || '')) n = (n * 31 + c.charCodeAt(0)) % 360; return n; };
const st = (pid) => (STATE[pid] = STATE[pid] || { x: 30, y: 30, k: 1, sel: null, edge: null, fitted: false });
const hgt = (t) => (t.kind === 'approve' ? HA : H);
export const flowBusy = () => !!(C && C.busy);

function depsDone(p, t) { return t.dependsOn.every((d) => { const x = p.tasks.find((y) => y.id === d); return x && x.status === 'done'; }); }
function label(p, t) {
  if (t.kind === 'approve') return t.status === 'done' ? ['ok', 'Approved'] : t.status === 'needs-check' ? ['ask', 'Needs your OK'] : ['idle', 'Waiting'];
  if (t.status === 'done') return ['ok', 'Done'];
  const sr = t.swarmRun;
  if (t.status === 'running' && sr && t.swarm && t.swarm.on) {
    const n = sr.pieces.length, ok = sr.pieces.filter((x) => x.status === 'passed').length, busy = sr.pieces.filter((x) => x.status === 'running').length;
    if (sr.phase === 'plan') return ['run', 'Lead is splitting it up'];
    if (sr.phase === 'work') return ['run', `${busy} helpers working`];
    if (sr.phase === 'check') return ['run', `Checking · round ${sr.round}`];
    if (sr.phase === 'merge') return ['run', `Merging ${ok}/${n}`];
  }
  if (t.reviewing) return ['run', `Being checked · round ${t.reviewRound || 1}`];
  if (t.status === 'running' && t.reviewRound && t.feedback) return ['run', `Fixing · round ${t.reviewRound}`];
  if (t.status === 'running') return ['run', 'Working'];
  if (t.status === 'queued') return ['run', 'Starting'];
  if (t.status === 'needs-check') return ['ask', 'Check it'];
  if (t.status === 'failed') return ['bad', 'Stuck'];
  return depsDone(p, t) ? ['idle', 'Ready'] : ['idle', 'Waiting'];
}

// Steps without a saved spot are laid out in columns: a step sits one column right of what it waits for.
function layout(p) {
  const depth = {}; const get = (t, seen = new Set()) => {
    if (depth[t.id] != null) return depth[t.id];
    if (seen.has(t.id)) return 0; seen.add(t.id);
    const ds = t.dependsOn.map((d) => p.tasks.find((x) => x.id === d)).filter(Boolean);
    return (depth[t.id] = ds.length ? Math.max(...ds.map((x) => get(x, seen))) + 1 : 0);
  };
  const rows = {};
  for (const t of p.tasks) {
    if (Number.isFinite(t.x) && Number.isFinite(t.y)) continue;
    const d = get(t); rows[d] = (rows[d] || 0) + 1;
    t.x = 40 + d * 290; t.y = 40 + (rows[d] - 1) * 140; t._auto = true;
  }
}

function edgePath(a, b) {
  const x1 = a.x + W, y1 = a.y + hgt(a) / 2, x2 = b.x, y2 = b.y + hgt(b) / 2;
  const dx = Math.max(40, Math.abs(x2 - x1) / 2);
  return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
}

export function flowHtml(p, ctx) {
  C = { p, ctx, busy: false };
  const { h, ENG } = ctx;
  layout(p);
  const s = st(p.id);
  const byId = Object.fromEntries(p.tasks.map((t) => [t.id, t]));
  const edges = [];
  for (const t of p.tasks) for (const d of t.dependsOn) if (byId[d]) edges.push([byId[d], t]);
  const done = p.tasks.filter((t) => t.status === 'done').length;
  const working = p.tasks.filter((t) => ['running', 'queued'].includes(t.status)).length;
  const asks = p.tasks.filter((t) => t.status === 'needs-check' || t.status === 'failed').length;
  const mins = Math.round((ctx.runs || []).reduce((a, r) => a + (r.durationMs || 0), 0) / 60000);
  const recent = (ctx.runs || []).slice(0, 4);

  const node = (t) => {
    const [cls, txt] = label(p, t);
    const icon = t.kind === 'approve' ? 'you' : t.icon && ICONS[t.icon] ? t.icon : 'task';
    const sw = t.kind !== 'approve' && t.swarm && t.swarm.on;
    const dev = t.device && (ctx.net || []).find((x) => x.id === t.device);
    const sub = t.kind === 'approve' ? 'Waits for your OK' : t.device ? `${t.rengineName || 'Its AI'} on ${dev ? dev.name : 'another computer'}` : sw ? `Swarm · ${ENG[t.engine]} leads · ${t.swarm.helpers} helpers` : ENG[t.engine];
    const rv = t.kind !== 'approve' && t.review && t.review.on ? `<span class="wf-loop" title="Audit loop: ${h(ENG[t.review.engine || t.engine] || '')} checks it and sends it back until it’s right (up to ${t.review.rounds} rounds)">↻ ${h(ENG[t.review.engine || t.engine] || 'Checker')} checks</span>` : '';
    const av = t.kind === 'approve' ? '' : `<span class="wf-ai" style="--h:${hue(t.engine)}" title="${h(ENG[t.engine] || t.engine)}">${h(String(ENG[t.engine] || t.engine || '?').replace(/^Local · /, '').slice(0, 1).toUpperCase())}</span>`;
    const dots = sw && t.swarmRun && t.swarmRun.pieces.length ? `<div class="wf-swarm" aria-label="Swarm pieces">${t.swarmRun.pieces.map((x) => `<i class="sp-${x.status}" title="${h(x.id)}: ${h(x.title)} · ${x.status}"></i>`).join('')}</div>` : '';
    return `<div class="wf-node k-${t.kind === 'approve' ? 'approve' : sw ? 'task k-swarm' : 'task'} s-${cls}${s.sel === t.id ? ' sel' : ''}" data-wf-node="${t.id}" style="left:${t.x}px;top:${t.y}px" tabindex="0" role="button" aria-label="${h(t.title)}: ${txt}">
      <span class="wf-port in" aria-hidden="true"></span><span class="wf-port out" data-wf-port="${t.id}" title="Drag onto another step to connect"></span>
      <div class="wf-head"><span class="wf-ico">${ico(icon)}</span><div class="wf-txt"><div class="wf-name">${h(t.title)}</div><div class="wf-sub">${h(sub)}</div></div>${av}</div>${rv}
      ${t.kind === 'approve' ? `<div class="wf-foot"><span class="wf-pill p-${cls}">${txt}</span>${t.status === 'needs-check' ? `<button class="wf-mini" data-wf="approve" data-id="${t.id}">Approve</button>` : ''}</div>`
        : `${dots}<div class="wf-foot"><div class="wf-bar b-${cls}"><i></i></div><span class="wf-pill p-${cls}">${txt}</span></div>`}
    </div>`;
  };
  const edge = ([a, b]) => {
    const live = ['running', 'queued'].includes(b.status);
    const on = a.status === 'done';
    const d = edgePath(a, b);
    const id = a.id + '>' + b.id;
    return `<g class="wf-edge${on ? ' on' : ''}${s.edge === id ? ' sel' : ''}" data-wf-edge="${id}"><path class="hit" d="${d}"/><path class="ln${b.kind === 'approve' || a.kind === 'approve' ? ' dash' : ''}" d="${d}"/>${live ? [0, 1, 2].map((i) => `<circle r="3"><animateMotion dur="1.8s" begin="${i * 0.6}s" repeatCount="indefinite" path="${d}"/></circle>`).join('') : ''}</g>`;
  };

  const empty = !p.tasks.length;
  return `<section class="wf" id="wf" data-pid="${p.id}">
  <div class="wf-tools">
    ${(() => { const live = p.tasks.some((t) => ['running', 'queued'].includes(t.status)); const started = p.tasks.some((t) => t.status !== 'todo');
      if (p.paused) return '<button class="btn sm wf-cont" data-wf="configure" title="Checks the whole board, then carries on and sends out your changes">▶ Continue</button><span class="wf-pz small">Paused: change anything, then press Continue</span>';
      return `${started ? '' : `<button class="btn sm" data-wf="run" ${empty ? 'disabled' : ''}>▶ Run workflow</button>`}${live ? '<button class="btn2 sm" data-wf="pause" title="Stops every step where it is, here and on your other computers">⏸ Pause</button>' : ''}${started && (p.dirty || !live) ? `<button class="btn sm" data-wf="configure" title="Checks the board and sends out your changes: new branches start, moved steps go to their new computer">✓ Configure</button>` : ''}`; })()}
    <button class="btn2 sm" data-wf="add" title="A step one AI does">+ AI step</button>
    <button class="btn2 sm" data-wf="add-you">+ My OK</button>
    <button class="btn2 sm" data-wf="templates">Templates</button>
    <label class="wf-auto small"><input type="checkbox" data-wf-auto ${p.auto ? 'checked' : ''}> Keep going on its own</label>
    <span class="wf-mode"><label class="small" for="wfMode">Team mode</label><select id="wfMode" class="inp" data-wf-mode>${[['', 'Normal'], ['rush', '⚡ Fast & premium'], ['craft', '◆ Best quality, no rush'], ['swarm', '◎ Fast & cheap']].map(([v, l]) => `<option value="${v}" ${(p.mode || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label class="small" for="wfCap">Max helpers</label><input id="wfCap" class="inp" type="number" min="1" max="20" value="${p.maxHelpers || 4}" data-wf-cap>
      <label class="small" for="wfSpend">Max $ per step</label><input id="wfSpend" class="inp" type="number" min="0" max="1000" value="${p.maxSpend || ''}" placeholder="no cap" data-wf-spend></span>
    <span class="wf-zoom"><button class="wf-zb" data-wf="out" aria-label="Zoom out">−</button><span id="wfPct">${Math.round(s.k * 100)}%</span><button class="wf-zb" data-wf="in" aria-label="Zoom in">+</button><button class="wf-zb wide" data-wf="fit">Fit</button></span>
  </div>
  <div class="wf-view" id="wfView">
    <div class="wf-world" id="wfWorld" style="transform:translate(${s.x}px,${s.y}px) scale(${s.k})">
      <svg class="wf-edges" id="wfEdges" width="1" height="1">${edges.map(edge).join('')}<path id="wfTemp" class="ln temp" d=""/></svg>
      ${p.tasks.map(node).join('')}
    </div>
    ${empty ? `<div class="wf-empty"><div class="wf-empty-in"><b>Build this project’s workflow</b><span class="muted small">Start from a ready-made one, or add your own steps. You can change anything after.</span>${templateButtons(ctx)}<button class="link" data-wf="add">or start from scratch</button></div></div>` : ''}
    <div class="wf-hint small">Drag to move around · scroll or pinch to zoom · drag a step’s dot onto another to connect</div>
    ${s.edge ? `<button class="wf-unlink btn-danger" data-wf="unlink">Remove this link</button>` : ''}
    <div class="wf-drawer" id="wfDrawer" hidden></div>
    <div class="wf-tpl" id="wfTpl" hidden><div class="spread"><b>Add a ready-made workflow</b><button class="wf-x" data-wf="close-tpl" aria-label="Close">×</button></div>${templateButtons(ctx)}</div>
  </div>
  <div class="wf-under">
    <div class="wf-act"><span class="lb">ACTIVITY</span>${recent.length ? recent.map((r) => `<a class="wf-row" href="#/run/${r.id}"><span class="mono small" style="color:var(--mut)">${ctx.ago(r.endedAt || r.createdAt)}</span><span>${h(r.title.replace(/^.*? · /, ''))}</span>${ctx.statusTag(r.status)}</a>`).join('') : '<span class="muted small">Nothing has run yet. Press Run workflow.</span>'}</div>
    <div class="wf-kpi"><span class="k">Steps done</span><span class="v">${done}<small>/ ${p.tasks.length}</small></span></div>
    <div class="wf-kpi"><span class="k">Working now</span><span class="v">${working}</span></div>
    <div class="wf-kpi${asks ? ' warn' : ''}"><span class="k">Need you</span><span class="v">${asks}</span></div>
    <div class="wf-kpi"><span class="k">AI time</span><span class="v">${mins}<small>min</small></span></div>
  </div></section>`;
}

const TPL = [['youtube', 'YouTube channel', 'video'], ['store', 'Online store', 'box'], ['business', 'Business follow-ups', 'inbox'], ['simple', 'Research → write → check', 'write']];
function templateButtons(ctx) {
  if (!ctx.installed.length) return `<span class="muted small">First connect an AI in <a href="#/settings/engines">Settings › Engines</a>.</span>`;
  return `<div class="wf-tplgrid">${TPL.map(([k, n, i]) => `<button class="wf-tplbtn" data-wf="tpl" data-v="${k}"><span class="wf-ico">${ico(i)}</span>${n}</button>`).join('')}</div>`;
}

// ---------- interaction ----------
export function mountFlow() {
  const root = document.getElementById('wf'); if (!root || !C) return;
  const { p, ctx } = C; const s = st(p.id);
  const view = document.getElementById('wfView'), world = document.getElementById('wfWorld'), temp = document.getElementById('wfTemp');
  const pct = document.getElementById('wfPct');
  const apply = () => { world.style.transform = `translate(${s.x}px,${s.y}px) scale(${s.k})`; pct.textContent = Math.round(s.k * 100) + '%'; };
  const toWorld = (cx, cy) => { const r = view.getBoundingClientRect(); return [(cx - r.left - s.x) / s.k, (cy - r.top - s.y) / s.k]; };
  const zoomAt = (k, cx, cy) => {
    const r = view.getBoundingClientRect(); k = Math.min(2.2, Math.max(0.25, k));
    const wx = (cx - r.left - s.x) / s.k, wy = (cy - r.top - s.y) / s.k;
    s.k = k; s.x = cx - r.left - wx * k; s.y = cy - r.top - wy * k; apply();
  };
  const fit = () => {
    if (!p.tasks.length) { s.x = 30; s.y = 30; s.k = 1; apply(); return; }
    const r = view.getBoundingClientRect();
    const x0 = Math.min(...p.tasks.map((t) => t.x)), y0 = Math.min(...p.tasks.map((t) => t.y));
    const x1 = Math.max(...p.tasks.map((t) => t.x + W)), y1 = Math.max(...p.tasks.map((t) => t.y + hgt(t)));
    const k = Math.min(1.2, Math.max(0.25, Math.min((r.width - 60) / (x1 - x0), (r.height - 90) / (y1 - y0))));
    s.k = k; s.x = (r.width - (x1 - x0) * k) / 2 - x0 * k; s.y = (r.height - (y1 - y0) * k) / 2 - y0 * k + 10; apply();
  };
  if (!s.fitted) { s.fitted = true; fit(); }
  if (s.reveal) { // bring a step that was just added into view
    const t = p.tasks.find((x) => x.id === s.reveal); s.reveal = null;
    if (t) { const r = view.getBoundingClientRect(); const sx = s.x + t.x * s.k, sy = s.y + t.y * s.k;
      if (sx < 10 || sy < 10 || sx + W * s.k > r.width - 10 || sy + hgt(t) * s.k > r.height - 10) { s.x = r.width / 2 - (t.x + W / 2) * s.k; s.y = r.height / 2 - (t.y + hgt(t) / 2) * s.k; apply(); } }
  }
  // save auto-placed spots so they stay put
  const placed = p.tasks.filter((t) => t._auto);
  if (placed.length) placed.forEach((t) => { delete t._auto; ctx.api(`/api/projects/${p.id}/tasks/${t.id}`, { method: 'PATCH', body: { x: t.x, y: t.y, quiet: true } }).catch(() => {}); });

  const redrawEdges = () => {
    const byId = Object.fromEntries(p.tasks.map((t) => [t.id, t]));
    document.querySelectorAll('#wfEdges [data-wf-edge]').forEach((g) => {
      const [a, b] = g.dataset.wfEdge.split('>'); if (!byId[a] || !byId[b]) return;
      const d = edgePath(byId[a], byId[b]); g.querySelectorAll('path').forEach((x) => x.setAttribute('d', d));
      g.querySelectorAll('animateMotion').forEach((m) => m.setAttribute('path', d));
    });
  };

  // ---- pointers: pan, pinch, drag nodes, draw links ----
  const pts = new Map(); let mode = null, start = null, moved = false, pinch = null;
  view.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,input,select,textarea,a,.wf-drawer,.wf-tpl')) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    view.setPointerCapture(e.pointerId);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: s.k }; mode = 'pinch'; return; }
    moved = false; C.busy = true;
    const port = e.target.closest('[data-wf-port]'); const nodeEl = e.target.closest('[data-wf-node]');
    if (port) { mode = 'link'; start = { from: port.dataset.wfPort }; }
    else if (nodeEl) { const t = p.tasks.find((x) => x.id === nodeEl.dataset.wfNode); mode = 'node'; start = { t, el: nodeEl, cx: e.clientX, cy: e.clientY, x: t.x, y: t.y }; }
    else { mode = 'pan'; start = { cx: e.clientX, cy: e.clientY, x: s.x, y: s.y }; view.classList.add('grabbing'); }
  });
  view.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (mode === 'pinch' && pts.size === 2) { const [a, b] = [...pts.values()]; zoomAt(pinch.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return; }
    if (!start) return;
    const dx = e.clientX - (start.cx ?? e.clientX), dy = e.clientY - (start.cy ?? e.clientY);
    if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
    if (mode === 'pan') { s.x = start.x + dx; s.y = start.y + dy; apply(); }
    else if (mode === 'node' && moved) { start.t.x = Math.round(start.x + dx / s.k); start.t.y = Math.round(start.y + dy / s.k); start.el.style.left = start.t.x + 'px'; start.el.style.top = start.t.y + 'px'; redrawEdges(); }
    else if (mode === 'link') {
      moved = true; const a = p.tasks.find((x) => x.id === start.from); const [wx, wy] = toWorld(e.clientX, e.clientY);
      const x1 = a.x + W, y1 = a.y + hgt(a) / 2, dxx = Math.max(40, Math.abs(wx - x1) / 2);
      temp.setAttribute('d', `M${x1},${y1} C${x1 + dxx},${y1} ${wx - dxx},${wy} ${wx},${wy}`);
      document.querySelectorAll('.wf-node.drop').forEach((n) => n.classList.remove('drop'));
      const over = document.elementFromPoint(e.clientX, e.clientY); const n = over && over.closest('[data-wf-node]');
      if (n && n.dataset.wfNode !== start.from) n.classList.add('drop');
    }
  });
  const end = async (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId); view.classList.remove('grabbing');
    if (mode === 'pinch') { if (pts.size === 0) { mode = null; C.busy = false; } return; }
    const m = mode, sd = start; mode = null; start = null;
    try {
      if (m === 'node' && sd) {
        if (moved) await ctx.api(`/api/projects/${p.id}/tasks/${sd.t.id}`, { method: 'PATCH', body: { x: sd.t.x, y: sd.t.y, quiet: true } });
        else { s.sel = sd.t.id; s.edge = null; openDrawer(sd.t.id); document.querySelectorAll('.wf-node').forEach((n) => n.classList.toggle('sel', n.dataset.wfNode === sd.t.id)); }
      } else if (m === 'link' && sd) {
        temp.setAttribute('d', ''); document.querySelectorAll('.wf-node.drop').forEach((n) => n.classList.remove('drop'));
        const over = document.elementFromPoint(e.clientX, e.clientY); const n = over && over.closest('[data-wf-node]');
        if (n && n.dataset.wfNode !== sd.from) {
          const t = p.tasks.find((x) => x.id === n.dataset.wfNode);
          if (!t.dependsOn.includes(sd.from)) { C.busy = false; await ctx.api(`/api/projects/${p.id}/tasks/${t.id}`, { method: 'PATCH', body: { dependsOn: [...t.dependsOn, sd.from] } }); ctx.render(true); return; }
        }
      } else if (m === 'pan' && !moved) {
        const eg = e.target.closest && e.target.closest('[data-wf-edge]');
        const had = s.sel || s.edge;
        s.sel = null; s.edge = eg ? eg.dataset.wfEdge : null; closeDrawer();
        if (eg || had) { C.busy = false; ctx.render(true); return; }
      }
    } catch (err) { ctx.toast(err.message); }
    C.busy = false;
  };
  view.addEventListener('pointerup', end); view.addEventListener('pointercancel', end);
  view.addEventListener('wheel', (e) => {
    if (e.target.closest('.wf-drawer,.wf-tpl')) return;
    e.preventDefault();
    const mouseWheel = e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY));
    if (e.ctrlKey || e.metaKey || mouseWheel) zoomAt(s.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX, e.clientY);
    else { s.x -= e.deltaX; s.y -= e.deltaY; apply(); }
  }, { passive: false });
  view.addEventListener('keydown', (e) => { const n = e.target.closest && e.target.closest('[data-wf-node]'); if (n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); s.sel = n.dataset.wfNode; openDrawer(s.sel); } });

  // ---- buttons ----
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-wf]'); if (!b) return;
    const a = b.dataset.wf; e.preventDefault();
    const rr = view.getBoundingClientRect();
    try {
      if (a === 'in') zoomAt(s.k * 1.2, rr.left + rr.width / 2, rr.top + rr.height / 2);
      else if (a === 'out') zoomAt(s.k / 1.2, rr.left + rr.width / 2, rr.top + rr.height / 2);
      else if (a === 'fit') fit();
      else if (a === 'pause') { const r = await ctx.api(`/api/projects/${p.id}/workflow/pause`, { method: 'POST' }); ctx.toast(r.held ? `Paused. ${r.held} step${r.held === 1 ? '' : 's'} stopped where ${r.held === 1 ? 'it is' : 'they are'}.` : 'Paused.'); ctx.render(true); }
      else if (a === 'configure') { try { const r = await ctx.api(`/api/projects/${p.id}/workflow/configure`, { method: 'POST' }); ctx.toast([r.moved && `${r.moved} moved to its new computer`, r.resumed && `${r.resumed} carrying on`, r.started && `${r.started} started`].filter(Boolean).join(' · ') || 'All set: nothing needed changing.', 7000); } catch (e) { ctx.toast(e.message, 12000); } ctx.render(true); }
      else if (a === 'run') { const r = await ctx.api(`/api/projects/${p.id}/workflow/run`, { method: 'POST' }); ctx.toast(`Started ${r.started} step${r.started === 1 ? '' : 's'}.${r.errors && r.errors.length ? ' ' + r.errors.join(' ') : ''}`); ctx.render(true); }
      else if (a === 'add') openDrawer(null, 'task');
      else if (a === 'use-team' && ctx.team) { const f = b.closest('form'); const set = (n, v) => { const el = f.elements[n]; if (!el) return; if (el.type === 'checkbox') el.checked = v; else { if (el.tagName === 'SELECT' && ![...el.options].some((o) => o.value === v)) return; el.value = v; } }; set('swarm', true); set('engine', ctx.team.lead); set('helperEngine', ctx.team.helper); set('helpers', String(ctx.team.helpers)); ctx.toast('Local team picked. Press Save.'); }
      else if (a === 'add-you') openDrawer(null, 'approve');
      else if (a === 'templates') { document.getElementById('wfTpl').hidden = false; }
      else if (a === 'close-tpl') { document.getElementById('wfTpl').hidden = true; }
      else if (a === 'tpl') { b.disabled = true; await ctx.api(`/api/projects/${p.id}/workflow/template`, { method: 'POST', body: { template: b.dataset.v, engine: ctx.pref } }); s.fitted = false; ctx.toast('Workflow added. Click any step to change it.'); ctx.render(true); }
      else if (a === 'approve') { await ctx.api(`/api/projects/${p.id}/tasks/${b.dataset.id}`, { method: 'PATCH', body: { status: 'done' } }); ctx.toast('Approved. The next steps can start.'); ctx.render(true); }
      else if (a === 'unlink' && s.edge) { const [from, to] = s.edge.split('>'); const t = p.tasks.find((x) => x.id === to); s.edge = null; await ctx.api(`/api/projects/${p.id}/tasks/${to}`, { method: 'PATCH', body: { dependsOn: t.dependsOn.filter((d) => d !== from) } }); ctx.render(true); }
      else if (a === 'close') { s.sel = null; closeDrawer(); document.querySelectorAll('.wf-node.sel').forEach((n) => n.classList.remove('sel')); }
      else if (a === 'step-send') { const to = (document.getElementById('wfOn') || {}).value; if (!to) return; await ctx.api(`/api/projects/${p.id}/tasks/${b.dataset.id}/send`, { method: 'POST', body: { to } }); ctx.render(true); }
      else if (a === 'step-run') { await ctx.api(`/api/projects/${p.id}/tasks/${b.dataset.id}/run`, { method: 'POST' }); ctx.toast('Started.'); ctx.render(true); }
      else if (a === 'step-done') { await ctx.api(`/api/projects/${p.id}/tasks/${b.dataset.id}`, { method: 'PATCH', body: { status: 'done' } }); ctx.render(true); }
      else if (a === 'step-back') { await ctx.api(`/api/projects/${p.id}/tasks/${b.dataset.id}`, { method: 'PATCH', body: { status: 'todo' } }); ctx.render(true); }
      else if (a === 'step-del') { if (!await (window.confirmBox || window.confirm)('Delete this step? Its connections are removed too. Files it already made stay in the project folder.')) return; s.sel = null; await ctx.api(`/api/projects/${p.id}/tasks/${b.dataset.id}`, { method: 'DELETE' }); ctx.render(true); }
      else if (a === 'icon') { root.querySelectorAll('[data-wf=icon]').forEach((x) => x.classList.toggle('on', x === b)); }
    } catch (err) { ctx.toast(err.message); b.disabled = false; }
  });
  const saveMode = async () => {
    const body = { mode: root.querySelector('[data-wf-mode]').value || null, maxHelpers: +root.querySelector('[data-wf-cap]').value || 4, maxSpend: +root.querySelector('[data-wf-spend]').value || 0 };
    try { await ctx.api('/api/projects/' + p.id, { method: 'PATCH', body }); ctx.toast(body.mode ? 'Team mode saved. Every step gets these limits.' : 'Limits saved.'); } catch (err) { ctx.toast(err.message); }
  };
  root.querySelectorAll('[data-wf-mode],[data-wf-cap],[data-wf-spend]').forEach((el) => el.addEventListener('change', saveMode));
  root.querySelector('[data-wf-auto]')?.addEventListener('change', async (e) => { await ctx.api('/api/projects/' + p.id, { method: 'PATCH', body: { auto: e.target.checked } }); ctx.toast(e.target.checked ? 'Milo will start each next step on its own.' : 'Milo will wait for you to start each step.'); });

  // ---- side drawer: edit or add a step ----
  function closeDrawer() { const d = document.getElementById('wfDrawer'); if (d) { d.hidden = true; d.innerHTML = ''; } }
  function openDrawer(id, kind) {
    const { h } = ctx; const d = document.getElementById('wfDrawer');
    const t = id ? p.tasks.find((x) => x.id === id) : null;
    const k = t ? (t.kind === 'approve' ? 'approve' : 'task') : kind;
    const after = !t && s.sel ? p.tasks.find((x) => x.id === s.sel) : null;
    const [cls, txt] = t ? label(p, t) : ['idle', ''];
    const live = t && ['running', 'queued'].includes(t.status);
    d.innerHTML = `<div class="spread"><b>${t ? (k === 'approve' ? 'Your OK' : 'Step') : k === 'approve' ? 'Add a stop for your OK' : 'Add a step'}</b><button class="wf-x" data-wf="close" aria-label="Close">×</button></div>
      ${t ? `<span class="wf-pill p-${cls}" style="align-self:flex-start">${txt}</span>` : ''}
      <form id="wfForm" class="col" style="gap:12px">
        <div class="field"><label class="lb" for="wfn">NAME</label><input id="wfn" name="title" class="inp" required value="${h(t ? t.title : k === 'approve' ? 'You approve' : '')}" placeholder="${k === 'approve' ? 'You approve' : 'e.g. Write the script'}"></div>
        ${k === 'task' ? `<div class="field"><label class="lb" for="wfg">WHAT SHOULD IT DO?</label><textarea id="wfg" name="goal" class="inp" placeholder="Say it like you’d tell a person.">${h(t ? t.goal : '')}</textarea></div>
        ${(ctx.net || []).length ? (() => { const cur = t && t.device ? ctx.net.find((x) => x.id === t.device) : null; return `<div class="field"><span class="lb">COMPUTER</span><div class="row" style="gap:6px;align-items:center"><b id="wfDevName">${h(cur ? cur.name : (ctx.meName || 'This computer') + ' (this one)')}</b><button type="button" class="ib sm" id="wfDevEdit" title="Run it on another of your computers" aria-label="Change computer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg></button></div>
          <select id="wfdv" name="device" class="inp" hidden><option value="">${h(ctx.meName || 'This computer')} (this one)</option>${ctx.net.map((x) => `<option value="${h(x.id)}" ${t && t.device === x.id ? 'selected' : ''} ${x.ok ? '' : 'disabled'}>${h(x.name)}${x.ok ? (x.load ? ` (${x.load.cpu}% busy)` : '') : x.online ? ' (hasn’t allowed this computer yet)' : ' (off)'}</option>`).join('')}</select><div class="err small" id="wfDevErr"></div></div>`; })() : ''}
        <div class="field" id="wfeLocal" ${t && t.device ? 'hidden' : ''}><label class="lb" for="wfe">WHICH AI?</label><select id="wfe" name="engine" class="inp">${ctx.engOptions(ctx.installed, t ? t.engine : ctx.pref)}</select></div>
        ${(ctx.net || []).map((x) => `<div class="field wfeRemote" data-dev="${h(x.id)}" ${t && t.device === x.id ? '' : 'hidden'}><label class="lb">WHICH AI ON ${h(x.name.toUpperCase())}?</label><select class="inp" data-rengine="${h(x.id)}">${(x.ais || []).map((a) => `<option value="${h(a.id)}" data-n="${h(a.name)}" ${t && t.rengine === a.id ? 'selected' : ''}>${h(a.name)}</option>`).join('') || '<option value="">No AI connected there</option>'}</select></div>`).join('')}
        <div class="row" style="gap:10px;flex-wrap:wrap"><div class="field" style="flex:1 1 180px"><label class="lb" for="wft">TOOL IT USES</label><select id="wft" name="tool" class="inp"><option value="">Whatever works best</option>${Object.entries(ctx.tools || {}).filter(([k]) => !['any', 'write'].includes(k)).map(([k, x]) => `<option value="${k}" ${t && t.tool === k ? 'selected' : ''}>${h(x.name)}${x.ready ? '' : ' (not connected yet)'}</option>`).join('')}</select></div>
        <div class="field" style="flex:0 1 170px"><label class="lb" for="wfef">EFFORT</label><select id="wfef" name="effort" class="inp">${[['', 'Normal'], ['quick', 'Quick'], ['balanced', 'Balanced'], ['best', 'Best (takes longer)']].map(([v, l]) => `<option value="${v}" ${(t && t.effort || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
        <div class="wf-swbox"><label class="check" style="min-height:40px"><input type="checkbox" name="swarm" ${t && t.swarm && t.swarm.on ? 'checked' : ''}> Run as a swarm</label>
          <span class="muted small">The AI above leads: it splits the step into pieces, helpers do them at the same time, it checks every piece and sends back anything that isn’t right, then merges them.</span>
          <div class="row" style="gap:10px"><div class="field" style="flex:0 0 96px"><label class="lb" for="wfh">HELPERS</label><input id="wfh" name="helpers" type="number" min="2" max="20" class="inp" value="${t && t.swarm && t.swarm.helpers ? t.swarm.helpers : Math.max(2, Number(p.maxHelpers) || 4)}"></div>
          <div class="field" style="flex:1 1 160px"><label class="lb" for="wfhe">HELPER AI</label><select id="wfhe" name="helperEngine" class="inp"><option value="">Same as the lead</option>${ctx.engOptions(ctx.installed, t && t.swarm ? t.swarm.engine : '')}</select></div></div>${ctx.team ? `<button type="button" class="btn2 sm" data-wf="use-team" style="align-self:flex-start">Use my local team · ${ctx.h(ctx.team.lead.replace(/^ollama:/, ''))} + ${ctx.team.helpers} helpers</button>` : ''}</div>
        <div class="wf-swbox"><label class="check" style="min-height:40px"><input type="checkbox" name="review" ${t && t.review && t.review.on ? 'checked' : ''}> Audit loop: another AI checks it</label>
          <span class="muted small">When this step finishes, a checker AI reads the work. If something’s off, it sends the step back with a list of fixes, until it’s right.</span>
          <div class="row" style="gap:10px"><div class="field" style="flex:1 1 160px"><label class="lb" for="wfre">CHECKER AI</label><select id="wfre" name="reviewEngine" class="inp"><option value="">Same AI as the step</option>${ctx.engOptions(ctx.installed, t && t.review ? t.review.engine : '')}</select></div>
          <div class="field" style="flex:0 0 110px"><label class="lb" for="wfrr">MAX ROUNDS</label><input id="wfrr" name="rounds" type="number" min="1" max="5" class="inp" value="${t && t.review && t.review.rounds ? t.review.rounds : 2}"></div></div>
          ${t && (t.reviewLog || []).length ? `<details><summary class="small">What the checker said</summary>${t.reviewLog.slice().reverse().map((x) => `<div class="small" style="margin-top:6px"><b>Round ${x.round}: ${x.pass ? 'passed' : 'sent back'}</b><pre class="note">${h(x.notes)}</pre></div>`).join('')}</details>` : ''}</div>
        ${t && t.swarmRun && t.swarmRun.pieces.length ? `<details ${['running', 'queued'].includes(t.status) ? 'open' : ''}><summary class="small">Swarm · ${t.swarmRun.pieces.filter((x) => x.status === 'passed').length}/${t.swarmRun.pieces.length} pieces passed${t.swarmRun.round ? ` · ${t.swarmRun.round} check round${t.swarmRun.round === 1 ? '' : 's'}` : ''}</summary>
          <div class="col" style="gap:4px;margin-top:8px">${t.swarmRun.pieces.map((x) => `<div class="wf-piece"><i class="sp-${x.status}"></i><span>${h(x.title)}${x.fixed ? ' <em>fixed</em>' : ''}</span>${x.runId ? `<a href="#/run/${x.runId}">log</a>` : ''}</div>${x.fix && x.status !== 'passed' ? `<div class="muted small" style="padding-left:18px">Reviewer: ${h(x.fix)}</div>` : ''}`).join('')}</div>
          ${t.swarmRun.note ? `<span class="err">${h(t.swarmRun.note)}</span>` : ''}</details>` : ''}
        <div class="field"><span class="lb">ICON</span><div class="wf-icons">${ICON_LIST.map((i) => `<button type="button" class="wf-ib${(t ? t.icon || 'task' : 'task') === i ? ' on' : ''}" data-wf="icon" data-v="${i}" aria-label="${i}">${ico(i)}</button>`).join('')}</div></div>`
        : `<span class="muted small">The workflow stops here and waits for you. You’ll get a note, look at the work, and press Approve to let it carry on.</span>`}
        ${after ? `<label class="check"><input type="checkbox" name="link" checked> Start after “${h(after.title)}”</label>` : ''}
        <div class="err" id="wfErr"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm">${t ? 'Save' : 'Add'}</button>
        ${t && k === 'task' && !live ? `<button type="button" class="btn2 sm" data-wf="step-run" data-id="${t.id}" ${depsDone(p, t) ? '' : 'disabled title="Waiting on an earlier step"'}>${t.status === 'todo' ? 'Run this step' : 'Run again'}</button>` : ''}
        ${t && k === 'task' && !live && (ctx.net || []).length ? `<span class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><select class="inp sm" id="wfOn" style="width:auto;min-height:32px" aria-label="Which computer">${ctx.net.map((d) => `<option value="${h(d.id)}" ${d.ok ? '' : 'disabled'}>Run on ${h(d.name)}${d.ok ? (d.load ? ` (${d.load.cpu}% busy)` : '') : d.online ? ' (hasn’t allowed this computer)' : ' (off)'}</option>`).join('')}</select><button type="button" class="btn2 sm" data-wf="step-send" data-id="${t.id}" ${depsDone(p, t) ? '' : 'disabled'}>Send</button></span>` : ''}
        ${live && t.remote && !t.remote.done ? `<span class="small ${t.remote.paused ? '' : 'okc'}">${t.remote.paused ? `Paused on ${h(t.remote.to)}: someone is using it for something heavy. It carries on by itself.` : `Running on ${h(t.remote.to)} in the background. Its work comes back here.`}</span>` : ''}
        ${live && t.runId ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/run/${t.runId}">Watch it work</a>` : ''}
        ${t && t.status === 'needs-check' ? `<button type="button" class="btn2 sm" data-wf="step-done" data-id="${t.id}">${k === 'approve' ? 'Approve' : 'Looks good'}</button>` : ''}
        ${t && t.status === 'needs-check' && k === 'approve' ? `<button type="button" class="btn2 sm" data-wf="step-back" data-id="${t.id}">Not yet</button>` : ''}
        ${t && t.runId && !live ? `<a class="btn2 sm" style="display:inline-flex;align-items:center;text-decoration:none" href="#/run/${t.runId}">See what it did</a>` : ''}
        </div>
        ${t && t.handoff ? `<details><summary class="small">Its handoff note</summary><pre class="note">${h(t.handoff)}</pre></details>` : ''}
        ${t ? `<button type="button" class="btn-danger" style="align-self:flex-start" data-wf="step-del" data-id="${t.id}">Delete step</button>` : ''}
      </form>`;
    d.hidden = false;
    const f = d.querySelector('#wfForm');
    const dv = d.querySelector('#wfdv');
    if (dv) {
      const ed = d.querySelector('#wfDevEdit'); if (ed) ed.onclick = () => { dv.hidden = !dv.hidden; if (!dv.hidden) dv.focus(); };
      let was = dv.value;
      const show = (v) => { d.querySelector('#wfeLocal').hidden = !!v; d.querySelectorAll('.wfeRemote').forEach((x) => { x.hidden = x.dataset.dev !== v; }); const nm = d.querySelector('#wfDevName'); if (nm) nm.textContent = dv.selectedOptions[0] ? dv.selectedOptions[0].textContent.replace(/ \(.*\)$/, v ? '' : ' (this one)') : ''; };
      const aiName = (v) => { if (!v) { const o = d.querySelector('#wfe').selectedOptions[0]; return o ? o.textContent.trim() : ''; } const r = d.querySelector(`[data-rengine="${v}"]`); const o = r && r.selectedOptions[0]; return o ? o.dataset.n || o.textContent.trim() : ''; };
      const namesOn = (v) => v ? [...(d.querySelector(`[data-rengine="${v}"]`) || { options: [] }).options].map((o) => o.dataset.n || o.textContent.trim()) : [...d.querySelector('#wfe').options].map((o) => o.textContent.trim());
      const pickByName = (v, name) => { const sel = v ? d.querySelector(`[data-rengine="${v}"]`) : d.querySelector('#wfe'); if (!sel) return; const o = [...sel.options].find((x) => (x.dataset.n || x.textContent.trim()) === name); if (o) sel.value = o.value; };
      dv.addEventListener('change', () => {
        const err = d.querySelector('#wfDevErr'); err.innerHTML = '';
        const now = dv.value; const cur = aiName(was); const there = namesOn(now); const dn = dv.selectedOptions[0] ? dv.selectedOptions[0].textContent.replace(/ \(.*\)$/, '') : 'that computer';
        if (cur && !there.includes(cur)) { // that AI isn't on the other computer: don't move it
          const target = now; dv.value = was;
          err.innerHTML = `${h(cur)} isn’t available on ${h(dn)}. ${there.length ? `<button type="button" class="link small" id="wfDevForce">Move it and use ${h(there[0])} there</button>` : 'It has no AI connected.'}`;
          const fb = d.querySelector('#wfDevForce'); if (fb) fb.onclick = () => { dv.value = target; was = target; show(target); err.innerHTML = ''; };
          return;
        }
        pickByName(now, cur); was = now; show(now);
      });
    }
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(f); const icon = (d.querySelector('.wf-ib.on') || {}).dataset?.v || 'task';
      const body = { title: fd.get('title'), goal: fd.get('goal') || '', icon };
      if (k === 'task') { const devId = fd.get('device') || ''; body.device = devId; if (devId) { const rs = d.querySelector(`[data-rengine="${devId}"]`); body.rengine = rs ? rs.value : ''; body.rengineName = rs && rs.selectedOptions[0] ? rs.selectedOptions[0].dataset.n || '' : ''; }
        body.engine = fd.get('engine'); body.tool = fd.get('tool') || ''; body.effort = fd.get('effort') || ''; body.swarm = { on: !!fd.get('swarm'), helpers: Number(fd.get('helpers')) || 4, engine: fd.get('helperEngine') || '' }; body.review = { on: !!fd.get('review'), rounds: Number(fd.get('rounds')) || 2, engine: fd.get('reviewEngine') || '' }; }
      try {
        if (t) await ctx.api(`/api/projects/${p.id}/tasks/${t.id}`, { method: 'PATCH', body });
        else {
          let x, y;
          if (after) { x = after.x + 290; const sib = p.tasks.filter((q) => q.dependsOn.includes(after.id)).length; y = after.y + sib * 140; }
          else { const r = view.getBoundingClientRect(); [x, y] = toWorld(r.left + r.width / 2 - W / 2 * s.k, r.top + r.height / 2 - H / 2 * s.k); }
          const r = await ctx.api(`/api/projects/${p.id}/tasks`, { method: 'POST', body: { ...body, kind: k, x, y, dependsOn: after && fd.get('link') ? [after.id] : [] } });
          s.sel = r.task.id; s.reveal = r.task.id;
        }
        ctx.render(true);
      } catch (err) { d.querySelector('#wfErr').textContent = err.message; }
    });
    if (!t) setTimeout(() => d.querySelector('#wfn').focus(), 30);
  }
  if (s.sel && p.tasks.some((t) => t.id === s.sel)) openDrawer(s.sel);
}
