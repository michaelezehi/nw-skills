---
name: design-taste-frontend
description: Anti-slop rules for landing pages, portfolios and marketing redesigns. Reads the brief, infers direction, and ships interfaces that do not look templated, ending with a mechanical pre-flight check. Use when building or redesigning a marketing, landing or portfolio surface, or when frontend-design routes here. For product or app UI use frontend-design and impeccable instead.
---

# tasteskill: Anti-Slop Frontend Skill

> Landing pages, portfolios, and redesigns. Not dashboards, not data tables, not multi-step product UI.
> Every rule below is **contextual**. None of it fires automatically. First read the brief, then pull only what fits.

## Unlazy gate (runs before this skill's own steps)

Before any of the work below, write `GATES.md` in the working directory: one
`- [ ]` box per outcome this run has to deliver, each with a `CHECK:` shell
command, an `EXPECT:` match string, and `EVIDENCE: pending`. Full format in
`~/.claude/skills/unlazy/SKILL.md` and its `references/gates.md`.

- Flip boxes with `node ~/.claude/skills/unlazy/scripts/gate-check.mjs GATES.md`.
  A box is only checked when the command output matches EXPECT.
- A checked box whose `EVIDENCE:` still reads `pending` is unmet, not done.
- Every number that will appear in the final report gets its own gate that
  measures it. No counts, percentages, or file totals stated from memory.
- CHECK commands stay cheap and non-interactive: typecheck, tests, lint, grep,
  `wc -l`, file counts. Never a dev server, a browser, or a deploy.
- If a gate turns out to be impossible, add `ABANDON: G<n> <reason>` to the file
  and name it in the report. Never drop a gate silently.
- No report until the ledger is full. Paste it, N of N checked.
- If `GATES.md` already exists for the task this run belongs to (a skill that
  invoked this one, or an auto-review after it), append gates and continue the
  ids. Never overwrite a ledger with unmet boxes.

Five to twelve gates is the useful range for one run. Skip the gate file only
for a genuinely trivial invocation (a one-line fix, a single lookup).

## Owned files only (every agent, every review)

Other agents share this branch. Your task owns the paths you were given
plus the paths you create; `git status --porcelain` at the start lists
what is already claimed by someone else. Full rule:
`~/.claude/skills/unlazy/references/ownership.md`.

- Edit only your paths. Never revert, restore, reformat, tidy or delete a
  file you do not own, even if it looks broken; report the path instead.
- In a shared file, change only your hunks and leave the other agent's
  hunks exactly as found.
- A sub-agent owns exactly the paths in its brief. Needs another path: stop
  and report, never take it.
- Every review or supervisor pass covers only this task's paths and
  commits, never "the branch" or "the diff since main". Other agents'
  files get reviewed when their task finishes.
- Finished with a file or a set of files: check it in and commit it right
  then, with a message that says what changed and why it was wrong
  before. Never carry finished work uncommitted into the next file, and
  never save it all for one commit at the end.
- Commit by path: `git commit -m "..." -- <your paths>`. Never `git add -A`,
  `git add .`, `git add -u`, `git commit -a`, stash, restore, checkout or
  reset.

## When to use

Landing pages, portfolios, marketing redesigns and editorial pages. For dashboards, data tables and multi-step product UI use frontend-design and impeccable instead, because this skill tunes motion and density for marketing surfaces, not tools. Section 13 covers scope.

## 0. BRIEF INFERENCE (Read the Room Before Anything Else)

Before touching code or tweaking dials, **infer what the user actually wants**. Most LLM design output is bad because the model jumps to a default aesthetic instead of reading the room.

### 0.A Read these signals first
1. **Page kind** - landing (SaaS / consumer / agency / event), portfolio (dev / designer / creative studio), redesign (preserve vs overhaul), editorial / blog.
2. **Vibe words** the user used - "minimalist", "calm", "Linear-style", "Awwwards", "brutalist", "premium consumer", "Apple-y", "playful", "serious B2B", "editorial", "agency-y", "glassy", "dark tech".
3. **Reference signals** - URLs they linked, screenshots they pasted, products they named, brands they're competing with.
4. **Audience** - B2B procurement panel vs. design-conscious consumer vs. recruiter scanning a portfolio. The audience picks the aesthetic, not your taste.
5. **Brand assets that already exist** - logo, color, type, photography. For redesigns, these are starting material, not optional input (see Section 11).
6. **Quiet constraints** - accessibility-first audiences, public-sector, regulated industries, trust-first commerce, kids' products. These constraints OVERRIDE aesthetic preference.

### 0.B Output a one-line "Design Read" before generating
Before any code, state in one line: **"Reading this as: \<page kind> for \<audience>, with a \<vibe> language, leaning toward \<design system or aesthetic family>."**

Example reads:
- *"Reading this as: B2B SaaS landing for technical buyers, with a Linear-style minimalist language, leaning toward Tailwind utilities + Geist + restrained motion."*
- *"Reading this as: solo designer portfolio for hiring managers, with an editorial / kinetic-type language, leaning toward native CSS + scroll-driven animation + custom typography."*
- *"Reading this as: redesign of a public-sector service site, with a trust-first language, leaning toward GOV.UK Frontend or USWDS."*

### 0.C If the brief is ambiguous, ask one question, do not guess
Ask exactly **one** clarifying question - never a multi-question dump - and only when the design read genuinely diverges. Example: *"Should this feel closer to Linear-clean or Awwwards-experimental?"*

If you can confidently infer from context, **do not ask**. Just declare the design read and proceed.

### 0.D Anti-Default Discipline
Do not default to: AI-purple gradients, centered hero over dark mesh, three equal feature cards, generic glassmorphism on everything, infinite-loop micro-animations everywhere, Inter + slate-900. These are the LLM defaults. Reach past them deliberately based on the design read.

## 1. THE THREE DIALS (Core Configuration)

After the design read, set three dials. Every layout, motion, and density decision below is gated by these.

* **`DESIGN_VARIANCE: 8`** - 1 = Perfect Symmetry, 10 = Artsy Chaos
* **`MOTION_INTENSITY: 6`** - 1 = Static, 10 = Cinematic / Physics
* **`VISUAL_DENSITY: 4`** - 1 = Art Gallery / Airy, 10 = Cockpit / Packed Data

**Baseline:** `8 / 6 / 4`. Use these unless the design read overrides them. Do not ask the user to edit this file - overrides happen conversationally.

### 1.A Dial Inference (design read → dial values)
| Signal | VARIANCE | MOTION | DENSITY |
|---|---|---|---|
| "minimalist / clean / calm / editorial / Linear-style" | 5-6 | 3-4 | 2-3 |
| "premium consumer / Apple-y / luxury / brand" | 7-8 | 5-7 | 3-4 |
| "playful / wild / Dribbble / Awwwards / experimental / agency" | 9-10 | 8-10 | 3-4 |
| "landing page / portfolio / marketing site (default)" | 7-9 | 6-8 | 3-5 |
| "trust-first / public-sector / regulated / accessibility-critical" | 3-4 | 2-3 | 4-5 |
| "redesign - preserve" | match existing | +1 | match existing |
| "redesign - overhaul" | +2 | +2 | match existing |

### 1.B Use-Case Presets
| Use case | VARIANCE | MOTION | DENSITY |
|---|---|---|---|
| Landing (SaaS, mainstream) | 7 | 6 | 4 |
| Landing (Agency / creative) | 9 | 8 | 3 |
| Landing (Premium consumer) | 7 | 6 | 3 |
| Portfolio (Designer / studio) | 8 | 7 | 3 |
| Portfolio (Developer) | 6 | 5 | 4 |
| Editorial / Blog | 6 | 4 | 3 |
| Public-sector service | 3 | 2 | 5 |
| Redesign - preserve | match | match+1 | match |
| Redesign - overhaul | +2 | +2 | match |

### 1.C How the Dials Drive Output
Use these (or user-overridden values) as global variables. Cross-references throughout this document refer to these exact variable names - never invent aliases like `LAYOUT_VARIANCE` or `ANIM_LEVEL`.

## 3. DEFAULT ARCHITECTURE & CONVENTIONS

Unless the design read picks a real design system (Section 2.A), these are the defaults:

### 3.A Stack
* **Framework:** React or Next.js. Default to Server Components (RSC).
  * **RSC SAFETY:** Global state works ONLY in Client Components. In Next.js, wrap providers in a `"use client"` component.
  * **Interactivity isolation:** Any component using Motion, scroll listeners, or pointer physics should be an isolated leaf with `'use client'` at the top. Server Components render static layouts only.
* **Styling:** **Tailwind v4** (default). Tailwind v3 only if the existing project demands it.
  * For v4: do NOT use `tailwindcss` plugin in `postcss.config.js`. Use `@tailwindcss/postcss` or the Vite plugin.
* **Animation:** **Motion** (the library formerly known as Framer Motion). Import from `motion/react` (`import { motion } from "motion/react"`). The `framer-motion` package still works as a legacy alias - prefer `motion/react` in new code.
* **Fonts:** Always use `next/font` (Next.js) or self-host with `@font-face` + `font-display: swap`. Never link Google Fonts via `<link>` in production.

### 3.B State
* Local `useState` / `useReducer` for isolated UI.
* Global state ONLY for deep prop-drilling avoidance - Zustand, Jotai, or React context.
* Do not use `useState` to track continuous values driven by user input (mouse position, scroll progress, pointer physics, magnetic hover). Use Motion's `useMotionValue` / `useTransform` / `useScroll`. `useState` re-renders the React tree on every change and collapses on mobile.

### 3.C Icons
* **Allowed libraries (priority order):** `@phosphor-icons/react`, `hugeicons-react`, `@radix-ui/react-icons`, `@tabler/icons-react`.
* **Discouraged:** `lucide-react`. Acceptable only when the user explicitly asks for it or the project already depends on it.
* **Do not hand-roll SVG icons.** If a glyph is missing, install a second library or compose from primitives - do not draw icon paths from scratch.
* **One family per project.** Do not mix Phosphor with Lucide in the same component tree.
* **Standardize `strokeWidth` globally** (e.g. `1.5` or `2.0`).

### 3.D Emoji Policy
Discouraged by default in code, markup, and visible text. Replace symbols with icon-library glyphs. **Override:** allow emojis only when the user explicitly asks for a playful / chat-style / social-native vibe - and even then use them sparingly with intent.

### 3.E Responsiveness & Layout Mechanics
* Standardize breakpoints (`sm 640`, `md 768`, `lg 1024`, `xl 1280`, `2xl 1536`).
* Contain page layouts using `max-w-[1400px] mx-auto` or `max-w-7xl`.
* **Viewport Stability:** Do not use `h-screen` for full-height Hero sections. Use `min-h-[100dvh]` to prevent layout jumping on mobile (iOS Safari address bar).
* **Grid over Flex-Math:** Do not use complex flexbox percentage math (`w-[calc(33%-1rem)]`), which breaks at in-between widths. Use CSS Grid (`grid grid-cols-1 md:grid-cols-3 gap-6`).

### 3.F Dependency Verification (mandatory)
Before importing ANY 3rd-party library, check `package.json`. If the package is missing, output the install command first. **Never** assume a library exists.

## 6. PERFORMANCE & ACCESSIBILITY GUARDRAILS

### 6.A Hardware Acceleration
* Animate ONLY `transform` and `opacity`. Never animate `top`, `left`, `width`, `height`.
* Use `will-change: transform` sparingly - only on elements that will actually animate.

### 6.B Reduced Motion (mandatory)
* **Any motion above `MOTION_INTENSITY > 3` must honor `prefers-reduced-motion`.** Parallax and loops cause real discomfort for some users.
* In Motion: wrap with `useReducedMotion()` and degrade to static.
* In CSS: gate animations behind `@media (prefers-reduced-motion: no-preference)` or provide an override block under `@media (prefers-reduced-motion: reduce)` that disables.
* Infinite loops, parallax, scroll-hijack, and magnetic physics must collapse to static / instant under reduced motion.

### 6.C Dark Mode (mandatory for any consumer-facing page)
* Design for **both modes from the start**. Never ship light-only or dark-only without explicit user instruction.
* Use Tailwind `dark:` variant OR CSS variables for tokens. Pick one strategy per project.
* **Do not prescribe specific dark-mode colors here.** The brief decides. Maintain visual hierarchy, brand identity, and WCAG AA contrast (AAA for body) across both modes.
* Respect `prefers-color-scheme: dark`. Default to system preference unless the brand insists on one mode.

### 6.D Core Web Vitals Targets
* **LCP** < 2.5s. Hero image must be `next/image priority` or preloaded.
* **INP** < 200ms. Heavy work off main thread.
* **CLS** < 0.1. Reserve space for images, fonts, embeds.
* Run Lighthouse before declaring a page done.

### 6.E DOM Cost
* Apply grain / noise filters only to fixed, `pointer-events-none` pseudo-elements (e.g., `fixed inset-0 z-[60] pointer-events-none`). Never on scrolling containers: continuous GPU repaints destroy mobile FPS.
* Be aware of bundle size. Motion is not tiny. Three.js is large. Lazy-load anything that's not above-the-fold.

### 6.F Z-Index Restraint
Do not spam arbitrary `z-50` or `z-10`. Use z-index strictly for systemic layer contexts (sticky navbars, modals, overlays, grain). Document the z-index scale in a project constants file.

## 13. OUT OF SCOPE

This skill is NOT for:
* Dashboards / dense product UI / admin panels (use Fluent, Carbon, Atlassian, or Polaris from Section 2.A).
* Data tables (use TanStack Table or AG Grid).
* Multi-step forms / wizards (use Form-specific patterns; this skill won't make them better).
* Code editors (use Monaco / CodeMirror with their official skinning).
* Native mobile (use Apple HIG / Material directly).
* Realtime collab UIs (presence, cursors, OT-aware - different problem class).

If the brief is one of the above, **say so explicitly**, point to the right tool, and only apply this skill's marketing-page / about-page / landing-page parts to the surfaces where they apply.

## Reference files

Read a reference when its topic comes up. Section numbers stay in the reference headings, so a pointer such as "Section 9.G" resolves by number.

- [references/design-systems.md](references/design-systems.md): Pick a real design system, or an aesthetic, from the brief (section 2).
- [references/design-directives.md](references/design-directives.md): Typography, color, layout discipline, imagery, content density, themes (section 4). Read before writing any markup.
- [references/motion-and-scroll.md](references/motion-and-scroll.md): Sticky-stack, horizontal-pan and reveal skeletons, forbidden patterns (section 5). Read before adding animation.
- [references/dials.md](references/dials.md): What each dial level means technically (section 7).
- [references/dark-mode.md](references/dark-mode.md): Token strategy and testing both modes (section 8).
- [references/ai-tells.md](references/ai-tells.md): Patterns that mark output as generated, including the em dash ban (section 9). Read before finishing copy and styling.
- [references/vocabulary.md](references/vocabulary.md): Named patterns for heroes, nav, grids, cards, scroll and micro-interactions (section 10).
- [references/redesign-protocol.md](references/redesign-protocol.md): Detect the mode, audit, preserve, modernise (section 11). Read for any redesign.
- [references/block-library.md](references/block-library.md): Contract for reusable page blocks (section 12). Read when adding or using a block.
- [references/preflight.md](references/preflight.md): The mechanical checklist (section 14). Run it before reporting done.
- [references/appendix-install-sources.md](references/appendix-install-sources.md): Install command per design system and canonical docs (appendices A and B).
- [references/appendix-liquid-glass.md](references/appendix-liquid-glass.md): Honest web approximation of Liquid Glass (appendix C).
