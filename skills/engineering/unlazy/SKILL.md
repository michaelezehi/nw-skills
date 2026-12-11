---
name: unlazy
description: Anti-laziness discipline that proves completion with gate files and runnable checks, decomposing work with the Depth Tree. Required on every task sized L or XL (the /prd-ch scale). Use on /unlazy, "tree N", "gates" or "do not stop until it is done", when work comes back half done or an agent reports done early, and on long autonomous runs that stall at 80 percent.
license: MIT
metadata:
  author: Leonxlnx
  source: https://github.com/Leonxlnx/unlazy
  version: 2.0.0
---

# Unlazy

**Progress panel:** for sub-agent runs or 5 or more steps, follow `~/.claude/references/progress-panel.md`.

Use on tasks sized L or XL (size table in `~/.claude/CLAUDE.md`), on `/unlazy` or `tree N`, and when a skill built on this ledger (such as `own-goal`) calls for it. S and M tasks need no ledger; they still report only what a tool result backs.

The failure this guards against is work that looks done and is not: a done report at 80 percent, a scope narrowed without saying so, a wrong number in the summary. Instructions alone do not catch those, so completion is proved against a file of runnable checks.

## Gates before work

Before the first edit, write the acceptance gates to `GATES.md` (or `gates/<task-slug>.md` in a repo shared with other agents) using [templates/gates-leaf.md](templates/gates-leaf.md). One box per required outcome. Where a command can prove the outcome, give it `CHECK:` and `EXPECT:` lines. A file keeps the bar where it was set at minute 2 when the context is long at minute 90.

Run the checker, which executes each check and records evidence:

```
node <this-skill-dir>/scripts/gate-check.mjs GATES.md
```

A manual gate is checked by hand with real proof in `EVIDENCE:` (a measurement, an output quote, a `path:line`). Evidence still reading `pending` is unmet.

If a gate becomes impossible, add `ABANDON: <gate id> <reason>` and say so in the report. Never drop it silently.

## Modes

Solo (default): about half an hour of work or less. One gates file, work until it checks clean, paste the ledger in the report.

Orchestrated: tree depth 4 or more, or more than one sitting. Decompose per [references/method.md](references/method.md), write `PLAN.md` and one gates file per leaf under `gates/`, and run each leaf as a fresh sub-agent with a narrow brief. Read [references/orchestration.md](references/orchestration.md) and [references/ownership.md](references/ownership.md) first. Leaf sizing, the work passes and the token rules are in [references/depth-tree.md](references/depth-tree.md).

## Report

Re-measure every number at report time or label it unverified. Paste the ledger with its count, N of N checked.

## Working rules

- When you feel finished, run gate-check and try to refute one passed gate before reporting.
- If an action is cheap and reversible, take it and observe instead of predicting the result.
- If the task says all 80 files, open 80 and state the count. Sampling is fine only when declared.
- If a real limit approaches, write the remaining work into the gates file with ABANDON lines and hand over.

## Stop hook (Claude Code, optional)

`scripts/install-hooks.mjs` installs a project Stop hook that blocks ending the turn while gates are unchecked. It changes harness behaviour, so offer it once and never install it silently; `--uninstall` removes it.

Conversational replies, trivial edits and factual questions get no gates file.
