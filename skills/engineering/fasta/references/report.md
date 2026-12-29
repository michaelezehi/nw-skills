# Writing report.json

Put it in the run folder. Leave out any section you have nothing to say in.
Values from Fast Anything are never typed. Name the evidence file and the
builder reads before, after, every run, the range and the noise.

```json
{
  "headline": "One hourly job reads 96% of the data",
  "summary": "Three tested changes would cut most of that reading. They help background jobs, so visitors would not notice faster pages yet.",
  "figures": [
    { "label": "Data read by each hourly scan", "change": 1, "measure": 0 },
    { "label": "Production calls sampled", "value": "1,000", "source": "evidence/traffic.json" }
  ],
  "spend": {
    "title": "Where database reads go today",
    "plain": "Seven hours of production traffic. Each block is one part of the backend.",
    "unit": "bytes",
    "source": "evidence/traffic.json",
    "items": [
      { "area": "Hourly scan", "name": "Hourly signature scan", "value": 60658206 },
      { "name": "Everything else", "value": 2445196, "other": true }
    ],
    "whatif": { "area": "Hourly scan", "label": "If the hourly scan read this much less" }
  },
  "changes": [
    {
      "area": "Hourly scan",
      "title": "Read each report once",
      "plain": "Every hour a job loads every report to find the teams, then loads them again for each person. The second reading tells it nothing new.",
      "change": "Keep the latest report per team while reading the table the first time, and pass it to `findWaiting`.",
      "files": ["jobs/signatures.ts:277"],
      "patch": "patches/scan.patch",
      "caution": "Peak memory rises a little, because the job now holds one small record per team.",
      "measures": [
        { "label": "Data read per scan", "before": 8666046, "after": 2888682, "unit": "bytes", "noun": "less data read", "source": "evidence/reads.txt" },
        { "from": "evidence/verify-scan.json", "trial": "a2", "label": "Time for four scans" }
      ]
    }
  ],
  "memory": [{ "area": "Cache", "title": "The cache never lets go", "plain": "...", "from": "evidence/leak.json" }],
  "left": [{ "title": "Share values between two scorers", "plain": "The change was too small to tell apart from noise.", "from": "evidence/sim.json" }],
  "tables": [
    { "title": "How fast each route answers", "plain": "...", "from": "evidence/api.json" },
    { "title": "The calls we sampled", "columns": ["Function", "Calls", { "name": "Data read", "unit": "bytes" }], "rows": [["signatureScan", 7, 60658206]], "source": "evidence/traffic.json" }
  ],
  "watch": [{ "title": "The log page reads every log", "plain": "It shows 50 rows after loading the whole table.", "files": ["admin/logs.ts:36"] }],
  "method": {
    "figures": [{ "value": "97", "label": "tests passed with the changes in place", "source": "evidence/tests.txt" }],
    "notes": [{ "title": "What we did not measure", "plain": "Page load time and the monthly bill." }],
    "commands": ["node fasta.mjs leads RUN src"],
    "sources": [{ "label": "Fast Anything 4.0.1", "url": "https://github.com/EL4CTEO/fast-anything/tree/v4.0.1" }]
  }
}
```

## Rules the builder enforces

- A `from` measure must be a verified trial. Move the rest to `left`.
- `before`, `after`, `value` and table numbers must appear in the `source` file. Give raw numbers with a `unit`: `seconds`, `bytes`, or a plain word such as `rows`. The page turns 8666046 bytes into 8.26 MiB.
- Add `"estimate": true` to a measure you worked out yourself. The page labels it.
- `metric` picks another reading from the same trial: `time`, `memory` or `cpu`.
- `noun` words the difference ("less data read"). `none` replaces "None left" when the after value is 0, such as "No answers lost".
- Up to 4 hero figures and 8 named parts in `spend`.
- `spend.whatif` takes its starting point from the first measure of the change in the same area. Set `"measure": 1` to use another, or `"cut": 0.4` for your own.

## Colours

An **area** is one part of the project: a job, a page, a service. Give the same
`area` name everywhere and it keeps one colour from the first chart to the last
band. The eight colours are tested for colour-blind readers in a fixed order.

The hero colour is picked from the project's name, so each project looks like
itself every time. To use the project's own colour, set `"color": "#1240e0"`.
Pale colours are darkened until white text is readable. Named choices are
cobalt, forest, clay, teal, rose, ink and plum.

## Writing for two readers

The page opens with what a founder or a designer needs, and keeps the rest
behind "Technical detail" and "The edit, line by line".

**Headline.** The finding, as a sentence, in under 60 characters. "One hourly
job reads 96% of the data" works. "Performance audit results" says nothing.

**Summary.** What would change, and who would notice. If nobody would notice
yet, say that.

**`title`.** An instruction a person could follow: "Build the date formatter
once".

**`plain`.** What the code does today and why that is wasteful. No function
names. Read it to someone outside the team and see if they nod.

**`change`.** The exact edit, with names in backticks.

**`caution`.** What gets worse or what to check after release.

Then run `unslop` and `humanizer` over it. Use the number of points you have, even when that is
one or two. Name the thing: "loads every founder each hour" tells more than
"inefficient data access".
