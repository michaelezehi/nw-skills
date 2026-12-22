---
description: Recovers a context-exhausted session from its transcript (todos, modified files, last work), writes .claude/handoffs/current.md and carries on. Use on /cf, "force continue", or when a session died at its context limit and no handoff was saved.
---

# Force continue: recover a context-exhausted session

For a session that still opens, `claude --resume <id>` is enough: Claude Code
compacts on its own. This is for one that does not.

## Step 1: Find candidate sessions

Run this bash command to list recent transcripts for this project:

```bash
CWD=$(pwd)
PROJECT_SLUG=$(echo "$CWD" | sed 's/[^A-Za-z0-9]/-/g')
PROJECT_DIR="$HOME/.claude/projects/$PROJECT_SLUG"
if [[ -d "$PROJECT_DIR" ]]; then
  for f in $(ls -t "$PROJECT_DIR"/*.jsonl 2>/dev/null | head -5); do
    SID=$(basename "$f" .jsonl)
    SIZE=$(wc -c < "$f" | tr -d ' ')
    SIZE_KB=$((SIZE / 1024))
    MOD=$(stat -f "%Sm" -t "%Y-%m-%d %H:%M" "$f" 2>/dev/null || echo "unknown")
    TASK=$(jq -r 'select(.type=="user" and (.isMeta|not)) | .message.content | if type=="array" then map(select(.type=="text").text)|join(" ") else . end | select(length>0)' "$f" 2>/dev/null | head -1 | head -c 80)
    LAST=$(jq -r 'select(.type=="assistant") | .message.content | map(select(.type=="text").text)|join(" ") | select(length>0)' "$f" 2>/dev/null | tail -1 | head -c 80)
    echo "SESSION:${SID}|SIZE:${SIZE_KB}KB|DATE:${MOD}|TASK:${TASK}|LAST:${LAST}"
  done
else
  echo "NO_SESSIONS"
fi
```

## Step 2: Select session

- If NO_SESSIONS: tell user no sessions found for this directory.
- If only 1 session: auto-select it, tell user which one.
- If multiple: use AskUserQuestion to let the user pick. For each option show:
  - **Label:** First 8 chars of session ID + date
  - **Description:** "Task: <initial prompt> | Last: <last Claude output snippet>"

## Step 3: Extract context from chosen transcript

Extract todos, last work and edited files from the transcript:

```bash
TRANSCRIPT="<selected_transcript_path>"
echo "=== TODOS ==="
grep -o '"todos":\s*\[[^]]*\]' "$TRANSCRIPT" 2>/dev/null | tail -1 | sed 's/"todos":\s*//' || echo "[]"
echo "=== LAST WORK ==="
jq -r 'select(.type=="assistant") | .message.content | map(select(.type=="text").text)|join(" ") | select(length>0)' "$TRANSCRIPT" 2>/dev/null | tail -c 3000
echo "=== MODIFIED FILES ==="
jq -r 'select(.type=="assistant") | .message.content[]? | select(.type=="tool_use" and (.name=="Edit" or .name=="Write")) | .input.file_path' "$TRANSCRIPT" 2>/dev/null | sort -u
```

## Step 4: Create handoff and continue

1. Archive any existing `.claude/handoffs/current.md` to `.claude/handoffs/archive/`
2. Write a new `.claude/handoffs/current.md` with the extracted todos, modified files, and last work context
3. Continue from the recovered context and pick up pending tasks at once
