// What each scene holds and where it stands at a step. Kept dim and sparse: it is there to be
// felt, and the words over it are what is read. A thing moves at most a cell a step.
import type { SceneName } from '../types'

import { flip } from './pixels'
import type { Inks } from './pixels'

export type Speck = { x: number; y: number; glyph: string; color: string }
export type Sprite = { key: string; x: number; y: number; art: readonly string[]; inks: Inks }
export type Scene = { specks: Speck[]; sprites: Sprite[] }
export type Draw = (columns: number, rows: number, step: number) => Scene

/** A steady number in 0..1 for a place, so a scene is the same picture on every redraw. */
export function noise(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000
}

/** Cells of window for each speck, and the most there may be. */
const ROOM = 170
const MOST = 70
/** Rows up from the foot where a thing that stands on the ground begins: clear of the prompt. */
const GROUND = 13

function scatter(columns: number, rows: number, seed: number, of: (i: number, x: number, y: number) => Speck): Speck[] {
  const count = Math.min(MOST, Math.floor((columns * rows) / ROOM))
  return Array.from({ length: count }, (_, i) => of(i, Math.floor(noise(seed + i * 2) * columns), Math.floor(noise(seed + i * 2 + 1) * rows)))
}

const MOON = ['...####..', '.#####...', '.####....', '####.....', '####.....', '.####....', '.#####...', '...####..']
const FISH = ['..###...#', '.#w####.#', '#########', '.######.#', '..###...#']
const WEED = ['..#...#', '.#...#.', '.#...#.', '..#...#', '..##..#', '.#..##.', '.#...#.', '..#.#..']
const FLOWER = ['.#.#.', '##o##', '.#.#.', '..g..', '.gg..', '..gg.', '..g..', '..g..']
const TWINKLE = ['#3a4a5a', '#4e6478', '#7f9ab0', '#4e6478']

function night(columns: number, rows: number, step: number): Scene {
  const specks = scatter(columns, rows, 11, (i, x, y) => {
    // One star in four breathes, each in its own time; the rest hold.
    const phase = i % 4 === 0 ? Math.floor(step / 2 + i) % TWINKLE.length : i % 2
    return { x, y, glyph: i % 9 === 0 ? '✦' : i % 3 === 0 ? '⋆' : '·', color: TWINKLE[phase]! }
  })
  return { specks, sprites: [{ key: 'moon', x: columns - 16, y: 2, art: MOON, inks: { '#': 0x8f8a6a } }] }
}

function reef(columns: number, rows: number, step: number): Scene {
  const specks = scatter(columns, rows, 47, (i, x, y) => ({
    x,
    y: (((y - Math.floor(step / (2 + (i % 3)))) % rows) + rows) % rows,
    glyph: i % 4 === 0 ? '○' : i % 2 === 0 ? '∘' : '·',
    color: i % 3 === 0 ? '#3f7f8f' : '#2f5f6f',
  }))
  const span = columns + 24
  const swim = (key: string, seed: number, y: number, color: number, isLeft: boolean): Sprite => {
    const at = (seed + Math.floor(step / 2)) % span
    return { key, x: isLeft ? columns - at : at - 12, y, art: isLeft ? FISH : flip(FISH), inks: { '#': color, w: 0xd0d0d0 } }
  }
  return {
    specks,
    sprites: [
      swim('fish-a', Math.floor(columns * 0.3), Math.floor(rows * 0.25), 0x9a6a4a, true),
      swim('fish-b', Math.floor(columns * 0.6), Math.floor(rows * 0.55), 0x4a7f9a, false),
      ...[0.92, 0.97].map((f, i) => ({ key: `weed-${i}`, x: Math.floor(columns * f) - 5, y: rows - GROUND, art: (i + Math.floor(step / 4)) % 2 ? WEED : flip(WEED), inks: { '#': 0x3f7a5a } })),
    ],
  }
}

function garden(columns: number, rows: number, step: number): Scene {
  const GLOW = ['#4a4a2a', '#8a8440', '#c8bc5a', '#8a8440']
  const specks = scatter(columns, rows, 83, (i, x, y) => {
    const drift = Math.round(2 * Math.sin((step + i * 7) / 6))
    return { x: Math.min(columns - 1, Math.max(0, x + drift)), y, glyph: '•', color: GLOW[Math.floor(step / 2 + i) % GLOW.length]! }
  }).filter((_, i) => i % 2 === 0)
  const petals = [0xa86a8a, 0x8a7ab8, 0xb8894a]
  return {
    specks,
    sprites: petals.map((p, i) => ({ key: `flower-${i}`, x: columns - 8 - i * 7, y: rows - GROUND, art: FLOWER, inks: { '#': p, o: 0xd8c878, g: 0x4a7a4a } })),
  }
}

/** Things that fall: each at its own pace, with a little sway, back in at the top. */
function falling(columns: number, rows: number, step: number, seed: number, glyphs: string, colors: readonly string[], sway: number): Speck[] {
  const all = [...glyphs]
  return scatter(columns, rows, seed, (i, x, y) => ({
    x: (((x + Math.round(sway * Math.sin((step + i * 5) / 5))) % columns) + columns) % columns,
    y: (y + Math.floor(step / (1 + (i % 3)))) % rows,
    glyph: all[i % all.length]!,
    color: colors[i % colors.length]!,
  }))
}

const PINE = ['.....w.....', '....www....', '....#w#....', '...#w###...', '...wwww#...', '..##ww###..', '.wwww#www..', '.###www###.', 'wwww###wwww', '##########w', '....oo.....', '....oo.....']
const SNOWMAN = ['..kkkk..', '..kkkk..', '.kkkkkk.', '..wwww..', '..wkwk..', '..wwoo..', '..rrrr..', '.wwwwrw.', 'wwwkwwww', 'wwwwwwww', 'wwwkwwww', '.wwwwww.']
const BRANCH = ['ppp.............', '.ppppp......pp..', '..pp##pp..pppp..', '....###p.pp##p..', '......####pp....', '..pp....####....', '.pppp#####.#####', '..pp......pp.###', '.........pppp...', '..........pp....']
const TREE = ['...aaaaa....', '..aabbaaaa..', '.aabaaaabba.', 'aabaaccaaaaa', 'abaaccaabaaa', '.aaaaaabba..', '..aa#aaa#...', '....##.#....', '.....###....', '.....##.....', '.....##.....', '....####....']
const PLANET = ['.....aaaaa......', '....aaabbaa.....', '...aabbaaaaa..rr', '...aaaaaabba.rr.', '...bbaaaaaarrr..', '...aaaaarrrrb...', '....arrrraaa....', '.rrrrraaaaa.....', 'rrr..aaaaa......']
const ROCKET = ['...w...', '..www..', '..wkw..', '..wkw..', '..www..', '.rwwwr.', 'rrwwwrr', 'r.www.r', '..fff..', '...f...']
const CLOUD = ['....wwww......', '..wwwwwwwww...', '.wwwwwwwwwwww.', 'wwwwwwwwwwwwww']
const BLOCKS = ['oooooo##########oooooo', 'o#o##o#yyyyyyyy#o##o#o', 'oooooo#yykkkkyy#oooooo', 'o##o#o#yyyykkyy##oo##o', 'oooooo#yyyyyyyy#oooooo', 'o#o##o#yyykkyyy#o#o##o', 'oooooo##########oooooo']
const COIN = ['.yyyy.', 'yywwyy', 'yywyyy', 'yywyyy', 'yyyyyy', '.yyyy.']

const snow: Draw = (columns, rows, step) => ({
  // Two falls at once: snow reads as snow only when there is enough of it.
  specks: [131, 173].flatMap(seed => falling(columns, rows, step, seed, '·*•❅·∘', ['#5f7488', '#8fa8bc', '#4a5c6e', '#b4c8d8'], 2)),
  sprites: [
    { key: 'pine-a', x: columns - 14, y: rows - GROUND - 1, art: PINE, inks: { '#': 0x2f5f4f, w: 0xa8bccc, o: 0x5a4636 } },
    { key: 'snowman', x: columns - 25, y: rows - GROUND - 1, art: SNOWMAN, inks: { w: 0xb8c8d4, k: 0x3a4654, o: 0xc87a3a, r: 0xa04a4a } },
  ],
})

const sakura: Draw = (columns, rows, step) => ({
  specks: falling(columns, rows, step, 211, '•❀·∘❀·', ['#8a5a70', '#b87a94', '#6a4658', '#d8a0b4'], 4),
  sprites: [{ key: 'branch', x: columns - 17, y: 2, art: BRANCH, inks: { '#': 0x5a4238, p: 0xc88aa4 } }],
})

const autumn: Draw = (columns, rows, step) => ({
  specks: falling(columns, rows, step, 307, '•◆·❧◆·', ['#8a5a2a', '#a8642a', '#6a4a24', '#b88a3a'], 5),
  sprites: [{ key: 'tree', x: columns - 15, y: rows - GROUND - 1, art: TREE, inks: { a: 0xa85a2a, b: 0xc8883a, c: 0x8a3a2a, '#': 0x5a4030 } }],
})

const space: Draw = (columns, rows, step) => {
  const climb = (Math.floor(rows * 0.7) - Math.floor(step / 3)) % (rows + 12)
  return {
    specks: night(columns, rows, step).specks,
    sprites: [
      { key: 'planet', x: columns - 20, y: 2, art: PLANET, inks: { a: 0x8a6ab0, b: 0x6a4a90, r: 0xb8a070 } },
      { key: 'rocket', x: columns - 34, y: climb < -8 ? climb + rows + 12 : climb, art: ROCKET, inks: { w: 0xa8b0b8, k: 0x3a6a8a, r: 0xa84a4a, f: step % 2 ? 0xd88a3a : 0xc8b04a } },
    ],
  }
}

/** A row of towers along the ground, some windows lit; a window changes now and then. */
function skyline(width: number, step: number): string[] {
  const high = 18
  const art = Array.from({ length: high }, () => Array<string>(width).fill('.'))
  for (let x = 0, i = 0; x < width; i++) {
    const w = 5 + Math.floor(noise(900 + i) * 5)
    const h = 6 + Math.floor(noise(950 + i) * 12)
    for (let y = high - h; y < high; y++) {
      for (let k = x; k < Math.min(width, x + w); k++) {
        const isPane = (k - x) % 2 === 1 && (high - y) % 3 === 2 && k < x + w - 1
        const isLit = noise(y * 97 + k * 31 + Math.floor((step + k * 7) / 24)) > 0.55
        art[y]![k] = isPane && isLit ? 'y' : i % 2 ? 'a' : 'b'
      }
    }
    x += w + 1
  }
  return art.map(r => r.join(''))
}

const city: Draw = (columns, rows, step) => ({
  specks: scatter(columns, rows, 401, (i, x, y) => ({ x, y: (y + step * 2) % rows, glyph: i % 3 ? '╵' : '│', color: i % 2 ? '#34465a' : '#48607a' })),
  sprites: [{ key: 'skyline', x: columns - 46, y: rows - GROUND - 4, art: skyline(44, step), inks: { a: 0x26303e, b: 0x303c4c, y: 0xb89a4a } }],
})

const arcade: Draw = (columns, rows, step) => {
  const drift = (key: string, seed: number, y: number): Sprite => ({ key, x: ((seed + Math.floor(step / 4)) % (columns + 16)) - 15, y, art: CLOUD, inks: { w: 0x5a6a7c } })
  return {
    specks: night(columns, rows, step).specks.filter((_, i) => i % 3 === 0),
    sprites: [
      drift('cloud-a', Math.floor(columns * 0.45), 4),
      drift('cloud-b', Math.floor(columns * 0.8), 11),
      { key: 'blocks', x: columns - 26, y: rows - GROUND, art: BLOCKS, inks: { o: 0x9a5a3a, '#': 0x6a4a1a, y: 0xc89a3a, k: 0x5a3a1a } },
      { key: 'coin', x: columns - 18, y: rows - GROUND - 5 - (Math.floor(step / 2) % 2), art: COIN, inks: { y: 0xc8a03a, w: 0xf0dc9a } },
    ],
  }
}

export const SCENES: Readonly<Record<SceneName, Draw>> = { night, reef, garden, snow, sakura, autumn, city, space, arcade }

/** The welcome picture: a crab on a beach, under the scene's own sky. */
export const BEACH = [
  '................................................',
  '.....wwww.......................................',
  '...wwwwwwwww........................yyyy........',
  '....................wwww...........yyyyyy.......',
  '..................wwwwwwwww.......yyyyyyyy......',
  '..................................yyyyyyyy......',
  '..................................yyyyyyyy......',
  'bbbbbbbbbbbbbbbccccccbbbbbbbbbbbbbbbbbbbbbbbbbbb',
  'bbabbbbbbbbabbcckcckccbbbbbabbbbbbayyyyyybbabbbb',
  'bbbbbbabbbbbcbcckcckccbcbbabbbbbbbbbbbbbbbbbbbab',
  'aaaaaaaaaaaaccccccccccccaaaaaaaaaaaayyyyaaaaaaaa',
  'sssstsssssssssccccccccsssssssssstsssssssssssssts',
  'ssssssssstssssscsccscsssssstssssssssssssssssstss',
  'sstsssssssssssstsssssssssssstsssssssssssstssssss',
]
export const BEACH_INKS: Readonly<Record<SceneName, Inks>> = {
  night: { w: 0x3a4658, y: 0xe8e0b0, b: 0x24405f, a: 0x5f87af, s: 0x6a5f4a, t: 0x8a7f66, c: 0xd97757, k: 0x1f1e1d },
  reef: { w: 0xd0e4ec, y: 0xffd75f, b: 0x2f87a8, a: 0x87d7e8, s: 0xd8c08a, t: 0xb89f6a, c: 0xd97757, k: 0x1f1e1d },
  snow: { w: 0xc8d8e4, y: 0xf0e8d0, b: 0x4a6f94, a: 0xb8d4e8, s: 0xe4ecf2, t: 0xc4d4e0, c: 0xd97757, k: 0x1f1e1d },
  sakura: { w: 0xf4d8e2, y: 0xffb8a0, b: 0x8a6a9a, a: 0xf0b8cc, s: 0xe0a0b8, t: 0xf8dce6, c: 0xd97757, k: 0x1f1e1d },
  autumn: { w: 0xd8c4a8, y: 0xf0a040, b: 0x4a5f6a, a: 0x9ab0b0, s: 0xa8642a, t: 0xd89a3a, c: 0xd97757, k: 0x1f1e1d },
  city: { w: 0x3a4658, y: 0xd8c070, b: 0x26344a, a: 0xb89a4a, s: 0x3a4250, t: 0x5a6474, c: 0xd97757, k: 0x1f1e1d },
  space: { w: 0x4a3a6a, y: 0xb89ad8, b: 0x2a2448, a: 0x6a5a9a, s: 0x7a7488, t: 0x5a5468, c: 0xd97757, k: 0x1f1e1d },
  arcade: { w: 0xe8f0f8, y: 0xffd75f, b: 0x4a90d8, a: 0x7fd86a, s: 0xb8683a, t: 0x8a4a28, c: 0xd97757, k: 0x1f1e1d },
  garden: { w: 0xe8c8d0, y: 0xff9f6a, b: 0x7a6aa8, a: 0xd8a8c8, s: 0x5f8f5a, t: 0xe8a8c0, c: 0xd97757, k: 0x1f1e1d },
}
