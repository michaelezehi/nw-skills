// The moving parts: the gradient bar, an agent's line, a breathing rule, a spinner and the
// light that crosses a title. Each is a pure function of its inputs and the frame.
import { DEFAULT, Grid, TRACK, WHITE, mix, rgbOf } from './cells'
import { CELEBRATE_MS, FRAME_MS } from './motion'

/** Green to cyan to violet, the same run the tracker cards use. */
const STOPS = ['#34d399', '#22d3ee', '#818cf8'].map(rgbOf)
const PARTY_FRAMES = CELEBRATE_MS / FRAME_MS
const SHEEN = 8
const COMET = 10

const gradientAt = (t: number): number => {
  const x = Math.min(1, Math.max(0, t)) * (STOPS.length - 1)
  const i = Math.min(STOPS.length - 2, Math.floor(x))
  return mix(STOPS[i]!, STOPS[i + 1]!, x - i)
}

const hexOf = (rgb: number): string => `#${rgb.toString(16).padStart(6, '0')}`

/** How much light falls on cell `i` of a `span` that a highlight `width` wide keeps crossing. */
const sweep = (i: number, span: number, width: number, frame: number): number => {
  const d = (frame % (span + width)) - i
  return d >= 0 && d < width ? Math.sin((Math.PI * (d + 0.5)) / width) : 0
}

/** A tail that fades behind a head crossing `span` cells, for work with no known end. */
const comet = (i: number, span: number, frame: number): number => {
  const d = (frame % (span + COMET)) - i
  return d >= 0 && d < COMET ? 1 - d / COMET : 0
}

export type BarMotion = {
  frame: number
  isMoving: boolean
  /** Frames into the finish's celebration, null outside it. */
  party: number | null
}

/** The board's bar, half a row tall: the gradient up to `ratio`, light crossing it while work is out. */
export function gradientBar(width: number, ratio: number, m: BarMotion): string {
  const grid = new Grid(width, 1)
  const filled = Math.round(width * Math.min(1, Math.max(0, ratio)))
  for (let x = 0; x < width; x++) {
    const own = gradientAt(x / Math.max(1, width - 1))
    let color = x < filled ? own : TRACK
    if (m.party !== null) {
      const d = ((m.party + 1) / PARTY_FRAMES) * (width + 8) - x
      if (d >= 0 && d < 8) color = mix(color, WHITE, 0.8 * (1 - d / 8))
    } else if (m.isMoving && x < filled) color = mix(own, WHITE, 0.45 * sweep(x, filled, SHEEN, m.frame))
    else if (m.isMoving) color = mix(TRACK, own, 0.55 * comet(x - filled, width - filled, m.frame))
    grid.set(x, 0, '▄', color, DEFAULT)
  }
  return grid.cells()
}

/**
 * One agent's line. With reported steps it fills to `ratio`; without, a comet crosses it, so a
 * worker that reports nothing still looks alive. A null `frame` holds it still.
 */
export function lineCells(width: number, ratio: number | null, color: number, frame: number | null): string {
  const grid = new Grid(width, 1)
  const filled = ratio === null ? 0 : Math.round(width * ratio)
  for (let x = 0; x < width; x++) {
    let c = TRACK
    if (x < filled) {
      c = mix(mix(color, 0, 0.35), color, filled > 1 ? x / (filled - 1) : 1)
      if (frame !== null) c = mix(c, WHITE, 0.45 * sweep(x, filled, SHEEN, frame))
    } else if (ratio === null && frame !== null) c = mix(TRACK, color, comet(x, width, frame))
    grid.set(x, 0, '━', c, DEFAULT)
  }
  return grid.cells()
}

const BREATH = 24

/** The rule under a running agent: its tier's colour, rising and falling over three seconds. */
export function breathe(color: number, frame: number): string {
  const t = 0.5 - 0.5 * Math.cos((2 * Math.PI * frame) / BREATH)
  return hexOf(mix(mix(color, 0x3a3a3a, 0.55), color, t))
}

const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
export const spinner = (frame: number): string => SPIN[frame % SPIN.length]!

const GLOW = 4

/** `text` cut in three where the light stands, or whole while it is off the end. */
export function shimmer(text: string, frame: number): [string, string, string] {
  const chars = [...text]
  const at = (frame % (chars.length + 16)) - GLOW
  const from = Math.max(0, at)
  const to = Math.max(0, Math.min(chars.length, at + GLOW))
  if (to <= from) return [text, '', '']
  return [chars.slice(0, from).join(''), chars.slice(from, to).join(''), chars.slice(to).join('')]
}
