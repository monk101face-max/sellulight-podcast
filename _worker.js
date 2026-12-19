// Sell U Light — Cloudflare Pages advanced mode worker (free tier).
// /api/live syncs the control panel to OBS browser sources via KV (LIVE_KV).
// No PIN prompt: the control panel generates a private sync code ("room")
// and bakes it into the OBS links. Knowing the code is the capability.
// Without KV bound, /api/live returns 501 and the app falls back to
// same-browser local storage. Everything else serves static assets.
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function roomKey(room) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sellulight:' + room));
  return 'live:' + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}
function cleanState(body) {
  if (!body || !Array.isArray(body.gifts) || body.gifts.length > 500) return null;
  const gifts = body.gifts.map((g) => ({
    id: String(g.id || '').slice(0, 40),
    donor: String(g.donor || '').slice(0, 80),
    platform: String(g.platform || '').slice(0, 60),
    cents: Math.max(0, Math.min(100000000, Math.round(Number(g.cents) || 0))),
    count: Math.max(1, Math.min(100000, Math.round(Number(g.count) || 1))),
    note: String(g.note || '').slice(0, 200),
    createdAt: String(g.createdAt || '').slice(0, 40),
  })).filter((g) => g.donor && g.cents > 0);
  let nowPlaying = null;
  if (body.nowPlaying && body.nowPlaying.title) {
    const np = body.nowPlaying;
    nowPlaying = {
      songId: String(np.songId || '').slice(0, 40),
      title: String(np.title).slice(0, 160),
      artist: String(np.artist || '').slice(0, 120),
      coverUrl: String(np.coverUrl || '').slice(0, 200000),
      link: String(np.link || '').slice(0, 300),
      playing: !!np.playing,
    };
  }
  return {
    gifts,
    goalCents: Math.max(100, Math.min(100000000, Math.round(Number(body.goalCents) || 50000))),
    nowPlaying,
    updatedAt: new Date().toISOString(),
  };
}
export async function handleLive(request, env) {
  if (!env.LIVE_KV) return json({ error: 'sync not configured' }, 501);
  const room = new URL(request.url).searchParams.get('room') || '';
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(room)) return json({ error: 'bad room' }, 400);
  const key = await roomKey(room);
  if (request.method === 'GET') {
    const raw = await env.LIVE_KV.get(key);
    return json(raw ? JSON.parse(raw) : { gifts: [], goalCents: 50000, nowPlaying: null, updatedAt: null });
  }
  if (request.method === 'POST') {
    let body;
    try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
    const state = cleanState(body);
    if (!state) return json({ error: 'bad state' }, 400);
    await env.LIVE_KV.put(key, JSON.stringify(state));
    return json(state);
  }
  return json({ error: 'method not allowed' }, 405);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/live') return handleLive(request, env);
    return env.ASSETS.fetch(request);
  },
};
