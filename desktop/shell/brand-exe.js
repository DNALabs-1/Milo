// Gives the Windows app window program (Electron's milo.exe) Milo's own icon and name, so the taskbar,
// Alt-Tab, right-click menu and Task Manager say "Milo" with the orb instead of "Electron".
// Uses resedit (bundled in vendor/, plain JavaScript): it only edits the icon and name resources.
const fs = require('fs');
const { ResEdit, PE } = require('./vendor/resedit.cjs');

function brandBuffer(exeBuf, icoBuf, ver) {
  const ex = PE.NtExecutable.from(exeBuf, { ignoreCert: true });
  const res = PE.NtExecutableResource.from(ex);
  const icon = ResEdit.Data.IconFile.from(icoBuf);
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const g = groups[0] || { id: 1, lang: 1033 };
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, icon.icons.map((i) => i.data));
  for (const v of ResEdit.Resource.VersionInfo.fromEntries(res.entries)) {
    const langs = v.getAllLanguagesForStringValues(); const list = langs.length ? langs : [{ lang: 1033, codepage: 1200 }];
    for (const l of list) v.setStringValues(l, { FileDescription: 'Milo', ProductName: 'Milo', CompanyName: 'Milo', InternalName: 'Milo', OriginalFilename: 'Milo.exe', ...(ver ? { ProductVersion: ver } : {}) });
    v.outputToResourceEntries(res.entries);
  }
  res.outputResource(ex);
  return Buffer.from(ex.generate());
}

// Writes the branded copy next to the program, then swaps it in. A running program can be renamed on
// Windows (not deleted), so this works while Milo is open; the new icon shows from the next start.
function brandFile(exe, ico, ver) {
  const out = brandBuffer(fs.readFileSync(exe), fs.readFileSync(ico), ver);
  const neu = exe + '.new', old = exe + '.old';
  try { fs.rmSync(old, { force: true }); } catch {}
  fs.writeFileSync(neu, out);
  fs.renameSync(exe, old);
  try { fs.renameSync(neu, exe); } catch (e) { fs.renameSync(old, exe); throw e; }
  try { fs.rmSync(old, { force: true }); } catch {} // still in use while it runs: removed next time
  return true;
}
module.exports = { brandBuffer, brandFile };
