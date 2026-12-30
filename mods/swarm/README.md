# swarm

Shows the agents of a Claude Code session as a hive.

- The main session is the crab with the crown in the middle. Each agent is a crab in its own cell with a hat for its kind, and it turns green with a flag when done; past six, agents share a cell a kind, as small crabs in rows, the ones at work first.
- Click a cell to open that agent's page: status, time, calls and tokens, a progress bar when it reports steps, the call it is on with the whole command, what it says between calls, what it was asked to do, its files, its answer, and every call newest first. Click a call to see it whole. `‹ All agents` goes back.
- A cell's edge fills green as its agent reports steps, and turns red if the agent stops early. Tasks still queued sleep in grey cells (with the savvy-progress mod).
- A line lights blue when an agent is sent out or written to, and green when it works or reports back. Each file an agent writes adds a sheet of paper, and the newest are listed under the hive. Click one to copy its path.
- It fits its window: cells stop growing past a set size, the files sit beside the hive when it is wide and under it when it is narrow, and a very small window lists the agents instead.
- The timeline replays the run: play, step back and forward, or click the track.
- A minute after everyone is done, the hive folds into the middle and opens again on a stage at dusk. The main session climbs the steps and slides down the pole as the flag goes up, then the crew waves, bows and cheers under fireworks. Point at one of them for its name, click it for its page, or press `‹ Back to the hive`. After four rounds they stand still and take one more bow every half minute.
- Start something new after that and the crew that finished waves goodbye, walks off, and the hive opens for whoever comes next. New work inside the minute keeps everyone where they are.

`/swarm` opens the hive over the whole window, and Escape goes back. `/swarm side` puts it beside the chat. `/swarm <task>` opens it beside the chat and asks Claude to split the task across several agents, which uses more tokens than one. `/swarm demo` plays a sample run without starting any agents. `/swarm clear` keeps only the agents still at work. `/swarm bow` brings the crew out without the wait, and `/swarm all` puts everyone who left back in the hive.

Claude can open the hive itself with the `mcp__swarm__open` tool: `swarm` before it sends agents out, `solo` for work it does alone, which draws one cell for the main session, its edge filling as the plan moves. Name the tool in a command of yours to have it opened there.
