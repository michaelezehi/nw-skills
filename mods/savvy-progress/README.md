# savvy-progress

Our fork of [johnnyvizz/claude-kit](https://github.com/johnnyvizz/claude-kit) savvy-progress (MIT, see LICENSE). It adds a terminal drawing (`hooks/terminal.tsx`): the bar, the pill and small crabs in each tier's hat colour, painted in 24-bit coloured cells, so any truecolor terminal shows the desktop's look.

A Claude Code mod: a progress bar above the prompt and a live panel of subagents. Made for the [savvy-flow](https://github.com/johnnyvizz/claude-kit) skill, and useful with any subagents.

- **Activity**: one panel for what the main thread is doing. A reader holds the item in hand: its tool, a clock, what the call says it does and the command itself without its leading `cd`, over a line that light crosses while Claude works. Between calls it says whether Claude is thinking, writing the reply, preparing a call or has not answered yet; once the turn is over it keeps the last call. With several calls running it holds the one out longest and names the rest on one line. The turn's finished calls stay folded under it as a count, a failed count in red and a coloured tick for each; a click opens them as a list, newest first. The folded panel is always 11 rows, so nothing under it jumps. With no agent out it takes the place of the empty picture; with agents out it sits under their cards, and each running card names the call its agent is in. The panel cannot see when a background process ends.
- **Progress bar**: the flow's title, phase, accepted tasks out of planned, and a button with the crew size that opens the panel. It appears once something reports progress (savvy-flow does) or a `savvy-*` worker starts.
- **Agents panel** (`/agents-info`, or a click on the progress line's title, count or bar, opens and closes it; the small arrow folds the steps): running, finished and planned subagents with model, effort, task progress, context, estimated cost and time. Working crabs walk, and each savvy tier animates its prop: the astronaut floats, the detective sweeps the magnifier, the engineer turns the wrench, the chef tosses the omelette, the racer runs with a fluttering flag. `prefers-reduced-motion` stops them.
- **Finishing**: a crab whose run is done turns green and plants a flag in its tier's colour; for three seconds it waves a claw and the pennant flutters, then it rests. When the flow closes, the band's crab waves and one sparkle sweeps the green bar.
- **What it did**: click a finished agent's title to open a few plain lines under its card: what it did, then anything it needs from you, flagged in yellow when it waits on you and violet when it only asks.
- **Motion in the terminal**: the bar fills smoothly with eighth blocks in a gradient of the accent, a soft sheen sweeps the fill while work is out and the running segment breathes ahead of it. Frames come from one 125 ms clock (`hooks/motion.ts`) that runs only while something moves.
- **Clear stale**: a button in the panel's header, shown when an agent has been silent for 10 minutes or unfinished steps are left while nobody works. It takes them off the panel and stops no process.
- **Idle show** (`/idle on | off | next | <act>`, or `next` and `✕ close` under it): what the crab does while nobody works. Eleven acts in twelve places: it juggles, runs and jumps, fishes, toasts a marshmallow, dances with two friends, lifts, shoots hoops, flies a kite, skates a half pipe, paints a picture, and stacks blocks under itself. An act lasts about 20 seconds, the crab rests about 6, and the next one is painted over it block by block. The dice pick the order, the place, the hour of the day, what it says, who wanders past and how it ends, and no act comes round again before all have been. The picture is a ragged patch of blocks with the pane showing round it, cut anew for each act. Click it to start the game below. It stops for work, finishes its act and rests when the window loses the focus, holds one frame under reduced motion, and after ten minutes goes to bed and keeps no timer; a new turn, `next` or coming back to the window wakes it. It shows in any dock with 36 columns and 12 free rows, also when the scene is closed; `/scene off` turns off both.
- **Moving scene** (`/scene auto | space | reef | meadow | city | off`, or `next` and `✕ close` under it): a pixel world in the free rows under the agents. Reading dives into the reef, editing walks the meadow, commands fly through space and the rest is town, held for at least 40 seconds. Something to shoot comes along every 5 to 12 seconds, and a tool call that failed sends a big one. It moves while Claude or an agent works, then holds still. Click in it to play: up and down fly (up jumps in the meadow), space shoots, a click shoots where you point, Esc gives the keys back to the prompt. The first click starts a game: five lives, enemies that shoot back, a big one after every eight, then a new level and a heart that gives a life back. The best score is kept. Take your hands off for 9 seconds and the crab flies, with no lives at risk; 20 idle seconds end the game. Each frame repaints only the picture. In one session it took about 5% of one processor core while working.

## Tools it adds

- `mcp__savvy-progress__progress`: the orchestrator reports the plan, phase and accepted tasks.
- `mcp__savvy-progress__step`: a worker reports its own steps (`done`, `total`, `note`). A worker that does not report shows its context fill in grey instead. With its last step it can send `summary` and `followUp`; without them the open card is cut from its final report.

The header shows Active, what the running agents have cost so far, and Session, the whole session as `/cost` totals it (main thread included, from `$.session.usage()`). Each agent's own cost is an estimate from its token counts and the per-model list prices in `hooks/pricing.ts`, at the 5-minute cache-write rate.

## Settings

`language`: `auto` (default), `en` or `ru`. `auto` follows Claude Code's `language` setting, then the system locale, and falls back to English. Set it in `/config`, or, for a mod loaded by hand, in `~/.claude/settings.json`:

```json
{ "pluginConfigs": { "savvy-progress": { "options": { "language": "ru" } } } }
```

Install instructions are in the [repository README](../../README.md).
