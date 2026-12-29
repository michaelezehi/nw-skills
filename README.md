# NW skills

New Ward skills: agent skills and slash commands for Claude Code that I use on every project.

Most are my own. Some started as other people's skills and now carry my changes, mostly an unlazy completion gate and plain-writing rules wired in. Each one is marked in the tables below.

## Install

### Claude Code plugin

```bash
claude plugin marketplace add michaelezehi/nw-skills
claude plugin install nw-skills@nw-skills
```

Plugin skills and commands are namespaced, so `/research` becomes `/nw-skills:research`.

### skills.sh

```bash
npx skills@latest add michaelezehi/nw-skills
```

This copies editable skill folders into your project or `~/.claude/skills`.

### By hand

Copy any folder under `skills/<category>/` into `~/.claude/skills/`, and any file under `commands/` into `~/.claude/commands/`.

Several skills point at `~/.claude/skills/unlazy/scripts/gate-check.mjs` and `~/.claude/skills/unslop/SKILL.md`. Install unlazy and unslop first if you take only a few.

## Skills (54)

### Engineering

| Skill | What it does | Origin |
|---|---|---|
| [`agent-reach`](skills/engineering/agent-reach/SKILL.md) | See, hear and read what a link points at when built-in fetch can't: full transcripts of YouTube videos, Instagram reels, TikTok and X video (subtitles or local Whisper), plus read-only search and read across 14 platforms through the Agent Reach CLI. | Modified from [EdisonChenAI/agent-reach](https://github.com/EdisonChenAI/agent-reach) and [Panniantong/Agent-Reach](https://github.com/Panniantong/Agent-Reach) |
| [`app-user-journey`](skills/engineering/app-user-journey/SKILL.md) | Scan a codebase for every user role and map each one's real journey, registration, onboarding, the day-one surface, and a proposed leaner path, then ship it as an... | Original |
| [`build-speed`](skills/engineering/build-speed/SKILL.md) | Audit and fix any project's build + deploy pipeline for speed, kill cache-busting, move builds off the deploy box into CI, wire registry pull mode, and prove every... | Original |
| [`code-prune`](skills/engineering/code-prune/SKILL.md) | Prune dead files, unused exports, dead tests, unused dependencies, orphaned assets, and local repo noise with dynamic-dispatch safety checks and before/after timings. | Original |
| [`code-tune`](skills/engineering/code-tune/SKILL.md) | Map one or more repos with CodeGraph into an interactive HTML flow explorer, tune codegraph.json, break circular imports, split oversized monoliths, and fix Convex and React/Next.js runtime bottlenecks with verified before/after scorecards, as `/code-tune` in agents or `code-tune` in a terminal. | Original |
| [`convex-backup-cron`](skills/engineering/convex-backup-cron/SKILL.md) | Install a 4x-daily production backup cron for Convex + DigitalOcean Spaces projects. | Original |
| [`dbs`](skills/engineering/dbs/SKILL.md) | Alias for deployment-build-speed. | Original |
| [`deployment-build-speed`](skills/engineering/deployment-build-speed/SKILL.md) | Install the fast-ship pattern in a Docker project: rebuild only the images whose inputs changed, pull CI-built images, fall back to the on-server build, keep no registry token on the server. | Original |
| [`fasta`](skills/engineering/fasta/SKILL.md) | Find what is slow in any project with [Fast Anything](https://github.com/EL4CTEO/fast-anything), test fixes in private copies and write a colourful HTML report in plain words, with patches and technical detail one click away. | Original, runs a pinned Fast Anything 4.0.1 |
| [`og`](skills/engineering/og/SKILL.md) | Install a dynamic Open Graph / Twitter social card route into a Next.js project. | Original |
| [`own-goal`](skills/engineering/own-goal/SKILL.md) | Run a goal or a whole PRD to completion: a verifiable completion condition worked in a loop until met, with an accountability record and a /reviewer gate. | Original |
| [`pr-review`](skills/engineering/pr-review/SKILL.md) | Review any GitHub pull request with proof: isolate in a git worktree, run tests and the app, verify bug fixes with base reproduction and revert checks, deduplicate against review bots, render an optional HTML report, and post only the findings you pick. | Original |
| [`project-optimisation`](skills/engineering/project-optimisation/SKILL.md) | Find and fix why a JS/TS monorepo is slow, from dev server memory to first-load JS per route: measure, fan out by cause, fix in parallel, re-measure, ship through staging. | Original |
| [`qa-cases`](skills/engineering/qa-cases/SKILL.md) | Generate a shareable QA test case .md document for the current project. | Original |
| [`rea`](skills/engineering/rea/SKILL.md) | Guided first look at REA (Reverse Engineer Anything): check the install, pin the MCP to a supported Node, run a static demo on an Electron app, binary or site, and explain what came back. | Original, for [morluto/rea](https://github.com/morluto/rea) |
| [`switch-git-profile`](skills/engineering/switch-git-profile/SKILL.md) | List the GitHub CLI accounts you are logged in to and switch the active one, as `/switch-git-profile` in Claude or `sgp` in a terminal. | Original |
| [`terminal-upgrade`](skills/engineering/terminal-upgrade/SKILL.md) | Turn `pnpm dev` / `npm run dev` / `yarn dev` / `bun dev` in every repo on the machine into Devdeck, a calm live terminal dashboard. | Original |
| [`ts-upgrade`](skills/engineering/ts-upgrade/SKILL.md) | Move a repo's type checking to TypeScript 7, the native compiler, without breaking ESLint, tsup, Next, Expo, Remotion, Convex, CI or Docker builds, and measure before and after. | Original |
| [`unlazy`](skills/engineering/unlazy/SKILL.md) | Prove completion with gate files and runnable checks, on long unattended runs or on request. | Modified from [Leonxlnx/unlazy](https://github.com/Leonxlnx/unlazy) |
| [`vercel-react-best-practices`](skills/engineering/vercel-react-best-practices/SKILL.md) | React and Next.js performance optimization guidelines from Vercel Engineering. | Modified from [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) |
| [`walkthrough`](skills/engineering/walkthrough/SKILL.md) | Add a guided walkthrough to any web app, one story per user role plus feature stories: a story bar with arrow keys and a story picker, a focus light on the one control each step is about, a journey reader that moves clear of what it explains with "show me how to get there", split prompt cards, a spoken narrator the viewer can mute (also added to an existing tour), and an optional demo tier... | Original |
| [`waterfall-control`](skills/engineering/waterfall-control/SKILL.md) | Wire a voice-driven visual browser copilot into any HTML or web app using a Rust oxc capture CLI, Rust-to-WASM guardrail core, Shadow DOM Top Layer cursor, and confirmation-gated voice FSM. | Original |

### Design and frontend

| Skill | What it does | Origin |
|---|---|---|
| [`apple-design`](skills/design/apple-design/SKILL.md) | Apple's approach to interface design and fluid, physical motion, translated for the web. | Modified from [emilkowalski/skill](https://github.com/emilkowalski/skill) |
| [`awsome-video`](skills/design/awsome-video/SKILL.md) | Studio-agency video director skill combining anti-slide laws, 16 film frameworks, a 3-second thumb-stop proof gate, and 6 production engines (Three.js PBR/bloom, living UI GSAP/HyperFrames, Vox collage, procedural painting/SVG, live-action Muse 2 hybrids, and Remotion Shotcraft). | Original, synthesized from 11 security-audited open-source repos |
| [`brandkit`](skills/design/brandkit/SKILL.md) | Premium brand-kit image generation skill for creating high-end brand-guidelines boards, logo systems, identity decks, and visual-world presentations. | Modified from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`click-burst`](skills/design/click-burst/SKILL.md) | Adds a performant click-triggered full-viewport color burst transition (scale + opacity only, no animated blur). | Original |
| [`design-taste-frontend`](skills/design/design-taste-frontend/SKILL.md) | Anti-slop frontend rules for LANDING PAGES, PORTFOLIOS, and MARKETING REDESIGNS: reads the brief, infers direction, ships interfaces that do not look templated, with... | Modified from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`emil-design-eng`](skills/design/emil-design-eng/SKILL.md) | Emil Kowalski's design-engineering philosophy, animation decisions, springs, gestures, component feel, and the invisible details that make software feel great. | Modified from [emilkowalski/skill](https://github.com/emilkowalski/skill) |
| [`fed`](skills/design/fed/SKILL.md) | Alias for frontend-design. | Original |
| [`find-animation-opportunities`](skills/design/find-animation-opportunities/SKILL.md) | Search a codebase or UI for places that don't animate but should, and reject everything that shouldn't. | Modified from [emilkowalski/skill](https://github.com/emilkowalski/skill) |
| [`frontend-design`](skills/design/frontend-design/SKILL.md) | The main frontend skill. Distinctive, production-grade UI with high craft in typography, layout, colour and motion. | Original |
| [`iconize`](skills/design/iconize/SKILL.md) | Extract individual icons from sprite sheets into named, square PNG files organized by category. | Original |
| [`image-to-code`](skills/design/image-to-code/SKILL.md) | Alias for imagegen-frontend-web (image-first web flow: generate section images, then code them). | Modified from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`imagegen-frontend-mobile`](skills/design/imagegen-frontend-mobile/SKILL.md) | Premium mobile app screen concept images, iOS, Android, and cross-platform screens and multi-screen flows (onboarding, auth, home, profile, settings, chat, commerce,... | Modified from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`imagegen-frontend-web`](skills/design/imagegen-frontend-web/SKILL.md) | The image-first WEB flow, generate one premium horizontal reference image per section (hero, landing page, marketing site, product page, portfolio), deeply analyze... | Modified from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`impeccable`](skills/design/impeccable/SKILL.md) | Use when the user wants to design, redesign, shape, critique, audit, polish, clarify, distill, harden, optimize, adapt, animate, colorize, extract, or otherwise... | Modified from [pbakaus/impeccable](https://github.com/pbakaus/impeccable) |
| [`improve-animations`](skills/design/improve-animations/SKILL.md) | Survey a codebase's animation and motion code as a senior motion advisor, then produce a prioritized audit and self-contained implementation plans for other agents... | Modified from [emilkowalski/skill](https://github.com/emilkowalski/skill) |
| [`industrial-brutalist-ui`](skills/design/industrial-brutalist-ui/SKILL.md) | OPT-IN STYLE PRESET, use ONLY when the user explicitly asks for brutalist / industrial / Swiss-print / terminal aesthetics, or names this skill. | Modified from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`minimalist-ui`](skills/design/minimalist-ui/SKILL.md) | OPT-IN STYLE PRESET, use ONLY when the user explicitly asks for a minimalist / Notion-like / warm-monochrome editorial look, or names this skill. | Modified from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`pick-ui-library`](skills/design/pick-ui-library/SKILL.md) | Pick the right library for a given frontend task from a curated, opinionated list, numbers, OTP inputs, charts, command menus, virtualization, drag and drop, toasts,... | Modified from [emilkowalski/skill](https://github.com/emilkowalski/skill) |
| [`prototype`](skills/design/prototype/SKILL.md) | Build multiple genuinely different versions of a UI piece you describe, rendered behind a visual picker so you can flip through them live and promote the one that... | Modified from [emilkowalski/skill](https://github.com/emilkowalski/skill) |
| [`redesign-existing-projects`](skills/design/redesign-existing-projects/SKILL.md) | Upgrades existing websites and apps to premium quality. | Modified from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`review-animations`](skills/design/review-animations/SKILL.md) | Reviews animation and motion code against a high craft bar derived from Emil Kowalski's design engineering philosophy. | Modified from [emilkowalski/skill](https://github.com/emilkowalski/skill) |
| [`sketches`](skills/design/sketches/SKILL.md) | Hand-drawn SVG sketch/doodle system with a growing, brand-themeable repertoire. | Original |
| [`stitch-design-taste`](skills/design/stitch-design-taste/SKILL.md) | Semantic Design System Skill for Google Stitch. | Modified from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) |
| [`the-broadside`](skills/design/the-broadside/SKILL.md) | Install the broadside editorial slide-deck design system into the current React/Next.js project. | Original |
| [`the-stripe-modal`](skills/design/the-stripe-modal/SKILL.md) | Install the editorial-press design system (surface card + slide-in modal flow + hero empty state) into the current React/Next.js project. | Original |
| [`ui-ux-pro-max`](skills/design/ui-ux-pro-max/SKILL.md) | UI/UX design intelligence for web and mobile. | Modified from [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) |

### Writing

| Skill | What it does | Origin |
|---|---|---|
| [`copy-panel-rewrite`](skills/writing/copy-panel-rewrite/SKILL.md) | Rewrite every string in a product in plain language, then let three blind, research-backed judge panels decide each change (2 of 3 wins, ranking round for splits), apply the verdicts in code and publish a tabbed report. | Original |
| [`humanizer`](skills/writing/humanizer/SKILL.md) | Rewrite AI-sounding text so it reads like the writer without changing what it says. | Modified from [blader/humanizer](https://github.com/blader/humanizer) |
| [`rnd`](skills/writing/rnd/SKILL.md) | Create a shareable internal R&D page from a team brief, a votable consensus spec with a participant intro gate (--consensus), a screen-by-screen product build deck... | Original |
| [`unslop`](skills/writing/unslop/SKILL.md) | Cut AI tells from any writing. | Original |
| [`writing-clearly-and-concisely`](skills/writing/writing-clearly-and-concisely/SKILL.md) | Strunk companion for prose humans will read. | Modified from [softaworks/agent-toolkit](https://github.com/softaworks/agent-toolkit) |

### Strategy

| Skill | What it does | Origin |
|---|---|---|
| [`gtm`](skills/strategy/gtm/SKILL.md) | Go-to-market toolkit for any project: `/gtm` lists twelve sub-commands (validate, feature, brief, competitors, personas, interviews, mvp, pricing, plan, metrics, fundraise, deck); each run reads what the project knows, sources every outside claim and hands back a black-and-white PDF with a designed cover; `/gtm on <repo>` runs the whole review into one PDF, and `/gtm:all` or `/gtm:pricing` (one command per sub-command) run from any repo. | Modified from [emotixco/claude-skills-founder](https://github.com/emotixco/claude-skills-founder) |

## Commands

| Command | What it does |
|---|---|
| `/cf` | Force-continue a context-exhausted session. |
| `/ch` | Handoff continuity mode: numbered task list, accountability record with every question and decision, optional HTML summary. |
| `/fd-ch` | Frontend design run with reconnaissance, a quality gate and an accountability record, built on the frontend-design skill. |
| `/pr` | Read every PR review comment, fix what is actionable, and reply to each one. |
| `/pr-review` | Review any GitHub PR in a worktree with tests, live app checks, bug-fix revert proof, bot deduplication, optional HTML report, and user-gated posting. |
| `/prd-ch` | Create a PRD fast and well. |
| `/research` | Deep research on any topic. |
| `/reviewer` | Full audit and fix pass on the current task's changes, using any review skills installed on your machine (never Greptile or CodeRabbit). |

## Mods

Claude Code mods (plugins with function hooks) in `mods/`. Each one installs on its own from this marketplace:

```bash
claude plugin marketplace add michaelezehi/nw-skills
claude plugin install savvy-progress@nw-skills
```

| Mod | What it does | Origin |
|---|---|---|
| [`savvy-progress`](mods/savvy-progress/README.md) | Progress bar above the prompt and an agents panel (`/agents-info`) with each subagent's model, context, cost, time and current call, a live list of what the main thread is doing, and a strip of recent file activity that closes itself. While nobody works a pixel crab passes the time there: it juggles, fishes, skates, paints and more, at random. While Claude works, it crosses a small 8-bit world with a land for each kind of work and reaches a castle when the turn is answered. `/week` lists your ten busiest areas and ideas for what to do next. The panel opens when work starts; closing it leaves a slim strip at the top right to open it again or clear stale entries. Draws in 24-bit colour in any truecolor terminal (Warp, iTerm2, Ghostty, WezTerm, kitty) as well as on the desktop. | Modified from [johnnyvizz/claude-kit](https://github.com/johnnyvizz/claude-kit) |
| [`agent-bar`](mods/agent-bar/hooks/register.tsx) | Turns the savvy-progress bar on for every task: todos, tasks and subagent launches become its rows. Steps aside when a skill reports its own plan. Needs `savvy-progress`. | Original |
| [`guard-rails`](mods/guard-rails/hooks/register.tsx) | Denies git commands that sweep other agents' work (`git add -A`, `commit -a`, stash, reset, clean, restore, checkout) and dashes in commit or PR text. | Original |
| [`session-pane`](mods/session-pane/hooks/register.tsx) | `/session-pane` opens a pane with the files changed this session as a tree and the latest 50 tool calls. | Original |
| [`turn-chime`](mods/turn-chime/hooks/register.tsx) | A toast and a chime when a turn that ran a minute or longer finishes. | Original |
| [`readout`](mods/readout/hooks/register.tsx) | Folds two or more `**label:** text` lines in a reply into rows with dashed lines between: a coloured chip and the first sentence, a click opens the rest and turns the other rows zinc, failures get a warning icon and a red chip. | Original |
| [`paste-view`](mods/paste-view/hooks/register.tsx) | A log pasted into a prompt draws as a card with its kind, line and error counts, coloured lines and the middle folded; your words sit under it as a chat line with a cyan bar. Bash output lines take error and warning colours, a strip lifts out errors hidden in the fold with the exit code, and task and agent notices draw as one row with a status bar. | Original |
| [`tracker`](mods/tracker/hooks/register.tsx) | Draws a fence tagged `tracker` as a progress card: a title with a status dot and a count pill, a gradient bar, a metric line, then numbered steps split by dashed rules with badge pills. A click on a step opens its detail line. Only the newest card is drawn whole; earlier ones fold to a line. | Original |
| [`callouts`](mods/callouts/hooks/register.tsx) | Holds everything a reply marks for you (`> [!ACTION]`, `[!ASK]`, `[!INPUT]`, `[!SECRET]`, `[!REVIEW]`) in one card above the prompt (under the newest reply while that panel is hidden), with round buttons and the `(recommended)` option first and filled. A note typed on the card reaches Claude while it works. `/buttons` picks round, pill or flat. | Original |
| [`calm`](mods/calm/README.md) | Folds earlier replies to a line, quiets meters and suggestions while Claude works or waits on you, rounds other mods' buttons above the prompt, and lays out the Plan pane as spaced sections. List it first in `enabledPlugins`. | Original |
| [`roomy`](mods/roomy/README.md) | Draws a reply's tables, simple charts and code as themed, padded panels, with a blank row between blocks. `/tables` picks a theme and a variant. List it, `readout` and `tracker` before any mod that draws whole replies, such as skins. | Original |
| [`canvas`](mods/canvas/README.md) | Draws a quiet pixel scene (night, reef, garden, snow, sakura, autumn, city, space or arcade) in the terminal's blank cells behind the chat, moving only while Claude works, and a pixel welcome screen. `/canvas` picks the scene. | Original |
| [`flags`](mods/flags/README.md) | Plants a numbered pixel checkpoint flag beside each message you type, folds long ones once you send the next, and puts arrows and a list above the prompt to jump between them. Option+↑ and Option+↓ do it from the keyboard, `/flag 3` by number. | Original |
| [`swarm`](mods/swarm/README.md) | Draws a session's agents as a hive: a Claude crab per agent, cell edges that fill as work gets done, and a timeline that replays the run. Click a cell for that agent's page: what it is doing now, every call it made, and its answer. `/swarm` opens it; `/swarm <task>` also asks Claude to split the task across agents. | Original |

The skills and commands report to the progress panel by the rules in [`references/progress-panel.md`](references/progress-panel.md). Copy it to `~/.claude/references/`. Without savvy-progress installed they skip it.

Any video skill that shows software on screen (a screen recording, product walkthrough or UI demo) moves the camera by [`references/video-zoom-flow.md`](references/video-zoom-flow.md): push in on a click now and then, pan between nearby clicks, hold, ease back out, blur only while the camera moves. It carries the tuned numbers and recipes for ffmpeg, Remotion and Hyperframes. For high-energy product journeys and explainers, pair it with [`references/video-kinetic-edit.md`](references/video-kinetic-edit.md) (3D perspective stages, whip-pan directional blur, macro button punch-ins, voice-synced prompt bars, comparison bars and odometer stat slams). Copy both to `~/.claude/references/`.

## Handoff hooks (optional)

`/ch`, `/fd-ch` and `/prd-ch` hand work over to a fresh session when context runs low. That needs three hooks in `hooks/`:

- `context-monitor.sh` warns at about 70 and 90 percent context use.
- `precompact.sh` writes `.claude/handoffs/current.md` (todos and modified files) before compaction.
- `session-start.sh` feeds that handoff back in when the next session starts.

They are not switched on by installing the plugin. To use them, copy the scripts to `~/.claude/hooks/` and add this to `~/.claude/settings.json`:

```json
{
  "hooks": {
    "PostToolUse": [{ "hooks": [{ "type": "command", "command": "~/.claude/hooks/context-monitor.sh" }] }],
    "PreCompact": [{ "hooks": [{ "type": "command", "command": "~/.claude/hooks/precompact.sh" }] }],
    "SessionStart": [{ "hooks": [{ "type": "command", "command": "~/.claude/hooks/session-start.sh" }] }]
  }
}
```

Without them the commands still run; you just lose the automatic handoff.

## Licence

My own skills and commands are MIT, see [LICENSE](LICENSE). Modified skills keep their upstream licence and credit; see [NOTICE.md](NOTICE.md).
