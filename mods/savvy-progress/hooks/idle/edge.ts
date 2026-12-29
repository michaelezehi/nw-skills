// The show is painted on the pane, not framed in it: uneven blocks at every side, a few dabs that
// missed, and a new act that goes on block by block over the one before.
import { noise } from '../scene/pixels'
import type { Pixels } from '../scene/pixels'

/** How far in the ragged edge may reach, in units: words stay inside it. */
export const INSET = { x: 6, y: 3 }

const CLEAR = -1
const kept = new Map<string, Uint8Array>()

/** Which pixels of the canvas the paint covers. The same seed always leaves the same shape. */
export function canvasOf(w: number, h: number, u: number, seed: number): Uint8Array {
  const key = `${w}/${h}/${seed}`
  const known = kept.get(key)
  if (known) return known
  const block = 2 * u
  const on = new Uint8Array(w * h)
  // Two sizes of step: big blocks for the shape, small ones to break them up.
  const step = (n: number, side: number, big: number, small: number): number => {
    const coarse = noise(seed * 13 + side * 1009 + Math.floor(n / (block * 2)) * 7)
    const fine = noise(seed * 29 + side * 2003 + Math.floor(n / u) * 11)
    return Math.round(coarse * big) * block + Math.round(fine * small) * u
  }
  for (let y = 0; y < h; y++) {
    const left = step(y, 1, 2, 2)
    const right = step(y, 2, 2, 2)
    for (let x = 0; x < w; x++) {
      const [dx, dy] = [Math.min(x - left, w - 1 - x - right), Math.min(y - step(x, 3, 1, 1), h - 1 - y - step(x, 4, 1, 1))]
      // Corners lose a little more, so the whole reads as a patch and not as a box.
      const cut = Math.floor(noise(seed + (x < w / 2 ? 1 : 2) + (y < h / 2 ? 10 : 20)) * 4 + 2) * u
      if (dx >= 0 && dy >= 0 && Math.floor(dx / u) * u + Math.floor(dy / u) * 2 * u >= cut) on[y * w + x] = 1
    }
  }
  // Dabs that landed just off the patch, and spots the brush skipped just inside it.
  const count = Math.round((w + h) / (5 * u))
  for (let i = 0; i < count; i++) {
    const n = seed * 3 + i * 17
    const isSide = noise(n) < h / (w + h) + 0.15
    const far = Math.floor(noise(n + 1) * (isSide ? 7 : 4)) * u
    const along = noise(n + 2)
    const isEnd = noise(n + 3) < 0.5
    const x = isSide ? (isEnd ? w - u - far : far) : Math.floor((along * w) / u) * u
    const y = isSide ? Math.floor((along * h) / u) * u : isEnd ? h - u - far : far
    const size = noise(n + 4) < 0.3 ? block : u
    const isDab = noise(n + 5) < 0.6
    for (let j = 0; j < size; j++) for (let k = 0; k < size; k++) if (x + k < w && y + j < h) on[(y + j) * w + x + k] = isDab ? 1 : 0
  }
  if (kept.size > 8) kept.clear()
  kept.set(key, on)
  return on
}

/** Takes away what the paint does not cover. */
export function trim(p: Pixels, on: Uint8Array): void {
  for (let i = 0; i < on.length; i++) if (on[i] === 0) p.px[i] = CLEAR
}

/** Lays `old`, or bare pane, over what the brush has not reached yet; `left` runs from 1 to 0. */
export function brush(now: Pixels, old: Pixels | null, left: number, u: number, seed: number): void {
  const { w, h } = now
  const block = 3 * u
  const done = (1 - left) * 1.35
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [i, j] = [Math.floor(x / block), Math.floor(y / block)]
      const at = (i * block) / w + noise(seed + i * 101 + j * 7919) * 0.35
      if (at > done) now.px[y * w + x] = old ? old.px[y * w + x]! : CLEAR
      else if (at > done - 0.09) now.tint(x, y, 0xffffff, 0.45)
    }
  }
}
