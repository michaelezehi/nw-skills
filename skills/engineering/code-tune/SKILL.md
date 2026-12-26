---
name: code-tune
description: >-
  Maps one or more repos with CodeGraph into an interactive HTML flow explorer,
  tunes codegraph.json, breaks circular imports, splits oversized monoliths,
  and fixes Convex and React/Next.js runtime bottlenecks (N+1 loops, table
  scans, inline providers, heavy client chunks) with before/after scorecards.
  Use on /code-tune, "tune codebase", or "codegraph audit".
argument-hint: "[paths...] [--scope all | graph | cycles | monoliths | runtime] [--dry-run]"
---

# Code tune

Map one or more repositories with CodeGraph, fix structural drag (index noise,
circular imports, oversized monoliths), and apply verified runtime performance
wins (Convex queries, React context memoization, Next.js bundle splitting),
proving every change with typecheck, tests, and before/after measurements.

## Terminal CLI

The bundled `scripts/code-tune` entrypoint can be symlinked onto `PATH` (for
example `~/.local/bin/code-tune`) to run audits directly from any terminal or
hand fixes to a local coding agent CLI:

```bash
code-tune [paths...]                       # Index/sync, open HTML explorer, run runtime scan
code-tune graph [paths...] [--no-open]     # Build HTML architecture explorer only
code-tune runtime [paths...]               # Scan Convex + React/Next.js bottlenecks only
code-tune fix [paths...] [--agent auto|claude|agy|codex|gemini] [--scope all|cycles|monoliths|runtime]
```

## Scope boundaries

Use `/code-tune` for combined structural and runtime optimization grounded in a
live CodeGraph index. Route single-focus work to its specialist when that is
all the user asked for:

- Dead files, unused exports, and unused dependencies: `/code-prune`.
- Live production Convex telemetry sweeps and phased PRDs: `/convex-perf-sweep`.
- Full React 19 compiler and ESLint hook rule migrations: `/react-perf-optimisation`.
- Docker image caching and CI deploy speed: `/build-speed`.

## Hard rules

1. **Claim before editing.** Run `git status --porcelain` in every target repo
   first. Never edit, revert, or stage a pre-existing dirty path. If a cycle or
   bottleneck touches a dirty file, skip it and report why.
2. **Never break public Convex or API paths.** Keep every `query`, `mutation`,
   `action`, `internalQuery`, `internalMutation`, and `internalAction` export
   in its original file so `api.*` and `internal.*` references stay identical.
   Re-export moved types and helpers from the original module.
3. **Never add un-staged Convex schema indexes.** Adding an un-staged index on
   a large live table blocks deployment during backfill. Only switch queries to
   indexes that already exist in `schema.ts`; log missing indexes as
   `staged: true` recommendations in the final scorecard.
4. **Never edit repos without runnable verification** unless the user asks for
   static-only edits. If `node_modules` is missing, audit read-only and report
   what is queued once dependencies are installed.
5. **Commit cleanly by path.** Stage and commit each finished, verified unit
   with explicit paths (`git add -- <paths> && git commit -m "..." -- <paths>`).
   Never push unless asked. Never stash, restore, checkout, reset, or clean.
6. **Clean copy.** No em dashes or en dashes in comments, docs, HTML reports,
   or commit messages. No `any` added to silence types. No AI attribution.

## Workflow

Run all six phases for `--scope all` (the default), or jump straight to the
requested scope (`graph`, `cycles`, `monoliths`, `runtime`). On `--dry-run`,
run Phases 0, 1, and the read-only scan in Phase 5, then stop with the HTML
explorer and prioritized plan.

### Phase 0: Preflight and CodeGraph setup

1. Confirm `codegraph --version` works. If `.codegraph/` is not ignored
   globally, add `.codegraph/` and `.codegraph-*/` to the user's global git
   excludes file so no repository gets untracked index files.
2. For each target repo (default `.`), check `git status --porcelain`, record
   dirty paths, check whether `node_modules` is present, and run
   `codegraph init --yes` if `.codegraph/codegraph.db` does not exist yet
   (otherwise `codegraph sync`).
3. Confirm `codegraph telemetry off` if telemetry should stay disabled.

### Phase 1: Map architecture and visualize (`--scope graph`)

Run the bundled extraction and HTML builder scripts against the target repo(s):

```bash
python3 ~/.claude/skills/code-tune/scripts/extract-graph.py \
  --repos <path1> [path2 ...] \
  --out /tmp/code-tune-graph.json

python3 ~/.claude/skills/code-tune/scripts/build-explorer.py \
  --data /tmp/code-tune-graph.json \
  --out /tmp/code-tune-explorer.html
```

Save outputs in the session scratch or artifact directory when available, never
inside a git repo. Open the HTML report (`open <html_path>`) so the user can
inspect interactive Module Flow, Symbol Hubs, and Optimizations tabs.

### Phase 2: Tune `codegraph.json`

1. Inspect the extracted `bloat` buckets and `_generated/` cycle noise.
2. Write a tailored `codegraph.json` at each repo root:
   - `exclude`: `**/_generated/api.d.ts`, `**/*.generated.*`, and 0-symbol
     non-code config extensions (such as `.inc`). Keep `_generated/api.js` and
     `_generated/dataModel.d.ts` unless verified safe (excluding `dataModel.d.ts`
     can cause bare-name fallback to test `type Doc` shims).
   - `deprioritize`: `scripts/`, `**/scripts/**`, `agent-skills/`,
     `**/__tests__/**`, `**/tests/**`, `**/seed/**`, `**/seeds/**`,
     `**/fixtures/**`, `**/__fixtures__/**`, and generated icon/art barrels
     that should stay searchable without outranking core app code.
3. Run `codegraph index`, verify `codegraph cycles --json` drops generated
   typegen mega-cycles, and confirm `codegraph explore` still resolves a core
   hub symbol with full callers. Commit `codegraph.json` by path.

### Phase 3: Break circular imports (`--scope cycles`)

1. Run `codegraph cycles --json` and separate real first-party cycles from any
   remaining `_generated/` or dirty-file cycles.
2. For large monorepos (30+ cycles), check whether app/package slices have zero
   cross-slice cycles before fanning out parallel workers. Keep git commits
   sequential in the driver when multiple workers edit one monorepo.
3. Break each clean cycle using the lightest structural fix:
   - **Shared types or constants:** extract to a focused leaf (`types.ts`,
     `constants.ts`) and re-export from the original file.
   - **Mutually importing helpers:** move the shared leaf logic down so arrows
     point strictly one way.
   - **Recursive UI components or modal hosts:** invert with a render prop
     (`renderPart`, `renderSubtaskSheet`) or a lightweight context + host.
   - **Convex internal self/cross-references:** extract pure helpers into
     underscore leaf modules (`_helpers.ts`) or use `makeFunctionReference`.
4. After edits in shared workspace packages (such as a design system), rebuild
   that package before typechecking downstream apps.
5. Verify `codegraph sync && codegraph cycles --json` drops clean cycles to 0,
   run a read-only Tarjan SCC check if `_generated/` masks any sub-cycles, run
   typecheck and targeted tests (`codegraph affected`), and commit by path.

### Phase 4: Split top monoliths (`--scope monoliths`)

1. Pick the largest clean hand-written files above 1,500 lines from Phase 1
   (excluding `schema.ts`, generated files, and static data catalogs unless
   requested).
2. Extract cohesive domain blocks (validators, types, read/query shapers,
   lifecycle helpers, domain formatters) into focused leaf modules under 600
   lines each.
3. For Convex endpoint files, keep every `query`/`mutation`/`action` export in
   the original file as a thin delegate and re-export any non-Convex helper or
   type imported by callers or tests (verify callers with `codegraph explore`).
   Put `makeFunctionReference` handles in a leaf `refs.ts` to avoid creating
   new cycles back to the endpoint file.
4. Update any static source-path assertions in tests, verify `codegraph cycles`
   stays clean, run typecheck and all affected tests, and commit by path.

### Phase 5: Runtime performance fixes (`--scope runtime`)

Run the bundled runtime scanner first:

```bash
python3 ~/.claude/skills/code-tune/scripts/runtime-scan.py \
  --repos <path1> [path2 ...] \
  --out /tmp/code-tune-runtime.json
```

Apply the highest-impact behavior-preserving fixes in each tested repo:

1. **Convex full-table scans -> existing indexes:** replace `.query(t).filter()`
   and unindexed `.collect()` / `.take(N)` scans whenever `schema.ts` already
   defines a matching index (preserving ordering and bounds).
2. **Convex N+1 loops and waterfalls:** replace sequential
   `for (...) { await ctx.db.get(...) }` or independent per-item queries in hot
   user-facing queries with deduplicated `Promise.all` batches plus `Map`
   lookups, and collapse independent top-level `await ctx.db.query(...)`
   waterfalls into one `Promise.all`. Skip loops with dependent write-then-read
   semantics or short-circuiting mutation order.
3. **Unmemoized React Context providers:** memoize every inline `value={{ ... }}`
   provider with `useMemo` (and stabilize callbacks with `useCallback`, keeping
   `useEffectEvent` out of context values). Use React 19 `<Ctx value={...}>`
   and `use(Ctx)` where the repo is on React 19.
4. **Heavy client chunks:** move static imports of heavy client-only libraries
   (`three`, `@react-three/*`, `recharts`, `chart.js`, `@xyflow/react`,
   `@tiptap/*`, `jspdf`, `pdfjs-dist`, `exceljs`, `xlsx`, `monaco-editor`)
   behind `next/dynamic(..., { ssr: false })` at non-default tab/modal/page
   boundaries, or click-time `await import(...)` for export actions. Keep inner
   component exports intact for unit tests.
5. **Next.js `experimental.optimizePackageImports`:** add installed heavy
   barrel packages (`lucide-react`, `@phosphor-icons/react`, `recharts`,
   `@nivo/*`, `date-fns`, `framer-motion`, `motion`, `@dnd-kit/*`, `@tiptap/*`,
   `@xyflow/react`, internal UI/icon packages) to `next.config.*`. Only enable
   `reactCompiler: true` when `babel-plugin-react-compiler` (or Turbopack Rust
   compiler) is installed and verified.
6. Verify typecheck, ESLint (`--max-warnings 0` on touched files), targeted
   tests, and `codegraph sync && codegraph cycles --json`, then commit by path.

### Phase 6: Re-measure and report

1. Re-run `extract-graph.py`, `build-explorer.py`, and `runtime-scan.py` to
   capture exact post-fix metrics.
2. Refresh and open the interactive HTML graph explorer plus a runtime
   scorecard HTML summarizing before/after numbers, every commit SHA, and the
   remaining backlog (`staged: true` schema indexes, `Date.now()` query cache
   sites, missing cursor pagination, and read-only repos lacking `node_modules`).
   Format every HTML report using the clean editorial band layout in
   `~/.claude/references/html-reports.md` (full-bleed coloured hero with left
   headline and right dashed KPIs, opening real-data visual on white,
   alternating tinted bands with `1px dashed` rules, light-first `light-dark()`
   tokens, swappable accent hue, no card grids or pill badges).
3. Report the concise before/after table and commit SHAs in chat. Never claim
   any check passed unless it ran after the final edit.
