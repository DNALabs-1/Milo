// Problems: every time something fails in Milo (an AI step, an install, a download, the voice, sync, live numbers),
// it's written down here with exactly what went wrong, why in plain words, and how to fix it.
// Milo also tells you straight away and offers to fix it with you.
import * as store from './store.js';
import * as events from './events.js';

const RULES = [
  [/not (logged|signed) in|authenticat|please log ?in|401|unauthori[sz]ed|invalid api key|expired token|sign in again|credentials/i, 'The AI isn’t signed in, or its sign-in or key has expired.', 'Open Settings › Engines and press Sign in next to it (or paste a fresh API key). Then press Try again.', 'settings/engines'],
  [/rate.?limit|429|usage limit|quota|limit reached|exceeded|too many requests|credit balance|insufficient.?(funds|credit)/i, 'You hit a limit: your plan’s usage limit, the service’s rate limit, or you ran out of credit.', 'Wait a while (plan limits usually reset within a few hours), switch this step to another AI, or top up credit with the service. Fewer tasks at once also helps (Settings › Guardrails).', 'usage'],
  [/ENOTFOUND|ECONNREFUSED|ECONNRESET|fetch failed|network|ETIMEDOUT|timed? ?out|socket hang up|getaddrinfo|internet/i, 'Milo couldn’t reach the internet or the service it needed.', 'Check this computer is online, then press Try again. If it’s a cloud GPU or a computer at home, check that server is switched on.', ''],
  [/ENOSPC|no space left|disk (is )?full/i, 'This computer’s disk is full.', 'Free up some space (empty the trash, delete big downloads), then press Try again.', ''],
  [/out of memory|\bOOM\b|cuda error|not enough memory|killed.*memory|allocate/i, 'The computer ran out of memory (usually a local model that’s too big).', 'Pick a smaller local model in Settings › Local models, or close other big apps, then try again.', 'settings/local'],
  [/model .*(not found|does not exist)|unknown model|no such model|model_not_found/i, 'The AI model it asked for isn’t available.', 'Pick a different model for this AI in Settings › Engines (or download it in Local models).', 'settings/engines'],
  [/EACCES|EPERM|permission denied|operation not permitted|access is denied/i, 'Milo wasn’t allowed to open or change a file or folder.', 'Make sure the folder is added in Settings › Files & folders with “can change files”, and that the file isn’t open in another app.', 'settings/files'],
  [/ENOENT|command not found|not recognized as an internal|is not installed|isn.t installed|no such file/i, 'A program or file Milo needed wasn’t there.', 'Install the missing tool from Settings › Engines (or the place that asked for it), then press Try again.', 'settings/engines'],
  [/npm (ERR|error)|install(er)? (stopped|failed)|didn.t install/i, 'An install didn’t finish.', 'Check the internet connection and press the install button again. The last lines of the log below say what stopped it.', ''],
  [/stopped by you|SIGTERM|was stopped/i, 'It was stopped before it finished.', 'Press Try again when you’re ready.', '']
];

export function explain(text) {
  const t = String(text || '');
  for (const [rx, why, fix, go] of RULES) if (rx.test(t)) return { why, fix, go };
  return { why: 'Something went wrong that Milo doesn’t have a ready answer for. The exact error is below.', fix: 'Press “Ask Milo to fix it”: Milo reads the error and the log and walks you through it.', go: '' };
}

const all = () => { const db = store.get(); if (!db.problems) db.problems = []; return db.problems; };

// Record one failure. userId null = every admin (for things like updates and installs).
export function record(userId, p) {
  const ids = userId ? [userId] : store.get().users.filter((u) => u.role === 'admin').map((u) => u.id);
  const ex = explain(`${p.error || ''}\n${p.detail || ''}`);
  for (const uid of ids) {
    const list = all();
    // the same thing failing again bumps the existing entry instead of piling up
    const same = list.find((x) => x.userId === uid && x.status === 'open' && x.key && x.key === p.key);
    if (same) { if (p.runId) same.runId = p.runId; same.count = (same.count || 1) + 1; same.at = new Date().toISOString(); same.error = String(p.error || same.error).slice(0, 2000); store.save(); continue; }
    const item = { id: store.id('pb_'), userId: uid, at: new Date().toISOString(), status: 'open', count: 1, area: p.area || 'Milo', title: String(p.title || 'Something failed').slice(0, 160), error: String(p.error || '').slice(0, 2000), detail: String(p.detail || '').slice(-3000), why: p.why || ex.why, fix: p.fix || ex.fix, go: p.go || ex.go, retry: p.retry || null, key: p.key || '', runId: p.runId || null };
    list.unshift(item); if (list.length > 400) list.length = 400;
    store.save();
    events.emit(uid, 'problem', { id: item.id, title: item.title, why: item.why, fix: item.fix });
  }
}

export const list = (userId) => all().filter((x) => x.userId === userId);
export function set(userId, id, status) { const x = all().find((p) => p.id === id && p.userId === userId); if (!x) return { error: 'Not found.' }; x.status = status === 'fixed' ? 'fixed' : status === 'open' ? 'open' : 'dismissed'; x.closedAt = new Date().toISOString(); store.save(); return { ok: true }; }
export function clear(userId) { const db = store.get(); db.problems = all().filter((x) => x.userId !== userId || x.status === 'open'); store.save(); return { ok: true }; }

// Watch Milo's own live updates for failures.
const AREA = { voice: 'Milo’s voice', buddy: 'Desktop orb', starter: 'Starter brain', 'cloud-pull': 'Cloud GPU', pull: 'Local models', migrate: 'Bringing projects in', update: 'Updates', thinktank: 'Think Tank' };
export function start(readLog) {
  events.hooks.add((userId, type, d) => {
    if (!d || typeof d !== 'object') return;
    if (type === 'run' && d.status === 'failed' && d.id) {
      let tail = ''; try { tail = String(readLog(d.id) || '').split('\n').slice(-25).join('\n'); } catch {}
      record(d.userId || userId, { area: d.engine ? engineName(d.engine) : 'AI step', title: `${d.title || 'A step'} failed`, error: d.error, detail: tail, retry: d.projectId && d.taskId ? { kind: 'task', projectId: d.projectId, taskId: d.taskId } : null, go: '', key: 'run:' + (d.taskId || d.chatId || d.title || d.id), runId: d.id });
      return;
    }
    if (AREA[type] && d.error && (d.done || d.status === 'failed' || type === 'update')) {
      const err = typeof d.error === 'string' ? d.error : JSON.stringify(d.error);
      record(userId, { why: d.why || '', fix: d.fix || '', go: type === 'update' ? 'settings/admin' : '', area: AREA[type], title: d.msg && /n.t|fail|error|couldn/i.test(d.msg) ? d.msg : `${AREA[type]}: something failed`, error: err, key: type + ':' + (d.model || d.id || '') });
    }
  });
}
const engineName = (id) => ({ claude: 'Claude Code', codex: 'Codex', gemini: 'Gemini CLI', agy: 'Antigravity CLI' }[id] || (id.startsWith('ollama:') ? 'Local · ' + id.slice(7) : id.startsWith('key:') ? 'API key AI' : id));
