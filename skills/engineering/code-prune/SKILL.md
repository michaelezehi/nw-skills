---
name: code-prune
description: >-
  Prunes dead files, unused exports, dead tests, unused dependencies, orphaned
  assets, and local repo noise with dynamic-dispatch safety checks and
  before/after timings. Use on /code-prune or repo cleanup.
argument-hint: "[scope: all | dead-code | tests | noise | configs] [--dry-run]"
---

# Code prune

Measure first, prove every deletion is unreachable, remove confirmed bloat in
small commits by concern, and re-measure with the same commands.

## Scope boundaries

Use `/code-prune` for repository hygiene: dead source files, unused exports and
types, unused dependencies, orphaned static assets, dead or skipped tests,
local repo noise, dead scripts, stale configs, migration leftovers, and
repo-level build/check speed quick wins.

Route adjacent work to the specialist skill instead of duplicating it here:

- Live database table drops and leftover Cloud-import tables: `/convex-prune`.
- Dev server memory hogs, first-load bundle splitting, and query scans:
  `/project-optimisation`.
- Docker image caching, CI registry pull pipelines, and deploy timing:
  `/build-speed` or `/deployment-build-speed`.
- React 19 hook refactors, React Compiler, and Context re-renders:
  `/react-perf-optimisation`.
- macOS RAM herds, swap pressure, and local cache disk cleanup: `/clean-ram`.
- Prose and copy rewrites: `/unslop`.

## Hard rules

1. **Inspect dirty files first.** Run `git status --porcelain` before touching
   anything. Never edit, revert, or stage files held by another session, or
   untracked folders such as `.env*`, local media, or research scratch dirs.
2. **Read project retention rules first.** Check `CLAUDE.md`, `AGENTS.md`, and
   package docs for items kept on purpose (legacy compose profiles, env
   fallbacks, narration audio corpora, naming conventions, pending feature
   flags).
3. **Never guess dead code by eye.** Start from deterministic tooling
   (`prune-scan.mjs` plus the stack's static dead-code tool), then verify each
   candidate across the entire repo.
4. **Never delete ambiguous code.** Half-built features, possibly-hidden admin
   tools, or unused database schema tables with possible production data go in
   a **Needs decision** table instead of a deletion commit.
5. **Never start dev servers, browsers, or deploys.** Verify with `typecheck`,
   `lint`, `test`, `build`, grep, and counts only.
6. **Commit by path, one concern per commit.** Never run `git add -A`,
   `git commit -a`, `stash`, `reset`, `checkout`, or `clean`. No AI attribution
   in commits or comments.

## Phase 1: Capture baseline

Run the bundled read-only scanner before making any edit:

```bash
S=~/.claude/skills/code-prune/scripts
node "$S/prune-scan.mjs" . --json > /tmp/code-prune-before.json
node "$S/prune-scan.mjs" .
```

The script records:

- Source file and LOC counts per workspace (excluding `node_modules`, `.next`,
  `dist`, `build`, `.turbo`, `coverage`, `_generated`, `.convex`, lockfiles,
  and binary assets).
- Test file and LOC counts, plus dead-test candidates: `.skip`, `.todo`,
  `.only`, assertionless test files, duplicate test titles, and orphaned
  `.snap` files.
- Local noise: tracked junk files (`.DS_Store`, `*.orig`, `*.bak`,
  `*.tsbuildinfo`, logs), broken local script targets in `package.json`, and
  large commented-out code blocks (8+ consecutive code-like comment lines).
- Safety trap inventory: `anyApi` callers, Convex entry files, Next.js App
  Router special files, template-literal dynamic imports, and indirect plugin
  configs.

Next, run the stack's native dead-code analyzer and save the summary by
category and workspace:

| Stack | Command |
|---|---|
| JS / TS (primary) | `pnpm dead-code` or `npx knip --reporter compact` |
| JS / TS (fast alternative) | `fallow dead-code --format json` (if installed) |
| Python | `vulture . --min-confidence 80` or `ruff check --select F401,F841` |
| Rust | `cargo machete` and `cargo clippy --all-targets` |
| Go | `deadcode ./...` and `go mod tidy -diff` |

Finally, measure baseline wall-clock timings and counts for the repo's checks
(typecheck, lint, test with pass/skip/fail totals, and build if feasible). Record
every number so the final report compares exact before and after outputs.

For large monorepo sweeps (size L or XL), split ownership cleanly by directory
(for example frontend apps, backend plus packages, and root/build configs) and
keep a gate ledger under `gates/<task-slug>.md` until delivery.

## Phase 2: Prove every candidate before deleting

Before deleting any file, export, dependency, or asset, run every check in
[references/safety-guards.md](references/safety-guards.md). The six mandatory
checks are:

1. **Full-repo reference search.** Search across all apps, packages, scripts,
   `.github/`, `docker/`, CSS, and HTML for static imports, dynamic imports,
   route paths, and bare symbol/filename strings.
2. **String-dispatched API guard.** Dynamic RPC callers such as Convex `anyApi`
   (`api.<module>.<fn>`), `internal.*`, `crons.ts`, `http.ts`, webhooks, queue
   jobs, and seeders pass typecheck even when the target function is deleted and
   fail at runtime. Search the whole repo for both module path and function name
   before touching any backend endpoint.
3. **File-system router guard.** Never delete Next.js App Router special files
   (`page`, `layout`, `route`, `loading`, `error`, `not-found`, `template`,
   `default`, `middleware`, `proxy`, `opengraph-image`, `robots`, `sitemap`,
   `manifest`) or Expo Router `_layout` files unless the route itself is proven
   retired.
4. **Indirect dependency guard.** Before removing a package from `package.json`,
   confirm it is not loaded by Tailwind, PostCSS, Next/Vite/Webpack plugins,
   ESLint/Prettier configs, CSS `@import`, peer dependencies, Dockerfiles, or
   CLI scripts.
5. **Static asset guard.** Before deleting files under `public/`, search for
   the filename stem, dynamic path prefixes (such as `/audio/` or `/images/`),
   HTML meta tags, manifests, and email templates.
6. **Git history check for uncertain files.** Run `git log -n 3 --oneline -- <path>`
   when unsure whether a file is abandoned or newly scaffolded for active work.
   If uncertain, place it in **Needs decision** and leave it untouched.

If `--dry-run` was passed, stop after Phase 2 and return the classified tables
(Confirmed delete, Needs decision, Kept with reason).

## Phase 3: Prune by concern

Work in passes and commit each verified concern on its own (`git commit -m
"chore(<scope>): ..." -- <paths>`).

### 1. Dead files, unused exports, unused types, and orphaned assets

- Delete verified dead source files, components, hooks, and helpers.
- Remove unused exports and types. When a symbol is used inside its own file
  only, drop the `export` keyword rather than deleting the symbol.
- Delete verified orphaned static assets.
- Re-run `knip` or `fallow` after deleting dead files: removing one dead module
  often exposes newly unreachable helpers and dependencies.

### 2. Dead, skipped, duplicate, or obsolete tests

- Remove tests that only target deleted features or retired modules.
- Audit `.skip`, `.todo`, `xit`, `xdescribe`, and `.only` blocks. Either fix
  broken tests that cover live code, delete tests for removed behavior, or list
  blocked suites in **Needs decision**.
- Fix or remove assertionless "green forever" tests, shadowed duplicate test
  names, empty suites, and orphaned `.snap` files.
- Never delete a live failing regression test to make a suite pass.

### 3. Unused dependencies

- Remove verified unused dependencies and devDependencies from each workspace
  `package.json`.
- Update the lockfile cleanly once (`pnpm install` or package-manager
  equivalent) and verify lockfile integrity so `--frozen-lockfile` stays green.
  In parallel multi-agent sweeps, leave `pnpm-lock.yaml` untouched in worker
  branches and refresh it once at merge.

### 4. Local noise and repo clutter

- Remove tracked junk files (`.DS_Store`, `*.orig`, `*.bak`, `*.tsbuildinfo`,
  scratch logs) and add missing patterns to `.gitignore`.
- Remove dead `package.json` scripts and orphan files in `scripts/` that point
  to deleted apps or packages.
- Delete leftover migration shims (retired ORM, GraphQL, REST, or framework
  adapters with zero callers) and verified commented-out code blocks.
- Remove dead CI workflow jobs, broken path filters, and stale ignores in
  `knip.jsonc` or `fallow.json` for deleted workspaces so future scans stay
  accurate.

### 5. Build and check speed quick wins

Apply low-risk repo hygiene fixes when spotted during the sweep:

- `tsconfig*.json`: enable `skipLibCheck: true`, set `incremental: true` with a
  dedicated `tsBuildInfoFile` when safe, and exclude `.next`, `dist`, and
  generated outputs so `tsc` does not walk build artifacts.
- `turbo.json`: tighten `inputs` and `outputs`, remove dead tasks, and declare
  env keys cleanly so caches hit reliably.
- Framework and test configs: add large icon/UI barrels to
  `optimizePackageImports`, cap test worker counts and `testTimeout` in Vitest
  or Jest so suites cannot hang, and drop redundant build or lint plugins.

Escalate deep Docker/CI cache architecture to `/build-speed` and dev server or
client bundle profiling to `/project-optimisation`.

## Phase 4: Verify and report

Run the full verification gate after the final pass:

```bash
# Re-run the baseline scanner and generate an exact before/after diff
S=~/.claude/skills/code-prune/scripts
node "$S/prune-scan.mjs" . --json > /tmp/code-prune-after.json
node "$S/prune-scan.mjs" --diff /tmp/code-prune-before.json /tmp/code-prune-after.json
```

Then run the repo's real checks and time each one:

1. `typecheck` (all workspaces)
2. `lint`
3. `test` (record pass/skip/fail counts)
4. `build` (all affected apps and packages)
5. Static dead-code check (`pnpm dead-code` / `npx knip` / `fallow`)

Confirm `git status --porcelain` shows no unexpected leftover files and every
commit touches only intended paths with clean conventional messages.

Report:

1. **Before/after table:** source files, source LOC, test files, skipped/dead
   tests, unused files/exports/deps from static analysis, and wall-clock
   timings for typecheck, lint, test, and build.
2. **Commits:** SHA, concern, and counts per commit.
3. **Needs decision:** ambiguous files, skipped tests, schema tables, or legacy
   configs left untouched with `file:line` and why they need a human call.
4. **Unverified checks:** state plainly anything not run (for example a live
   deploy or production runtime path).

## Writing gate

Run `~/.claude/skills/unslop/SKILL.md` on every report, commit message, and
comment produced during a sweep. Use plain active prose and zero em dashes
(U+2014) or en dashes (U+2013).
