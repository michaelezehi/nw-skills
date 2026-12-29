// Runs the quest: which land the crab is in, the next one coming in from the right, a coin for each
// finished call, a bug to stomp on for each that failed, and the castle once the turn is answered.
import { Pixels } from '../scene/pixels'
import type { Word } from '../scene/pixels'
import type { Stage } from '../idle/rig'

import { RUN_UP, drawCastle, drawFireworks, drawHall, drawPole, finishAt, planOf } from './castle'
import { BUG_FLAT, BUG_NEAR, BUG_PACE, arc, drawBug, drawCoin, perform } from './crab'
import type { Bug } from './crab'
import { VIEWS, groundOf } from './lands'
import type { ViewName } from './lands'

export type End = { isStopped: boolean; /** What is said under "All done". */ line: string }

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

/** Frames a land is kept before the work may change it. */
export const HOLD = 22
const MOST_OWED = 6
const STOP_FRAMES = 14
/** Pixels a frame when it goes to another place on the picture. */
const STRIDE = 1.6

export const homeOf = (w: number): number => Math.max(13, Math.min(44, Math.round(w * 0.3)))

export const newQuest = (seed: number, view: ViewName = 'think'): Quest => ({
  seed, tick: 0, far: Math.floor(seed % 997), view, from: null, edge: 0, want: view, held: HOLD, coins: 0, failed: 0, pops: [], owed: 0, bug: null, bugs: 0, jump: null, x: null, gate: null, end: null,
})

function cross(q: Quest, w: number): void {
  Object.assign(q, { from: q.view, view: q.want, edge: w, held: 0 })
  // Its land rolls over the whole picture, and the castle comes to rest at the far end.
  if (q.want === 'castle') q.gate = w + restOf(w)
}

const restOf = (w: number): number => w - planOf(w).wide

/** The picture is another width now: what is under way starts again from where it would stand. */
export function resizeQuest(q: Quest, w: number): void {
  Object.assign(q, { from: null, x: null, bug: null, gate: q.view === 'castle' ? restOf(w) : null })
}

/** Nothing more will move until there is work again. */
export function isSettled(q: Quest, w: number, h: number): boolean {
  if (!q.end) return false
  return q.end.isStopped ? q.end.t >= STOP_FRAMES : q.gate !== null && finishAt(q.end.t, h, planOf(w), q.gate).isOver
}

/** One frame on. */
export function stepQuest(q: Quest, w: number, h: number, now: Now): void {
  q.tick++
  const home = homeOf(w)
  if (now.end && !q.end) {
    Object.assign(q, { end: { ...now.end, t: 0 }, bugs: 0, owed: 0 })
    if (!now.end.isStopped) q.want = 'castle'
  } else if (!now.end && q.end) {
    // Work again: out of the castle, where the door is, and on.
    if (q.gate !== null && q.end.t > 0) q.x = Math.round(q.gate + planOf(w).door)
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
    if (q.want !== q.view && !isStopped && (q.held >= HOLD || q.want === 'castle' || q.view === 'castle')) cross(q, w)
  }
  const isCrossing = q.from !== null
  let pace = isStopped || (q.view === 'castle' && !isCrossing) ? 0 : isCrossing ? Math.max(3, w / 26) : VIEWS[q.view].pace
  if (q.view === 'castle' && isCrossing) pace = Math.min(pace, q.edge)
  q.far += pace
  if (q.from !== null) q.edge -= pace
  if (q.gate !== null) q.gate -= pace
  if (q.view !== 'castle' && q.gate !== null && q.gate < -planOf(w).wide) q.gate = null
  if (q.from !== null && q.edge <= 0) Object.assign(q, { from: null, held: 0 })

  // The crab keeps its place on the picture, and walks to another when it has to.
  const isHere = q.view === 'castle' && q.from === null
  const goal = isHere ? restOf(w) + planOf(w).pole - RUN_UP : home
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

function plateOf(p: Pixels, x: number, text: string, color: number, y = 0): Word {
  p.rect(x - 1, y, text.length + 2, 2, 0x14101f)
  return { x, y, text, color }
}

export function paintQuest(q: Quest, w: number, h: number, isPlain = false): string {
  const p = new Pixels(w, h)
  const home = Math.round(q.x ?? homeOf(w))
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
  const s: Stage = { p, w, h, u: 1, ground: groundOf(h), place: 'room', t: q.tick, tick: q.tick, frames: 1, seed: q.seed }
  const plan = planOf(w)
  const gate = q.gate === null ? null : Math.round(q.gate)
  const finish = gate !== null && q.end && !q.end.isStopped && q.end.t > 0 ? finishAt(q.end.t, h, plan, gate) : null
  if (gate !== null) {
    drawHall(p, plan, gate)
    drawPole(p, gate + plan.pole, finish?.slid ?? (q.end ? 0 : 1), q.tick)
  }
  const hop = q.jump ? arc(q.jump.t, q.jump.long, q.jump.high) : 0
  let head = { x: home, y: 0 }
  if (finish) {
    if (finish.shut < 1) perform('castle', { s, x: Math.round(finish.x), far: q.far, hop: finish.hop, look: finish.pose })
  } else if (q.end?.isStopped) head = perform('castle', { s, x: home, far: q.far, hop: 0, look: { isSat: true, step: undefined, eyes: 'shut' } })
  else head = perform(q.from && edge > home ? q.from : q.view, { s, x: home, far: q.far, hop })
  if (gate !== null) drawCastle(s, plan, gate, finish ?? { shut: 0, raised: 0, isIn: false })
  if (q.bug) drawBug(s, q.bug)
  for (const age of q.pops) drawCoin(s, home, head.y, age)
  if (finish && finish.party >= 0) drawFireworks(p, finish.party, q.seed)

  if (q.end?.isStopped) return p.cells([plateOf(p, 2, 'Stopped. Say the word.', 0xffffff)], isPlain)
  if (finish?.isIn) return p.cells([plateOf(p, 2, 'All done', 0xffe27a), plateOf(p, 2, q.end!.line, 0xffffff, 2)], isPlain)
  const coins = `● ${q.coins}`
  return p.cells([plateOf(p, 2, VIEWS[q.from && edge > home ? q.from : q.view].title, 0xffffff), plateOf(p, w - coins.length - 2, coins, 0xffd23d)], isPlain)
}
