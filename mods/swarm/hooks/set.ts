// The stage: a sky at dusk, hills, steps, a flagpole, a castle, and letters big enough to read.
import type { Canvas } from './hive'
import { mix } from './hive'

const DUSK = [0x0d0e26, 0x17163c, 0x2a1f55, 0x472866, 0x70346a, 0xa04c62, 0xc97558]
const [HILL_FAR, HILL_NEAR, HILL_LIT] = [0x2c2350, 0x1f3a3a, 0x2c5148]
const [GRASS, GRASS_LIT, SOIL, SEAM] = [0x3c7a46, 0x5fa45a, 0x33202c, 0x281824]
const [BLOCK, BLOCK_LIT, BLOCK_DIM] = [0x9a6a3e, 0xc79257, 0x5e3d26]
const [STONE, STONE_DIM, STONE_EDGE, GLOW] = [0x5d587f, 0x45415f, 0x2a2742, 0xffd873]
const [PENNANT, PENNANT_LIT, STEEL, GOLD] = [0xffc040, 0xffe08a, 0xc9ccd2, 0xffd75f]
const SPARKS = [0xffd23d, 0xff6fb5, 0x5fe3ff, 0x9dff7a, 0xffffff]

const rough = (n: number): number => {
  const x = Math.sin(n * 78.233) * 43_758.5453
  return x - Math.floor(x)
}
const rect = (c: Canvas, x: number, y: number, w: number, h: number, color: number): void => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) c.dot(Math.round(x) + i, Math.round(y) + j, color)
}

const CLOUD = ['...wwww.....', '.wwwwwwwww..', 'wwwwwwwwwwww', '.ssssssssss.']

export function drawSky(c: Canvas, w: number, ground: number, tick: number): void {
  for (let y = 0; y < ground; y++) {
    const f = ((Math.floor(y / 2) * 2) / Math.max(1, ground - 1)) * (DUSK.length - 1)
    const color = mix(DUSK[Math.floor(f)]!, DUSK[Math.min(DUSK.length - 1, Math.floor(f) + 1)]!, f % 1)
    for (let x = 0; x < w; x++) c.dot(x, y, color)
  }
  for (let i = 0; i < w / 5; i++) {
    const isLit = (tick + i * 5) % 23 > 3
    c.dot(rough(i + 1) * w, rough(i + 91) * ground * 0.5, isLit ? 0xb9b6da : 0x5d5890)
  }
  // The last of the sun, going down between the hills.
  const tall = Math.min(14, ground * 0.42)
  const [sx, sy, r] = [Math.round(w * 0.24), Math.round(ground - tall * 0.95), Math.max(3, Math.round(Math.min(5, ground * 0.15)))]
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) c.dot(sx + x, sy + y, y > 0 && y % 2 === 0 ? 0xa8506a : mix(0xffcf70, 0xf07a5a, (y + r) / (2 * r)))
  for (let i = 0; i < 3; i++) {
    const x = ((i * 0.37 + 0.08) * w + tick * 0.12 * (1 + i * 0.4)) % (w + 24) - 12
    const y = ground * [0.3, 0.16, 0.42][i]!
    CLOUD.forEach((row, j) => [...row].forEach((ch, k) => ch !== '.' && c.dot(x + k, y + j, ch === 'w' ? 0x6d5a8e : 0x54447a)))
  }
  const hill = (mid: number, wide: number, high: number, color: number, lit: number): void => {
    for (let x = -wide; x <= wide; x++) {
      const top = Math.round(high * Math.sqrt(Math.max(0, 1 - (x / wide) ** 2)))
      for (let y = 1; y <= top; y++) c.dot(mid + x, ground - y, y >= top - 1 ? lit : color)
    }
  }
  hill(w * 0.05, w * 0.2, tall, HILL_FAR, 0x3b3068)
  hill(w * 0.42, w * 0.24, tall * 0.85, HILL_FAR, 0x3b3068)
  hill(w * 0.9, w * 0.26, tall * 1.05, HILL_FAR, 0x3b3068)
  hill(w * 0.18, w * 0.16, tall * 0.5, HILL_NEAR, HILL_LIT)
  hill(w * 0.62, w * 0.2, tall * 0.42, HILL_NEAR, HILL_LIT)
}

/** Where the steps begin, how many and how big, the pole, and the row at its top. */
export type Set = { stairs: number; steps: number; block: number; pole: number; high: number }

export function setOf(w: number, ground: number): Set & { wide: number } {
  const wide = w >= 90 ? 24 : w >= 66 ? 18 : 14
  const pole = Math.min(Math.round(w * 0.6), w - 6 - wide - 9)
  const block = 3
  const steps = Math.max(2, Math.min(6, Math.floor((ground * 0.45) / block)))
  const stairs = pole - 8 - steps * block
  return { stairs, steps, block, pole, high: Math.max(3, ground - steps * block - 11), wide }
}

/** The floor, the steps, the pole with its flag `up` from 0 to 1, and the castle. */
export function drawGround(c: Canvas, w: number, h: number, ground: number, up: number, tick: number): void {
  const { stairs, steps, block, pole, high, wide } = setOf(w, ground)

  for (let y = ground; y < h; y++) {
    const deep = y - ground
    for (let x = 0; x < w; x++) {
      const row = Math.floor((deep - 2) / 4)
      const isSeam = (deep - 2) % 4 === 3 || (x + (row % 2) * 4) % 8 === 7
      c.dot(x, y, deep === 0 ? GRASS_LIT : deep === 1 ? GRASS : isSeam ? SEAM : SOIL)
    }
  }
  for (let k = 0; k < steps; k++) {
    for (let j = 0; j <= k; j++) {
      const [x, y] = [stairs + k * block, ground - (j + 1) * block]
      rect(c, x, y, block, block, BLOCK)
      rect(c, x, y, block, 1, BLOCK_LIT)
      rect(c, x + block - 1, y + 1, 1, block - 1, BLOCK_DIM)
    }
  }
  castle(c, pole + 9, ground, wide, tick, up >= 1)
  rect(c, pole - 2, ground - 2, 5, 2, STONE_EDGE)
  rect(c, pole - 1, ground - 3, 3, 1, STONE_DIM)
  rect(c, pole, high, 1, ground - high - 2, STEEL)
  rect(c, pole - 1, high - 2, 3, 2, GOLD)
  // The flag goes up as the main session comes down.
  const y = Math.round(ground - 9 - up * (ground - 9 - high - 1))
  for (let i = 0; i < 8; i++) {
    const dip = Math.sin(tick / 2 + i / 1.4) > 0.3 ? 1 : 0
    rect(c, pole + 1 + i, y + dip, 1, 5, i % 7 === 0 ? PENNANT_LIT : PENNANT)
  }
  // A cell of the hive on it.
  const dip = Math.sin(tick / 2 + 2.8) > 0.3 ? 1 : 0
  for (const [i, j] of [[3, 1], [4, 1], [2, 2], [5, 2], [3, 3], [4, 3]] as const) c.dot(pole + 1 + i, y + j + dip, 0x7a4a12)
}

function castle(c: Canvas, x: number, ground: number, wide: number, tick: number, isLit: boolean): void {
  const g = Math.min(20, ground - 4)
  const part = (px: number, w: number, tall: number): void => {
    for (let j = 0; j < tall; j++) for (let i = 0; i < w; i++) c.dot(px + i, ground - 1 - j, i === 0 || i === w - 1 ? STONE_EDGE : i > w - 4 ? STONE_DIM : j % 3 === 2 || (i + (Math.floor(j / 3) % 2) * 2) % 5 === 4 ? mix(STONE, STONE_DIM, 0.5) : STONE)
    for (let i = 0; i < w; i += 4) rect(c, px + i, ground - tall - 2, 2, 2, STONE)
    rect(c, px, ground - tall, w, 1, STONE_EDGE)
  }
  const tower = Math.max(4, Math.round(wide * 0.26))
  const keep = Math.round(wide * 0.5)
  part(x + (wide - keep) / 2, keep, Math.round(g * 0.85))
  part(x + 1, wide - 2, Math.round(g * 0.42))
  part(x, tower, Math.round(g * 0.62))
  part(x + wide - tower, tower, Math.round(g * 0.62))
  const lit = (n: number): number => (isLit ? ((tick + n * 7) % 31 < 28 ? GLOW : 0xf0a848) : 0x2f2b4a)
  rect(c, x + 1, ground - Math.round(g * 0.5), 2, 2, lit(1))
  rect(c, x + wide - 3, ground - Math.round(g * 0.5), 2, 2, lit(2))
  rect(c, x + wide / 2 - 1, ground - Math.round(g * 0.72), 2, 3, lit(3))
  const door = Math.max(2, Math.round(wide * 0.12))
  rect(c, x + wide / 2 - door, ground - Math.round(g * 0.28), door * 2, Math.round(g * 0.28), isLit ? 0x7a4a24 : 0x1c1930)
}

/** Rockets over the castle and the hills, one every 700 ms. */
export function sparks(c: Canvas, w: number, ground: number, t: number): void {
  for (let n = Math.max(0, Math.floor(t / 700) - 2); n <= Math.floor(t / 700); n++) {
    const age = t - n * 700
    const [x, y] = [w * (0.12 + rough(n * 3 + 5) * 0.76), ground * (0.14 + rough(n * 3 + 6) * 0.34)]
    const color = SPARKS[n % SPARKS.length]!
    if (age < 380) {
      const f = age / 380
      for (let k = 0; k < 3; k++) c.dot(x, ground - (ground - y) * f + k, mix(color, DUSK[2]!, k * 0.3))
      continue
    }
    const f = (age - 380) / 900
    if (f >= 1) continue
    const r = 2 + Math.min(9, ground * 0.24) * (1 - (1 - f) ** 2)
    for (let k = 0; k < 12; k++) {
      const a = (Math.PI * k) / 6
      for (const far of f < 0.6 ? [1, 0.6] : [1]) c.dot(x + Math.cos(a) * r * far, y + Math.sin(a) * r * far + f * f * 3, mix(color, DUSK[2]!, far < 1 ? 0.35 : f ** 4 * 0.8))
    }
  }
}

const LETTERS: Readonly<Record<string, readonly string[]>> = {
  B: ['##.', '#.#', '##.', '#.#', '##.'], A: ['.#.', '#.#', '###', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'], D: ['##.', '#.#', '#.#', '#.#', '##.'],
  O: ['###', '#.#', '#.#', '#.#', '###'], N: ['#..#', '##.#', '#.##', '#..#', '#..#'], E: ['###', '#..', '##.', '#..', '###'],
  S: ['###', '#..', '###', '..#', '###'], Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], U: ['#.#', '#.#', '#.#', '#.#', '###'],
  '!': ['#', '#', '#', '.', '#'], ' ': ['..', '..', '..', '..', '..'],
}

const longOf = (text: string): number => [...text].reduce((n, ch) => n + (LETTERS[ch] ?? LETTERS[' ']!)[0]!.length + 1, -1)

/** Big letters in the sky left of the pole: the first of `texts` that fits there, double size where that fits too. */
export function title(c: Canvas, texts: readonly string[], pole: number, y: number, ground: number): void {
  const text = texts.find(t => longOf(t) <= pole - 10)
  if (text === undefined) return
  const art = [...text].map(ch => LETTERS[ch] ?? LETTERS[' ']!)
  const long = longOf(text)
  const u = long * 2 <= pole - 12 && ground >= 30 ? 2 : 1
  const x = Math.max(6 + (long * u) / 2, pole / 2 - 1)
  for (const [dx, dy, color] of [[u, u, 0x1a1236], [0, 0, GOLD]] as const) {
    let left = Math.round(x - (long * u) / 2)
    for (const a of art) {
      a.forEach((row, j) => [...row].forEach((ch, i) => ch === '#' && rect(c, left + i * u + dx, y + j * u + dy, u, u, dy === 0 && j < 2 ? 0xfff0b0 : color)))
      left += (a[0]!.length + 1) * u
    }
  }
}
