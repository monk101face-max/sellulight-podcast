/* Sell U Light Phone Remote — synced via /api/live?room=… (same schema as
   Streamer.bot, control panel, and every HUD widget). */
'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (c) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((c || 0) / 100);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
function roomCode() {
  const fromUrl = new URLSearchParams(location.search).get('room');
  if (fromUrl) { localStorage.setItem('sellulight.roomCode', fromUrl); return fromUrl; }
  return localStorage.getItem('sellulight.roomCode') || '';
}
const room = roomCode();
let state = { gifts: [], goalCents: 50000, goalCount: 50, nowPlaying: null, promo: { enabled: false, items: [] }, visibility: {}, songs: [] };
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3000); }
async function fetchState() {
  const res = await fetch('/api/live?room=' + encodeURIComponent(room), { cache: 'no-store' });
  if (!res.ok) throw new Error('sync ' + res.status);
  state = { ...state, ...(await res.json()) };
  return state;
}
async function pushState(patch) {
  await fetchState().catch(() => {}); // merge on freshest state (Streamer.bot-safe)
  const next = { ...state, ...patch };
  if (Array.isArray(patch.gifts) && patch.gifts.length) {
    // Union by entry id so Streamer.bot entries are never wiped by the phone.
    const byId = new Map();
    for (const g of state.gifts || []) if (g?.id) byId.set(g.id, g);
    for (const g of patch.gifts) if (g?.id) byId.set(g.id, g);
    next.gifts = [...byId.values()];
  }
  const res = await fetch('/api/live?room=' + encodeURIComponent(room), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(next),
  });
  if (!res.ok) throw new Error('push ' + res.status);
  state = await res.json();
  render();
  return state;
}
const VIS = [['donor', 'Donor HUD'], ['mic', 'Mic Meter'], ['nowPlaying', 'Now Playing'], ['promo', 'Promo'], ['alerts', 'Alerts']];
function render() {
  $('#remote-status').textContent = room ? '● live sync' : 'no room code';
  const np = state.nowPlaying;
  $('#remote-np').innerHTML = np?.title ? `${np.playing ? '▶️' : '⏸️'} <b>${esc(np.title)}</b> — ${esc(np.artist || '')}` : 'Nothing playing';
  const songs = state.songs || [];
  $('#remote-songs').innerHTML = songs.length ? songs.map((s) =>
    `<button class="song-btn ${np?.songId === s.id ? 'on' : ''}" data-song="${esc(s.id)}">${s.active ? '●' : '○'} ${esc(s.title)}<small>${esc(s.artist || '')}</small></button>`).join('')
    : '<p class="hint">No songs synced yet — add them in the control panel Music tab.</p>';
  $('#r-promo-toggle').textContent = 'Auto-promo: ' + (state.promo?.enabled ? 'ON' : 'OFF');
  const raised = (state.gifts || []).filter((g) => (g.cents || 0) > 0).length;
  const goal = state.goalCount || 50;
  $('#remote-progress').textContent = `🎙️ Gold Mic: ${raised} / ${goal} SUPER CHATS (${Math.min(100, Math.round(raised / goal * 100))}%)`;
  if (document.activeElement !== $('#r-goal')) $('#r-goal').value = goal;
  $('#remote-vis').innerHTML = VIS.map(([key, label]) =>
    `<button class="rbtn ${state.visibility?.[key] !== false ? 'gold' : ''}" data-vis="${key}">${label}: ${state.visibility?.[key] !== false ? 'ON' : 'OFF'}</button>`).join('');
  renderShow();
}
const fmtElapsed = (sec) => { const s = Math.max(0, Math.round(sec || 0));
  return [s / 3600, (s % 3600) / 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':'); };
const elapsedNow = () => { const st = Date.parse(state.streamTimer?.startedAt || '');
  return st ? Math.max(0, Math.round((Date.now() - st) / 1000)) : 0; };
function renderShow() {
  const topic = state.topic || { headline: '', subtitle: '', visible: false, queue: [] };
  const vote = { prompt: 'TRUTH OR CAP?', aLabel: 'LIGHT', bLabel: 'CAP', aCount: 0, bCount: 0, running: true, visible: true, ...(state.vote || {}) };
  const set = (sel, val) => { const el = $(sel); if (el && document.activeElement !== el) el.value = val ?? ''; };
  set('#r-topic-headline', topic.headline); set('#r-topic-subtitle', topic.subtitle);
  set('#r-vote-prompt', vote.prompt); set('#r-vote-a', vote.aLabel); set('#r-vote-b', vote.bLabel);
  $('#r-topic-queue').innerHTML = (topic.queue || []).map((q) =>
    `<button class="song-btn" data-topic-live="${esc(q.id)}">▶ ${esc(q.headline)}<small>${esc(q.subtitle || '')}</small></button>`).join('')
    || '<p class="hint">No queued topics.</p>';
  $('#r-vote-status').textContent = `${vote.aLabel} ${vote.aCount} — ${vote.bCount} ${vote.bLabel} · ${vote.running ? 'running' : 'paused'} · ${vote.visible ? 'visible' : 'hidden'}`;
  const sp = state.spotlight || {};
  $('#r-spot-status').textContent = sp.pinned ? `Pinned: ${sp.pinned.donor}` : 'No manual pin (auto-spotlight ' + (sp.auto !== false ? 'ON' : 'OFF') + ')';
  $('#r-spot-auto').textContent = 'Auto-spotlight: ' + (sp.auto !== false ? 'ON' : 'OFF');
  $('#r-spot-list').innerHTML = [...(state.gifts || [])].reverse().slice(0, 6).map((g) =>
    `<button class="song-btn" data-pin="${esc(g.id)}">📌 ${esc(g.donor)} · ${money(g.cents)}<small>${esc(g.platform)}${g.note ? ' · ' + esc(g.note) : ''}</small></button>`).join('')
    || '<p class="hint">No donations to pin yet.</p>';
  $('#r-timer').textContent = state.streamTimer?.startedAt ? `⏱️ ${fmtElapsed(elapsedNow())}` : '⏱️ timer not started';
  $('#r-clip-list').innerHTML = (state.clips || []).slice(-5).reverse().map((c) =>
    `<div>🎬 <b>${fmtElapsed(c.elapsedSec)}</b> ${esc(c.tag)} <small>${esc(c.note || '')}</small></div>`).join('');
}
async function refresh() {
  if (!room) { $('#remote-status').textContent = 'open your private /remote link'; return; }
  try { await fetchState(); render(); } catch { $('#remote-status').textContent = '○ reconnecting…'; }
}
const cmd = (action, songId = '') => ({ action, songId, id: uid(), at: new Date().toISOString() });
$('#r-play').onclick = () => pushState({ musicCommand: cmd('play') }).then(() => toast('▶ Play sent')).catch(() => toast('Sync hiccup — try again'));
$('#r-pause').onclick = () => pushState({ musicCommand: cmd('pause') }).then(() => toast('⏸ Paused'));
$('#r-next').onclick = () => pushState({ musicCommand: cmd('next') }).then(() => toast('⏭ Next track'));
document.addEventListener('click', async (e) => {
  const d = e.target.dataset || {};
  if (d.song) pushState({ musicCommand: cmd('play', d.song) }).then(() => toast('🎵 Track sent to HUD'));
  if (d.vis) {
    const visibility = { donor: true, mic: true, nowPlaying: true, promo: true, alerts: true, ...(state.visibility || {}) };
    visibility[d.vis] = visibility[d.vis] === false ? true : false;
    pushState({ visibility });
  }
  if (d.clip) markClipRemote(d.clip);
  if (d.topicLive) {
    const q = (state.topic?.queue || []).find((x) => x.id === d.topicLive);
    if (q) pushState({ topic: { ...state.topic, headline: q.headline, subtitle: q.subtitle, visible: true } }).then(() => toast('📰 Topic live'));
  }
  if (d.pin) {
    const g = (state.gifts || []).find((x) => x.id === d.pin);
    if (g) pushState({ spotlight: { auto: true, durationSec: 20, ...(state.spotlight || {}),
      pinned: { id: g.id, donor: g.donor, platform: g.platform, cents: g.cents, note: g.note || '' } } })
      .then(() => toast(`📌 Pinned ${g.donor}`));
  }
  if (d.add) {
    const donor = $('#r-donor').value.trim();
    const cents = Math.round(parseFloat($('#r-amount').value || '0') * 100);
    if (!donor || (!(cents > 0) && !['YouTube Gift', 'YouTube Membership'].includes(d.add))) { toast('Add a donor handle and $ amount first ($0 OK for Gift/Membership).'); return; }
    const gift = { id: uid(), donor, platform: d.add, cents, count: Math.max(1, parseInt($('#r-count').value || '1', 10) || 1), note: '', createdAt: new Date().toISOString() };
    await fetchState().catch(() => {});
    await pushState({ gifts: [...(state.gifts || []), gift] });
    toast(`💛 ${donor} added — ${money(cents)}`);
    $('#r-amount').value = '';
  }
});
$('#r-promo-trigger').onclick = () => pushState({ promo: { ...(state.promo || {}), triggeredAt: new Date().toISOString(), index: ((state.promo?.index || 0) + 1) } }).then(() => toast('📣 Promo on screen'));
$('#r-promo-toggle').onclick = () => pushState({ promo: { ...(state.promo || {}), enabled: !state.promo?.enabled } });
$('#r-test-alert').onclick = () => pushState({ alert: { id: uid(), donor: '@LightFamily', platform: 'YouTube Super Chat', cents: 31300, count: 1, note: 'Test alert — the light is the standard!', at: new Date().toISOString() } }).then(() => toast('✨ Test alert sent'));
$('#r-clear-alert').onclick = () => pushState({ alert: { id: uid(), cleared: true, at: new Date().toISOString() } }).then(() => toast('Alert cleared'));
$('#r-goal-set').onclick = () => {
  const goalCount = Math.max(1, Math.round(parseFloat($('#r-goal').value || '50')));
  pushState({ goalCount }).then(() => toast(`🎙️ Super Chat Count Goal: ${goalCount}`));
};
$('#r-new-show-reset').onclick = async () => {
  if (!confirm('New Show Reset?\n\nForce-clears donors, gifts, jewels and Gold Mic everywhere. Backup/archive untouched.')) return;
  try { await fetch('/api/reset?room=' + encodeURIComponent(room), { method: 'POST' }); } catch {}
  await fetchState().catch(() => {}); render();
  toast('🔄 New show — board cleared everywhere!');
};
$('#r-end-live').onclick = async () => {
  await fetchState().catch(() => {});
  if (!state.gifts?.length) { toast('No gifts on the board yet.'); return; }
  const title = $('#r-end-title').value.trim() || 'Sell U Light Live';
  const total = state.gifts.reduce((s, g) => s + g.cents, 0);
  if (!confirm(`End live?\n\n“${title}” — ${money(total)} archives to the week backup + Obsidian export, then the board and Gold Mic reset.`)) return;
  const endId = uid(); const date = new Date().toISOString().slice(0, 10);
  // Archive on this phone too (backup + Obsidian .md download)
  try {
    const key = 'sellulight.backup.v1';
    const backup = JSON.parse(localStorage.getItem(key) || '{"streams":[],"drafts":{}}');
    if (!backup.streams.some((s) => s.id === endId)) backup.streams.push({ id: endId, title, date, gifts: state.gifts });
    localStorage.setItem(key, JSON.stringify(backup));
    const rows = state.gifts.map((g) => `| ${date} | [[${g.donor}]] | ${g.platform} | ${money(g.cents)} | ${g.note || ''} |`).join('\n');
    const md = `---\ntitle: "${title}"\ntype: stream-log\nshow: Sell U Light Podcast\ndate: ${date}\nstream_title: "${title}"\ntotal_donations: ${(total / 100).toFixed(2)}\ntags:\n  - sell-u-light\n  - stream-log\n---\n\n# ${title}\n\n[[Sell U Light Podcast]]\n\n| Date | Donor | Platform | Amount | Note |\n|---|---|---|---:|---|\n${rows}\n`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
    a.download = `${date} - ${title.replace(/[\\/:*?"<>|]/g, '')}.md`; a.click();
  } catch {}
  // Tell the control panel to archive its copy first (it owns the main backup);
  // if it doesn't clear the board within a few seconds, reset from here.
  await pushState({ endLive: { id: endId, title, date, at: new Date().toISOString() } });
  toast('🏁 Archiving…');
  setTimeout(async () => {
    await fetchState().catch(() => {});
    if (state.gifts?.length) {
      await pushState({ gifts: [], nowPlaying: state.nowPlaying ? { ...state.nowPlaying, playing: false } : null });
    }
    toast('🏁 Archived + reset. See you next show!');
  }, 5000);
};
async function markClipRemote(tag) {
  const note = $('#r-clip-note').value.trim();
  const clip = { id: uid(), at: new Date().toISOString(), elapsedSec: elapsedNow(), tag, note };
  await fetchState().catch(() => {});
  await pushState({ clips: [...(state.clips || []), clip] });
  $('#r-clip-note').value = '';
  toast(`🎬 Clip marked ${fmtElapsed(clip.elapsedSec)} · ${tag}`);
}
$('#r-mark-clip').onclick = () => markClipRemote('Heater');
$('#r-timer-start').onclick = () => pushState({ streamTimer: { startedAt: new Date().toISOString() } }).then(() => toast('⏱️ Timer started'));
$('#r-timer-reset').onclick = () => pushState({ streamTimer: { startedAt: '' } });
$('#r-clips-download').onclick = () => window.open('/api/clips.md?room=' + encodeURIComponent(room), '_blank');
$('#r-topic-live').onclick = () => pushState({ topic: { ...(state.topic || {}), headline: $('#r-topic-headline').value.trim(), subtitle: $('#r-topic-subtitle').value.trim(), visible: true, queue: state.topic?.queue || [] } }).then(() => toast('📰 Topic live'));
$('#r-topic-toggle').onclick = () => pushState({ topic: { ...(state.topic || {}), headline: $('#r-topic-headline').value.trim(), subtitle: $('#r-topic-subtitle').value.trim(), visible: !state.topic?.visible, queue: state.topic?.queue || [] } });
$('#r-topic-queue-add').onclick = () => {
  const headline = $('#r-topic-headline').value.trim(); if (!headline) { toast('Type a headline first.'); return; }
  pushState({ topic: { ...(state.topic || {}), queue: [...(state.topic?.queue || []), { id: uid(), headline, subtitle: $('#r-topic-subtitle').value.trim() }] } })
    .then(() => toast('Topic queued'));
};
const readVoteRemote = () => ({ prompt: $('#r-vote-prompt').value.trim() || 'TRUTH OR CAP?',
  aLabel: $('#r-vote-a').value.trim() || 'LIGHT', bLabel: $('#r-vote-b').value.trim() || 'CAP',
  aKeyword: state.vote?.aKeyword || '!light', bKeyword: state.vote?.bKeyword || '!cap',
  aCount: state.vote?.aCount || 0, bCount: state.vote?.bCount || 0,
  running: state.vote?.running !== false, visible: state.vote?.visible !== false });
$('#r-vote-apply').onclick = () => pushState({ vote: { ...readVoteRemote(), visible: true } }).then(() => toast('🗳️ Vote updated'));
$('#r-vote-start').onclick = () => { const v = readVoteRemote(); pushState({ vote: { ...v, running: !v.running, visible: true } }); };
$('#r-vote-reset').onclick = () => pushState({ vote: { ...readVoteRemote(), aCount: 0, bCount: 0 } });
$('#r-vote-toggle').onclick = () => { const v = readVoteRemote(); pushState({ vote: { ...v, visible: !v.visible } }); };
$('#r-vote-a1').onclick = async () => { const r = await fetch('/api/vote?room=' + encodeURIComponent(room), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ side: 'a', count: 1 }) }); if (r.ok) refresh(); };
$('#r-vote-b1').onclick = async () => { const r = await fetch('/api/vote?room=' + encodeURIComponent(room), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ side: 'b', count: 1 }) }); if (r.ok) refresh(); };
$('#r-spot-auto').onclick = () => pushState({ spotlight: { durationSec: 20, pinned: null, ...(state.spotlight || {}), auto: state.spotlight?.auto === false } });
$('#r-spot-clear').onclick = () => pushState({ spotlight: { durationSec: 20, ...(state.spotlight || {}), pinned: null, clearedAt: new Date().toISOString() } }).then(() => toast('Spotlight cleared'));
setInterval(() => { if (state.streamTimer?.startedAt) renderShow(); }, 1000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
refresh(); setInterval(refresh, 6000);
