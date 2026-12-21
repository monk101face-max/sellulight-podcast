/* Sell U Light Podcast — Live Donor Leaderboard
   Obsidian vault is the central hub / single source of truth.
   Live state and the permanent week-over-week backup are stored separately:
   resetting the live board NEVER touches the backup. */
'use strict';
const LIVE_KEY = 'sellulight.live.v1';
const BACKUP_KEY = 'sellulight.backup.v1'; // never reset by End Live
const DEFAULT_PROMO = [
  { label: 'MERCH', text: 'Rep the light — official Sell U Light merch', link: 'selly-sell-shop.fourthwall.com' },
  { label: 'MEMBERSHIP', text: 'Join the Light Family — YouTube Memberships open', link: 'youtube.com/@SellULightPodcast' },
  { label: 'CASH APP', text: 'Support the show', link: '$SELLYOULIGHT' },
  { label: 'VENMO', text: 'Support the show', link: '@mindchaosbrew' },
  { label: 'WEBSITE', text: 'Episodes, music & more', link: 'sellulightpodcast.com' },
  { label: 'TOPIC JUMP', text: '$5 Spotlight · $10 Topic Jump · $20 Takeover · $50 Co-Pilot — you can buy the jump, you can\'t buy the take', link: 'Super Chat / $SELLYOULIGHT / @mindchaosbrew' },
  { label: 'GOLD MIC LADDER', text: '10 Suno Request · 25 Receipts Drop · 40 Final Say Vote · 50 Full Glow + After-Show', link: 'Every paid donation counts — members keep the light on' },
];
const defaultVisibility = () => ({ donor: true, mic: true, nowPlaying: true, promo: true, alerts: true });
const defaultPromo = () => ({ enabled: false, index: 0, triggeredAt: '', intervalSec: 12, items: DEFAULT_PROMO });
const defaultTopic = () => ({ headline: '', subtitle: '', visible: false, queue: [] });
const defaultVote = () => ({ prompt: 'TRUTH OR CAP?', aLabel: 'LIGHT', bLabel: 'CAP', aKeyword: '!light', bKeyword: '!cap', aCount: 0, bCount: 0, running: true, visible: true });
const defaultSpotlight = () => ({ auto: true, durationSec: 20, pinned: null, clearedAt: '' });
const $ = (s) => document.querySelector(s);
const money = (cents) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((cents || 0) / 100);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);

function isoWeek(dateStr) {
  const d = new Date(dateStr + 'T12:00:00Z');
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const fday = (firstThu.getUTCDay() + 6) % 7;
  firstThu.setUTCDate(firstThu.getUTCDate() - fday + 3);
  const week = 1 + Math.round((d - firstThu) / (7 * 864e5));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
const total = (gifts) => gifts.reduce((s, g) => s + g.cents, 0);
function ranked(gifts) {
  const map = new Map();
  for (const g of gifts) {
    const key = g.donor.trim().toLowerCase();
    const old = map.get(key);
    map.set(key, { donor: old?.donor ?? g.donor.trim(), cents: (old?.cents ?? 0) + g.cents, count: (old?.count ?? 0) + 1, platform: g.platform });
  }
  return [...map.values()].sort((a, b) => b.cents - a.cents || a.donor.localeCompare(b.donor));
}

/* ---------- state ---------- */
function loadLive() { try { const l = JSON.parse(localStorage.getItem(LIVE_KEY)) || {}; return { gifts: l.gifts || [], goalCents: l.goalCents || 50000, goalCount: l.goalCount || 50, nowPlaying: l.nowPlaying || null, promo: l.promo || defaultPromo(), visibility: { ...defaultVisibility(), ...(l.visibility || {}) }, alert: l.alert || null, musicCommand: l.musicCommand || null, endLive: l.endLive || null, topic: l.topic || defaultTopic(), vote: l.vote || defaultVote(), spotlight: l.spotlight || defaultSpotlight(), clips: l.clips || [], streamTimer: l.streamTimer || { startedAt: '' } }; } catch { return { gifts: [], goalCents: 50000, goalCount: 50, nowPlaying: null, promo: defaultPromo(), visibility: defaultVisibility(), topic: defaultTopic(), vote: defaultVote(), spotlight: defaultSpotlight(), clips: [], streamTimer: { startedAt: '' } }; } }
function saveLive(opts = {}) { localStorage.setItem(LIVE_KEY, JSON.stringify(live)); pushLive(opts); }
function mergeGifts(remoteGifts, localGifts) {
  const byId = new Map();
  for (const g of remoteGifts || []) if (g?.id) byId.set(g.id, g);
  for (const g of localGifts || []) if (g?.id) byId.set(g.id, g); // local edit wins on same id
  return [...byId.values()].sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}
function seedBackup() {
  const mk = (donor, platform, dollars, note, date) => ({ id: uid(), donor, platform, cents: Math.round(dollars * 100), note, createdAt: date + 'T20:00:00Z' });
  return { streams: [
    { id: uid(), title: 'SAMPLE — The light keeps growing', date: '2026-12-17', sample: true, gifts: [
      mk('@GoldenHour', 'YouTube Super Chat', 50, 'Keep shining!', '2026-12-17'),
      mk('@MindfulMike', 'Cash App $SELLYOULIGHT', 25, 'Love the show', '2026-12-17'),
      mk('@LunaLight', 'YouTube Gift', 15, '5 gifted memberships', '2026-12-17')] },
    { id: uid(), title: 'SAMPLE — A little light goes a long way', date: '2026-12-10', sample: true, gifts: [
      mk('@GoldenHour', 'YouTube Super Chat', 40, '', '2026-12-10'),
      mk('@LunaLight', 'Venmo @mindchaosbrew', 20, '', '2026-12-10')] },
  ], drafts: {} };
}
function loadBackup() {
  try { const b = JSON.parse(localStorage.getItem(BACKUP_KEY)); if (b && Array.isArray(b.streams)) return b; } catch {}
  const seeded = seedBackup(); localStorage.setItem(BACKUP_KEY, JSON.stringify(seeded)); return seeded;
}
function saveBackup() { localStorage.setItem(BACKUP_KEY, JSON.stringify(backup)); }
let live = loadLive();
let backup = loadBackup();

function weeks() {
  const map = new Map();
  for (const s of backup.streams) {
    const w = isoWeek(s.date);
    if (!map.has(w)) map.set(w, { week: w, streams: [], gifts: [] });
    map.get(w).streams.push(s); map.get(w).gifts.push(...s.gifts.map((g) => ({ ...g, streamTitle: s.title, streamDate: s.date })));
  }
  return [...map.values()].sort((a, b) => b.week.localeCompare(a.week));
}

/* ---------- Obsidian Markdown (central hub) ---------- */
const yamlStr = (s) => '"' + String(s ?? '').replace(/"/g, '\\"') + '"';
function donorTable(gifts) {
  const rows = ranked(gifts).map((r, i) => `| ${i + 1} | [[${r.donor.replace(/\|/g, '')}]] | ${r.platform} | ${r.count} | ${money(r.cents)} |`);
  return ['| Rank | Donor | Platform | Gifts | Total |', '|---:|---|---|---:|---:|', ...rows].join('\n');
}
function giftTable(gifts) {
  const rows = gifts.map((g) => `| ${g.streamDate || ''} | [[${g.donor.replace(/\|/g, '')}]] | ${g.platform} | ${money(g.cents)} | ${(g.note || '').replace(/\|/g, '/')} |`);
  return ['| Date | Donor | Platform | Amount | Note |', '|---|---|---|---:|---|', ...rows].join('\n');
}
function streamNote(stream) {
  const week = isoWeek(stream.date);
  return `---\ntitle: ${yamlStr(stream.title)}\ntype: stream-log\nshow: Sell U Light Podcast\ndate: ${stream.date}\nweek: ${week}\nstream_title: ${yamlStr(stream.title)}\ntotal_donations: ${(total(stream.gifts) / 100).toFixed(2)}\ndonor_count: ${ranked(stream.gifts).length}\ngift_count: ${stream.gifts.length}\ntags:\n  - sell-u-light\n  - stream-log\n---\n\n# ${stream.title}\n\nPart of [[${week} Sell U Light Week]] · [[Sell U Light Podcast]]\n\n**Total:** ${money(total(stream.gifts))} from ${ranked(stream.gifts).length} supporters.\n\n## Top supporters\n\n${donorTable(stream.gifts)}\n\n## All gifts\n\n${giftTable(stream.gifts.map((g) => ({ ...g, streamDate: stream.date })))}\n`;
}
function thankYouText(weekObj) {
  const top = ranked(weekObj.gifts);
  const names = top.map((r) => `${r.donor} (${money(r.cents)})`).join(' · ');
  return `✨ THANK YOU, LIGHT FAMILY! ✨\n\nThis week on the Sell U Light Podcast, YOU showed up and showed out! 🙏🏾💛\n\nShout-out to our top supporters: ${names || 'every single one of you who watched, shared, and believed'}.\n\nTogether you brought in ${money(total(weekObj.gifts))} in Super Chats, gifts, memberships, Cash App and Venmo love — and every dollar keeps this light shining brighter. 🔦\n\nWant to support the show? Cash App $SELLYOULIGHT · Venmo @mindchaosbrew · or drop a Super Chat live!\n\nDrop a 💛 in the comments if you're riding with us next stream. Let's keep selling light, not darkness.\n\n#SellULight #SellULightPodcast #ThankYou #PodcastFamily #SupportBlackPodcasts #LivePodcast`;
}
function weekNote(weekObj) {
  const draft = backup.drafts[weekObj.week] || thankYouText(weekObj);
  const streams = weekObj.streams.map((s) => `- [[${s.date} - ${s.title.replace(/[\\/:*?"<>|]/g, '')}]] — ${money(total(s.gifts))}`).join('\n');
  return `---\ntitle: ${yamlStr(weekObj.week + ' Sell U Light Week')}\ntype: week-backup\nshow: Sell U Light Podcast\ndate: ${weekObj.streams[0]?.date || today()}\nweek: ${weekObj.week}\nstream_title: ${yamlStr(weekObj.streams.map((s) => s.title).join('; '))}\ntotal_donations: ${(total(weekObj.gifts) / 100).toFixed(2)}\ndonor_count: ${ranked(weekObj.gifts).length}\ntags:\n  - sell-u-light\n  - week-backup\n---\n\n# ${weekObj.week} — Sell U Light Week\n\n[[Sell U Light Podcast]] · [[_Index - Sell U Light Podcast]]\n\n**Week total:** ${money(total(weekObj.gifts))} · **Donors:** ${ranked(weekObj.gifts).length} · **Streams:** ${weekObj.streams.length}\n\n## Streams\n\n${streams}\n\n## Top supporters\n\n${donorTable(weekObj.gifts)}\n\n## All gifts\n\n${giftTable(weekObj.gifts)}\n\n## YouTube Community thank-you draft\n\n${draft}\n`;
}
function thanksNote(weekObj) {
  const draft = backup.drafts[weekObj.week] || thankYouText(weekObj);
  return `---\ntitle: ${yamlStr(weekObj.week + ' Community Thank-You')}\ntype: thank-you-post\nshow: Sell U Light Podcast\ndate: ${today()}\nweek: ${weekObj.week}\ntotal_donations: ${(total(weekObj.gifts) / 100).toFixed(2)}\ndonor_count: ${ranked(weekObj.gifts).length}\ntags:\n  - sell-u-light\n  - thank-you\n---\n\n# ${weekObj.week} Community Thank-You\n\nFor [[${weekObj.week} Sell U Light Week]] · [[Sell U Light Podcast]]\n\n${draft}\n`;
}
const safeName = (s) => String(s).replace(/[\\/:*?"<>|]/g, '').trim() || 'Sell U Light';
function download(name, content, type = 'text/markdown') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
/* Minimal stored-ZIP writer for the Obsidian week bundle (no dependencies). */
const CRC_TABLE = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zipStore(files) {
  const enc = new TextEncoder(); const chunks = []; const central = []; let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name); const data = enc.encode(f.content); const crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(8, 0x0800, true);
    head.setUint32(14, crc, true); head.setUint32(18, data.length, true); head.setUint32(22, data.length, true);
    head.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(head.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(10, 0x0800, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cenSize = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true); end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
function downloadWeekBundle(weekObj) {
  const base = 'obsidian/Sell U Light Podcast';
  const files = [
    { name: `${base}/Weeks/${weekObj.week} Sell U Light Week.md`, content: weekNote(weekObj) },
    { name: `${base}/Thank-You Posts/${weekObj.week} Community Thank-You.md`, content: thanksNote(weekObj) },
    ...weekObj.streams.map((s) => ({ name: `${base}/Streams/${s.date} - ${safeName(s.title)}.md`, content: streamNote(s) })),
    ...ranked(weekObj.gifts).map((r) => ({ name: `${base}/Donors/${safeName(r.donor)}.md`,
      content: `---\ntitle: ${yamlStr(r.donor)}\ntype: donor\nshow: Sell U Light Podcast\nweek: ${weekObj.week}\ntags:\n  - sell-u-light\n  - donor\n---\n\n# ${r.donor}\n\nSupporter of [[Sell U Light Podcast]] · [[${weekObj.week} Sell U Light Week]]\n\n- Total this week: ${money(r.cents)} (${r.count} gift${r.count === 1 ? '' : 's'})\n- Latest platform: ${r.platform}\n` })),
  ];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(zipStore(files));
  a.download = `${weekObj.week}-sell-u-light-obsidian-bundle.zip`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- rendering ---------- */
function toast(msg) { const t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3200); }
function boardHTML(gifts, limit = 10) {
  return ranked(gifts).slice(0, limit).map((r, i) =>
    `<li><span class="rank">${i + 1}</span><span class="who"><b>${esc(r.donor)}</b><small>${esc(r.platform)} · ${r.count} gift${r.count === 1 ? '' : 's'}</small></span><span class="amt">${money(r.cents)}</span></li>`).join('');
}
function recentHTML(gifts, editable) {
  return [...gifts].reverse().slice(0, 12).map((g) =>
    `<li><b>${esc(g.donor)}</b><span class="amt">${money(g.cents)}</span><small>${esc(g.platform)}${g.note ? ' · ' + esc(g.note) : ''}</small><span class="sp"></span>` +
    (editable ? `<button class="mini" data-pin="${g.id}">📌 Pin</button><button class="mini" data-edit="${g.id}">Edit</button><button class="mini" data-del="${g.id}">Delete</button>` : '') + `</li>`).join('');
}
function renderLive() {
  const board = $('#leaderboard'); if (!board) return;
  board.innerHTML = boardHTML(live.gifts);
  $('#board-empty').style.display = live.gifts.length ? 'none' : 'block';
  $('#recent').innerHTML = recentHTML(live.gifts, true) || '<li class="empty">Nothing yet.</li>';
  $('#stat-total').textContent = money(total(live.gifts));
  const r = ranked(live.gifts);
  $('#stat-donors').textContent = r.length;
  $('#stat-top').textContent = r[0] ? r[0].donor : '—';
}
function renderBackup() {
  const wrap = $('#weeks'); if (!wrap) return;
  const ws = weeks();
  $('#bk-total').textContent = money(backup.streams.reduce((s, x) => s + total(x.gifts), 0));
  $('#bk-streams').textContent = backup.streams.length;
  const thisWeek = isoWeek(today());
  wrap.innerHTML = ws.map((w, i) => {
    const prev = ws[i + 1]; const diff = prev ? total(w.gifts) - total(prev.gifts) : null;
    const wow = diff === null ? '' : `<span class="wow ${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '▲' : '▼'} ${money(Math.abs(diff))} vs ${prev.week}</span>`;
    const sample = w.streams.some((s) => s.sample) ? ' <span class="badge">SAMPLE</span>' : '';
    return `<div class="card week"><div class="week-head"><h2>${w.week}${w.week === thisWeek ? ' · this week' : ''}${sample}</h2>
      <div><b>${money(total(w.gifts))}</b> · ${ranked(w.gifts).length} donors · ${w.streams.length} stream(s) ${wow}</div></div>
      <div class="toolbar"><button class="ghost" data-week-md="${w.week}">Download week .md</button>
      <button class="ghost" data-week-zip="${w.week}">Download Obsidian bundle (.zip)</button>
      <button class="ghost" data-week-thanks="${w.week}">Thank-you post →</button></div>
      <table><thead><tr><th>#</th><th>Donor</th><th>Platform</th><th>Gifts</th><th>Total</th></tr></thead>
      <tbody>${ranked(w.gifts).map((r, j) => `<tr><td>${j + 1}</td><td>${esc(r.donor)}</td><td>${esc(r.platform)}</td><td>${r.count}</td><td>${money(r.cents)}</td></tr>`).join('')}</tbody></table>
      <p class="hint">${w.streams.map((s) => `${esc(s.date)} — ${esc(s.title)} (${money(total(s.gifts))})`).join('<br>')}</p></div>`;
  }).join('') || '<div class="card empty">No archived streams yet. End a live stream and it lands here forever.</div>';
  const sel = $('#thanks-week');
  if (sel) sel.innerHTML = ws.map((w) => `<option value="${w.week}">${w.week} — ${money(total(w.gifts))}</option>`).join('');
}
function renderOverlay() {
  const board = $('#ov-board'); if (!board) return;
  live = loadLive();
  board.innerHTML = boardHTML(live.gifts, 8);
  $('#ov-empty').style.display = live.gifts.length ? 'none' : 'block';
  $('#ov-total').textContent = money(total(live.gifts));
  $('#ov-recent').innerHTML = recentHTML(live.gifts.slice(-5), false);
}
function renderAll() { renderLive(); renderBackup(); renderOverlay(); renderMusic(); renderHud(); renderObsLinks(); }

/* ---------- wiring ---------- */
document.querySelectorAll('.nav[data-view]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.nav[data-view]').forEach((x) => x.classList.toggle('active', x === b));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + b.dataset.view));
}));
const form = $('#quick-add');
if (form) form.addEventListener('submit', (e) => {
  e.preventDefault();
  const donor = $('#f-donor').value.trim(); const platform = $('#f-platform').value; const cents = Math.round(parseFloat($('#f-amount').value || '0') * 100);
  if (!donor || (!(cents > 0) && !['YouTube Gift', 'YouTube Membership', 'YouTube Jewels'].includes(platform))) { toast('Add a donor and an amount first ($0 is fine for Gift/Membership).'); return; }
  const editId = $('#f-edit-id').value;
  const gift = { id: editId || uid(), donor, platform, cents, count: Math.max(1, parseInt($('#f-count')?.value || '1', 10) || 1), note: $('#f-note').value.trim(), createdAt: new Date().toISOString() };
  if (editId) live.gifts = live.gifts.map((g) => (g.id === editId ? { ...g, ...gift, createdAt: g.createdAt } : g));
  else live.gifts.push(gift);
  saveLive(); form.reset(); $('#f-edit-id').value = ''; $('#add-btn').textContent = 'Add to leaderboard';
  renderAll(); toast(`💛 ${donor} added — ${money(cents)}`); $('#f-donor').focus();
});
document.addEventListener('click', (e) => {
  const del = e.target.dataset?.del, edit = e.target.dataset?.edit;
  if (del) { live.gifts = live.gifts.filter((g) => g.id !== del); saveLive({ force: true }); renderAll(); }
  if (edit) { const g = live.gifts.find((x) => x.id === edit); if (!g) return;
    $('#f-donor').value = g.donor; $('#f-platform').value = g.platform; $('#f-amount').value = (g.cents / 100).toFixed(2);
    $('#f-note').value = g.note || ''; if ($('#f-count')) $('#f-count').value = g.count || 1; $('#f-edit-id').value = g.id; $('#add-btn').textContent = 'Save changes'; $('#f-donor').focus(); }
  const ws = weeks();
  if (e.target.dataset?.weekMd) { const w = ws.find((x) => x.week === e.target.dataset.weekMd); download(`${w.week} Sell U Light Week.md`, weekNote(w)); }
  if (e.target.dataset?.weekZip) { const w = ws.find((x) => x.week === e.target.dataset.weekZip); downloadWeekBundle(w); toast('Obsidian bundle downloading 📦'); }
  if (e.target.dataset?.weekThanks) { $('#thanks-week').value = e.target.dataset.weekThanks;
    document.querySelector('[data-view="thanks"]').click(); $('#gen-thanks').click(); }
});
const resetBtn = $('#new-show-reset');
if (resetBtn) resetBtn.addEventListener('click', async () => {
  if (!confirm('New Show Reset?\n\nThis force-clears all donors, gifts, jewels and the Gold Mic meter on the control panel, phone and OBS. The week backup/archive is NOT touched.')) return;
  live = { ...live, gifts: [], alert: { id: uid(), cleared: true, at: new Date().toISOString() } };
  saveLive({ force: true }); renderAll();
  try { const room = localStorage.getItem('sellulight.roomCode'); if (room) await fetch('/api/reset?room=' + encodeURIComponent(room), { method: 'POST' }); } catch {}
  toast('🔄 New show — board cleared everywhere. The light is the standard!');
});
const endBtn = $('#end-live');
if (endBtn) { $('#end-date').value = today(); endBtn.addEventListener('click', () => {
  if (!live.gifts.length) { toast('No gifts on the live board yet.'); return; }
  const title = $('#end-title').value.trim() || 'Sell U Light Live';
  const date = $('#end-date').value || today();
  if (!confirm(`End live?\n\n“${title}” (${date}) — ${money(total(live.gifts))} will be archived into the permanent week backup and its Obsidian .md log will download. The live board then resets to zero.`)) return;
  const stream = { id: uid(), title, date, gifts: live.gifts };
  backup.streams.push(stream); saveBackup();               // backup first — never loses a show
  download(`${date} - ${safeName(title)}.md`, streamNote(stream));
  live = { ...live, gifts: [], goalCents: live.goalCents || 50000, nowPlaying: live.nowPlaying || null }; saveLive({ force: true }); // reset ONLY the live board + mic meter
  $('#end-title').value = ''; renderAll();
  toast(`Archived to ${isoWeek(date)} backup. Board reset — see you next show! ✨`);
}); }
const genBtn = $('#gen-thanks');
if (genBtn) genBtn.addEventListener('click', () => {
  const w = weeks().find((x) => x.week === $('#thanks-week').value);
  if (!w) { toast('No week data yet.'); return; }
  $('#thanks-text').value = backup.drafts[w.week] || thankYouText(w);
  $('#thanks-status').textContent = `Generated from ${w.week} backup data. Edit freely — your draft is saved with the week.`;
});
const thanksText = $('#thanks-text');
if (thanksText) thanksText.addEventListener('input', () => {
  const wk = $('#thanks-week').value; if (wk) { backup.drafts[wk] = thanksText.value; saveBackup(); }
});
const copyBtn = $('#copy-thanks');
if (copyBtn) copyBtn.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#thanks-text').value); toast('Copied — paste it into YouTube Community 📋'); }
  catch { $('#thanks-text').select(); document.execCommand('copy'); toast('Copied 📋'); }
});
const expThanks = $('#export-thanks');
if (expThanks) expThanks.addEventListener('click', () => {
  const w = weeks().find((x) => x.week === $('#thanks-week').value);
  if (w) download(`${w.week} Community Thank-You.md`, thanksNote(w));
});
const expJson = $('#export-json');
if (expJson) expJson.addEventListener('click', () => download('sell-u-light-backup.json', JSON.stringify(backup, null, 2), 'application/json'));
const impJson = $('#import-json');
if (impJson) impJson.addEventListener('change', async () => {
  try { const data = JSON.parse(await impJson.files[0].text());
    if (!Array.isArray(data.streams)) throw new Error('bad file');
    backup = { streams: data.streams, drafts: data.drafts || {} }; saveBackup(); renderAll(); toast('Backup imported ✅');
  } catch { toast('That file is not a Sell U Light backup.'); }
});
const clearSamples = $('#clear-samples');
if (clearSamples) clearSamples.addEventListener('click', () => {
  backup.streams = backup.streams.filter((s) => !s.sample); saveBackup(); renderAll(); toast('Sample data cleared.');
});
window.addEventListener('storage', () => { live = loadLive(); music = loadMusic(); renderAll(); });

/* ---------- HUD suite: donor/gifter, Suno now-playing, gold mic goal meter ---------- */
const MUSIC_KEY = 'sellulight.music.v1';
const ROOM_KEY = 'sellulight.roomCode';
function loadMusic() { try { const m = JSON.parse(localStorage.getItem(MUSIC_KEY)); if (m && Array.isArray(m.songs)) return m; } catch {} return { songs: [] }; }
let music = loadMusic();
function saveMusic() { try { localStorage.setItem(MUSIC_KEY, JSON.stringify(music)); } catch { toast('Browser storage full — use audio/cover URLs instead of uploads.'); } }
function roomCode() {
  const fromUrl = new URLSearchParams(location.search).get('room');
  if (fromUrl) return fromUrl;
  let code = localStorage.getItem(ROOM_KEY);
  if (!code) { code = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem(ROOM_KEY, code); }
  return code;
}
let pushTimer = null;
function pushLive(opts = {}) {
  if (!$('#quick-add')) return; // only the control panel writes; OBS widgets read
  clearTimeout(pushTimer);
  pushTimer = setTimeout(async () => {
    try {
      if (!opts.force) {
        // Pull/merge first (by entry id) so Streamer.bot donations pushed
        // while this panel was closed are never wiped by stale localStorage.
        try {
          const cur = await (await fetch('/api/live?room=' + encodeURIComponent(roomCode()), { cache: 'no-store' })).json();
          if (Array.isArray(cur.gifts)) {
            const merged = mergeGifts(cur.gifts, live.gifts);
            if (merged.length !== live.gifts.length) { live.gifts = merged; localStorage.setItem(LIVE_KEY, JSON.stringify(live)); renderAll(); }
            else live.gifts = merged;
          }
        } catch {}
      }
      const res = await fetch('/api/live?room=' + encodeURIComponent(roomCode()), {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ gifts: live.gifts, goalCents: live.goalCents, goalCount: live.goalCount || 50, nowPlaying: live.nowPlaying,
          promo: live.promo || defaultPromo(), visibility: live.visibility || defaultVisibility(),
          songs: (music?.songs || []).map((s) => ({ id: s.id, title: s.title, artist: s.artist, audioUrl: s.audioUrl?.startsWith('data:') ? '' : (s.audioUrl || ''), coverUrl: s.coverUrl?.startsWith('data:') && s.coverUrl.length > 200000 ? '' : s.coverUrl, link: s.link, active: s.active })),
          alert: live.alert || undefined, musicCommand: live.musicCommand || undefined, endLive: live.endLive || undefined,
          topic: live.topic || defaultTopic(), vote: live.vote || defaultVote(), spotlight: live.spotlight || defaultSpotlight(), clips: live.clips || [], streamTimer: live.streamTimer || { startedAt: '' } }),
      });
      const el = $('#sync-status');
      if (el) el.textContent = res.ok ? 'Sync: live — OBS HUD updates from this panel (no PIN needed).' : 'Sync: local only right now (same-browser overlay still works).';
    } catch { const el = $('#sync-status'); if (el) el.textContent = 'Sync: local only right now (same-browser overlay still works).'; }
  }, 250);
}
async function pullLive() {
  try {
    const res = await fetch('/api/live?room=' + encodeURIComponent(roomCode()), { cache: 'no-store' });
    if (!res.ok) return false;
    const data = await res.json();
    if (!Array.isArray(data.gifts)) return false;
    live = { ...live, gifts: $('#quick-add') ? mergeGifts(data.gifts, live.gifts) : data.gifts, goalCents: data.goalCents || live.goalCents || 50000, goalCount: data.goalCount || live.goalCount || 50,
      nowPlaying: data.nowPlaying !== undefined ? data.nowPlaying : live.nowPlaying,
      promo: data.promo || live.promo || defaultPromo(),
      visibility: { ...defaultVisibility(), ...(data.visibility || live.visibility || {}) },
      alert: data.alert || live.alert || null,
      musicCommand: data.musicCommand || live.musicCommand || null,
      endLive: data.endLive || live.endLive || null,
      topic: data.topic || live.topic || defaultTopic(),
      vote: data.vote || live.vote || defaultVote(),
      spotlight: data.spotlight || live.spotlight || defaultSpotlight(),
      clips: Array.isArray(data.clips) ? data.clips : (live.clips || []),
      streamTimer: data.streamTimer || live.streamTimer || { startedAt: '' },
      _updatedAt: data.updatedAt || null };
    if ($('#quick-add') && Array.isArray(data.songs) && data.songs.length) {
      const known = new Set((music.songs || []).map((x) => x.id));
      const fresh = data.songs.filter((x) => x && x.title && !known.has(x.id));
      if (fresh.length) { music.songs = [...(music.songs || []), ...fresh]; saveMusic(); renderMusic(); }
    }
    localStorage.setItem(LIVE_KEY, JSON.stringify(live));
    return true;
  } catch { return false; }
}
function initSync() {
  const isWidget = document.body.dataset.widget || $('#ov-board');
  if (isWidget) {
    const tick = async () => { await pullLive(); renderOverlay(); renderHud(); };
    tick(); setInterval(tick, 6000);
  } else if ($('#quick-add')) { pullLive().then(() => { renderAll(); pushLive(); }); }
}
function topSupporter(gifts) {
  return ranked(gifts.filter((g) => ['YouTube Super Chat', 'Cash App $SELLYOULIGHT', 'Venmo @mindchaosbrew'].includes(g.platform)))[0] || null;
}
function topGifter(gifts) {
  const map = new Map();
  for (const g of gifts.filter((x) => ['YouTube Gift', 'YouTube Membership'].includes(x.platform))) {
    const key = g.donor.trim().toLowerCase(); const old = map.get(key);
    map.set(key, { donor: old?.donor ?? g.donor.trim(), count: (old?.count ?? 0) + (g.count || 1), cents: (old?.cents ?? 0) + g.cents });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.cents - a.cents)[0] || null;
}
function topJewelGifter(gifts) {
  const map = new Map();
  for (const g of gifts.filter((x) => x.platform === 'YouTube Jewels')) {
    const key = g.donor.trim().toLowerCase(); const old = map.get(key);
    map.set(key, { donor: old?.donor ?? g.donor.trim(), count: (old?.count ?? 0) + (g.count || 0) });
  }
  return [...map.values()].sort((a, b) => b.count - a.count)[0] || null;
}
function superChatTotal(gifts) { return total(gifts.filter((g) => g.platform === 'YouTube Super Chat')); }
// Gold Mic fills by COUNT of paid donations (amount > 0). $0 Gift/Membership never counts.
function paidDonationCount(gifts) { return gifts.filter((g) => (g.cents || 0) > 0).length; }
function donorHudHTML() {
  const s = topSupporter(live.gifts); const g = topGifter(live.gifts); const j = topJewelGifter(live.gifts);
  return `<div class="hud-header"><span>SELL U LIGHT PODCAST</span><span class="hud-313">313</span></div>
  <div class="hud-rows">
    <div class="hud-row"><label>TOP SUPPORTER</label><div class="hud-who">${s ? esc(s.donor) : '— be the first light —'}</div><div class="hud-amt">${s ? money(s.cents) : ''}</div></div>
    <div class="hud-row"><label>TOP GIFTER</label><div class="hud-who">${g ? esc(g.donor) : '— gift a membership —'}</div><div class="hud-amt">${g ? g.count + ' 🎁' : ''}</div></div>
    <div class="hud-row"><label>TOP JEWEL GIFTER</label><div class="hud-who">${j ? esc(j.donor) : '— send jewels —'}</div><div class="hud-amt">${j ? j.count + ' 💎' : ''}</div></div>
  </div>`;
}
function nowPlayingHTML() {
  const np = live.nowPlaying;
  if (!np || !np.title) return '<div class="np-card hidden-card"></div>';
  const cover = np.coverUrl && !np.coverUrl.startsWith('data:') ? np.coverUrl : (np.coverUrl || '');
  return `<div class="np-card ${np.playing ? 'playing' : 'paused'}">
    ${cover ? `<img class="np-cover" src="${esc(cover)}" alt="">` : '<div class="np-cover np-cover-fallback">S</div>'}
    <div class="np-meta"><label>NOW PLAYING</label><b>${esc(np.title)}</b><span>${esc(np.artist || 'Sell U Light')}</span>${np.link ? `<small>${esc(np.link)}</small>` : ''}</div>
    <div class="np-eq"><i></i><i></i><i></i><i></i></div></div>`;
}
function micHTML() {
  const goal = live.goalCount || 50; const raised = paidDonationCount(live.gifts);
  const pct = Math.min(100, goal ? Math.round((raised / goal) * 100) : 0);
  const bars = Array.from({ length: 10 }, (_, i) => `<rect class="mic-bar ${pct >= (i + 1) * 10 ? 'lit' : ''}" x="58" y="${150 - i * 11}" width="64" height="7" rx="3.5" style="opacity:${pct >= (i + 1) * 10 ? 0.55 + i * 0.05 : 0.14}"/>`).join('');
  return `<div class="mic-wrap ${pct >= 100 ? 'radiant' : ''}" style="--glow:${pct / 100}">
    <svg class="mic-svg" viewBox="0 0 180 260" role="img" aria-label="Gold studio mic light meter">
      <defs><linearGradient id="goldg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d97b"/><stop offset="1" stop-color="#9a7b1e"/></linearGradient>
      <clipPath id="micclip"><rect x="48" y="18" width="84" height="150" rx="42"/></clipPath></defs>
      <rect x="48" y="18" width="84" height="150" rx="42" fill="#14141c" stroke="url(#goldg)" stroke-width="4"/>
      <g clip-path="url(#micclip)">${bars}
      ${Array.from({ length: 7 }, (_, i) => `<line x1="${62 + i * 10}" y1="22" x2="${62 + i * 10}" y2="164" stroke="#d4af37" stroke-opacity="0.25" stroke-width="2"/>`).join('')}</g>
      <path d="M30 105 a60 60 0 0 0 120 0" fill="none" stroke="url(#goldg)" stroke-width="6" stroke-linecap="round"/>
      <line x1="90" y1="168" x2="90" y2="218" stroke="url(#goldg)" stroke-width="7" stroke-linecap="round"/>
      <line x1="52" y1="232" x2="128" y2="232" stroke="url(#goldg)" stroke-width="7" stroke-linecap="round"/>
      <circle cx="90" cy="93" r="${26 + pct * 0.35}" fill="#d4af37" opacity="${pct / 100 * 0.22}"/>
    </svg>
    <div class="mic-readout"><label>SUPER CHAT COUNT GOAL</label><b>${pct}%</b><span>${raised} / ${goal} SUPER CHATS</span></div></div>`;
}
function renderHud() {
  const vis = { ...defaultVisibility(), ...(live.visibility || {}) };
  const show = (kind, on) => document.querySelectorAll(`[data-hud="${kind}"]`).forEach((el) => { el.style.display = on ? '' : 'none'; });
  show('donor', vis.donor); show('mic', vis.mic); show('now-playing', vis.nowPlaying); show('promo', vis.promo); show('alerts', vis.alerts);
  document.querySelectorAll('[data-hud="donor"]').forEach((el) => { el.innerHTML = donorHudHTML(); });
  document.querySelectorAll('[data-hud="now-playing"]').forEach((el) => { el.innerHTML = nowPlayingHTML(); });
  document.querySelectorAll('[data-hud="mic"]').forEach((el) => { el.innerHTML = micHTML(); });
  document.querySelectorAll('[data-hud="promo"]').forEach((el) => { el.innerHTML = promoHTML(); });
  document.querySelectorAll('[data-hud="topic"]').forEach((el) => { el.innerHTML = topicHTML(); });
  document.querySelectorAll('[data-hud="vote"]').forEach((el) => { el.innerHTML = voteHTML(); });
  document.querySelectorAll('[data-hud="spotlight"]').forEach((el) => { el.innerHTML = spotlightHTML(); });
  renderShowControls();
  detectAlerts();
  const stage = $('.hud-stage');
  if (stage) {
    const scale = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = `translate(-50%,-50%) scale(${scale})`;
  }
}
addEventListener('resize', renderHud);
function renderObsLinks() {
  const wrap = $('#obs-links'); if (!wrap) return;
  const code = roomCode(); const base = location.origin;
  const links = [['Unified HUD 1920×1080', '/hud'], ['Donor HUD', '/donor'], ['Now Playing', '/now-playing'], ['Gold Mic Meter', '/mic'], ['Alerts', '/alerts'], ['Promo Rotator', '/promo'], ['Topic Banner', '/topic'], ['Vote Bar', '/vote'], ['Spotlight', '/spotlight'], ['Phone Remote 📱', '/remote'], ['Full leaderboard', '/overlay']];
  wrap.innerHTML = links.map(([label, path]) => `<a class="ghost" target="_blank" rel="noopener" href="${path}?room=${code}">${label} ↗</a>`).join('') +
    `<button class="ghost" id="copy-hud">Copy HUD link for OBS</button>`;
  const rc = $('#room-code'); if (rc) rc.value = code;
  const nav = $('#nav-hud'); if (nav) nav.href = '/hud?room=' + code;
  const goal = $('#goal-amount'); if (goal && document.activeElement !== goal) goal.value = live.goalCount || 50;
  const copy = $('#copy-hud');
  if (copy) copy.onclick = async () => { try { await navigator.clipboard.writeText(`${base}/hud?room=${code}`); toast('HUD link copied for OBS 📋'); } catch { toast(`${base}/hud?room=${code}`); } };
}
const goalInput = $('#goal-amount');
if (goalInput) goalInput.addEventListener('change', () => {
  live.goalCount = Math.max(1, Math.round(parseFloat(goalInput.value || '50')));
  saveLive(); renderHud(); toast(`Super Chat Count Goal set: ${live.goalCount} 🎙️`);
});

/* ---------- Music / Suno catalog ---------- */
function renderMusic() {
  const list = $('#song-list'); if (!list) return;
  list.innerHTML = music.songs.length ? music.songs.map((s) => `<div class="song-row">
    ${s.coverUrl ? `<img src="${esc(s.coverUrl)}" alt="">` : '<div class="song-cover-fallback">S</div>'}
    <div class="song-meta"><b>${esc(s.title)}</b><span>${esc(s.artist || '')}</span><small>${esc(s.link || '')}</small></div>
    <label class="check"><input type="checkbox" data-song-active="${s.id}" ${s.active ? 'checked' : ''}> Tonight</label>
    <button class="mini" data-song-play="${s.id}">Play</button>
    <button class="mini" data-song-edit="${s.id}">Edit</button>
    <button class="mini" data-song-del="${s.id}">Remove</button></div>`).join('')
    : '<p class="empty">No songs yet. Add your first Suno track on the left.</p>';
  const np = live.nowPlaying;
  const admin = $('#now-playing-admin');
  if (admin) admin.innerHTML = np?.title ? `<b>${np.playing ? '▶️' : '⏸️'} ${esc(np.title)}</b> — ${esc(np.artist || '')}` : 'Nothing playing yet.';
}
function playSong(song) {
  if (!song) { toast('Tick a song for tonight\'s rotation first.'); return; }
  const player = $('#audio-player');
  live.nowPlaying = { songId: song.id, title: song.title, artist: song.artist, coverUrl: song.coverUrl, link: song.link, playing: true };
  saveLive(); renderMusic(); renderHud();
  if (player && song.audioUrl) { if (player.dataset.songId !== song.id) { player.src = song.audioUrl; player.dataset.songId = song.id; } player.play().catch(() => toast('Tap Play in the player to start audio.')); }
  else toast('Now Playing card is live on the HUD (add an audio URL to hear it here).');
}
function nextSong() {
  const active = music.songs.filter((s) => s.active);
  if (!active.length) { toast('No songs in tonight\'s rotation.'); return; }
  const idx = active.findIndex((s) => s.id === live.nowPlaying?.songId);
  playSong(active[(idx + 1) % active.length]);
}
const songForm = $('#song-form');
if (songForm) songForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const readFile = (input) => new Promise((resolve) => {
    const f = input.files?.[0]; if (!f) return resolve('');
    const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => resolve(''); r.readAsDataURL(f);
  });
  const editId = $('#s-edit-id').value;
  const existing = music.songs.find((s) => s.id === editId);
  const song = {
    id: editId || uid(), title: $('#s-title').value.trim(), artist: $('#s-artist').value.trim(),
    coverUrl: (await readFile($('#s-cover-file'))) || $('#s-cover').value.trim() || existing?.coverUrl || '',
    audioUrl: (await readFile($('#s-audio-file'))) || $('#s-audio').value.trim() || existing?.audioUrl || '',
    link: $('#s-link').value.trim(), active: $('#s-active').checked,
  };
  if (!song.title) return;
  music.songs = editId ? music.songs.map((s) => (s.id === editId ? song : s)) : [...music.songs, song];
  saveMusic(); songForm.reset(); $('#s-edit-id').value = ''; $('#s-active').checked = true;
  renderMusic(); toast(`🎵 Saved “${song.title}” to the Suno catalog.`);
});
document.addEventListener('click', (e) => {
  const d = e.target.dataset || {};
  if (d.songPlay) playSong(music.songs.find((s) => s.id === d.songPlay));
  if (d.songDel) { music.songs = music.songs.filter((s) => s.id !== d.songDel); saveMusic(); renderMusic(); }
  if (d.songEdit) { const s = music.songs.find((x) => x.id === d.songEdit); if (!s) return;
    $('#s-edit-id').value = s.id; $('#s-title').value = s.title; $('#s-artist').value = s.artist || '';
    $('#s-cover').value = s.coverUrl?.startsWith('data:') ? '' : (s.coverUrl || '');
    $('#s-audio').value = s.audioUrl?.startsWith('data:') ? '' : (s.audioUrl || '');
    $('#s-link').value = s.link || ''; $('#s-active').checked = !!s.active;
    document.querySelector('[data-view="music"]')?.click(); $('#s-title').focus(); }
});
document.addEventListener('change', (e) => {
  const id = e.target.dataset?.songActive;
  if (id) { music.songs = music.songs.map((s) => (s.id === id ? { ...s, active: e.target.checked } : s)); saveMusic(); }
});
const player = $('#audio-player');
if (player) {
  player.addEventListener('ended', nextSong);
  player.addEventListener('pause', () => { if (live.nowPlaying?.playing && !player.ended) { live.nowPlaying.playing = false; saveLive(); renderMusic(); renderHud(); } });
  player.addEventListener('play', () => { if (live.nowPlaying && !live.nowPlaying.playing) { live.nowPlaying.playing = true; saveLive(); renderMusic(); renderHud(); } });
}
$('#music-play')?.addEventListener('click', () => {
  const current = music.songs.find((s) => s.id === live.nowPlaying?.songId);
  if (current && player?.src) { live.nowPlaying.playing = true; saveLive(); player.play().catch(() => {}); renderMusic(); renderHud(); }
  else playSong(music.songs.find((s) => s.active) || music.songs[0]);
});
$('#music-pause')?.addEventListener('click', () => {
  player?.pause();
  if (live.nowPlaying) { live.nowPlaying.playing = false; saveLive(); renderMusic(); renderHud(); }
});
$('#music-next')?.addEventListener('click', nextSong);
function catalogNote(onlyActive) {
  const songs = music.songs.filter((s) => !onlyActive || s.active);
  const title = onlyActive ? `Setlist — ${today()}` : 'Suno Catalog';
  const rows = songs.map((s, i) => `| ${i + 1} | ${s.title.replace(/\|/g, '/')} | ${(s.artist || '').replace(/\|/g, '/')} | ${s.active ? 'yes' : 'no'} | ${s.link || ''} |`).join('\n');
  return `---\ntitle: ${yamlStr(title)}\ntype: ${onlyActive ? 'setlist' : 'music-catalog'}\nshow: Sell U Light Podcast\ndate: ${today()}\nweek: ${isoWeek(today())}\nsong_count: ${songs.length}\ntags:\n  - sell-u-light\n  - music\n  - suno\n---\n\n# ${title}\n\n[[Sell U Light Podcast]] · [[_Index - Sell U Light Podcast]] · [[Suno Catalog]]\n\n| # | Title | Artist | Tonight | Link |\n|---:|---|---|---|---|\n${rows}\n\n${songs.map((s) => `## ${s.title}\n\n- Artist: ${s.artist || ''}\n- Link/CTA: ${s.link || ''}\n- Cover: ${s.coverUrl && !s.coverUrl.startsWith('data:') ? s.coverUrl : '(uploaded in app)'}\n- Audio: ${s.audioUrl && !s.audioUrl.startsWith('data:') ? s.audioUrl : '(uploaded in app)'}\n`).join('\n')}`;
}
$('#export-catalog')?.addEventListener('click', () => download('Suno Catalog.md', catalogNote(false)));
$('#export-setlist')?.addEventListener('click', () => download(`Setlist - ${today()}.md`, catalogNote(true)));
$('#export-music-bundle')?.addEventListener('click', () => {
  const base = 'obsidian/Sell U Light Podcast/Music';
  const files = [
    { name: `${base}/Suno Catalog.md`, content: catalogNote(false) },
    { name: `${base}/Setlist - ${today()}.md`, content: catalogNote(true) },
  ];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(zipStore(files));
  a.download = 'sell-u-light-music-obsidian-bundle.zip'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
});

/* ---------- HUD v2: promo rotator + automated alerts ---------- */
function promoHTML() {
  const promo = live.promo || defaultPromo();
  const stored = promo.items?.length ? promo.items : DEFAULT_PROMO; const items = [...stored, ...DEFAULT_PROMO.filter(d => !stored.some(i => i.label === d.label))];
  const triggered = promo.triggeredAt && (Date.now() - Date.parse(promo.triggeredAt) < 15000);
  if (!promo.enabled && !triggered) return '<div class="promo-card promo-hidden"></div>';
  const interval = (promo.intervalSec || 12) * 1000;
  const idx = ((promo.index || 0) + Math.floor(Date.now() / interval)) % items.length;
  const item = items[idx];
  return `<div class="promo-card" key="${idx}"><label>${esc(item.label)}</label><b>${esc(item.text)}</b><span>${esc(item.link)}</span>
    <div class="promo-dots">${items.map((_, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('')}</div></div>`;
}
let seenGiftIds = null; const alertQueue = []; let alertShowing = false; let lastAlertId = null;
function chime() {
  try {
    const ctx = chime.ctx || (chime.ctx = new (window.AudioContext || window.webkitAudioContext)());
    [880, 1174.66, 1567.98].forEach((freq, i) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.14 + 0.7);
      osc.connect(gain).connect(ctx.destination); osc.start(ctx.currentTime + i * 0.14); osc.stop(ctx.currentTime + i * 0.14 + 0.75);
    });
  } catch {}
}
function alertLabel(g) {
  if (g.platform === 'YouTube Jewels') return '💎 JEWELS';
  if (g.platform === 'YouTube Gift') return '🎁 GIFTED MEMBERSHIPS';
  if (g.platform === 'YouTube Membership') return '👑 NEW MEMBER';
  if ((g.platform || '').includes('Sticker')) return '✨ SUPER STICKER';
  if (g.platform === 'YouTube Super Chat') return '💛 SUPER CHAT';
  return '💛 NEW SUPPORTER';
}
function showNextAlert() {
  const el = document.querySelector('[data-hud="alerts"]');
  if (!el) return;
  const g = alertQueue.shift();
  if (!g) { alertShowing = false; el.innerHTML = '<div class="alert-card alert-hidden"></div>'; return; }
  alertShowing = true;
  const amount = g.platform === 'YouTube Gift' || g.platform === 'YouTube Membership'
    ? `${g.count || 1} 🎁 · ${money(g.cents)}` : money(g.cents);
  el.innerHTML = `<div class="alert-card"><label>${alertLabel(g)}</label><b>${esc(g.donor)}</b>
    <span class="alert-amt">${amount}</span>${g.note ? `<small>${esc(g.note)}</small>` : ''}
    <small class="alert-foot">Thank you for selling light ✨</small></div>`;
  if (new URLSearchParams(location.search).get('sound') !== '0') chime();
  setTimeout(showNextAlert, 6000);
}
function detectAlerts() {
  if (!document.querySelector('[data-hud="alerts"]')) return;
  const ids = new Set(live.gifts.map((g) => g.id));
  if (seenGiftIds === null) { seenGiftIds = ids; lastAlertId = live.alert?.id || null; return; }
  for (const g of live.gifts) if (!seenGiftIds.has(g.id)) alertQueue.push(g);
  seenGiftIds = ids;
  if (live.alert?.id && live.alert.id !== lastAlertId) {
    lastAlertId = live.alert.id;
    if (live.alert.cleared) { alertQueue.length = 0; alertShowing = false; const el = document.querySelector('[data-hud="alerts"]'); if (el) el.innerHTML = '<div class="alert-card alert-hidden"></div>'; }
    else alertQueue.push(live.alert);
  }
  if (alertQueue.length && !alertShowing) showNextAlert();
}
/* Control panel: adopt phone-remote / Streamer.bot changes + execute commands */
let lastHandledMusicCmd = localStorage.getItem('sellulight.lastMusicCmd') || '';
let lastHandledEndLive = localStorage.getItem('sellulight.lastEndLive') || '';
async function controlPoll() {
  if (!$('#quick-add')) return;
  const before = live._updatedAt;
  if (!(await pullLive())) return;
  if (live._updatedAt && live._updatedAt === before) return;
  renderAll();
  const cmd = live.musicCommand;
  if (cmd?.id && cmd.id !== lastHandledMusicCmd) {
    lastHandledMusicCmd = cmd.id; localStorage.setItem('sellulight.lastMusicCmd', cmd.id);
    if (cmd.action === 'play') { const s = music.songs.find((x) => x.id === cmd.songId) || music.songs.find((x) => x.active); if (s) playSong(s); }
    else if (cmd.action === 'pause') $('#music-pause')?.click();
    else if (cmd.action === 'next') nextSong();
  }
  const end = live.endLive;
  if (end?.id && end.id !== lastHandledEndLive && live.gifts.length) {
    lastHandledEndLive = end.id; localStorage.setItem('sellulight.lastEndLive', end.id);
    const title = end.title || 'Sell U Light Live'; const date = end.date || today();
    if (!backup.streams.some((s) => s.id === end.id)) {
      backup.streams.push({ id: end.id, title, date, gifts: live.gifts }); saveBackup();
      download(`${date} - ${safeName(title)}.md`, streamNote({ title, date, gifts: live.gifts }));
    }
    live = { ...live, gifts: [] }; saveLive({ force: true }); renderAll();
    toast('📱 End Live from phone remote — archived + board reset.');
  }
}
if ($('#quick-add')) setInterval(controlPoll, 5000);
/* Promo + chat CSS controls in the control panel */
$('#promo-trigger')?.addEventListener('click', () => {
  live.promo = { ...(live.promo || defaultPromo()), triggeredAt: new Date().toISOString(), index: ((live.promo?.index || 0) + 1) };
  saveLive(); toast('📣 Promo triggered on HUD.');
});
$('#promo-toggle')?.addEventListener('click', () => {
  live.promo = { ...(live.promo || defaultPromo()), enabled: !live.promo?.enabled };
  saveLive(); toast(live.promo.enabled ? '📣 Auto-promo rotator ON.' : 'Auto-promo rotator OFF.');
});
$('#copy-chat-css')?.addEventListener('click', async () => {
  const css = $('#chat-css')?.value || '';
  try { await navigator.clipboard.writeText(css); toast('Dark/gold chat CSS copied 📋'); } catch { $('#chat-css')?.select(); }
});
if ('serviceWorker' in navigator && ($('#quick-add') || document.body.dataset.widget === 'remote')) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

/* ---------- Live-show release: topic / vote / spotlight / clips ---------- */
function topicHTML() {
  const topic = live.topic || defaultTopic();
  if (!topic.visible || !topic.headline) return '<div class="topic-card topic-hidden"></div>';
  return `<div class="topic-card"><span class="topic-badge">LIVE TOPIC</span><div class="topic-text">
    <b>${esc(topic.headline)}</b>${topic.subtitle ? `<small>${esc(topic.subtitle)}</small>` : ''}</div><span class="topic-313">313</span></div>`;
}
function voteHTML() {
  const v = { ...defaultVote(), ...(live.vote || {}) };
  if (!v.visible) return '<div class="vote-card vote-hidden"></div>';
  const totalVotes = v.aCount + v.bCount;
  const aPct = totalVotes ? Math.round(v.aCount / totalVotes * 100) : 50;
  return `<div class="vote-card"><label>${esc(v.prompt)}${v.running ? '' : ' · PAUSED'}</label>
    <div class="vote-bar"><div class="vote-a" style="width:${aPct}%"></div><div class="vote-b" style="width:${100 - aPct}%"></div></div>
    <div class="vote-sides"><span><b>${esc(v.aLabel)}</b> ${esc(v.aKeyword)} · ${v.aCount} · ${aPct}%</span>
    <span>${100 - aPct}% · ${v.bCount} · ${esc(v.bKeyword)} <b>${esc(v.bLabel)}</b></span></div></div>`;
}
function spotlightGift() {
  const sp = { ...defaultSpotlight(), ...(live.spotlight || {}) };
  if (sp.pinned) return { gift: sp.pinned, manual: true };
  if (!sp.auto) return null;
  const paid = live.gifts.filter((g) => g.platform === 'YouTube Super Chat' && g.cents > 0);
  const latest = paid[paid.length - 1];
  if (!latest) return null;
  const at = Date.parse(latest.createdAt || '');
  if (sp.clearedAt && at && at <= Date.parse(sp.clearedAt)) return null;
  if (at && Date.now() - at > (sp.durationSec || 20) * 1000) return null;
  return { gift: latest, manual: false };
}
function spotlightHTML() {
  const found = spotlightGift();
  if (!found) return '<div class="spot-card spot-hidden"></div>';
  const g = found.gift;
  return `<div class="spot-card"><div class="spot-head"><label>📌 SUPER CHAT SPOTLIGHT</label><span class="spot-amt">${money(g.cents)}</span></div>
    <b>${esc(g.donor)}</b><small class="spot-platform">${esc(g.platform)}</small>
    ${g.note ? `<p>${esc(g.note)}</p>` : ''}</div>`;
}
function fmtElapsed(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  return [s / 3600, (s % 3600) / 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
}
function streamElapsedSec() {
  const started = Date.parse(live.streamTimer?.startedAt || '');
  return started ? Math.max(0, Math.round((Date.now() - started) / 1000)) : 0;
}
function renderShowControls() {
  if (!$('#quick-add')) return;
  const topic = live.topic || defaultTopic(); const v = { ...defaultVote(), ...(live.vote || {}) };
  const set = (sel, val) => { const el = $(sel); if (el && document.activeElement !== el) el.value = val ?? ''; };
  set('#topic-headline', topic.headline); set('#topic-subtitle', topic.subtitle);
  set('#vote-prompt', v.prompt); set('#vote-a-label', v.aLabel); set('#vote-b-label', v.bLabel);
  set('#vote-a-keyword', v.aKeyword); set('#vote-b-keyword', v.bKeyword);
  const tq = $('#topic-queue');
  if (tq) tq.innerHTML = (topic.queue || []).map((q) =>
    `<button class="mini" data-topic-live="${q.id}">▶ ${esc(q.headline)}</button><button class="mini" data-topic-del="${q.id}">✕</button>`).join(' ') || '<small>No queued topics yet.</small>';
  const vs = $('#vote-status'); if (vs) vs.textContent = `${v.aLabel} ${v.aCount} — ${v.bCount} ${v.bLabel} · ${v.running ? 'running' : 'paused'} · ${v.visible ? 'visible' : 'hidden'}`;
  const ss = $('#spotlight-status');
  if (ss) { const f = spotlightGift(); ss.textContent = f ? `Spotlight: ${f.gift.donor} (${f.manual ? 'pinned' : 'auto'})` : 'Spotlight: none'; }
  const sa = $('#spotlight-auto'); if (sa) sa.textContent = 'Auto-spotlight: ' + ((live.spotlight?.auto !== false) ? 'ON' : 'OFF');
  const tt = $('#topic-toggle'); if (tt) tt.textContent = topic.visible ? 'Hide topic' : 'Show topic';
  const cl = $('#clip-list');
  if (cl) cl.innerHTML = (live.clips || []).slice(-8).reverse().map((c) =>
    `<li><b>${fmtElapsed(c.elapsedSec)}</b> ${esc(c.tag)} <small>${esc(c.note || '')}</small></li>`).join('') || '<li class="empty">No clips marked yet.</li>';
  const timer = $('#stream-timer');
  if (timer) timer.textContent = live.streamTimer?.startedAt ? `⏱️ ${fmtElapsed(streamElapsedSec())}` : '⏱️ timer not started';
}
function saveShow() { saveLive(); renderHud(); }
document.addEventListener('click', (e) => {
  const d = e.target.dataset || {};
  if (d.pin) {
    const g = live.gifts.find((x) => x.id === d.pin); if (!g) return;
    live.spotlight = { ...defaultSpotlight(), ...(live.spotlight || {}), pinned: { id: g.id, donor: g.donor, platform: g.platform, cents: g.cents, note: g.note || '' } };
    saveShow(); toast(`📌 Spotlight pinned: ${g.donor}`);
  }
  if (d.topicLive) {
    const q = (live.topic?.queue || []).find((x) => x.id === d.topicLive); if (!q) return;
    live.topic = { ...live.topic, headline: q.headline, subtitle: q.subtitle, visible: true }; saveShow();
  }
  if (d.topicDel) { live.topic = { ...live.topic, queue: (live.topic.queue || []).filter((x) => x.id !== d.topicDel) }; saveShow(); }
  if (d.clipTag !== undefined && $('#quick-add')) markClip(d.clipTag);
});
function markClip(tag) {
  const note = $('#clip-note')?.value.trim() || '';
  live.clips = [...(live.clips || []), { id: uid(), at: new Date().toISOString(), elapsedSec: streamElapsedSec(), tag, note }];
  if ($('#clip-note')) $('#clip-note').value = '';
  saveShow(); toast(`🎬 Clip marked ${fmtElapsed(streamElapsedSec())} · ${tag}`);
}
$('#topic-apply')?.addEventListener('click', () => {
  live.topic = { ...(live.topic || defaultTopic()), headline: $('#topic-headline').value.trim(), subtitle: $('#topic-subtitle').value.trim(), visible: true };
  saveShow(); toast('📰 Topic live.');
});
$('#topic-toggle')?.addEventListener('click', () => {
  live.topic = { ...(live.topic || defaultTopic()), headline: $('#topic-headline').value.trim(), subtitle: $('#topic-subtitle').value.trim(), visible: !live.topic?.visible };
  saveShow();
});
$('#topic-queue-add')?.addEventListener('click', () => {
  const headline = $('#topic-headline').value.trim(); if (!headline) { toast('Type a headline first.'); return; }
  live.topic = { ...(live.topic || defaultTopic()), queue: [...(live.topic?.queue || []), { id: uid(), headline, subtitle: $('#topic-subtitle').value.trim() }] };
  saveShow(); toast('Topic queued.');
});
function readVoteForm() {
  live.vote = { ...defaultVote(), ...(live.vote || {}),
    prompt: $('#vote-prompt').value.trim() || 'TRUTH OR CAP?',
    aLabel: $('#vote-a-label').value.trim() || 'LIGHT', bLabel: $('#vote-b-label').value.trim() || 'CAP',
    aKeyword: $('#vote-a-keyword').value.trim() || '!light', bKeyword: $('#vote-b-keyword').value.trim() || '!cap' };
}
$('#vote-apply')?.addEventListener('click', () => { readVoteForm(); live.vote.visible = true; saveShow(); toast('🗳️ Vote bar updated.'); });
$('#vote-start')?.addEventListener('click', () => { readVoteForm(); live.vote.running = !live.vote.running; live.vote.visible = true; saveShow(); });
$('#vote-reset')?.addEventListener('click', () => { live.vote = { ...defaultVote(), ...(live.vote || {}), aCount: 0, bCount: 0 }; saveShow(); toast('Vote counts reset.'); });
$('#vote-toggle')?.addEventListener('click', () => { live.vote = { ...defaultVote(), ...(live.vote || {}), visible: live.vote?.visible === false }; saveShow(); });
$('#vote-test-a')?.addEventListener('click', () => { live.vote = { ...defaultVote(), ...(live.vote || {}), aCount: (live.vote?.aCount || 0) + 1 }; saveShow(); });
$('#vote-test-b')?.addEventListener('click', () => { live.vote = { ...defaultVote(), ...(live.vote || {}), bCount: (live.vote?.bCount || 0) + 1 }; saveShow(); });
$('#spotlight-clear')?.addEventListener('click', () => {
  live.spotlight = { ...defaultSpotlight(), ...(live.spotlight || {}), pinned: null, clearedAt: new Date().toISOString() };
  saveShow(); toast('Spotlight cleared.');
});
$('#spotlight-auto')?.addEventListener('click', () => {
  live.spotlight = { ...defaultSpotlight(), ...(live.spotlight || {}), auto: live.spotlight?.auto === false };
  saveShow();
});
$('#spotlight-duration')?.addEventListener('change', (e) => {
  live.spotlight = { ...defaultSpotlight(), ...(live.spotlight || {}), durationSec: Math.max(5, parseInt(e.target.value || '20', 10) || 20) };
  saveShow();
});
$('#mark-clip')?.addEventListener('click', () => markClip($('#clip-tag')?.value || 'Heater'));
$('#timer-start')?.addEventListener('click', () => { live.streamTimer = { startedAt: new Date().toISOString() }; saveShow(); toast('⏱️ Stream timer started.'); });
$('#timer-reset')?.addEventListener('click', () => { live.streamTimer = { startedAt: '' }; saveShow(); });
$('#clips-download')?.addEventListener('click', () => {
  window.open('/api/clips.md?room=' + encodeURIComponent(roomCode()), '_blank');
});
setInterval(() => { if ($('#quick-add')) renderShowControls(); }, 1000);
renderAll();
initSync();
