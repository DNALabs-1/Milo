// Swarm steps: Milo itself runs the swarm, not a single chat pretending to.
//  1. PLAN   the lead AI splits the step into small, independent pieces (plan.json)
//  2. WORK   Milo starts one helper run per piece, many at the same time (up to the step's helper limit)
//  3. CHECK  the lead AI audits every piece; anything that isn't right goes back to its helper with notes
//            (up to 2 fix rounds)
//  4. MERGE  the lead AI stitches the passed pieces into the step's outputs and writes the handoff
// Everything is saved in the project under 01_tasks/swarms/<step>/, so you can open any piece and see who did it.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as engines from './engines.js';
import * as events from './events.js';
import * as writer from './writer.js';

const ROUNDS = 2;
export const MAX_HELPERS = 20;

const rel = (t, ...x) => ['01_tasks', 'swarms', t.id, ...x].join('/');
const abs = (p, r) => path.join(p.dir, ...r.split('/'));
function readJson(file) {
  try {
    let s = fs.readFileSync(file, 'utf8').trim();
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    return JSON.parse(a >= 0 ? s.slice(a, b + 1) : s);
  } catch { return null; }
}
const brief = (p) => { try { return fs.readFileSync(path.join(p.dir, '00_brief', 'BRIEF.md'), 'utf8').slice(0, 4000); } catch { return ''; } };

// ---------- prompts ----------
const house = (p) => `You are working inside the project folder "${p.name}". Read CLAUDE.md (or AGENTS.md) for the house rules.`;
function planPrompt(p, t, n) {
  return `${house(p)}
You are the LEAD agent for step ${t.id} ("${t.title}"). Read the task card 01_tasks/cards/${t.id}.md.
Do NOT do the work yourself. Split it into between 2 and ${n} small pieces that different helpers can do at the same time, without waiting on each other. Give each helper everything it needs: what to make, what to read, and how it should look.
Write the plan as JSON to ${rel(t, 'plan.json')} in exactly this shape and nothing else:
{"pieces":[{"id":"p1","title":"short name","instructions":"everything the helper needs","output":"${rel(t, 'out', 'p1.md')}"}]}
Use ids p1, p2, p3 and so on. Every output must be inside ${rel(t, 'out')}/. Do not write any other file.`;
}
function helperPrompt(p, t, pc) {
  return `${house(p)}
You are one HELPER in a swarm working on step ${t.id} ("${t.title}"). Other helpers are doing the other pieces at the same time.
Do ONLY this piece:
Piece ${pc.id}: ${pc.title}
${pc.instructions}
${pc.fix ? `\nA reviewer sent your last attempt back. Fix this:\n${pc.fix}\n` : ''}
Save your finished result to ${pc.output}. Do not edit any other file and do not write a handoff note.`;
}
function auditPrompt(p, t, ids, round) {
  return `${house(p)}
You are the LEAD agent checking your swarm's work for step ${t.id} ("${t.title}"). Read the task card 01_tasks/cards/${t.id}.md and the plan ${rel(t, 'plan.json')}.
Check these pieces: ${ids.join(', ')}. Each piece's result is at the "output" path in the plan. A piece passes only if it fully does its instructions, fits the card's "Done means" list, and is good enough to use as-is.
Write ${rel(t, `audit-${round}.json`)} in exactly this shape and nothing else:
{"results":[{"id":"p1","pass":true,"fix":""},{"id":"p2","pass":false,"fix":"exactly what to change"}]}
Do not fix the pieces yourself.`;
}
function mergePrompt(p, t, sw) {
  const ok = sw.pieces.filter((x) => x.status === 'passed').map((x) => `${x.id} (${x.output})`);
  const bad = sw.pieces.filter((x) => x.status !== 'passed');
  return `${house(p)}
You are the LEAD agent finishing step ${t.id} ("${t.title}"). Read the task card 01_tasks/cards/${t.id}.md.
Your swarm's checked pieces are: ${ok.join(', ') || 'none'}.
Combine them into the step's final outputs listed under "Save your work here" in the card. Smooth out small differences so it reads as one piece of work. Do not redo pieces from scratch.
${bad.length ? `These pieces did not pass after ${ROUNDS} fix rounds: ${bad.map((x) => `${x.id} "${x.title}"${x.fix ? ` (reviewer: ${x.fix})` : ''}`).join('; ')}. Do your best with them and list them under Problems in the handoff.` : ''}
Then write 02_handoffs/${t.id}.md LAST, following CLAUDE.md / AGENTS.md. Include the line: "Swarm: ${sw.pieces.length} pieces · ${sw.pieces.filter((x) => x.status === 'passed' && !x.fixed).length} passed first time · ${sw.pieces.filter((x) => x.fixed && x.status === 'passed').length} fixed after review · ${bad.length} not passed".`;
}

// ---------- running ----------
const live = new Map(); // taskId -> { stopped }

// A lead that can't open files itself (a local model or an API key): Milo hands it the card and the pieces,
// and saves its replies (the plan, the checks, the final result) into the project.
const isText = (e) => !engines.isAgent(e) && !String(e).startsWith('cli:');
const cardText = (p, t) => { try { return fs.readFileSync(path.join(p.dir, '01_tasks', 'cards', t.id + '.md'), 'utf8').slice(0, 8000); } catch { return `${t.title}\n${t.goal || ''}`; } };
const pieceText = (p, pc) => { try { return fs.readFileSync(abs(p, pc.output), 'utf8').slice(0, 6000); } catch { return '(nothing saved)'; } };
const saveRaw = (file) => (txt) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, txt); return [file]; };

export function start(p, t, cb) {
  const lead = t.engine;
  const textLead = isText(lead);
  const helperEngine = t.swarm.engine && engines.valid(t.swarm.engine, p.userId) ? t.swarm.engine : lead;
  const n = Math.max(2, Math.min(MAX_HELPERS, Number(t.swarm.helpers) || Number(p.maxHelpers) || 4));
  const dir = abs(p, rel(t));
  if (fs.existsSync(dir)) fs.renameSync(dir, `${dir}.previous-${Date.now()}`);
  fs.mkdirSync(path.join(dir, 'out'), { recursive: true });
  const sw = t.swarmRun = { phase: 'plan', round: 0, lead, helperEngine, max: n, pieces: [], startedAt: new Date().toISOString(), note: '' };
  const key = `${p.id}:${t.id}`; const ctl = { stopped: false }; live.set(key, ctl);
  t.status = 'running';
  const save = () => { store.save(); events.emit(p.userId, 'project', { id: p.id }); };
  const fail = (msg) => { live.delete(key); sw.phase = 'failed'; sw.note = msg; t.status = 'failed'; store.log(p.userId, 'swarm', `${p.name}: ${t.id} swarm stopped: ${msg}`); cb.saved(); save(); };
  const leadName = engines.name(lead, p.userId);
  const sys = `You are the lead of a team of AI helpers working on the project "${p.name}" through Milo. You can't open files yourself: Milo gives you what you need and saves your reply.`;
  const leadRun = (title, prompt, next, write) => {
    const r = engines.start({ userId: p.userId, engine: lead, cwd: p.dir, projectDir: p.dir, prompt, write: textLead ? write : null, web: title === 'swarm merge', title: `${p.name} · ${t.id} ${title}`, projectId: p.id, taskId: t.id,
      onDone: (run) => { if (ctl.stopped) return; if (run.status === 'stopped') { ctl.stopped = true; stopAll(p, t); t.status = 'todo'; sw.phase = 'stopped'; live.delete(key); save(); return; } next(run); } });
    t.runId = r.id; save();
  };

  // 1. plan
  store.log(p.userId, 'swarm', `${p.name}: ${t.id} swarm started, up to ${n} helpers`);
  leadRun('swarm plan', planPrompt(p, t, n), () => {
    const plan = readJson(path.join(dir, 'plan.json'));
    const list = plan && Array.isArray(plan.pieces) ? plan.pieces.slice(0, MAX_HELPERS * 2) : [];
    if (!list.length) return fail('The lead AI didn’t write a usable plan. Open its log, then run the step again.');
    sw.pieces = list.map((x, i) => {
      const id = /^[\w-]{1,20}$/.test(String(x.id)) ? String(x.id) : `p${i + 1}`;
      let out = String(x.output || '').replace(/\\/g, '/');
      if (!out.startsWith(rel(t, 'out') + '/') || out.includes('..')) out = rel(t, 'out', `${id}.md`);
      return { id, title: String(x.title || id).slice(0, 120), instructions: String(x.instructions || x.title || '').slice(0, 6000), output: out, status: 'todo', tries: 0, runId: null, fix: '', fixed: false };
    });
    sw.phase = 'work'; save();
    work(sw.pieces, 1);
  }, { system: sys, messages: [{ role: 'user', content: `Project brief:\n${brief(p)}\n\nTask card:\n${cardText(p, t)}\n\nDo NOT do the work yourself. Split it into between 2 and ${n} small pieces that different helpers can do at the same time, without waiting on each other. Give each helper everything it needs: what to make and how it should look.\nReply with ONLY JSON in exactly this shape:\n{"pieces":[{"id":"p1","title":"short name","instructions":"everything the helper needs"}]}` }], finish: saveRaw(path.join(dir, 'plan.json')) });

  // 2. work: one helper per piece, all at once (the run queue keeps it to the helper limit)
  const work = (pieces, round) => {
    let left = pieces.length;
    for (const pc of pieces) {
      pc.status = 'running'; pc.tries++;
      const text = !engines.isAgent(helperEngine) && !String(helperEngine).startsWith('cli:');
      const write = text ? {
        system: 'You are one helper in a team of AI agents. Do only the piece you are given, completely. Reply with the finished result only, ready to save as a file. No preamble.',
        messages: [{ role: 'user', content: `Project brief:\n${brief(p)}\n\nStep: ${t.title}\n${t.goal || ''}\n\nYour piece (${pc.id}): ${pc.title}\n${pc.instructions}${pc.fix ? `\n\nA reviewer sent your last attempt back. Fix this:\n${pc.fix}` : ''}` }],
        finish: (txt) => { const f = abs(p, pc.output); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, txt); return [pc.output]; },
      } : null;
      const r = engines.start({ userId: p.userId, engine: helperEngine, cwd: p.dir, projectDir: p.dir, prompt: helperPrompt(p, t, pc), write, title: `${p.name} · ${t.id} helper ${pc.id}: ${pc.title}`, projectId: p.id, taskId: t.id, lane: `swarm:${p.id}:${t.id}`, laneMax: n,
        onDone: (run) => {
          if (ctl.stopped) return;
          pc.status = fs.existsSync(abs(p, pc.output)) && run.status === 'done' ? 'done' : 'missing';
          save();
          if (--left === 0) audit(pieces, round);
        } });
      pc.runId = r.id;
    }
    save();
  };

  // 3. check: the lead audits; failed pieces go back to their helper with notes
  const audit = (pieces, round) => {
    sw.phase = 'check'; sw.round = round; save();
    const missing = pieces.filter((x) => x.status === 'missing');
    missing.forEach((x) => { x.status = 'fix'; x.fix = 'No result was saved. Do the piece and save it to the output path.'; });
    const toCheck = pieces.filter((x) => x.status === 'done');
    const after = () => {
      const again = pieces.filter((x) => x.status === 'fix');
      if (again.length && round < ROUNDS) { again.forEach((x) => { x.fixed = true; }); sw.phase = 'work'; save(); return work(again, round + 1); }
      again.forEach((x) => { x.status = 'failed'; });
      merge();
    };
    if (!toCheck.length) return after();
    leadRun(`swarm check, round ${round}`, auditPrompt(p, t, toCheck.map((x) => x.id), round), () => {
      const a = readJson(path.join(dir, `audit-${round}.json`));
      const res = new Map((a && Array.isArray(a.results) ? a.results : []).map((x) => [String(x.id), x]));
      for (const pc of toCheck) {
        const r = res.get(pc.id);
        if (!r || r.pass === true || r.pass === 'true') { pc.status = 'passed'; pc.fix = ''; if (!r) pc.unchecked = true; }
        else { pc.status = 'fix'; pc.fix = String(r.fix || 'The reviewer didn’t pass it. Make it match the instructions exactly.').slice(0, 1500); }
      }
      after();
    }, { system: sys, messages: [{ role: 'user', content: `Task card:\n${cardText(p, t)}\n\nCheck your helpers' pieces. A piece passes only if it fully does its instructions and is good enough to use as-is.\n\n${toCheck.map((pc) => `=== ${pc.id}: ${pc.title} ===\nInstructions: ${pc.instructions.slice(0, 1500)}\nResult:\n${pieceText(p, pc)}`).join('\n\n')}\n\nReply with ONLY JSON in exactly this shape:\n{"results":[{"id":"p1","pass":true,"fix":""},{"id":"p2","pass":false,"fix":"exactly what to change"}]}` }], finish: saveRaw(path.join(dir, `audit-${round}.json`)) });
  };

  // 4. merge into the step's outputs and hand off
  const merge = () => {
    sw.phase = 'merge'; save();
    leadRun('swarm merge', mergePrompt(p, t, sw), () => {
      live.delete(key);
      const passed = sw.pieces.filter((x) => x.status === 'passed').length;
      sw.phase = 'done'; sw.endedAt = new Date().toISOString();
      store.log(p.userId, 'swarm', `${p.name}: ${t.id} swarm finished · ${passed}/${sw.pieces.length} pieces passed`);
      const hf = path.join(p.dir, '02_handoffs', t.id + '.md');
      if (fs.existsSync(hf)) cb.done(hf); else t.status = 'needs-check';
      cb.saved(); save();
    }, textLead ? (() => {
      const w = writer.taskPrompt(p, t, cardText(p, t));
      const ok = sw.pieces.filter((x) => x.status === 'passed');
      const extra = `\n\nYour team already did the work in pieces. Combine them into the final result. Smooth out small differences so it reads as one piece of work. Don't redo them from scratch.\n\n${ok.map((pc) => `=== Piece ${pc.id}: ${pc.title} ===\n${pieceText(p, pc)}`).join('\n\n')}`;
      return { system: w.system, messages: [{ role: 'user', content: w.messages[0].content + extra }], finish: (txt) => {
        const made = writer.saveTask(p, t, w.outs, txt, leadName);
        const passed = sw.pieces.filter((x) => x.status === 'passed');
        try { fs.appendFileSync(path.join(p.dir, '02_handoffs', t.id + '.md'), `Swarm: ${sw.pieces.length} pieces · ${passed.filter((x) => !x.fixed).length} passed first time · ${passed.filter((x) => x.fixed).length} fixed after review · ${sw.pieces.length - passed.length} not passed\n`); } catch {}
        return made;
      } };
    })() : null);
  };
  return { run: { id: t.runId } };
}

export function stopAll(p, t) {
  const key = `${p.id}:${t.id}`; const c = live.get(key); if (c) c.stopped = true; live.delete(key);
  for (const pc of t.swarmRun?.pieces || []) if (pc.runId && pc.status === 'running') { try { engines.stop(pc.runId, p.userId); } catch {} pc.status = 'todo'; }
  if (t.runId) { try { engines.stop(t.runId, p.userId); } catch {} }
}

// Milo was closed mid-swarm: nothing is still running, so mark those steps ready to run again.
export function recover() {
  for (const p of store.get().projects) for (const t of p.tasks || []) {
    if (t.swarmRun && !['done', 'failed', 'stopped'].includes(t.swarmRun.phase)) { t.swarmRun.phase = 'stopped'; t.swarmRun.note = 'Milo was closed while this swarm was working. Run the step again.'; if (['running', 'queued'].includes(t.status)) t.status = 'todo'; }
  }
  store.save();
}
