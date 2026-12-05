// Builds the installers people download:
//   installers/Milo-Setup.exe   Windows: a normal setup wizard (no admin needed). Needs `makensis` (NSIS).
//   installers/Milo-mac.zip     Mac: Milo.app. Double-click the download and Milo.app appears.
//   installers/Milo.dmg         Mac disk image (drag Milo into Applications). Made on a Mac by the
//                               "Mac disk image" workflow from the Milo.app this script leaves with --mac-only.
// Both open Milo in its own branded window (desktop/shell); the brand pictures are in installer/brand.
// Both carry Milo's app files; the engine (Node.js) is fetched from nodejs.org on first install/open and
// checked against its official fingerprint, which keeps the downloads tiny.
// Run on the release machine: node scripts/build-installers.mjs   (build-web then publishes them).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// the desktop orb uses the same character and sound files as the app
for (const f of ['characters.js', 'characters.css', 'orb-sounds.js']) fs.copyFileSync(path.join(ROOT, 'public', f), path.join(ROOT, 'desktop', 'buddy', f));
// Nothing ships unless the release check passes (skip only with --skip-tests, for emergencies).
if (!process.argv.includes('--skip-tests')) {
  console.log('Running the release check…');
  const t = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'test.mjs')], { stdio: 'inherit' });
  if (t.status !== 0) { console.error('\nThe release check failed, so nothing was built.'); process.exit(1); }
}
const OUT = path.join(ROOT, 'installers');
const TMP = path.join(ROOT, '.installer-build');
const MAC_ONLY = process.argv.includes('--mac-only');
const BRAND = path.join(ROOT, 'installer', 'brand');
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(TMP, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });

// the same app files as the zip download
const files = [];
const walk = (rel) => { for (const n of fs.readdirSync(path.join(ROOT, rel))) { const r = rel + '/' + n; if (fs.statSync(path.join(ROOT, r)).isDirectory()) walk(r); else files.push(r); } };
for (const top of ['server.js', 'package.json', 'README.md', 'LICENSE']) if (fs.existsSync(path.join(ROOT, top))) files.push(top);
walk('lib'); walk('public'); walk('desktop');
const copyApp = (to) => { for (const r of files) { const d = path.join(to, r); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(path.join(ROOT, r), d); } };

// icons from the site's 512px icon
const png = path.join(ROOT, 'web', 'icon-512.png');
const py = (code) => { const r = spawnSync('python3', ['-c', code], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); };

// ---------- Windows ----------
if (!MAC_ONLY) {
const W = path.join(TMP, 'win');
copyApp(path.join(W, 'app'));
for (const f of ['Milo.nsi', 'get-window.cjs']) {
  const txt = fs.readFileSync(path.join(ROOT, 'installer', 'windows', f), 'utf8');
  fs.writeFileSync(path.join(W, f), f.endsWith('.nsi') ? txt.replace(/\r?\n/g, '\r\n') : txt);
}
// Milo's engine for Windows (Node.js and npm), from the npm registry, which checks each package's fingerprint.
// Carried inside the installer so nothing is fetched with scripts at install time.
const RT = path.join(W, 'runtime'); fs.mkdirSync(RT, { recursive: true });
const pk = spawnSync('npm', ['pack', 'node-win-x64@24', 'npm@11', '--pack-destination', TMP, '--json'], { encoding: 'utf8' });
if (pk.status !== 0) throw new Error('npm pack failed: ' + pk.stderr);
const packs = JSON.parse(pk.stdout); const tgz = (n) => path.join(TMP, packs.find((x) => x.name === n).filename);
const un = (file, to) => { fs.mkdirSync(to, { recursive: true }); const r = spawnSync('tar', ['-xzf', file, '-C', to]); if (r.status !== 0) throw new Error('tar failed'); };
un(tgz('node-win-x64'), path.join(TMP, 'nodepkg')); fs.copyFileSync(path.join(TMP, 'nodepkg', 'package', 'bin', 'node.exe'), path.join(RT, 'node.exe'));
un(tgz('npm'), path.join(TMP, 'npmpkg')); fs.cpSync(path.join(TMP, 'npmpkg', 'package'), path.join(RT, 'node_modules', 'npm'), { recursive: true });
for (const [n, js] of [['npm', 'npm-cli.js'], ['npx', 'npx-cli.js']]) fs.writeFileSync(path.join(RT, n + '.cmd'), `@"%~dp0node.exe" "%~dp0node_modules\\npm\\bin\\${js}" %*\r\n`);
console.log('Windows engine: Node', packs.find((x) => x.name === 'node-win-x64').version, '+ npm', packs.find((x) => x.name === 'npm').version);
for (const f of ['side.bmp', 'header.bmp']) fs.copyFileSync(path.join(BRAND, f), path.join(W, f));
py(`from PIL import Image; Image.open(${JSON.stringify(path.join(BRAND, 'icon-orb.png'))}).save(${JSON.stringify(path.join(W, 'milo.ico'))}, sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])`);
const exe = path.join(OUT, 'Milo-Setup.exe');
const mk = spawnSync('makensis', ['-V2', `-DVERSION=${version}`, `-DOUT=${exe}`, 'Milo.nsi'], { cwd: W, encoding: 'utf8' });
if (mk.status !== 0) throw new Error('makensis failed:\n' + mk.stdout + mk.stderr);
console.log('Built', path.relative(ROOT, exe), Math.round(fs.statSync(exe).size / 1024) + ' KB');
}

// ---------- Mac ----------
const entries = []; // [name in zip, data, mode]
const appRoot = 'Milo.app/Contents/';
entries.push([appRoot + 'Info.plist', Buffer.from(fs.readFileSync(path.join(ROOT, 'installer', 'mac', 'Info.plist'), 'utf8').replace(/__VERSION__/g, version)), 0o100644]);
// The app's front door is a tiny native program (installer/mac/launcher, made from launcher.c on a Mac by the
// "Mac disk image" workflow) that runs the start script; without it, the script itself is the front door (older way).
const LAUNCHER = path.join(ROOT, 'installer', 'mac', 'launcher');
if (fs.existsSync(LAUNCHER)) {
  entries.push([appRoot + 'MacOS/Milo', fs.readFileSync(LAUNCHER), 0o100755]);
  entries.push([appRoot + 'Resources/milo.sh', fs.readFileSync(path.join(ROOT, 'installer', 'mac', 'Milo')), 0o100755]);
} else entries.push([appRoot + 'MacOS/Milo', fs.readFileSync(path.join(ROOT, 'installer', 'mac', 'Milo')), 0o100755]);
entries.push([appRoot + 'PkgInfo', Buffer.from('APPL????'), 0o100644]);
const icns = path.join(TMP, 'Milo.icns');
// the Mac icon is laid out the way Apple's are (installer/brand/art.py makes it), so the Mac shows it like any other app
const macPng = fs.existsSync(path.join(BRAND, 'icon-mac.png')) ? path.join(BRAND, 'icon-mac.png') : png;
py(`from PIL import Image; Image.open(${JSON.stringify(macPng)}).convert('RGBA').resize((1024,1024)).save(${JSON.stringify(icns)})`);
entries.push([appRoot + 'Resources/Milo.icns', fs.readFileSync(icns), 0o100644]);
entries.push([appRoot + 'Resources/splash.js', fs.readFileSync(path.join(ROOT, 'installer', 'mac', 'splash.js')), 0o100644]);
entries.push([appRoot + 'Resources/milo.png', fs.readFileSync(png), 0o100644]);
for (const r of files) entries.push([appRoot + 'Resources/app/' + r, fs.readFileSync(path.join(ROOT, r)), r.endsWith('.command') ? 0o100755 : 0o100644]);
entries.push(['How to open Milo.txt', Buffer.from('Double-click Milo.app (or drag it into Applications first).\n\nThe first time, your Mac may say it can\'t check Milo. Then open System Settings › Privacy & Security, scroll down and click "Open Anyway" next to Milo. You only do this once.\n'), 0o100644]);
if (MAC_ONLY) { // leave Milo.app as a folder for the disk image
  const dir = path.join(TMP, 'mac');
  for (const [nm, data, mode] of entries) { if (!nm.startsWith('Milo.app/')) continue; const f = path.join(dir, nm); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); fs.chmodSync(f, mode & 0o777); }
  fs.copyFileSync(icns, path.join(TMP, 'Milo.icns'));
  console.log('Milo.app ready in', path.relative(ROOT, dir)); process.exit(0);
}
const local = [], central = []; let offset = 0;
const d = new Date(); const t = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dd = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
for (const [nm, data, mode] of entries) {
  const comp = zlib.deflateRawSync(data, { level: 9 }); const name = Buffer.from(nm); const crc = zlib.crc32(data) >>> 0;
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8); lh.writeUInt16LE(t, 10); lh.writeUInt16LE(dd, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(name.length, 26);
  local.push(lh, name, comp);
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE((3 << 8) | 20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt16LE(t, 12); ch.writeUInt16LE(dd, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE((mode << 16) >>> 0, 38); ch.writeUInt32LE(offset, 42);
  central.push(ch, name); offset += 30 + name.length + comp.length;
}
const cd = Buffer.concat(central); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
const mac = path.join(OUT, 'Milo-mac.zip');
fs.writeFileSync(mac, Buffer.concat([...local, cd, end]));
console.log('Built', path.relative(ROOT, mac), Math.round(fs.statSync(mac).size / 1024) + ' KB');
// ---------- Linux ----------
// Milo-linux.tar.gz: a Milo folder with install.sh (adds Milo to the apps menu, no admin password) and the launcher,
// which gets the engine and app window the first time, like the Mac app does.
{
  const L = path.join(TMP, 'linux', 'Milo');
  fs.rmSync(path.join(TMP, 'linux'), { recursive: true, force: true }); fs.mkdirSync(L, { recursive: true });
  for (const f of ['milo', 'install.sh', 'How to open Milo.txt']) { fs.copyFileSync(path.join(ROOT, 'installer', 'linux', f), path.join(L, f)); if (!f.endsWith('.txt')) fs.chmodSync(path.join(L, f), 0o755); }
  fs.copyFileSync(png, path.join(L, 'milo.png'));
  copyApp(path.join(L, 'app'));
  const lin = path.join(OUT, 'Milo-linux.tar.gz');
  const t = spawnSync('tar', ['-czf', lin, '--owner=0', '--group=0', '-C', path.join(TMP, 'linux'), 'Milo'], { encoding: 'utf8' });
  if (t.status === 0) console.log('Built', path.relative(ROOT, lin), Math.round(fs.statSync(lin).size / 1024) + ' KB');
  else console.log('Linux download skipped (no tar here):', (t.stderr || '').slice(0, 200));
}
fs.writeFileSync(path.join(OUT, 'installers.json'), JSON.stringify({ version, built: new Date().toISOString() }));
fs.rmSync(TMP, { recursive: true, force: true });
