#!/usr/bin/env node
/**
 * Zero-dependency CLI runner for the /obscura skill.
 * Uses local ~/.local/bin/obscura --stealth fetch (or remote OBSCURA_BRIDGE_URL
 * fallback when configured) to render JS-heavy pages, strip banners, extract
 * JSON-LD Event metadata, and return clean JSON.
 *
 * Usage:
 *   node obscura-run.mjs check
 *   node obscura-run.mjs fetch <url> [--dump markdown|text|html|links] [--events] [--timeout 25000]
 *   node obscura-run.mjs batch <url1> <url2> ... [--concurrency 4] [--events] [--timeout 25000]
 */
import { spawn } from "node:child_process";
import { accessSync, constants as fsConstants } from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_BIN = process.env.OBSCURA_BIN || path.join(os.homedir(), ".local", "bin", "obscura");
const DEFAULT_TIMEOUT_MS = 25_000;
const MAX_OUTPUT_BYTES = 1_500_000;

function hasLocalBinary(binPath) {
  try {
    accessSync(binPath, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function stripObscuraBanner(raw) {
  const normalized = String(raw ?? "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  let idx = 0;
  let finalUrl;
  let stripped = false;
  while (idx < lines.length) {
    const line = lines[idx];
    if (/^Fetching\s+https?:\/\/\S+\.{0,3}\s*$/i.test(line)) {
      stripped = true;
      idx += 1;
      continue;
    }
    const loaded = line.match(/^Page loaded:\s+(https?:\/\/\S+)(?:\s+-\s+.*)?$/i);
    if (loaded) {
      finalUrl = loaded[1];
      stripped = true;
      idx += 1;
      continue;
    }
    if (stripped && line.trim() === "") {
      idx += 1;
      continue;
    }
    break;
  }
  return { body: lines.slice(idx).join("\n"), finalUrl };
}

function extractTitleFromHtml(html) {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? m[1].replace(/\s+/g, " ").trim() : "";
}

function htmlToPlainText(html) {
  return String(html ?? "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extractJsonLdEvents(html) {
  const events = [];
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    const raw = match[1].trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      const stack = Array.isArray(parsed) ? [...parsed] : [parsed];
      while (stack.length > 0) {
        const node = stack.shift();
        if (!node || typeof node !== "object") continue;
        if (Array.isArray(node["@graph"])) {
          stack.push(...node["@graph"]);
        }
        const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
        const isEvent = types.some((t) => typeof t === "string" && /Event$/i.test(t));
        if (isEvent && typeof node.name === "string" && node.name.trim()) {
          const loc = node.location && typeof node.location === "object" ? node.location : null;
          const addr = loc?.address && typeof loc.address === "object" ? loc.address : null;
          const offers = Array.isArray(node.offers) ? node.offers[0] : node.offers;
          events.push({
            name: node.name.trim(),
            startDate: typeof node.startDate === "string" ? node.startDate : undefined,
            endDate: typeof node.endDate === "string" ? node.endDate : undefined,
            url: typeof node.url === "string" ? node.url : undefined,
            venueName: typeof loc?.name === "string" ? loc.name : undefined,
            city: typeof addr?.addressLocality === "string" ? addr.addressLocality : undefined,
            country: typeof addr?.addressCountry === "string"
              ? addr.addressCountry
              : typeof addr?.addressCountry?.name === "string"
                ? addr.addressCountry.name
                : undefined,
            organizer: typeof node.organizer?.name === "string" ? node.organizer.name : undefined,
            price: offers?.price !== undefined ? String(offers.price) : undefined,
            currency: typeof offers?.priceCurrency === "string" ? offers.priceCurrency : undefined,
            description: typeof node.description === "string" ? node.description.replace(/\s+/g, " ").trim().slice(0, 400) : undefined,
          });
        }
      }
    } catch {
      // Skip malformed JSON-LD blocks.
    }
  }
  return events;
}

function runLocalObscura(url, { dump = "html", timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const args = ["--stealth", "fetch", "--dump", dump, url];
    const child = spawn(DEFAULT_BIN, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
    const outChunks = [];
    const errChunks = [];
    let outBytes = 0;
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGKILL");
      } catch {
        // Ignore.
      }
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      if (outBytes >= MAX_OUTPUT_BYTES) return;
      const slice = chunk.subarray(0, MAX_OUTPUT_BYTES - outBytes);
      outChunks.push(slice);
      outBytes += slice.length;
    });
    child.stderr.on("data", (chunk) => {
      if (errChunks.length < 32) errChunks.push(chunk);
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ ok: false, url, error: err.message, elapsedMs: Date.now() - startedAt, source: "local" });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const elapsedMs = Date.now() - startedAt;
      const rawOut = Buffer.concat(outChunks).toString("utf8");
      const rawErr = Buffer.concat(errChunks).toString("utf8").trim();
      if (timedOut) {
        resolve({ ok: false, url, error: `Timed out after ${timeoutMs}ms`, elapsedMs, source: "local" });
        return;
      }
      const { body, finalUrl } = stripObscuraBanner(rawOut);
      if (code !== 0 && !body.trim()) {
        resolve({ ok: false, url, error: rawErr || `obscura exited with code ${code}`, elapsedMs, source: "local" });
        return;
      }
      resolve({ ok: true, url, finalUrl: finalUrl || url, body, elapsedMs, source: "local" });
    });
  });
}

async function runBridgeObscura(url, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const startedAt = Date.now();
  const baseUrl = (process.env.OBSCURA_BRIDGE_URL || "").trim().replace(/\/+$/, "");
  const secret = (process.env.OBSCURA_BRIDGE_SECRET || "").trim();
  if (!baseUrl || !secret) {
    return { ok: false, url, error: "Neither local obscura nor OBSCURA_BRIDGE_URL/SECRET is configured.", elapsedMs: 0, source: "none" };
  }
  try {
    const res = await fetch(`${baseUrl}/render`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url, timeoutMs, includeHtml: true }),
      signal: AbortSignal.timeout(timeoutMs + 5_000),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, url, error: data.error || `HTTP ${res.status}`, elapsedMs: Date.now() - startedAt, source: "bridge" };
    }
    return {
      ok: true,
      url,
      finalUrl: data.finalUrl || url,
      title: data.title || "",
      body: data.html || data.text || "",
      text: data.text || "",
      elapsedMs: data.elapsedMs || Date.now() - startedAt,
      source: "bridge",
    };
  } catch (err) {
    return { ok: false, url, error: err instanceof Error ? err.message : String(err), elapsedMs: Date.now() - startedAt, source: "bridge" };
  }
}

async function fetchOne(url, opts) {
  const dump = opts.events ? "html" : opts.dump;
  const raw = hasLocalBinary(DEFAULT_BIN)
    ? await runLocalObscura(url, { dump, timeoutMs: opts.timeoutMs })
    : await runBridgeObscura(url, { timeoutMs: opts.timeoutMs });

  if (!raw.ok) return raw;
  const isHtml = dump === "html" || /<html\b|<!doctype/i.test(raw.body.slice(0, 400));
  const title = raw.title || (isHtml ? extractTitleFromHtml(raw.body) : "");
  const text = raw.text || (isHtml ? htmlToPlainText(raw.body) : raw.body);
  const events = opts.events && isHtml ? extractJsonLdEvents(raw.body) : undefined;

  return {
    ok: true,
    url,
    finalUrl: raw.finalUrl,
    source: raw.source,
    elapsedMs: raw.elapsedMs,
    title,
    textLen: text.length,
    excerpt: text.slice(0, opts.maxChars),
    ...(events ? { jsonLdEvents: events } : {}),
  };
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function loop() {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await worker(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, loop));
  return results;
}

function parseArgs(argv) {
  const positional = [];
  const opts = { dump: "markdown", events: false, concurrency: 4, timeoutMs: DEFAULT_TIMEOUT_MS, maxChars: 6000 };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--dump" && argv[i + 1]) { opts.dump = argv[++i]; continue; }
    if (a === "--events") { opts.events = true; continue; }
    if (a === "--concurrency" && argv[i + 1]) { opts.concurrency = Math.max(1, Math.min(8, Number(argv[++i]) || 4)); continue; }
    if (a === "--timeout" && argv[i + 1]) { opts.timeoutMs = Math.max(5_000, Number(argv[++i]) || DEFAULT_TIMEOUT_MS); continue; }
    if (a === "--max-chars" && argv[i + 1]) { opts.maxChars = Math.max(500, Number(argv[++i]) || 6000); continue; }
    positional.push(a);
  }
  return { cmd: positional[0] || "check", targets: positional.slice(1), opts };
}

async function main() {
  const { cmd, targets, opts } = parseArgs(process.argv.slice(2));
  if (cmd === "check") {
    const local = hasLocalBinary(DEFAULT_BIN);
    let version = null;
    if (local) {
      version = await new Promise((resolve) => {
        const p = spawn(DEFAULT_BIN, ["--version"], { stdio: ["ignore", "pipe", "ignore"] });
        const chunks = [];
        p.stdout.on("data", (c) => chunks.push(c));
        p.on("close", () => resolve(Buffer.concat(chunks).toString("utf8").trim() || null));
        p.on("error", () => resolve(null));
      });
    }
    const bridgeConfigured = Boolean(process.env.OBSCURA_BRIDGE_URL && process.env.OBSCURA_BRIDGE_SECRET);
    console.log(JSON.stringify({ ok: local || bridgeConfigured, localBinary: local ? DEFAULT_BIN : null, version, bridgeConfigured }, null, 2));
    process.exit(local || bridgeConfigured ? 0 : 1);
  }

  if (cmd === "fetch") {
    if (!targets[0]) {
      console.error("Usage: obscura-run.mjs fetch <url> [--dump markdown|text|html|links] [--events]");
      process.exit(1);
    }
    const res = await fetchOne(targets[0], opts);
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (cmd === "batch") {
    const urls = targets.filter((u) => /^https?:\/\//i.test(u));
    if (urls.length === 0) {
      console.error("Usage: obscura-run.mjs batch <url1> <url2> ... [--concurrency 4] [--events]");
      process.exit(1);
    }
    const startedAt = Date.now();
    const results = await runPool(urls, opts.concurrency, (u) => fetchOne(u, opts));
    console.log(JSON.stringify({ ok: true, count: results.length, wallMs: Date.now() - startedAt, results }, null, 2));
    return;
  }

  console.error(`Unknown command: ${cmd}. Use check, fetch, or batch.`);
  process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
