---
title: Sell U Light Podcast — Live Donor Leaderboard
type: project
show: Sell U Light Podcast
tags:
  - sell-u-light
  - leaderboard
  - obsidian
---

# sellulight-podcast
Official hub for SellULight Podcast – Episode ideas, feedback, discussions & more

## Sell U Light Podcast — Live Donor Leaderboard

Dark/gold, broadcast-ready donor leaderboard for the [[Sell U Light Podcast]], built free-tier on GitHub + Cloudflare Pages. **The Obsidian vault is the central hub and single source of truth** — every log, backup, draft and output exports as Obsidian-compatible Markdown (YAML frontmatter + wikilinks) into `obsidian/Sell U Light Podcast/`.

## Features
- **Live leaderboard** — fast manual quick-add (YouTube Super Chat / Gift / Membership, Cash App `$SELLYOULIGHT`, Venmo `@mindchaosbrew`, Other), ranked top supporters, running total, recent gifts, edit/delete. Survives refresh.
- **OBS overlay** — `overlay.html` as a browser source; large type, no admin controls, auto-updates.
- **End Live & Reset Leaderboard** — archives the stream into the permanent backup, downloads its Obsidian `.md` log, resets only the live board.
- **Week-over-week backup tracker** — never resets; current/past weeks, week totals, week-over-week comparison.
- **YouTube Community thank-you generator** — ready-to-copy post per week, editable draft saved with the week.
- **Obsidian export** — one-click `.md` per stream/week/thank-you post, plus a week bundle `.zip` laid out as `Streams/`, `Weeks/`, `Thank-You Posts/`, `Donors/`.

## Run / deploy
Static site, no build step: `index.html`, `overlay.html`, `styles.css`, `app.js`, plus `_worker.js` (Cloudflare Pages advanced mode) for live OBS sync via a free KV namespace (`LIVE_KV`). No PIN prompt: the control panel generates a private sync code and bakes it into the OBS links it shows you.

## OBS HUD suite (1920×1080, dark/gold Detroit 313 — "The light is the standard")
- `/hud?room=<sync-code>` — unified full-screen HUD: top-left donor/gifter, bottom-left Suno Now Playing, bottom-right Gold Studio Mic Light Meter, top-right tagline.
- `/donor`, `/now-playing`, `/mic` (same `?room=` code) — individual widgets to place separately in OBS.
- `/overlay` — full leaderboard.
- Music/Suno catalog, tonight's rotation, live player, and Obsidian exports under `obsidian/Sell U Light Podcast/Music/` live in the control panel's Music tab.
- Super Chat goal is configurable in the control panel; the mic meter resets on End Live & Reset while the week backup is preserved.
Deploy the repo root to Cloudflare Pages (free `*.pages.dev` URL). Do not attach `sellulightpodcast.com` or change its DNS.

## Data
Live and backup data are stored separately in the browser (`localStorage`); the backup is never cleared by End Live. Use **Export backup JSON** in the Week Backup tab to move data between devices, and keep the exported Obsidian Markdown in the vault (Git-synced) as the permanent record.
