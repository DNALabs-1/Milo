// Public settings shared by every copy of Jarvis.
// The relay key is a Supabase *publishable* key: safe to ship. It only lets Jarvis pass
// encrypted messages between a computer and its paired phones; nothing is stored.
export const RELAY = {
  url: process.env.JARVIS_RELAY_URL || 'https://tllqhibgtcyjdxpkxbdg.supabase.co',
  key: process.env.JARVIS_RELAY_KEY || 'sb_publishable_gBa_RqIj0cJDwczsAgIymg_JYCKx3OF',
  // Where the phone web app lives.
  web: process.env.JARVIS_WEB_URL || 'https://jarvis-paid2-play.vercel.app'
};
