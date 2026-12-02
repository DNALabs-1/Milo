// Usage and the Playbook.
//  - Usage: what each AI did for you (runs, time, tokens, money where it's known), what kind of plan it's on
//    (your subscription, a free tier, pay per use, free on this computer, or a rented cloud GPU), and cloud GPU spend.
//  - Playbook: Milo's report card on your AIs. It watches every project step, sorts it by the kind of job
//    (code, writing, research, design, numbers, planning), and learns which AI does each kind of job best
//    for you: finished first time, fastest, cheapest. Then it suggests who to put on upcoming steps.
//    Nothing changes until you press Apply.
import * as store from './store.js';
import * as engines from './engines.js';
import * as cloud from './cloud.js';
const nm = (id, userId) => { if (id.startsWith('ollama:')) return 'Local · ' + id.slice(7); const n = engines.name(id, userId); return n === id && id.startsWith('key:') ? 'Removed API key' : n === id && id.startsWith('cli:') ? 'Removed tool' : n; };

const AGENT_PLAN = {
  claude: ['Your Claude plan', 'plan'], codex: ['Your ChatGPT plan', 'plan'],
  gemini: ['Free with a Google account', 'free'], agy: ['Free with a Google account', 'free']
};
const KEY_PLAN = {
  google: ['Free tier, then pay per use', 'free'], groq: ['Free tier, then pay per use', 'free'], openrouter: ['Free models, or pay per use', 'free'],
  mistral: ['Free tier, then pay per use', 'free'], cerebras: ['Free tier, then pay per use', 'free']
};

// What kind of AI this is and how it's paid for.
export function info(userId, id) {
  const db = store.get();
  if (AGENT_PLAN[id]) return { kind: 'agent', plan: AGENT_PLAN[id][0], pay: AGENT_PLAN[id][1] };
  if (id.startsWith('ollama:')) return { kind: 'local', plan: 'Free, runs on your computer, no limits', pay: 'local' };
  if (id.startsWith('cli:')) return { kind: 'cli', plan: 'Its own plan', pay: 'plan' };
  if (id.startsWith('key:')) {
    const e = db.vault.find((v) => v.id === id.slice(4) && v.userId === userId);
    if (!e) return { kind: 'key', plan: 'Disconnected', pay: 'paid' };
    if (e.cloud) return { kind: 'cloud', plan: e.cloud.rented ? `Rented GPU${e.cloud.hourly ? ` · $${e.cloud.hourly.toFixed(2)}/hour` : ''}` : e.cloud.server ? 'Your own GPU computer' : 'Cloud GPU · pay per use', pay: 'cloud' };
    const k = KEY_PLAN[e.provider]; return { kind: 'key', plan: k ? k[0] : 'Pay per use (API key)', pay: k ? k[1] : 'paid' };
  }
  return { kind: 'other', plan: '', pay: 'paid' };
}

// filter: { chatId, projectId, days }
export function usage(userId, f = {}) {
  const db = store.get();
  const days = Math.min(365, Math.max(1, Number(f.days) || 30));
  const since = Date.now() - days * 864e5;
  const runs = db.runs.filter((r) => r.userId === userId && r.startedAt && new Date(r.startedAt).getTime() >= since && (!f.chatId || r.chatId === f.chatId) && (!f.projectId || r.projectId === f.projectId));
  const by = {};
  for (const r of runs) {
    const k = r.engine; const b = by[k] = by[k] || { engine: k, runs: 0, done: 0, failed: 0, minutes: 0, input: 0, output: 0, costUsd: 0 };
    b.runs++; if (r.status === 'done') b.done++; if (r.status === 'failed') b.failed++;
    const u = r.usage || {}; b.minutes += (r.durationMs || 0) / 60000; b.input += u.input || 0; b.output += u.output || 0; b.costUsd += u.costUsd || 0;
  }
  const total = { runs: runs.length, minutes: 0, tokens: 0, costUsd: 0 };
  const list = Object.values(by).map((b) => { total.minutes += b.minutes; total.tokens += b.input + b.output; total.costUsd += b.costUsd; return { ...b, name: nm(b.engine, userId), ...info(userId, b.engine) }; });
  for (const b of list) b.share = total.runs ? Math.round(b.runs / total.runs * 100) : 0;
  list.sort((a, b) => b.runs - a.runs);
  // connected AIs that haven't done anything yet still show, so you can see everything you have
  const idle = f.chatId || f.projectId ? [] : engines.available(userId).filter((e) => !by[e.id]).map((e) => ({ engine: e.id, name: e.name, runs: 0, share: 0, ...info(userId, e.id) }));
  const byProject = {};
  if (!f.projectId) for (const r of runs) { if (!r.projectId) continue; const p = db.projects.find((x) => x.id === r.projectId); const n = p ? p.name : 'Deleted project'; byProject[n] = (byProject[n] || 0) + (r.durationMs || 0) / 60000; }
  const clouds = db.vault.filter((v) => v.userId === userId && v.cloud).map((e) => ({ id: e.id, name: e.name, lastUsed: e.lastUsed || null, costUsd: Math.round((by['key:' + e.id] || {}).costUsd * 100 || 0) / 100, ...cloud.spend(e) }));
  return { days, engines: list, idle, total: { ...total, minutes: Math.round(total.minutes) }, byProject: Object.entries(byProject).map(([name, minutes]) => ({ name, minutes })).sort((a, b) => b.minutes - a.minutes), cloud: clouds };
}

// ---------- Playbook ----------
export const JOBS = [
  ['code', 'Building & code', /\b(code|build|app|website|site|page|bug|fix|api|deploy|database|feature|test|login|checkout|backend|frontend|install|setup)\b/i],
  ['design', 'Design & media', /\b(design|logo|image|images|video|thumbnail|3d|mockup|brand|ui|graphic|photo|animation)\b/i],
  ['research', 'Research', /\b(research|find|compare|analy[sz]e|market|competitor|competitors|trend|trends|study|look up|sources)\b/i],
  ['data', 'Numbers & reports', /\b(report|reports|summar\w*|data|sales|numbers|metrics?|sheet|budget|forecast|stats)\b/i],
  ['writing', 'Writing', /\b(write|copy|post|posts|email|emails|listing|listings|blog|script|caption|description|article|reply|replies|newsletter)\b/i],
  ['plan', 'Planning', /\b(plan|outline|strategy|roadmap|brief|idea|ideas|scope)\b/i]
];
export const jobOf = (t) => { const s = `${t.title || ''} ${t.goal || ''}`; for (const [k, , rx] of JOBS) if (rx.test(s)) return k; return 'other'; };
const JOBNAME = Object.fromEntries([...JOBS.map(([k, n]) => [k, n]), ['other', 'Everything else']]);

export function playbook(userId) {
  const db = store.get();
  const stat = {}; const eng = {};
  for (const r of db.runs) {
    if (r.userId !== userId || !r.taskId || !r.endedAt) continue;
    const p = db.projects.find((x) => x.id === r.projectId); const t = p && p.tasks.find((x) => x.id === r.taskId); if (!t || t.kind === 'approve') continue;
    const job = jobOf(t); const key = job + '|' + r.engine;
    const won = t.status === 'done' && t.runId === r.id;
    for (const [o, k] of [[stat, key], [eng, r.engine]]) {
      const s = o[k] = o[k] || { job, engine: r.engine, runs: 0, won: 0, failed: 0, min: 0, cost: 0 };
      s.runs++; if (won) s.won++; if (r.status === 'failed') s.failed++; s.min += (r.durationMs || 0) / 60000; s.cost += (r.usage || {}).costUsd || 0;
    }
  }
  const fin = (s) => ({ engine: s.engine, name: nm(s.engine, userId), runs: s.runs, rate: Math.round(s.won / s.runs * 100), failed: s.failed, avgMin: Math.round(s.min / s.runs * 10) / 10, avgCost: Math.round(s.cost / s.runs * 100) / 100, pay: info(userId, s.engine).pay });
  const free = (x) => x.pay === 'local' || x.pay === 'free';
  // best per job: needs 2+ runs; highest first-time rate, then faster, then cheaper
  const jobs = [...JOBS.map(([k]) => k), 'other'].map((job) => {
    const cands = Object.values(stat).filter((s) => s.job === job).map(fin);
    const ranked = cands.filter((c) => c.runs >= 2).sort((a, b) => b.rate - a.rate || a.avgMin - b.avgMin || a.avgCost - b.avgCost);
    const best = ranked[0] || null;
    const budget = best && ranked.find((c) => free(c) && c.rate >= best.rate - 5 && c.engine !== best.engine) || null;
    return { job, name: JOBNAME[job], runs: cands.reduce((n, c) => n + c.runs, 0), best, budget, all: cands.sort((a, b) => b.runs - a.runs) };
  }).filter((j) => j.runs);
  // engine report cards with what each is best at
  const cards = Object.values(eng).map(fin).map((c) => ({ ...c, bestAt: jobs.filter((j) => j.best && j.best.engine === c.engine).map((j) => j.name) })).sort((a, b) => b.runs - a.runs);
  // suggestions for steps that haven't run yet
  const avail = new Set(engines.available(userId).map((e) => e.id));
  const tips = [];
  for (const p of db.projects) {
    if (p.userId !== userId || p.archived) continue;
    for (const t of p.tasks) {
      if (t.kind === 'approve' || !['todo', 'failed'].includes(t.status) || !t.engine) continue;
      const j = jobs.find((x) => x.job === jobOf(t)); if (!j || !j.best) continue;
      const cur = j.all.find((c) => c.engine === t.engine && c.runs >= 2);
      let to = null, why = '';
      if (j.best.engine !== t.engine && avail.has(j.best.engine) && (!cur || j.best.rate - cur.rate >= 15)) { to = j.best; why = cur ? `${j.best.name} finishes ${j.name.toLowerCase()} first time ${j.best.rate}% of the time, ${cur.name} ${cur.rate}%.` : `${j.best.name} is your best at ${j.name.toLowerCase()} (${j.best.rate}% first time).`; }
      else if (j.budget && j.budget.engine !== t.engine && avail.has(j.budget.engine) && cur && !free(cur) && j.budget.rate >= cur.rate - 5) { to = j.budget; why = `${j.budget.name} does ${j.name.toLowerCase()} about as well (${j.budget.rate}% vs ${cur.rate}%) and it’s free.`; }
      if (to) tips.push({ projectId: p.id, project: p.name, taskId: t.id, step: t.title, from: nm(t.engine, userId), to: to.engine, toName: to.name, why });
      if (tips.length >= 12) break;
    }
  }
  return { jobs, cards, tips, learned: Object.values(eng).reduce((n, s) => n + s.runs, 0) };
}
