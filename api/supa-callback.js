// Supabase sends the person here after they press Approve. This page hands the one-time code back to
// the Milo running on their own computer (it put its local port in "state"). Nothing is stored here.
export default function handler(req, res) {
  const q = req.query || {};
  const state = String(q.state || ''); const m = /^(\d{2,5})\.([A-Za-z0-9_-]{16,})$/.exec(state);
  res.setHeader('Cache-Control', 'no-store');
  if (!m || +m[1] < 1024 || +m[1] > 65535) { res.status(400).send('This link isn’t from Milo. Go back to Milo and press Connect Supabase again.'); return; }
  if (q.error) { res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8'); res.end('<!doctype html><meta charset="utf-8"><title>Milo</title><body style="font-family:system-ui;background:#04080B;color:#E8FFFB;display:grid;place-items:center;height:100vh;margin:0"><p>You didn’t approve, so nothing changed. You can close this tab.</p></body>'); return; }
  const code = String(q.code || ''); if (!/^[\w.~-]{8,2000}$/.test(code)) { res.status(400).send('Missing code.'); return; }
  res.writeHead(302, { Location: `http://127.0.0.1:${m[1]}/api/relay/oauth?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}` });
  res.end();
}
