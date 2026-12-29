// The end of the road: a pole to slide down, a castle to walk into, a flag over it and fireworks.
import { mix } from '../cells'
import { ease } from '../idle/rig'
import type { Pose, Stage } from '../idle/rig'
import { noise } from '../scene/pixels'
import type { Pixels } from '../scene/pixels'

import { arc } from './crab'
import { groundOf } from './lands'
import { bodyOf } from './shape'
import type { Shape } from './shape'

const STONE = 0xd5d8ea
const SHADE = 0x9298c2
const EDGE = 0x35305c
const FLAG = 0xff5d6c

/** Where things stand, counted from the left edge of the castle's land, and how big the castle is. */
export type Plan = {
  size: number
  pole: number
  left: number
  door: number
  wide: number
  /** The widths of a tower and of the keep, half the door's, and how high each part is. */
  tower: number
  keep: number
  half: number
  tall: { door: number; wall: number; tower: number; keep: number }
}

export function planOf(s: Shape): Plan {
  const g = groundOf(s.h)
  if (!s.isWide) {
    const [size, pole, left] = [14, 9, 18]
    return { size, pole, left, door: left + size / 2, wide: left + size + 2, tower: 4, keep: 8, half: 3, tall: { door: 5, wall: 6, tower: 7, keep: 9 } }
  }
  const [size, gap] = s.w >= 60 ? [28, 11] : [20, 8]
  const left = 14 + gap
  const door = Math.min(8, g - 6)
  return { size, pole: 14, left, door: left + size / 2, wide: left + size + 2, tower: 6, keep: 14, half: size > 24 ? 5 : 4, tall: { door, wall: door + 1, tower: Math.min(door + 4, g - 3), keep: Math.min(door + 5, g - 3) } }
}

const JUMP = 9
const SLIDE = 13
const OVER = 9
const SHUT = 5
const RAISE = 9
const PARTY = 46

/** How long the walk from the pole to the door takes. */
function walkOf(s: Shape): number {
  const { door, pole } = planOf(s)
  const { half, pace } = bodyOf(s)
  return Math.ceil((door - pole - half - 2) / pace)
}

/** Frames from the jump at the pole to the last rocket. */
export const finishFrames = (s: Shape): number => JUMP + SLIDE + OVER + walkOf(s) + SHUT + RAISE + PARTY

export type Finish = { x: number; hop: number; pose: Pose; /** The pole's flag, the door and the castle's flag, 0 to 1. */ slid: number; shut: number; raised: number; party: number; isIn: boolean }

/** The whole finish at frame `t`, for a castle's land that begins at `gate`. */
export function finishAt(t: number, shape: Shape, gate: number): Finish {
  const plan = planOf(shape)
  const { half, runUp, pace } = bodyOf(shape)
  const g = groundOf(shape.h)
  const high = shape.isWide ? Math.max(3, Math.min(9, g - 9)) : 6
  const pole = gate + plan.pole
  const door = gate + plan.door
  const at = [JUMP, SLIDE, OVER, walkOf(shape), SHUT, RAISE].reduce<number[]>((sums, n) => [...sums, (sums.at(-1) ?? 0) + n], [])
  const [jumped, slid, over, inside, shut, raised] = at as [number, number, number, number, number, number]
  const base = { slid: ease(t, jumped, slid), shut: ease(t, inside, shut), raised: ease(t, shut, raised), party: t - shut, isIn: t >= inside }
  if (t < jumped) return { ...base, x: pole - runUp + (runUp - half) * (t / JUMP), hop: high * ease(t, 0, jumped), pose: { right: { x: 1, y: -3 }, eyes: 'wide' } }
  if (t < slid) return { ...base, x: pole - half, hop: high * (1 - ease(t, jumped, slid)), pose: { right: { x: 1, y: -2 }, left: { x: 0, y: -3 }, eyes: 'happy' } }
  if (t < over) return { ...base, x: pole - half + (2 * half + 2) * ((t - slid) / OVER), hop: arc(t - slid, OVER, 4), pose: { left: { x: 0, y: -3 }, right: { x: 0, y: -3 }, eyes: 'happy' } }
  return { ...base, x: Math.min(door, pole + half + 2 + (t - over) * pace), hop: 0, pose: { step: t / 2, eyes: 'open' } }
}

export function drawPole(p: Pixels, x: number, slid: number, tick: number, isWide: boolean): void {
  const g = groundOf(p.h)
  const top = Math.max(3, g - 13)
  p.rect(x, top, 1, g - top, 0xe8ecf6)
  p.rect(x - 1, top - 2, 3, 2, 0xffd23d)
  p.rect(x - 2, g - 2, 5, 2, EDGE)
  p.rect(x - 1, g - 2, 3, 1, SHADE)
  // The crab brings its own colours up as it comes down.
  const y = Math.round(g - 6 - slid * (g - 7 - top))
  const long = isWide ? 6 : 4
  for (let i = 0; i < long; i++) p.rect(x + 1 + i, y + (Math.sin(tick / 3 + i / 1.5) > 0.4 ? 1 : 0), 1, (isWide ? 4 : 3) - Math.floor(i / 3), FLAG)
  p.rect(x + 2, y + 1, 1, 1, 0xffffff)
}

/** Behind the crab: what the open door shows. */
export function drawHall(p: Pixels, plan: Plan, gate: number): void {
  const { half } = plan
  const tall = plan.tall.door
  p.rect(gate + plan.door - half, groundOf(p.h) - tall, half * 2, tall, 0x2a1838)
  p.rect(gate + plan.door - half + 2, groundOf(p.h) - 1, half * 2 - 4, 1, 0xb0304a)
}

/** The castle over whoever is walking in: its walls hide them, its door shows them. */
export function drawCastle(s: Stage, plan: Plan, gate: number, f: Pick<Finish, 'shut' | 'raised' | 'isIn'>): void {
  const { p, tick } = s
  const g = groundOf(p.h)
  const [x, size] = [gate + plan.left, plan.size]
  const door = { half: plan.half, tall: plan.tall.door }
  const { wall, tower, keep } = plan.tall
  const mid = gate + plan.door
  // A small tower is all edge if its shaded side is as deep as a big one's.
  const shade = plan.tower > 4 ? 4 : 2
  const block = (bx: number, wide: number, tall: number): void => {
    for (let j = 0; j < tall; j++) {
      for (let i = 0; i < wide; i++) {
        const [px, py] = [Math.round(bx + i), g - 1 - j]
        if (px >= mid - door.half && px < mid + door.half && j < door.tall && !(j === door.tall - 1 && (px === mid - door.half || px === mid + door.half - 1))) continue
        const isSeam = j % 3 === 2 || (i + (Math.floor(j / 3) % 2) * 2) % 5 === 4
        p.set(px, py, i === 0 || i === wide - 1 ? EDGE : i > wide - shade ? SHADE : isSeam ? mix(STONE, SHADE, 0.45) : STONE)
      }
    }
    for (let i = 0; i < wide; i += 4) p.rect(Math.round(bx + i), g - tall - 2, 2, 2, EDGE), p.rect(Math.round(bx + i), g - tall - 1, 2, 1, STONE)
    p.rect(Math.round(bx), g - tall, wide, 1, EDGE)
  }
  block(x + (size - plan.keep) / 2, plan.keep, keep)
  block(x + 2, size - 4, wall)
  block(x, plan.tower, tower)
  block(x + size - plan.tower, plan.tower, tower)
  const lit = f.isIn ? (tick % 20 < 17 ? 0xffe27a : 0xffc23d) : 0x3b3568
  if (plan.tower > 4) for (const wx of [x + 2, x + size - 4]) p.rect(wx, g - tower + 3, 2, 3, lit)
  else for (const wx of [x + 1, x + size - 2]) p.rect(wx, g - tower + 2, 1, 2, lit)
  if (f.shut > 0) {
    const down = Math.round(door.tall * f.shut)
    p.rect(mid - door.half, g - door.tall, door.half * 2, down, 0x7a4a2c)
    for (let i = 1; i < door.half * 2; i += 3) p.rect(mid - door.half + i, g - door.tall, 1, down, 0x5a3420)
  }
  if (f.raised > 0) {
    const top = Math.max(0, g - keep - 2 - Math.round(6 * f.raised))
    p.rect(mid, top, 1, g - keep - 1 - top, 0xe8ecf6)
    const [long, deep] = plan.tower > 4 ? [6, 3] : [4, 2]
    for (let i = 0; i < long; i++) p.rect(mid + 1 + i, top + (Math.sin(tick / 3 + i / 1.5) > 0.4 ? 1 : 0), 1, deep, FLAG)
  }
}

const SPARKS = [0xffd23d, 0xff6fb5, 0x5fe3ff, 0x9dff7a, 0xffffff]

/** One rocket after another over the roofs, `t` frames after the door shut, inside `wide` columns from `from`. */
export function drawFireworks(p: Pixels, t: number, seed: number, from: number, wide: number): void {
  for (let n = 0; n < 5; n++) {
    const age = t - n * 8
    if (age < 0 || age > 13) continue
    const x = from + wide * (0.12 + noise(seed + n * 3) * 0.76)
    const y = 3 + noise(seed + n * 3 + 1) * (p.h * 0.32)
    const color = SPARKS[n % SPARKS.length]!
    const r = age * 0.62
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5
      p.set(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r + age * 0.12, age > 10 ? mix(color, 0x3a3568, 0.5) : i % 2 ? color : 0xffffff)
    }
  }
}
