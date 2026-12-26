# roomy

Gives a Claude Code reply room to breathe in the terminal.

- Tables draw as soft pastel rows, two colours taking turns under a deep header, with padded cells, coloured status words (done, blocked, running, pending) and a small bar beside each percentage. A table too wide for the terminal turns into one block a row, with a dashed line between.
- Code draws as an editor panel: its language, a copy button, line numbers, and long code folded.
- Mermaid pie charts and single-row bar charts draw as spaced, coloured bars. Other diagrams are left to the mod beneath.
- Paragraphs and long list items get a blank row between them.

`/tables sunset cards` picks a theme (aurora, ocean, sunset, forest, mono), a variant (pastel, airy, stripes, cards) or both.

List it before any mod that draws whole replies, such as skins, in `enabledPlugins`, or it is never asked.
