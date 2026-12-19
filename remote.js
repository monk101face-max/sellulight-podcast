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
let state = { gifts: [], goalCents: 50000, nowPlaying: null, promo: { enabled: false, items: [] }, visibility: {}, songs: [] };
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
  const raised = (state.gifts || []).filter((g) => g.platform === 'YouTube Super Chat').reduce((s, g) => s + g.cents, 0);
  const goal = state.goalCents || 50000;
  $('#remote-progress').textContent = `🎙️ Gold Mic: ${money(raised)} / ${money(goal)} (${Math.min(100, Math.round(raised / goal * 100))}%)`;
  if (document.activeElement !== $('#r-goal')) $('#r-goal').value = Math.round(goal / 100);
  $('#remote-vis').innerHTML = VIS.map(([key, label]) =>
    `<button class="rbtn ${state.visibility?.[key] !== false ? 'gold' : ''}" data-vis="${key}">${label}: ${state.visibility?.[key] !== false ? 'ON' : 'OFF'}</button>`).join('');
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
  const goalCents = Math.max(100, Math.round(parseFloat($('#r-goal').value || '500') * 100));
  pushState({ goalCents }).then(() => toast(`🎙️ Goal set: ${money(goalCents)}`));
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
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
refresh(); setInterval(refresh, 4000);
