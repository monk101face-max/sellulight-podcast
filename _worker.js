// Sell U Light — Cloudflare Pages advanced mode worker (free tier).
// /api/live syncs the control panel to OBS browser sources via KV (LIVE_KV).
// No PIN prompt: the control panel generates a private sync code ("room")
// and bakes it into the OBS links. Knowing the code is the capability.
// Without KV bound, /api/live returns 501 and the app falls back to
// same-browser local storage. Everything else serves static assets.
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });


// Storage: D1 (LIVE_DB) preferred — free tier allows far more reads than KV,
// whose daily read quota polling can exhaust. KV remains fallback.
function store(env){
  if(env.LIVE_DB) return {
    async get(k){ const r=await env.LIVE_DB.prepare('SELECT v FROM kv WHERE k=?').bind(k).first(); return r?r.v:null; },
    async put(k,v){ await env.LIVE_DB.prepare('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').bind(k,v).run(); }
  };
  if(env.LIVE_KV) return { get:(k)=>env.LIVE_KV.get(k), put:(k,v)=>env.LIVE_KV.put(k,v) };
  return null;
}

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
  })).filter((g) => g.donor && (g.cents > 0 || g.platform === 'YouTube Gift' || g.platform === 'YouTube Membership' || g.platform === 'YouTube Jewels')); // $0 gift/membership entries count toward Top Gifter + alerts, never the Super Chat total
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
    coverUrl: cleanStr(s.coverUrl, 200000), link: cleanStr(s.link, 300), audioUrl: cleanStr(s.audioUrl, 500), active: !!s.active,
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
  const topic = body.topic && typeof body.topic === 'object' ? {
    headline: cleanStr(body.topic.headline, 180), subtitle: cleanStr(body.topic.subtitle, 180),
    visible: !!body.topic.visible,
    queue: Array.isArray(body.topic.queue) ? body.topic.queue.slice(0, 30).map((q) => ({
      id: cleanStr(q.id, 40), headline: cleanStr(q.headline, 180), subtitle: cleanStr(q.subtitle, 180),
    })).filter((q) => q.headline) : [],
  } : undefined;
  const vote = body.vote && typeof body.vote === 'object' ? {
    prompt: cleanStr(body.vote.prompt, 120) || 'TRUTH OR CAP?',
    aLabel: cleanStr(body.vote.aLabel, 40) || 'LIGHT', bLabel: cleanStr(body.vote.bLabel, 40) || 'CAP',
    aKeyword: cleanStr(body.vote.aKeyword, 40) || '!light', bKeyword: cleanStr(body.vote.bKeyword, 40) || '!cap',
    aCount: Math.max(0, Math.round(Number(body.vote.aCount) || 0)),
    bCount: Math.max(0, Math.round(Number(body.vote.bCount) || 0)),
    running: body.vote.running !== false, visible: body.vote.visible !== false,
  } : undefined;
  const spotlight = body.spotlight && typeof body.spotlight === 'object' ? {
    auto: body.spotlight.auto !== false,
    durationSec: Math.max(5, Math.min(300, Math.round(Number(body.spotlight.durationSec) || 20))),
    pinned: body.spotlight.pinned ? {
      id: cleanStr(body.spotlight.pinned.id, 40), donor: cleanStr(body.spotlight.pinned.donor, 80),
      platform: cleanStr(body.spotlight.pinned.platform, 60),
      cents: Math.max(0, Math.round(Number(body.spotlight.pinned.cents) || 0)),
      note: cleanStr(body.spotlight.pinned.note, 500),
    } : null,
    clearedAt: cleanStr(body.spotlight.clearedAt, 40),
  } : undefined;
  const clips = Array.isArray(body.clips) ? body.clips.slice(0, 500).map((c) => ({
    id: cleanStr(c.id, 40), at: cleanStr(c.at, 40),
    elapsedSec: Math.max(0, Math.round(Number(c.elapsedSec) || 0)),
    tag: cleanStr(c.tag, 40), note: cleanStr(c.note, 200),
  })).filter((c) => c.at) : undefined;
  const streamTimer = body.streamTimer && typeof body.streamTimer === 'object' ? {
    startedAt: cleanStr(body.streamTimer.startedAt, 40),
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
    ...(topic ? { topic } : {}),
    ...(vote ? { vote } : {}),
    ...(spotlight ? { spotlight } : {}),
    ...(clips !== undefined ? { clips } : {}),
    ...(streamTimer ? { streamTimer } : {}),
    updatedAt: new Date().toISOString(),
  };
}
export async function handleLive(request, env) {
  const db = store(env); if (!db) return json({ error: 'sync not configured' }, 501);
  const room = new URL(request.url).searchParams.get('room') || '';
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(room)) return json({ error: 'bad room' }, 400);
  const key = await roomKey(room);
  if (request.method === 'GET') {
    const raw = await db.get(key);
    const state = raw ? JSON.parse(raw) : { gifts: [], goalCents: 50000, goalCount: 50, nowPlaying: null, updatedAt: null };
    // Sub-resources live in their own KV keys so rapid vote/clip/topic writes
    // never clobber gifts (and vice versa) under KV eventual consistency.
    for (const f of ['topic', 'vote', 'spotlight', 'clips', 'streamTimer']) {
      try { const sub = await db.get(key + ':' + f); if (sub) state[f] = JSON.parse(sub); } catch {}
    }
    return json(state);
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
      const raw = await db.get(key);
      if (raw) {
        const prev = JSON.parse(raw);
        for (const f of ['promo', 'songs', 'visibility', 'alert', 'musicCommand', 'endLive', 'topic', 'vote', 'spotlight', 'clips', 'streamTimer']) {
          if (body[f] === undefined && prev[f] !== undefined) state[f] = prev[f];
        }
        if (body.nowPlaying === undefined && prev.nowPlaying) state.nowPlaying = prev.nowPlaying;
        if (body.goalCents === undefined && prev.goalCents) state.goalCents = prev.goalCents;
        if (body.goalCount === undefined && prev.goalCount) state.goalCount = prev.goalCount;
      }
    } catch {}
    for (const f of ['topic', 'vote', 'spotlight', 'clips', 'streamTimer']) {
      if (body[f] !== undefined && state[f] !== undefined) {
        try { await db.put(key + ':' + f, JSON.stringify(state[f])); } catch {}
      }
    }
    await db.put(key, JSON.stringify(state));
    return json(state);
  }
  return json({ error: 'method not allowed' }, 405);
}
export async function handleGift(request, env) {
  const r = await loadRoom(request, env); if (r.error) return r.error;
  let body = {};
  if (request.method === 'POST') { try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); } }
  else if (request.method === 'GET') { const q = new URL(request.url).searchParams; body = { donor: q.get('donor'), platform: q.get('platform'), count: q.get('count'), cents: q.get('cents'), note: q.get('note') }; }
  else return json({ error: 'method not allowed' }, 405);
  const donor = String(body.donor || '').slice(0, 80).trim();
  const platform = String(body.platform || 'YouTube Jewels').slice(0, 60);
  const count = Math.max(1, Math.min(100000, Math.round(Number(body.count) || 1)));
  const cents = Math.max(0, Math.round(Number(body.cents) || 0));
  if (!donor || donor.startsWith('%')) return json({ error: 'bad donor' }, 400);
  const gift = { id: 'api-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), donor, platform, cents, count, note: String(body.note || '').slice(0, 200), createdAt: new Date().toISOString() };
  const state = { ...r.state, gifts: [...(r.state.gifts || []), gift].slice(-500), updatedAt: new Date().toISOString() };
  await r.db.put(r.key, JSON.stringify(state));
  return json({ ok: true, gift });
}
export async function handleReset(request, env) {
  const r = await loadRoom(request, env); if (r.error) return r.error;
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  const state = { ...r.state, gifts: [], alert: { id: 'reset-' + Date.now().toString(36), cleared: true, at: new Date().toISOString() }, updatedAt: new Date().toISOString() };
  await r.db.put(r.key, JSON.stringify(state));
  return json({ ok: true, gifts: 0 });
}
const DEFAULT_VOTE = { prompt: 'TRUTH OR CAP?', aLabel: 'LIGHT', bLabel: 'CAP', aKeyword: '!light', bKeyword: '!cap', aCount: 0, bCount: 0, running: true, visible: true };
const DEFAULT_TOPIC = { headline: '', subtitle: '', visible: false, queue: [] };
async function loadRoom(request, env) {
  const db = store(env); if (!db) return { error: json({ error: 'sync not configured' }, 501) };
  const room = new URL(request.url).searchParams.get('room') || '';
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(room)) return { error: json({ error: 'bad room' }, 400) };
  const key = await roomKey(room);
  const raw = await db.get(key);
  const state = raw ? JSON.parse(raw) : { gifts: [], goalCents: 50000, goalCount: 50, nowPlaying: null };
  for (const f of ['topic', 'vote', 'spotlight', 'clips', 'streamTimer']) {
    try { const sub = await db.get(key + ':' + f); if (sub) state[f] = JSON.parse(sub); } catch {}
  }
  return { room, key, state, db };
}
async function saveRoom(env, key, state) {
  const db = store(env);
  // Sub-resource endpoints write only their own keys — never the main
  // gifts state — so they cannot wipe Streamer.bot donations.
  for (const f of ['topic', 'vote', 'spotlight', 'clips', 'streamTimer']) {
    if (state[f] !== undefined) await db.put(key + ':' + f, JSON.stringify(state[f]));
  }
}
export async function handleTopic(request, env) {
  const r = await loadRoom(request, env); if (r.error) return r.error;
  if (request.method === 'GET') return json({ topic: r.state.topic || DEFAULT_TOPIC });
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  let body; try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  const cur = r.state.topic || DEFAULT_TOPIC;
  r.state.topic = {
    headline: body.headline !== undefined ? String(body.headline).slice(0, 180) : cur.headline,
    subtitle: body.subtitle !== undefined ? String(body.subtitle).slice(0, 180) : cur.subtitle,
    visible: body.visible !== undefined ? !!body.visible : cur.visible,
    queue: Array.isArray(body.queue) ? body.queue.slice(0, 30).map((q) => ({
      id: String(q.id || '').slice(0, 40), headline: String(q.headline || '').slice(0, 180), subtitle: String(q.subtitle || '').slice(0, 180),
    })).filter((q) => q.headline) : cur.queue,
  };
  await saveRoom(env, r.key, r.state);
  return json({ topic: r.state.topic });
}
export async function handleVote(request, env) {
  const r = await loadRoom(request, env); if (r.error) return r.error;
  const vote = { ...DEFAULT_VOTE, ...(r.state.vote || {}) };
  if (request.method === 'GET') return json({ vote });
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  let body; try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  // Control fields (edit/start/pause/reset/show) and/or a chat vote.
  for (const f of ['prompt', 'aLabel', 'bLabel', 'aKeyword', 'bKeyword']) {
    if (body[f] !== undefined) vote[f] = String(body[f]).slice(0, 120);
  }
  if (body.running !== undefined) vote.running = !!body.running;
  if (body.visible !== undefined) vote.visible = !!body.visible;
  if (body.reset) { vote.aCount = 0; vote.bCount = 0; }
  if (body.aCount !== undefined) vote.aCount = Math.max(0, Math.round(Number(body.aCount) || 0));
  if (body.bCount !== undefined) vote.bCount = Math.max(0, Math.round(Number(body.bCount) || 0));
  if (body.side !== undefined) {
    if (!vote.running) return json({ vote, ignored: 'paused' });
    const side = String(body.side).toLowerCase().replace(/^!/, '');
    const count = Math.max(1, Math.min(1000, Math.round(Number(body.count) || 1)));
    const aKeys = ['a', 'light', vote.aKeyword.toLowerCase().replace(/^!/, ''), vote.aLabel.toLowerCase()];
    const bKeys = ['b', 'cap', vote.bKeyword.toLowerCase().replace(/^!/, ''), vote.bLabel.toLowerCase()];
    if (aKeys.includes(side)) vote.aCount += count;
    else if (bKeys.includes(side)) vote.bCount += count;
    else return json({ error: 'bad side', vote }, 400);
  }
  r.state.vote = vote;
  await saveRoom(env, r.key, r.state);
  return json({ vote });
}
function fmtElapsed(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  return [s / 3600, (s % 3600) / 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
}
function clipsMarkdown(room, clips) {
  const date = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const rows = clips.map((c) => {
    const ct = new Date(c.at).toLocaleString('en-US', { timeZone: 'America/Chicago', hour12: false });
    return `| ${ct} CT | ${fmtElapsed(c.elapsedSec)} | ${String(c.tag || '').replace(/\|/g, '')} | ${String(c.note || '').replace(/\|/g, '')} |`;
  }).join('\n');
  return `---\ntitle: "Clip Markers — ${date}"\ntype: clip-markers\nshow: Sell U Light Podcast\ndate: ${date}\nroom: "${room}"\ntags:\n  - sell-u-light\n  - clips\n---\n\n# Clip Markers — ${date}\n\n[[Sell U Light Podcast]] · [[_Index - Sell U Light Podcast]]\n\n| Time (America/Chicago) | Elapsed | Tag | Note |\n|---|---|---|---|\n${rows || '| — | — | — | No clips marked yet |'}\n`;
}
export async function handleClips(request, env, asMarkdown = false) {
  const r = await loadRoom(request, env); if (r.error) return r.error;
  const clips = Array.isArray(r.state.clips) ? r.state.clips : [];
  if (request.method === 'GET') {
    if (asMarkdown) return new Response(clipsMarkdown(r.room, clips), {
      headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'no-store',
        'content-disposition': 'attachment; filename="Clip Markers.md"' } });
    return json({ clips, streamTimer: r.state.streamTimer || { startedAt: '' } });
  }
  if (request.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  let body; try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
  if (body.streamTimer !== undefined) r.state.streamTimer = { startedAt: String(body.streamTimer?.startedAt || '').slice(0, 40) };
  if (body.clear) r.state.clips = [];
  else if (body.tag !== undefined || body.note !== undefined || body.at) {
    const started = Date.parse(r.state.streamTimer?.startedAt || '');
    const at = body.at ? String(body.at).slice(0, 40) : new Date().toISOString();
    const elapsedSec = body.elapsedSec !== undefined ? Math.max(0, Math.round(Number(body.elapsedSec) || 0))
      : (started ? Math.max(0, Math.round((Date.parse(at) - started) / 1000)) : 0);
    r.state.clips = [...clips, {
      id: String(body.id || Date.now().toString(36)).slice(0, 40), at, elapsedSec,
      tag: String(body.tag || '').slice(0, 40), note: String(body.note || '').slice(0, 200),
    }].slice(-500);
  }
  await saveRoom(env, r.key, r.state);
  return json({ clips: r.state.clips || [], streamTimer: r.state.streamTimer || { startedAt: '' } });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/live') return handleLive(request, env);
    if (url.pathname === '/api/reset') return handleReset(request, env);
    if (url.pathname === '/api/gift') return handleGift(request, env);
    if (url.pathname === '/api/topic') return handleTopic(request, env);
    if (url.pathname === '/api/vote') return handleVote(request, env);
    if (url.pathname === '/api/clips') return handleClips(request, env, false);
    if (url.pathname === '/api/clips.md') return handleClips(request, env, true);
    return env.ASSETS.fetch(request);
  },
};
