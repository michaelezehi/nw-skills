// The scene's canvas: square pixels, two to a terminal cell, and a few words laid over them.
import { DEFAULT, Grid, mix } from '../cells'

/** A steady number in 0..1 for a whole number, so a hill or a star is the same on every frame. */
export function noise(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000
}

export const wrap = (n: number, size: number): number => ((n % size) + size) % size

export type Inks = Readonly<Record<string, number>>
export type Word = { x: number; y: number; text: string; color: number }

export class Pixels {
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
    if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.px[j * this.w + i] = mix(this.px[j * this.w + i]!, color, t)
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

  cells(words: readonly Word[] = []): string {
    const rows = this.h >> 1
    const grid = new Grid(this.w, rows)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < this.w; x++) {
        const top = this.px[y * 2 * this.w + x]!
        const low = this.px[(y * 2 + 1) * this.w + x]!
        if (top === low) grid.set(x, y, ' ', DEFAULT, top)
        else grid.set(x, y, '▀', top, low)
      }
    }
    for (const word of words) {
      const y = Math.round(word.y) >> 1
      ;[...word.text].forEach((ch, i) => {
        const x = Math.round(word.x) + i
        if (x >= 0 && y >= 0 && x < this.w && y < rows) grid.set(x, y, ch, word.color, this.px[y * 2 * this.w + x]!)
      })
    }
    return grid.cells()
  }
}
