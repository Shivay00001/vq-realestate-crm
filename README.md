# PropDesk — Real Estate CRM

Built by [VisionQuantech](https://visionquantech.com) — AI agents, apps & tools for small businesses.

A simple, offline-first Real Estate CRM for solo agents and small teams — modeled on
**Follow Up Boss**: speed-to-lead discipline, source-tagged lead capture, a visual deal
pipeline, site-visit scheduling and stage-based follow-up sequences.

**Stack:** single-page web app (HTML/CSS/JS). **Zero backend, zero cost** —
all data lives in the browser's `localStorage`. Runs fully offline.

## Run it

```bash
cd ~/workspace/biz-software/realestate-crm
python3 -m http.server 8080
# open http://localhost:8080
```

No build step, no dependencies, no sign-up.

## Features

| # | Feature | Where |
|---|---------|-------|
| 1 | **Property listings** — title, price (₹), BHK, sqft, location, type, photo (compressed locally), status: Available/Sold/Rented/Off-market | Properties |
| 2 | **Lead capture** — manual add + embeddable website form (`lead-form-snippet.html`) with source tagging and optional webhook POST | Leads / Settings |
| 3 | **Lead source tagging** — 99acres, MagicBricks, Housing.com, NoBroker, ads, walk-in, referral… | Leads / Reports |
| 4 | **Speed-to-lead bucket** — new leads sorted oldest-first with live age badges (green → amber → red); **Untouched 24h+** alert list | Dashboard |
| 5 | **Contact timeline** — unified chronological feed: calls, WhatsApp, emails, notes, visits, stage moves, property links | Lead drawer (click any lead) |
| 6 | **Deal pipeline kanban** — New → Contacted → Site Visit Scheduled → Site Visit Done → Negotiation → Closed / Lost; drag-drop cards show property, value, days-in-stage | Pipeline |
| 7 | **Site-visit scheduler** — book visits tied to lead + property; today/upcoming/past filters; Done/No-show can auto-advance the deal | Site Visits |
| 8 | **Stage follow-up sequences** — editable per-stage task recipes (e.g. Day 0: call, Day 1: WhatsApp photos) that auto-generate when a deal enters the stage | Settings |
| 9 | **Daily follow-up to-do** — overdue (red) + due-today (amber) tasks across all leads | Dashboard / Follow-ups |
| 10 | **Round-robin assignment** — new leads auto-assigned across agents; per-agent performance report | Settings / Reports |

## Data model (localStorage key `vq_propdesk_v1`)

`agents · leads · properties · deals · events · visits · tasks · sequences · sources · roundRobin · webhookUrl`

- Moving a deal between stages logs a timeline event, cancels pending auto-tasks from the old stage, and generates the new stage's sequence. Moving to **Closed/Lost** clears pending auto follow-ups.
- Scheduling a visit auto-advances a `new`/`contacted` deal to **Site Visit Scheduled**; marking it **Done** moves it to **Site Visit Done**.
- **Backup:** Settings → Export/Import JSON. Demo data available from Settings.

## Files

- `index.html` — app shell
- `styles.css` — all styling
- `app.js` — data layer + UI (~1,600 lines); pure data functions are `module.exports`-ed for Node testing
- `lead-form-snippet.html` — embeddable website lead form: copy-paste snippet + live demo + webhook docs
- `README.md` — this file

Built by VisionQuantech · 2026-10-07