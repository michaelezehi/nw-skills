# roomy

Gives a Claude Code reply room to breathe in the terminal.

- Tables draw as soft pastel rows, two colours taking turns under a deep header, with padded cells, coloured status words (done, blocked, running, pending) and a small bar beside each percentage. A table too wide for the terminal turns into one block a row, with a dashed line between.
- Code draws as an editor panel: its language, a copy button, line numbers, and long code folded.
- Mermaid flowcharts draw as filled boxes with black words, joined by lines in the colour of the box they leave. One too wide to run across runs down the page, and one too knotted for lines you can follow becomes a list of steps.
- Mermaid pie charts and single-row bar charts draw as spaced, coloured bars. Other diagrams, and flowcharts with subgraphs, are left to the mod beneath.
- Every word in a pastel table is black; only the fills have colour.
- Paragraphs and long list items get a blank row between them.

`/tables sunset cards` picks a theme (aurora, ocean, sunset, forest, mono), a variant (pastel, airy, stripes, cards) or both.

List it before any mod that draws whole replies, such as skins, in `enabledPlugins`, or it is never asked.
