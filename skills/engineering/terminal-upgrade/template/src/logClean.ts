/**
 * Cleans and coalesces live terminal progress redraws in place so tools that repaint
 * rows via ANSI cursor-up or bare carriage returns (Docker Compose pull/up/build,
 * BuildKit step timers, docker pull layers, curl/rsync/pnpm progress bars) update
 * their own lines instead of flooding the log buffer with thousands of duplicate ticks.
 *
 * Pure data helpers: no UI imports.
 */

export interface CleanBufferOptions {
  /** Maximum lines kept in the buffer before trimming the oldest entries. */
  maxLines: number;
  /** Slack past maxLines before a single splice trim. */
  slack?: number;
  /** How far back from the tail to search for a matching live progress key. */
  window?: number;
}

export interface CleanBuffer {
  /**
   * Append or update a line in place.
   * `cr` is true when the line ended with a bare `\r` (meaning the next line overwrites it).
   */
  push(line: string, cr?: boolean): void;
  /** The underlying mutable array (newest at the end). */
  readonly lines: readonly string[];
  /** Reset live tracking (e.g. on process restart) without dropping existing history. */
  resetLive(): void;
}

const BRAILLE = '[\u2800-\u28ff]';
const LEAD_GLYPH = `(?:${BRAILLE}|[✔✓✘✕✗+!-])`;

/**
 * Docker Compose section headers:
 * `[+] pull 23/29`, `[+] Pulling 4/4`, `[+] Running 3/4`, `[+] Building 12.3s (14/28)`
 */
const COMPOSE_HEADER = /^\[\+\]\s+([A-Za-z]+)\s+(?:(\d+(?:\.\d+)?s)\s+\((\d+)\/(\d+)\)|(\d+)\/(\d+)(?:\s+(\d+(?:\.\d+)?s))?)\s*$/;

/**
 * Docker Compose resource rows:
 * ` ⠇ Image ghcr.io/org/app:sha [⣿⣿⣿⣿⣿] Pulling 7.6s`
 * ` ✔ Image ghcr.io/org/app:sha Pulled 7.8s`
 * ` ⠋ Container app-1 Starting 0.4s`
 * ` ✔ Network app_default Created 0.1s`
 */
const COMPOSE_STATUS_VERBS =
  '(?:Pulling|Pulled|Building|Built|Starting|Started|Running|Healthy|Waiting|Creating|Created|Stopping|Stopped|Removing|Removed|Pushing|Pushed|Downloading|Download complete|Extracting|Pull complete|Already exists|Verifying Checksum|Recreated|Restarted|Error|Failed|Skipped|Exists|Found|Up-to-date|Killed|Paused|Unpaused)';

const COMPOSE_RESOURCE = new RegExp(
  `^\\s*[│├└─\\s]*${LEAD_GLYPH}\\s+(Image|Container|Network|Volume|Service|Build)\\s+(\\S+)(?:\\s+\\[(${BRAILLE}+)\\])?\\s+(${COMPOSE_STATUS_VERBS})(?:\\s+(\\d+(?:\\.\\d+)?s))?\\s*$`,
  'i',
);

/**
 * Docker Compose compact service rows (no explicit Image/Container prefix):
 * ` ⠋ web Pulling 2.3s`, ` ✔ web Pulled 7.8s`
 */
const COMPOSE_COMPACT_SERVICE = new RegExp(
  `^\\s*[│├└─\\s]*${LEAD_GLYPH}\\s+([A-Za-z0-9][A-Za-z0-9._/-]{0,60})(?:\\s+\\[(${BRAILLE}+)\\])?\\s+(${COMPOSE_STATUS_VERBS})(?:\\s+(\\d+(?:\\.\\d+)?s))?\\s*$`,
);

/**
 * Docker layer lines (both `docker pull` and compose layer sub-rows):
 * `4f4fb700ef54: Downloading [===>   ] 12.3MB/45.6MB`
 * ` ⠙ 4f4fb700ef54 Downloading [===>   ] 12.3MB/45.6MB`
 */
const DOCKER_LAYER = new RegExp(
  `^\\s*(?:[│├└─\\s]*${LEAD_GLYPH}\\s+)?([0-9a-f]{12}):?\\s+(Pulling fs layer|Waiting|Downloading|Verifying Checksum|Download complete|Extracting|Pull complete|Already exists|Preparing|Pushing|Pushed|Layer already exists|Mounted from \\S+)(?:\\s+(.*))?$`,
  'i',
);

/**
 * BuildKit step header lines that tick every 0.1s, including multi-word bake stages:
 * `=> [builder 30/31] RUN pnpm build   12.3s`
 * `=> CACHED [app deps 4/22] COPY apps/app/package.json ./apps/app/`
 * `#14 [builder 30/31] RUN pnpm build 12.3s`
 */
const BUILDKIT_STEP = /^(?:#\d+\s+)?(?:=>\s+)?(?:CACHED\s+)?\[([\w.-]+(?:\s+[\w.-]+)*?)\s+(\d{1,4})\/(\d{1,4})\]\s+(.+?)\s*$/;
const BUILDKIT_COPY_CMD = /^(?:COPY|ADD)\b/i;
const BUILDKIT_TRANSFER = /^(?:#\d+\s+)?=>\s*=>\s*transferring\s+([\w.-]+)\s*:/i;
const BUILDKIT_INTERNAL = /^(?:#\d+\s+)?=>\s+\[((?:[\w.-]+\s+)?internal)\]\s+(.+?)\s*$/i;

/**
 * Generic CLI spinner lines (ora, clack, Convex CLI, pnpm, etc.):
 * `⠋ Bundling component schemas and implementations...`
 * `⠙ Verifying that the push isn't deleting large indexes...`
 */
const SPINNER_GLYPH = '(?:[\u2800-\u28ff]|[◐◓◑◒◴◷◶◵])';
const SPINNER_LINE = new RegExp(`^\\s*${SPINNER_GLYPH}\\s+(.+?)\\s*$`);
const SPINNER_SETTLED = /^\s*[✔✓✘✕✗]\s+(.+?)\s*$/;

/** Generic copying status lines (`Copying src/a.ts -> dist/a.ts`, `Copying assets 12/40`). */
const GENERIC_COPYING = /^\s*(?:[▸►•→-]\s+)?copying\s+.+$/i;

function normalizeSpinnerText(text: string): string {
  return text
    .replace(/\s*\(\d+(?:\.\d+)?(?:ms|s)\)\s*$/i, '')
    .replace(/\s+\d+(?:\.\d+)?(?:ms|s)\s*$/i, '')
    .replace(/(?:\.\.\.|…)+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Return a stable coalesce key if `line` is a live-updating progress row that should
 * replace its previous frame in place, or undefined for normal log lines.
 */
export function liveLineKey(line: string): string | undefined {
  const trimmed = line.trim();
  if (trimmed === '') return undefined;

  const hdr = COMPOSE_HEADER.exec(trimmed);
  if (hdr) return `compose:hdr:${hdr[1]!.toLowerCase()}`;

  const res = COMPOSE_RESOURCE.exec(line);
  if (res) return `compose:res:${res[1]!.toLowerCase()}:${res[2]!}`;

  const layer = DOCKER_LAYER.exec(line);
  if (layer) return `docker:layer:${layer[1]!.toLowerCase()}`;

  const compact = COMPOSE_COMPACT_SERVICE.exec(line);
  if (compact) return `compose:svc:${compact[1]!}`;

  const bk = BUILDKIT_STEP.exec(trimmed);
  if (bk) {
    if (BUILDKIT_COPY_CMD.test(bk[4]!)) return `buildkit:${bk[1]!.toLowerCase()}:copy`;
    return `buildkit:${bk[1]!}:${bk[2]!}/${bk[3]!}`;
  }

  const xfer = BUILDKIT_TRANSFER.exec(trimmed);
  if (xfer) return `buildkit:transfer:${xfer[1]!.toLowerCase()}`;

  const internal = BUILDKIT_INTERNAL.exec(trimmed);
  if (internal) return `buildkit:internal:${internal[1]!.toLowerCase()}:${internal[2]!.toLowerCase()}`;

  const spin = SPINNER_LINE.exec(line);
  if (spin) {
    const norm = normalizeSpinnerText(spin[1]!);
    if (norm) return `spinner:${norm}`;
  }

  if (GENERIC_COPYING.test(trimmed)) return 'copy:generic';

  return undefined;
}

/**
 * Creates a ring-capped log buffer that coalesces in-place progress redraws
 * (Docker Compose, BuildKit, docker pull layers, bare `\r` overwrites) while
 * leaving normal log lines untouched.
 */
export function createCleanBuffer(options: CleanBufferOptions): CleanBuffer {
  const maxLines = options.maxLines;
  const slack = options.slack ?? 500;
  const windowSize = options.window ?? 80;

  const lines: string[] = [];
  /** Parallel key per line (undefined for normal lines). */
  const keys: Array<string | undefined> = [];
  /** True when the last line ended with bare `\r` and should be overwritten by the next line. */
  let crPending = false;
  /** True while we are in an active progress block (suppresses stray cursor-up blank lines). */
  let inProgressBlock = false;

  const trim = (): void => {
    if (lines.length > maxLines + slack) {
      const cut = lines.length - maxLines;
      lines.splice(0, cut);
      keys.splice(0, cut);
    }
  };

  return {
    get lines(): readonly string[] {
      return lines;
    },

    resetLive(): void {
      crPending = false;
      inProgressBlock = false;
    },

    push(line: string, cr = false): void {
      const trimmed = line.trim();

      // Suppress stray blank lines caused by ANSI cursor-up redraws inside a live progress block,
      // and collapse consecutive blank lines anywhere.
      if (trimmed === '') {
        if (cr) return;
        if (inProgressBlock) return;
        if (lines.length > 0 && lines[lines.length - 1]!.trim() === '') return;
        if (crPending && lines.length > 0) {
          crPending = false;
          return;
        }
        lines.push('');
        keys.push(undefined);
        trim();
        return;
      }

      const key = liveLineKey(line);

      // 1. Keyed live-progress row: update the most recent matching row within `windowSize`.
      if (key !== undefined) {
        inProgressBlock = true;
        crPending = false;
        const floor = Math.max(0, lines.length - windowSize);
        for (let i = lines.length - 1; i >= floor; i--) {
          if (keys[i] === key) {
            lines[i] = line;
            return;
          }
        }
        lines.push(line);
        keys.push(key);
        trim();
        return;
      }

      // 1b. Completed/failed line matching a recent spinner row: replace that spinner in place.
      const settled = SPINNER_SETTLED.exec(line);
      if (settled) {
        const matchKey = `spinner:${normalizeSpinnerText(settled[1]!)}`;
        const floor = Math.max(0, lines.length - windowSize);
        for (let i = lines.length - 1; i >= floor; i--) {
          if (keys[i] === matchKey) {
            lines[i] = line;
            keys[i] = undefined;
            crPending = false;
            return;
          }
        }
      }

      // 2. Bare `\r` overwrite: replace the previous line in place.
      if (crPending && lines.length > 0) {
        lines[lines.length - 1] = line;
        keys[keys.length - 1] = undefined;
        crPending = cr;
        inProgressBlock = cr;
        return;
      }

      // 3. Consecutive identical non-blank line: keep a single row instead of flooding the feed.
      if (lines.length > 0 && lines[lines.length - 1]!.trim() === trimmed) {
        lines[lines.length - 1] = line;
        inProgressBlock = cr;
        crPending = cr;
        return;
      }

      // 4. Normal log line (or start of a bare `\r` progress sequence).
      inProgressBlock = cr;
      crPending = cr;
      lines.push(line);
      keys.push(undefined);
      trim();
    },
  };
}
