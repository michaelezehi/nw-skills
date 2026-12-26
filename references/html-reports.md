# HTML report and page structure

All standalone HTML reports, scorecards, audits, summaries, briefings, and comparison pages follow this clean editorial band structure. Accent colour may change per report or product; the typography, band rhythm, whitespace, and dashed-rule hierarchy stay the same.

## Visual system

- **Light-first with automatic dark mode.** Use `color-scheme: light dark` and `light-dark(...)` tokens. Pure white `#fff` page background in light mode (`#0a0d18` or hue-matched deep ink in dark mode), near-black ink `#0c1020`, muted slate copy.
- **One accent hue per report.** Pick one saturated colour for `--strip` and `--accent` (cobalt `#1240e0`, forest `#0d7a52`, terracotta `#c2410c`, plum `#6d28d9`, teal `#0f766e`). Derive every secondary token from that hue:
  - `--zone`: pale tint of the accent hue for alternating full-bleed bands.
  - `--line`: soft tinted rule colour for `1px dashed` dividers.
  - `--mid`: mid-tone of the accent hue for secondary or moved series.
  - `--gone`: cool pale tint for removed, baseline, or cut segments.
- **Typography.** `Space Grotesk` (500, 600, `letter-spacing: -0.015em`) for `h1`, `h2`, `h3`, and large `.n` figures; `Inter` (400, 500, 600) at `16px/1.55` for prose. Cap `<p>` at `max-width: 68ch`, `h1` at `max-width: 17ch` (`clamp(34px, 5vw, 54px)`, `line-height: 1.04`), `h2` at `max-width: 26ch` (`clamp(25px, 3vw, 36px)`, `line-height: 1.1`), with `text-wrap: balance` on headings and `font-variant-numeric: tabular-nums` on figures and tables.

## Page architecture

Every page flows as full-bleed alternating `.band` sections (`padding-block: clamp(36px, 5vw, 72px); padding-inline: max(5vw, 16px)`) with a centered `.in` container (`max-width: 1240px; margin: auto`).

1. **Opening hero (`.band.hero`, full-bleed `--strip` background, white text).** Two-column `.top` grid (`minmax(0, 1.5fr) minmax(0, 1fr)`, `align-items: end`, `gap: 32px`). Left: `h1` headline plus one short plain-English `<p>` lead. Right: `<dl class="figs">` holding 3 stacked headline figures, each separated only by a `1px dashed` tinted top border (`dt` light label, `dd.n` big `clamp(28px, 2.7vw, 34px)` figure written plainly as `71,046 to 48,588`).
2. **Opening visual sheet (`.band.sheet`, crisp `--bg`).** Immediately below the hero, put one real-data visual comparison (canvas or SVG line/scale map, before-and-after graphic, or structural flow) with a `<b>` title, `<small>` plain caption, and a flat `.key` legend (`22px x 6px` rounded colour bars).
3. **Alternating `.band.zone` and `.band` content sections.** Compose sections from these clean primitives only:
   - **Horizontal comparison bars (`.row` + `.trk`):** label (`150px`), flexible two-segment bar (`.a` in `--accent` + `.r` in `--gone`), and right-aligned `.val` (`before to <b>after</b>`), with subtle `--zone` hover tint.
   - **Three-column big figures (`.three`):** `.n.big` (`clamp(34px, 4.4vw, 52px)`, `color: var(--accent)`) directly above a short muted `<p>`. No boxes.
   - **Two-column editorial grid (`.cols` + `.it`):** `border-top: 1px dashed var(--line)`, `padding: 16px 0`, `h3` + muted `<p>`. Use `<s>` strikethrough for old or wrong facts above the corrected line.
   - **Before / Now comparison rows (`.pair`):** two equal columns with `border-top: 1px dashed var(--line)`, `.ph` header row, muted left column, crisp right column.
   - **Borderless stacked tables (`table.stack`):** `border-top: 1px dashed var(--line)` row dividers, `tabular-nums`, and `data-l` attributes so rows stack cleanly under `760px`.
   - **Commands / undo blocks (`<pre>`):** plain `--bg` surface with `border-radius: 6px`, `padding: 14px 16px`, `overflow-x: auto`.

## Hard bans

- **No card grids, no boxed KPI tiles, no card-inside-a-card.** Structure comes from full-bleed alternating `.band` / `.band.zone` strips and `1px dashed var(--line)` dividers.
- **No pill badges, status chips, glowing radial gradients, or heavy drop shadows.**
- **No dark-only default background.** Always support light mode first with `light-dark()`.
- **Gentle rounding on containers and bars:** `<pre>`, bar caps, and legend swatches use soft radii (`2px` to `6px`), never a universal `border-radius: 0` reset.
- **Plain editorial copy:** no em/en dashes, no decorative emoji, no puffery, write `X to Y` instead of decorative arrow icons, state honest limits or unverified items plainly.

## Starter CSS tokens

```css
:root {
  color-scheme: light dark;
  --bg: light-dark(#fff, #0a0d18);
  --ink: light-dark(#0c1020, #eef1fb);
  --mute: light-dark(#4f5872, #a5aec8);
  --zone: light-dark(#eef2ff, #131a30);
  --line: light-dark(#b9c4e6, #364169);
  --accent: light-dark(#1240e0, #7d9bff);
  --mid: light-dark(#7f9af2, #4663c9);
  --gone: light-dark(#cbd3e8, #333d5e);
  --strip: #1240e0;
  --strip-line: #8fa6f7;
  --strip-mute: #dfe6ff;
}
```

Swap `--strip`, `--strip-line`, `--strip-mute`, `--accent`, `--mid`, `--zone`, `--line`, and `--gone` together when changing the report's hue.
