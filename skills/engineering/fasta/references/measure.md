# Measuring

`save RUN <name> <command>` runs Fast Anything in the project, keeps the full
JSON in `RUN/evidence/<name>.json` and prints a short summary. To measure a
script in `RUN/work/<name>/`, see "Workloads outside the project" below.

The full manual is on disk after the first run:
`~/.fasta/tool/4.0.1/node_modules/@el4cteo/fast-anything/docs/`. Start with
`cli.md`. `languages.md` lists what each language supports, and the package's
own `skills/` folder covers rare cases.

## Speed

```bash
node "$F" save RUN scan scan --script bench              # a package.json script
node "$F" save RUN scan scan -- python app.py report     # or any command
node "$F" save RUN opt optimize --session ID --native --budget 3m --limit 4
```

`optimize` only knows some patterns. For your own edit:

```bash
node "$F" save RUN prep prepare --native --session ID --focus src/a.ts::load --strategy algorithm
# edit the file in the folder it prints, and nothing else
node "$F" save RUN verify-load verify --session ID --attempt a2
node "$F" save RUN diff-load diff --session ID --attempt a2    # also writes RUN/patches/diff-load.patch
```

Use `scan --whole --focus <file>` when the profiler names no function, which is
normal for very short programs and for languages without a profiler.

## Memory, leaks and size

```bash
node "$F" save RUN mem optimize --goal memory --native --budget 3m -- node report.mjs
node "$F" save RUN use resources --runs 5 --max-memory 512MiB -- node report.mjs
node "$F" save RUN leak leaks --focus app.mjs::read --inputs cases.json
node "$F" save RUN size size --artifact dist --compare previous/dist
```

- `leaks` works on Node and Python. `cases.json` is a list of argument lists.
- `size` runs no project code. The folder must be inside the project.
- On a Mac, peak memory covers the largest single process.

## Services, regressions and project limits

```bash
node "$F" save RUN api service --scenario fast-service.json
node "$F" save RUN guard guard --base main -- node bench.mjs
node "$F" save RUN blame investigate --since v1.2 --head HEAD -- node bench.mjs
node "$F" save RUN pr pr --base main --head HEAD --dry-run
node "$F" save RUN limits check --dry-run
```

Read the plan that `pr --dry-run` and `check --dry-run` print before running
them for real. They execute commands from the project.

## Workloads outside the project

Fast Anything measures the folder it runs in. To test one function without
starting the app or touching the repo, copy the files it needs into
`RUN/work/<name>/` **at their real paths**. The patch it writes then applies to
the project as it is.

```bash
W=RUN/work/lines
mkdir -p "$W/src" && cp src/lines.ts src/types.ts "$W/src/"
printf '{ "type": "module" }\n' > "$W/package.json"
# $W/run.mjs builds made-up data, calls the function and prints the result
node "$F" save RUN scan-lines --in "$W" scan -- node run.mjs
```

- Node 24 runs most TypeScript as it is. If the imports need a bundler, build one file with the project's own `esbuild`, test the edit there, and make the same edit in a copy of the real source for the patch.
- Write that small `package.json` yourself. Copying the project's makes the tool look for type checks and tests that are not there.
- Repeat `--in "$W"` on every command for the same session.

**A function inside another function** cannot be checked on its own. The trial
comes back rejected with "needs separate verification". Start again with
`scan --whole --focus src/lines.ts` and the whole program is compared instead.

Good made-up data:

- has the same row counts and text sizes as production, read from counts only
- covers the empty case, duplicates and the largest case
- uses fixed dates and fixed ids, so the output never changes

## Running the project's tests

Do this in a copy, once without the edit and once with it. A test that already
failed is not your edit's fault, and you can only know that from the first run.

```bash
C=RUN/work/check
cp -cR <project> "$C"            # -c makes an instant copy on a Mac. Use cp -R elsewhere
cd "$C" && <the project's test command>
git apply RUN/patches/lines.patch && <the same command>
```

If `node_modules` is missing, install it in the copy with scripts turned off.
Save both results in `RUN/evidence/tests.txt`. Delete the copy when you are
done, since it can be large.

## Reading a verdict

| Fast Anything says | Report says | Meaning |
|---|---|---|
| `keep` | Verified | Output matched, and the gain was larger than the noise |
| `inconclusive` | Inconclusive | The gain was too small to be sure of |
| anything else | Rejected | Output changed, tests failed, or memory grew too much |

Only verified trials may go under `changes`. The builder enforces this. Before
trusting one, look at three things in the summary: how large the noise is, what
happened to memory, and which checks ran.

## Counts

Some gains show better as a count than a time: rows read, requests sent, bytes
loaded. Count them in the workload, print the raw numbers for both versions and
save that output as a text file in `RUN/evidence/`. Counts do not change with
machine load, so they are the steadiest evidence you can give.

**Repeated reads are the best place to look in a backend with tests.** Wrap the
database layer the tests use, run the suite once, and record for each function
how many rows it read and how many it had already read. Do this in a scratch
copy, never in the project's `node_modules`, which may be shared. Tests that run
in parallel can blame one function for another's reads, so confirm each find
with a workload of its own.

## Traps

- **`--json` after `--`** goes to the measured program. `save` puts it in the right place for you.
- **Output that changes** between runs stops everything. Fix the clock at the top of the script, and remove timers and random ids from what it prints. If results differ after an edit, run the old code twice before you blame the edit. `ignore_lines` in `fast.toml` skips a known timer line.
- **Runs under 20 ms** are mostly startup. Repeat the work inside the script until it takes at least 100 ms, and say so in the label.
- **A busy laptop** adds noise. Run timings one after another, never side by side. Close builds and dev servers when noise passes about 10%, then verify again.
- **Long workloads** waste time. 100 to 300 ms per run is enough for a clear answer in under a minute.
- **A gain at 1,000 rows** may be nothing at today's 23. Measure both and show both.
- **Startup counts too.** Fast Anything times the whole command, so the real gain inside the function is usually larger than the figure shown.
