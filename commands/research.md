---
description: Researches a topic in depth and writes RESEARCH.md under _r&d/research, every claim sourced through a docs-first hierarchy with an honest confidence level. Use on /research, "research X", "deep dive on", or before choosing a library or approach.
argument-hint: [topic or question]
---
# Deep research mode

Progress panel: `~/.claude/references/progress-panel.md`.

## Task

$ARGUMENTS

## Writing rules

`unslop` applies. On top of it:

- Name the libraries and state the versions.
- Tables for comparisons, bullets only for true lists.
- Omit sections with nothing to say.

## Protocol

The goal is a RESEARCH.md whose every significant claim carries a source and an
honest confidence level. The sections below are the constraints; order the
work however the topic needs.

### Scope

Extract from prompt:
- **Topic**: what to research
- **Scope**: broad survey vs. narrow deep-dive (default: deep)
- **Angle**: e.g. technical, strategic, comparative, "how to build X"

If topic is ambiguous, ask before proceeding.

### Output directory

```bash
SLUG=$(echo "<topic>" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9]/-/g' | sed 's/--*/-/g')
DATE_PATH=$(date +%m-%d/%H-%M)
mkdir -p "_r&d/research/${SLUG}/${DATE_PATH}"
```

### Sources

What you already know is a hypothesis until a source backs it. Sources, best first:

| Priority | Source | When | Confidence |
|----------|--------|------|------------|
| 1 | **Official docs** (Context7 MCP if registered, else WebFetch of the vendor docs / repo README / CHANGELOG) | Library/framework APIs, features, config | HIGH |
| 2 | **Official docs** via WebFetch | Authoritative specs, changelogs | HIGH |
| 3 | **Official GitHub** via WebFetch | README, releases, issue patterns | MEDIUM-HIGH |
| 4 | **WebSearch + verified** | Community patterns cross-checked with official source | MEDIUM |
| 5 | **WebSearch only** | Ecosystem discovery, single sources | LOW |

For a library, read the docs for the exact version in the project's lockfile.
The template below lists the angles to cover; use the ones the topic needs.

Several agreeing sources raise a claim one level. Never present LOW confidence
as fact, and make no "it does not exist" claim without an official source. "I
couldn't find X" is a valid finding.

### Write RESEARCH.md

Output to `_r&d/research/<slug>/<MM-DD>/<HH-MM>/RESEARCH.md`.

---

## RESEARCH.md template

```markdown
# Research: [Topic]

**Date:** [YYYY-MM-DD]
**Scope:** [broad/narrow, what angle]
**Overall confidence:** [HIGH / MEDIUM / LOW]

---

## TL;DR

[3 to 5 bullet executive summary. Most important findings only.]

**Bottom line:** [One sentence actionable conclusion.]

---

## Landscape

[Current state of the art. What practitioners use. Key players/tools/approaches.]

### Key Players / Options

| Name | What it is | Adoption | Notes |
|------|-----------|----------|-------|
| ... | ... | ... | ... |

---

## Deep Dive

### [Core Concept 1]
[Explanation. How it works. Why it matters.]

### [Core Concept 2]
[...]

---

## Patterns & Best Practices

### [Pattern Name]
**What:** [description]
**When:** [conditions]
**Source:** [Context7 / official URL]
```[code or config example if applicable]```

### Anti-Patterns
- **[Anti-pattern]:** [why bad, what to do instead]

---

## Pitfalls

### [Pitfall 1]
**What goes wrong:** [description]
**Root cause:** [why]
**Prevention:** [how to avoid]

---

## Alternatives & Tradeoffs

| Option | Strength | Weakness | When to choose |
|--------|----------|----------|----------------|
| ... | ... | ... | ... |

---

## Cutting Edge

[Recent changes, emerging approaches, what's shifting. Include dates/versions.]

| Old approach | Current approach | Changed | Impact |
|-------------|-----------------|---------|--------|
| ... | ... | ... | ... |

---

## Open Questions

Things that couldn't be fully resolved:

1. **[Question]**
   - Known: [partial info]
   - Gap: [what's unclear]
   - Recommendation: [how to handle uncertainty]

---

## Sources

### Primary (HIGH confidence)
- [Context7 library ID / official URL], [topics covered]

### Secondary (MEDIUM confidence)
- [WebSearch verified with official source]

### Tertiary (LOW confidence, validate before using)
- [WebSearch only]

---

## Confidence Breakdown

| Area | Level | Reason |
|------|-------|--------|
| [Domain 1] | HIGH/MED/LOW | [why] |
| [Domain 2] | HIGH/MED/LOW | [why] |

**Valid until:** [date estimate, 30 days for stable domains, 7 for fast-moving]
```

---

## Completion

When RESEARCH.md is written:
1. Print key findings summary (3 to 5 bullets) to the conversation
2. State overall confidence and any critical LOW-confidence gaps
3. Suggest follow-up angles if scope warrants
