/** Partial-line cap for service output: a longer line is handed on in pieces. */
export const MAX_PARTIAL = 64 * 1024;

export interface SplitLine {
  text: string;
  /** True when the line ended with a bare `\r` (not `\r\n`), meaning the next line overwrites it. */
  cr: boolean;
}

export interface LineSplitter {
  push(chunk: string): string[];
  /** Same as `push`, tagging bare `\r` progress redraws so callers can overwrite in place. */
  pushLines(chunk: string): SplitLine[];
  /** Hand back a pending partial line, if any. */
  drain(): string[];
  /** The pending partial line, left in place: where a prompt leaves the cursor. */
  peek(): string;
}

/**
 * Splits on \n, \r\n and bare \r (progress redraws). Holds partial lines between chunks,
 * up to `maxPartial` characters; past that the partial is handed on as a line of its own.
 */
export function createLineSplitter(maxPartial = MAX_PARTIAL): LineSplitter {
  let buf = '';
  const pushLines = (chunk: string): SplitLine[] => {
    buf += chunk;
    const out: SplitLine[] = [];
    let start = 0;
    for (let i = 0; i < buf.length; i++) {
      const c = buf.charCodeAt(i);
      if (c === 10) {
        out.push({ text: buf.slice(start, i), cr: false });
        start = i + 1;
      } else if (c === 13) {
        // A trailing \r may be the first half of \r\n: wait for the next chunk.
        if (i + 1 >= buf.length) break;
        const isCrlf = buf.charCodeAt(i + 1) === 10;
        out.push({ text: buf.slice(start, i), cr: !isCrlf });
        if (isCrlf) i++;
        start = i + 1;
      }
    }
    buf = buf.slice(start);
    if (buf.length > maxPartial) {
      out.push({ text: buf, cr: false });
      buf = '';
    }
    return out;
  };
  return {
    push(chunk) {
      return pushLines(chunk).map((l) => l.text);
    },
    pushLines,
    peek() {
      return buf.replace(/\r$/, '');
    },
    drain() {
      const rest = buf.replace(/\r$/, '');
      buf = '';
      return rest ? [rest] : [];
    },
  };
}

/** Cut a string to `max` characters, marking the cut with an ellipsis. */
export function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max)}…` : s;
}
