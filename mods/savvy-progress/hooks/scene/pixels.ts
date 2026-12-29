// The scene's canvas: square pixels, two to a terminal cell, and a few words laid over them.
import { DEFAULT, Grid, mix } from '../cells'

/** A steady number in 0..1 for a whole number, so a hill or a star is the same on every frame. */
export function noise(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000
}

export const wrap = (n: number, size: number): number => ((n % size) + size) % size

const LEVELS = [0, 95, 135, 175, 215, 255]
const near = new Map<number, number>()

/**
 * The closest of the 256 colours a plainer terminal has. The nearest by number is often a grey,
 * which turns a night sky to mud, so a colour with a hue keeps one.
 */
export function plain(color: number): number {
  const known = near.get(color)
  if (known !== undefined) return known
  const c = [(color >> 16) & 255, (color >> 8) & 255, color & 255] as const
  const isHued = Math.max(...c) - Math.min(...c) > 14
  let best = 0
  let least = Infinity
  const offer = (r: number, g: number, b: number): void => {
    const [dr, dg, db] = [r - c[0], g - c[1], b - c[2]]
    // How far apart the channels sit matters more than how bright they are.
    const lean = (dr - dg) ** 2 + (dg - db) ** 2 + (db - dr) ** 2
    const far = dr * dr + dg * dg + db * db + lean * 0.8 + (isHued && r === g && g === b && r > 0 ? 9000 : 0)
    if (far < least) [least, best] = [far, (r << 16) | (g << 8) | b]
  }
  for (const r of LEVELS) for (const g of LEVELS) for (const b of LEVELS) offer(r, g, b)
  if (!isHued) for (let v = 8; v < 240; v += 10) offer(v, v, v)
  if (near.size > 4000) near.clear()
  near.set(color, best)
  return best
}

export type Inks = Readonly<Record<string, number>>
export type Word = { x: number; y: number; text: string; color: number }

export class Pixels {
  /** A colour each, or -1 where the pane shows through. */
  readonly px: Int32Array

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.px = new Int32Array(w * h)
  }

  set(x: number, y: number, color: number): void {
    const i = Math.round(x)
    const j = Math.round(y)
    if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.px[j * this.w + i] = color
  }

  /** `color` laid over what is there, `t` of the way. */
  tint(x: number, y: number, color: number, t: number): void {
    const i = Math.round(x)
    const j = Math.round(y)
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return
    const under = this.px[j * this.w + i]!
    if (under >= 0) this.px[j * this.w + i] = mix(under, color, t)
  }

  rect(x: number, y: number, w: number, h: number, color: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color)
  }

  /** The whole canvas as bands from the first colour down to the last. */
  sky(stops: readonly number[]): void {
    for (let y = 0; y < this.h; y++) {
      const at = (y / Math.max(1, this.h - 1)) * (stops.length - 1)
      const i = Math.min(stops.length - 2, Math.floor(at))
      this.px.fill(mix(stops[i]!, stops[i + 1]!, at - i), y * this.w, (y + 1) * this.w)
    }
  }

  /** A sprite with its middle at x, y. `all` paints every pixel one colour, for a hit. */
  sprite(art: readonly string[], inks: Inks, x: number, y: number, scale = 1, all?: number): void {
    const w = art[0]!.length * scale
    const left = Math.round(x - w / 2)
    const top = Math.round(y - (art.length * scale) / 2)
    art.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const ink = inks[row[i]!]
        if (ink !== undefined) this.rect(left + i * scale, top + j * scale, scale, scale, all ?? ink)
      }
    })
  }

  cells(words: readonly Word[] = [], isPlain = false): string {
    if (isPlain) for (let i = 0; i < this.px.length; i++) if (this.px[i]! >= 0) this.px[i] = plain(this.px[i]!)
    const rows = this.h >> 1
    const grid = new Grid(this.w, rows)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < this.w; x++) {
        const top = this.px[y * 2 * this.w + x]!
        const low = this.px[(y * 2 + 1) * this.w + x]!
        if (top === low) grid.set(x, y, ' ', DEFAULT, top < 0 ? DEFAULT : top)
        else if (low < 0) grid.set(x, y, '▀', top, DEFAULT)
        else if (top < 0) grid.set(x, y, '▄', low, DEFAULT)
        else grid.set(x, y, '▀', top, low)
      }
    }
    for (const word of words) {
      const y = Math.round(word.y) >> 1
      ;[...word.text].forEach((ch, i) => {
        const x = Math.round(word.x) + i
        if (x < 0 || y < 0 || x >= this.w || y >= rows) return
        const under = this.px[y * 2 * this.w + x]!
        grid.set(x, y, ch, word.color, under < 0 ? DEFAULT : under)
      })
    }
    return grid.cells()
  }
}
