// A drawing as terminal cells: a glyph with its own colours each, packed as a Raster wants
// them. The greys are exact, so a 256-colour terminal does not tint them.

export const DEFAULT = 0x01000000
export const BG = 0x1c1c1c
export const TRACK = 0x303030
export const FAINT = 0x4e4e4e
export const WHITE = 0xffffff
export const POLE = 0xc9ccd2

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function base64(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0
    const b = bytes[i + 1] ?? 0
    const c = bytes[i + 2] ?? 0
    const n = (a << 16) | (b << 8) | c
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63]! : '='
    out += i + 2 < bytes.length ? B64[n & 63]! : '='
  }
  return out
}

export const rgbOf = (hex: string): number => {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? [...h].map(c => c + c).join('') : h
  return parseInt(full, 16) & 0xffffff
}

export const mix = (a: number, b: number, t: number): number => {
  const ch = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t)
  return (ch(16) << 16) | (ch(8) << 8) | ch(0)
}

export class Grid {
  readonly words: Uint32Array

  constructor(
    readonly columns: number,
    readonly rows: number,
  ) {
    this.words = new Uint32Array(columns * rows * 3)
    for (let i = 0; i < columns * rows; i++) this.words.set([0x20, DEFAULT, DEFAULT], i * 3)
  }

  set(x: number, y: number, glyph: string, fg: number, bg: number): void {
    if (x < 0 || y < 0 || x >= this.columns || y >= this.rows) return
    this.words.set([glyph.codePointAt(0) ?? 0x20, fg, bg], (y * this.columns + x) * 3)
  }

  cells(): string {
    return base64(new Uint8Array(this.words.buffer))
  }
}
