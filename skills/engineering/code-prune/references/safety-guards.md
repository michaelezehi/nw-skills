# Safety guards for code-prune

Static analyzers miss dynamic dispatch, file-system conventions, and config-time
string references. Check the relevant section below before deleting any
flagged file, export, dependency, or asset.

## 1. String-dispatched and runtime-resolved APIs

TypeScript and tree-shakers cannot trace string keys or untyped RPC proxies.
Deleting a target still passes `tsc --noEmit` and breaks production at runtime.

| Pattern | Example | Required check before deleting |
|---|---|---|
| Convex `anyApi` | `api.users.getProfile` called via `anyApi` | Search the whole repo (`apps/`, `packages/`, `scripts/`) for both `getProfile` and `users:getProfile` / `api.users` |
| Convex internal & scheduled | `internal.billing.sync`, `ctx.scheduler.runAfter` | Search `convex/crons.ts`, `convex/http.ts`, `convex/`, and `scripts/` for the function name and module path |
| Convex HTTP & webhooks | `http.route({ path: "/webhook/...", handler })` | Check `http.ts` plus external webhook docs and `CLAUDE.md` |
| Seeders & ops scripts | `_admin/`, `scripts/seed*`, `npx convex run` | Search `package.json`, `scripts/`, `.github/`, and docs for CLI invocation strings |
| GraphQL / tRPC / REST strings | `fetch('/api/...')`, `useQuery(['key'])` | Search for the URL path segment, not only the handler symbol |
| Python / Go / Rust reflection | `getattr`, `importlib`, Django URL strings, `#[serde]` | Search for the bare string name across code, templates, and config files |

## 2. File-system routers and framework special files

Never delete these files solely because a static analyzer reports zero imports.
Verify the route itself is retired first.

- **Next.js App Router:** `page.*`, `layout.*`, `template.*`, `loading.*`,
  `error.*`, `global-error.*`, `not-found.*`, `default.*`, `route.*`,
  `middleware.*`, `proxy.*`, `instrumentation.*`, `opengraph-image.*`,
  `twitter-image.*`, `icon.*`, `apple-icon.*`, `robots.*`, `sitemap.*`,
  `manifest.*`, `mdx-components.*`.
- **Next.js Pages Router:** `pages/**`, `_app.*`, `_document.*`, `_error.*`.
- **Expo Router:** `_layout.*`, `+not-found.*`, `+html.*`, `index.*`.
- **Vite / SvelteKit / Remix / Astro:** `+page.*`, `+layout.*`, `+server.*`,
  `root.*`, `entry.client.*`, `entry.server.*`, `src/pages/**`.
- **Storybook / Playwright / Vitest setup:** `*.stories.*`, `vitest.setup.*`,
  `global-setup.*`, `playwright.config.*`.

## 3. Dynamic imports and CSS/HTML string references

Static analyzers often flag targets of dynamic imports or non-JS references:

- Template-literal imports: ``import(`./locales/${lang}.json`)`` or
  `require.context(...)`. Search for the directory prefix as well as the
  filename.
- `next/dynamic(() => import(...))` and `React.lazy(() => import(...))`.
- CSS `@import`, `@font-face` `url(...)`, and Tailwind `content` globs.
- HTML and metadata strings: favicons, `manifest.json`, OG images, email
  template asset URLs, and `/audio/` or `/images/` runtime paths built from IDs.

## 4. Indirect dependencies in package.json

`knip` and `depcheck` frequently flag packages loaded indirectly by tooling.
Before removing any dependency, grep configs and scripts for the package name
and its binary name:

- Tailwind plugins (`tailwindcss`, `@tailwindcss/*`, `tailwindcss-animate`,
  `@tailwindcss/typography`) and PostCSS plugins (`autoprefixer`, `postcss`).
- ESLint plugins, parsers, and shareable configs (`eslint-config-*`,
  `eslint-plugin-*`, `@typescript-eslint/*`).
- Next.js, Vite, Rollup, tsup, Babel, SWC, and Webpack loaders/plugins.
- CSS-only imports (`@import "tw-animate-css"`, font packages like
  `@fontsource/*`, reset stylesheets).
- Type-only packages (`@types/*`) referenced via `tsconfig.json` `types` arrays
  or ambient globals.
- Binaries invoked in `package.json` scripts, `.github/workflows/*.yml`,
  `Dockerfile*`, `Makefile`, or git hooks (`.husky/`).
- Peer dependencies required at runtime by another direct dependency.

## 5. Database schemas, migrations, and infrastructure

Do not drop or delete these automatically during a code prune:

- Database tables or Convex `defineTable` entries (live rows may exist; route
  Convex table pruning to `/convex-prune` or list under **Needs decision**).
- Docker Compose services behind opt-in profiles (such as `infra` or `backup`
  retained as recovery safety nets).
- Production env file fallbacks in deploy scripts unless proven migrated.
- Tracked legal notices, compliance fixtures, or golden test corpora.

## 6. Decision rule

| Proof level | Action |
|---|---|
| Zero static imports, zero dynamic/string matches, not a special framework file, no retention rule | Delete in a focused commit |
| Uncertain caller, half-built feature, inactive route with unclear product status, or data-bearing table | Keep untouched and add to **Needs decision** |
| Active dynamic caller, framework entrypoint, indirect config dep, or explicit retention rule | Keep and note why if flagged by static tools |
