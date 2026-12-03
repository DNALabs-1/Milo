// How Milo talks to you: seven levels, from caveman-simple to advanced engineer. 4 is regular.
import * as store from './store.js';
import * as i18n from './i18n.js';
import * as memory from './memory.js';

export const LEVELS = [
  { n: 1, name: 'Caveman', sample: 'Box broke. Push red button. Box good.', rule: 'Talk like a friendly caveman: tiny words, very short sentences, no jargon at all. Only the single most important point.' },
  { n: 2, name: 'Super simple', sample: 'The app stopped. Press Restart and it will work again.', rule: 'Explain like you would to a curious 10-year-old: everyday words, one idea per sentence, no technical terms. Use a simple comparison when it helps.' },
  { n: 3, name: 'Simple', sample: 'The app crashed. Press Restart; your work is saved.', rule: 'Use plain everyday language. If a technical word is needed, explain it in a few words. Keep it short.' },
  { n: 4, name: 'Regular', sample: 'The app crashed because it ran out of memory. Restart it; nothing was lost.', rule: 'Talk normally: clear, friendly and short. Use common tech words only when they help.' },
  { n: 5, name: 'Savvy', sample: 'It ran out of memory while loading the big file. Restart it, or split the file.', rule: 'The user is comfortable with tech. Use normal tech terms without explaining them, and get to the point.' },
  { n: 6, name: 'Technical', sample: 'OOM while parsing the 2 GB CSV. Stream it in chunks or raise the heap limit.', rule: 'Be technical and precise: proper terms, specifics, numbers, file names and commands where useful. Skip basics.' },
  { n: 7, name: 'Advanced engineer', sample: 'Heap exhausted in the CSV parse path (2.1 GB resident). Switch to a streaming parser with back-pressure; keep max-old-space-size as is.', rule: 'Talk like a senior engineer to another senior engineer: dense, exact, assume deep expertise, include root causes, trade-offs and exact commands or code. No hand-holding.' }
];
export const DEFAULT = 4;
export function of(userId) {
  const v = Number((((store.get().profiles[userId] || {}).prefs) || {}).level);
  return LEVELS.find((l) => l.n === v) || LEVELS[DEFAULT - 1];
}
// One line to add to any system prompt.
export const rule = (userId) => `How to talk to this user (level ${of(userId).n} of 7, “${of(userId).name}”): ${of(userId).rule}${i18n.of(userId) !== 'en' ? ` Always reply in ${i18n.NAME[i18n.of(userId)]}, even if the question or the material is in English (keep code, file names and commands as they are).` : ''}${memory.context(userId)}`;
