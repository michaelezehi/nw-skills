// Where the quest goes: a small 8-bit land for each kind of work, drawn a few cells high. The crab
// walks through them in the Working panel, and a turn that is answered ends at the castle.
import { mix } from '../cells'
import { disc, glow, line } from '../idle/rig'
import { noise, wrap } from '../scene/pixels'
import type { Pixels } from '../scene/pixels'

export type ViewName = 'think' | 'read' | 'search' | 'web' | 'build' | 'command' | 'test' | 'ship' | 'crew' | 'write' | 'town' | 'castle'

/** `x` is where the crab is, for a land that changes round it. */
export type Look = { far: number; tick: number; seed: number; x: number }

const WHITE = 0xffffff

/** The line feet stand on. */
export const groundOf = (h: number): number => h - 3

/** Something every `gap` pixels of a layer that goes by at `pace` of the walk. */
function each(p: Pixels, far: number, gap: number, pace: number, draw: (x: number, k: number) => void): void {
  const gone = far * pace
  for (let k = Math.floor(gone / gap) - 1; k * gap - gone < p.w + gap; k++) draw(Math.round(k * gap - gone), k)
}

function floor(p: Pixels, color: number, edge: number): void {
  const g = groundOf(p.h)
  p.rect(0, g, p.w, p.h - g, color)
  p.rect(0, g, p.w, 1, edge)
}

function cloud(p: Pixels, x: number, y: number, long: number, color: number): void {
  p.rect(x + 2, y, long - 5, 1, color)
  p.rect(x, y + 1, long, 1, color)
  p.rect(x + 1, y + 2, long - 2, 1, mix(color, 0, 0.12))
}

function hills(p: Pixels, far: number, pace: number, high: number, color: number, crest: number): void {
  const g = groundOf(p.h)
  for (let x = 0; x < p.w; x++) {
    const at = x + far * pace
    const top = Math.round(g - high * (0.55 + Math.sin(at / 11) * 0.3 + Math.sin(at / 27) * 0.25))
    p.rect(x, top, 1, g - top, color)
    p.set(x, top, crest)
  }
}

/** How far apart the blocks of the thinking land hang; the crab bumps each as it passes. */
export const BLOCK_GAP = 30
export const blockTop = (h: number): number => Math.max(0, groundOf(h) - 17)

function think(p: Pixels, { far, tick, x: at }: Look): void {
  const g = groundOf(p.h)
  p.sky([0x241a58, 0x5a3c9c, 0xb27fd6])
  for (let i = 0; i < p.w / 5; i++) p.set(wrap(noise(i + 60) * p.w - far * 0.1, p.w), noise(i + 90) * p.h * 0.5, (tick + i * 7) % 40 < 4 ? WHITE : 0x9d87d8)
  each(p, far, 31, 0.35, (x, k) => cloud(p, x + noise(k) * 12, 4 + noise(k + 5) * (p.h * 0.3), 9 + Math.floor(noise(k + 7) * 6), 0x8f74d4))
  for (let x = 0; x < p.w; x++) {
    const top = g - (Math.sin((x + far) / 2.4) > 0.2 ? 1 : 0)
    p.rect(x, top, 1, p.h - top, 0xe2d2ff)
    p.set(x, p.h - 1, 0xb79be8)
  }
  each(p, far, BLOCK_GAP, 1, x => {
    const isHit = x < at - 1
    const y = blockTop(p.h)
    p.rect(x - 3, y, 7, 5, 0x3a1d10)
    p.rect(x - 2, y, 5, 5, isHit ? 0x9a6a44 : tick % 12 < 6 ? 0xffc23d : 0xffdf7a)
    p.rect(x - 2, y + 4, 5, 1, isHit ? 0x6f4a2f : 0xc9822a)
    // A question mark, as far as three pixels go.
    if (!isHit) for (const [i, j] of [[-1, 0], [0, 0], [1, 0], [1, 1], [0, 2], [0, 4]] as const) p.set(x + i, y + j, 0x5a2a0c)
  })
}

const SPINES = [0xe0607a, 0xffc857, 0x5bc0be, 0xf3f0ff, 0x7f8df0, 0x6fcf97, 0xd98757]

function read(p: Pixels, { far }: Look): void {
  const g = groundOf(p.h)
  p.sky([0x2c1812, 0x452718])
  const shift = Math.round(far * 0.7)
  for (const [board, add] of [[g - 1, 0], [g - 8, 400], [g - 15, 800], [g - 22, 1200]] as const) {
    if (board < 0) continue
    for (let x = 0; x < p.w; x++) {
      const n = x + shift
      const k = Math.floor(n / 2)
      // A gap here and there, where a book is out.
      if (noise(Math.floor(k / 5) + add + 9) < 0.14) continue
      const tall = 3 + Math.floor(noise(k + add) * 3)
      const color = SPINES[Math.floor(noise(k + add + 31) * SPINES.length)]!
      for (let j = 1; j <= tall; j++) p.set(x, board - j, mix(color, 0x2c1812, n % 2 === 0 ? 0.35 : 0.55))
    }
    p.rect(0, board, p.w, 1, 0x8a5a3a)
  }
  each(p, far, 44, 0.7, x => {
    p.rect(x, 0, 2, g, 0x5f3a26)
    glow(p, x + 22, 3, 7, 0xffd88a, 0.4)
    p.rect(x + 21, 0, 2, 2, 0xffe9a8)
  })
  floor(p, 0x8c2f3f, 0xe8b45a)
  each(p, far, 6, 1, x => p.set(x, g + 1, 0xc9505f))
}

const GEMS = [0x5fe3ff, 0xff7ad1, 0x9dff7a, 0xffd23d]

function search(p: Pixels, { far, tick, x: at }: Look): void {
  const g = groundOf(p.h)
  p.sky([0x0c0a1c, 0x1c1838, 0x2a2350])
  for (let x = 0; x < p.w; x++) {
    const n = Math.floor(x + far * 0.8)
    const drop = 1 + Math.floor(noise(n >> 2) * 4) + (noise(n >> 2) > 0.7 ? 2 - Math.abs((n % 4) - 2) : 0)
    p.rect(x, 0, 1, drop, 0x3a3364)
    p.set(x, drop, 0x57508c)
    const rise = Math.floor(noise((n >> 3) + 70) * 3)
    p.rect(x, g - rise, 1, rise, 0x322b58)
  }
  each(p, far, 19, 0.8, (x, k) => {
    const y = Math.round(g - 3 - noise(k + 3) * (g - 9))
    const isNear = Math.abs(x - at) < 13
    const color = GEMS[Math.floor(noise(k + 4) * GEMS.length)]!
    const shown = isNear ? color : mix(color, 0x1c1838, 0.7)
    p.rect(x - 1, y, 3, 1, shown)
    p.rect(x, y - 1, 1, 3, shown)
    if (isNear && (tick + k * 5) % 14 < 4) p.set(x, y, WHITE)
  })
  floor(p, 0x3d3568, 0x6d63a8)
  each(p, far, 7, 1, (x, k) => p.rect(x, g + 1, 1 + (k & 1), 1, 0x544a88))
}

export const swell = (x: number, far: number, tick: number): number => Math.sin((x + far) / 7) * 1.1 + Math.sin(tick / 6 + x / 13) * 0.6

function web(p: Pixels, { far, tick }: Look): void {
  const g = groundOf(p.h)
  p.sky([0x2f7fd8, 0x7cc3f2, 0xd4f1ff])
  const sun = { x: p.w * 0.78, y: 4 }
  glow(p, sun.x, sun.y, 6, 0xfff3b8, 0.5)
  disc(p, sun.x, sun.y, 2.5, 0xffe98a)
  each(p, far, 37, 0.2, (x, k) => cloud(p, x + noise(k) * 14, 2 + Math.floor(noise(k + 2) * 5), 10, WHITE))
  // An island now and then, far off.
  each(p, far, 90, 0.4, x => {
    p.rect(x, g - 4, 13, 2, 0x5fae7a)
    p.rect(x + 3, g - 5, 6, 1, 0x7cc98f)
    p.rect(x + 6, g - 9, 1, 4, 0x7a5236)
    p.rect(x + 4, g - 10, 5, 1, 0x3f9a62)
  })
  for (let x = 0; x < p.w; x++) {
    p.rect(x, g - 2, 1, 5, 0x2f9ad8)
    const top = Math.round(g - 1 + swell(x, far, tick))
    p.rect(x, top, 1, p.h - top, 0x1a6fb4)
    p.set(x, top, Math.sin((x + far) / 7) > 0.55 ? WHITE : 0x7fd3ff)
  }
}

const BRICK = 0xc8603f

function build(p: Pixels, { far, tick, x: at }: Look): void {
  const g = groundOf(p.h)
  p.sky([0x5a9fd8, 0xffd9a0, 0xffb070])
  each(p, far, 11, 0.25, (x, k) => p.rect(x, g - 4 - Math.floor(noise(k + 8) * 6), 8, 12, 0xd99a78))
  // A crane that swings its load.
  each(p, far, 74, 0.5, (x, k) => {
    const top = Math.max(1, g - 13)
    for (let y = top; y < g; y++) p.set(x + (y % 2), y, 0xe8a72b)
    p.rect(x - 5, top, 24, 1, 0xe8a72b)
    const load = x + 9 + Math.round(Math.sin(tick / 14 + k) * 5)
    p.rect(load, top + 1, 1, 3, 0x5a4632)
    p.rect(load - 2, top + 4, 5, 2, BRICK)
  })
  // The wall goes up behind the crab, a course at a time.
  each(p, far, 6, 1, (x, k) => {
    const courses = Math.max(0, Math.min(3, Math.floor((at - 5 - x) / 7)))
    for (let c = 0; c < courses; c++) {
      const y = g - 2 * (c + 1)
      const shift = c % 2 ? 3 : 0
      p.rect(x + shift - 6, y, 6, 2, mix(BRICK, 0, noise(k * 3 + c) * 0.18))
      p.rect(x + shift - 6, y + 1, 6, 1, mix(BRICK, 0x4a1d10, 0.35))
      p.set(x + shift - 1, y, 0xf2c6a8)
    }
  })
  floor(p, 0xa9713f, 0xe0ac6a)
  each(p, far, 9, 1, x => p.set(x, g + 1, 0x7f5330))
}

function gear(p: Pixels, x: number, y: number, r: number, turn: number, color: number): void {
  for (let i = 0; i < 6; i++) {
    const a = turn + (i * Math.PI) / 3
    p.rect(Math.round(x + Math.cos(a) * (r + 0.8)), Math.round(y + Math.sin(a) * (r + 0.8)), 1, 1, color)
  }
  disc(p, x, y, r, color)
  disc(p, x, y, 1, 0x0d2028)
}

function command(p: Pixels, { far, tick }: Look): void {
  const g = groundOf(p.h)
  p.sky([0x0d2028, 0x17404c, 0x1f5562])
  each(p, far, 12, 0.6, x => p.rect(x, 0, 1, g, 0x122f39))
  p.rect(0, 3, p.w, 2, 0x3d7f8c)
  p.rect(0, 3, p.w, 1, 0x7cc6cf)
  each(p, far, 46, 0.6, (x, k) => {
    gear(p, x + 6, g - 5, 4, tick / 7, 0xd9a441)
    gear(p, x + 13, g - 8, 2, -tick / 4, 0xb06f34)
    // A screen with its lines running up.
    p.rect(x + 24, g - 11, 13, 8, 0x4f6f78)
    p.rect(x + 25, g - 10, 11, 6, 0x071015)
    for (let j = 0; j < 3; j++) p.rect(x + 26, g - 9 + j * 2, 3 + Math.floor(noise(k * 7 + j + (tick >> 3)) * 6), 1, j === (tick >> 3) % 3 ? 0xd6ffe0 : 0x4dff9a)
    p.set(x + 42, 6 + ((tick >> 1) % 6), 0x9fe8f2)
  })
  floor(p, 0x26363e, 0x8fa3ab)
  each(p, far * 1.5, 5, 1, x => p.rect(x, g + 1, 2, 1, 0xffc23d))
}

const LIQUIDS = [0x4dff9a, 0xff6fb5, 0x5fd7ff, 0xffd23d, 0xb48cff]

function test(p: Pixels, { far, tick }: Look): void {
  const g = groundOf(p.h)
  p.sky([0xbfe3e6, 0xdff3f4])
  each(p, far, 8, 0.6, x => p.rect(x, 0, 1, g, 0xaed6da))
  for (let y = 5; y < g; y += 6) p.rect(0, y, p.w, 1, 0xaed6da)
  p.rect(0, g - 5, p.w, 1, 0x7c98a0)
  p.rect(0, g - 4, p.w, 4, 0xa9c4ca)
  each(p, far, 15, 0.6, (x, k) => {
    const color = LIQUIDS[Math.floor(noise(k + 12) * LIQUIDS.length)]!
    const base = g - 6
    if (noise(k + 13) < 0.5) {
      // Round flask, with bubbles on the way up.
      p.rect(x + 2, base - 5, 2, 3, 0xf4ffff)
      p.rect(x + 1, base - 2, 4, 1, 0xf4ffff)
      p.rect(x, base - 1, 6, 2, color)
      p.set(x + 2 + (k & 1), base - 3 - ((tick + k * 3) % 9), color)
    } else for (let i = 0; i < 3; i++) {
      const fill = 1 + Math.floor((Math.sin(tick / 9 + i + k) + 1) * 1.4)
      p.rect(x + i * 3, base - 4, 1, 5, 0xf4ffff)
      p.rect(x + i * 3, base + 1 - fill, 1, fill, LIQUIDS[(k + i + 40) % LIQUIDS.length]!)
    }
  })
  floor(p, 0x5f8f99, 0xeafcff)
  each(p, far, 8, 1, (x, k) => k % 2 && p.rect(x, g + 1, 8, 2, 0x73a4ae))
}

function ship(p: Pixels, { far, tick }: Look): void {
  p.sky([0x05060f, 0x0d1030, 0x231a4c])
  for (let i = 0; i < p.w / 2; i++) {
    const pace = 0.4 + (i % 3) * 0.7
    const x = wrap(noise(i + 400) * p.w - far * pace, p.w)
    p.rect(x, noise(i + 401) * p.h, i % 3 === 2 ? 2 : 1, 1, i % 3 === 2 ? 0xc9d4ff : (tick + i) % 30 < 3 ? WHITE : 0x6a76a8)
  }
  each(p, far, 96, 0.3, (x, k) => {
    const r = 4 + Math.floor(noise(k + 2) * 3)
    const hue = [0xff8a5c, 0x6fd3c6, 0xd9a4ff][Math.floor(noise(k + 6) * 3)]!
    const y = p.h * 0.55
    disc(p, x + 30, y, r, hue)
    for (let i = -r; i <= r; i++) if (Math.abs(i) < r - 1) p.set(x + 30 + i, y + 1, mix(hue, 0, 0.3))
    if (k % 2) line(p, { x: x + 28 - r, y: y + 2 }, { x: x + 32 + r, y: y - 2 }, 0xffe9b0)
  })
}

function crew(p: Pixels, { far, tick }: Look): void {
  const g = groundOf(p.h)
  p.sky([0x4aa3e8, 0x9fdcf5, 0xe4f8ff])
  each(p, far, 33, 0.2, (x, k) => cloud(p, x + noise(k) * 12, 2 + Math.floor(noise(k + 2) * 4), 9, WHITE))
  hills(p, far, 0.35, 8, 0x6cc48a, 0x9be3ab)
  hills(p, far, 0.6, 4, 0x3fa468, 0x66c987)
  floor(p, 0x8a5a3c, 0x55c272)
  p.rect(0, g + 1, p.w, 1, 0x3b8f55)
  each(p, far, 13, 1, (x, k) => {
    if (noise(k + 3) < 0.4) return
    const sway = Math.sin(tick / 8 + k) > 0 ? 1 : 0
    p.rect(x, g - 2, 1, 2, 0x2f7d4a)
    p.rect(x - 1 + sway, g - 3, 2, 1, [0xff6fb5, 0xffd23d, WHITE][k % 3 < 0 ? (k % 3) + 3 : k % 3]!)
  })
}

function write(p: Pixels, { far, tick }: Look): void {
  const g = groundOf(p.h)
  p.sky([0x4b3f8f, 0xe07a8c, 0xffc48a])
  disc(p, p.w * 0.7, g - 5, 5, 0xffe2a0)
  hills(p, far, 0.25, 6, 0x8f4f7f, 0xb8688f)
  // Poles with a wire, and word going down it.
  each(p, far, 38, 0.8, x => {
    p.rect(x, g - 11, 1, 11, 0x3f2440)
    p.rect(x - 2, g - 10, 5, 1, 0x3f2440)
    for (let i = 0; i < 38; i++) p.set(x + i, g - 10 + Math.sin((i / 38) * Math.PI) * 2.4, 0x5a3654)
    const at = (tick * 1.5) % 38
    p.rect(x + at, g - 11 + Math.sin((at / 38) * Math.PI) * 2.4, 2, 1, 0xfff3b0)
  })
  floor(p, 0x5a3350, 0xd98a7a)
  each(p, far, 8, 1, x => p.set(x, g + 1, 0x7f4a63))
}

const FRONTS = [0xf2b880, 0xe98a8a, 0x8fc7d9, 0xb7a1e0, 0x9ed3a0]

function town(p: Pixels, { far, tick }: Look): void {
  const g = groundOf(p.h)
  p.sky([0x57a8e8, 0xaee0f7])
  each(p, far, 41, 0.15, (x, k) => cloud(p, x, 1 + Math.floor(noise(k + 2) * 3), 9, WHITE))
  each(p, far, 13, 0.7, (x, k) => {
    const tall = 7 + Math.floor(noise(k + 60) * (g - 9))
    const front = FRONTS[Math.floor(noise(k + 61) * FRONTS.length)]!
    p.rect(x, g - tall, 12, tall, front)
    p.rect(x - 1, g - tall, 14, 1, mix(front, 0x5a2f2f, 0.55))
    for (let y = g - tall + 2; y < g - 5; y += 3) for (let i = 2; i < 11; i += 4) p.rect(x + i, y, 2, 2, noise(k * 9 + y + i + (tick >> 6)) > 0.45 ? 0xfff0b0 : mix(front, 0x24344f, 0.6))
    p.rect(x + 5, g - 4, 3, 4, 0x6b3b34)
    for (let i = 0; i < 12; i++) p.set(x + i, g - 5, i % 4 < 2 ? 0xffffff : 0xff6b6b)
  })
  floor(p, 0x8f95a8, 0xd8dcea)
  each(p, far, 10, 1, x => p.rect(x, g + 1, 1, 2, 0x747a90))
}

function castle(p: Pixels, { far, tick }: Look): void {
  const g = groundOf(p.h)
  p.sky([0x1f2a6b, 0x5d5cb8, 0xf0a08c])
  for (let i = 0; i < p.w / 6; i++) p.set(noise(i + 20) * p.w, noise(i + 21) * g * 0.6, (tick + i * 9) % 36 < 4 ? WHITE : 0x9aa0e0)
  hills(p, far, 0.3, 6, 0x4a4a94, 0x6f6cc0)
  each(p, far, 22, 0.6, x => {
    p.rect(x, g - 2, 7, 2, 0x3f8f62)
    p.rect(x + 1, g - 3, 5, 1, 0x67c088)
  })
  floor(p, 0xb5623f, 0xf2b07c)
  each(p, far, 6, 1, (x, k) => {
    p.rect(x, g + 1, 1, 1, 0x7a3a22)
    p.rect(x + 3 * (k & 1), g + 2, 1, 1, 0x7a3a22)
  })
}

export const VIEWS: Record<ViewName, { title: string; pace: number; paint: (p: Pixels, look: Look) => void }> = {
  think: { title: 'Thinking', pace: 0.8, paint: think },
  read: { title: 'Reading', pace: 0.7, paint: read },
  search: { title: 'Searching', pace: 0.7, paint: search },
  web: { title: 'On the web', pace: 1.5, paint: web },
  build: { title: 'Building', pace: 0.6, paint: build },
  command: { title: 'Running it', pace: 1.4, paint: command },
  test: { title: 'Testing', pace: 0.7, paint: test },
  ship: { title: 'Shipping', pace: 2, paint: ship },
  crew: { title: 'With the crew', pace: 1, paint: crew },
  write: { title: 'Writing back', pace: 0.9, paint: write },
  town: { title: 'Errands', pace: 1, paint: town },
  castle: { title: 'The castle', pace: 0, paint: castle },
}
