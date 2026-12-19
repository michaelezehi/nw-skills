---
name: obscura
description: >-
  Runs stealth headless web discovery and structured extraction through the
  Obscura CLI or bridge across JS-rendered sites, event directories, pricing
  pages, and competitor catalogs. Use on /obscura, or when asked to crawl,
  verify, and shortlist live web opportunities such as conferences and events.
argument-hint: "<task or URLs> [--events | --batch | --html]"
---

# Obscura

Stealth headless browser runner for live web discovery, verification, and structured extraction. Reads JS-rendered SPAs, conference pages, directories, pricing pages, and JSON-LD metadata using local `obscura` (`~/.local/bin/obscura`, v0.2.9+) with optional remote `OBSCURA_BRIDGE_URL` fallback.

## When to use

- Discovering and verifying upcoming conferences, trade shows, or meetups (dates, venues, pricing, ticket links, target audience fit).
- Crawling JS-rendered company sites, pricing pages, speaker lists, exhibitor catalogs, or product directories where plain HTTP fetch returns empty shells or WAF challenges.
- Batch-verifying 3 to 20 candidate URLs in parallel and returning a scored table, JSON dataset, or visual HTML shortlist.

Do not use for authenticated social-network scraping or bypassing CAPTCHAs, login walls, or paywalls. If a target site is gated by a CAPTCHA or login wall, report it clearly and skip that URL.

## Quick preflight

Confirm Obscura is available before batch runs:

```bash
node ~/.claude/skills/obscura/scripts/obscura-run.mjs check
```

If local `obscura` is missing and no remote `OBSCURA_BRIDGE_URL` + `OBSCURA_BRIDGE_SECRET` env is set, tell the user and stop rather than fabricating page contents.

## Standard workflow

### 1. Scope the target

Extract from the user prompt (and current repo context if relevant):

- **Goal:** event discovery, competitor scan, pricing benchmark, or site audit.
- **Geography and window:** cities, countries, and date range (for example Q1 to Q4 of the upcoming year).
- **Buyer / ICP fit:** who the team sells to or wants to meet, plus what makes an item high value.

If the current workspace already defines active locations or event schemas (such as a CRM `eventLocations` table or product docs), read them first so the shortlist matches real markets automatically.

### 2. Discover candidate URLs

Use web search to gather 10 to 25 primary official URLs (official conference domains, Luma/Eventbrite/Meetup pages, organizer calendars). Prefer official event websites over third-party aggregator listicles.

### 3. Verify live with Obscura in parallel

Batch-fetch every candidate URL through `obscura-run.mjs` so every date, venue, price, and URL is grounded on the live rendered page:

```bash
# Single page (markdown or HTML + JSON-LD Event extraction)
node ~/.claude/skills/obscura/scripts/obscura-run.mjs fetch "https://example.com/event" --events

# Parallel batch (up to 4 concurrent renders, extracts title, text excerpt, and JSON-LD Event blocks)
node ~/.claude/skills/obscura/scripts/obscura-run.mjs batch \
  "https://event-one.com" \
  "https://event-two.com" \
  --concurrency 4 --events --max-chars 8000
```

Flags:

- `--events`: fetches rendered HTML and parses `application/ld+json` `Event` objects (`startDate`, `endDate`, `venueName`, `city`, `country`, `organizer`, `price`, `url`) alongside visible page text.
- `--dump markdown|text|html|links`: output mode for non-event fetches (default `markdown`).
- `--concurrency <1..8>`: parallel workers for `batch` (default `4`).
- `--timeout <ms>`: per-URL timeout (default `25000`).
- `--max-chars <n>`: excerpt length per URL (default `6000`).

### 4. Filter, score, and ground every claim

Drop any item that fails verification (404, past year dates only, TBA with no confirmed year, junk aggregator). For each verified item, keep only facts observed in the Obscura output:

- **Dates and city/venue:** exact dates from the live page (mark "Dates TBA" explicitly if the organizer has not published exact days yet).
- **Fit score (1 to 10):** score against the team's ICP, decision-maker density, geography, and ROI (free/low-cost vs flagship booth/pass).
- **Why attend:** one concrete line naming the exact buyer roles present and the conversation angle.
- **Official RSVP / ticket URL:** direct clickable link verified live.

### 5. Deliver the output

- For short lookups (1 to 5 URLs), reply directly with a clean markdown table and source links.
- For discovery runs (6+ events, multi-city calendars, or when `--html` is requested), write a standalone interactive HTML report (filterable by city, quarter, and tier, with direct RSVP links and copyable JSON for CRM import) and open it with `open '<absolute-path>'`.
- If the user is inside a CRM repo with an events table (such as `convex/events.ts`), offer to import shortlisted events cleanly via the app's existing mutation rather than mutating production silently.

## Verification rules

- Never guess dates, ticket prices, or venues from memory or search snippets alone; confirm on the live page rendered by Obscura.
- Record the exact fetch count, succeeded count, and wall-clock time in your summary.
- Keep all copy plain, concise, and free of em dashes or en dashes.
