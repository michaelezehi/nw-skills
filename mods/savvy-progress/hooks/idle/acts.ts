// The idle show's programme: what the crab can get up to while nobody works.
import { board } from './board'
import { campfire, dance, fish, kite, nap, paint, stack } from './acts-calm'
import { drums, garden, pizza, snowman } from './acts-craft'
import { hoops, juggle, lift, run, skate } from './acts-sport'
import { bubbles, magic, rocket, stargaze } from './acts-wonder'
import type { Word } from '../scene/pixels'
import type { PlaceName } from './places'
import type { Plate, Spot, Stage } from './rig'

type Dice = { seed: number }

export type Act = {
  name: string
  /** What the line under the picture calls it. */
  title: string
  frames: number
  places: readonly PlaceName[]
  /** One of each is said: as it begins, half way, and once it is clear how it went. */
  start: readonly string[]
  middle: readonly string[]
  end: (s: Dice) => readonly string[]
  /** How far the land has gone by, for an act that travels. */
  far?: (s: Stage) => number
  /** Draws one frame. Answers where the crab's head is, for what it says, any score, and other words. */
  draw: (s: Stage) => { head: Spot; plates?: Plate[]; words?: Word[] }
}

export const ACTS: readonly Act[] = [juggle, run, fish, campfire, dance, lift, hoops, kite, skate, paint, stack, stargaze, rocket, bubbles, magic, garden, snowman, drums, pizza]
export const NAP = nap
/** Comes round between the others whenever there is something to put on it. */
export const BOARD = board
