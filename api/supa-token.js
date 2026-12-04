// Swaps the one-time code (plus Milo's PKCE proof) for an access token, adding this website's secret.
// Milo uses the token once to make the person's relay on their own Supabase account and doesn't keep it.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'POST only' }); return; }
  const id = process.env.SUPABASE_OAUTH_CLIENT_ID, secret = process.env.SUPABASE_OAUTH_CLIENT_SECRET;
  if (!id || !secret) { res.status(503).json({ error: 'Connect Supabase isn’t set up yet.' }); return; }
  let b = req.body || {}; if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = {}; } }
  const code = String(b.code || ''), verifier = String(b.code_verifier || '');
  if (!/^[\w.~-]{8,2000}$/.test(code) || !/^[\w.~-]{43,128}$/.test(verifier)) { res.status(400).json({ error: 'Bad request.' }); return; }
  const redirect = process.env.SUPABASE_OAUTH_REDIRECT || `https://${req.headers.host}/api/supa-callback`;
  const r = await fetch('https://api.supabase.com/v1/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64') },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) { res.status(400).json({ error: j.error_description || j.message || j.error || 'Supabase didn’t accept the sign-in. Try again.' }); return; }
  res.status(200).json({ access_token: j.access_token }); // the refresh token is not passed on: Milo only needs this once
}
