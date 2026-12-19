---
name: unframed-events
description: >-
  Discovers, verifies with Obscura, and syncs high-signal VIP, penthouse,
  private-club, yacht, and 5-star hotel events for the next 90 days across
  tracked B2B markets (London, Manchester, Dubai, Riyadh, Jeddah, Tbilisi).
  Use on /unframed-events to run structured searches and refresh CRM events.
argument-hint: "[--months 3] [--cities london,dubai,riyadh,jeddah,manchester,tbilisi] [--vip | --all] [--sync-prod]"
---

# Unframed Events

Repeatable 90-day VIP event radar and Convex CRM sync. Prioritizes high-density rooms over giant booth halls: penthouse evening mixers, rooftop private members clubs, 5-star hotel roundtables, luxury yacht receptions, black-tie galas, and private executive dinners.

## Defaults

- **Rolling window:** today through the next 3 months (90 days, including the remainder of the current month). Override with `--months <n>` when asked for a wider horizon.
- **Target markets:** loaded live from the CRM `eventLocations` table (default set: `gb:london`, `gb:manchester`, `ae:dubai`, `sa:riyadh`, `sa:jeddah`, `ge:tbilisi`).
- **Buyer ICP:** founders, MDs, COOs, CHROs, People Directors, Talent Acquisition leads, CFOs, Finance Directors, PE operating partners, and family office holdings managing operating businesses.

## Step 1: Preflight and live markets

Confirm Obscura is ready and pull active markets before searching:

```bash
node ~/.claude/skills/obscura/scripts/obscura-run.mjs check
node ~/.claude/skills/unframed-events/scripts/unframed-events.mjs locations
```

Set `CONVEX_SELF_HOSTED_URL` and `CONVEX_SELF_HOSTED_ADMIN_KEY` (or optional `CRUSH_DEPLOY_SERVER` + `CRUSH_ADMIN_KEY_PATH`) in your environment before syncing to Convex.

## Step 2: Run two-layer structured discovery

Always run **both** layers so you catch recurring luxury operators and brand-new pop-up dinners, yachts, and hotel roundtables in the next 90 days.

### Layer A: Crawl proven VIP and luxury hotel portals via Obscura

```bash
node ~/.claude/skills/unframed-events/scripts/unframed-events.mjs crawl \
  --cities london,dubai,riyadh,jeddah,manchester,tbilisi \
  --concurrency 5 \
  --out /tmp/unframed-events-crawl.json
```

### Layer B: Fresh targeted searches for the active 90-day window

Run focused web searches substituting the exact active months:

1. **London Mayfair, private clubs & rooftops:**
   `London (<MONTHS>) ("12 Hay Hill" OR "Eight Members Club" OR "Home House" OR "The Twenty Two" OR "InterContinental Park Lane" OR "Claridge" OR "Savoy" OR "The Shard" OR "Mayfair") ("private dinner" OR "roundtable" OR "penthouse" OR "rooftop" OR "VIP") founders OR investors OR CFO OR HR`
2. **Dubai 5-star hotels, DIFC & luxury yachts:**
   `Dubai (<MONTHS>) ("Four Seasons" OR "Ritz-Carlton" OR "Palace Downtown" OR "Mandarin Oriental" OR "DIFC" OR "yacht" OR "penthouse" OR "rooftop") ("private dinner" OR "investors dinner" OR "family office" OR "founders" OR "CFO" OR "HR")`
3. **Riyadh & Jeddah 5-star hotel rooms:**
   `("Riyadh" OR "Jeddah") (<MONTHS>) ("Four Seasons" OR "Fairmont" OR "Ritz-Carlton" OR "Bab Samhan" OR "ZUMA" OR "Movenpick" OR "Hyatt Regency" OR "Shangri-La") ("roundtable" OR "executive dinner" OR "VIP" OR "summit") HR OR CFO OR founders OR tech`
4. **Manchester & Tbilisi executive rooms:**
   `("Manchester" OR "Tbilisi") (<MONTHS>) ("Lowry Hotel" OR "Midland Hotel" OR "Kimpton" OR "Edwardian" OR "pro-manchester" OR "Stamba" OR "Rooms Hotel") ("executive dinner" OR "lunch" OR "gala" OR "roundtable" OR "VIP") business OR finance OR HR OR founders`

Live-verify every promising new URL from Layer B through `obscura-run.mjs batch ... --events`.

## Step 3: Extract unique direct RSVP URLs and ground every fact

CRM ingestion deduplicates by `canonicalUrl`. Never assign a shared directory page URL to multiple events.

- Pull direct event detail links from directory pages using `~/.local/bin/obscura --stealth fetch --dump links "<directory-url>"`.
- Verify every date, start time, hotel or club name, and ticket tier directly on rendered pages.
- Drop stale past-year pages, parked domains, and 404s. If a portal hits a CAPTCHA or virtual queue, skip it honestly and note it in audit notes. Never bypass anti-bot challenges.

## Step 4: Upsert into CRM production and verify enrichment

Only write to production when the user asks to update prod records or passes `--sync-prod`. Always dry-run first:

```bash
node ~/.claude/skills/unframed-events/scripts/unframed-events.mjs upsert /tmp/unframed-vip-events.json --dry-run
node ~/.claude/skills/unframed-events/scripts/unframed-events.mjs upsert /tmp/unframed-vip-events.json
node ~/.claude/skills/unframed-events/scripts/unframed-events.mjs status
```

Use `accessType: "exclusive"` for invite-only dinners, private clubs, luxury yachts, and closed 5-star hotel roundtables; use `"open"` for public ticketed mixers and expos.

## Step 5: Deliver the interactive VIP report

Write a standalone interactive HTML guide (filterable by Month, City, Vibe, product fit, and Evening-only toggle, with one-click JSON copy and CSV export) and open it right away with `open '<absolute-path>'`.

## Verification rules

- Never fabricate dates, venues, or ticket tiers; every fact must come from a live Obscura render.
- Never print or log `CONVEX_SELF_HOSTED_ADMIN_KEY`.
- Keep all copy plain, concise, and free of em dashes, en dashes, and hype words.
