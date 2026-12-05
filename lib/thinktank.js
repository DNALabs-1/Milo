// Think Tank: send one idea or plan to several AIs at once.
//   Round 1 — each AI reviews it on its own: pressure test, ideas that make it stronger, pros, cons, game plan.
//   Round 2 — each AI reads everyone's reviews and audits them: where they agree, disagree, what was missed.
//   Round 3 — one AI (the first that finished) writes the consensus.
// Milo then puts it all in one document: the consensus first, then what each AI said on its own.
// Everything is saved on this computer (and in the project's 08_reports folder when there is a project).
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as engines from './engines.js';
import * as events from './events.js';
import * as projects from './projects.js';

const DIR = path.join(path.dirname(store.RUNS_DIR), 'thinktank');
const list = () => { const db = store.get(); if (!db.thinktanks) db.thinktanks = []; return db.thinktanks; };
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ai';
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };

const R1 = `You are one member of a Think Tank: several different AIs review the same idea on their own, then audit each other.
Review the idea below honestly and specifically. Write in plain language a non-expert can follow. Use these sections:

## Verdict
One line: Strong / Promising / Risky / Don't do it — and the main reason.
## Pressure test
What could break it. Weak assumptions. What would have to be true for it to work.
## Ideas that make it stronger
## Pros
## Cons
## Game plan
Numbered, concrete steps in the right order.
## Questions to answer first`;

const R1_IDEA = `You are one member of a Think Tank: several different AIs look at the same early idea on their own, then check each other.
This is just an idea, not a finished plan, so don't judge it for missing goals or numbers. Explore it with an open mind. Write in plain language. Use these sections:

## Verdict
One line: Worth exploring / Interesting / Weak / Skip — and the main reason.
## What it could become
The best version of this idea.
## Who would want it
## Ideas that make it stronger
## Pros
## Cons
## Smallest first test
How to try it cheaply this week or month.
## Questions to answer first`;

const R2 = `You are in round 2 of a Think Tank. Below are the independent reviews from every AI on the panel (including yours).
Audit them. Be fair and specific, and name which AI said what. Use these sections:

## Where we agree
## Where I disagree, and why
## What the others missed
## My final position
Verdict in one line, then the 3 most important next steps.`;

const R3 = `You are writing the final result of a Think Tank. Below are the idea, every AI's review, and every AI's audit of the others.
The person reading this is busy and not technical. Keep it short, plain and easy to scan. Use exactly these sections and headings:

## Bottom line
2–3 sentences: what the panel thinks overall and whether to go ahead.
## What each AI said differently
One "### <AI name>" heading per AI on the panel, using the names exactly as given. Under each, 2–4 short bullets: only the points that AI raised that the others didn't, or where it disagreed with the others.
## What they all agreed on
Short bullets.
## Game plan
Numbered steps everyone would sign off on.
## Biggest risks
Short bullets.`;

export function all(userId) { return list().filter((t) => t.userId === userId).map(brief); }
export function get(userId, id) {
  const t = list().find((x) => x.id === id && x.userId === userId); if (!t) return null;
  const piece = (n, e) => read(path.join(t.dir, `round${n}/${t.names[e]}.md`)).trim();
  return { ...t, final: read(path.join(t.dir, 'THINK-TANK.md')), consensus: read(path.join(t.dir, 'consensus.md')).trim(), idea: read(path.join(t.dir, 'idea.md')),
    panel: t.engines.map((e) => ({ id: e, name: nameOf(t, e), verdict: verdictOf(piece(1, e)), review: piece(1, e), audit: piece(2, e) })) };
}
// The one-line verdict from the top of a review ("Strong / Promising / Risky / Don't do it — why").
function verdictOf(text) {
  const m = /##\s*Verdict\s*\n+([^\n]+)/i.exec(text || '');
  return (m ? m[1] : (text || '').split('\n').find((l) => l.trim() && !l.startsWith('#')) || '').replace(/^[-*\s]+/, '').trim().slice(0, 220);
}
const brief = (t) => ({ id: t.id, title: t.title, status: t.status, engines: t.engines, createdAt: t.createdAt, projectId: t.projectId });

export function remove(userId, id) {
  const db = store.get(); const t = list().find((x) => x.id === id && x.userId === userId); if (!t) return;
  db.thinktanks = list().filter((x) => x !== t); store.save();
}

export function deploy(userId, body) {
  const idea = String(body.idea || '').trim();
  if (idea.length < 10) return { error: 'Write the idea or plan first (a few sentences is enough).' };
  const picked = [...new Set((Array.isArray(body.engines) ? body.engines : []).filter((e) => engines.valid(e, userId)))];
  if (!picked.length) return { error: 'Tick at least one AI. Two or more is better — they check each other.' };
  const p = body.projectId ? projects.get(userId, body.projectId) : null;
  const id = store.id('tt_');
  const dir = path.join(DIR, id);
  fs.mkdirSync(dir, { recursive: true });
  let context = '';
  if (p) for (const f of ['00_brief/MEMORY.md', '00_brief/BRIEF.md', '00_brief/HANDBOOK.md']) { const x = read(path.join(p.dir, f)); if (x.trim()) context += `\n\n=== ${f} (from the project "${p.name}") ===\n${x.slice(0, 15000)}`; }
  const kind = body.kind === 'idea' ? 'idea' : 'plan';
  const answers = Array.isArray(body.answers) ? body.answers : [];
  const extra = answers.filter((x) => x && String(x[1] || '').trim()).slice(0, 8).map(([l, v]) => `## ${String(l).slice(0, 80)}\n${String(v).trim().slice(0, 2000)}`).join('\n\n');
  fs.writeFileSync(path.join(dir, 'idea.md'), `# ${kind === 'idea' ? 'The idea (an early idea, not a plan yet)' : 'The plan'}\n\n${idea}\n${extra ? '\n' + extra + '\n' : ''}${context ? '\n# Background\n' + context : ''}`);
  const first = idea.split('\n').find((l) => l.trim()).replace(/^#+\s*|^(Me|AI):\s*/g, '').split(/(?<=[.!?:])\s/)[0];
  const title = String(body.title || '').trim() || (first.length > 64 ? first.slice(0, 64).replace(/\s+\S*$/, '') + '…' : first);
  const names = {}; const used = new Set();
  for (const e of picked) { let s = slug(engines.name(e, userId)); while (used.has(s)) s += '-2'; used.add(s); names[e] = s; }
  const t = { id, userId, kind, title, projectId: p ? p.id : null, engines: picked, names, dir, status: 'round1', createdAt: new Date().toISOString(), steps: {} };
  list().unshift(t); store.save();
  round(t, 1);
  return { id };
}

// Each AI either writes its answer into a file (AIs that work in folders) or answers in text (API keys, local models),
// which Milo saves to the same file. Either way Milo reads the file afterwards.
function ask(t, e, n, system, doc, out, onDone) {
  const file = path.join(t.dir, out);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(path.join(t.dir, `${out}.prompt.md`), `${system}\n\n---\n\n${doc}`);
  const key = `${n}:${e}`;
  t.steps[key] = { status: 'running', runId: null }; store.save();
  const prompt = `${system}\n\nThe material to read is in the file ${out}.prompt.md in this folder (everything below the --- line). Write your full answer into the file ${out} in this folder, then reply with the same text. Don't change any other files.`;
  let text = '';
  const write = { system: system + '\n\nAnswer in Markdown.', messages: [{ role: 'user', content: doc }], finish: (x) => { text = x; fs.writeFileSync(file, x); return [out]; } };
  const run = engines.start({ userId: t.userId, engine: e, cwd: t.dir, prompt, write: engines.isAgent(e) || e.startsWith('cli:') ? null : write, title: `Think Tank · ${t.title} · ${n === 3 ? 'consensus' : 'round ' + n}`, onDone: (r) => {
    let got = read(file).trim();
    if (!got && (text || r.summary)) { got = (text || r.summary).trim(); if (got) fs.writeFileSync(file, got); }
    t.steps[key].status = got ? 'done' : 'failed';
    t.steps[key].error = got ? '' : (r.error || 'No answer came back.');
    store.save(); events.emit(t.userId, 'thinktank', { id: t.id });
    onDone();
  } });
  t.steps[key].runId = run.id; store.save();
  events.emit(t.userId, 'thinktank', { id: t.id });
}

const ok = (t, n) => t.engines.filter((e) => t.steps[`${n}:${e}`] && t.steps[`${n}:${e}`].status === 'done');
const nameOf = (t, e) => engines.name(e, t.userId);

function round(t, n) {
  const idea = read(path.join(t.dir, 'idea.md'));
  let who = t.engines, system = t.kind === 'idea' ? R1_IDEA : R1, doc = idea, out = (e) => `round1/${t.names[e]}.md`;
  if (n === 2) {
    who = ok(t, 1);
    const reviews = who.map((e) => `\n\n=== Review by ${nameOf(t, e)} ===\n${read(path.join(t.dir, `round1/${t.names[e]}.md`))}`).join('');
    fs.writeFileSync(path.join(t.dir, 'all-reviews.md'), reviews.trim());
    system = R2; doc = `${idea}\n\n# Every review${reviews}`; out = (e) => `round2/${t.names[e]}.md`;
  }
  if (n === 3) {
    const lead = ok(t, 2)[0] || ok(t, 1)[0];
    who = [lead]; system = R3 + `\n\nThe AIs on the panel: ${ok(t, 1).map((e) => nameOf(t, e)).join(', ')}.`;
    doc = `${idea}\n\n# Reviews${ok(t, 1).map((e) => `\n\n=== ${nameOf(t, e)} ===\n${read(path.join(t.dir, `round1/${t.names[e]}.md`))}`).join('')}\n\n# Audits${ok(t, 2).map((e) => `\n\n=== ${nameOf(t, e)} ===\n${read(path.join(t.dir, `round2/${t.names[e]}.md`))}`).join('')}`;
    out = () => 'consensus.md';
  }
  t.status = 'round' + n; store.save();
  let left = who.length;
  const next = () => {
    if (--left > 0) return;
    if (n === 1) {
      if (!ok(t, 1).length) return fail(t, 'None of the AIs sent back a review. Open Workers to see what went wrong.');
      if (ok(t, 1).length === 1) return round(t, 3); // nobody to audit
      return round(t, 2);
    }
    if (n === 2) return round(t, 3);
    finalize(t);
  };
  for (const e of who) ask(t, e, n, system, doc, out(e), next);
}

function fail(t, msg) { t.status = 'failed'; t.error = msg; store.save(); events.emit(t.userId, 'thinktank', { id: t.id, done: true }); }

function finalize(t) {
  const consensus = read(path.join(t.dir, 'consensus.md')).trim();
  const r1 = ok(t, 1), r2 = ok(t, 2);
  const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const verdicts = t.engines.map((e) => `- **${nameOf(t, e)}:** ${verdictOf(read(path.join(t.dir, `round1/${t.names[e]}.md`))) || '—'}`).join('\n');
  const doc = `# Think Tank: ${t.title}

${date} · Panel: ${t.engines.map((e) => nameOf(t, e)).join(', ')}

## Verdicts
${verdicts}

${consensus || '_The final step didn’t finish, so only the individual reviews are below._'}

---

# Full reviews
${r1.map((e) => `\n## ${nameOf(t, e)}\n\n${read(path.join(t.dir, `round1/${t.names[e]}.md`)).trim()}\n`).join('')}
${r2.length ? `\n---\n\n# How they audited each other\n${r2.map((e) => `\n## ${nameOf(t, e)}\n\n${read(path.join(t.dir, `round2/${t.names[e]}.md`)).trim()}\n`).join('')}` : ''}

---

# The idea they reviewed

${read(path.join(t.dir, 'idea.md')).replace(/^# [^\n]*\n+/, '').trim()}
`;
  fs.writeFileSync(path.join(t.dir, 'THINK-TANK.md'), doc);
  const p = t.projectId ? projects.get(t.userId, t.projectId) : null;
  if (p) { try { const f = path.join(p.dir, '08_reports', `Think Tank - ${t.title.replace(/[\\/:*?"<>|]+/g, '').slice(0, 60)}.md`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, doc); t.savedTo = f; } catch {} }
  t.status = consensus ? 'done' : 'partial'; t.endedAt = new Date().toISOString();
  store.log(t.userId, 'thinktank', `Think Tank finished: ${t.title}`);
  store.save(); events.emit(t.userId, 'thinktank', { id: t.id, done: true, title: t.title });
}
