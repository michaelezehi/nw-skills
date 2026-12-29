// Where the idle show plays. Three places are the game's own; the rest are drawn here, most of
// them at an hour the dice pick, so the same place rarely looks the same twice.
import { mix } from '../cells'
import { LANDS } from '../scene/lands'
import { noise, wrap } from '../scene/pixels'
import type { Pixels } from '../scene/pixels'

import { disc, glow } from './rig'

export type PlaceName = 'meadow' | 'city' | 'reef' | 'beach' | 'desert' | 'snow' | 'moon' | 'hall' | 'room' | 'lake' | 'woods' | 'club'

export type Place = {
  /** Where feet stand, as a part of the height. */
  ground: number
  paint: (p: Pixels, far: number, tick: number, seed: number) => void
}

const WHITE = 0xffffff

type Hour = { sky: readonly number[]; sun: number; isNight: boolean; land: number }
const HOURS: readonly Hour[] = [
  { sky: [0x3b86dc, 0x74bdf0, 0xc9ecfa], sun: 0xfff6c8, isNight: false, land: 0 },
  { sky: [0x4a4f9c, 0xb678b0, 0xf8a98f, 0xffe0a6], sun: 0xfff0c0, isNight: false, land: 0.12 },
  { sky: [0x2b2a6b, 0x7b3f8c, 0xe0607a, 0xffb070], sun: 0xffd28a, isNight: false, land: 0.25 },
  { sky: [0x060a20, 0x111a44, 0x2a3470], sun: 0xf3f0ff, isNight: true, land: 0.5 },
]
const DUSK = 0x141a44

const hourOf = (seed: number): Hour => HOURS[Math.floor(noise(seed + 41) * HOURS.length)]!
export const isNightAt = (seed: number): boolean => hourOf(seed).isNight

function stars(p: Pixels, tick: number, low: number, count = Math.floor(p.w / 3)): void {
  for (let i = 0; i < count; i++) {
    const isLit = (tick + i * 7) % 46 < 3
    p.set(noise(900 + i * 2) * p.w, noise(901 + i * 2) * low, isLit ? WHITE : i % 3 ? 0x5b679c : 0x9aa6d6)
  }
}

/** The sky at an hour with its sun or moon, and what floats in it. */
function skyAt(p: Pixels, hour: Hour, far: number, tick: number, seed: number, low: number): void {
  p.sky(hour.sky)
  if (hour.isNight) stars(p, tick, low)
  const r = Math.max(3, Math.round(p.h * 0.1))
  const [x, y] = [p.w * (0.62 + noise(seed + 3) * 0.28), p.h * (0.16 + noise(seed + 4) * 0.12)]
  if (!hour.isNight) glow(p, x, y, r * 2.1, hour.sun, 0.45)
  disc(p, x, y, r, hour.sun)
  if (hour.isNight) for (const [i, j] of [[-0.4, 0.1], [0.3, -0.4], [0.25, 0.45]] as const) disc(p, x + i * r, y + j * r, Math.max(1, r * 0.18), 0xcfcbe6)
  if (hour.isNight) return
  const span = p.w + 30
  for (let i = 0; i < 3; i++) {
    const cx = wrap(noise(seed + 60 + i) * span - far * 0.1 - tick * 0.06, span) - 15
    const cy = p.h * (0.08 + i * 0.09)
    const long = 8 + i * 3
    p.rect(cx + 2, cy, long - 5, 1, mix(hour.sky[1]!, WHITE, 0.75))
    p.rect(cx, cy + 1, long, 1, mix(hour.sky[1]!, WHITE, 0.85))
    p.rect(cx + 1, cy + 2, long - 1, 1, mix(hour.sky[1]!, WHITE, 0.55))
  }
}

/** Everything under a line, its edge a shade lighter. */
function rise(p: Pixels, at: (x: number) => number, color: number, crest: number, low = p.h): void {
  for (let x = 0; x < p.w; x++) {
    const top = Math.round(at(x))
    p.set(x, top, crest)
    for (let y = top + 1; y < low; y++) p.set(x, y, color)
  }
}

function floor(p: Pixels, top: number, color: number, edge: number): void {
  p.rect(0, top, p.w, p.h - top, color)
  p.rect(0, top, p.w, 1, edge)
}

function palm(p: Pixels, x: number, foot: number, tall: number, tick: number, dim: number): void {
  const lean = (i: number): number => Math.sin(i / tall) * tall * 0.22
  for (let i = 0; i < tall; i++) p.rect(x + lean(i), foot - i, 2, 1, mix(i % 3 ? 0x8a5a3c : 0x6f452c, DUSK, dim))
  const top = { x: x + lean(tall) + 1, y: foot - tall }
  const sway = Math.sin(tick / 11) * 0.8
  for (const [dx, dy] of [[-9, 2], [-7, -3], [0, -5], [7, -3], [9, 2]] as const) {
    const size = tall / 18
    for (let i = 0; i <= 8; i++) {
      const f = i / 8
      const [lx, ly] = [top.x + dx * size * f + sway * f, top.y + dy * size * f + f * f * 5 * size]
      p.rect(lx, ly, 1, f < 0.8 ? 2 : 1, mix(i % 2 ? 0x2fa35e : 0x49c274, DUSK, dim))
    }
  }
}

function beach(p: Pixels, far: number, tick: number, seed: number): void {
  const hour = hourOf(seed)
  const sea = Math.round(p.h * 0.52)
  const sand = Math.round(p.h * 0.74)
  skyAt(p, hour, far, tick, seed, sea)
  for (let y = sea; y < sand; y++) p.rect(0, y, p.w, 1, mix(mix(0x2fb6cf, 0x1565a8, (sand - y) / (sand - sea)), DUSK, hour.land))
  for (let i = 0; i < p.w / 3; i++) {
    const y = sea + Math.floor(noise(300 + i) * (sand - sea))
    const x = wrap(noise(700 + i) * p.w + Math.sin(tick / 13 + i) * 3, p.w)
    if ((tick + i * 5) % 30 < 18) p.rect(x, y, 2 + (i % 3), 1, mix(0x9fe8f2, DUSK, hour.land * 0.7))
  }
  // A sail far out.
  const bx = wrap(noise(seed + 9) * p.w + tick * 0.05, p.w + 10) - 5
  for (let i = 0; i < 4; i++) p.rect(bx - i / 2, sea - 5 + i, 1 + i, 1, mix(0xfff3e0, DUSK, hour.land))
  p.rect(bx - 2, sea - 1, 5, 1, 0x6b3b34)
  const tide = Math.sin(tick / 16) * 1.5
  rise(p, x => sand + tide + Math.sin(x / 9 + tick / 20), mix(0xe9cf96, DUSK, hour.land), mix(0xffffff, DUSK, hour.land * 0.6))
  for (let x = 0; x < p.w; x++) if (noise(x + 5) > 0.84) p.set(x, sand + 5 + noise(x + 77) * (p.h - sand - 5), mix(0xc9a868, DUSK, hour.land))
  palm(p, p.w * 0.88, Math.round(p.h * 0.84), Math.round(p.h * 0.42), tick, hour.land * 0.8)
}

function desert(p: Pixels, far: number, tick: number, seed: number): void {
  const hour = hourOf(seed)
  const shade = (c: number): number => mix(c, DUSK, hour.land)
  skyAt(p, hour, far, tick, seed, p.h * 0.55)
  // Flat-topped rocks a long way off.
  const wide = 34
  rise(p, x => {
    const k = Math.floor((x + far * 0.12) / wide)
    const across = wrap(x + far * 0.12, wide)
    const tall = noise(k + 21) > 0.35 ? p.h * (0.12 + noise(k + 22) * 0.16) : 0
    const edge = Math.min(across - 4, wide - 6 - across)
    return p.h * 0.66 - (edge > 0 ? Math.min(tall, edge * 3) : 0)
  }, shade(0xb5623f), shade(0xd98757))
  rise(p, x => p.h * 0.73 - Math.sin((x + far * 0.4) / 17) * p.h * 0.045, shade(0xd99a5b), shade(0xf0bd7c))
  const ground = Math.round(p.h * 0.84)
  const GAP = 23
  for (let k = Math.floor((far * 0.6) / GAP) - 1; k * GAP - far * 0.6 < p.w + 8; k++) {
    if (noise(k + 510) < 0.45) continue
    const x = Math.round(k * GAP - far * 0.6)
    const tall = 5 + Math.floor(noise(k + 511) * p.h * 0.1)
    p.rect(x, ground - tall, 2, tall, shade(0xa39a5c))
    p.rect(x - 2, ground - tall + 2, 1, 3, shade(0xa39a5c))
    p.rect(x - 1, ground - tall + 4, 1, 1, shade(0xa39a5c))
    p.rect(x + 3, ground - tall + 1, 1, 3, shade(0x8f8850))
  }
  floor(p, ground, shade(0xe8b872), shade(0xffdb9a))
  for (let x = 0; x < p.w; x++) {
    const n = noise(Math.floor(x + far) + 33)
    if (n > 0.88) p.rect(x, ground + 3 + ((n * 1000) % 4), 2, 1, shade(0xc68f50))
  }
}

function snow(p: Pixels, far: number, tick: number, seed: number): void {
  const hour = hourOf(seed)
  const shade = (c: number): number => mix(c, DUSK, hour.land)
  skyAt(p, hour, far, tick, seed, p.h * 0.6)
  if (hour.isNight) {
    // Northern lights: a curtain that folds slowly.
    for (let x = 0; x < p.w; x++) {
      const fold = Math.sin(x / 9 + tick / 26) + Math.sin(x / 23 - tick / 40)
      const top = p.h * 0.16 + fold * 3
      for (let y = 0; y < p.h * 0.22; y++) if (fold > -0.9) p.tint(x, top + y, y < p.h * 0.1 ? 0x5dffb0 : 0x7f7bff, 0.32 - (y / (p.h * 0.22)) * 0.24)
    }
  }
  const ridge = (x: number): number => {
    const at = wrap(x + far * 0.12, 46)
    return p.h * 0.34 + Math.abs(at - 23) * (p.h * 0.015) + noise(Math.floor((x + far * 0.12) / 3)) * 1.5
  }
  for (let x = 0; x < p.w; x++) {
    const top = Math.round(ridge(x))
    for (let y = top; y < p.h * 0.8; y++) p.set(x, y, shade(y - top < p.h * 0.1 + (x % 3) ? 0xf4f8ff : 0x7f93bd))
  }
  const ground = Math.round(p.h * 0.84)
  const GAP = 9
  for (let k = Math.floor((far * 0.6) / GAP) - 1; k * GAP - far * 0.6 < p.w + 8; k++) {
    if (noise(k + 640) < 0.35) continue
    const x = Math.round(k * GAP - far * 0.6 + noise(k + 90) * 4)
    const tall = 7 + Math.floor(noise(k + 641) * p.h * 0.16)
    for (let i = 0; i < tall; i++) {
      const half = Math.min(4, Math.floor((i % 4) * 0.9 + i / 5))
      for (let q = -half; q <= half; q++) p.set(x + q, ground - tall + i, shade(i % 4 === 0 || q === -half ? 0xeaf2ff : 0x2e6b66))
    }
  }
  floor(p, ground, shade(0xdfe9fa), shade(0xffffff))
  for (let x = 0; x < p.w; x++) if (noise(Math.floor(x + far) + 71) > 0.88) p.rect(x, ground + 3, 3, 1, shade(0xbccbea))
  for (let i = 0; i < p.w / 3; i++) {
    const y = wrap(noise(i + 12) * p.h + tick * (0.35 + noise(i) * 0.3), p.h)
    p.set(wrap(noise(i + 44) * p.w + Math.sin(tick / 9 + i) * 2 - far, p.w), y, shade(0xffffff))
  }
}

function moon(p: Pixels, far: number, tick: number, seed: number): void {
  p.sky([0x05060f, 0x0b0d22, 0x171a38])
  stars(p, tick, p.h * 0.8, Math.floor(p.w / 2))
  // Home, half lit.
  const r = Math.round(p.h * 0.17)
  const [ex, ey] = [p.w * (0.66 + noise(seed) * 0.18), p.h * 0.26]
  glow(p, ex, ey, r * 1.35, 0x6fb4ff, 0.3)
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y >= r * r) continue
      const isLand = noise(Math.floor((x + 40 + tick / 30) / 3) * 31 + Math.floor((y + 40) / 2) * 7) > 0.62
      const isCloud = noise(Math.floor((x + tick / 14) / 4) * 13 + (y + 60) * 5) > 0.86
      p.set(ex + x, ey + y, mix(isCloud ? WHITE : isLand ? 0x57b26b : 0x2f7fe0, 0x070a1c, x + y > r * 0.45 ? 0.7 : 0))
    }
  }
  rise(p, x => p.h * 0.72 - Math.sin((x + far * 0.3) / 12) * 2 - Math.sin((x + far * 0.3) / 31) * 3, 0x5a5f7c, 0x8288a8)
  const ground = Math.round(p.h * 0.82)
  floor(p, ground, 0x9a9fb8, 0xcfd3e6)
  for (let i = 0; i < p.w / 14; i++) {
    const x = wrap(noise(i + 800) * p.w - far, p.w)
    const y = ground + 3 + noise(i + 801) * Math.max(1, p.h - ground - 5)
    p.rect(x, y, 5, 1, 0x71768f)
    p.rect(x + 1, y + 1, 4, 1, 0xb9bed4)
  }
  // A flag that never needs wind.
  const fx = Math.round(p.w * 0.12)
  p.rect(fx, ground - 11, 1, 11, 0xdfe3f2)
  p.rect(fx + 1, ground - 11, 6, 4, 0xff6b6b)
  p.rect(fx + 1, ground - 9, 6, 1, 0xffe27a)
}

function hall(p: Pixels, _far: number, tick: number, seed: number): void {
  const back = [0x2a3f8f, 0x5a2f7f, 0x1f6b6a][Math.floor(noise(seed + 8) * 3)]!
  p.sky([mix(back, 0, 0.55), back, mix(back, WHITE, 0.12)])
  for (let i = 0; i < 16; i++) p.set(noise(i + 230) * p.w, noise(i + 231) * p.h * 0.6, (tick + i * 5) % 24 < 12 ? 0xffe9a8 : mix(back, 0xffe9a8, 0.4))
  const ground = Math.round(p.h * 0.84)
  // Two lights that wander over the stage.
  for (const [from, phase] of [[0.18, 0], [0.82, 2.4]] as const) {
    const to = p.w * (0.46 + Math.sin(tick / 23 + phase) * 0.12)
    for (let y = 0; y < ground; y++) {
      const f = y / ground
      const mid = p.w * from + (to - p.w * from) * f
      const half = 1 + f * p.h * 0.24
      for (let x = Math.ceil(mid - half); x <= mid + half; x++) p.tint(x, y, 0xfff2c0, 0.17)
    }
  }
  floor(p, ground, 0x8a5636, 0xc98a55)
  for (let x = 0; x < p.w; x += 9) p.rect(x, ground + 1, 1, p.h - ground, 0x6f4229)
  const side = Math.round(p.w * 0.13)
  for (let x = 0; x < side; x++) {
    const fold = Math.sin((x / side) * 14)
    const color = mix(0xa31f3a, fold > 0.3 ? 0xff6a7a : 0x3a0716, fold > 0.3 ? 0.3 : fold < -0.4 ? 0.5 : 0)
    p.rect(x, 0, 1, ground + 1, color)
    p.rect(p.w - 1 - x, 0, 1, ground + 1, color)
  }
  for (let x = 0; x < p.w; x++) p.rect(x, 0, 1, 4 + Math.round(Math.abs(Math.sin(x / 5)) * 3), x % 10 < 5 ? 0xa31f3a : 0x7d1730)
  for (let x = 4; x < p.w; x += 8) p.rect(x, p.h - 2, 3, 2, (tick >> 2) % 2 === (x >> 3) % 2 ? 0xfff0b0 : 0xe0a83f)
}

function room(p: Pixels, _far: number, tick: number, seed: number): void {
  const wall = [0x3d5a80, 0x7a4f6d, 0x4a7c6f, 0xb07d4f][Math.floor(noise(seed + 5) * 4)]!
  const hour = hourOf(seed)
  const ground = Math.round(p.h * 0.84)
  p.rect(0, 0, p.w, ground, wall)
  for (let x = 0; x < p.w; x += 8) p.rect(x, 0, 3, ground, mix(wall, WHITE, 0.05))
  // The window, with the hour outside it.
  const [wx, wy, ww, wh] = [Math.round(p.w * 0.66), Math.round(p.h * 0.14), Math.round(Math.min(26, p.w * 0.24)), Math.round(p.h * 0.36)]
  p.rect(wx - 2, wy - 2, ww + 4, wh + 4, 0xf1e4cf)
  for (let y = 0; y < wh; y++) p.rect(wx, wy + y, ww, 1, hour.sky[Math.min(hour.sky.length - 1, Math.floor((y / wh) * hour.sky.length))]!)
  disc(p, wx + ww * 0.68, wy + wh * 0.34, Math.max(2, wh * 0.16), hour.sun)
  if (hour.isNight) for (let i = 0; i < 9; i++) p.set(wx + noise(i + 5) * ww, wy + noise(i + 6) * wh, (tick + i * 6) % 40 < 4 ? WHITE : 0x8c97c8)
  else p.rect(wx + wrap(tick * 0.05 + 4, ww - 7), wy + wh * 0.62, 7, 2, WHITE)
  p.rect(wx + (ww >> 1), wy, 1, wh, 0xf1e4cf)
  p.rect(wx, wy + (wh >> 1), ww, 1, 0xf1e4cf)
  p.rect(wx - 3, wy + wh + 2, ww + 6, 2, 0xd8c4a5)
  // A shelf of books and a plant.
  const [sx, sy, sw] = [Math.round(p.w * 0.08), Math.round(p.h * 0.36), Math.round(p.w * 0.24)]
  p.rect(sx, sy, sw, 2, 0x6b4630)
  for (let x = 0; x < sw - 8; x += 3) {
    const tall = 5 + Math.floor(noise(seed + x) * 4)
    p.rect(sx + 1 + x, sy - tall, 2, tall, [0xe0607a, 0xffc857, 0x5bc0be, 0xf3f0ff, 0x7f8df0][Math.floor(noise(seed + x + 50) * 5)]!)
  }
  p.rect(sx + sw - 5, sy - 3, 4, 3, 0xc97a4a)
  for (const [i, j] of [[-1, -5], [0, -6], [1, -7], [2, -6], [3, -5], [4, -6], [1, -4], [2, -4]] as const) p.set(sx + sw - 5 + i, sy + j + (i === 4 && tick % 30 < 15 ? 1 : 0), 0x58c27d)
  p.rect(0, ground - 2, p.w, 2, mix(wall, WHITE, 0.4))
  floor(p, ground, 0x9c6b45, 0xc28d5f)
  for (let x = 0; x < p.w; x += 13) p.rect(x, ground + 1, 1, p.h, 0x7f5435)
  const rug = Math.min(p.w * 0.7, 74)
  p.rect(p.w * 0.45 - rug / 2, ground + 2, rug, Math.max(2, p.h - ground - 4), 0xc0455e)
  p.rect(p.w * 0.45 - rug / 2 + 2, ground + 3, rug - 4, 1, 0xf1c27d)
}

function lake(p: Pixels, far: number, tick: number, seed: number): void {
  const hour = hourOf(seed)
  const shade = (c: number): number => mix(c, DUSK, hour.land)
  const water = Math.round(p.h * 0.62)
  skyAt(p, hour, far, tick, seed, water)
  rise(p, x => p.h * 0.44 - Math.sin(x / 15 + seed) * p.h * 0.08 - Math.sin(x / 6) * 1.4, shade(0x5d7fb0), shade(0x86a5cc), water)
  for (let x = 0; x < p.w; x += 3) {
    const tall = 4 + Math.floor(noise(x + 310) * p.h * 0.1)
    for (let i = 0; i < tall; i++) for (let q = -Math.floor(i / 2.5); q <= Math.floor(i / 2.5); q++) p.set(x + q, water - tall + i, shade(q < 0 ? 0x2f7d61 : 0x25654f))
  }
  // The water carries the sky upside down, darker, broken by moving light.
  for (let y = water; y < p.h; y++) {
    const from = Math.max(0, water - Math.round((y - water) * 1.5) - 2)
    const slide = Math.round(Math.sin(y / 1.7 + tick / 7))
    for (let x = 0; x < p.w; x++) p.set(x, y, mix(p.px[from * p.w + clampX(x + slide, p.w)]!, 0x0f3f6e, 0.5))
  }
  for (let i = 0; i < p.w / 5; i++) {
    const y = water + 1 + noise(i + 71) * (p.h - water - 2)
    if ((tick + i * 7) % 34 < 20) p.rect(wrap(noise(i + 72) * p.w + tick * 0.08, p.w), y, 2 + (i % 4), 1, mix(p.px[Math.round(y) * p.w]!, WHITE, 0.4))
  }
}

const clampX = (x: number, w: number): number => Math.max(0, Math.min(w - 1, x))

function woods(p: Pixels, _far: number, tick: number, seed: number): void {
  p.sky([0x070b22, 0x101a42, 0x1f2f5c, 0x2b4664])
  stars(p, tick, p.h * 0.55, Math.floor(p.w / 2))
  disc(p, p.w * 0.84, p.h * 0.16, Math.max(3, p.h * 0.085), 0xf3efda)
  disc(p, p.w * 0.84 + p.h * 0.04, p.h * 0.145, Math.max(2, p.h * 0.07), 0x101a42)
  const ground = Math.round(p.h * 0.84)
  for (const [gap, low, high, color, add] of [[8, 0.26, 0.18, 0x16294a, 40], [13, 0.4, 0.2, 0x0d1c33, 90]] as const) {
    for (let k = 0; k * gap < p.w + gap; k++) {
      const x = Math.round(k * gap + noise(seed + k + add) * gap * 0.6)
      const tall = p.h * (low + noise(seed + k + add * 3) * high)
      for (let i = 0; i < tall; i++) {
        const half = Math.min(gap * 0.7, (i % 6) * 0.55 + i / 7)
        for (let q = -Math.floor(half); q <= half; q++) p.set(x + q, ground - tall + i, color)
      }
    }
  }
  // Fireflies.
  for (let i = 0; i < 7; i++) if ((tick + i * 9) % 30 < 12) p.set(noise(i + 3) * p.w + Math.sin(tick / 9 + i) * 4, p.h * (0.45 + noise(i + 8) * 0.3) + Math.cos(tick / 7 + i) * 2, 0xd8ff8a)
  floor(p, ground, 0x1d3a35, 0x3c6a4f)
  for (let x = 0; x < p.w; x++) if (noise(x + 19) > 0.8) p.set(x, ground - 1, 0x3c6a4f)
}

const LIGHTS = [0xff3d81, 0x3dd6ff, 0xffd23d, 0x8a5cff, 0x4dff9a]

function club(p: Pixels, _far: number, tick: number, seed: number): void {
  p.sky([0x120a2a, 0x24104a, 0x3a1560])
  const beat = tick >> 2
  const top = { x: p.w * 0.5, y: p.h * 0.15 }
  for (let i = 0; i < 5; i++) {
    const swing = Math.sin(tick / 14 + i * 1.3)
    const to = { x: p.w * (0.1 + i * 0.2) + swing * p.w * 0.12, y: p.h * 0.72 }
    for (let q = -1; q <= 1; q++) {
      const n = Math.round(to.y - top.y)
      for (let k = 6; k < n; k++) p.tint(top.x + ((to.x - top.x) * k) / n + q * (k / n) * 2.2, top.y + k, LIGHTS[(i + beat) % LIGHTS.length]!, 0.3)
    }
  }
  const r = Math.max(4, Math.round(p.h * 0.09))
  p.rect(top.x, 0, 1, top.y - r, 0x8f8ab0)
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    if (x * x + y * y > r * r) continue
    p.set(top.x + x, top.y + y, noise(((x + tick) >> 1) * 7 + (y >> 1) * 31) > 0.72 ? WHITE : x + y > r * 0.5 ? 0x6a6796 : 0xa9a6d4)
  }
  const ground = Math.round(p.h * 0.72)
  // The floor's tiles fan out from the back wall and change on the beat.
  for (let y = ground; y < p.h; y++) {
    const f = (y - ground) / (p.h - ground)
    const wide = 7 + f * 9
    for (let x = 0; x < p.w; x++) {
      const [i, j] = [Math.floor((x - p.w / 2) / wide), Math.floor(Math.sqrt(f) * 4)]
      const color = LIGHTS[Math.floor(noise(i * 17 + j * 101 + beat * 7 + seed) * LIGHTS.length)]!
      p.set(x, y, mix(color, 0x120a2a, noise(i * 5 + j * 3 + beat) > 0.45 ? 0.2 : 0.7))
    }
  }
  p.rect(0, ground, p.w, 1, 0xff9ff0)
  const thump = tick % 4 < 2 ? 1 : 0
  for (const x of [Math.round(p.w * 0.05), Math.round(p.w * 0.95) - 11]) {
    const tall = Math.round(p.h * 0.34)
    p.rect(x, ground + 3 - tall, 11, tall, 0x0c0818)
    p.rect(x, ground + 3 - tall, 11, 1, 0x4a3f78)
    disc(p, x + 5, ground - tall * 0.24, 3 + thump, 0x5d5490)
    disc(p, x + 5, ground - tall * 0.24, 1, 0x0c0818)
    disc(p, x + 5, ground + 3 - tall * 0.74, 2, 0x5d5490)
  }
}

const LAND = (name: 'meadow' | 'city' | 'reef', ground: number): Place => ({ ground, paint: (p, far, tick, seed) => LANDS[name](p, far + noise(seed + 77) * 900, tick) })

export const PLACES: Record<PlaceName, Place> = {
  meadow: LAND('meadow', 0.85),
  city: LAND('city', 0.84),
  reef: LAND('reef', 0.9),
  beach: { ground: 0.88, paint: beach },
  desert: { ground: 0.84, paint: desert },
  snow: { ground: 0.84, paint: snow },
  moon: { ground: 0.84, paint: moon },
  hall: { ground: 0.86, paint: hall },
  room: { ground: 0.88, paint: room },
  lake: { ground: 0.6, paint: lake },
  woods: { ground: 0.86, paint: woods },
  club: { ground: 0.88, paint: club },
}

