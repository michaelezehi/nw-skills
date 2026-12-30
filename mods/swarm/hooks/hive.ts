// The hive as terminal cells: two square pixels to a cell in half blocks, with words set over them.
import type { Cell } from './events'
import { CREW_W, SIZES, coatOf, crab, littleCrab } from './crew'
import type { Layer, Pose, Size } from './crew'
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

export const mix = (a: number, b: number, t: number): number => {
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

  /** One of the crew with its middle at x, y. */
  crew(type: string, pose: Pose, frame: number, x: number, y: number, size: Size = 'full'): void {
    const left = Math.round(x - SIZES[size].w / 2)
    const top = Math.round(y - SIZES[size].h / 2)
    this.put(size === 'full' ? crab(type, pose, frame) : littleCrab(type, pose, frame, size), left, top)
  }

  put(layers: readonly Layer[], left: number, top: number): void {
    for (const l of layers) this.sprite(l.art, l.inks, left + l.x, top + l.y)
  }

  /** Leaves the bare pane wherever `isKept` says no. */
  mask(isKept: (x: number, y: number) => boolean): void {
    for (let i = 0; i < this.px.length; i++) if (!isKept(i % this.columns, Math.floor(i / this.columns))) this.px[i] = -1
  }

  private sprite(art: readonly string[], inks: Readonly<Record<string, number>>, left: number, top: number): void {
    art.forEach((row, j) => [...row].forEach((ch, i) => inks[ch] !== undefined && this.dot(left + i, top + j, inks[ch]!)))
  }

  recolor(to: (color: number) => number): void {
    for (let i = 0; i < this.px.length; i++) if (this.px[i]! >= 0) this.px[i] = to(this.px[i]!)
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

export const GREEN = 0x87c36b
export const RED = 0xff8787
export const EDGE = 0x44445a
export const FILL = 0x23232f
export const FILL_DONE = 0x25332b
export const FILL_QUEEN = 0x2b2938
const BLUE = 0x5f87d7
const AMBER = 0xd7a83f
const FG = 0xe4e4f0
const MUTED = 0x8e8ea6
const HONEY = 0xffc040

export const SIN60 = Math.sqrt(3) / 2
/** Where the cells stand round the main one, in radii, for each count: always even, left and right. */
const [UP_LEFT, UP_RIGHT, LOW_LEFT, LOW_RIGHT, ABOVE, BELOW]: readonly [number, number][] = [
  [-1.5, -SIN60],
  [1.5, -SIN60],
  [-1.5, SIN60],
  [1.5, SIN60],
  [0, -2 * SIN60],
  [0, 2 * SIN60],
] as const
const SEATS = [[], [ABOVE], [UP_LEFT, UP_RIGHT], [UP_LEFT, UP_RIGHT, BELOW], [UP_LEFT, UP_RIGHT, LOW_LEFT, LOW_RIGHT], [UP_LEFT, UP_RIGHT, LOW_LEFT, LOW_RIGHT, ABOVE], [UP_LEFT, UP_RIGHT, LOW_LEFT, LOW_RIGHT, ABOVE, BELOW]] as readonly (readonly [number, number][])[]
/** The largest a cell gets: past it a wide window gains air, not bigger cells. */
const MOST_R = 15
/** Under this a crab and its words do not fit, and the pane lists the agents instead. */
export const SMALLEST = 9
const GAP = 1.06

type Point = { x: number; y: number }

/** How far the cells reach, in radii: left and top edges, then the whole width and height. */
function reach(cells: number): { left: number; top: number; wide: number; tall: number } {
  const all = [[0, 0], ...(SEATS[cells] ?? SEATS[6]!)] as readonly (readonly [number, number])[]
  const xs = all.map(([x]) => x * GAP)
  const ys = all.map(([, y]) => y * GAP)
  const left = Math.min(...xs) - 1
  const top = Math.min(...ys) - SIN60
  return { left, top, wide: Math.max(...xs) + 1 - left, tall: Math.max(...ys) + SIN60 - top }
}

/** The hive's radius and middle for a canvas, the whole of it centred; a radius under 9 leaves no room for a crab. */
export function layout(columns: number, rows: number, cells: number): { r: number; at: Point; seats: Point[] } {
  const { left, top, wide, tall } = reach(cells)
  const r = Math.min(MOST_R, (columns - 2) / wide, (rows * 2 - 2) / tall)
  const at = { x: columns / 2 - (left + wide / 2) * r, y: rows - (top + tall / 2) * r }
  return { r, at, seats: (SEATS[cells] ?? SEATS[6]!).map(([x, y]) => ({ x: at.x + x * r * GAP, y: at.y + y * r * GAP })) }
}

/** The canvas the hive needs inside a room of this size, so nothing empty is drawn round it. */
export function canvasFor(columns: number, rows: number, cells: number): { columns: number; rows: number } {
  const { r } = layout(columns, rows, cells)
  const { wide, tall } = reach(cells)
  return { columns: Math.min(columns, Math.ceil(wide * r) + 2), rows: Math.min(rows, Math.ceil((tall * r) / 2) + 1) }
}

/**
 * Where up to `count` tiny ones stand in a shared cell, from its middle: rows as wide as the cell
 * is at that height, none touching another or the edge. Past what fits, fewer come back; the count
 * under the title still says how many there are. `lines` is the rows of words above them.
 */
export function pack(r: number, count: number, lines = 2): Point[] {
  const { w, h } = SIZES.tiny
  const from = -r * SIN60 + 3 + lines * 2 + h / 2
  const until = r * SIN60 - 2 - h / 2
  const widthAt = (y: number): number => Math.max(0, Math.floor((2 * (r - (Math.abs(y) + h / 2) / (2 * SIN60) - 1.5) + 1) / (w + 1)))
  const fill = (top: number): number[] => {
    const rows: number[] = []
    let left = count
    for (let y = top; y <= until && left > 0; y += h + 2) {
      const n = Math.min(left, widthAt(y))
      rows.push(n)
      left -= n
    }
    return rows
  }
  const held = (rows: number[]): number => rows.reduce((a, b) => a + b, 0)
  let top = from
  let rows = fill(from)
  // The rows sit in the middle of the room there is, where that holds as many in no more rows.
  const middle = from + Math.max(0, until - from - (rows.length - 1) * (h + 2)) / 2
  const centred = fill(middle)
  if (held(centred) >= held(rows) && centred.length <= rows.length) [top, rows] = [middle, centred]
  return rows.flatMap((n, i) => Array.from({ length: n }, (_, k) => ({ x: (k - (n - 1) / 2) * (w + 1), y: top + i * (h + 2) })))
}

/** Who is at work first, then who stopped early: those are the ones to see where not all fit. */
export const RANK = { working: 0, failed: 1, done: 2 } as const

export function hexagon(c: Canvas, at: Point, r: number, fill: number, edge: (t: number) => number): void {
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
  /** The cell under the pointer. */
  over?: string | null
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
    const isOver = p.over === cell.key
    hexagon(c, seat, inner, mix(isDone ? FILL_DONE : FILL, 0xffffff, isOver ? 0.1 : 0), t => {
      if (isOver) return 0xffffff
      if (cell.bees.some(b => b.status === 'failed')) return RED
      if (t <= cell.ratio && cell.ratio > 0) return GREEN
      // While it works, a glint goes round the edge that is left to fill.
      const near = isLive ? Math.max(0, 1 - Math.min(Math.abs(t - run), 1 - Math.abs(t - run)) * 9) : 0
      return mix(EDGE, coatOf(cell.bees[0]?.type ?? ''), near)
    })
    const crew = [...cell.bees].sort((x, y) => RANK[x.status] - RANK[y.status])
    const places = crew.length === 1 ? [{ x: 0, y: r * 0.1 }] : pack(r, crew.length, wrap(cell.title, Math.floor(r * 1.25)).length + 1)
    places.forEach((at, k) => spots.set(crew[k]!.id, { x: seat.x + at.x, y: seat.y + at.y }))
  })
  const isDone = p.ratio >= 1
  const lap = (p.frame % 48) / 48
  const isOver = p.over === 'main'
  hexagon(c, at, inner, mix(isDone && !p.isBusy ? FILL_DONE : FILL_QUEEN, 0xffffff, isOver ? 0.1 : 0), t => {
    if (isOver) return 0xffffff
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

  p.cells.forEach((cell, i) => {
    const seat = seats[i]!
    const room = Math.floor(r * 1.25)
    const top = seat.y - r * SIN60 + 4
    const title = wrap(cell.title, room)
    title.forEach((t, k) => c.say(seat.x, top + k * 2, t, cell.isQueued ? MUTED : FG, room))
    if (cell.bees.length > 1) c.say(seat.x, top + title.length * 2, `${cell.done}/${cell.total}`, MUTED, room)
    if (cell.isQueued) {
      c.crew('other', 'queued', 0, seat.x, seat.y + r * 0.1, 'small')
      c.say(seat.x, seat.y + r * 0.6, 'queued', AMBER, room)
      return
    }
    const isShared = cell.bees.length > 1
    for (const [k, b] of cell.bees.entries()) {
      const spot = spots.get(b.id)
      if (!spot) continue
      const isLive = b.status === 'working'
      const hover = isLive && !isShared ? Math.round(Math.sin((p.frame + i * 3) / 3)) : 0
      c.crew(b.type, b.status, p.frame + k * 3 + i * 5, spot.x, spot.y + hover, isShared ? 'tiny' : 'small')
      if (isShared || r < 11) continue
      const words = b.status === 'done' ? 'done' : b.status === 'failed' ? 'stopped early' : b.total > 0 ? `${b.done}/${b.total} ${b.now}` : b.now || shortType(b.type)
      c.say(seat.x, seat.y + r * 0.52, words, b.status === 'done' ? GREEN : b.status === 'failed' ? RED : MUTED, Math.floor(r * 1.15))
      // A sheet of paper for each file it wrote.
      const drops = r < 13 ? 0 : Math.min(8, b.files.length)
      for (let d = 0; d < drops; d++) {
        const x = seat.x + (d - (drops - 1) / 2) * 3
        const y = seat.y + r * 0.7
        for (let q = 0; q < 4; q++) c.dot(Math.round(x) + (q % 2), y + (q >> 1), q === 1 ? HONEY : 0xf4f1e4)
      }
    }
  })

  const bob = p.isBusy ? Math.round(Math.sin(p.frame / 4)) : 0
  const pose = p.isBusy ? 'working' : 'idle'
  if (r >= 14) {
    c.crew('main', pose, p.frame, at.x, at.y - 1 + bob)
    c.say(at.x, at.y + r * 0.42, 'Main session', FG, Math.floor(r * 1.4))
    c.say(at.x, at.y + r * 0.42 + 2, p.queen, MUTED, Math.floor(r * 1.3))
    if (p.cells.length === 0) {
      c.say(at.x, at.y - r * 0.55, p.now, FG, Math.floor(r * 1.05))
      if (p.files > 0) c.say(at.x, at.y + r * 0.42 + 5, `${p.files} ${p.files === 1 ? 'file' : 'files'} made`, HONEY, Math.floor(r * 1.1))
    }
  } else {
    c.crew('main', pose, p.frame, at.x, at.y - 1 + bob)
    c.say(at.x, at.y + r * 0.55, p.queen, FG, Math.floor(r * 1.2))
  }
  return c.cells()
}

/** One of the crew alone, for the head of its page. */
export function portrait(type: string, pose: Pose, frame: number): { columns: number; rows: number; cells: string } {
  const c = new Canvas(CREW_W + 3, 5)
  c.crew(type, pose, frame, CREW_W / 2, 5)
  return { columns: c.columns, rows: c.rows, cells: c.cells() }
}
