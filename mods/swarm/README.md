# swarm

Shows the agents of a Claude Code session as a hive.

- The main session is the queen in the middle. Each agent is a bee in its own cell, coloured by its kind; past six, agents share a cell a kind.
- A cell's edge fills green as its agent reports steps, and turns red if the agent stops early. Tasks still queued sleep in grey cells (with the savvy-progress mod).
- A line lights blue when an agent is sent out or written to, and green when it works or reports back. Each file an agent writes adds a drop of honey, and the newest are listed under the hive. Click one to copy its path.
- The timeline replays the run: play, step back and forward, or click the track.

`/swarm` opens the hive over the whole window, and Escape goes back. `/swarm side` puts it beside the chat. `/swarm <task>` opens it beside the chat and asks Claude to split the task across several agents, which uses more tokens than one. `/swarm demo` plays a sample run without starting any agents. `/swarm clear` keeps only the agents still at work.

Claude can open the hive itself with the `mcp__swarm__open` tool: `swarm` before it sends agents out, `solo` for work it does alone, which draws one cell for the main session, its edge filling as the plan moves. Name the tool in a command of yours to have it opened there.
