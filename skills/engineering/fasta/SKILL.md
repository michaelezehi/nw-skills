---
name: fasta
description: "Finds what is slow in any project with Fast Anything, tests fixes in private copies and writes a colourful HTML report in plain words, with patches and technical detail one click away. Covers speed, memory, leaks, build size, local services and Git regressions. Use on /fasta, \"fast-anything\", \"what is slow here\", \"speed report\" or \"check this code for wasted work\"."
argument-hint: "[path or area] [speed | memory | leaks | size | service | guard <ref> | pr <ref> | check]"
---

# fasta

Measure a project, prove which changes help, and hand over a report anyone on
the team can read. The measuring is done by
[Fast Anything](https://github.com/EL4CTEO/fast-anything), pinned at 4.0.1.

Input: `$ARGUMENTS`. With no input, audit the whole project for speed.

Three rules decide everything else:

1. **Leave the project alone.** Trials run in private copies. The user decides what to apply.
2. **Every number comes from a file.** The builder checks each figure against the run's evidence and refuses the ones it cannot find.
3. **Say when nothing is worth changing.** A report with one real gain beats one with five guesses.

For a slow dev server or a heavy first load, use `project-optimisation`. For slow builds and deploys, use `build-speed`.

## Pick the work

| Asked for | Fast Anything command | What it answers |
|---|---|---|
| speed (default) | `scan`, `optimize`, `prepare`, `verify` | Which code takes the time, and which edit helps |
| memory | `optimize --goal memory`, `resources` | What pushes peak memory up |
| leaks | `leaks` | Whether memory keeps growing after repeated calls |
| size | `size --artifact dist` | Which built files are big, and what changed |
| service | `service` | How fast a local server answers, route by route |
| guard `<ref>` | `guard --base <ref>`, `investigate` | Whether a change made things slower, and which commit did it |
| pr `<ref>` | `pr --base <ref> --head HEAD` | The same check for a pull request |
| check | `check` | Whether the project stays inside its own limits |

`references/measure.md` has the exact commands and the traps. Read it before the first measurement.

## Steps

```bash
F="${CLAUDE_SKILL_DIR}/scripts/fasta.mjs"
node "$F" start <project> ["Display name"]   # prints the run folder. Call it RUN below
node "$F" leads RUN [folder ...]             # patterns that often cost time
node "$F" save RUN inspect inspect           # scripts and workloads the project already has
```

**1. Choose what to test.** Rank by real use first. If the project has logs, metrics or row counts you may read, look there and save what you find in `RUN/evidence/`. Then use `leads`. A lead is a place to look and proves nothing. Read the code around the top 10 to 20 and keep the ones that run often, or on data that grows.

**2. Build a workload for each.** Write a small script in `RUN/work/<name>/` that calls the real function with made-up data, sized like production, and prints its result. Copy the source files it needs at their real paths, so the patch fits the project. The output must be the same on every run.

**3. Measure, then try.** Use `save` for every command, so the JSON lands in `RUN/evidence/`. Try the built-in search first. If it finds nothing, `prepare` a copy, make the smallest edit that removes the wasted work, and `verify` it. Two failed ideas on one target is enough. Record them and move on.

**4. Check the behaviour.** Matching output on one workload is the minimum. Run the project's own tests in a copy, before and after the edit, and save both results as evidence.

**5. Write `RUN/report.json`.** `references/report.md` has the shape. Each change is told twice: `plain` for someone who has never seen the code, and `change` for the person who will edit it.

**6. Edit the words.** Read `~/.claude/skills/unslop/SKILL.md` and `~/.claude/skills/humanizer/SKILL.md` and run both over every string you wrote. The builder rejects long dashes, stock words and "AI", but it cannot hear a dull sentence.

**7. Build and open.**

```bash
node "$F" build RUN
open RUN/report.html
```

Fix what the builder refuses. Check by hand each number it lists as unbacked.

## Reply

Lead with the biggest gain and who will notice it. Give a table of up to 5 changes with before and after, then what you tested and left alone, then what you did not measure. Link the report and the patches. End by asking whether to apply them.

Apply only after a yes. Work on the user's branch by path, run the tests again, and commit each change on its own.

## Safety

- Workloads run with the user's permissions. The runner strips variables that look like keys, tokens and database addresses. `FASTA_KEEP_ENV=NAME` lets one through.
- Never measure against production, a paid API or real customer data. Read-only counts and logs are fine when the user has given access.
- `apply` and `undo` are blocked until `FASTA_ALLOW_APPLY=1` is set, which needs a yes first.
- Raw evidence can hold source code and file paths. Check the report before sharing it outside the team.
- The tool stays on 4.0.1. A new version needs a fresh audit of its source and a new lock file in `tool/`.
