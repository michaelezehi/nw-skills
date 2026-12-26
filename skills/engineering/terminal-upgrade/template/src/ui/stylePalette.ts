/**
 * Pure colour interpolation and theme-aware semantic palettes across all 8 visual styles
 * (`aurora`, `swiss`, `cyber`, `zen`, `braun`, `tokyo`, `paper`, `solaris`), plus Paper
 * light mode and Mono adaptations.
 */
import type { DeckStyle } from '../themeFile.ts';
import { clamp } from './glyphs.ts';
import { luminance, type Tone } from './theme.ts';

function parseHex(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const byte = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
  return `#${byte(r)}${byte(g)}${byte(b)}`;
}

/** Linear RGB blend between two `#rrggbb` colours at `t` in [0, 1]. */
export function lerpHex(a: string, b: string, t: number): string {
  const u = clamp(t, 0, 1);
  const [r1, g1, b1] = parseHex(a);
  const [r2, g2, b2] = parseHex(b);
  return toHex(r1 + (r2 - r1) * u, g1 + (g2 - g1) * u, b1 + (b2 - b1) * u);
}

/** Sample a multi-stop colour ramp at `t` in [0, 1]. */
export function sampleGradient(stops: readonly string[], t: number): string {
  if (stops.length === 0) return '#fde047';
  if (stops.length === 1) return stops[0]!;
  const u = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(u));
  return lerpHex(stops[i]!, stops[i + 1]!, u - i);
}

export interface PillColors {
  fg: string;
  bg?: string;
}

export interface SemanticPalette {
  style: DeckStyle;
  gradient: readonly string[];
  doneGradient: readonly string[];
  extractGradient: readonly string[];
  tip: string;
  done: string;
  active: string;
  violet: string;
  teal: string;
  amber: string;
  rose: string;
  tag: string;
  track: string;
  pills: {
    image: PillColors;
    container: PillColors;
    network: PillColors;
    volume: PillColors;
    service: PillColors;
    cached: PillColors;
    done: PillColors;
    active: PillColors;
    extracting: PillColors;
    error: PillColors;
    waiting: PillColors;
  };
}

/** Theme-aware vibrant palette that respects Paper (light), Mono, and all 8 visual styles. */
export function semanticPalette(tone: Tone): SemanticPalette {
  const style: DeckStyle = tone.style ?? 'aurora';
  const light = luminance(tone.text) < 0.35;
  const mono = tone.accent.toLowerCase() === tone.text.toLowerCase();
  if (mono) {
    return {
      style,
      gradient: [tone.muted, tone.activity, tone.accent],
      doneGradient: [tone.activity, tone.accent],
      extractGradient: [tone.muted, tone.text],
      tip: tone.accent,
      done: tone.accent,
      active: tone.text,
      violet: tone.activity,
      teal: tone.activity,
      amber: tone.activity,
      rose: tone.activity,
      tag: tone.muted,
      track: tone.line,
      pills: {
        image: { fg: tone.text, bg: '#262624' },
        container: { fg: tone.text, bg: '#262624' },
        network: { fg: tone.text, bg: '#262624' },
        volume: { fg: tone.text, bg: '#262624' },
        service: { fg: tone.text, bg: '#262624' },
        cached: { fg: tone.activity, bg: '#262624' },
        done: { fg: tone.accent, bg: '#2c2c29' },
        active: { fg: tone.text },
        extracting: { fg: tone.activity },
        error: { fg: tone.error, bg: '#3b1515' },
        waiting: { fg: tone.muted },
      },
    };
  }
  if (light) {
    return {
      style,
      gradient: ['#4f46e5', '#0284c7', '#0d9488', '#15803d'],
      doneGradient: ['#0d9488', '#15803d', '#16a34a'],
      extractGradient: ['#7c3aed', '#db2777', '#ea580c'],
      tip: '#0369a1',
      done: '#15803d',
      active: '#0284c7',
      violet: '#7c3aed',
      teal: '#0d9488',
      amber: '#b45309',
      rose: '#be185d',
      tag: '#64748b',
      track: '#d6d3c9',
      pills: {
        image: { fg: '#0369a1', bg: '#e0f2fe' },
        container: { fg: '#6d28d9', bg: '#f3e8ff' },
        network: { fg: '#0f766e', bg: '#ccfbf1' },
        volume: { fg: '#b45309', bg: '#fef3c7' },
        service: { fg: '#be185d', bg: '#fce7f3' },
        cached: { fg: '#0f766e', bg: '#ccfbf1' },
        done: { fg: '#15803d', bg: '#dcfce7' },
        active: { fg: '#0369a1', bg: '#e0f2fe' },
        extracting: { fg: '#6d28d9', bg: '#f3e8ff' },
        error: { fg: '#b91c1c', bg: '#fee2e2' },
        waiting: { fg: '#6b6960' },
      },
    };
  }

  switch (style) {
    case 'swiss':
      return {
        style,
        gradient: ['#4f9cff', '#38bdf8', '#34d399'],
        doneGradient: ['#34d399', '#6ee7b7'],
        extractGradient: ['#ff6b4a', '#fbbf24'],
        tip: '#ffffff',
        done: '#34d399',
        active: '#4f9cff',
        violet: '#ff6b4a',
        teal: '#34d399',
        amber: '#f5e6c8',
        rose: '#ff6b4a',
        tag: '#7e8694',
        track: '#272c36',
        pills: {
          image: { fg: '#4f9cff' },
          container: { fg: '#ff6b4a' },
          network: { fg: '#34d399' },
          volume: { fg: '#f5e6c8' },
          service: { fg: '#ff6b4a' },
          cached: { fg: '#34d399', bg: '#0c2920' },
          done: { fg: '#34d399' },
          active: { fg: '#4f9cff' },
          extracting: { fg: '#ff6b4a' },
          error: { fg: '#ff6b4a', bg: '#3f110d' },
          waiting: { fg: '#7e8694' },
        },
      };
    case 'cyber':
      return {
        style,
        gradient: ['#f472b6', '#a855f7', '#22d3ee', '#4ade80'],
        doneGradient: ['#22d3ee', '#4ade80', '#bef264'],
        extractGradient: ['#f472b6', '#fb7185', '#facc15'],
        tip: '#ffffff',
        done: '#4ade80',
        active: '#22d3ee',
        violet: '#a855f7',
        teal: '#22d3ee',
        amber: '#facc15',
        rose: '#f472b6',
        tag: '#767da3',
        track: '#1e2138',
        pills: {
          image: { fg: '#a855f7' },
          container: { fg: '#f472b6' },
          network: { fg: '#22d3ee' },
          volume: { fg: '#facc15' },
          service: { fg: '#f472b6' },
          cached: { fg: '#22d3ee', bg: '#092334' },
          done: { fg: '#4ade80', bg: '#072a16' },
          active: { fg: '#22d3ee', bg: '#092334' },
          extracting: { fg: '#f472b6', bg: '#340b24' },
          error: { fg: '#fca5a5', bg: '#450a0a' },
          waiting: { fg: '#767da3' },
        },
      };
    case 'zen':
      return {
        style,
        gradient: ['#5eead4', '#86efac', '#fdba74'],
        doneGradient: ['#5eead4', '#86efac'],
        extractGradient: ['#d8b4fe', '#fdba74'],
        tip: '#f8fafc',
        done: '#86efac',
        active: '#5eead4',
        violet: '#d8b4fe',
        teal: '#5eead4',
        amber: '#fdba74',
        rose: '#fda4af',
        tag: '#6f8785',
        track: '#243333',
        pills: {
          image: { fg: '#5eead4' },
          container: { fg: '#d8b4fe' },
          network: { fg: '#86efac' },
          volume: { fg: '#fdba74' },
          service: { fg: '#fda4af' },
          cached: { fg: '#5eead4' },
          done: { fg: '#86efac' },
          active: { fg: '#5eead4' },
          extracting: { fg: '#d8b4fe' },
          error: { fg: '#fda4af' },
          waiting: { fg: '#788d8b' },
        },
      };
    case 'braun':
      return {
        style,
        gradient: ['#ff5a1f', '#fb923c', '#22c55e'],
        doneGradient: ['#22c55e', '#4ade80'],
        extractGradient: ['#ff5a1f', '#facc15'],
        tip: '#f4f3ee',
        done: '#22c55e',
        active: '#ff5a1f',
        violet: '#9ca3af',
        teal: '#22c55e',
        amber: '#ff5a1f',
        rose: '#ff5a1f',
        tag: '#6b706e',
        track: '#2b2e2c',
        pills: {
          image: { fg: '#f4f3ee', bg: '#262928' },
          container: { fg: '#ff5a1f', bg: '#2c1810' },
          network: { fg: '#22c55e', bg: '#0d2616' },
          volume: { fg: '#facc15', bg: '#2b240b' },
          service: { fg: '#f4f3ee', bg: '#262928' },
          cached: { fg: '#22c55e', bg: '#0d2616' },
          done: { fg: '#22c55e', bg: '#0d2616' },
          active: { fg: '#ff5a1f', bg: '#2c1810' },
          extracting: { fg: '#facc15', bg: '#2b240b' },
          error: { fg: '#ff5a1f', bg: '#3b120b' },
          waiting: { fg: '#6b706e' },
        },
      };
    case 'tokyo':
      return {
        style,
        gradient: ['#7aa2f7', '#bb9af7', '#ff7a93', '#e6b450'],
        doneGradient: ['#7ee787', '#e6b450'],
        extractGradient: ['#ff7a93', '#e6b450'],
        tip: '#dbe4ff',
        done: '#7ee787',
        active: '#7aa2f7',
        violet: '#bb9af7',
        teal: '#7ee787',
        amber: '#e6b450',
        rose: '#ff7a93',
        tag: '#6c7aa1',
        track: '#1c2336',
        pills: {
          image: { fg: '#7aa2f7', bg: '#15203b' },
          container: { fg: '#ff7a93', bg: '#301624' },
          network: { fg: '#7ee787', bg: '#12291c' },
          volume: { fg: '#e6b450', bg: '#2e2410' },
          service: { fg: '#bb9af7', bg: '#24193b' },
          cached: { fg: '#7ee787', bg: '#12291c' },
          done: { fg: '#7ee787', bg: '#12291c' },
          active: { fg: '#7aa2f7', bg: '#15203b' },
          extracting: { fg: '#ff7a93', bg: '#301624' },
          error: { fg: '#ff7a93', bg: '#3b121c' },
          waiting: { fg: '#6c7aa1' },
        },
      };
    case 'paper':
      return {
        style,
        gradient: ['#2563eb', '#0284c7', '#16a34a'],
        doneGradient: ['#16a34a', '#22c55e'],
        extractGradient: ['#c2410c', '#ea580c'],
        tip: '#ffffff',
        done: '#22c55e',
        active: '#60a5fa',
        violet: '#a78bfa',
        teal: '#34d399',
        amber: '#fb923c',
        rose: '#f87171',
        tag: '#9ca3af',
        track: '#33363b',
        pills: {
          image: { fg: '#93c5fd', bg: '#172554' },
          container: { fg: '#fdba74', bg: '#431407' },
          network: { fg: '#86efac', bg: '#052e16' },
          volume: { fg: '#fde047', bg: '#422006' },
          service: { fg: '#d8b4fe', bg: '#2e1065' },
          cached: { fg: '#86efac', bg: '#052e16' },
          done: { fg: '#86efac', bg: '#052e16' },
          active: { fg: '#93c5fd', bg: '#172554' },
          extracting: { fg: '#fdba74', bg: '#431407' },
          error: { fg: '#fca5a5', bg: '#450a0a' },
          waiting: { fg: '#9ca3af' },
        },
      };
    case 'solaris':
      return {
        style,
        gradient: ['#38bdf8', '#10b981', '#f59e0b', '#fb7185'],
        doneGradient: ['#10b981', '#fde047'],
        extractGradient: ['#f59e0b', '#fb7185', '#ef4444'],
        tip: '#fef08a',
        done: '#10b981',
        active: '#f59e0b',
        violet: '#fb7185',
        teal: '#38bdf8',
        amber: '#fde047',
        rose: '#fb7185',
        tag: '#8c7e7a',
        track: '#291f22',
        pills: {
          image: { fg: '#fde047', bg: '#332506' },
          container: { fg: '#fb7185', bg: '#38121b' },
          network: { fg: '#10b981', bg: '#072b20' },
          volume: { fg: '#38bdf8', bg: '#0a2638' },
          service: { fg: '#f59e0b', bg: '#361f06' },
          cached: { fg: '#10b981', bg: '#072b20' },
          done: { fg: '#10b981', bg: '#072b20' },
          active: { fg: '#fde047', bg: '#332506' },
          extracting: { fg: '#fb7185', bg: '#38121b' },
          error: { fg: '#fda4af', bg: '#450a0a' },
          waiting: { fg: '#8c7e7a' },
        },
      };
    case 'aurora':
    default:
      return {
        style,
        gradient: ['#818cf8', '#38bdf8', '#2dd4bf', '#4ade80', tone.accent],
        doneGradient: ['#2dd4bf', '#4ade80', '#a3e635'],
        extractGradient: ['#a855f7', '#ec4899', '#fb923c'],
        tip: '#f8fafc',
        done: '#4ade80',
        active: '#38bdf8',
        violet: '#c084fc',
        teal: '#2dd4bf',
        amber: '#fbbf24',
        rose: '#f472b6',
        tag: '#94a3b8',
        track: '#252d3d',
        pills: {
          image: { fg: '#38bdf8', bg: '#0c2742' },
          container: { fg: '#c084fc', bg: '#261445' },
          network: { fg: '#2dd4bf', bg: '#082c2c' },
          volume: { fg: '#fbbf24', bg: '#3b2106' },
          service: { fg: '#f472b6', bg: '#3b0f2c' },
          cached: { fg: '#2dd4bf', bg: '#082c2c' },
          done: { fg: '#4ade80', bg: '#092e1b' },
          active: { fg: '#38bdf8', bg: '#0c2742' },
          extracting: { fg: '#e879f9', bg: '#321042' },
          error: { fg: '#fca5a5', bg: '#450a0a' },
          waiting: { fg: '#8a887f' },
        },
      };
  }
}
