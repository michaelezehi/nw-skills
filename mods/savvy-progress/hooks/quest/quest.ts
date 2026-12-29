// Runs the quest: which land the crab is in, the next one coming in from the right, a coin for each
// finished call, a bug to stomp on for each that failed, and the castle once the turn is answered.
// As a square it is a window on a wider land that goes along with the crab; as a strip it is all of it.
import { Pixels } from '../scene/pixels'
import type { Word } from '../scene/pixels'
import { clamp, crab, ease } from '../idle/rig'
import type { Pose, Stage } from '../idle/rig'

import { drawCastle, drawFireworks, drawHall, drawPole, finishAt, finishFrames, planOf } from './castle'
import { BUG_FLAT, BUG_NEAR, BUG_PACE, arc, drawBug, drawCoin, perform } from './crab'
import type { Bug } from './crab'
import { VIEWS, groundOf } from './lands'
import type { ViewName } from './lands'
import { SQUARE, bodyOf, homeOf } from './shape'
import type { Shape } from './shape'
import { performSmall, smallCrab } from './small'

export type End = { isStopped: boolean; /** What the strip says under "All done". */ line?: string }

export type Now = {
  /** The land the work calls for, or none while that cannot be told. */
  view: ViewName | null
  coins: number
  failed: number
  end: End | null
}

export type Quest = {
  seed: number
  tick: number
  far: number
  view: ViewName
  /** The land being left, and where on the picture the new one begins. */
  from: ViewName | null
  edge: number
  want: ViewName
  /** Frames since this land filled the picture. */
  held: number
  coins: number
  failed: number
  /** Coins in the air, by age, and those still to come. */
  pops: number[]
  owed: number
  bug: Bug | null
  bugs: number
  jump: { t: number; long: number; high: number } | null
  x: number | null
  /** Where the castle's land begins, while any of it shows. */
  gate: number | null
  end: (End & { t: number }) | null
}

/** How far into the square the crab stands: more to see ahead of it than behind. */
const BEHIND = 6
/** Frames the crab is up in front of the castle before it dozes off. */
const UP_FRAMES = 260

/** Frames a land is kept before the work may change it. */
export const HOLD = 22
const MOST_OWED = 6
const STOP_FRAMES = 14
/** Pixels a frame when it goes to another place on the picture. */
const STRIDE = 1.6

/** Where the castle's land comes to rest, at the far end of the picture. */
const gateOf = (shape: Shape): number => shape.w - planOf(shape).wide
/** Where the crab takes off for the pole. */
const startOf = (shape: Shape): number => gateOf(shape) + planOf(shape).pole - bodyOf(shape).runUp

export const newQuest = (seed: number, view: ViewName = 'think'): Quest => ({
  seed, tick: 0, far: Math.floor(seed % 997), view, from: null, edge: 0, want: view, held: HOLD, coins: 0, failed: 0, pops: [], owed: 0, bug: null, bugs: 0, jump: null, x: null, gate: null, end: null,
})

/** A quest whose turn is over: the crab is out in front of its castle, or sits where it was stopped. */
export function restingQuest(seed: number, end: End, shape: Shape = SQUARE): Quest {
  const q = newQuest(seed, end.isStopped ? 'think' : 'castle')
  return Object.assign(q, { gate: end.isStopped ? null : gateOf(shape), x: end.isStopped ? homeOf(shape) : startOf(shape), end: { ...end, t: end.isStopped ? STOP_FRAMES : finishFrames(shape) } })
}

/** The picture has another shape now: what is under way goes on from where it would stand there. */
export function reshape(q: Quest, was: Shape, shape: Shape): void {
  const isHome = q.view === 'castle'
  // A crab that waits goes on waiting, however long the way home is in this shape.
  if (q.end && !q.end.isStopped && isSettled(q, was)) q.end.t += finishFrames(shape) - finishFrames(was)
  Object.assign(q, { from: null, x: isHome ? startOf(shape) : null, bug: null, gate: isHome ? gateOf(shape) : null })
}

function cross(q: Quest, shape: Shape): void {
  Object.assign(q, { from: q.view, view: q.want, edge: shape.w, held: 0 })
  // Its land rolls over the whole picture, and the castle comes to rest at the far end.
  if (q.want === 'castle') q.gate = shape.w + gateOf(shape)
}

/** The turn's story is told: what is left is the crab passing the time. */
export function isSettled(q: Quest, shape: Shape = SQUARE): boolean {
  if (!q.end) return false
  return q.end.t >= (q.end.isStopped ? STOP_FRAMES : finishFrames(shape))
}

/** One frame on. */
export function stepQuest(q: Quest, now: Now, shape: Shape = SQUARE): void {
  const { w, h } = shape
  const plan = planOf(shape)
  q.tick++
  if (now.end && !q.end) {
    Object.assign(q, { end: { ...now.end, t: 0 }, bugs: 0, owed: 0 })
    if (!now.end.isStopped) q.want = 'castle'
  } else if (!now.end && q.end) {
    // Work again: out of the castle, where the door is, and on.
    if (q.gate !== null && q.end.t > 0) q.x = Math.round(q.gate + plan.door)
    Object.assign(q, { end: null, coins: 0, failed: 0, pops: [] })
    if (q.view === 'castle') q.want = now.view ?? 'think'
  }
  if (!q.end && now.view) q.want = now.view
  if (now.coins > q.coins && !q.end) q.owed = Math.min(MOST_OWED, q.owed + now.coins - q.coins)
  if (now.failed > q.failed && !q.end) q.bugs = Math.min(3, q.bugs + now.failed - q.failed)
  q.coins = now.end ? q.coins : now.coins
  q.failed = now.end ? q.failed : now.failed

  const isStopped = q.end?.isStopped === true
  if (q.from === null) {
    q.held++
    if (q.want !== q.view && !isStopped && (q.held >= HOLD || q.want === 'castle' || q.view === 'castle')) cross(q, shape)
  }
  const isCrossing = q.from !== null
  let pace = isStopped || (q.view === 'castle' && !isCrossing) ? 0 : isCrossing ? Math.max(3, w / 26) : VIEWS[q.view].pace
  if (q.view === 'castle' && isCrossing) pace = Math.min(pace, q.edge)
  q.far += pace
  if (q.from !== null) q.edge -= pace
  if (q.gate !== null) q.gate -= pace
  if (q.view !== 'castle' && q.gate !== null && q.gate < -plan.wide) q.gate = null
  if (q.from !== null && q.edge <= 0) Object.assign(q, { from: null, held: 0 })

  // The crab keeps its place on the picture, and walks to another when it has to.
  const isHere = q.view === 'castle' && q.from === null
  const goal = isHere ? startOf(shape) : homeOf(shape)
  q.x = q.x === null ? goal : Math.abs(goal - q.x) <= STRIDE ? goal : q.x + Math.sign(goal - q.x) * STRIDE
  if (q.end && (isStopped || (isHere && q.x === goal))) q.end.t++

  q.pops = q.pops.map(age => age + 1).filter(age => age < 9)
  if (q.owed > 0 && q.tick % 4 === 0) {
    q.owed--
    q.pops.push(0)
    q.jump ??= { t: 0, long: 6, high: 2 }
  }
  if (q.jump && ++q.jump.t > q.jump.long) q.jump = null
  if (!q.bug && q.bugs > 0 && !isCrossing && !q.end) {
    q.bugs--
    q.bug = { x: w + 4, flat: null }
  }
  if (q.bug) {
    if (q.bug.flat !== null) q.bug = q.bug.flat >= BUG_FLAT ? null : { x: q.bug.x - pace, flat: q.bug.flat + 1 }
    else {
      q.bug.x -= BUG_PACE + pace
      const near = q.bug.x - q.x
      if (near <= (shape.isWide ? BUG_NEAR.big : BUG_NEAR.small) * (1 + pace / BUG_PACE) && (q.jump?.high ?? 0) < 4) q.jump = { t: 0, long: 13, high: Math.max(4, Math.min(8, groundOf(h) - 8)) }
      if (near <= 1) {
        q.bug.flat = 0
        q.jump = { t: 0, long: 7, high: 3 }
      }
    }
  }
}

/** What the crab does while it waits: breathes, waves, hops, and in time it dozes off. */
function restPose(t: number, isSat: boolean): Pose {
  // Sat down it has no legs left to sink into, so it rises instead.
  if (t > UP_FRAMES) return { isSat: true, eyes: 'shut', hat: 'night', squash: t % 24 < 12 ? 0 : -1 }
  const at = t % 88
  if (at >= 20 && at < 38) return { isSat, left: { x: 0, y: at % 6 < 3 ? -4 : -3 } }
  if (at >= 58 && at < 65) return { hop: arc(at - 58, 6, 3), left: { x: 0, y: -2 }, right: { x: 0, y: -2 }, eyes: 'wide' }
  return { isSat, squash: at % 16 < 11 ? 0 : isSat ? -1 : 1 }
}

const Z = ['zzzz', '..z.', '.z..', 'zzzz']
const SMALL_Z = ['zz.', '.z.', '.zz']

/** The z's of a crab asleep. */
function drawSleep(p: Pixels, x: number, y: number, t: number, isWide: boolean): void {
  if (t <= UP_FRAMES) return
  const up = t % 20
  if (!isWide) return p.sprite(SMALL_Z, { z: 0xffffff }, Math.round(x + 5 + up / 8), Math.round(y - 1 - up / 6))
  const [zx, zy] = [Math.round(x + 5 + up / 6), Math.round(y - 1 - up / 5)]
  p.sprite(Z, { z: 0xffffff }, zx + 2, zy + 1)
}

/** Frames after the party at which the crab is out of the door, and how fast it strolls in the strip. */
const OUT = 6
const STROLL = 0.8

/** The land and all in it, and the column the square starts at. */
function drawLand(q: Quest, shape: Shape): { p: Pixels; from: number } {
  const { w, h, isWide } = shape
  const [one, act] = isWide ? [crab, perform] : [smallCrab, performSmall]
  const p = new Pixels(w, h)
  const home = Math.round(q.x ?? homeOf(shape))
  const look = { far: q.far, tick: q.tick, seed: q.seed, x: home }
  VIEWS[q.view].paint(p, look)
  const edge = Math.round(q.edge)
  if (q.from && edge > 0) {
    const old = new Pixels(w, h)
    VIEWS[q.from].paint(old, look)
    for (let y = 0; y < h; y++) for (let x = 0; x < Math.min(w, edge); x++) p.px[y * w + x] = old.px[y * w + x]!
    // A checkered post where one land ends and the next begins.
    for (let y = 0; y < groundOf(h); y++) p.rect(edge - 1, y, 2, 1, y % 4 < 2 ? 0xffffff : 0x1b1014)
  }
  const g = groundOf(h)
  const s: Stage = { p, w, h, u: 1, ground: g, place: 'room', t: q.tick, tick: q.tick, frames: 1, seed: q.seed }
  if (q.end?.isStopped) {
    const rest = q.end.t - STOP_FRAMES
    const head = one(s, home, g, rest < 0 ? { isSat: true, eyes: 'shut' } : restPose(rest, true))
    drawSleep(p, head.x, head.y, rest, isWide)
    return { p, from: home - BEHIND }
  }
  const plan = planOf(shape)
  const gate = q.gate === null ? null : Math.round(q.gate)
  const finish = gate !== null && q.end && q.end.t > 0 ? finishAt(q.end.t, shape, gate) : null
  const rest = q.end ? q.end.t - finishFrames(shape) : -1
  if (gate !== null) {
    drawHall(p, plan, gate)
    drawPole(p, gate + plan.pole, finish?.slid ?? (q.end ? 0 : 1), q.tick, isWide)
  }
  const hop = q.jump ? arc(q.jump.t, q.jump.long, q.jump.high) : 0
  let head = { x: home, y: 0 }
  let from = home - BEHIND
  if (finish) {
    if (finish.shut < 1) act('castle', { s, x: Math.round(finish.x), far: q.far, hop: finish.hop, look: finish.pose })
    // The castle is shown square on once the crab is in it.
    const door = gate! + plan.door
    from = finish.x - BEHIND + (door - shape.columns / 2 - (finish.x - BEHIND)) * finish.shut
  } else head = act(q.from && edge > home ? q.from : q.view, { s, x: home, far: q.far, hop })
  // The party over, the door opens again and the crab comes out to wait in front of it.
  if (gate !== null) drawCastle(s, plan, gate, finish ? { ...finish, shut: rest < 0 ? finish.shut : 1 - ease(rest, 0, OUT) } : { shut: 0, raised: 0, isIn: false })
  if (rest >= OUT) {
    const since = rest - OUT
    const door = gate! + plan.door
    // The strip has room to stand clear of the castle, on this side of the pole.
    const spot = isWide ? Math.max(8, gate! + plan.pole - 11) : door
    const way = Math.ceil((door - spot) / STROLL)
    const at = Math.max(spot, door - Math.max(0, since - 8) * STROLL)
    const pose: Pose = since < 8 ? { hop: arc(since, 8, 3), eyes: 'happy' } : since < 8 + way ? { step: since / 2, look: -1 } : restPose(since - 8 - way, false)
    const out = one(s, at, g, pose)
    drawSleep(p, out.x, out.y, since - 8 - way, isWide)
  }
  if (q.bug) drawBug(s, q.bug, !isWide)
  for (const age of q.pops) drawCoin(s, home, head.y, age, !isWide)
  if (finish && finish.party >= 0 && rest < 0) drawFireworks(p, finish.party, q.seed, isWide ? 0 : from, shape.columns)
  return { p, from }
}

function plateOf(p: Pixels, x: number, text: string, color: number, y = 0): Word {
  p.rect(x - 1, y, text.length + 2, 2, 0x14101f)
  return { x, y, text, color }
}

/** What the strip says: the land and the coins, and in the end how it went. The square leaves that to the words beside it. */
function wordsOf(q: Quest, shape: Shape, p: Pixels): Word[] {
  if (q.end?.isStopped) return [plateOf(p, 2, 'Stopped. Say the word.', 0xffffff)]
  if (q.end && q.gate !== null && q.end.t > 0 && finishAt(q.end.t, shape, q.gate).isIn) {
    return [plateOf(p, 2, 'All done', 0xffe27a), ...(q.end.line ? [plateOf(p, 2, q.end.line, 0xffffff, 2)] : [])]
  }
  const coins = `● ${q.coins}`
  return [plateOf(p, 2, VIEWS[q.from && q.edge > (q.x ?? homeOf(shape)) ? q.from : q.view].title, 0xffffff), plateOf(p, shape.w - coins.length - 2, coins, 0xffd23d)]
}

/** The picture, as cells. */
export function paintQuest(q: Quest, shape: Shape = SQUARE, isPlain = false): string {
  const { p, from } = drawLand(q, shape)
  if (shape.isWide) return p.cells(wordsOf(q, shape, p), isPlain)
  const mini = new Pixels(shape.columns, shape.h)
  const left = clamp(Math.round(from), 0, shape.w - mini.w)
  for (let y = 0; y < mini.h; y++) for (let x = 0; x < mini.w; x++) mini.px[y * mini.w + x] = p.px[y * p.w + left + x]!
  return mini.cells([], isPlain)
}
