// Gets Milo's app window for Windows (Electron, from its official releases), checks it against its published
// fingerprint, unpacks it with Windows' own tar, and names it Milo.exe.
// Run by the installer and, if it's ever missing, by the Milo shortcut:  node get-window.cjs <shell dir> <app dir> [log file]
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { spawnSync } = require('child_process');
const [SHELL, APP, LOG] = process.argv.slice(2);
const EV = '45.6.0';
const say = (m) => { console.log(m); if (LOG) try { fs.appendFileSync(LOG, new Date().toISOString() + ' ' + m + '\n'); } catch {} };
const stub = (dir) => { const to = path.join(dir, 'resources', 'app'); fs.mkdirSync(to, { recursive: true }); for (const f of fs.readdirSync(path.join(APP, 'desktop', 'shell', 'stub'))) fs.copyFileSync(path.join(APP, 'desktop', 'shell', 'stub', f), path.join(to, f)); };

(async () => {
  try {
    const mark = path.join(SHELL, 'milo-shell.txt');
    if (fs.existsSync(path.join(SHELL, 'Milo.exe')) && fs.existsSync(mark) && fs.readFileSync(mark, 'utf8').trim() === EV) { stub(SHELL); say('Milo app window is already installed.'); return; }
    const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
    const base = `https://github.com/electron/electron/releases/download/v${EV}`, want = `electron-v${EV}-win32-${arch}.zip`;
    say('Getting the Milo app window...');
    const sums = await (await fetch(`${base}/SHASUMS256.txt`)).text();
    const line = sums.split('\n').find((l) => l.trim().endsWith(want)); if (!line) throw new Error('Could not find the app window download.');
    const hash = line.trim().split(/\s+/)[0];
    const res = await fetch(`${base}/${want}`); if (!res.ok) throw new Error('The download answered ' + res.status);
    const total = Number(res.headers.get('content-length')) || 0; const chunks = []; let got = 0, shown = 0;
    for await (const c of res.body) { chunks.push(c); got += c.length; const p = total ? Math.floor(got / total * 10) : 0; if (p > shown) { shown = p; say(`Downloading the Milo app window... ${p * 10}%`); } }
    const buf = Buffer.concat(chunks);
    say('Checking the download...');
    if (crypto.createHash('sha256').update(buf).digest('hex') !== hash.toLowerCase()) throw new Error('The download did not match its official fingerprint, so it was not used.');
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'milo-window-')); const zip = path.join(tmp, want); const x = path.join(tmp, 'x');
    fs.writeFileSync(zip, buf); fs.mkdirSync(x);
    say('Unpacking...');
    const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
    const r = spawnSync(fs.existsSync(tar) ? tar : 'tar', ['-xf', zip, '-C', x], { windowsHide: true });
    if (r.status !== 0) throw new Error('Could not unpack the app window.');
    fs.renameSync(path.join(x, 'electron.exe'), path.join(x, 'Milo.exe'));
    fs.rmSync(path.join(x, 'resources', 'default_app.asar'), { force: true });
    stub(x); fs.writeFileSync(path.join(x, 'milo-shell.txt'), EV);
    try { // Milo's icon and name on the program itself, so Windows never shows "Electron"
      const ico = [path.join(APP, '..', 'milo.ico'), path.join(APP, 'desktop', 'shell', 'milo.ico')].find((f) => fs.existsSync(f));
      if (ico) { say('Adding Milo\u2019s icon...'); require(path.join(APP, 'desktop', 'shell', 'brand-exe.js')).brandFile(path.join(x, 'Milo.exe'), ico); }
    } catch (e) { say('Icon: ' + e.message); }
    fs.rmSync(SHELL, { recursive: true, force: true }); fs.renameSync(x, SHELL);
    fs.rmSync(tmp, { recursive: true, force: true });
    say('Milo app window ready.');
  } catch (e) { say('Problem: ' + e.message); process.exitCode = 1; }
})();
