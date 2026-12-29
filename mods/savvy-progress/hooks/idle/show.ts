// Runs the idle show: which act is on, how far along it is, the rest after it and the next
// being painted over it. The order, the place, the lines and the ending are all thrown anew each time.
import { Pixels, noise } from '../scene/pixels'
import type { Word } from '../scene/pixels'

import { ACTS, BOARD, NAP } from './acts'
import type { Act } from './acts'
import { hasBoard } from './board'
import { brush, canvasOf, trim } from './edge'
import { drawGuest } from './guests'
import { PLACES, isNightAt } from './places'
import type { PlaceName } from './places'
import { bubble, plate } from './rig'
import type { Plate, Spot, Stage } from './rig'

type Turn = { act: Act; seed: number; place: PlaceName }

export type Show = Turn & {
  /** Frames into the act, held at its end while the crab rests. */
  t: number
  tick: number
  rest: number
  /** The act being painted over, or none when the new one goes on the bare pane. */
  from: (Turn & { t: number }) | null
  wipe: number
  /** Acts still to come before any comes round again. */
  bag: string[]
  /** Acts so far, which tells when the board is due. */
  turns: number
}

export const WIPE = 12
/** Beats the crab stands about between two acts, and how long each kind of beat is. */
export const REST = 16
export const FRAME_MS = 110
export const REST_MS = 380
/** From here the picture is tall and wide enough for the crab at twice the size. */
const BIG = { w: 60, h: 38 }
const LINE_FRAMES = 38

const unitFor = (w: number, h: number): number => (w >= BIG.w && h >= BIG.h ? 2 : 1)

const pick = <T,>(list: readonly T[], n: number): T => list[Math.min(list.length - 1, Math.floor(noise(n) * list.length))]!

function shuffled(seed: number, last?: string): string[] {
  const names = ACTS.map((a, i) => ({ name: a.name, at: noise(seed + i * 37) })).sort((a, b) => a.at - b.at).map(a => a.name)
  // The first of a new round is never the act that just ended.
  return names[0] === last ? [...names.slice(1), names[0]!] : names
}

function turn(act: Act, seed: number): Turn {
  let at = seed
  if (act === NAP) while (!isNightAt(at)) at++
  return { act, seed: at, place: pick(act.places, at * 3 + 1) }
}

const named = (name: string): Act => [...ACTS, BOARD, NAP].find(a => a.name === name) ?? ACTS[0]!

export function newShow(seed: number, name?: string): Show {
  const [first, ...bag] = shuffled(seed)
  const act = named(name ?? first!)
  return { ...turn(act, seed), t: 0, tick: 0, rest: 0, from: null, wipe: WIPE, bag: bag.filter(n => n !== act.name), turns: 0 }
}

/** On to another act: the named one, or the next out of the bag. */
export function cutTo(show: Show, seed: number, name?: string): void {
  const from = { act: show.act, seed: show.seed, place: show.place, t: show.t }
  show.turns++
  // The board is the second thing up, and every third after that.
  const isBoard = !name && hasBoard() && show.turns % 3 === 1 && show.act !== BOARD
  if (!name && !isBoard && show.bag.length === 0) show.bag = shuffled(seed, show.act.name)
  const act = isBoard ? BOARD : named(name ?? show.bag.shift()!)
  show.bag = show.bag.filter(n => n !== act.name)
  Object.assign(show, turn(act, seed), { t: 0, rest: 0, from, wipe: WIPE })
}

export const isResting = (show: Show): boolean => show.t >= show.act.frames && show.wipe === 0
export const isOver = (show: Show): boolean => isResting(show) && show.rest >= REST

/** One beat on. */
export function stepShow(show: Show): void {
  show.tick++
  if (show.wipe > 0 && --show.wipe === 0) show.from = null
  if (show.t < show.act.frames) show.t++
  else show.rest++
}

/** The line being said at this beat and how many frames ago it began. */
export function lineAt(show: Show): { text: string; since: number } | null {
  const { act, seed, t } = show
  const late = t < act.frames ? 0 : show.rest * 3
  const at = t + late
  const half = Math.floor(act.frames * 0.48)
  const end = act.frames - 34
  const lines = [
    { from: 8, list: act.start, n: 101 },
    { from: half, list: act.middle, n: 102 },
    { from: end, list: act.end({ seed }), n: 103 },
  ]
  for (const { from, list, n } of lines) {
    const long = from === end ? 34 + REST * 2 : LINE_FRAMES
    if (list.length > 0 && at >= from && at < from + long) return { text: pick(list, seed * 5 + n), since: at - from }
  }
  return null
}

/** One act's frame, cut to its own ragged canvas, and what is written on top of it. */
function draw(w: number, h: number, on: Turn & { t: number }, tick: number): { s: Stage; head: Spot; plates: Plate[]; words: Word[] } {
  const p = new Pixels(w, h)
  const place = PLACES[on.place]
  const s: Stage = { p, w, h, u: unitFor(w, h), ground: Math.round(h * place.ground), place: on.place, t: on.t, tick, frames: on.act.frames, seed: on.seed }
  place.paint(p, on.act.far?.(s) ?? 0, tick, on.seed)
  if (!on.act.far) drawGuest(s)
  const { head, plates = [], words = [] } = on.act.draw(s)
  trim(p, canvasOf(w, h, s.u, on.seed))
  return { s, head, plates, words }
}

const isUnder = (a: Word, over: readonly Word[]): boolean => over.some(b => Math.abs(a.y - b.y) <= 2 && a.x <= b.x + b.text.length + 2 && b.x <= a.x + a.text.length + 2)

export function paintShow(show: Show, w: number, h: number, isPlain = false): string {
  const { s, head, plates, words: written } = draw(w, h, show, show.tick)
  if (show.wipe > 0) {
    // Nothing is said while the brush is at work.
    brush(s.p, show.from && draw(w, h, show.from, show.tick).s.p, show.wipe / WIPE, s.u, show.seed)
    return s.p.cells([], isPlain)
  }
  const scores = plates.map(of => plate(s, of))
  const said = lineAt(show)
  const words = said ? bubble(s, head, said.text, 1 + Math.floor(said.since * 1.6)) : []
  return s.p.cells([...scores.filter(score => !isUnder(score, words)), ...written, ...words], isPlain)
}
