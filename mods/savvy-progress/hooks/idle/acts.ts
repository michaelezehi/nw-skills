// The idle show's programme: what the crab can get up to while nobody works.
import { campfire, dance, fish, kite, nap, paint, stack } from './acts-calm'
import { hoops, juggle, lift, run, skate } from './acts-sport'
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
  /** Draws one frame. Answers where the crab's head is, for what it says, and any score. */
  draw: (s: Stage) => { head: Spot; plates?: Plate[] }
}

export const ACTS: readonly Act[] = [juggle, run, fish, campfire, dance, lift, hoops, kite, skate, paint, stack]
export const NAP = nap
