/**
 * Colourful truecolor progress bars for devdeck across all 8 visual themes (cycled with `T`).
 */
import { Text } from 'ink';
import type { DeckStyle } from '../themeFile.ts';
import { capsule, clamp } from './glyphs.ts';
import { lerpHex, sampleGradient, semanticPalette, type PillColors, type SemanticPalette } from './stylePalette.ts';
import { useTone } from './theme.ts';

export { lerpHex, sampleGradient, semanticPalette, type PillColors, type SemanticPalette };

export interface GradientCapsuleBarProps {
  /** 0..100 */
  percent: number;
  /** Inner cell count between `▕` and `▏`. */
  width: number;
  failed?: boolean;
  done?: boolean;
}

/** `▕███▁▁▁▏` capsule bar with a smooth multi-stop gradient across filled cells. */
export function GradientCapsuleBar({ percent, width, failed, done }: GradientCapsuleBarProps) {
  const tone = useTone();
  const pal = semanticPalette(tone);
  const inner = Math.max(0, width);
  const fill = Math.round((clamp(percent, 0, 100) / 100) * inner);
  const empty = inner - fill;

  const stops = failed ? [tone.error, '#ef4444'] : done ? pal.doneGradient : pal.gradient;
  const cells: Array<{ ch: string; color: string }> = [];
  for (let i = 0; i < fill; i++) {
    const t = inner <= 1 ? 1 : i / (inner - 1);
    const isTip = !failed && !done && fill < inner && i === fill - 1;
    cells.push({
      ch: capsule.fill,
      color: isTip ? lerpHex(sampleGradient(stops, t), pal.tip, 0.45) : sampleGradient(stops, t),
    });
  }

  return (
    <>
      <Text color={tone.line}>{capsule.left}</Text>
      {cells.map((c, i) => (
        <Text key={i} color={c.color}>
          {c.ch}
        </Text>
      ))}
      {empty > 0 ? <Text color={pal.track}>{capsule.empty.repeat(empty)}</Text> : null}
      <Text color={tone.line}>{capsule.right}</Text>
    </>
  );
}

export type SleekBarState = 'active' | 'extracting' | 'done' | 'error' | 'waiting';

export interface SleekBarProps {
  fraction?: number;
  width: number;
  state?: SleekBarState;
  pulse?: number;
}

const EIGHTHS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉', '█'] as const;

function glyphsFor(style: DeckStyle): { full: string; half: string; track: string; eighths: boolean } {
  switch (style) {
    case 'swiss':
      return { full: '▰', half: '▰', track: '▱', eighths: false };
    case 'cyber':
      return { full: '▮', half: '▮', track: '▯', eighths: false };
    case 'zen':
      return { full: '━', half: '╸', track: '─', eighths: false };
    case 'braun':
      return { full: '●', half: '◐', track: '·', eighths: false };
    case 'tokyo':
      return { full: '▓', half: '▒', track: '░', eighths: false };
    case 'paper':
      return { full: '■', half: '▪', track: '□', eighths: false };
    case 'solaris':
      return { full: '▓', half: '▒', track: '░', eighths: false };
    case 'aurora':
    default:
      return { full: '█', half: '▌', track: '░', eighths: true };
  }
}

/** Style-aware inline progress bar for LogPane rows across all 8 visual themes. */
export function SleekBar({ fraction, width, state = 'active', pulse = 0 }: SleekBarProps) {
  const tone = useTone();
  const pal = semanticPalette(tone);
  const g = glyphsFor(pal.style);
  const w = Math.max(1, width);

  if (state === 'waiting') {
    return <Text color={pal.track}>{g.track.repeat(w)}</Text>;
  }

  if (state === 'error') {
    const filled = fraction !== undefined ? Math.max(1, Math.round(clamp(fraction, 0, 1) * w)) : w;
    return (
      <>
        <Text color={tone.error}>{g.full.repeat(filled)}</Text>
        {w - filled > 0 ? <Text color={pal.track}>{g.track.repeat(w - filled)}</Text> : null}
      </>
    );
  }

  if (state === 'done') {
    const cells = Array.from({ length: w }, (_, i) => ({
      ch: g.full,
      color: sampleGradient(pal.doneGradient, w <= 1 ? 1 : i / (w - 1)),
    }));
    return (
      <>
        {cells.map((c, i) => (
          <Text key={i} color={c.color}>
            {c.ch}
          </Text>
        ))}
      </>
    );
  }

  const stops = state === 'extracting' ? pal.extractGradient : pal.gradient;

  if (fraction === undefined) {
    const waveLen = Math.max(3, Math.min(6, Math.floor(w / 2.5)));
    const span = w + waveLen;
    const head = ((pulse % span) + span) % span;
    const cells: Array<{ ch: string; color: string }> = [];
    for (let i = 0; i < w; i++) {
      const dist = head - i;
      if (dist >= 0 && dist < waveLen) {
        const t = 1 - dist / Math.max(1, waveLen - 1);
        const base = sampleGradient(stops, t);
        const ch = dist === 0 ? (g.eighths ? '▓' : g.half) : g.full;
        cells.push({ ch, color: dist === 0 ? lerpHex(base, pal.tip, 0.5) : base });
      } else {
        cells.push({ ch: g.track, color: pal.track });
      }
    }
    return (
      <>
        {cells.map((c, i) => (
          <Text key={i} color={c.color}>
            {c.ch}
          </Text>
        ))}
      </>
    );
  }

  const exact = clamp(fraction, 0, 1) * w;
  const full = Math.floor(exact);
  const rem = exact - full;
  const cells: Array<{ ch: string; color: string }> = [];

  if (g.eighths) {
    const eighth = Math.round(rem * 8);
    const empty = w - full - (eighth > 0 && full < w ? 1 : 0);
    for (let i = 0; i < full; i++) {
      const t = w <= 1 ? 1 : i / (w - 1);
      const base = sampleGradient(stops, t);
      const isTip = eighth === 0 && empty > 0 && i === full - 1;
      cells.push({ ch: '█', color: isTip ? lerpHex(base, pal.tip, 0.45) : base });
    }
    if (eighth > 0 && full < w) {
      const base = sampleGradient(stops, w <= 1 ? 1 : full / (w - 1));
      cells.push({ ch: EIGHTHS[eighth]!, color: lerpHex(base, pal.tip, 0.4) });
    }
    return (
      <>
        {cells.map((c, i) => (
          <Text key={i} color={c.color}>
            {c.ch}
          </Text>
        ))}
        {empty > 0 ? <Text color={pal.track}>{g.track.repeat(empty)}</Text> : null}
      </>
    );
  }

  const hasHalf = rem >= 0.35 && full < w;
  const empty = w - full - (hasHalf ? 1 : 0);
  for (let i = 0; i < full; i++) {
    const t = w <= 1 ? 1 : i / (w - 1);
    const isTip = !hasHalf && empty > 0 && i === full - 1;
    const base = sampleGradient(stops, t);
    cells.push({ ch: g.full, color: isTip ? lerpHex(base, pal.tip, 0.45) : base });
  }
  if (hasHalf) {
    const base = sampleGradient(stops, w <= 1 ? 1 : full / (w - 1));
    cells.push({ ch: g.half, color: lerpHex(base, pal.tip, 0.45) });
  }

  return (
    <>
      {cells.map((c, i) => (
        <Text key={i} color={c.color}>
          {c.ch}
        </Text>
      ))}
      {empty > 0 ? <Text color={pal.track}>{g.track.repeat(empty)}</Text> : null}
    </>
  );
}
