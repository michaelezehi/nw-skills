---
name: waterfall-control
description: >-
  Wires a voice-driven visual browser copilot into any web app with a Rust oxc
  capture CLI, WASM core, and Shadow DOM Top Layer cursor. Use on
  /waterfall-control, "add voice browser copilot", "add visual mouse automation",
  or "capture HTML action graph".
argument-hint: "[mode: capture | full | plain-html | react] [--crawl <url>] [--enrich]"
---

# Waterfall control

Add voice-driven visual browser control to any HTML, React, Next.js, or Vue app
using three portable pieces: a Rust `oxc` capture CLI, a Rust-to-WASM graph and
guardrail core, and a thin Shadow DOM Top Layer browser runtime.

Arguments: `$ARGUMENTS`

| Mode or flag | Effect |
|---|---|
| `full` (default) | Add anchors, capture `copilot-graph.json`, wire WASM guardrails, mount the visual stage and voice FSM, and verify |
| `capture` | Run the static Rust `oxc` scanner (plus optional crawl/enrich) and validate `copilot-graph.json` v1 |
| `plain-html` | Embed the standalone IIFE script tag (`data-graph`) on static HTML pages |
| `react` | Wire a root React or Next.js provider with `useEffectEvent`, router navigation, and WebMCP registration |
| `--crawl <url>` | Add an optional headless Playwright `ariaSnapshot()` pass on top of the static AST scan |
| `--enrich` | Add optional PII-free intent synonyms to captured graph nodes |

Full schema, WASM ABI, FSM transition matrix, and Radix driver rules live in
[references/graph-schema.md](references/graph-schema.md).

## Architecture gate

Keep indexing, matching, redaction, and policy checks in Rust and WebAssembly,
and run batched DOM reads and writes in a thin Shadow DOM JS layer inside the
page. Do not adopt a desktop OS wrapper or external browser debugging protocol
for an HTML web app.

| Approach | Why to adopt or reject |
|---|---|
| Rust `oxc` CLI + Rust-to-WASM core + Shadow DOM SDK | **Adopt.** Runs in Chrome, Safari, Firefox, and Edge with zero user install, direct access to `data-testid`, ARIA, Shadow DOM, and controlled inputs, and sub-millisecond WASM matching and redaction. |
| Native OS overlay (macOS AX / Windows UIA) | **Reject for web apps.** OS accessibility trees drop `data-testid` and Shadow DOM nodes, webview clicks drop silently, macOS Accessibility and Screen Recording TCC prompts block onboarding, and mobile browsers are excluded. |
| Chrome DevTools Protocol (CDP) | **Build-time crawl only.** Chrome 136+ blocks `--remote-debugging-port` on default user profiles, and CDP is Chromium-only. Never rely on CDP in end-user tabs. |

**Boundary rule.** WebAssembly cannot touch DOM nodes directly, and per-node
`web-sys` crossings copy strings across linear memory. Collect one serialized
DOM snapshot batch in JS, pass it into WASM once for matching, delta validation,
redaction, and policy evaluation, and execute the returned action steps in JS.

## Step 1: Add stable anchors

Never anchor actions on visible button labels or positional CSS chains
(`main > div > button:nth-child(2)`). Translated labels break across locales,
and CSS chains break when modals portal to `document.body`.

Add locale-neutral anchors to every primary navigation trigger, modal opener,
form field, dropdown trigger, date field, wizard Next button, and Save/Submit
action using this priority order:

1. `data-testid` (highest stability across locales and refactors)
2. Stable `id` attribute
3. `role` plus `data-i18n-key` (`i18nKey` matched against locale keys, not translated strings)
4. `aria-controls` linking a trigger to its portaled dialog or listbox

**LTR and RTL compatibility.** Compute cursor targets from
`el.getBoundingClientRect()` (always physical viewport pixels regardless of
`<html dir="rtl">`), strip Unicode bidi control characters (`U+200E..U+2069`)
when matching option text inside `<bdi>` spans, and flip horizontal cursor tip
offsets when `document.documentElement.dir === 'rtl'`.

## Step 2: Capture the app knowledge graph

Generate a versioned, compact `copilot-graph.json` (`schemaVersion: 1`) with no
vector database required.

```bash
# Layer 1: deterministic Rust oxc_parser static AST scan (TSX, JSX, HTML)
ui-copilot capture --root ./src --out ./public/copilot-graph.json

# Optional Layer 2: live Playwright ariaSnapshot() crawl for dynamic/portaled controls
ui-copilot capture --root ./src --crawl http://localhost:3000 --out ./public/copilot-graph.json

# Optional Layer 3: PII-free intent synonyms
ui-copilot capture --root ./src --enrich --out ./public/copilot-graph.json
```

Enforce three hard invariants on every generated graph (full JSON shape in
[references/graph-schema.md](references/graph-schema.md)):

1. **Schema v1 stamp.** Every file carries `"schemaVersion": 1`, `"gitSha"`, and
   UTC ISO-8601 `"generatedAt"`.
2. **Strictly ASCII keys and identifiers.** Every object key, `route.id`,
   `route.pattern`, `anchorId`, `testId`, `id`, `role`, `i18nKey`, `action`, and
   `synonyms` entry must stay within printable ASCII (`0x20..0x7E`). Never emit
   localized display labels as JSON object keys or anchor IDs.
3. **Mutation tagging.** Mark every Save, Submit, Create, Delete, Archive,
   Approve, Reject, or Publish control with `"mutates": true` so the runtime
   forces confirmation before committing.

## Step 3: Wire the Rust-to-WASM core and guardrails

Compile the Rust core to `wasm32-unknown-unknown` and ship a pure TypeScript
fallback that mirrors the exact JSON contract when WASM bytes are omitted or
unavailable. Wire five guardrail checks before any planner call or cursor move:

1. **Graph loader and anchor resolver.** `load_graph`, `resolve_anchor`, and
   `validate_dom_delta` check `schemaVersion === 1`, verify `gitSha` prefix
   parity (minimum 7 hex chars), and resolve live DOM elements in strict
   `testId -> id -> role+i18nKey -> ariaControls` order (preferring visible
   elements first).
2. **Runtime `MutationObserver` delta validator.** Watch `childList`, `subtree`,
   and key attributes (`data-testid`, `id`, `role`, `data-i18n-key`,
   `aria-controls`, `aria-expanded`, `data-state`, `open`, `disabled`) so stale
   graphs or freshly rendered modals re-validate before clicking.
3. **Aho-Corasick and regex PII/secret redactor.** Run `redact_and_scan_text` on
   all text before it leaves the browser. Redact API keys, Bearer tokens, PEM
   private keys, OTPs, emails, phone numbers, IBANs, SWIFT/BIC codes, national
   and government IDs, and currency/salary amounts.
4. **Shadow DOM TreeWalker prompt-injection scanner.** Walk light DOM, HTML
   comments, inspected attributes (`alt`, `title`, `aria-label`, `placeholder`,
   non-password input values), and every open `shadowRoot`. Strip untrusted
   user-authored fields (free-text notes, support messages, uploaded CVs or
   attachments, marked with `data-untrusted="true"` or `data-untrusted-field`)
   from planner text, while still scanning their content so hidden zero-width
   smuggling, bidi overrides, instruction overrides, fake system prompts, or
   role escalation halt execution immediately.
5. **Compile-time restricted-route denylist.** Evaluate `check_policy_route`
   against the full action plan before mounting the cursor. Hard-block sensitive
   routes, tables, and anchors (supplier bank accounts, chart of accounts, tax
   codes, reopening locked accounting periods, payroll finalize, destructive
   deletes).

**Production CSP gate.** Browsers refuse `WebAssembly.instantiateStreaming`
under strict CSP unless `script-src` includes `'wasm-unsafe-eval'` (which allows
WASM compilation without re-enabling string `'unsafe-eval'`). Add
`'wasm-unsafe-eval'` to `script-src` in every app's HTTP header config and lock
it down with a header unit test.

## Step 4: Mount the persistent visual stage and synthetic cursor

Mount the overlay host at the root application shell, above collapsible sidebars,
drawers, and route views, so the stage and cursor persist cleanly across route
navigation during `EXECUTING` and `AWAITING_CONFIRM`.

1. **Shadow DOM Top Layer isolation.** Attach a host element to
   `document.documentElement` with `popover="manual"` and an open `ShadowRoot`.
   Call `showPopover()` to place it in the browser Top Layer above every portal
   with zero focus trapping and no light-dismiss. Keep a fixed fallback
   `z-index: 12250` (`>= 12200`) for environments without the Popover API.
   Observe `dialog[open]`, `[role="dialog"]`, and `[aria-modal="true"]` mutations
   and call `hidePopover(); showPopover();` to re-promote the overlay above
   newly opened native dialogs.
2. **Click-through root and compact pill.** Set `pointer-events: none` on the
   full-viewport host, stage, vignette, cursor, and target ring. Set
   `pointer-events: auto` only on the compact bottom control pill (status text,
   speed toggle, Stop button, and confirmation actions).
3. **60fps colorful light-white edge vignette.** Build the perimeter glow from
   pre-painted oversized gradient layers inside an `overflow: hidden; contain:
   layout style` stage. Keep `filter: blur(...)` at `<= 18px` (for example 14px
   vignette, 16px edges, 18px corners). Animate only `transform` and `opacity`
   inside `@keyframes` (never animate `box-shadow`, `blur`, or `@property` conic
   angles). Under `@media (prefers-reduced-motion: reduce)`, stop all animations
   and render a calm static edge frame.
4. **Cubic Bezier synthetic cursor and React/Radix driver.** Glide along a cubic
   Bezier arc with minimum-jerk time scaling (`10t^3 - 15t^4 + 6t^5`), track the
   target with a live `getBoundingClientRect()` ring, verify the target is not
   obscured, pulse a click ripple, and dispatch framework-safe events:
   - Controlled React inputs: native `HTMLInputElement.prototype` /
     `HTMLTextAreaElement.prototype` value setter, `_valueTracker.setValue(prev)`,
     and bubbling `InputEvent('input')` plus `Event('change')`.
   - Radix triggers and popovers: full `pointerover -> pointerenter ->
     pointermove -> pointerdown -> mousedown -> focus -> pointerup -> mouseup ->
     click` sequence (skip `click` if `pointerdown` called `preventDefault()`),
     discovering portaled menus through `aria-controls` or `[role="listbox"]`.
   - Strict date pickers: focus directly and write the full `yyyy-MM-dd` or
     `dd-MM-yyyy` string atomically without dispatching outside `pointerdown`.
   - Multi-step wizards: check that the Next button is enabled before clicking.
5. **Instant human takeover and speed profiles.** Listen on `window` in capture
   phase for `pointerdown` and `keydown`. Any `e.isTrusted === true` pointerdown
   outside `[data-ui-copilot-control]` or any `Escape` key press (plus clicking
   `Stop`) cancels active motion within one frame and hands control back.
   Support `slow`, `normal`, and `fast` speed presets scaling cursor glide,
   dwell, typing delay, step pause, and TTS `playbackRate` (`0.9`, `1.0`, `1.12`).

## Step 5: Wire the noise-proof voice FSM and confirmation gate

Enforce a deterministic seven-state FSM (`IDLE`, `LISTENING`, `PLANNING`,
`EXECUTING`, `AWAITING_CONFIRM`, `COMMITTING`, `PAUSED`).

1. **Fix Chromium AEC breakage (Chromium bug 40504498).** Chrome hardware echo
   cancellation fails when TTS playback routes through Web Audio
   (`ctx.createMediaElementSource(audio)` into `ctx.destination`). Always play
   TTS directly through a DOM `<audio>` element connected to the browser sink,
   pass explicit `{ echoCancellation: true, noiseSuppression: true,
   autoGainControl: true }` to `getUserMedia`, and enforce a 300 to 500ms
   (default 400ms) post-TTS acoustic tail guard before re-arming the mic.
2. **Pause mic capture during `EXECUTING`.** On entering `EXECUTING`, pause mic
   capture and drop cloud STT transcripts so ambient room noise cannot trigger
   false commands or cancel active steps. Rely on the Stop pill, `Escape`, and
   `e.isTrusted === true` pointer takeover for zero-false-positive interrupts.
   Ensure `Permissions-Policy` allows `microphone=(self)` at both the app server
   and any reverse proxy. Support a visual-only text mode when regional data
   residency rules block external voice APIs.
3. **Mandatory pre-commit confirmation gate.** Never auto-submit a create,
   update, save, approve, or delete step. Fill the visible fields so the person
   reviews every value on screen, then pause before Save in `AWAITING_CONFIRM`.
   Prompt visually and verbally, accept click or multi-locale spoken
   confirm/cancel after the tail guard clears, and commit through a server-side
   proposal endpoint that re-checks caller RBAC, enforces a short TTL (for
   example 15 minutes), verifies a staleness `snapshotHash`, and writes explicit
   audit provenance (`source: "copilot"`).

## Step 6: Embed modes

Pick the integration matching the host project.

**Plain HTML single-script embed.** Ship the self-contained IIFE bundle and load
it with a `data-graph` attribute (auto-mounts `window.__uiCopilot` with the
built-in Stop pill):

```html
<script
  src="/ui-copilot-browser.iife.js"
  data-graph="/copilot-graph.json"
  defer
></script>
```

**React 19 and Next.js provider embed.** Mount one controller at the persistent
root shell, keep the feature on by default behind a runtime kill switch, pass
the app router's `navigate` function, wrap callbacks read inside effects in
`useEffectEvent`, and fetch `copilot-graph.json` via your data-fetching layer or
an event-driven loader (never `fetch` inside `useEffect`).

**Progressive W3C WebMCP bridge.** Feature-detect `document.modelContext` (with
`navigator.modelContext` fallback) and register ASCII-keyed tool schemas via
`document.modelContext.registerTool`. Every registered mutating tool must stage
changes and pause for human confirmation. On browsers without WebMCP and during
SSR, no-op silently while `copilot-graph.json` stays the primary path.

## Step 7: Verification checklist

Run cheap automated checks before reporting done (do not leave dev servers or
browsers running):

- [ ] **WASM build and tests:** `cargo build --target wasm32-unknown-unknown --release && cargo test` passes with zero errors.
- [ ] **Graph capture and schema gate:** `ui-copilot capture` produces `schemaVersion: 1`, valid `gitSha`, and strictly ASCII keys and anchor IDs.
- [ ] **CSS compositor and blur gate:** grep overlay CSS to verify `filter: blur(...)` values are `<= 18px`, `@keyframes` animate only `transform` and `opacity`, and `@media (prefers-reduced-motion: reduce)` disables animations.
- [ ] **Zero-mic FSM and takeover tests:** unit tests prove transcripts drop in `EXECUTING`, the 300 to 500ms tail guard blocks early audio in `AWAITING_CONFIRM`, synthetic `isTrusted: false` events never abort execution, and `Stop`, `Escape`, and `isTrusted: true` pointerdown interrupt synchronously.
- [ ] **Confirm-gate and guardrail tests:** unit tests prove mutating Save/Finish clicks pause in `AWAITING_CONFIRM`, restricted routes/tables fail before the cursor moves, and light DOM or Shadow DOM prompt injection halts the run.
- [ ] **Security headers and voice route guards:** verify `'wasm-unsafe-eval'` in CSP `script-src`, `microphone=(self)` in `Permissions-Policy` (app and proxy), and CSRF origin checks, rate limits, and residency gates on voice STT/TTS endpoints.
- [ ] **Copy check:** grep all user-facing overlay labels, status pills, and spoken prompts for zero em/en dashes (`U+2014`, `U+2013`) and zero occurrences of the word `"AI"`.
