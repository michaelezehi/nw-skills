// The curtain call: the hive folds away, the main session raises the flag, and the crew waves and
// bows. All of it is worked out from the time since it began, so any frame can be drawn alone.
import type { SwarmActor } from '../types'
import { performer, slotOf } from './cast'
import type { Move } from './cast'
import { SIZES } from './crew'
import type { Size } from './crew'
import type { Cell } from './events'
import { Canvas, EDGE, FILL_DONE, GREEN, RANK, RED, hexagon, layout, mix, pack } from './hive'
import { plain } from './plain'
import { drawGround, drawSky, setOf, sparks, title } from './set'

export type Kind = 'finale' | 'bye'
export type Stage = 'fold' | 'scene' | 'unfold' | 'over'

const FOLD = 2_200
const ENTER = 3_400
const POLE = 2_800
const [WAVE, BOW, HOP, STAND] = [3_800, 2_800, 1_500, 1_100]
const LOOP = WAVE + BOW + HOP + STAND
/** Curtain calls in a row before the crew stands still, and how long it stands before one more. */
const CALLS = 4
const REST = 30_000
const [SO_LONG, LEAVE, CLOSE, UNFOLD] = [1_900, 1_700, 500, 900]
/** From the fold to the end of the first bow: as much as the sample run shows. */
export const ONE_CALL = FOLD + ENTER + POLE + LOOP

export type Phase = { stage: Stage; /** Into the stage, in milliseconds; and for a fold, how far, 0 to 1. */ t: number; fold: number; isStill: boolean; /** Until something moves again. */ left: number }

export function phaseOf(kind: Kind, t: number): Phase {
  const on = { fold: 0, isStill: false, left: 0 }
  if (kind === 'bye') {
    const gone = SO_LONG + LEAVE + CLOSE
    if (t < gone) return { ...on, stage: 'scene', t }
    if (t < gone + UNFOLD) return { ...on, stage: 'unfold', t: t - gone, fold: 1 - (t - gone) / UNFOLD }
    return { ...on, stage: 'over', t }
  }
  if (t < FOLD) return { ...on, stage: 'fold', t, fold: t / FOLD }
  const calls = t - FOLD - ENTER - POLE - LOOP * CALLS
  if (calls < 0) return { ...on, stage: 'scene', t: t - FOLD }
  const into = calls % (REST + LOOP)
  return { ...on, stage: 'scene', t: t - FOLD, isStill: into < REST, left: Math.max(0, REST - into) }
}

const clamp = (n: number): number => Math.max(0, Math.min(1, n))
const ease = (n: number): number => clamp(n) ** 2 * (3 - 2 * clamp(n))
const arc = (f: number, high: number): number => Math.sin(Math.PI * clamp(f)) * high

/** The hive as its cells slide into the middle and that one shuts, `fold` from 0 to 1. */
export function drawFold(p: { columns: number; rows: number; cells: readonly Cell[]; fold: number }): string {
  const c = new Canvas(p.columns, p.rows)
  const { r, at, seats } = layout(p.columns, p.rows, p.cells.length)
  const inner = r * 0.97
  // One after another, the last one in as the middle begins to shut.
  const each = 0.45
  const shut = ease((p.fold - 0.78) / 0.22)
  const small = inner * (1 - shut)
  p.cells.forEach((cell, i) => {
    const f = ease((p.fold - (i / Math.max(1, p.cells.length)) * (0.75 - each)) / each)
    if (f >= 1) return
    const seat = seats[i]!
    const mid = { x: seat.x + (at.x - seat.x) * f, y: seat.y + (at.y - seat.y) * f - arc(f, r * 0.35) }
    const size = inner * (1 - 0.75 * f)
    const isBad = cell.bees.some(b => b.status === 'failed')
    hexagon(c, mid, size, FILL_DONE, () => (isBad ? RED : cell.isQueued ? EDGE : GREEN))
    const crew = [...cell.bees].sort((a, b) => RANK[a.status] - RANK[b.status])
    const spots = crew.length === 1 ? [{ x: 0, y: r * 0.1 }] : pack(size, crew.length, 1)
    if (size > 7) spots.forEach((s, k) => c.crew(crew[k]!.type, crew[k]!.status, 0, mid.x + s.x, mid.y + s.y, crew.length === 1 && size > 9 ? 'small' : 'tiny'))
  })
  if (small < 1) return c.cells()
  // The middle one flares as each of them lands.
  const land = Math.max(0, Math.sin(p.fold * Math.PI * 2 * Math.max(1, p.cells.length))) * (p.cells.length > 0 && p.fold < 0.8 ? 0.35 : 0)
  hexagon(c, at, small, mix(FILL_DONE, 0xffffff, land * 0.4), () => mix(GREEN, 0xffffff, land + shut * 0.6))
  if (small > 7) c.crew('main', 'idle', 0, at.x, at.y - 1)
  return c.cells()
}

type Spot = { actor: SwarmActor; x: number; /** Where its feet are. */ y: number; size: Size; row: number }
export type Plan = { ground: number; lead: { x: number; y: number }; spots: Spot[]; size: Size }

/** Air kept at the sides and the foot for the ragged edge. */
const SIDE = 7
const FOOT = 6
const LEAD = SIZES.full

/** Rows of the crew behind the main session, as large as leaves the scene its sky. */
export function lineUp(columns: number, rows: number, cast: readonly SwarmActor[]): Plan {
  const h = rows * 2
  const lead = { x: columns / 2, y: h - FOOT }
  const back = lead.y - LEAD.h - 2
  const fit = (size: Size): { each: number; lines: number; deep: number } => {
    const each = Math.max(1, Math.floor((columns - SIDE * 2) / slotOf(size)))
    const lines = Math.ceil(cast.length / each)
    return { each, lines, deep: FOOT + LEAD.h + 2 + lines * (SIZES[size].h + 2) }
  }
  const size = (['full', 'small', 'tiny'] as const).find(s => fit(s).deep <= h * 0.56) ?? 'tiny'
  const { each, lines } = fit(size)
  const step = SIZES[size].h + 2
  const most = Math.max(1, Math.min(lines, Math.floor((h * 0.62 - FOOT - LEAD.h - 2) / step)))
  const shown = cast.slice(0, most * each)
  const spots = shown.map((actor, i): Spot => {
    // Even rows, so nobody is left alone at the back.
    const row = Math.floor((i * most) / shown.length)
    const own = shown.map((_, k) => k).filter(k => Math.floor((k * most) / shown.length) === row)
    return { actor, row, size, x: columns / 2 + (own.indexOf(i) - (own.length - 1) / 2) * slotOf(size), y: back - row * step }
  })
  return { ground: back - (most - 1) * step - Math.floor(SIZES[size].h / 2), lead, spots, size }
}

type Doing = { move: Move; beat: number; hop: number }
const STILL: Doing = { move: 'stand', beat: 0, hop: 0 }

/** What one of them does `t` into the round of waving, bowing and cheering. `far` is how far from the middle, -1 to 1. */
export function doing(t: number, far: number): Doing {
  if (t < WAVE) {
    const own = t - Math.abs(far) * 350
    return own < 0 ? STILL : { move: 'wave', beat: Math.floor(own / 260 + far * 3 + 6) % 2, hop: 0 }
  }
  const bow = t - WAVE - Math.abs(far) * 420
  if (bow < BOW - 420) return bow > 0 && bow < 2_100 ? { move: 'bow', beat: bow < 220 || bow > 1_860 ? 0 : 1, hop: 0 } : STILL
  const hop = t - WAVE - BOW - ((far + 1) / 2) * 600
  if (hop > 0 && hop < 840) return { move: hop % 420 < 210 ? 'wave' : 'stand', beat: 0, hop: arc((hop % 420) / 420, 4) }
  return STILL
}

export type SceneInput = { columns: number; rows: number; kind: Kind; t: number; cast: readonly SwarmActor[]; isStill?: boolean; /** The terminal is held to 256 colours. */ isPlain?: boolean }

export function drawScene(p: SceneInput): string {
  const { columns: w, t } = p
  const h = p.rows * 2
  const c = new Canvas(w, p.rows)
  const { ground, lead, spots } = lineUp(w, p.rows, p.cast)
  const isBye = p.kind === 'bye'
  const up = isBye ? 1 : clamp((t - ENTER - POLE * 0.2) / (POLE * 0.4))
  const call = t - ENTER - POLE
  const loop = call > LOOP * CALLS ? (call - LOOP * CALLS) % (REST + LOOP) - REST : call % LOOP
  const tick = p.isStill ? 0 : Math.floor(t / 130)

  drawSky(c, w, ground, tick)
  if (!isBye && !p.isStill && call > -POLE * 0.4) sparks(c, w, ground, call + POLE * 0.4)
  drawGround(c, w, h, ground, up, tick)
  const set = setOf(w, ground)

  // The main session runs in, climbs the steps, comes down the pole with the flag going up, and takes its place.
  const put = (type: string, status: 'done' | 'failed' | 'idle', size: Size, x: number, y: number, d: Doing): void => {
    const { w: wide, h: tall } = SIZES[size]
    c.put(performer(type, status, size, d.move, d.beat), Math.round(x - wide / 2), Math.round(y - d.hop) - tall)
  }
  const run = clamp(t / ENTER)
  const slide = clamp((t - ENTER) / POLE)
  const step = Math.floor(t / 130)
  const isHome = isBye || slide >= 0.6
  if (!isHome) {
    const climb = Math.max(0, (run - 0.45) / 0.55) * set.steps
    const k = Math.min(set.steps, Math.floor(climb))
    const top = { x: set.stairs + set.steps * set.block - 2, y: ground - set.steps * set.block }
    if (run < 0.45) put('main', 'idle', 'full', -8 + (set.stairs + 4) * (run / 0.45), ground, { move: 'walk', beat: step, hop: 0 })
    else if (run < 1) put('main', 'idle', 'full', set.stairs - 4 + climb * set.block, ground - k * set.block, { move: 'walk', beat: step, hop: arc(climb - k, 2) })
    else if (slide < 0.2) put('main', 'idle', 'full', top.x + (set.pole - 5 - top.x) * (slide / 0.2), top.y + (set.high + LEAD.h - top.y) * (slide / 0.2), { move: 'wave', beat: 0, hop: arc(slide / 0.2, 4) })
    else put('main', 'idle', 'full', set.pole - 5, set.high + LEAD.h + (ground - set.high - LEAD.h) * up, { move: 'wave', beat: 0, hop: 0 })
  }

  const leaves = t - SO_LONG
  for (const s of [...spots].reverse()) {
    const far = (s.x - w / 2) / (w / 2)
    const side = far < 0 ? -1 : 1
    const off = side < 0 ? -10 : w + 10
    if (isBye) {
      const f = clamp((leaves - (1 - Math.abs(far)) * 450) / (LEAVE - 450))
      if (f < 1) put(s.actor.type, s.actor.status, s.size, s.x + (off - s.x) * f * f, s.y, f > 0 ? { move: step % 6 < 3 ? 'walk' : 'wave', beat: step, hop: 0 } : { move: 'wave', beat: Math.floor(t / 180 + far * 3 + 6) % 2, hop: 0 })
      continue
    }
    const f = clamp((t - s.row * 220 - Math.abs(far) * 700) / 1_900)
    const x = off + (s.x - off) * (1 - (1 - f) ** 1.6)
    // They cheer the flag up from where they stand.
    const cheer = up > 0.15 && slide < 0.95 && !isBye ? arc(((t + s.x * 9) % 420) / 420, 3) : 0
    put(s.actor.type, s.actor.status, s.size, x, s.y, call >= 0 && !p.isStill ? doing(loop, far) : f < 1 ? { move: 'walk', beat: step, hop: 0 } : cheer > 0 ? { move: 'wave', beat: 0, hop: cheer } : STILL)
  }
  if (isHome) {
    const f = isBye ? 1 : (slide - 0.6) / 0.4
    const d: Doing = isBye ? { move: 'wave', beat: Math.floor(t / 180) % 2, hop: 0 } : f < 1 ? { move: 'wave', beat: 0, hop: arc(f, 9) } : p.isStill ? STILL : doing(loop, 0)
    put('main', 'idle', 'full', set.pole + 6 + (lead.x - set.pole - 6) * clamp(f), ground + (lead.y - ground) * clamp(f), d)
  }

  if (isBye) title(c, ['SEE YOU!', 'BYE!'], set.pole, 6, ground)
  else if (up >= 1) title(c, ['ALL DONE!', 'DONE!'], set.pole, 6, ground)

  // It opens as a circle and shuts as one, on the main session.
  const whole = Math.hypot(w, h) / 2 + 4
  const open = isBye ? 1 - ease((t - SO_LONG - LEAVE) / CLOSE) : ease(t / 650)
  const eye = isBye ? { x: lead.x, y: lead.y - 4 } : { x: w / 2, y: h / 2 }
  const reach = (isBye ? Math.hypot(w / 2, h) + 4 : whole) * open
  const edge = ragged(w, h)
  c.mask((x, y) => edge(x, y) && (open >= 1 || Math.hypot(Math.floor((x - eye.x) / 2) * 2, Math.floor((y - eye.y) / 2) * 2) <= reach))
  if (p.isPlain) c.recolor(plain)
  return c.cells()
}

const rough = (n: number): number => {
  const x = Math.sin(n * 12.9898) * 43_758.5453
  return x - Math.floor(x)
}

/** Uneven blocks at every side, as if painted on: the same for a size each time. */
function ragged(w: number, h: number): (x: number, y: number) => boolean {
  const cut = (n: number, side: number): number => Math.round(rough(side * 1009 + Math.floor(n / 4) * 7) * 2) * 2 + Math.round(rough(side * 2003 + Math.floor(n / 2) * 11))
  return (x, y) => {
    const [dx, dy] = [Math.min(x - cut(y, 1), w - 1 - x - cut(y, 2)), Math.min(y - Math.floor(cut(x, 3) / 2), h - 1 - y - Math.floor(cut(x, 4) / 2))]
    return dx >= 0 && dy >= 0 && dx + dy * 2 >= 5
  }
}
