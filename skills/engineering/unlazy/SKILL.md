---
name: unlazy
description: Proves completion with gate files and runnable checks, and splits big work with the Depth Tree. Use on /unlazy, "tree N", "gates" or "do not stop until it is done", on long unattended runs, and when work comes back half done or an agent reports done early.
license: MIT
metadata:
  author: Leonxlnx
  source: https://github.com/Leonxlnx/unlazy
  version: 2.0.0
---

# Unlazy

Use on `/unlazy` or `tree N`, on long unattended runs, and when a skill built on this ledger (such as `own-goal`) calls for it. Other tasks need no ledger. Completion is proved against a file of runnable checks, not claimed.

## Gates before work

Before the first edit, write the acceptance gates to `GATES.md` (or `gates/<task-slug>.md` in a repo shared with other agents) using [templates/gates-leaf.md](templates/gates-leaf.md). One box per required outcome. Where a command can prove the outcome, give it `CHECK:` and `EXPECT:` lines.

Run the checker, which executes each check and records evidence:

```
node <this-skill-dir>/scripts/gate-check.mjs GATES.md
```

A manual gate is checked by hand with real proof in `EVIDENCE:` (a measurement, an output quote, a `path:line`). Evidence still reading `pending` is unmet.

If a gate becomes impossible, add `ABANDON: <gate id> <reason>` and say so in the report. Never drop it silently.

## Modes

Solo (default): about half an hour of work or less. One gates file, work until it checks clean, paste the ledger in the report.

Orchestrated: tree depth 4 or more, or more than one sitting. Decompose per [references/method.md](references/method.md), write `PLAN.md` and one gates file per leaf under `gates/`, and delegate the leaves per [references/orchestration.md](references/orchestration.md) and [references/ownership.md](references/ownership.md). Leaf sizing is in [references/depth-tree.md](references/depth-tree.md).

## Report

Re-measure every number at report time or label it unverified. Paste the ledger with its count, N of N checked.

## Working rules

- Run gate-check before reporting.
- If the task says all 80 files, open 80 and state the count. Sampling is fine only when declared.

## Stop hook (Claude Code, optional)

`scripts/install-hooks.mjs` installs a project Stop hook that blocks ending the turn while gates are unchecked. It changes harness behaviour, so offer it once and never install it silently; `--uninstall` removes it.

Conversational replies, trivial edits and factual questions get no gates file.
