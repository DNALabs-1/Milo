// The Milo folder: one place on the computer where Milo keeps your work, in a set layout.
//   Milo/
//     Projects/    one folder per project (brief, tasks, handoffs, outputs, reports)
//     Inbox/       drop files here for Milo to pick up
//     Research/    copies of web pages Milo's AI read, by day
//     Migrations/  notes from bringing projects in from other AI chats
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as store from './store.js';
import * as guide from './guide.js';
// Keep "Milo guide.md" in the Milo folder current (written at setup and whenever Milo starts).
export function writeGuide(abs) { try { if (abs && fs.existsSync(abs)) { const v = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version; fs.writeFileSync(path.join(abs, 'Milo guide.md'), guide.handbook(v)); } } catch {} }
export function writeGuides() { for (const p of Object.values(store.get().profiles || {})) writeGuide(p && p.prefs && p.prefs.home); }

export const PARTS = [
  ['Projects', 'One folder per project. Each has the same layout, so every AI knows where things are.'],
  ['Inbox', 'Drop files here for Milo to pick up.'],
  ['Research', 'Copies of web pages Milo’s AI read, sorted by day, so you can check its sources.'],
  ['Migrations', 'Notes from bringing projects in from your other AI chats.']
];
export const suggest = () => path.join(os.homedir(), 'Milo');

export function get(userId) {
  const p = ((store.get().profiles[userId] || {}).prefs || {}).home;
  return p && fs.existsSync(p) ? p : '';
}
export const dir = (userId, part) => { const h = get(userId); return h ? path.join(h, part) : ''; };

export function setup(userId, wanted) {
  const abs = path.resolve(String(wanted || suggest()).replace(/^~(?=$|[\\/])/, os.homedir()));
  if (abs === os.homedir() || abs === path.parse(abs).root) return { error: 'Pick a folder inside your home folder, like ' + suggest() };
  try {
    fs.mkdirSync(abs, { recursive: true });
    for (const [nm] of PARTS) fs.mkdirSync(path.join(abs, nm), { recursive: true });
    writeGuide(abs);
    const readme = path.join(abs, 'README.md');
    if (!fs.existsSync(readme)) fs.writeFileSync(readme, `# Milo\n\nThis folder is where Milo keeps your work.\n\n${PARTS.map(([n, d]) => `- **${n}/**: ${d}`).join('\n')}\n\nEverything here stays on this computer unless you turn on Google Drive sync or link a project to GitHub.\n`);
  } catch (e) { return { error: 'Couldn’t create that folder: ' + e.message }; }
  const db = store.get();
  if (!db.folders.some((f) => f.userId === userId && f.path === abs)) db.folders.push({ id: store.id('f_'), userId, path: abs, name: 'Milo', access: 'rw', addedAt: new Date().toISOString() });
  const prof = db.profiles[userId] = db.profiles[userId] || { prefs: {} };
  prof.prefs = { ...(prof.prefs || {}), home: abs };
  store.log(userId, 'folder', 'Set up the Milo folder at ' + abs);
  store.save();
  return { ok: true, home: abs };
}
