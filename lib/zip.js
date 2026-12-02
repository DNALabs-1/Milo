// Reads .zip files (stored or deflated entries), for updates and for project packs from other AI chats.
import zlib from 'node:zlib';

export function unzip(buf, limits = {}) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 70000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('The download isn’t a valid zip.');
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16); const out = [];
  const maxFiles = limits.files || 20000, maxBytes = limits.bytes || 2e9; let total = 0;
  if (n > maxFiles) throw new Error(`The zip has ${n} files. That’s more than Milo takes in one go (${maxFiles}).`);
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('The download is damaged.');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString('utf8'); const mode = (buf.readUInt32LE(p + 38) >>> 16) & 0o777;
    const lnl = buf.readUInt16LE(off + 26), lxl = buf.readUInt16LE(off + 28); const data = buf.slice(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
    const usize = buf.readUInt32LE(p + 24); total += usize;
    if (total > maxBytes) throw new Error('The zip unpacks to more than ' + Math.round(maxBytes / 1e9) + ' GB.');
    if (!name.endsWith('/')) out.push({ name, mode, data: method === 8 ? zlib.inflateRawSync(data, { maxOutputLength: Math.max(usize, 1) }) : method === 0 ? data : (() => { throw new Error('This zip uses a kind of compression Milo can’t open. Ask the chat to make a normal zip.'); })() });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

