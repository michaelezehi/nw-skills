// The idle show's own puppet and props: the crab with claws that reach, a speech bubble, and the
// few shapes every act draws with.
import { mix } from '../cells'
import { noise } from '../scene/pixels'
import type { Inks, Pixels, Word } from '../scene/pixels'

import { INSET } from './edge'
import type { PlaceName } from './places'

export type Spot = { x: number; y: number }

export type Stage = {
  p: Pixels
  w: number
  h: number
  /** Pixels to a unit of the crab, which is 12 by 8 of them. */
  u: number
  /** The line feet stand on. */
  ground: number
  place: PlaceName
  /** Frames into the act; it stays at the last one while the crab rests. */
  t: number
  /** Frames since the show began: blinks, flames and stars go by it. */
  tick: number
  frames: number
  seed: number
}

const CLAY = 0xe08763
const DARK = 0xb9623f
const LIT = 0xf4ab88
const INK = 0x1b1014
const LINE = 0x2a1720

/** The act's own dice: the same `n` always falls the same way within one act. */
export const roll = (s: { seed: number }, n: number): number => noise(s.seed * 7919 + n * 104729)

export const clamp = (n: number, low: number, high: number): number => Math.max(low, Math.min(high, n))

/** 0 to 1 between two frames, slow at both ends. */
export function ease(t: number, from: number, to: number): number {
  const f = clamp((t - from) / (to - from), 0, 1)
  return f * f * (3 - 2 * f)
}

export function line(p: Pixels, a: Spot, b: Spot, color: number, thick = 1): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))))
  for (let i = 0; i <= n; i++) {
    const [x, y] = [a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n]
    if (thick === 1) p.set(x, y, color)
    else p.rect(Math.round(x - thick / 2), Math.round(y - thick / 2), thick, thick, color)
  }
}

export function disc(p: Pixels, x: number, y: number, r: number, color: number): void {
  const n = Math.ceil(r)
  // A little over the true circle, or a small one has a nub on each side.
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (i * i + j * j <= r * r + r * 0.8) p.set(x + i, y + j, color)
}

/** A sprite with a dark edge round it, so it stands out from the land. */
export function stamp(p: Pixels, art: readonly string[], inks: Inks, x: number, y: number, scale: number): void {
  for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) p.sprite(art, inks, x + i, y + j, scale, LINE)
  p.sprite(art, inks, x, y, scale)
}

/** A light with a soft rim. */
export function glow(p: Pixels, x: number, y: number, r: number, color: number, much: number): void {
  const n = Math.ceil(r)
  for (let j = -n; j <= n; j++) {
    for (let i = -n; i <= n; i++) {
      const d = Math.hypot(i, j) / r
      // Three flat steps: a smooth fade would need more colours than one picture may hold.
      if (d <= 1) p.tint(x + i, y + j, color, much * (d < 0.4 ? 1 : d < 0.7 ? 0.6 : 0.28))
    }
  }
}

/** A thrown or bouncing ball, two units across. */
export function ball(s: Stage, x: number, y: number, color: number): void {
  const { p, u } = s
  const r = u === 1 ? 1.5 : 2
  disc(p, Math.round(x), Math.round(y), r + 1, LINE)
  disc(p, Math.round(x), Math.round(y), r, color)
  if (u > 1) p.set(Math.round(x) - 1, Math.round(y) - 1, mix(color, 0xffffff, 0.65))
}

export type Eyes = 'open' | 'shut' | 'wide' | 'happy'

export type Pose = {
  /** Where each claw is from where it rests, in pixels. */
  left?: Spot
  right?: Spot
  /** Counts steps while it walks. */
  step?: number
  /** Which way it looks: -1 left, 1 right. */
  look?: number
  eyes?: Eyes
  /** Off the ground, and pressed down into its legs. */
  hop?: number
  squash?: number
  isSat?: boolean
  hat?: keyof typeof HATS
  /** The shell's colour, for anybody who is not the crab. */
  skin?: number
}

const HATS = {
  band: { art: ['rrrrrrrr'], inks: { r: 0xff4d6d }, sink: 1 },
  cap: { art: ['..bbbb....', '.bbbbbb...', '.bbbbbwwww'], inks: { b: 0x3f7ae0, w: 0xdfe8ff }, sink: 0 },
  beret: { art: ['....v...', '.vvvvvvv', 'vvvvvvv.'], inks: { v: 0x7a4fd0 }, sink: 0 },
  beanie: { art: ['...ww...', '..gggg..', '.gggggg.', '.wwwwww.'], inks: { g: 0x2fa37c, w: 0xf3f6ff }, sink: 0 },
  shades: { art: ['kkkkkkkk', '.kk..kk.'], inks: { k: 0x14101f }, sink: 2 },
  helmet: { art: ['..yyyy..', '.yyyyyy.', 'YYYYYYYY'], inks: { y: 0xffc93d, Y: 0xe09a1f }, sink: 0 },
  night: { art: ['w........', '.bbb.....', '..bbbbb..', '.wwwwwww.'], inks: { b: 0x6f8df0, w: 0xf3f6ff }, sink: 0 },
} as const satisfies Record<string, { art: readonly string[]; inks: Inks; sink: number }>

type Part = readonly [x: number, y: number, w: number, h: number, color: number]

function lay(p: Pixels, parts: readonly Part[]): void {
  for (const [x, y, w, h] of parts) p.rect(x - 1, y - 1, w + 2, h + 2, LINE)
  for (const [x, y, w, h, color] of parts) p.rect(x, y, w, h, color)
}

/** The crab with its feet at `foot`. Answers the middle of the top of its head. */
export function crab(s: Stage, at: number, foot: number, pose: Pose = {}): Spot {
  const { p, u } = s
  const x = Math.round(at)
  const base = Math.round(foot - (pose.hop ?? 0))
  const legs = (pose.isSat ? 1 : 2) * u
  const top = base - legs - 6 * u + Math.round(pose.squash ?? 0)
  const left = x - 4 * u
  const shell = pose.skin ?? CLAY
  const dark = pose.skin === undefined ? DARK : mix(shell, INK, 0.3)
  const lit = pose.skin === undefined ? LIT : mix(shell, 0xffffff, 0.35)

  const feet = [0, 2, 5, 7].map((c, i): Part => {
    const up = pose.step !== undefined && (Math.floor(pose.step) + i) % 2 === 0 ? u : 0
    return [left + c * u, top + 6 * u, u, Math.max(1, base - top - 6 * u - up), dark]
  })
  lay(p, [...feet, [left, top, 8 * u, 6 * u, shell]])
  p.rect(left, top, 8 * u, 1, lit)
  p.rect(left, top + 6 * u - Math.max(1, u - 1), 8 * u, Math.max(1, u - 1), dark)

  const blink = s.tick % 31 < 1 && pose.eyes !== 'happy'
  const eyes = blink ? 'shut' : (pose.eyes ?? 'open')
  const look = Math.sign(pose.look ?? 0) * (u === 1 ? 0 : 1)
  for (const c of [1, 6]) {
    const [ex, ey] = [left + c * u + look, top + 1 + u]
    if (eyes === 'shut') p.rect(ex, ey + u - 1, u, 1, INK)
    else if (eyes === 'happy' && u > 1) {
      p.set(ex - 1, ey + 1, INK)
      p.rect(ex, ey, u, 1, INK)
      p.set(ex + u, ey + 1, INK)
    } else {
      p.rect(ex, ey, u, eyes === 'wide' ? u + 1 : u, INK)
      if (u > 1) p.set(ex, ey, 0xffffff)
    }
  }

  const claws = [
    { side: -1, reach: pose.left },
    { side: 1, reach: pose.right },
  ].map(({ side, reach }) => {
    const rest = { x: x + side * 5 * u, y: top + 3 * u }
    return { side, rest, claw: { x: Math.round(rest.x + (reach?.x ?? 0)), y: Math.round(rest.y + (reach?.y ?? 0)) } }
  })
  for (const { side, rest, claw } of claws) {
    if (Math.hypot(claw.x - rest.x, claw.y - rest.y) > 2 * u) {
      const shoulder = { x: rest.x - side * u, y: rest.y }
      line(p, shoulder, claw, LINE, u + 2)
      line(p, shoulder, claw, dark, u)
    }
    lay(p, [[claw.x - u, claw.y - u, 2 * u, 2 * u, shell]])
    p.rect(claw.x - u, claw.y - u, 2 * u, 1, lit)
  }

  if (pose.hat) {
    const { art, inks, sink } = HATS[pose.hat]
    const ink = inks as Inks
    const from = x - Math.floor(art[0]!.length / 2) * u
    art.forEach((row, j) => [...row].forEach((ch, i) => {
      const color = ink[ch]
      if (color !== undefined) p.rect(from + i * u, top + (j - art.length + sink) * u + (sink === 2 ? 1 : 0), u, u, color)
    }))
  }
  return { x, y: top }
}

/** Where a claw is on the picture, for what it holds. */
export const clawAt = (s: Stage, head: Spot, side: -1 | 1, reach: Spot = { x: 0, y: 0 }): Spot => ({
  x: Math.round(head.x + side * 5 * s.u + reach.x),
  y: Math.round(head.y + 3 * s.u + reach.y),
})

/** How far a claw must reach from its rest to be at `to`. */
export const reachTo = (s: Stage, head: Spot, side: -1 | 1, to: Spot): Spot => ({ x: to.x - head.x - side * 5 * s.u, y: to.y - head.y - 3 * s.u })

export type Plate = { side: -1 | 1; text: string; color?: number }

/** A score or a count on its own plate, in a top corner. */
export function plate(s: Stage, { side, text, color = 0xffffff }: Plate): Word {
  const [x, row] = [side < 0 ? INSET.x * s.u : s.w - INSET.x * s.u - text.length, Math.ceil((INSET.y * s.u) / 2)]
  s.p.rect(x - 1, row * 2, text.length + 2, 2, 0x14101f)
  return { x, y: row * 2, text, color }
}

/** How high something is `t` frames after it is let go at `high`, bouncing lower each time. */
export function bounce(t: number, high: number, fall = 5): number {
  if (t < fall) return high * (1 - (t / fall) ** 2)
  let [left, top, long] = [t - fall, high * 0.45, fall * 1.4]
  for (let i = 0; i < 4; i++) {
    if (left < long) return top * 4 * (left / long) * (1 - left / long)
    left -= long
    top *= 0.4
    long *= 0.7
  }
  return 0
}

const PAPER = 0xfffaf0

export function rowsOfText(text: string, most: number): string[] {
  const rows = ['']
  for (const word of text.split(' ')) {
    const last = rows.at(-1)!
    if (last && last.length + 1 + word.length > most) rows.push(word)
    else rows[rows.length - 1] = last ? `${last} ${word}` : word
  }
  return rows
}

/** What the crab says, `said` letters of it so far, on the side of its head with more room. */
export function bubble(s: Stage, head: Spot, text: string, said: number): Word[] {
  const { p, u } = s
  const isRight = head.x < p.w * 0.56
  const edge = INSET.x * u
  const room = (isRight ? p.w - head.x : head.x) - 5 * u - edge - 3
  const rows = rowsOfText(text, clamp(room, 10, 26))
  const wide = Math.max(...rows.map(r => r.length)) + 2
  const x = clamp(isRight ? head.x + 5 * u : head.x - 5 * u - wide, 1, Math.max(1, p.w - wide - edge))
  const row = clamp(Math.floor((head.y - 3 * u) / 2) - rows.length, 1, (p.h >> 1) - rows.length - 1)
  const [top, tall] = [row * 2 - 1, rows.length * 2 + 2]
  p.rect(x, top - 1, wide, tall + 2, LINE)
  p.rect(x - 1, top, wide + 2, tall, LINE)
  p.rect(x, top, wide, tall, PAPER)
  // The tail, from the near corner towards the mouth.
  const [from, step] = isRight ? [x + 1, -1] : [x + wide - 2, 1]
  for (let i = 0; i < 3; i++) {
    p.rect(Math.min(from + i * step, from + i * step - step), top + tall + i, 2, 1, LINE)
    if (i < 2) p.set(from + i * step, top + tall + i, PAPER)
  }
  let left = said
  return rows.map((r, i) => {
    const shown = r.slice(0, Math.max(0, left))
    left -= r.length
    return { x: x + 1, y: (row + i) * 2, text: shown, color: INK }
  })
}
