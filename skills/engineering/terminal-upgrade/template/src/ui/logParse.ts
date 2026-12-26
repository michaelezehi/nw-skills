/**
 * Pure log-line classification and target formatting for LogLine.tsx.
 * Parses Docker Compose headers/resources, docker layers, BuildKit steps, ASCII progress
 * bars, braille dot density, and semantic severities.
 */
import type { SleekBarState } from './ProgressBar.tsx';

const BRAILLE = '[\u2800-\u28ff]';
const LEAD_GLYPH = `(${BRAILLE}|[✔✓✘✕✗+!-])`;

const COMPOSE_HEADER = /^\[\+\]\s+([A-Za-z]+)\s+(?:(\d+(?:\.\d+)?s)\s+\((\d+)\/(\d+)\)|(\d+)\/(\d+)(?:\s+(\d+(?:\.\d+)?s))?)\s*$/;

const DONE_VERBS = new Set([
  'pulled', 'built', 'started', 'running', 'healthy', 'created', 'removed', 'stopped',
  'pushed', 'pull complete', 'download complete', 'already exists', 'layer already exists',
  'up-to-date', 'recreated', 'restarted', 'exists', 'found', 'skipped',
]);

const ERROR_VERBS = new Set(['error', 'failed', 'killed']);
const WAITING_VERBS = new Set(['waiting', 'paused', 'preparing']);
const EXTRACT_VERBS = new Set(['extracting', 'verifying checksum']);

const COMPOSE_VERBS_PATTERN =
  '(?:Pulling|Pulled|Building|Built|Starting|Started|Running|Healthy|Waiting|Creating|Created|Stopping|Stopped|Removing|Removed|Pushing|Pushed|Downloading|Download complete|Extracting|Pull complete|Already exists|Verifying Checksum|Recreated|Restarted|Error|Failed|Skipped|Exists|Found|Up-to-date|Killed|Paused|Unpaused)';

const COMPOSE_RESOURCE = new RegExp(
  `^\\s*[│├└─\\s]*${LEAD_GLYPH}\\s+(Image|Container|Network|Volume|Service|Build)\\s+(\\S+)(?:\\s+\\[(${BRAILLE}+)\\])?\\s+(${COMPOSE_VERBS_PATTERN})(?:\\s+(\\d+(?:\\.\\d+)?s))?\\s*$`,
  'i',
);

const COMPOSE_COMPACT = new RegExp(
  `^\\s*[│├└─\\s]*${LEAD_GLYPH}\\s+([A-Za-z0-9][A-Za-z0-9._/-]{0,60})(?:\\s+\\[(${BRAILLE}+)\\])?\\s+(${COMPOSE_VERBS_PATTERN})(?:\\s+(\\d+(?:\\.\\d+)?s))?\\s*$`,
);

const DOCKER_LAYER = new RegExp(
  `^\\s*(?:[│├└─\\s]*${LEAD_GLYPH}\\s+)?([0-9a-f]{12}):?\\s+(Pulling fs layer|Waiting|Downloading|Verifying Checksum|Download complete|Extracting|Pull complete|Already exists|Preparing|Pushing|Pushed|Layer already exists|Mounted from \\S+)(?:\\s+(.*))?$`,
  'i',
);

const BUILDKIT_STEP = /^(?:#\d+\s+)?(?:=>\s+)?(CACHED\s+)?\[([\w.-]+(?:\s+[\w.-]+)*?)\s+(\d{1,4})\/(\d{1,4})\]\s+(.*?)(?:\s+(\d+(?:\.\d+)?s))?\s*$/;
const BUILDKIT_COPY_CMD = /^(?:COPY|ADD)\b/i;
const BUILDKIT_TRANSFER = /^(?:#\d+\s+)?=>\s*=>\s*transferring\s+([\w.-]+)\s*:\s*(.+?)\s*$/i;
const GENERIC_COPYING = /^\s*(?:[▸►•→-]\s+)?copying\s+(.+?)\s*$/i;
const SPINNER_GLYPH = '([\u2800-\u28ff]|[◐◓◑◒◴◷◶◵])';
const SPINNER_LINE = new RegExp(`^\\s*${SPINNER_GLYPH}\\s+(.+?)\\s*$`);
const RATIO_INLINE = /\b(\d{1,5})\s*\/\s*(\d{1,5})\b/;
const PCT_INLINE = /\b(\d{1,3}(?:\.\d+)?)\s*%/;
const ASCII_BAR = /^(.*?)\s*[[|]([=#█▉▊▋▌▍▎▏▓▒░━╸>.-][=#█▉▊▋▌▍▎▏▓▒░━╸>.\s-]{3,})[\]|]\s*(\d{1,3}(?:\.\d+)?)\s*%(.*)$/;
const SIZE_RATIO = /(\d+(?:\.\d+)?)\s*([KMGT]?i?B)\s*\/\s*(\d+(?:\.\d+)?)\s*([KMGT]?i?B)/i;

const BRAILLE_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

function spinnerPulse(glyph: string): number {
  const idx = BRAILLE_FRAMES.indexOf(glyph);
  if (idx >= 0) return idx;
  return glyph.charCodeAt(0) % 16;
}

function textPulse(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(hash) % 24;
}

const ERRORISH = /\b(error|failed|exception|cannot|unhandled|err!)\b|^\s*[✘✕]/i;
const WARNISH = /\b(warn|warning|deprecated)\b|⚠/i;
const SUCCESSISH = /^\s*[✓✔]|\b(compiled successfully|ready in|passed|done in)\b/i;
const HEADERISH = /^\s*(==>|──|▸|Step\s+\d+\/\d+\b)/i;

/** Count filled dots in a Unicode braille string (`U+2800..U+28FF`) as a fraction 0..1. */
export function brailleFraction(braille: string): number {
  if (braille.length === 0) return 0;
  let dots = 0;
  for (let i = 0; i < braille.length; i++) {
    let bits = braille.charCodeAt(i) - 0x2800;
    if (bits < 0 || bits > 255) continue;
    while (bits > 0) {
      dots += bits & 1;
      bits >>= 1;
    }
  }
  return dots / (braille.length * 8);
}

function toBytes(value: number, unit: string): number {
  const u = unit.toLowerCase();
  if (u.startsWith('t')) return value * 1024 ** 4;
  if (u.startsWith('g')) return value * 1024 ** 3;
  if (u.startsWith('m')) return value * 1024 ** 2;
  if (u.startsWith('k')) return value * 1024;
  return value;
}

function detailFraction(detail: string | undefined): number | undefined {
  if (!detail) return undefined;
  const size = SIZE_RATIO.exec(detail);
  if (size) {
    const cur = toBytes(Number(size[1]), size[2]!);
    const total = toBytes(Number(size[3]), size[4]!);
    if (total > 0) return Math.min(1, cur / total);
  }
  const bar = /\[([=>#\s-]+)\]/.exec(detail);
  if (bar && bar[1]!.length >= 4) {
    const filled = bar[1]!.replace(/[^=>#]/g, '').length;
    return filled / bar[1]!.length;
  }
  return undefined;
}

export function durationPulse(duration?: string): number {
  if (!duration) return 0;
  const n = parseFloat(duration);
  return Number.isFinite(n) ? Math.round(n * 10) : 0;
}

export interface TargetParts {
  prefix: string;
  name: string;
  tag: string;
}

/** Splits long registry refs into dimmed parent prefix, bold short name and 7-char SHA tag. */
export function formatTarget(raw: string): TargetParts {
  let body = raw;
  let tag = '';
  const atIdx = body.indexOf('@');
  if (atIdx > 0) {
    const digest = body.slice(atIdx + 1).replace(/^sha256:/, '');
    tag = `@${digest.slice(0, 7)}`;
    body = body.slice(0, atIdx);
  } else {
    const lastSlash = body.lastIndexOf('/');
    const colonIdx = body.lastIndexOf(':');
    if (colonIdx > lastSlash && colonIdx > 0) {
      const rawTag = body.slice(colonIdx + 1);
      tag = /^[0-9a-f]{16,64}$/i.test(rawTag) ? `:${rawTag.slice(0, 7)}` : `:${rawTag}`;
      body = body.slice(0, colonIdx);
    }
  }
  const parts = body.split('/');
  if (parts.length === 1) return { prefix: '', name: body, tag };
  const name = parts[parts.length - 1]!;
  const parent = parts[parts.length - 2]!;
  return { prefix: `${parent}/`, name, tag };
}

export type ParsedLogLine =
  | { kind: 'compose-header'; action: string; done: number; total: number; duration?: string }
  | { kind: 'compose-resource'; glyph: string; resourceKind: string; target: string; braille?: string; status: string; duration?: string; state: SleekBarState }
  | { kind: 'docker-layer'; hash: string; status: string; detail?: string; fraction?: number; state: SleekBarState }
  | { kind: 'buildkit'; cached: boolean; stage: string; step: string; done: number; total: number; action?: 'copying'; command: string; duration?: string }
  | { kind: 'copy-progress'; title: string; detail: string; fraction?: number; pulse: number }
  | { kind: 'spinner'; glyph: string; label: string; pulse: number }
  | { kind: 'ascii-progress'; label: string; fraction: number; percent: number; tail: string }
  | { kind: 'plain'; severity: 'error' | 'warn' | 'success' | 'header' | 'normal'; text: string };

function verbState(status: string, glyph?: string): SleekBarState {
  const s = status.toLowerCase();
  if (ERROR_VERBS.has(s) || glyph === '✘' || glyph === '✕' || glyph === '✗') return 'error';
  if (DONE_VERBS.has(s) || glyph === '✔' || glyph === '✓') return 'done';
  if (WAITING_VERBS.has(s)) return 'waiting';
  if (EXTRACT_VERBS.has(s)) return 'extracting';
  return 'active';
}

/** Classify one ANSI-stripped log line into a structured render model. Pure. */
export function classifyLogLine(line: string): ParsedLogLine {
  const trimmed = line.trim();
  if (trimmed === '') return { kind: 'plain', severity: 'normal', text: '' };

  const hdr = COMPOSE_HEADER.exec(trimmed);
  if (hdr) {
    return {
      kind: 'compose-header',
      action: hdr[1]!,
      done: Number(hdr[3] ?? hdr[5]),
      total: Number(hdr[4] ?? hdr[6]),
      duration: hdr[2] ?? hdr[7],
    };
  }

  const res = COMPOSE_RESOURCE.exec(line);
  if (res) {
    const [, glyph, resourceKind, target, braille, status, duration] = res;
    return {
      kind: 'compose-resource',
      glyph: glyph!,
      resourceKind: resourceKind!,
      target: target!,
      braille: braille || undefined,
      status: status!,
      duration: duration || undefined,
      state: verbState(status!, glyph),
    };
  }

  const layer = DOCKER_LAYER.exec(line);
  if (layer) {
    const [, glyph, hash, status, detail] = layer;
    const state = verbState(status!, glyph);
    const cleanedDetail = detail?.replace(/\[[=>#\s-]+\]/, '').trim() || undefined;
    return {
      kind: 'docker-layer',
      hash: hash!,
      status: status!,
      detail: cleanedDetail,
      fraction: state === 'done' ? 1 : detailFraction(detail),
      state,
    };
  }

  const compact = COMPOSE_COMPACT.exec(line);
  if (compact) {
    const [, glyph, target, braille, status, duration] = compact;
    return {
      kind: 'compose-resource',
      glyph: glyph!,
      resourceKind: 'Service',
      target: target!,
      braille: braille || undefined,
      status: status!,
      duration: duration || undefined,
      state: verbState(status!, glyph),
    };
  }

  const bk = BUILDKIT_STEP.exec(trimmed);
  if (bk) {
    const done = Number(bk[3]);
    const total = Number(bk[4]);
    const command = bk[5]!;
    return {
      kind: 'buildkit',
      cached: Boolean(bk[1]),
      stage: bk[2]!,
      step: `${bk[3]!}/${bk[4]!}`,
      done,
      total,
      action: BUILDKIT_COPY_CMD.test(command) ? 'copying' : undefined,
      command,
      duration: bk[6] || undefined,
    };
  }

  const xfer = BUILDKIT_TRANSFER.exec(trimmed);
  if (xfer) {
    const detail = xfer[2]!;
    return {
      kind: 'copy-progress',
      title: `transferring ${xfer[1]!.toLowerCase()}`,
      detail,
      fraction: detailFraction(detail),
      pulse: textPulse(detail),
    };
  }

  const ascii = ASCII_BAR.exec(trimmed);
  if (ascii) {
    const pct = Number(ascii[3]);
    if (pct >= 0 && pct <= 100) {
      return { kind: 'ascii-progress', label: ascii[1]!.trim(), fraction: pct / 100, percent: Math.round(pct), tail: ascii[4]!.trim() };
    }
  }

  const spin = SPINNER_LINE.exec(line);
  if (spin) {
    const glyph = spin[1]!;
    const label = spin[2]!.replace(/(?:\.\.\.|…)+\s*$/, '').trim();
    if (label) {
      return { kind: 'spinner', glyph, label, pulse: spinnerPulse(glyph) };
    }
  }

  const copying = GENERIC_COPYING.exec(trimmed);
  if (copying) {
    const detail = copying[1]!;
    let fraction = detailFraction(detail);
    if (fraction === undefined) {
      const ratio = RATIO_INLINE.exec(detail);
      if (ratio) {
        const cur = Number(ratio[1]);
        const tot = Number(ratio[2]);
        if (tot > 0 && cur <= tot) fraction = cur / tot;
      }
    }
    if (fraction === undefined) {
      const pct = PCT_INLINE.exec(detail);
      if (pct) {
        const n = Number(pct[1]);
        if (n <= 100) fraction = n / 100;
      }
    }
    return { kind: 'copy-progress', title: 'copying', detail, fraction, pulse: textPulse(detail) };
  }

  const severity = ERRORISH.test(line)
    ? 'error'
    : WARNISH.test(line)
      ? 'warn'
      : SUCCESSISH.test(line)
        ? 'success'
        : HEADERISH.test(line)
          ? 'header'
          : 'normal';
  return { kind: 'plain', severity, text: line };
}
