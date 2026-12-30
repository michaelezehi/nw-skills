// The crew on stage: the crabs of the hive, who can also wave, bow and walk off.
import { CREW_W, INK, SIZES, SMALL, STAND, STEP_A, STEP_B, TINY, bodyInk, coatOf, hatOf } from './crew'
import type { Layer, Pose, Size } from './crew'
import { mix } from './hive'

export type Move = 'stand' | 'walk' | 'wave' | 'bow'

/** A body with one claw taken off, that claw up in two places, and the body half and all the way down. */
type Acts = { body: readonly string[]; arm: readonly [Claw, Claw]; bow: readonly [Dip, Dip] }
type Claw = { art: readonly string[]; x: number; y: number }
/** `hat` and `y` count down from where the hat and the body stand. */
type Dip = { art: readonly string[]; hat: number; y: number }

const ACTS: Readonly<Record<Size, Acts>> = {
  full: {
    body: ['..CCCCCCCC..', '..CkCCCCkC..', 'CCCCCCCCCC..', '..CCCCCCCC..', '..C.C..C.C..', '..C.C..C.C..'],
    arm: [{ art: ['.CC', '.CC', '.C.', 'C..'], x: CREW_W - 2, y: 1 }, { art: ['..CC', '..CC', 'CC..'], x: CREW_W - 2, y: 2 }],
    bow: [
      { art: ['..CCCCCCCC..', '..CCCCCCCC..', '.CCkCCCCkCC.', '..CCCCCCCC..', '..C.C..C.C..'], hat: 1, y: 1 },
      { art: ['.CCCCCCCCCC.', '.CCCCCCCCCC.', '.CeeCCCCeeC.', '..C.C..C.C..'], hat: 2, y: 2 },
    ],
  },
  small: {
    body: ['.CCCCCC.', '.CkCCkC.', 'CCCCCCC.', '.CCCCCC.', '.C.CC.C.'],
    arm: [{ art: ['C.', 'C.', 'C.'], x: 7, y: 0 }, { art: ['.C', 'C.'], x: 7, y: 1 }],
    bow: [
      { art: ['.CCCCCC.', '.CCCCCC.', 'CCkCCkCC', '.C.CC.C.'], hat: 1, y: 1 },
      { art: ['CCCCCCCC', 'CeeCCeeC', '.C.CC.C.'], hat: 2, y: 2 },
    ],
  },
  tiny: {
    body: ['CkCkC', 'CCCCC', '.C.C.'],
    arm: [{ art: ['C', 'C'], x: 5, y: 0 }, { art: ['.C', 'C.'], x: 5, y: 0 }],
    bow: [
      { art: ['CkCkC', '.C.C.'], hat: 1, y: 1 },
      { art: ['CCCCC', '.C.C.'], hat: 1, y: 1 },
    ],
  },
}

/**
 * One of them as layers from its top left. `beat` picks which of the two drawings of a move:
 * the claw up or out, one leg or the other, half way down or all the way.
 */
export function performer(type: string, status: Pose, size: Size, move: Move, beat: number): Layer[] {
  const { body, arm, bow } = ACTS[size]
  const inks = { C: bodyInk(status), k: INK, e: mix(bodyInk(status), INK, 0.5) }
  const hat = size === 'full' ? hatOf(type) : { art: (size === 'small' ? SMALL : TINY).hat, inks: { h: coatOf(type) } }
  const top = size === 'full' ? 2 : 1
  const isOdd = beat % 2 === 1
  const hatAt = (y: number): Layer => ({ ...hat, x: 0, y })
  if (move === 'bow') {
    const dip = bow[isOdd ? 1 : 0]
    return [{ art: dip.art, inks, x: 0, y: top + dip.y }, hatAt(dip.hat)]
  }
  if (move === 'wave') {
    const claw = arm[isOdd ? 1 : 0]
    return [{ art: body, inks, x: 0, y: top }, hatAt(0), { art: claw.art, inks, x: claw.x, y: claw.y }]
  }
  const legs = size === 'full' ? [STEP_A, STEP_B, STAND] : size === 'small' ? [SMALL.step, SMALL.stand, SMALL.stand] : [TINY.step, TINY.stand, TINY.stand]
  return [{ art: legs[move === 'walk' ? (isOdd ? 1 : 0) : 2]!, inks, x: 0, y: top }, hatAt(0)]
}

/** The room one takes in a row, a waving claw and some air included. */
export const slotOf = (size: Size): number => SIZES[size].w + (size === 'tiny' ? 2 : 3)
