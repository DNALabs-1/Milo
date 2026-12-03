// "Always available" helpers: keep the computer awake while Milo runs, and start Milo
// automatically when you sign in to the computer.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let awakeProc = null;

// Stops the computer from going to sleep (the screen can still turn off) until Milo quits.
export function setAwake(on) {
  if (!on) { if (awakeProc) { try { awakeProc.kill(); } catch {} awakeProc = null; } return; }
  if (awakeProc) return;
  try {
    if (process.platform === 'darwin') {
      awakeProc = spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' });
    } else if (process.platform === 'win32') {
      const ps = `Add-Type -Name P -Namespace W -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'; [W.P]::SetThreadExecutionState([uint32]2147483649) | Out-Null; while (Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) { Start-Sleep -Seconds 30 }`;
      awakeProc = spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', ps], { stdio: 'ignore', windowsHide: true });
    } else {
      awakeProc = spawn('systemd-inhibit', ['--what=sleep', '--why=Milo is running', 'tail', `--pid=${process.pid}`, '-f', '/dev/null'], { stdio: 'ignore' });
    }
    awakeProc.on('error', () => { awakeProc = null; });
    awakeProc.on('exit', () => { awakeProc = null; });
  } catch { awakeProc = null; }
}
export const isAwake = () => !!awakeProc;

// ---------- start with the computer ----------
const MAC_PLIST = path.join(os.homedir(), 'Library', 'LaunchAgents', 'app.milo.plist');
const WIN_STARTUP = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'Milo.vbs');
const LINUX_DESKTOP = path.join(os.homedir(), '.config', 'autostart', 'milo.desktop');
const target = () => process.platform === 'darwin' ? MAC_PLIST : process.platform === 'win32' ? WIN_STARTUP : LINUX_DESKTOP;
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// On Windows, Milo's app window starts through the normal "Run at sign-in" setting (no script file).
const RUNKEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const winRunOn = () => { try { return spawnSync('reg', ['query', RUNKEY, '/v', 'Milo'], { windowsHide: true }).status === 0; } catch { return false; } };
export function autostartOn() { try { return fs.existsSync(target()) || (process.platform === 'win32' && winRunOn()); } catch { return false; } }

export function setAutostart(on) {
  const file = target();
  if (!on) { try { fs.unlinkSync(file); } catch {} if (process.platform === 'win32') try { spawnSync('reg', ['delete', RUNKEY, '/v', 'Milo', '/f'], { windowsHide: true }); } catch {} return autostartOn(); }
  const node = process.execPath, server = path.join(APP_DIR, 'server.js');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Opened from Milo's app window: start that (quietly, in the tray / menu bar) instead of Milo alone
  const win = process.env.MILO_ELECTRON && fs.existsSync(process.env.MILO_ELECTRON) ? process.env.MILO_ELECTRON : '';
  if (win) {
    const q = (s) => s.replace(/"/g, '""');
    if (process.platform === 'darwin') fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>app.milo</string>
  <key>ProgramArguments</key><array><string>${xml(win)}</string><string>--hidden</string></array>
  <key>RunAtLoad</key><true/>
</dict></plist>
`);
    else if (process.platform === 'win32') { try { fs.unlinkSync(file); } catch {} spawnSync('reg', ['add', RUNKEY, '/v', 'Milo', '/t', 'REG_SZ', '/d', `"${win}" --hidden`, '/f'], { windowsHide: true }); }
    else fs.writeFileSync(file, `[Desktop Entry]\nType=Application\nName=Milo\nExec="${win}" --hidden\nX-GNOME-Autostart-enabled=true\n`);
    return autostartOn();
  }
  if (process.platform === 'darwin') {
    fs.writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>app.milo</string>
  <key>ProgramArguments</key><array><string>${xml(node)}</string><string>${xml(server)}</string></array>
  <key>WorkingDirectory</key><string>${xml(APP_DIR)}</string>
  <key>RunAtLoad</key><true/>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${xml(process.env.PATH || '/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin')}</string></dict>
  <key>StandardOutPath</key><string>${xml(path.join(os.homedir(), 'Library', 'Logs', 'Milo.log'))}</string>
  <key>StandardErrorPath</key><string>${xml(path.join(os.homedir(), 'Library', 'Logs', 'Milo.log'))}</string>
</dict></plist>
`);
  } else if (process.platform === 'win32') {
    // Runs Milo quietly in the background at sign-in (no window).
    const q = (s) => s.replace(/"/g, '""');
    fs.writeFileSync(file, `Set sh = CreateObject("WScript.Shell")\r\nsh.CurrentDirectory = "${q(APP_DIR)}"\r\nsh.Run """${q(node)}"" ""${q(server)}""", 0, False\r\n`);
  } else {
    fs.writeFileSync(file, `[Desktop Entry]\nType=Application\nName=Milo\nExec="${node}" "${server}"\nPath=${APP_DIR}\nX-GNOME-Autostart-enabled=true\n`);
  }
  return autostartOn();
}
