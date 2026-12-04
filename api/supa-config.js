// "Connect Supabase" for Milo: tells installed copies whether the one-click sign-in is set up.
// The client ID is public; the secret stays in this website's private settings (never in the code).
export default function handler(req, res) {
  const id = process.env.SUPABASE_OAUTH_CLIENT_ID || '';
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ enabled: !!(id && process.env.SUPABASE_OAUTH_CLIENT_SECRET), clientId: id });
}
