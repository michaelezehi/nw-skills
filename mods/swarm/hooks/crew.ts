// The crew: Claude's crab, in a hat that says what kind of agent it is. Two square pixels to a
// cell; hat, body and flag are laid over each other, so one body serves them all.
import { shortType } from './events'

export type Inks = Readonly<Record<string, number>>
export type Layer = { art: readonly string[]; inks: Inks; x: number; y: number }

export const CREW_W = 12
export const CREW_H = 8

const CLAY = 0xe08763
export const INK = 0x1f1416
const GREEN = 0x6fcf97

export const STAND = ['..CCCCCCCC..', '..CkCCCCkC..', 'CCCCCCCCCCCC', '..CCCCCCCC..', '..C.C..C.C..', '..C.C..C.C..']
export const STEP_A = ['C.CCCCCCCC..', 'CCCkCCCCkC..', '..CCCCCCCCCC', '..CCCCCCCC.C', '..C.C..C.C..', '...C....C...']
export const STEP_B = ['..CCCCCCCC.C', '..CkCCCCkCCC', 'CCCCCCCCCC..', 'C.CCCCCCCC..', '..C.C..C.C..', '....C....C..']
const SLEEP = ['..CCCCCCCC..', '..CCCCCCCC..', 'CCCkkCCkkCCC', '..CCCCCCCC..', '............', '............']
const FLAG = ['Pff', 'Pff', 'P..', 'P..', 'P..', 'P..']

type Hat = { art: readonly string[]; inks: (coat: number) => Inks }
const HATS: Readonly<Record<string, Hat>> = {
  // A pirate scouts, a detective digs, an engineer is careful, a chef cooks, a racer is quick, an astronaut goes far.
  Explore: { art: ['..kkkwwkkk..', '.gggggggggg.'], inks: () => ({ k: 0x5c5750, w: 0xf8f6f1, g: 0xf5c542 }) },
  heavy: { art: ['...bbccbb...', '.dddddddddd.'], inks: () => ({ b: 0x9a6236, c: 0xc08a52, d: 0x6b4020 }) },
  careful: { art: ['...yyhhyy...', '.yyyyhhyyyy.'], inks: () => ({ y: 0xf5c542, h: 0xfff0b0 }) },
  medium: { art: ['..wwwwwwww..', '...wwggww...'], inks: () => ({ w: 0xf4f3ee, g: 0xc9c8bf }) },
  light: { art: ['...hhwwhh...', '..hhhwwhhh..'], inks: coat => ({ h: coat, w: 0xffffff }) },
  fable: { art: ['.....aa.....', '..gggggggg..'], inks: coat => ({ a: coat, g: 0xd5e8f7 }) },
  other: { art: ['....hhhh....', '..hhhhhhhh..'], inks: coat => ({ h: coat }) },
}
const CROWN: Hat = { art: ['.y.yy.yy.y..', '..yyyyyyyy..'], inks: () => ({ y: 0xffd75f }) }

const COATS: Readonly<Record<string, number>> = { fable: 0xc792ea, heavy: 0xff8a5c, careful: 0xff9fd0, medium: 0x6fb7ff, light: 0x6fe3a1, Explore: 0x5fe0e0 }
const SPARE = [0xb388ff, 0xff8ac2, 0x7fd8ff, 0xa5e887, 0xffb46b, 0x8fa8ff]
/** What each kind of agent wears; any other takes a colour by its name, the same each time. */
export const coatOf = (type: string): number => COATS[shortType(type)] ?? SPARE[[...type].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % SPARE.length]!

/** The hat a kind of agent wears, laid out and coloured; the main session wears the crown. */
export function hatOf(type: string): { art: readonly string[]; inks: Inks } {
  const hat = type === 'main' ? CROWN : (HATS[shortType(type)] ?? HATS.other!)
  return { art: hat.art, inks: hat.inks(coatOf(type)) }
}

export type Pose = 'working' | 'done' | 'failed' | 'queued' | 'idle'

/** How large one is drawn: `tiny` where several share a cell, `small` alone in one, `full` for the main session. */
export type Size = 'tiny' | 'small' | 'full'
export const SIZES: Readonly<Record<Size, { w: number; h: number }>> = { tiny: { w: 5, h: 4 }, small: { w: 8, h: 6 }, full: { w: CREW_W, h: CREW_H } }

export const TINY = { hat: ['.hhh.'], stand: ['CkCkC', 'CCCCC', '.C.C.'], step: ['CkCkC', 'CCCCC', 'C...C'] }
export const SMALL = { hat: ['..hhhh..'], stand: ['.CCCCCC.', '.CkCCkC.', 'CCCCCCCC', '.CCCCCC.', '.C.CC.C.'], step: ['CCCCCCC.', '.CkCCkC.', '.CCCCCCC', '.CCCCCC.', 'C.C..C.C'] }

export const bodyInk = (pose: Pose): number => (pose === 'done' ? GREEN : pose === 'failed' ? 0xe06c6c : pose === 'queued' ? 0x6a5a56 : CLAY)

/** A smaller one: no room for its own hat, so the hat's colour says what kind it is. */
export function littleCrab(type: string, pose: Pose, frame: number, size: 'tiny' | 'small'): Layer[] {
  const art = size === 'tiny' ? TINY : SMALL
  const isUp = pose === 'working' && Math.floor(frame / 2) % 2 === 1
  return [
    { art: art.hat, inks: pose === 'queued' ? {} : { h: coatOf(type) }, x: 0, y: 0 },
    { art: isUp ? art.step : art.stand, inks: { C: bodyInk(pose), k: INK }, x: 0, y: 1 },
  ]
}

/** One of the crew as layers, from its top left. `type` is `main` for the main session, which wears the crown. */
export function crab(type: string, pose: Pose, frame: number): Layer[] {
  const hat = hatOf(type)
  const body = pose === 'working' ? (Math.floor(frame / 2) % 2 ? STEP_A : STEP_B) : pose === 'queued' ? SLEEP : STAND
  const clay = bodyInk(pose)
  const layers: Layer[] = [
    { art: body, inks: { C: clay, k: INK }, x: 0, y: 2 },
    { art: hat.art, inks: pose === 'queued' ? {} : hat.inks, x: 0, y: 0 },
  ]
  if (pose === 'done' && type !== 'main') {
    const flag = coatOf(type)
    layers.push({ art: FLAG, inks: { P: 0xc9ccd2, f: flag }, x: CREW_W, y: 1 + (Math.floor(frame / 4) % 2) })
  }
  return layers
}
