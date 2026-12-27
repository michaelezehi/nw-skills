// The four places. Each is drawn from how far the hero has travelled, layer by layer, the far
// ones slower: nothing is stored, and the road never ends or jumps.
import type { LandName } from '../../types'

import { mix } from '../cells'
import { noise, wrap } from './pixels'
import type { Pixels } from './pixels'

const WHITE = 0xffffff

/** Points drifting left at a `pace`, wrapping round just off screen. */
function drift(p: Pixels, count: number, seed: number, far: number, pace: number, of: (x: number, y: number, i: number) => void): void {
  const span = p.w + 12
  for (let i = 0; i < count; i++) of(wrap(noise(seed + i * 2) * span - far * pace, span) - 6, noise(seed + i * 2 + 1) * p.h, i)
}

/** A line of hills: everything under it in one colour, its crest a shade lighter. */
function hills(p: Pixels, base: number, tall: number, wide: number, shift: number, color: number, crest: number): (x: number) => number {
  const at = (x: number): number => base - tall * (0.5 + 0.32 * Math.sin((x + shift) / wide) + 0.18 * Math.sin((x + shift) / (wide * 0.37) + 2))
  for (let x = 0; x < p.w; x++) {
    const top = Math.round(at(x))
    p.set(x, top, crest)
    for (let y = top + 1; y < p.h; y++) p.set(x, y, color)
  }
  return at
}

function ball(p: Pixels, cx: number, cy: number, r: number, shades: readonly number[]): void {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y >= r * r) continue
      const lit = (-x * 0.7 - y * 0.7) / r
      p.set(cx + x, cy + y, shades[Math.min(shades.length - 1, Math.floor(((lit + 1) / 2) * shades.length))]!)
    }
  }
}

function space(p: Pixels, far: number, tick: number): void {
  p.sky([0x060818, 0x0d0f2e, 0x24134a, 0x47205f])
  // Gas clouds: two slow waves crossed, in three steps so they stay soft.
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      const v = Math.sin((x + far * 0.12) / 13 + y / 7) + Math.sin((x + far * 0.12) / 21 - y / 5)
      if (v > 0.9) p.tint(x, y, 0x5b3fd0, v > 1.5 ? 0.3 : 0.15)
      else if (v < -1.3) p.tint(x, y, 0x1f8fa8, 0.16)
    }
  }
  drift(p, Math.floor(p.w / 3), 100, far, 0.12, (x, y) => p.set(x, y, 0x56608a))
  drift(p, Math.floor(p.w / 5), 300, far, 0.35, (x, y, i) => p.set(x, y, (tick + i * 7) % 40 < 4 ? WHITE : 0x9aa6d6))
  // A ringed planet, once in a long while.
  const r = Math.max(4, Math.round(p.h * 0.21))
  const px = p.w * 1.1 - wrap(far * 0.09 + p.w * 0.35, p.w * 1.1 + r * 5) + r * 2
  const py = p.h * 0.33
  const ring = (isFront: boolean): void => {
    for (let a = isFront ? 0 : 180; a < (isFront ? 180 : 360); a += 2) {
      const q = (a * Math.PI) / 180
      p.set(px + Math.cos(q) * r * 1.8, py + Math.sin(q) * r * 0.42 - Math.cos(q) * r * 0.3, 0xf2d7a0)
    }
  }
  ring(false)
  ball(p, px, py, r, [0x5a2f6b, 0x8e4478, 0xc95f7c, 0xf08d7c, 0xffc09a])
  ring(true)
  drift(p, 5, 500, far, 2.6, (x, y) => {
    for (let i = 0; i < 4; i++) p.tint(x + i, y, WHITE, 0.55 - i * 0.12)
  })
  hills(p, p.h + 1, 5, 9, far * 0.8, 0x130d2b, 0x3a2a66)
}

function reef(p: Pixels, far: number, tick: number): void {
  p.sky([0x2f9fc4, 0x15699c, 0x0d3f74, 0x0a2450])
  // Light falling in from the surface.
  for (let y = 0; y < p.h * 0.75; y++) {
    for (let x = 0; x < p.w; x++) {
      const v = Math.sin((x + y * 0.7 + far * 0.1) / 8) + Math.sin((x + y * 0.7) / 19 + tick / 60)
      if (v > 0.6) p.tint(x, y, 0xbdf3ff, (v > 1.2 ? 0.22 : 0.1) * (1 - y / (p.h * 0.75)))
    }
  }
  hills(p, p.h * 0.98, p.h * 0.42, 15, far * 0.25, 0x0c3565, 0x14487d)
  drift(p, 9, 40, far, 0.55, (x, y, i) => {
    const at = p.h * 0.12 + y * 0.45 + Math.sin(tick / 9 + i)
    const color = [0xffb14e, 0xffe27a, 0xff8fa3][i % 3]!
    p.set(x, at, color)
    p.set(x + 1, at, color)
    p.set(x + 2, at + (tick % 6 < 3 ? -1 : 1), color)
  })
  hills(p, p.h * 1.02, p.h * 0.24, 11, far * 0.6, 0x092a50, 0x10406e)
  const sand = Math.round(p.h * 0.9)
  // Weed that leans with the water, and coral, each in its own spot on the sea bed.
  const GAP = 7
  for (let k = Math.floor(far / GAP) - 1; k * GAP - far < p.w + 8; k++) {
    const x = k * GAP - far + noise(k + 900) * 4
    const kind = noise(k + 7000)
    const tall = 4 + Math.floor(noise(k + 4000) * p.h * 0.2)
    if (kind < 0.5) {
      const color = kind < 0.25 ? 0x2fae7c : 0x4cc98a
      for (let i = 0; i < tall; i++) p.set(x + Math.sin(tick / 8 + k + i / 2.5) * (i / tall) * 1.6, sand - i, i > tall - 3 ? mix(color, WHITE, 0.25) : color)
    } else if (kind < 0.85) {
      const color = kind < 0.67 ? 0xf0679a : 0xff9a5c
      const arms = [0, 2, 3, 2, 3, 1, 0]
      arms.forEach((n, i) => n && p.rect(x + i - 3, sand - n - 1, 1, n + 2, i % 2 ? color : mix(color, WHITE, 0.22)))
    }
  }
  p.rect(0, sand, p.w, p.h - sand, 0xb99a6b)
  p.rect(0, sand, p.w, 1, 0xe0c48e)
  for (let x = 0; x < p.w; x++) if (noise(Math.floor(x + far) + 12) > 0.86) p.set(x, sand + 2, 0x927650)
  drift(p, 10, 70, far, 0.9, (x, y, i) => p.tint(x + Math.sin(tick / 6 + i), wrap(y - tick * 0.5, p.h * 0.88), 0xe4fbff, 0.7))
}

function meadow(p: Pixels, far: number, tick: number): void {
  p.sky([0x343a86, 0x7c56a8, 0xdf7f92, 0xffb987, 0xffdf9e, 0xffdf9e])
  const sx = p.w * 0.68
  const sy = p.h * 0.45
  const r = Math.max(4, Math.round(p.h * 0.15))
  for (let y = -r * 2; y <= r * 2; y++) {
    for (let x = -r * 2; x <= r * 2; x++) {
      const d = Math.hypot(x, y) / r
      if (d < 1) p.set(sx + x, sy + y, y < 0 ? 0xfff3c4 : 0xffe39a)
      else if (d < 1.45) p.tint(sx + x, sy + y, 0xffe9a8, 0.35)
      else if (d < 1.9) p.tint(sx + x, sy + y, 0xffe9a8, 0.16)
    }
  }
  drift(p, 4, 20, far, 0.16, (x, y, i) => {
    const top = p.h * 0.05 + y * 0.26
    const long = 7 + (i % 3) * 3
    for (let j = 0; j < 3; j++) for (let q = j === 0 ? 2 : 0; q < long - (j === 0 ? 3 : 0); q++) p.tint(x + q - 4 + (j === 2 ? 1 : 0), top + j, 0xffe6ee, j === 2 ? 0.35 : 0.6)
  })
  hills(p, p.h * 0.8, p.h * 0.32, 14, far * 0.15, 0x8a5c9c, 0xa874ac)
  hills(p, p.h * 0.88, p.h * 0.26, 10, far * 0.35, 0x4d5f92, 0x6679a8)
  // Pines along the near ridge, taller and shorter as they come.
  const GAP = 6
  const slow = far * 0.7
  const ridge = Math.round(p.h * 0.85)
  for (let k = Math.floor(slow / GAP) - 1; k * GAP - slow < p.w + 8; k++) {
    if (noise(k + 333) < 0.3) continue
    const x = Math.round(k * GAP - slow + noise(k + 90) * 3)
    const tall = 5 + Math.floor(noise(k + 777) * p.h * 0.18)
    for (let i = 0; i < tall; i++) {
      const half = Math.min(3, Math.floor((i % 3) * 0.8 + i / 4))
      for (let q = -half; q <= half; q++) p.set(x + q, ridge - tall + i, q < 0 ? 0x2f7a5f : 0x215c4c)
    }
  }
  p.rect(0, ridge, p.w, p.h - ridge, 0x3f9a5a)
  p.rect(0, ridge, p.w, 1, 0x74c96d)
  for (let x = -2; x < p.w; x++) {
    const n = noise(Math.floor(x + far) + 50)
    if (n > 0.8) p.set(x, ridge - 1, 0x74c96d)
    if (n < 0.07) {
      p.set(x, ridge - 1, 0x2f7a45)
      p.set(x, ridge - 2, n < 0.03 ? 0xffe15c : 0xff9ecb)
    }
    if (noise(Math.floor(x + far) + 5000) > 0.8) p.rect(x, ridge + 3, 2, 1, 0x2f8049)
  }
  if (tick % 90 < 60) drift(p, 3, 610, far, 0.5, (x, y, i) => {
    const up = (tick + i * 3) % 8 < 4 ? -1 : 0
    for (const q of [-1, 0, 1]) p.set(x + q, p.h * 0.1 + y * 0.18 + (q ? up : 0), 0x4a3a72)
  })
}

function towers(p: Pixels, far: number, wide: number, low: number, high: number, foot: number, seed: number, wall: number, tick: number): void {
  for (let x = 0; x < p.w; x++) {
    const at = Math.floor(x + far)
    const k = Math.floor(at / wide)
    const across = wrap(at, wide)
    const top = Math.round(foot - low - noise(seed + k) * high)
    const isGap = across === wide - 1
    for (let y = top; y < foot; y++) {
      const isWindow = !isGap && across % 2 === 1 && (y - top) % 3 === 2
      const lit = isWindow ? noise(seed + k * 977 + across * 31 + (y - top) * 7) : 0
      const glow = [0xffd976, 0x6fe3ff, 0xff7ad0][Math.floor(noise(seed * 3 + k) * 3)]!
      const isOn = lit > 0.55 && !(lit > 0.97 && tick % 50 < 25)
      p.set(x, y, isOn ? mix(wall, glow, lit > 0.8 ? 0.9 : 0.5) : isGap ? mix(wall, 0, 0.35) : wall)
    }
    if (across < wide - 1) p.set(x, top, mix(wall, WHITE, 0.16))
    if (across === wide >> 1 && noise(seed + k + 5) > 0.6) {
      p.rect(x, top - 3, 1, 3, wall)
      if (tick % 16 < 8) p.set(x, top - 4, 0xff4f6d)
    }
  }
}

function city(p: Pixels, far: number, tick: number): void {
  p.sky([0x0b0d2a, 0x231250, 0x64236f, 0xc04a80, 0xf58a7a])
  drift(p, Math.floor(p.w / 5), 800, far, 0.03, (x, y, i) => p.set(x, y * 0.45, (tick + i * 9) % 50 < 5 ? WHITE : 0x8a86c4))
  ball(p, p.w * 0.76, p.h * 0.24, Math.max(3, Math.round(p.h * 0.12)), [0xd8c7ea, 0xeadcf2, 0xfaf1fa, 0xffffff])
  const road = Math.round(p.h * 0.84)
  towers(p, far * 0.2, 7, p.h * 0.18, p.h * 0.34, road, 11, 0x3a2068, tick)
  towers(p, far * 0.55, 10, p.h * 0.1, p.h * 0.3, road, 29, 0x170f38, tick)
  p.rect(0, road, p.w, p.h - road, 0x1b1636)
  p.rect(0, road, p.w, 1, 0x4fe0ff)
  p.rect(0, road + 1, p.w, 1, 0x274a78)
  const line = Math.round((road + p.h) / 2) + 1
  for (let x = 0; x < p.w; x++) if (wrap(Math.floor(x + far * 2), 12) < 6) p.set(x, line, 0xffd976)
}

export const LANDS: Record<LandName, (p: Pixels, far: number, tick: number) => void> = { space, reef, meadow, city }
