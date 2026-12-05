// Builds the website Vercel serves:
//   /            landing + download page (site/, a Vite + React build; falls back to web/index.html)
//   /board/      the live agent board shown on the landing page (board/, a Vite + React build)
//   /app/        the phone web app (same screens as Milo, talking through the encrypted relay)
//   /download/milo.zip   the app people install, zipped fresh from this repo
// Run `npm run build` inside site/ and board/ first (vercel.json does this); this script then
// copies their output in. The app and the download need no dependencies.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { RELAY } from '../lib/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist');
fs.rmSync(OUT, { recursive: true, force: true });
const mk = (p) => fs.mkdirSync(path.join(OUT, p), { recursive: true });
const cp = (from, to) => { fs.mkdirSync(path.dirname(path.join(OUT, to)), { recursive: true }); fs.copyFileSync(path.join(ROOT, from), path.join(OUT, to)); };

// ---- website ----
mk('app'); mk('download');
const copyDir = (from, to) => fs.cpSync(path.join(ROOT, from), path.join(OUT, to), { recursive: true });
const SITE = fs.existsSync(path.join(ROOT, 'site/dist/index.html'));
if (SITE) copyDir('site/dist', '.');
else for (const f of fs.readdirSync(path.join(ROOT, 'web'))) cp('web/' + f, f);
if (fs.existsSync(path.join(ROOT, 'board/dist/index.html'))) copyDir('board/dist', 'board');
for (const d of ['flow']) if (fs.existsSync(path.join(ROOT, `demos/${d}/dist/index.html`))) copyDir(`demos/${d}/dist`, `demos/${d}`);
else console.warn('board/dist is missing: run `npm run build` in board/ to include the live agent board.');
for (const f of ['app.js', 'flow.js', 'overlay.js', 'app.css', 'classic.css', 'relay-client.js', 'icon.svg', 'sw.js', 'i18n.js', 'characters.js', 'characters.css', 'orb-sounds.js', 'boot.js', 'guide.js', 'help-docs.js']) cp('public/' + f, 'app/' + f);
cp('public/vendor/jsqr.js', 'app/jsqr.js');
for (const f of ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) if (fs.existsSync(path.join(ROOT, 'web', f))) cp('web/' + f, 'app/' + f);
fs.writeFileSync(path.join(OUT, 'app/config.js'), `window.MILO_REMOTE = true;\nwindow.MILO_RELAY = ${JSON.stringify({ url: RELAY.url, key: RELAY.key })};\n`);
fs.writeFileSync(path.join(OUT, 'app/manifest.webmanifest'), JSON.stringify({
  name: 'Milo', short_name: 'Milo', start_url: '/app/', scope: '/app/', display: 'standalone', background_color: '#04080B', theme_color: '#04080B',
  id: '/app/', description: 'Milo on your phone: talk to Milo and run your projects on your computer from anywhere.',
  icons: [{ src: '/app/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' }, { src: '/app/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }, { src: '/app/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  // Share a link or text from any app to Milo.
  share_target: { action: '/app/', method: 'GET', params: { title: 'share_title', text: 'share_text', url: 'share_url' } },
  shortcuts: [{ name: 'Talk to Milo', url: '/app/#/talk' }, { name: 'Projects', url: '/app/#/projects' }]
}, null, 2));
const appHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8')
  .replace('<link rel="icon" href="/icon.svg" type="image/svg+xml">', '<link rel="icon" href="/app/icon.svg" type="image/svg+xml">\n<link rel="manifest" href="/app/manifest.webmanifest">\n<link rel="apple-touch-icon" href="/app/apple-touch-icon.png">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<meta name="theme-color" content="#04080B">')
  .replace('viewport-fit=cover, interactive-widget', 'maximum-scale=1, user-scalable=no, viewport-fit=cover, interactive-widget')
  .replace('<link rel="stylesheet" href="/app.css">', '<link rel="stylesheet" href="/app/app.css">')
  .replace('<link rel="stylesheet" href="/classic.css">', '<link rel="stylesheet" href="/app/classic.css">')
  .replace('<link rel="stylesheet" href="/characters.css">', '<link rel="stylesheet" href="/app/characters.css">')
  .replace('<script src="/boot.js"></script>', '<script src="/app/boot.js"></script>')
  .replace('<script src="/orb-sounds.js"></script>', '<script src="/app/orb-sounds.js"></script>')
  .replace('<script src="/characters.js"></script>', '<script src="/app/characters.js"></script>')
  .replace('<script src="/guide.js"></script>', '<script src="/app/guide.js"></script>')
  .replace('<script src="/help-docs.js"></script>', '<script src="/app/help-docs.js"></script>')
  .replace('<script src="/vendor/qrcode.js"></script>\n', '')
  .replace('<script src="/app.js" type="module"></script>', '<script src="/app/config.js"></script>\n<script src="/app/app.js" type="module"></script>');
fs.writeFileSync(path.join(OUT, 'app/index.html'), appHtml);

// ---- download zip (store + deflate, unix permissions so start-mac.command stays double-clickable) ----
const files = [];
const walk = (rel) => {
  const abs = path.join(ROOT, rel);
  for (const name of fs.readdirSync(abs)) {
    const r = rel ? rel + '/' + name : name; const st = fs.statSync(path.join(ROOT, r));
    if (st.isDirectory()) walk(r); else files.push(r);
  }
};
for (const top of ['server.js', 'package.json', 'README.md', 'start-mac.command', 'start-windows.bat', 'LICENSE']) if (fs.existsSync(path.join(ROOT, top))) files.push(top);
walk('lib'); walk('public'); walk('desktop');

const local = []; const central = []; let offset = 0;
const dosTime = (() => { const d = new Date(); return { t: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), d: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() }; })();
for (const rel of files) {
  const data = fs.readFileSync(path.join(ROOT, rel));
  const comp = zlib.deflateRawSync(data, { level: 9 });
  const name = Buffer.from('Milo/' + rel);
  const crc = zlib.crc32(data) >>> 0;
  const mode = rel.endsWith('.command') ? 0o100755 : 0o100644;
  const lh = Buffer.alloc(30);
  lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
  lh.writeUInt16LE(dosTime.t, 10); lh.writeUInt16LE(dosTime.d, 12); lh.writeUInt32LE(crc, 14);
  lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
  local.push(lh, name, comp);
  const ch = Buffer.alloc(46);
  ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE((3 << 8) | 20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
  ch.writeUInt16LE(dosTime.t, 12); ch.writeUInt16LE(dosTime.d, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24);
  ch.writeUInt16LE(name.length, 28); ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32); ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36);
  ch.writeUInt32LE((mode << 16) >>> 0, 38); ch.writeUInt32LE(offset, 42);
  central.push(ch, name);
  offset += 30 + name.length + comp.length;
}
const cd = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
const zipBuf = Buffer.concat([...local, cd, end]);
fs.writeFileSync(path.join(OUT, 'download/milo.zip'), zipBuf);
fs.writeFileSync(path.join(OUT, `download/milo-${JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version}.zip`), zipBuf); // a name per version, so a notice and its download always match
// Update notice that installed copies check: version, fingerprint and what's new.
{
  const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  let notes = [];
  try { notes = JSON.parse(fs.readFileSync(path.join(ROOT, 'release-notes.json'), 'utf8'))[version] || []; } catch {}
  const sha256 = (await import('node:crypto')).createHash('sha256').update(zipBuf).digest('hex');
  const feed = { version, url: `/download/milo-${version}.zip`, sha256, size: zipBuf.length, notes, date: new Date().toISOString().slice(0, 10), published: new Date().toISOString() };
  // Signed when the signing key is set on the build server (never stored in the repo).
  if (process.env.MILO_SIGN_KEY) {
    const crypto = await import('node:crypto');
    const key = crypto.createPrivateKey({ key: Buffer.from(process.env.MILO_SIGN_KEY, 'base64'), format: 'der', type: 'pkcs8' });
    feed.sig = crypto.sign(null, Buffer.from(`${version}|${sha256}`), key).toString('base64');
  }
  fs.writeFileSync(path.join(OUT, 'download/version.json'), JSON.stringify(feed, null, 2));
  // Fingerprint of every file in this version, so installed copies can check they're genuine.
  const crypto = await import('node:crypto');
  const fp = {}; for (const rel of files) fp[rel] = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');
  // fingerprints of earlier versions stay published too (releases/), so copies that haven't updated can still check
  const rel = path.join(ROOT, 'releases'); if (fs.existsSync(rel)) for (const f of fs.readdirSync(rel)) if (/^files-[\d.]+\.json$/.test(f)) fs.copyFileSync(path.join(rel, f), path.join(OUT, 'download', f));
  fs.writeFileSync(path.join(OUT, `download/files-${version}.json`), JSON.stringify({ version, files: fp }));
}
// The installers (built with scripts/build-installers.mjs on the release machine).
for (const f of ['Milo-Setup.exe', 'Milo-mac.zip', 'Milo.dmg', 'Milo-linux.tar.gz', 'installers.json', 'dmg.json']) if (fs.existsSync(path.join(ROOT, 'installers', f))) fs.copyFileSync(path.join(ROOT, 'installers', f), path.join(OUT, 'download', f));
console.log(`Built dist/ (${SITE ? 'new' : 'old'} landing page, ${files.length} files in the download).`);
