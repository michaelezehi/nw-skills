// The checkpoint flag, in pixels: a pole with a ball on top and a pennant in the message's colour.
const CLEAR = 0x01000000
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function base64(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const n = ((bytes[i] ?? 0) << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0)
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63]! : '='
    out += i + 2 < bytes.length ? B64[n & 63]! : '='
  }
  return out
}

const FLAG = ['w......', 'p####..', 'p######', 'p####..', 'p......', 'p......']
export const FLAG_COLUMNS = 7
export const FLAG_ROWS = 3

/** Pastels that take turns, so two flags in a row never look the same. */
export const COLORS = ['#ff9fb0', '#ffc98a', '#fff08a', '#a8e6a1', '#8fd8f0', '#b9b0ff', '#f0a8e8'] as const
/** The flag just jumped to. */
export const REACHED = '#fde047'

export const colorOf = (n: number): string => COLORS[n % COLORS.length]!

export function flagCells(color: string): string {
  const main = parseInt(color.slice(1), 16)
  const ink = (ch: string | undefined): number => (ch === '#' ? main : ch === 'w' ? 0xffffff : ch === 'p' ? 0xb0b0b0 : CLEAR)
  const data = new Uint32Array(FLAG_COLUMNS * FLAG_ROWS * 3)
  for (let y = 0; y < FLAG_ROWS; y++) {
    for (let x = 0; x < FLAG_COLUMNS; x++) {
      const top = ink(FLAG[y * 2]?.[x])
      const low = ink(FLAG[y * 2 + 1]?.[x])
      const glyph = top !== CLEAR ? '▀' : low !== CLEAR ? '▄' : ' '
      data.set([glyph.charCodeAt(0), top !== CLEAR ? top : low, top !== CLEAR ? low : CLEAR], (y * FLAG_COLUMNS + x) * 3)
    }
  }
  return base64(new Uint8Array(data.buffer))
}
