// Milo in your language. Milo's AIs answer in it, and the app's words are translated by your own AI
// the first time they appear, then saved on this computer so they're instant after that.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as engines from './engines.js';

export const LANGS = [
  ['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt', 'Português'], ['it', 'Italiano'],
  ['nl', 'Nederlands'], ['pl', 'Polski'], ['tr', 'Türkçe'], ['ru', 'Русский'], ['uk', 'Українська'], ['ar', 'العربية'],
  ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['zh', '中文'], ['ja', '日本語'], ['ko', '한국어'], ['vi', 'Tiếng Việt'],
  ['id', 'Bahasa Indonesia'], ['tl', 'Tagalog'], ['th', 'ไทย'], ['he', 'עברית'], ['sw', 'Kiswahili']
];
export const NAME = Object.fromEntries(LANGS);
export const of = (userId) => { const l = (((store.get().profiles[userId] || {}).prefs) || {}).lang; return NAME[l] ? l : 'en'; };

const file = (lang) => path.join(store.dataDir(), 'i18n', lang + '.json');
const dicts = {};
export function dict(lang) {
  if (!NAME[lang] || lang === 'en') return {};
  if (!dicts[lang]) { try { dicts[lang] = JSON.parse(fs.readFileSync(file(lang), 'utf8')); } catch { dicts[lang] = {}; } }
  return dicts[lang];
}
function save(lang) { fs.mkdirSync(path.dirname(file(lang)), { recursive: true }); fs.writeFileSync(file(lang), JSON.stringify(dicts[lang])); }

const busy = new Map(); // lang -> promise, one batch at a time per language
export async function translate(userId, lang, strings) {
  if (!NAME[lang] || lang === 'en') return {};
  const d = dict(lang);
  const want = [...new Set((Array.isArray(strings) ? strings : []).map((x) => String(x).trim()).filter((x) => x && x.length <= 400 && !d[x]))].slice(0, 120);
  if (!want.length) return {};
  while (busy.get(lang)) await busy.get(lang).catch(() => {});
  const todo = want.filter((x) => !d[x]); if (!todo.length) return Object.fromEntries(want.map((x) => [x, d[x]]));
  const pr = (store.get().profiles[userId] || {}).prefs || {};
  const av = engines.available(userId);
  // Fastest first: a local model or API key, then the default, then anything.
  const engine = (av.find((e) => !engines.isAgent(e.id) && !e.id.startsWith('cli:')) || av.find((e) => e.id === pr.defaultEngine) || av[0] || {}).id;
  if (!engine) return {};
  const job = new Promise((resolve) => {
    let out = '';
    const ask = `Translate these app interface texts from English to ${NAME[lang]}. Keep them short and natural, like a well-made app in ${NAME[lang]}. Keep brand names (Milo, Claude Code, Codex, GitHub, Google Drive, Vercel, Supabase, Ollama) and symbols as they are. Keep any “…”, arrows and punctuation.\nReply with ONLY a JSON object mapping each English text to its translation.\n\n${JSON.stringify(todo)}`;
    engines.start({ userId, engine, cwd: path.join(store.dataDir(), 'i18n'), readOnly: true, web: false, prompt: ask, title: `Translating Milo to ${NAME[lang]}`,
      write: engines.isAgent(engine) || engine.startsWith('cli:') ? undefined : { system: 'You translate app interface text. Reply with JSON only.', messages: [{ role: 'user', content: ask }], finish: (t) => { out = t; return []; } },
      onDone: (r) => {
        const j = String(out || r.summary || '').match(/\{[\s\S]*\}/); let o = {}; try { o = j ? JSON.parse(j[0]) : {}; } catch {}
        for (const k of todo) if (typeof o[k] === 'string' && o[k].trim()) d[k] = o[k].trim().slice(0, 600);
        save(lang); resolve();
      } });
  });
  fs.mkdirSync(path.join(store.dataDir(), 'i18n'), { recursive: true });
  busy.set(lang, job); try { await job; } finally { busy.delete(lang); }
  return Object.fromEntries(want.filter((x) => d[x]).map((x) => [x, d[x]]));
}
