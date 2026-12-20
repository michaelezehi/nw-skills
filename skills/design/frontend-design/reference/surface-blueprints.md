# Surface blueprints and cross-provider workflow

Distilled from current guidance across Anthropic (`frontend-design`), OpenAI Codex (`AGENTS.md` design contracts), Google Stitch (PTCF, layered passes, edge-case states), Vercel Web Interface Guidelines, Linear/Stripe/Vercel product craft, and anti-slop UI reviews.

## Auth and sign-in

The screen a returning user sees most often. Cut friction to zero.

- **No Sign in / Sign up tabs.** Tabs add friction and force people to guess whether they already have an account. Offer one clean path, with one quiet switch link in the footer.
- **Primary OAuth stacked full-width.** Place Google (and Apple when configured; role-scoped providers like LinkedIn only where relevant) as full-width buttons at the top so labels never truncate and badges have room.
- **Collapse email into a button.** Show `Continue with email` beneath social sign-in. Clicking it hides the other options and opens the **full** email form immediately (email, password, forgot password, remember me, submit button, and one-time code switch), with a quiet `Other sign-in options` link to go back. Never show an open email input with hidden password or submit fields that jump in as the user types.
- **Skip the chooser when email is known.** Prefilled invite links, `EMAIL_EXISTS` redirects, and hosts with no OAuth provider open directly to the full email form.
- **`Last used` badge.** Store the previous sign-in method in `localStorage` (read via `useSyncExternalStore` with an SSR-safe `null` server snapshot) and pin a small `Last used` pill on that button.
- **Remove container clutter.** Keep the heading crisp; drop cheesy taglines and multi-sentence promos inside the form pane. Pair with real artwork on desktop and grounded vertical spacing on mobile so primary controls sit in the reachable zone.
- **Keep legal links at the bottom.** Render `Privacy policy` and `Terms of service` quietly below the form using the host's own URLs (omit them when a white-label host has not set its own URLs).
- **Preserve destination and show contextual errors.** Keep `returnTo` intact through OAuth and email flows. Render inline errors near the failing action (`Incorrect password. Forgot it?`), never developer error codes.

## Pricing pages

Treat pricing as a product surface, not a marketing flyer.

- **Three clear tiers.** Anchor each tier to a distinct buyer stage (for example Starter, Pro, Enterprise) and visually separate the recommended plan through border, surface tone, or elevation rather than loud cheap badges.
- **Top differentiators on cards, full matrix below.** Each card shows only the 4 to 7 features that help a buyer pick a tier; move the full checklist into a separate comparison table grouped by category (Core, Security, Support).
- **Large, legible price figures.** Set the price clearly with `tabular-nums`, explicit billing cadence (`/month`, `/seat`), and zero visual clutter around the figure.
- **Billing toggle with explicit savings.** Pair monthly and annual toggles with the exact calculated savings (`Save 20%`, or exact currency amount) right on the toggle.
- **Action-specific button labels.** Replace vague `Get started`, `Submit`, or `Continue` buttons with what pressing does (`Start 14-day trial`, `Choose Pro`, `Book a demo`).
- **Payment reassurance.** Place concrete trust lines close to the CTA (cancel anytime, no card required for trial, invoice or VAT support, security certifications you actually hold).

## Dashboards and data views

Aim for calm density: fewer decorative elements, faster answers.

- **Answer the primary question first.** Put the north-star figure top-left in reading order and arrange remaining blocks by how often the user acts on them.
- **Tables beat filler charts.** Prefer crisp, sortable tables with inline actions over decorative pie, donut, or gauge charts. Use charts only when trend or comparison cannot be read faster in a table.
- **Kill gradient glows and ambient effects.** No radial background blooms, neon borders, glass blur noise, or shimmering accents behind KPI cards.
- **Real icons, never emoji.** Replace emoji headings and metric icons with the design system's icon set at consistent stroke weight.
- **Delete meaningless badges.** Keep badges only for state that changes a decision (overdue, blocked, live, failed). Drop decorative pill tags like `Overview`, `Analytics`, or `New` once stale.
- **Flatten nested cards.** Group inner items with whitespace, typography, and dashed or hairline dividers (`divide-dashed`, `border-t`). Never put a bordered or shadowed card inside another card.
- **Tight grouping and concentric radii.** Keep related label/value/delta items close together with generous outer padding, and match nested corner radii with `inner = max(0px, outer - padding - border)`.
- **Stop looping decorative animations.** No infinite pulse, float, bounce, or gradient-shift animations on resting dashboards. Animate only state transitions and real active loading indicators.

## Cross-provider build workflow

Synthesized from Anthropic, OpenAI Codex, Google Stitch, and Vercel Web Interface Guidelines:

1. **Separate direction from code (OpenAI Codex, Anthropic).** Lock tokens (`DESIGN.md` or the design system), font pairing, colour strategy, and any visual reference before editing components. Never let vague words like "modern" or "clean" stand in for explicit tokens and constraints.
2. **Build in layered passes (Google Stitch).** Pass 1: page structure and responsive breakpoints. Pass 2: real design-system components and content hierarchy. Pass 3: every edge state (loading skeleton, first-use empty, filtered empty, error, permission, locked/read-only). Pass 4: motion gate, focus states, and polish.
3. **One isolated edit target per pass.** When refining existing UI, adjust one component group or named pass at a time rather than rewriting unrelated sections.
4. **No fake happy-path data.** Use realistic product labels, names, and lengths (including long German/French strings and edge-case numbers) to catch wrapping and overflow early. Never ship `Lorem Ipsum` or made-up testimonials.
5. **Terse `file:line` audits (Vercel Web Interface Guidelines).** When asked to review or audit UI, report findings as concise `file:line` violations with the concrete fix, checking semantic HTML, keyboard focus, form labels and `Enter` submit, `16px` mobile inputs, `aspect-ratio`/dimensions for CLS, 44 px targets, and WCAG AA contrast.
