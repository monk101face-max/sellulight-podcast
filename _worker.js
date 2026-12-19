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
  })).filter((g) => g.donor && (g.cents > 0 || g.platform === 'YouTube Gift' || g.platform === 'YouTube Membership')); // $0 gift/membership entries count toward Top Gifter + alerts, never the Super Chat total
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
  const cleanStr = (v, n) => String(v || '').slice(0, n);
  const promoItems = Array.isArray(body.promo?.items) ? body.promo.items.slice(0, 12).map((i) => ({
    label: cleanStr(i.label, 60), text: cleanStr(i.text, 160), link: cleanStr(i.link, 300),
  })).filter((i) => i.label || i.text) : undefined;
  const songs = Array.isArray(body.songs) ? body.songs.slice(0, 100).map((s) => ({
    id: cleanStr(s.id, 40), title: cleanStr(s.title, 160), artist: cleanStr(s.artist, 120),
    coverUrl: cleanStr(s.coverUrl, 200000), link: cleanStr(s.link, 300), active: !!s.active,
  })).filter((s) => s.title) : undefined;
  const vis = body.visibility && typeof body.visibility === 'object' ? {
    donor: body.visibility.donor !== false, mic: body.visibility.mic !== false,
    nowPlaying: body.visibility.nowPlaying !== false, promo: body.visibility.promo !== false,
    alerts: body.visibility.alerts !== false,
  } : undefined;
  const cmd = (c) => c && typeof c === 'object' ? {
    action: cleanStr(c.action, 30), songId: cleanStr(c.songId, 40),
    at: cleanStr(c.at, 40), id: cleanStr(c.id, 60),
    title: cleanStr(c.title, 160), date: cleanStr(c.date, 20),
  } : undefined;
  return {
    gifts,
    goalCents: Math.max(100, Math.min(100000000, Math.round(Number(body.goalCents) || 50000))),
    goalCount: Math.max(1, Math.min(100000, Math.round(Number(body.goalCount) || 50))),
    nowPlaying,
    ...(promoItems !== undefined || body.promo ? { promo: {
      enabled: !!body.promo?.enabled,
      index: Math.max(0, Math.round(Number(body.promo?.index) || 0)),
      triggeredAt: cleanStr(body.promo?.triggeredAt, 40),
      intervalSec: Math.max(5, Math.min(120, Math.round(Number(body.promo?.intervalSec) || 12))),
      items: promoItems || [],
    } } : {}),
    ...(songs !== undefined ? { songs } : {}),
    ...(vis ? { visibility: vis } : {}),
    ...(body.alert ? { alert: {
      id: cleanStr(body.alert.id, 60), donor: cleanStr(body.alert.donor, 80),
      platform: cleanStr(body.alert.platform, 60),
      cents: Math.max(0, Math.round(Number(body.alert.cents) || 0)),
      count: Math.max(1, Math.round(Number(body.alert.count) || 1)),
      note: cleanStr(body.alert.note, 200), at: cleanStr(body.alert.at, 40),
      cleared: !!body.alert.cleared,
    } } : {}),
    ...(cmd(body.musicCommand) ? { musicCommand: cmd(body.musicCommand) } : {}),
    ...(cmd(body.endLive) ? { endLive: cmd(body.endLive) } : {}),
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
    return json(raw ? JSON.parse(raw) : { gifts: [], goalCents: 50000, goalCount: 50, nowPlaying: null, updatedAt: null });
  }
  if (request.method === 'POST') {
    let body;
    try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
    const state = cleanState(body);
    if (!state) return json({ error: 'bad state' }, 400);
    // Backward compatible merge: Streamer.bot / older clients POST only
    // {gifts, goalCents, nowPlaying}. Preserve HUD v2 fields they omit so
    // promo/visibility/music state never gets wiped by a gift update.
    try {
      const raw = await env.LIVE_KV.get(key);
      if (raw) {
        const prev = JSON.parse(raw);
        for (const f of ['promo', 'songs', 'visibility', 'alert', 'musicCommand', 'endLive']) {
          if (body[f] === undefined && prev[f] !== undefined) state[f] = prev[f];
        }
        if (body.nowPlaying === undefined && prev.nowPlaying) state.nowPlaying = prev.nowPlaying;
        if (body.goalCents === undefined && prev.goalCents) state.goalCents = prev.goalCents;
        if (body.goalCount === undefined && prev.goalCount) state.goalCount = prev.goalCount;
      }
    } catch {}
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
