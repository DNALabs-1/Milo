// "Where do I click?": the desktop orb sends a screenshot of your screen and what you're trying to do. An AI
// that can see pictures finds the one thing to press, type in or copy next, and says where it is. The orb then
// flies over and points at it. Step by step: press Next and it looks again for the step after.
// The screenshot is used for this one question and deleted straight after.
import fs from 'node:fs';
import path from 'node:path';
import * as store from './store.js';
import * as ai from './ai.js';
import * as writer from './writer.js';

const RULES = (W, H) => `You are Milo, helping someone use their computer. You see a screenshot of their screen (${W} by ${H} pixels).
Find the ONE thing they should do next to reach their goal: the button or link to click, the box to type in, or the text to copy.
Ignore the small glowing round Milo orb (or Milo character) on the screen: that's you.
Reply with ONLY a JSON object, no other text:
{"found": true, "x": <left edge in pixels>, "y": <top edge in pixels>, "w": <width in pixels>, "h": <height in pixels>, "action": "click" | "type" | "copy" | "scroll" | "wait" | "done", "say": "<one short instruction, under 25 words, naming the thing exactly as it's written on the screen>"}
Coordinates are in pixels of THIS screenshot, measured from its top-left corner, and the box should tightly fit that one thing.
If the goal is already done, use "action": "done". If what they need isn't visible (it's lower down, in a menu, on another page), use "found": false and say what to do to get there (for example scroll down, or open the ☰ menu).
Never tell them to type passwords or secret keys anywhere you aren't sure of; for those, say what to enter, not the value.`;

export async function locate(userId, b) {
  const img = String(b.image || '');
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > 8e6) return { error: 'No screenshot came through. Try again.' };
  const W = Math.round(+b.w || 0), H = Math.round(+b.h || 0); if (!(W > 100 && H > 100)) return { error: 'Bad screenshot size.' };
  const goal = String(b.goal || '').trim().slice(0, 600); if (goal.length < 3) return { error: 'Say what you’re trying to do.' };
  const notes = String(b.notes || '').trim().slice(0, 3000);
  const done = (Array.isArray(b.history) ? b.history : []).map((x) => String(x).slice(0, 200)).slice(-12);
  const engine = ai.best(userId, 'vision');
  if (!engine) return { error: 'None of your AIs can see pictures yet. Connect Claude Code, Codex, Gemini, or an OpenAI, Anthropic or Google key (Settings › Engines).' };
  const ask = `${RULES(W, H)}\n\nTheir goal: ${goal}\n${notes ? `The instructions they were given for this (use them to know what comes next, but go by what's actually on the screen):\n${notes}\n` : ''}${done.length ? `Steps they've already done, in order:\n${done.map((x, i) => `${i + 1}. ${x}`).join('\n')}\nSo find the step after these.` : 'This is the first step.'}`;
  const cwd = path.join(store.dataDir(), 'jobs', 'locate'); fs.mkdirSync(cwd, { recursive: true });
  const m = img.match(/^data:image\/(\w+);base64,(.*)$/); const file = path.join(cwd, `screen-${Date.now()}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`);
  fs.writeFileSync(file, Buffer.from(m[2], 'base64'));
  const t = engine.startsWith('key:') || engine.startsWith('ollama:') ? writer.target(engine, userId) : null;
  const content = t ? (t.kind === 'anthropic'
    ? [{ type: 'image', source: { type: 'base64', media_type: img.slice(5, img.indexOf(';')), data: m[2] } }, { type: 'text', text: ask }]
    : [{ type: 'image_url', image_url: { url: img } }, { type: 'text', text: ask }]) : undefined;
  let r;
  try {
    r = await ai.run(userId, { engine, kind: 'locate', cwd, readOnly: true, web: false, title: 'Where to click', images: engine === 'codex' ? [file] : undefined, content,
      system: 'You find things on screenshots and answer with exact pixel boxes as JSON.',
      prompt: ask + (!t && engine !== 'codex' ? `\n\nThe screenshot is this image file: ${file}` : '') });
  } finally { try { fs.rmSync(file, { force: true }); } catch {} }
  if (r.error && !r.text) return { error: r.error };
  const j = ai.json(r.text);
  if (!j || typeof j !== 'object') return { error: 'The AI didn’t say where. Try again, or ask a little differently.', raw: String(r.text || '').slice(0, 300) };
  const num = (v) => Math.round(Number(v));
  const out = { found: !!j.found, action: ['click', 'type', 'copy', 'scroll', 'wait', 'done'].includes(j.action) ? j.action : 'click', say: String(j.say || '').slice(0, 300), engine: r.engineName };
  if (out.found && [j.x, j.y].every((v) => Number.isFinite(Number(v)))) {
    // keep the box on the screenshot
    out.x = Math.max(0, Math.min(W - 1, num(j.x))); out.y = Math.max(0, Math.min(H - 1, num(j.y)));
    out.w = Math.max(4, Math.min(W - out.x, num(j.w) || 40)); out.h = Math.max(4, Math.min(H - out.y, num(j.h) || 24));
  } else out.found = false;
  if (out.action === 'done') out.found = false;
  return out;
}
