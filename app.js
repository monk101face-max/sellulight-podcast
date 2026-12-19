/* Sell U Light Podcast — Live Donor Leaderboard
   Obsidian vault is the central hub / single source of truth.
   Live state and the permanent week-over-week backup are stored separately:
   resetting the live board NEVER touches the backup. */
'use strict';
const LIVE_KEY = 'sellulight.live.v1';
const BACKUP_KEY = 'sellulight.backup.v1'; // never reset by End Live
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
function loadLive() { try { return JSON.parse(localStorage.getItem(LIVE_KEY)) || { gifts: [] }; } catch { return { gifts: [] }; } }
function saveLive() { localStorage.setItem(LIVE_KEY, JSON.stringify(live)); }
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
    (editable ? `<button class="mini" data-edit="${g.id}">Edit</button><button class="mini" data-del="${g.id}">Delete</button>` : '') + `</li>`).join('');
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
function renderAll() { renderLive(); renderBackup(); renderOverlay(); }

/* ---------- wiring ---------- */
document.querySelectorAll('.nav[data-view]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('.nav[data-view]').forEach((x) => x.classList.toggle('active', x === b));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + b.dataset.view));
}));
const form = $('#quick-add');
if (form) form.addEventListener('submit', (e) => {
  e.preventDefault();
  const donor = $('#f-donor').value.trim(); const cents = Math.round(parseFloat($('#f-amount').value || '0') * 100);
  if (!donor || !(cents > 0)) { toast('Add a donor and an amount first.'); return; }
  const editId = $('#f-edit-id').value;
  const gift = { id: editId || uid(), donor, platform: $('#f-platform').value, cents, note: $('#f-note').value.trim(), createdAt: new Date().toISOString() };
  if (editId) live.gifts = live.gifts.map((g) => (g.id === editId ? { ...g, ...gift, createdAt: g.createdAt } : g));
  else live.gifts.push(gift);
  saveLive(); form.reset(); $('#f-edit-id').value = ''; $('#add-btn').textContent = 'Add to leaderboard';
  renderAll(); toast(`💛 ${donor} added — ${money(cents)}`); $('#f-donor').focus();
});
document.addEventListener('click', (e) => {
  const del = e.target.dataset?.del, edit = e.target.dataset?.edit;
  if (del) { live.gifts = live.gifts.filter((g) => g.id !== del); saveLive(); renderAll(); }
  if (edit) { const g = live.gifts.find((x) => x.id === edit); if (!g) return;
    $('#f-donor').value = g.donor; $('#f-platform').value = g.platform; $('#f-amount').value = (g.cents / 100).toFixed(2);
    $('#f-note').value = g.note || ''; $('#f-edit-id').value = g.id; $('#add-btn').textContent = 'Save changes'; $('#f-donor').focus(); }
  const ws = weeks();
  if (e.target.dataset?.weekMd) { const w = ws.find((x) => x.week === e.target.dataset.weekMd); download(`${w.week} Sell U Light Week.md`, weekNote(w)); }
  if (e.target.dataset?.weekZip) { const w = ws.find((x) => x.week === e.target.dataset.weekZip); downloadWeekBundle(w); toast('Obsidian bundle downloading 📦'); }
  if (e.target.dataset?.weekThanks) { $('#thanks-week').value = e.target.dataset.weekThanks;
    document.querySelector('[data-view="thanks"]').click(); $('#gen-thanks').click(); }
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
  live = { gifts: [] }; saveLive();                          // reset ONLY the live board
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
window.addEventListener('storage', renderAll);
if ($('#ov-board')) setInterval(renderOverlay, 2000);
renderAll();
