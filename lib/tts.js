// Milo's own voice (and ears), running on this computer.
// Voice: Kokoro, a small free neural voice model (Apache 2.0), about 100 MB, offline after the first download.
// Ears: Whisper (MIT), for the desktop Milo orb's push-to-talk, about 80 MB, also offline.
// Both install with one click into Milo's data folder; nothing is sent anywhere to speak or listen.
// People with an OpenAI key can use OpenAI's voices instead. The browser's built-in voices stay as the fallback.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import * as store from './store.js';
import * as events from './events.js';
import * as vault from './vault.js';

const DIR = () => path.join(store.dataDir(), 'voice');
const PKG = { 'kokoro-js': '1.2.1' };
export const VOICES = [
  { id: 'bm_george', name: 'Milo', note: 'calm, British (default)' },
  { id: 'am_michael', name: 'Michael', note: 'warm, American' },
  { id: 'am_fenrir', name: 'Fenrir', note: 'deep, American' },
  { id: 'bm_lewis', name: 'Lewis', note: 'low, British' },
  { id: 'bm_fable', name: 'Fable', note: 'storyteller, British' },
  { id: 'af_heart', name: 'Heart', note: 'bright, American' },
  { id: 'af_bella', name: 'Bella', note: 'friendly, American' },
  { id: 'af_nova', name: 'Nova', note: 'clear, American' },
  { id: 'bf_emma', name: 'Emma', note: 'soft, British' },
  { id: 'bf_isabella', name: 'Isabella', note: 'crisp, British' }
];
export const OPENAI_VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'fable', 'onyx', 'nova', 'sage', 'shimmer', 'verse'];

let job = null, kokoro = null, loading = null, asr = null, asrLoading = null;
const installed = () => fs.existsSync(path.join(DIR(), 'node_modules', 'kokoro-js', 'package.json'));
const req = () => createRequire(path.join(DIR(), 'package.json'));
const prefs = (userId) => ((store.get().profiles[userId] || {}).prefs || {});
const openaiKey = (userId) => store.get().vault.find((v) => v.userId === userId && v.provider === 'openai');

export function status(userId) {
  const p = prefs(userId);
  return { engine: p.tts || (installed() ? 'milo' : 'browser'), voice: p.ttsVoice || '', installed: installed(), ready: !!kokoro, job, voices: VOICES, openai: !!openaiKey(userId), openaiVoices: OPENAI_VOICES, ears: installed() };
}

// One click: install the voice package into Milo's data folder, then load (downloads the model once).
export function install(userId) {
  if (job && !job.done) return { error: 'Already setting up.' };
  fs.mkdirSync(DIR(), { recursive: true });
  if (!fs.existsSync(path.join(DIR(), 'package.json'))) fs.writeFileSync(path.join(DIR(), 'package.json'), JSON.stringify({ name: 'milo-voice', private: true }));
  job = { step: 'install', msg: 'Getting Milo’s voice…', done: false, error: '' };
  const say = (o) => { job = { ...job, ...o }; events.emit(userId, 'voice', job); };
  say({});
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const ch = spawn(npm, ['install', '--no-audit', '--no-fund', '--prefix', DIR(), ...Object.entries(PKG).map(([k, v]) => `${k}@${v}`)], { cwd: DIR(), shell: process.platform === 'win32', windowsHide: true, env: { ...process.env, ONNXRUNTIME_NODE_INSTALL_CUDA: 'skip' } });
  let log = ''; ch.stdout.on('data', (d) => { log += d; }); ch.stderr.on('data', (d) => { log += d; });
  ch.on('error', (e) => say({ done: true, error: 'Couldn’t run npm: ' + e.message, msg: 'Couldn’t install the voice.' }));
  ch.on('close', async (code) => {
    if (code !== 0) { say({ done: true, error: log.slice(-400), msg: 'The voice didn’t install. Check your internet connection and try again.' }); return; }
    say({ step: 'model', msg: 'Downloading the voice model (about 100 MB, once)…' });
    try { await load(); await speak(userId, 'Hello. This is my voice.', 'bm_george'); const prof = store.get().profiles[userId]; if (prof) { prof.prefs = { ...(prof.prefs || {}), tts: 'milo' }; store.save(); } say({ step: 'ready', done: true, msg: 'Milo’s voice is ready.' }); }
    catch (e) { say({ done: true, error: e.message, msg: 'The voice model didn’t download: ' + e.message }); }
  });
  return { ok: true };
}

async function load() {
  if (kokoro) return kokoro;
  if (loading) return loading;
  loading = (async () => {
    const r = req();
    const tf = r('@huggingface/transformers'); tf.env.cacheDir = path.join(DIR(), 'models');
    const { KokoroTTS } = r('kokoro-js');
    kokoro = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
    return kokoro;
  })();
  try { return await loading; } finally { loading = null; }
}

// Plain text that sounds right out loud: no markdown, links or code.
export const speakable = (t) => String(t || '').replace(/```[\s\S]*?```/g, ' (code on screen) ').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/\S+/g, 'the link').replace(/[#*_>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500);

let queue = Promise.resolve();
const cache = new Map();
// Returns { audio: Buffer, type }.
export function speak(userId, text, voiceOverride) {
  const st = status(userId); const t = speakable(text); if (!t) return Promise.resolve({ error: 'Nothing to say.' });
  let engine = voiceOverride && VOICES.some((v) => v.id === voiceOverride) ? 'milo' : st.engine;
  if (engine === 'milo' && (((store.get().profiles[userId] || {}).prefs || {}).lang || 'en') !== 'en') engine = 'browser'; // Milo's own voice speaks English; other languages use the device's voice
  const key = engine + '|' + (voiceOverride || st.voice) + '|' + (Number(prefs(userId).ttsSpeed) || 1) + '|' + t; // speed too, or a new speed replays the old sound
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  const run = async () => {
    let out;
    if (engine === 'openai') {
      const e = openaiKey(userId); if (!e) return { error: 'Add an OpenAI key to use OpenAI’s voices.' };
      const voice = OPENAI_VOICES.includes(voiceOverride || st.voice) ? (voiceOverride || st.voice) : 'onyx';
      const r = await fetch('https://api.openai.com/v1/audio/speech', { method: 'POST', headers: { Authorization: 'Bearer ' + vault.decrypt(e.secret), 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice, input: t, response_format: 'mp3', instructions: 'Calm, warm, confident assistant.' }) });
      if (!r.ok) return { error: 'OpenAI’s voice answered with an error (' + r.status + ').' };
      out = { audio: Buffer.from(await r.arrayBuffer()), type: 'audio/mpeg' };
    } else if (engine === 'milo') {
      if (!installed()) return { error: 'Milo’s voice isn’t installed yet.' };
      const k = await load();
      const voice = VOICES.some((v) => v.id === (voiceOverride || st.voice)) ? (voiceOverride || st.voice) : 'bm_george';
      const a = await k.generate(t, { voice, speed: Math.min(1.5, Math.max(0.7, Number(prefs(userId).ttsSpeed) || 1)) });
      out = { audio: Buffer.from(a.toWav()), type: 'audio/wav' };
    } else return { error: 'browser' };
    cache.set(key, out); if (cache.size > 40) cache.delete(cache.keys().next().value);
    return out;
  };
  const p = queue.then(run, run); queue = p.catch(() => {});
  return p.catch((e) => ({ error: e.message }));
}

// Speech to text for the desktop orb: 16 kHz mono samples in, words out.
export async function hear(pcm, lang) {
  if (!installed()) return { error: 'Install Milo’s voice first (Settings › Milo’s voice). It includes Milo’s ears.' };
  if (!asr) {
    if (!asrLoading) asrLoading = (async () => { const tf = req()('@huggingface/transformers'); tf.env.cacheDir = path.join(DIR(), 'models'); return tf.pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', { dtype: 'q8', device: 'cpu' }); })();
    try { asr = await asrLoading; } finally { asrLoading = null; }
  }
  const r = await asr(pcm, { language: lang && lang !== 'en' ? lang : 'en', task: 'transcribe', chunk_length_s: 30 });
  return { text: String((r && r.text) || '').trim() };
}
