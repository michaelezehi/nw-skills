// What each scene holds and where it stands at a step. Kept dim and sparse: it is there to be
// felt, and the words over it are what is read. A thing moves at most a cell a step.
import type { SceneName } from '../types'

import { flip } from './pixels'
import type { Inks } from './pixels'

export type Speck = { x: number; y: number; glyph: string; color: string }
export type Sprite = { key: string; x: number; y: number; art: readonly string[]; inks: Inks }
export type Scene = { specks: Speck[]; sprites: Sprite[] }

/** A steady number in 0..1 for a place, so a scene is the same picture on every redraw. */
export function noise(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000
}

/** Cells of window for each speck, and the most there may be. */
const ROOM = 170
const MOST = 70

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
      ...[0.92, 0.97].map((f, i) => ({ key: `weed-${i}`, x: Math.floor(columns * f) - 5, y: rows - 5, art: (i + Math.floor(step / 4)) % 2 ? WEED : flip(WEED), inks: { '#': 0x3f7a5a } })),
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
    sprites: petals.map((p, i) => ({ key: `flower-${i}`, x: columns - 8 - i * 7, y: rows - 5, art: FLOWER, inks: { '#': p, o: 0xd8c878, g: 0x4a7a4a } })),
  }
}

export const SCENES: Readonly<Record<SceneName, (columns: number, rows: number, step: number) => Scene>> = { night, reef, garden }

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
  garden: { w: 0xe8c8d0, y: 0xff9f6a, b: 0x7a6aa8, a: 0xd8a8c8, s: 0x5f8f5a, t: 0xe8a8c0, c: 0xd97757, k: 0x1f1e1d },
}
