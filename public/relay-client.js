// Phone side of the encrypted relay. Talks to Milo on your computer through Supabase Realtime.
// Messages are sealed with AES-256-GCM using the key from the pairing QR code; the relay can't read them.
const CHUNK = 24000;

const b64 = {
  enc(buf) { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); },
  dec(str) { const s = atob(str); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; },
  url(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; return b64.dec(str); }
};
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x.toString(16).padStart(2, '0')).join('');

export class Relay {
  constructor({ url, key, channel, secret, device, deviceName }) {
    this.url = url; this.apikey = key; this.channel = channel; this.secret = secret;
    this.device = device; this.deviceName = deviceName;
    this.ws = null; this.joined = false; this.ref = 0; this.pending = new Map(); this.parts = new Map();
    this.listeners = new Set(); this.statusFns = new Set(); this.backoff = 1000; this.queue = [];
  }
  async init() {
    this.ck = await crypto.subtle.importKey('raw', b64.url(this.secret), 'AES-GCM', false, ['encrypt', 'decrypt']); this.connect();
    // Phones pause apps in the background and change networks. Reconnect right away when Milo comes back,
    // and drop a connection that has gone quiet, so it stays connected.
    const wake = () => { if (this.closed) return; if (!this.joined || Date.now() - (this.last || 0) > 40000) this.reconnect(); };
    this.onWake = wake; document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') wake(); });
    addEventListener('online', wake); addEventListener('pageshow', wake); addEventListener('focus', wake);
    this.dog = setInterval(() => { if (this.closed) return; if (this.ws && this.ws.readyState === 1 && Date.now() - (this.last || 0) > 60000) this.reconnect(); else if (!this.ws) this.connect(); }, 15000);
  }
  reconnect() { this.backoff = 1000; const w = this.ws; this.ws = null; if (w) { w.onclose = null; try { w.close(); } catch {} } clearInterval(this.hb); if (this.joined) this.setStatus(false); this.joined = false; this.connect(); }
  onEvent(fn) { this.listeners.add(fn); }
  onStatus(fn) { this.statusFns.add(fn); }
  setStatus(s) { this.joined = s; this.statusFns.forEach((f) => f(s)); }
  topic() { return 'realtime:milo-' + this.channel; }
  raw(event, payload, topic = this.topic()) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ topic, event, payload, ref: String(++this.ref) })); }
  connect() {
    const ws = new WebSocket(this.url.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(this.apikey) + '&vsn=1.0.0');
    this.ws = ws;
    ws.onopen = () => {
      this.last = Date.now();
      this.raw('phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, private: false } });
      clearInterval(this.hb); this.hb = setInterval(() => this.raw('heartbeat', {}, 'phoenix'), 25000);
    };
    ws.onmessage = (m) => {
      this.last = Date.now();
      let d; try { d = JSON.parse(m.data); } catch { return; }
      if (d.event === 'phx_reply' && d.topic === this.topic() && d.payload && d.payload.status === 'ok' && !this.joined) {
        this.backoff = 1000; this.setStatus(true); const q = this.queue; this.queue = []; q.forEach((f) => f());
      }
      if (d.event === 'broadcast' && d.payload && d.payload.event === 'msg') this.receive(d.payload.payload);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      clearInterval(this.hb); this.ws = null; if (this.joined) this.setStatus(false); this.joined = false;
      if (!this.closed) { setTimeout(() => this.connect(), this.backoff); this.backoff = Math.min(this.backoff * 2, 15000); }
    };
    ws.onerror = () => {};
  }
  close() { this.closed = true; clearInterval(this.dog); if (this.ws) this.ws.close(); }
  async seal(obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('p') }, this.ck, new TextEncoder().encode(JSON.stringify({ ...obj, ts: Date.now() })));
    const out = new Uint8Array(12 + ct.byteLength); out.set(iv); out.set(new Uint8Array(ct), 12);
    return b64.enc(out);
  }
  async open(str) {
    const buf = b64.dec(str);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12), additionalData: new TextEncoder().encode('c') }, this.ck, buf.subarray(12));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  async receive(p) {
    if (!p || p.d !== 'c' || typeof p.x !== 'string') return;
    let s = p.x;
    if (p.n > 1) {
      const e = this.parts.get(p.id) || []; e[p.i] = p.x; this.parts.set(p.id, e);
      if (e.filter((x) => x !== undefined).length < p.n) return;
      this.parts.delete(p.id); s = e.join('');
    }
    let msg; try { msg = await this.open(s); } catch { return; }
    if (msg.re && this.pending.has(msg.re)) { const r = this.pending.get(msg.re); this.pending.delete(msg.re); clearTimeout(r.timer); r.resolve(msg); return; }
    if (msg.t === 'ev') this.listeners.forEach((f) => f(msg));
  }
  async send(obj) {
    const s = await this.seal(obj);
    const id = rid(); const n = Math.ceil(s.length / CHUNK) || 1;
    for (let i = 0; i < n; i++) this.raw('broadcast', { type: 'broadcast', event: 'msg', payload: { d: 'p', id, i, n, x: s.slice(i * CHUNK, (i + 1) * CHUNK) } });
  }
  ready(ms) {
    if (this.joined) return Promise.resolve();
    return new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('offline')), ms); this.queue.push(() => { clearTimeout(t); res(); }); });
  }
  async call(obj, ms = 20000, again = true) {
    try { await this.ready(8000); } catch (e) { if (!again) throw e; this.reconnect(); await this.ready(12000); }
    const id = rid();
    const p = new Promise((resolve, reject) => { const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('Your computer didn’t answer. Is it on, with Milo running?')); }, ms); this.pending.set(id, { resolve, reject, timer }); });
    await this.send({ ...obj, id, dev: this.device, name: this.deviceName });
    return p;
  }
}
