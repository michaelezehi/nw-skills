// Pixel pictures for the card and the finished banner, drawn two pixels to a terminal cell.
import type { CalloutKind } from '../types'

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

export type Picture = { columns: number; rows: number; cells: string }

/** `#` is the main colour, `o` its shade, `w` white, `g` a grey pole; anything else is empty. */
export function picture(art: readonly string[], main: string): Picture {
  const rgb = parseInt(main.slice(1), 16)
  const shade = ((((rgb >> 16) & 255) * 0.6) << 16) | ((((rgb >> 8) & 255) * 0.6) << 8) | ((rgb & 255) * 0.6)
  const color = (ch: string | undefined): number => (ch === '#' ? rgb : ch === 'o' ? shade : ch === 'w' ? 0xffffff : ch === 'g' ? 0xb0b0b0 : CLEAR)
  const columns = Math.max(...art.map(r => r.length))
  const rows = Math.ceil(art.length / 2)
  const words = new Uint32Array(columns * rows * 3)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const top = color(art[y * 2]?.[x])
      const low = color(art[y * 2 + 1]?.[x])
      const glyph = top !== CLEAR ? '▀' : low !== CLEAR ? '▄' : ' '
      words.set([glyph.charCodeAt(0), top !== CLEAR ? top : low, top !== CLEAR ? low : CLEAR], (y * columns + x) * 3)
    }
  }
  return { columns, rows, cells: base64(new Uint8Array(words.buffer)) }
}

export const ART: Readonly<Record<CalloutKind, readonly string[]>> = {
  action: ['w.......', 'g###....', 'g#####..', 'g#######', 'g#####..', 'g###....', 'g.......', 'g.......'],
  ask: ['.#####..', '##...##.', '.....##.', '....##..', '...##...', '...##...', '........', '...##...'],
  input: ['......#.', '.....#w#', '....###.', '...###..', '..###...', '.o##....', '.oo.....', '........'],
  secret: ['.###....', '#w..#...', '#...####', '#...#.#.', '.###..#.', '........', '........', '........'],
  review: ['........', '..####..', '.#....#.', '#..ww..#', '#..ww..#', '.#....#.', '..####..', '........'],
  done: ['...##...', '...##...', '########', '.######.', '..####..', '.######.', '.##..##.', '#......#'],
}
