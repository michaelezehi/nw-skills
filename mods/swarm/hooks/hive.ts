// The hive as terminal cells: two square pixels to a cell in half blocks, with words set over them.
import type { Cell } from './events'
import { shortType } from './events'

const CLEAR = 0x01000000
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function base64(bytes: Uint8Array): string {
  const out: string[] = []
  for (let i = 0; i < bytes.length; i += 3) {
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0)
    out.push(B64[(n >> 18) & 63]!, B64[(n >> 12) & 63]!, i + 1 < bytes.length ? B64[(n >> 6) & 63]! : '=', i + 2 < bytes.length ? B64[n & 63]! : '=')
  }
  return out.join('')
}

const mix = (a: number, b: number, t: number): number => {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

/** A character a Raster cell can hold: one column wide, in the basic plane. */
const narrow = (ch: string): string => (ch.length === 1 && ch >= ' ' && ch < '\u1100' ? ch : /[\u2010-\u25ff]/.test(ch) ? ch : '·')

export class Canvas {
  private readonly px: Int32Array
  private readonly words = new Map<number, { ch: string; color: number }>()

  constructor(
    readonly columns: number,
    readonly rows: number,
  ) {
    this.px = new Int32Array(columns * rows * 2).fill(-1)
  }

  dot(x: number, y: number, color: number): void {
    const i = Math.round(x)
    const j = Math.round(y)
    if (i >= 0 && j >= 0 && i < this.columns && j < this.rows * 2) this.px[j * this.columns + i] = color
  }

  /** `text` centred on pixel column `x`, on the text row that holds pixel row `y`. */
  say(x: number, y: number, text: string, color: number, room: number): void {
    const chars = [...text]
    const shown = chars.length > room ? [...chars.slice(0, Math.max(1, room - 1)), '…'] : chars
    const row = Math.floor(y / 2)
    const from = Math.round(x - shown.length / 2)
    if (row < 0 || row >= this.rows) return
    shown.forEach((ch, k) => {
      if (from + k >= 0 && from + k < this.columns) this.words.set(row * this.columns + from + k, { ch: narrow(ch), color })
    })
  }

  sprite(art: readonly string[], x: number, y: number, inks: Readonly<Record<string, number>>): void {
    art.forEach((r, j) => [...r].forEach((ch, i) => inks[ch] !== undefined && this.dot(x + i, y + j, inks[ch]!)))
  }

  cells(): string {
    const data = new Uint32Array(this.columns * this.rows * 3)
    for (let r = 0; r < this.rows; r++) {
      for (let x = 0; x < this.columns; x++) {
        const i = r * this.columns + x
        const top = this.px[2 * r * this.columns + x]!
        const low = this.px[(2 * r + 1) * this.columns + x]!
        const word = this.words.get(i)
        if (word) data.set([word.ch.charCodeAt(0), word.color, top >= 0 ? top : low >= 0 ? low : CLEAR], i * 3)
        else if (top < 0 && low < 0) data.set([0x20, CLEAR, CLEAR], i * 3)
        else data.set([top >= 0 ? 0x2580 : 0x2584, top >= 0 ? top : low, top >= 0 && low >= 0 ? low : CLEAR], i * 3)
      }
    }
    return base64(new Uint8Array(data.buffer))
  }
}

const UP = ['.....ww.ww..', '.....wwwww..', '......www...', '..bbkbbkb...', '.bbbkbbkbb..', 'bebbkbbkbbs.', 'bbbbkbbkbb..', '..bbkbbkb...', '...k..k.....']
const DOWN = ['............', '............', '....wwwwww..', '..bbwwwkb...', '.bbbkbbkbb..', 'bebbkbbkbbs.', 'bbbbkbbkbb..', '..bbkbbkb...', '...k..k.....']
const REST = ['............', '............', '............', '..bbkwwkb...', '.bbbkwwkbb..', 'bkbbkbbkbbs.', 'bbbbkbbkbb..', '..bbkbbkb...', '............']
const QUEEN_UP = ['.y.y.y...ww..ww..', '.yyyyy..wwww.www.', '.yyyyy..wwwwwww..', '..bbbbkkbbbkkb...', '.bbbbbkkbbbkkbb..', 'bbebbbkkbbbkkbbb.', 'bbebbbkkbbbkkbbbs', 'bbbbbbkkbbbkkbbb.', '.bbbbbkkbbbkkbb..', '..bbbbkkbbbkkb...', '....k...k...k....']
const QUEEN_DOWN = ['.y.y.y...........', '.yyyyy...........', '.yyyyy..wwwwwwww.', '..bbbbkwwwwwkb...', '.bbbbbkkbbbkkbb..', 'bbebbbkkbbbkkbbb.', 'bbebbbkkbbbkkbbbs', 'bbbbbbkkbbbkkbbb.', '.bbbbbkkbbbkkbb..', '..bbbbkkbbbkkb...', '....k...k...k....']
const CROWN = ['.....', 'y.y..', 'yyy..']
const BEE_W = 12
const BEE_H = 9

/** What each kind of agent wears; any other takes one by its name, the same each time. */
const COATS: Readonly<Record<string, number>> = { fable: 0xc792ea, heavy: 0xff8a5c, careful: 0xff9fd0, medium: 0x6fb7ff, light: 0x6fe3a1, Explore: 0x5fe0e0 }
const SPARE = [0xb388ff, 0xff8ac2, 0x7fd8ff, 0xa5e887, 0xffb46b, 0x8fa8ff]
export const coatOf = (type: string): number => COATS[shortType(type)] ?? SPARE[[...type].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % SPARE.length]!

const GREEN = 0x87c36b
const RED = 0xff8787
const EDGE = 0x44445a
const FILL = 0x23232f
const FILL_DONE = 0x25332b
const FILL_QUEEN = 0x2b2938
const BLUE = 0x5f87d7
const AMBER = 0xd7a83f
const FG = 0xe4e4f0
const MUTED = 0x8e8ea6
const HONEY = 0xffc040

const SIN60 = Math.sqrt(3) / 2
/** Where the cells stand round the queen, in radii: the four corners first, then above and below. */
const SEATS: readonly [number, number][] = [
  [-1.5, -SIN60],
  [1.5, -SIN60],
  [-1.5, SIN60],
  [1.5, SIN60],
  [0, -2 * SIN60],
  [0, 2 * SIN60],
]
const GAP = 1.06

type Point = { x: number; y: number }

/** The hive's radius and middle for a canvas; a radius under 9 leaves no room for a bee. */
export function layout(columns: number, rows: number, cells: number): { r: number; at: Point; seats: Point[] } {
  // Alone, the main session's cell stands in the middle and is not blown up to fill the window.
  if (cells === 0) return { r: Math.min(22, (columns - 2) / (2 * GAP), (rows * 2 - 2) / (2 * SIN60 * GAP)), at: { x: columns / 2, y: rows }, seats: [] }
  const tall = cells > 4 ? 6 * SIN60 : cells > 2 ? 4 * SIN60 : 3 * SIN60
  const r = Math.min(30, (columns - 2) / (5 * GAP), (rows * 2 - 2) / (tall * GAP))
  // One or two cells sit above the queen, so the pair is centred as a whole.
  const at = { x: columns / 2, y: rows + (cells <= 2 ? (r * SIN60) / 2 : 0) }
  return { r, at, seats: SEATS.slice(0, cells).map(([x, y]) => ({ x: at.x + x * r * GAP, y: at.y + y * r * GAP })) }
}

function hexagon(c: Canvas, at: Point, r: number, fill: number, edge: (t: number) => number): void {
  const h = r * SIN60
  for (let y = -h; y <= h; y++) {
    const half = r - Math.abs(y) / (2 * SIN60)
    for (let x = -half; x <= half; x++) c.dot(at.x + x, at.y + y, fill)
  }
  // Clockwise from the top left corner, so a filling edge reads like a clock.
  const corner = (k: number): Point => ({ x: at.x + r * Math.cos((Math.PI / 3) * (k - 2)), y: at.y + r * Math.sin((Math.PI / 3) * (k - 2)) })
  const steps = Math.ceil(r * 2)
  for (let k = 0; k < 6; k++) {
    const a = corner(k)
    const b = corner(k + 1)
    for (let s = 0; s <= steps; s++) c.dot(a.x + ((b.x - a.x) * s) / steps, a.y + ((b.y - a.y) * s) / steps, edge((k + s / steps) / 6))
  }
}

/** A curve from the queen to a bee, with a light running along it: out to the bee, or home again. */
function line(c: Canvas, from: Point, to: Point, color: number, frame: number, isHome: boolean): void {
  const bend = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + Math.abs(to.x - from.x) * 0.18 }
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 1.5)
  const head = (frame % 10) / 10
  for (let s = 0; s <= steps; s++) {
    const t = s / steps
    const u = 1 - t
    const near = Math.max(0, 1 - Math.abs((isHome ? 1 - t : t) - head) * 7)
    c.dot(u * u * from.x + 2 * u * t * bend.x + t * t * to.x, u * u * from.y + 2 * u * t * bend.y + t * t * to.y, mix(color, 0xffffff, near * 0.85))
  }
}

function wrap(text: string, room: number): string[] {
  const out: string[] = []
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = out[out.length - 1]
    if (last !== undefined && last.length + 1 + word.length <= room) out[out.length - 1] = `${last} ${word}`
    else out.push(word)
  }
  return out.length > 2 ? [out[0]!, out.slice(1).join(' ')] : out
}

export type HiveInput = {
  columns: number
  rows: number
  cells: readonly Cell[]
  /** Bees whose line is lit, and whether the light runs home. */
  lit: ReadonlyMap<string, { isHome: boolean }>
  frame: number
  /** The queen's own words: what is done of how much. */
  queen: string
  /** How far the whole plan is, 0 to 1. */
  ratio: number
  /** What the main session is on, shown when it is alone. */
  now: string
  files: number
  isBusy: boolean
}

export function drawHive(p: HiveInput): string {
  const c = new Canvas(p.columns, p.rows)
  const { r, at, seats } = layout(p.columns, p.rows, p.cells.length)
  const inner = r * 0.97
  const spots = new Map<string, Point>()

  p.cells.forEach((cell, i) => {
    const seat = seats[i]!
    const isDone = cell.total > 0 && cell.done === cell.total && !cell.isQueued
    const isLive = cell.bees.some(b => b.status === 'working')
    const run = (p.frame % 48) / 48
    hexagon(c, seat, inner, isDone ? FILL_DONE : FILL, t => {
      if (cell.bees.some(b => b.status === 'failed')) return RED
      if (t <= cell.ratio && cell.ratio > 0) return GREEN
      // While it works, a glint goes round the edge that is left to fill.
      const near = isLive ? Math.max(0, 1 - Math.min(Math.abs(t - run), 1 - Math.abs(t - run)) * 9) : 0
      return mix(EDGE, coatOf(cell.bees[0]?.type ?? ''), near)
    })
    const n = Math.min(3, cell.bees.length)
    cell.bees.slice(0, n).forEach((b, k) => spots.set(b.id, { x: seat.x + (k - (n - 1) / 2) * Math.min(BEE_W + 3, (r * 1.5) / n), y: seat.y + r * 0.12 }))
  })
  const isDone = p.ratio >= 1
  const lap = (p.frame % 48) / 48
  hexagon(c, at, inner, isDone && !p.isBusy ? FILL_DONE : FILL_QUEEN, t => {
    if (t <= p.ratio && p.ratio > 0) return GREEN
    const near = p.isBusy ? Math.max(0, 1 - Math.min(Math.abs(t - lap), 1 - Math.abs(t - lap)) * 7) : 0
    return mix(p.isBusy ? AMBER : EDGE, 0xfff0c0, near)
  })

  for (const cell of p.cells) {
    for (const b of cell.bees) {
      const to = spots.get(b.id)
      const light = p.lit.get(b.id)
      if (to && light) line(c, at, to, b.status === 'failed' ? RED : light.isHome ? GREEN : BLUE, p.frame, light.isHome)
    }
  }

  const beat = Math.floor(p.frame / 2) % 2 === 0
  p.cells.forEach((cell, i) => {
    const seat = seats[i]!
    const room = Math.floor(r * 1.25)
    const top = seat.y - r * SIN60 + 4
    const title = wrap(cell.title, room)
    title.forEach((t, k) => c.say(seat.x, top + k * 2, t, cell.isQueued ? MUTED : FG, room))
    if (cell.bees.length > 1) c.say(seat.x, top + title.length * 2, `${cell.done}/${cell.total}`, MUTED, room)
    if (cell.isQueued) {
      c.sprite(REST, seat.x - BEE_W / 2, seat.y - BEE_H / 2 + r * 0.12, { b: 0x4a4a5a, k: 0x33333f, w: 0x5a5a6a, s: 0x33333f })
      c.say(seat.x, seat.y + r * 0.6, 'queued', AMBER, room)
      return
    }
    for (const [k, b] of cell.bees.slice(0, 3).entries()) {
      const spot = spots.get(b.id)!
      const isLive = b.status === 'working'
      const hover = isLive ? Math.round(1.4 * Math.sin((p.frame + k * 5 + i * 3) / 3)) : 0
      const coat = coatOf(b.type)
      const inks =
        b.status === 'done'
          ? { b: mix(coat, 0x6a6a78, 0.62), k: 0x2c2c36, w: 0x7a7a88, s: 0x55555f, e: 0x9a9aa6 }
          : { b: b.status === 'failed' ? RED : coat, k: 0x1a1a22, w: 0xd8e4f4, s: 0x1a1a22, e: 0xffffff }
      c.sprite(isLive ? (beat ? UP : DOWN) : REST, spot.x - BEE_W / 2, spot.y - BEE_H / 2 + hover, inks)
      if (cell.bees.length > 1 || r < 11) continue
      const words = b.status === 'done' ? 'done' : b.status === 'failed' ? 'stopped early' : b.total > 0 ? `${b.done}/${b.total} ${b.now}` : b.now || shortType(b.type)
      c.say(seat.x, seat.y + r * 0.52, words, b.status === 'done' ? GREEN : b.status === 'failed' ? RED : MUTED, Math.floor(r * 1.15))
      // A drop of honey for each file it wrote.
      const drops = Math.min(8, b.files.length)
      for (let d = 0; d < drops; d++) {
        const x = seat.x + (d - (drops - 1) / 2) * 3
        const y = seat.y + r * 0.7
        c.dot(x, y, HONEY)
        c.dot(x - 0.5, y + 1, HONEY)
        c.dot(x + 0.5, y + 1, mix(HONEY, 0xffffff, 0.4))
      }
    }
    if (cell.bees.length > 3) c.say(seat.x, seat.y + r * 0.62, `+${cell.bees.length - 3} more`, MUTED, room)
  })

  const gold = { b: 0xffc857, k: 0x6a3a1a, w: 0xc8d4e8, y: 0xffe08a, s: 0x6a3a1a, e: 0x1a1a22 }
  const bob = p.isBusy ? Math.round(Math.sin(p.frame / 4)) : 0
  if (r >= 14) {
    c.sprite(p.isBusy && !beat ? QUEEN_DOWN : QUEEN_UP, at.x - 8, at.y - 7 + bob, gold)
    c.say(at.x, at.y + r * 0.42, 'Main session', FG, Math.floor(r * 1.4))
    c.say(at.x, at.y + r * 0.42 + 2, p.queen, MUTED, Math.floor(r * 1.3))
    if (p.cells.length === 0) {
      c.say(at.x, at.y - r * 0.55, p.now, FG, Math.floor(r * 1.05))
      if (p.files > 0) c.say(at.x, at.y + r * 0.42 + 5, `${p.files} ${p.files === 1 ? 'file' : 'files'} made`, HONEY, Math.floor(r * 1.1))
    }
  } else {
    // No room for the big one: a bee in gold, with a crown.
    c.sprite(CROWN, at.x - BEE_W / 2 + 1, at.y - BEE_H / 2 - 1 + bob, gold)
    c.sprite(p.isBusy && !beat ? DOWN : UP, at.x - BEE_W / 2, at.y - BEE_H / 2 - 1 + bob, gold)
    c.say(at.x, at.y + r * 0.55, p.queen, FG, Math.floor(r * 1.2))
  }
  return c.cells()
}
