#!/usr/bin/env node
/**
 * Zero-dependency CLI for the /unframed-events skill.
 * Discovers high-signal VIP, penthouse, private-club, yacht, and 5-star hotel
 * events via /obscura and upserts live-verified records directly into Crush CRM
 * production Convex (`eventDiscovery:upsertDiscoveredEvents`), automatically
 * triggering Unframed ICP scoring and brief synthesis.
 *
 * Usage:
 *   node unframed-events.mjs locations
 *   node unframed-events.mjs crawl [--cities london,dubai,riyadh,jeddah,manchester,tbilisi] [--mode vip|all] [--out <file.json>]
 *   node unframed-events.mjs upsert <events.json> [--dry-run]
 *   node unframed-events.mjs status
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CONVEX_URL = (process.env.CONVEX_SELF_HOSTED_URL || "").replace(/\/+$/, "");
const DEPLOY_SERVER = process.env.CRUSH_DEPLOY_SERVER || "";
const ADMIN_KEY_PATH = process.env.CRUSH_ADMIN_KEY_PATH || "";
const OBSCURA_RUNNER = path.join(os.homedir(), ".claude", "skills", "obscura", "scripts", "obscura-run.mjs");

const DEFAULT_LOCATIONS = {
  "gb:london": { locationKey: "gb:london", city: "London", countryCode: "GB", ianaTimezone: "Europe/London", lumaSlug: "london" },
  "gb:manchester": { locationKey: "gb:manchester", city: "Manchester", countryCode: "GB", ianaTimezone: "Europe/London" },
  "ae:dubai": { locationKey: "ae:dubai", city: "Dubai", countryCode: "AE", ianaTimezone: "Asia/Dubai", lumaSlug: "dubai" },
  "sa:riyadh": { locationKey: "sa:riyadh", city: "Riyadh", countryCode: "SA", ianaTimezone: "Asia/Riyadh" },
  "sa:jeddah": { locationKey: "sa:jeddah", city: "Jeddah", countryCode: "SA", ianaTimezone: "Asia/Riyadh" },
  "ge:tbilisi": { locationKey: "ge:tbilisi", city: "Tbilisi", countryCode: "GE", ianaTimezone: "Asia/Tbilisi", lumaSlug: "tbilisi" },
};

const CITY_VIP_PORTALS = {
  london: [
    "https://www.executiveroundtables.co.uk/events/",
    "https://circleofleaders.co.uk/",
    "https://caplink-group.com/",
    "https://www.peoplealliance.com/events",
    "https://www.hrinsightforum.com/roundtables",
    "https://startupvalley.club/london/",
    "https://www.eventbrite.co.uk/d/united-kingdom--london/mayfair-networking/",
    "https://www.eventbrite.co.uk/d/united-kingdom--london/penthouse-networking/",
    "https://lu.ma/london",
  ],
  dubai: [
    "https://worldfamilyofficeforum.com/",
    "https://familyofficesummit.ae/",
    "https://www.prestelandpartner.com/",
    "https://ypclub.com/",
    "https://dubai.stepconference.com/",
    "https://startupvalley.club/dubai/",
    "https://www.eventbrite.com/d/united-arab-emirates--dubai/yacht-networking/",
    "https://www.eventbrite.com/d/united-arab-emirates--dubai/executive-dinner/",
    "https://www.eventbrite.com/d/united-arab-emirates--dubai/investors-dinner/",
    "https://www.eventbrite.com/d/united-arab-emirates--dubai/rooftop-networking/",
    "https://lu.ma/dubai",
  ],
  riyadh: [
    "https://riyadhtechweek.com/events/",
    "https://riyadhtechweek.com/events/?page=2",
    "https://riyadhtechweek.com/events/?page=3",
    "https://ksa.hrleadersconference.com/",
    "https://www.cfostratech.com/",
    "https://www.prestelandpartner.com/",
  ],
  jeddah: [
    "https://jeddahfintechweek.com/",
    "https://riyadhtechweek.com/events/",
    "https://riyadhtechweek.com/events/?page=2",
  ],
  manchester: [
    "https://hrsummits.co.uk/",
    "https://www.pro-manchester.co.uk/events/",
    "https://www.eventbrite.co.uk/d/united-kingdom--manchester/business-networking/",
    "https://www.northwestfamilybusinessawards.co.uk/",
  ],
  tbilisi: [
    "https://lu.ma/tbilisi",
    "https://gtwt.ge/",
    "https://touch.ge/",
  ],
};

let cachedAdminKey = null;
function getAdminKey() {
  if (cachedAdminKey) return cachedAdminKey;
  if (process.env.CONVEX_SELF_HOSTED_ADMIN_KEY?.trim()) {
    cachedAdminKey = process.env.CONVEX_SELF_HOSTED_ADMIN_KEY.trim();
    return cachedAdminKey;
  }
  const key = execFileSync(
    "ssh",
    ["-o", "BatchMode=yes", "-o", "ConnectTimeout=15", DEPLOY_SERVER, `tr -d '\\n' < ${ADMIN_KEY_PATH}`],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  ).trim();
  if (!key) throw new Error("Unable to resolve Convex self-hosted admin key.");
  cachedAdminKey = key;
  return key;
}

async function convexCall(kind, fnPath, args) {
  const key = getAdminKey();
  const res = await fetch(`${CONVEX_URL}/api/${kind}`, {
    method: "POST",
    headers: {
      Authorization: `Convex ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ path: fnPath, args, format: "json" }),
  });
  const data = await res.json();
  if (!res.ok || data.status !== "success") {
    throw new Error(`Convex ${fnPath} failed: ${data.errorMessage || data.message || res.status}`);
  }
  return data.value;
}

function getTimezoneOffsetMs(utcMs, ianaTimezone) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: ianaTimezone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = Object.fromEntries(dtf.formatToParts(new Date(utcMs)).map((p) => [p.type, p.value]));
  const hour = parts.hour === "24" ? 0 : Number(parts.hour);
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    hour,
    Number(parts.minute),
    Number(parts.second)
  );
  return asUtc - utcMs;
}

function localDateTimeToUtcMs(localDate, localStartTime, ianaTimezone) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(localDate || "").trim());
  if (!m) throw new Error(`Invalid localDate: ${localDate}`);
  const [, y, mo, d] = m.map(Number);
  let hh = 9;
  let mm = 0;
  if (localStartTime) {
    const tm = /^(\d{1,2}):(\d{2})$/.exec(String(localStartTime).trim());
    if (!tm) throw new Error(`Invalid localStartTime: ${localStartTime}`);
    hh = Number(tm[1]);
    mm = Number(tm[2]);
  }
  const naiveUtc = Date.UTC(y, mo - 1, d, hh, mm, 0);
  const off1 = getTimezoneOffsetMs(naiveUtc, ianaTimezone);
  const guess = naiveUtc - off1;
  const off2 = getTimezoneOffsetMs(guess, ianaTimezone);
  return naiveUtc - off2;
}

async function cmdLocations() {
  const results = [];
  for (const key of Object.keys(DEFAULT_LOCATIONS)) {
    const res = await convexCall("query", "eventDiscovery:loadDiscoveryJobContext", { locationKey: key });
    if (res?.target) results.push(res.target);
  }
  console.log(JSON.stringify({ ok: true, convexUrl: CONVEX_URL, locations: results }, null, 2));
}

async function cmdStatus() {
  const res = await convexCall("mutation", "eventDiscovery:dedupeAndCleanEvents", { dryRun: true });
  console.log(JSON.stringify({ ok: true, convexUrl: CONVEX_URL, catalog: res }, null, 2));
}

function runObscuraBatch(urls, { concurrency = 5, timeoutMs = 25000 } = {}) {
  return new Promise((resolve, reject) => {
    const args = [OBSCURA_RUNNER, "batch", ...urls, "--events", "--concurrency", String(concurrency), "--timeout", String(timeoutMs)];
    const child = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (c) => { out += c.toString("utf8"); });
    child.stderr.on("data", (c) => { err += c.toString("utf8"); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0 && !out.trim()) {
        reject(new Error(err || `obscura-run exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(out));
      } catch (e) {
        reject(new Error(`Failed to parse obscura-run JSON: ${e.message}`));
      }
    });
  });
}

async function cmdCrawl(opts) {
  const wantedCities = opts.cities
    ? opts.cities.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)
    : Object.keys(CITY_VIP_PORTALS);
  const urlSet = new Set();
  for (const c of wantedCities) {
    for (const u of CITY_VIP_PORTALS[c] || []) urlSet.add(u);
  }
  const urls = [...urlSet];
  if (urls.length === 0) throw new Error(`No portals matched cities: ${wantedCities.join(", ")}`);
  const startedAt = Date.now();
  const data = await runObscuraBatch(urls, { concurrency: opts.concurrency || 5, timeoutMs: opts.timeoutMs || 25000 });
  const payload = {
    ok: true,
    crawledAt: new Date().toISOString(),
    cities: wantedCities,
    wallMs: Date.now() - startedAt,
    count: data.count,
    succeeded: (data.results || []).filter((r) => r.ok).length,
    results: data.results || [],
  };
  if (opts.out) {
    fs.writeFileSync(opts.out, JSON.stringify(payload, null, 2));
    console.log(JSON.stringify({ ok: true, out: opts.out, count: payload.count, succeeded: payload.succeeded, wallMs: payload.wallMs }, null, 2));
  } else {
    console.log(JSON.stringify(payload, null, 2));
  }
}

async function cmdUpsert(filePath, opts) {
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const items = Array.isArray(raw) ? raw : raw.events || [];
  if (!items.length) throw new Error("Input JSON contains no events.");

  // Group validated candidates by locationKey
  const byLocation = new Map();
  const seenRsvpUrls = new Set();
  const fetchedAt = Date.now();

  for (const item of items) {
    const locKey = String(item.locationKey || "").trim().toLowerCase();
    const meta = DEFAULT_LOCATIONS[locKey];
    if (!meta) throw new Error(`Unknown locationKey "${locKey}" for event "${item.title}"`);
    const title = String(item.title || "").replace(/[\u2013\u2014]/g, "-").trim();
    if (!title) throw new Error("Event missing title.");
    const rsvpUrl = item.rsvpUrl ? String(item.rsvpUrl).trim() : undefined;
    if (rsvpUrl) {
      if (seenRsvpUrls.has(rsvpUrl)) {
        throw new Error(`Duplicate rsvpUrl in batch (${rsvpUrl}) on "${title}". Give each distinct event its own direct URL.`);
      }
      seenRsvpUrls.add(rsvpUrl);
    }

    const hasExplicitStartTime = Boolean(item.localStartTime);
    const startsAtMs = typeof item.startsAtMs === "number"
      ? item.startsAtMs
      : localDateTimeToUtcMs(item.localDate, item.localStartTime, meta.ianaTimezone);
    const durationHours = Number(item.durationHours) || (item.isMultiDay ? 32 : hasExplicitStartTime ? 3 : 8);
    const endsAtMs = typeof item.endsAtMs === "number"
      ? item.endsAtMs
      : item.endLocalDate
        ? localDateTimeToUtcMs(item.endLocalDate, item.localEndTime || "18:00", meta.ianaTimezone)
        : startsAtMs + durationHours * 60 * 60 * 1000;

    const candidate = {
      title,
      ...(item.description ? { description: String(item.description).trim() } : {}),
      ...(item.venueName ? { venueName: String(item.venueName).trim() } : {}),
      ...(item.venueAddress ? { venueAddress: String(item.venueAddress).trim() } : {}),
      ...(item.organizer ? { organizer: String(item.organizer).trim() } : {}),
      startsAtMs,
      endsAtMs,
      hasExplicitStartTime,
      isMultiDay: Boolean(item.isMultiDay || (item.endLocalDate && item.endLocalDate !== item.localDate)),
      accessType: item.accessType === "exclusive" ? "exclusive" : "open",
      priceTier: item.priceTier === "free" ? "free" : "paid",
      ...(item.priceLabel ? { priceLabel: String(item.priceLabel).trim() } : {}),
      ...(rsvpUrl ? { rsvpUrl } : {}),
      tags: Array.isArray(item.tags) ? item.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 10) : [],
      sourceProvider: String(item.sourceProvider || opts.sourceProvider || "obscura_vip"),
      ...(item.externalId ? { externalId: String(item.externalId) } : {}),
      sourceUrl: String(item.sourceUrl || rsvpUrl || ""),
    };

    if (!byLocation.has(locKey)) byLocation.set(locKey, { meta, candidates: [] });
    byLocation.get(locKey).candidates.push(candidate);
  }

  const summary = { ok: true, dryRun: Boolean(opts.dryRun), convexUrl: CONVEX_URL, totalSubmitted: items.length, totalUpserted: 0, totalChanged: 0, perLocation: [] };

  for (const [locKey, group] of byLocation.entries()) {
    if (opts.dryRun) {
      summary.perLocation.push({ locationKey: locKey, submitted: group.candidates.length, upsertedCount: 0, changedCount: 0 });
      continue;
    }
    const res = await convexCall("mutation", "eventDiscovery:upsertDiscoveredEvents", {
      locationKey: locKey,
      city: group.meta.city,
      countryCode: group.meta.countryCode,
      ianaTimezone: group.meta.ianaTimezone,
      fetchedAt,
      candidates: group.candidates,
    });
    const upsertedCount = Number(res?.upsertedCount || 0);
    const changedEventIds = Array.isArray(res?.changedEventIds) ? res.changedEventIds : [];
    summary.totalUpserted += upsertedCount;
    summary.totalChanged += changedEventIds.length;
    summary.perLocation.push({
      locationKey: locKey,
      submitted: group.candidates.length,
      upsertedCount,
      changedCount: changedEventIds.length,
      changedEventIds,
    });
  }

  console.log(JSON.stringify(summary, null, 2));
}

function parseArgs(argv) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--dry-run") { opts.dryRun = true; continue; }
    if (a === "--cities" && argv[i + 1]) { opts.cities = argv[++i]; continue; }
    if (a === "--out" && argv[i + 1]) { opts.out = argv[++i]; continue; }
    if (a === "--mode" && argv[i + 1]) { opts.mode = argv[++i]; continue; }
    if (a === "--concurrency" && argv[i + 1]) { opts.concurrency = Number(argv[++i]) || 5; continue; }
    if (a === "--timeout" && argv[i + 1]) { opts.timeoutMs = Number(argv[++i]) || 25000; continue; }
    if (a === "--source-provider" && argv[i + 1]) { opts.sourceProvider = argv[++i]; continue; }
    pos.push(a);
  }
  return { pos, opts };
}

async function main() {
  const { pos, opts } = parseArgs(process.argv.slice(2));
  const cmd = pos[0];
  if (cmd === "locations") { await cmdLocations(); return; }
  if (cmd === "status") { await cmdStatus(); return; }
  if (cmd === "crawl") { await cmdCrawl(opts); return; }
  if (cmd === "upsert" && pos[1]) { await cmdUpsert(pos[1], opts); return; }
  console.error("Usage: unframed-events.mjs <locations|status|crawl|upsert <file.json>> [options]");
  process.exit(1);
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
  process.exit(1);
});
