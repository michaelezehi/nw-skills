// Who is in each place: the crab in what it travels in, and what comes the other way.
import type { LandName } from '../../types'

import type { Inks } from './pixels'

export type Foe = { frames: readonly (readonly string[])[]; inks: Inks }
export type Cast = {
  hero: readonly (readonly string[])[]
  inks: Inks
  /** Where shots leave the hero, from its middle. */
  muzzle: { x: number; y: number }
  /** The band it flies in, as parts of the height; the same twice when it stays on the ground. */
  top: number
  low: number
  shot: number
  /** The colour of the word over a shot: it must read on this sky. */
  pew: number
  foes: readonly Foe[]
}

const CRAB = { C: 0xe08763, I: 0x1b1014 }

const SHIP_BODY = ['.rr............', '.wrr..bbbbbb...', '.wwwwbbCICIbb..', 'gwwwwwbCCCCbww.', 'gwwwwwwwwwwwwwr', '.swwssssswwww..', '.srr...........', '.rr............']
const flame = (rows: readonly string[], tail: readonly string[]): string[] => rows.map((r, i) => (tail[i] ?? '...') + r)
const SHIP = [flame(SHIP_BODY, ['...', '...', '...', '.oy', 'oyy', '...']), flame(SHIP_BODY, ['...', '...', '...', 'oyy', '.oy', '...']), flame(SHIP_BODY, ['...', '...', '...', '..y', '.oy', '...'])]

const SUB_BODY = ['.......yyy.......', '.......y.........', '.....yyyyyy......', '...yyyyyyyyyyy...', '..yybbbbyybbyyyy.', '.yyybCCbyybbyyyyw', '.yyybICbyyyyyyyyw', '..ddddddddddddd..', '....ddddddddd....']
const SUB = [SUB_BODY.map((r, i) => ('...p.p.p.'[i] === 'p' ? 'p' : '.') + r), SUB_BODY.map((r, i) => ('....ppp..'[i] === 'p' ? 'p' : '.') + r)]

const RUN = [
  ['..CCCCCCC....', '..CICCCIC....', '.CCCCCCCCgggg', 'CCCCCCCCCgg..', '..CCCCCCC....', '.CC.C..C.C...', '.C......CC...'],
  ['..CCCCCCC....', '..CICCCIC....', 'CCCCCCCCCgggg', '.CCCCCCCCgg..', '..CCCCCCC....', '..CC.CC.C....', '..C...C......'],
]

const BIKE_BODY = ['.....CCCCCC.....', '.....CCICCI.....', '...CCCCCCCCCw...', 'mm..CCCCCCmmmw..', 'mmmmmmmmmmmmmmy.', '.hmmmmmmmmmmhmmy', '..hhh......hhh..']
const BIKE = [[...BIKE_BODY, '...c........c...'], [...BIKE_BODY, '..ccc......ccc..']]

const SAUCER: Foe = {
  frames: [
    ['....ggg....', '...gkgkg...', '..vvvvvvv..', 'vvvyvvvyvvv', '..uuuuuuu..'],
    ['....ggg....', '...gkgkg...', '..vvvvvvv..', 'vyvvvyvvvyv', '..uuuuuuu..'],
  ],
  inks: { g: 0x8dffb0, k: 0x12301c, v: 0xb9a6ff, y: 0xffe96b, u: 0x6d55c9 },
}
const INVADER: Foe = {
  frames: [
    ['..v...v..', '...v.v...', '..vvvvv..', '.vvkvkvv.', 'vvvvvvvvv', 'v.v...v.v', '...v.v...'],
    ['..v...v..', 'v..v.v..v', 'v.vvvvv.v', 'vvvkvkvvv', '.vvvvvvv.', '..v...v..', '.v.....v.'],
  ],
  inks: { v: 0x7dff8a, k: 0x0c2412 },
}
const JELLY: Foe = {
  frames: [
    ['...ppp...', '.ppppppp.', '.pwkppwk.', 'ppppppppp', '.q.q.q.q.', 'q.q.q.q..', '.q.q.q.q.'],
    ['...ppp...', '.ppppppp.', '.pwkppwk.', 'ppppppppp', '.q.q.q.q.', '.q.q.q.q.', 'q.q.q.q..'],
  ],
  inks: { p: 0xd58cff, q: 0xa45ee0, w: 0xffffff, k: 0x2a0f3d },
}
const PUFFER: Foe = {
  frames: [
    ['..o..o..o..', '..ooooooo..', 'oowkoooooo.', 'ooooooooooo', 'okkoooooo.o', '..lllllll..', '..o..o..o..'],
    ['.o..o..o...', '..ooooooo..', 'oowkooooo.o', 'ooooooooooo', 'okkooooooo.', '..lllllll..', '.o..o..o...'],
  ],
  inks: { o: 0xffa53d, l: 0xffe0a6, w: 0xffffff, k: 0x3b1a05 },
}
const BEETLE: Foe = {
  frames: [
    ['k...rrrrr..', '.k.rrkrrrr.', '.kkrrrrkrrr', 'kwkrkrrrrrr', 'kkkrrrrkrr.', '..k..k..k..'],
    ['.k..rrrrr..', '.k.rrkrrrr.', '.kkrrrrkrrr', 'kwkrkrrrrrr', 'kkkrrrrkrr.', '.k..k..k...'],
  ],
  inks: { r: 0xff4d4d, k: 0x24131c, w: 0xffffff },
}
const WASP: Foe = {
  frames: [
    ['....ww.ww..', '.....www...', 'kykkyykyyk.', 'kwkyykyykkk', '.kkyykyyk..'],
    ['...........', '....wwwww..', 'kykkyykyyk.', 'kwkyykyykkk', '.kkyykyyk..'],
  ],
  inks: { y: 0xffcf33, k: 0x2b1a12, w: 0xf2f6ff },
}
const DRONE: Foe = {
  frames: [
    ['ccccc.ccccc', '..k.....k..', '.kkkkkkkkk.', 'kkrrkkkkkkk', '.kkkkkkkkk.', '..k.....k..'],
    ['.ccc...ccc.', '..k.....k..', '.kkkkkkkkk.', 'kkrrkkkkkkk', '.kkkkkkkkk.', '..k.....k..'],
  ],
  inks: { c: 0xa5f4ff, k: 0x8c93b8, r: 0xff3b5c },
}

export const CASTS: Record<LandName, Cast> = {
  space: {
    hero: SHIP,
    inks: { ...CRAB, w: 0xf1f4ff, s: 0xaab2d6, r: 0xff5d6c, b: 0x7fd8ff, g: 0x8890b5, o: 0xff8a3d, y: 0xffe27a },
    muzzle: { x: 9, y: 0 }, top: 0.2, low: 0.76, shot: 0x7dfcff, pew: 0xc8fdff, foes: [SAUCER, INVADER],
  },
  reef: {
    hero: SUB,
    inks: { ...CRAB, y: 0xffd23f, d: 0xe0a21c, b: 0xaeeeff, p: 0xdfe8f2, w: 0xfffbe0 },
    muzzle: { x: 9, y: 1 }, top: 0.22, low: 0.68, shot: 0xfff2a8, pew: 0xfffbe0, foes: [JELLY, PUFFER],
  },
  meadow: {
    hero: RUN,
    inks: { ...CRAB, g: 0x232a4a },
    muzzle: { x: 7, y: -1 }, top: 1, low: 1, shot: 0x5dff9b, pew: 0x2b1f4d, foes: [BEETLE, WASP],
  },
  city: {
    hero: BIKE,
    inks: { ...CRAB, m: 0xff4fa3, h: 0x8f2a72, w: 0xc8f6ff, y: 0xfff3a6, c: 0x6ff2ff },
    muzzle: { x: 8, y: 1 }, top: 0.3, low: 0.72, shot: 0xff8df0, pew: 0xffd6fa, foes: [DRONE, SAUCER],
  },
}
