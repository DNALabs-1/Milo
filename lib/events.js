// Live updates to the open Jarvis window (server-sent events).
const clients = new Set();

export function attach(req, res, userId) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write('retry: 2000\n\n');
  const c = { res, userId };
  clients.add(c);
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => { clearInterval(ping); clients.delete(c); });
}

export const hooks = new Set();
export function emit(userId, type, data) {
  for (const h of hooks) { try { h(userId, type, data); } catch {} }
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const c of clients) if (!userId || c.userId === userId) c.res.write(msg);
}
