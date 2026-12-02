// Public settings shared by every copy of Milo.
// The relay key is a Supabase *publishable* key: safe to ship. It only lets Milo pass
// encrypted messages between a computer and its paired phones; nothing is stored.
export const RELAY = {
  url: process.env.MILO_RELAY_URL || 'https://tllqhibgtcyjdxpkxbdg.supabase.co',
  key: process.env.MILO_RELAY_KEY || 'sb_publishable_gBa_RqIj0cJDwczsAgIymg_JYCKx3OF',
  // Where the phone web app lives.
  web: process.env.MILO_WEB_URL || 'https://milo-sage-eight.vercel.app'
};

// Public key that update notices must be signed with. Empty = signing not set up yet; updates are then
// checked by their SHA-256 fingerprint from the Milo website (over HTTPS) only.
export const UPDATE_KEY = process.env.MILO_UPDATE_KEY || '';
