// Studio › Video tools: quick edits to a video on your computer, done on your computer.
// Trim, make it vertical for Reels/TikTok/Shorts, square, smaller file, GIF, pull out the audio, mute, speed up.
// The result is saved next to the original (the original is never changed).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import * as store from './store.js';
import * as events from './events.js';
import * as installer from './installer.js';

export const OPS = [
  ['trim', 'Trim', 'Keep just the part you want.'],
  ['vertical', 'Vertical 9:16', 'For Reels, TikTok and Shorts.'],
  ['square', 'Square 1:1', 'For Instagram and ads.'],
  ['wide', 'Widescreen 16:9', 'For YouTube.'],
  ['small', 'Smaller file', 'Easier to send or upload.'],
  ['gif', 'GIF', 'A short looping GIF.'],
  ['audio', 'Audio only (MP3)', 'Pull the sound out.'],
  ['mute', 'Remove sound', 'Same video, no audio.'],
  ['fast', '2× speed', 'Speed it up.']
];
const t = (v) => /^\d{1,2}(:\d{1,2}){0,2}(\.\d+)?$/.test(String(v || '').trim()) ? String(v).trim() : '';
function args(op, src, out, b) {
  const base = ['-y', '-hide_banner'];
  const fit = (w, hh) => ['-vf', `scale=${w}:${hh}:force_original_aspect_ratio=decrease,pad=${w}:${hh}:(ow-iw)/2:(oh-ih)/2:color=black`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac'];
  switch (op) {
    case 'trim': { const ss = t(b.start) || '0', to = t(b.end); return [...base, '-ss', ss, ...(to ? ['-to', to] : []), '-i', src, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-c:a', 'aac', out]; }
    case 'vertical': return [...base, '-i', src, ...fit(1080, 1920), out];
    case 'square': return [...base, '-i', src, ...fit(1080, 1080), out];
    case 'wide': return [...base, '-i', src, ...fit(1920, 1080), out];
    case 'small': return [...base, '-i', src, '-vf', 'scale=-2:min(720\\,ih)', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-c:a', 'aac', '-b:a', '96k', out];
    case 'gif': return [...base, '-ss', t(b.start) || '0', '-t', '8', '-i', src, '-vf', 'fps=12,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse', out];
    case 'audio': return [...base, '-i', src, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', out];
    case 'mute': return [...base, '-i', src, '-an', '-c:v', 'copy', out];
    case 'fast': return [...base, '-i', src, '-filter_complex', '[0:v]setpts=0.5*PTS[v];[0:a]atempo=2.0[a]', '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', out];
  }
  return null;
}
const jobs = () => { const db = store.get(); if (!db.videoJobs) db.videoJobs = []; return db.videoJobs; };
export const list = (userId) => jobs().filter((j) => j.userId === userId).slice(0, 30);
export const ready = () => !!installer.ffmpegPath();

export function run(userId, b) {
  const ff = installer.ffmpegPath(); if (!ff) return { error: 'Set up the video tools first (one click, about 70 MB).', needTool: true };
  const src = path.resolve(String(b.file || ''));
  if (!src || !fs.existsSync(src) || !fs.statSync(src).isFile()) return { error: 'Pick a video file on this computer.' };
  if (!/\.(mp4|mov|m4v|mkv|webm|avi|wmv|mts|3gp)$/i.test(src)) return { error: 'That doesn’t look like a video file.' };
  const op = OPS.find((o) => o[0] === b.op); if (!op) return { error: 'Pick what to do.' };
  const ext = op[0] === 'gif' ? '.gif' : op[0] === 'audio' ? '.mp3' : '.mp4';
  const out = path.join(path.dirname(src), `${path.basename(src).replace(/\.[^.]+$/, '')} (${op[1].replace(/[^\w ]/g, '').trim()})${ext}`);
  const a = args(op[0], src, out, b); if (!a) return { error: 'Not supported.' };
  const j = { id: store.id('vj_'), userId, op: op[1], src, out, status: 'running', at: new Date().toISOString() };
  jobs().unshift(j); if (jobs().length > 100) jobs().length = 100; store.save();
  const p = spawn(ff, a, { windowsHide: true }); let err = '';
  p.stderr.on('data', (d) => { err = (err + d).slice(-3000); });
  p.on('close', (code) => {
    j.status = code === 0 && fs.existsSync(out) ? 'done' : 'failed'; j.error = j.status === 'failed' ? (err.split('\n').filter(Boolean).slice(-3).join(' ') || 'It didn’t work.') : '';
    store.save(); events.emit(userId, 'studio', { kind: 'video', id: j.id, done: true });
    events.emit(userId, 'notice', { text: j.status === 'done' ? `Your video is ready: ${path.basename(out)}` : `The video edit didn’t work: ${j.error.slice(0, 160)}`, go: 'studio/video' });
  });
  p.on('error', (e) => { j.status = 'failed'; j.error = e.message; store.save(); });
  return { ok: true, id: j.id };
}
