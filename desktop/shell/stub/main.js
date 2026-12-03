// Milo's app starter. Finds Milo's files on this computer and opens Milo's window (or the desktop orb).
// Milo updates itself by updating those files, so this starter never needs to change.
const path = require('path'), os = require('os'), fs = require('fs');
const { app, dialog } = require('electron');
const MAC = process.platform === 'darwin';
const APP = process.env.MILO_APP || (MAC ? path.join(os.homedir(), 'Library', 'Application Support', 'Milo', 'app') : path.resolve(process.resourcesPath, '..', '..', 'app'));
process.env.MILO_APP = APP;
const orb = process.argv.includes('--milo-orb');
if (orb) app.setPath('userData', path.join(app.getPath('appData'), 'Milo', 'orb'));
const main = path.join(APP, 'desktop', orb ? 'buddy' : 'shell', 'main.js');
if (fs.existsSync(main)) require(main);
else app.whenReady().then(() => { dialog.showErrorBox('Milo', 'Milo’s files are missing. Install Milo again from the website.'); app.quit(); });
