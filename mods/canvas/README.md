# canvas

Turns the terminal's empty space into a quiet pixel picture.

- A scene sits behind the chat and is painted only in blank cells, so it never covers a word. Pick one with `/canvas` and its name: night, reef, garden, snow, sakura, autumn, city, space or arcade. `/canvas off` removes it.
- It drifts a step a second while Claude works, stops when the turn ends, and holds still while the callouts mod has something waiting on you.
- The welcome screen draws a crab on a beach with your folder, model and plan under it.

Needs Claude Code's fullscreen terminal layout. Inside tmux, set `CLAUDE_CODE_TMUX_TRUECOLOR=1` for full colour, with truecolor passed through by tmux. Claude Code does not draw the scene under reduced motion or with a screen reader.
