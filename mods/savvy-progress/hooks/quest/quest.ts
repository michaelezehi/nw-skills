// Runs the quest: which land the crab is in, the next one coming in from the right, a coin for each
// finished call, a bug to stomp on for each that failed, and the castle once the turn is answered.
// The land is wider than what is shown: a small square window goes along with the crab.
import { Pixels } from '../scene/pixels'
import { crab, ease } from '../idle/rig'
import type { Pose, Stage } from '../idle/rig'

import { FINISH_FRAMES, RUN_UP, drawCastle, drawFireworks, drawHall, drawPole, finishAt, planOf } from './castle'
import { BUG_FLAT, BUG_NEAR, BUG_PACE, arc, drawBug, drawCoin, perform } from './crab'
import type { Bug } from './crab'
import { VIEWS, groundOf } from './lands'
import type { ViewName } from './lands'

export type End = { isStopped: boolean }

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

/** The land, in pixels: wide enough for the castle and the way to it. */
export const LAND = { w: 44, h: 20 }
/** The window on it in cells, which is a square on screen: a cell is twice as tall as it is wide. */
export const MINI = { columns: 22, rows: LAND.h / 2 }
/** How far into the window the crab stands: more to see ahead of it than behind. */
const BEHIND = 8
/** Frames the crab is up in front of the castle before it dozes off. */
const UP_FRAMES = 260

/** Frames a land is kept before the work may change it. */
export const HOLD = 22
const MOST_OWED = 6
const STOP_FRAMES = 14
/** Pixels a frame when it goes to another place on the picture. */
const STRIDE = 1.6

const HOME = 13
const PLAN = planOf()
const GATE = LAND.w - PLAN.wide
/** Where the crab takes off for the pole. */
const START = GATE + PLAN.pole - RUN_UP

export const newQuest = (seed: number, view: ViewName = 'think'): Quest => ({
  seed, tick: 0, far: Math.floor(seed % 997), view, from: null, edge: 0, want: view, held: HOLD, coins: 0, failed: 0, pops: [], owed: 0, bug: null, bugs: 0, jump: null, x: null, gate: null, end: null,
})

/** A quest whose turn is over: the crab is out in front of its castle, or sits where it was stopped. */
export function restingQuest(seed: number, isStopped: boolean): Quest {
  const q = newQuest(seed, isStopped ? 'think' : 'castle')
  return Object.assign(q, { gate: isStopped ? null : GATE, x: isStopped ? HOME : START, end: { isStopped, t: isStopped ? STOP_FRAMES : FINISH_FRAMES } })
}

function cross(q: Quest): void {
  Object.assign(q, { from: q.view, view: q.want, edge: LAND.w, held: 0 })
  // Its land rolls over the whole picture, and the castle comes to rest at the far end.
  if (q.want === 'castle') q.gate = LAND.w + GATE
}

/** The turn's story is told: what is left is the crab passing the time. */
export function isSettled(q: Quest): boolean {
  if (!q.end) return false
  return q.end.t >= (q.end.isStopped ? STOP_FRAMES : FINISH_FRAMES)
}

/** One frame on. */
export function stepQuest(q: Quest, now: Now): void {
  const { w, h } = LAND
  q.tick++
  if (now.end && !q.end) {
    Object.assign(q, { end: { ...now.end, t: 0 }, bugs: 0, owed: 0 })
    if (!now.end.isStopped) q.want = 'castle'
  } else if (!now.end && q.end) {
    // Work again: out of the castle, where the door is, and on.
    if (q.gate !== null && q.end.t > 0) q.x = Math.round(q.gate + PLAN.door)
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
    if (q.want !== q.view && !isStopped && (q.held >= HOLD || q.want === 'castle' || q.view === 'castle')) cross(q)
  }
  const isCrossing = q.from !== null
  let pace = isStopped || (q.view === 'castle' && !isCrossing) ? 0 : isCrossing ? Math.max(3, w / 26) : VIEWS[q.view].pace
  if (q.view === 'castle' && isCrossing) pace = Math.min(pace, q.edge)
  q.far += pace
  if (q.from !== null) q.edge -= pace
  if (q.gate !== null) q.gate -= pace
  if (q.view !== 'castle' && q.gate !== null && q.gate < -PLAN.wide) q.gate = null
  if (q.from !== null && q.edge <= 0) Object.assign(q, { from: null, held: 0 })

  // The crab keeps its place on the picture, and walks to another when it has to.
  const isHere = q.view === 'castle' && q.from === null
  const goal = isHere ? START : HOME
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
      if (near <= BUG_NEAR * (1 + pace / BUG_PACE) && (q.jump?.high ?? 0) < 4) q.jump = { t: 0, long: 13, high: Math.max(4, Math.min(8, groundOf(h) - 8)) }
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

/** The z's of a crab asleep. */
function drawSleep(p: Pixels, x: number, y: number, t: number): void {
  if (t <= UP_FRAMES) return
  const up = t % 20
  const [zx, zy] = [Math.round(x + 5 + up / 6), Math.round(y - 1 - up / 5)]
  p.sprite(Z, { z: 0xffffff }, zx + 2, zy + 1)
}

/** The land and all in it, and the column the window on it starts at. */
function drawLand(q: Quest): { p: Pixels; from: number } {
  const { w, h } = LAND
  const p = new Pixels(w, h)
  const home = Math.round(q.x ?? HOME)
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
    const head = crab(s, home, g, rest < 0 ? { isSat: true, eyes: 'shut' } : restPose(rest, true))
    drawSleep(p, head.x, head.y, rest)
    return { p, from: home - BEHIND }
  }
  const gate = q.gate === null ? null : Math.round(q.gate)
  const finish = gate !== null && q.end && q.end.t > 0 ? finishAt(q.end.t, h, PLAN, gate) : null
  const rest = q.end ? q.end.t - FINISH_FRAMES : -1
  if (gate !== null) {
    drawHall(p, PLAN, gate)
    drawPole(p, gate + PLAN.pole, finish?.slid ?? (q.end ? 0 : 1), q.tick)
  }
  const hop = q.jump ? arc(q.jump.t, q.jump.long, q.jump.high) : 0
  let head = { x: home, y: 0 }
  let from = home - BEHIND
  if (finish) {
    if (finish.shut < 1) perform('castle', { s, x: Math.round(finish.x), far: q.far, hop: finish.hop, look: finish.pose })
    // The castle is shown square on once the crab is in it.
    const door = gate! + PLAN.door
    from = finish.x - BEHIND + (door - MINI.columns / 2 - (finish.x - BEHIND)) * finish.shut
  } else head = perform(q.from && edge > home ? q.from : q.view, { s, x: home, far: q.far, hop })
  // The party over, the door opens again and the crab comes out to wait in front of it.
  if (gate !== null) drawCastle(s, PLAN, gate, finish ? { ...finish, shut: rest < 0 ? finish.shut : 1 - ease(rest, 0, 6) } : { shut: 0, raised: 0, isIn: false })
  if (rest >= 6) {
    const out = crab(s, gate! + PLAN.door, g, rest < 14 ? { hop: arc(rest - 6, 8, 3), eyes: 'happy' } : restPose(rest - 14, false))
    drawSleep(p, out.x, out.y, rest - 14)
  }
  if (q.bug) drawBug(s, q.bug)
  for (const age of q.pops) drawCoin(s, home, head.y, age)
  if (finish && finish.party >= 0 && rest < 0) drawFireworks(p, finish.party, q.seed, from, MINI.columns)
  return { p, from }
}

/** The window on the land, as cells. */
export function paintQuest(q: Quest, isPlain = false): string {
  const { p, from } = drawLand(q)
  const mini = new Pixels(MINI.columns, LAND.h)
  const left = Math.max(0, Math.min(LAND.w - mini.w, Math.round(from)))
  for (let y = 0; y < mini.h; y++) for (let x = 0; x < mini.w; x++) mini.px[y * mini.w + x] = p.px[y * p.w + left + x]!
  return mini.cells([], isPlain)
}
