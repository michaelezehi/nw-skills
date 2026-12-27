// What happens in the scene. A step moves everything one frame; a painting reads it. The hero
// lines up with the nearest foe and fires in threes; a call that failed sends a bigger one.
import type { LandName } from '../../types'

import { CASTS } from './cast'
import { LANDS } from './lands'
import { Pixels, noise } from './pixels'
import type { Word } from './pixels'

type Foe = { x: number; y: number; home: number; kind: number; life: number; flash: number; scale: number; isBig: boolean }
type Shot = { x: number; y: number; dx: number; dy: number }
type Spark = { x: number; y: number; dx: number; dy: number; age: number; color: number }

export type World = {
  w: number
  h: number
  land: LandName
  /** The place being left, while the new one wipes across it. */
  from: LandName | null
  wipe: number
  tick: number
  far: number
  y: number
  foes: Foe[]
  shots: Shot[]
  sparks: Spark[]
  pew: Word[]
  burst: number
  reload: number
  nextFoe: number
  /** Failed calls still to come on as a foe. */
  trouble: number
  score: number
  /** Frames a person still steers for, and the height they want. */
  hand: number
  want: number
  /** Frames since a person played count down from here; the scene keeps moving meanwhile. */
  playing: number
  isJump: boolean
  /** How high the runner is off the ground, and how fast it rises. */
  hop: number
  rise: number
  /** The foes shot down this frame: whether each was a big one. */
  downed: boolean[]
  /** How fast foes come, how many at once, and the wait between them, while a person plays. */
  pace: number
  crowd: number
  gap: number
  isHidden: boolean
}

/** Frames before the crab takes over again when a person stops: about 9 seconds. */
export const HOLD = 80
const HERO_X = 0.2
const SPEED = 0.9
const SHOT_SPEED = 3.4
const WIPE = 14
/** Frames between foes: about 5 to 12 seconds. */
const GAP = [48, 60] as const
const FIRE = [0xffffff, 0xffe27a, 0xff9a3d, 0xff5d5d]
const MOST_SPARKS = 90
const MOST_SHOTS = 12

export function newWorld(w: number, h: number, land: LandName): World {
  return { w, h, land, from: null, wipe: 0, tick: 0, far: 0, y: h * 0.5, foes: [], shots: [], sparks: [], pew: [], burst: 0, reload: 0, nextFoe: 20, trouble: 0, score: 0, hand: 0, want: h * 0.5, playing: 0, isJump: false, hop: 0, rise: 0, downed: [], pace: 1, crowd: 3, gap: 20, isHidden: false }
}

export function moveTo(world: World, land: LandName): void {
  if (world.land === land) return
  Object.assign(world, { from: world.land, land, wipe: WIPE, foes: [], shots: [], pew: [], burst: 0 })
}

/** Nothing left to finish: the picture can hold still here. */
export const isCalm = (w: World): boolean => w.foes.length + w.shots.length + w.sparks.length + w.pew.length + w.wipe === 0

export const heroX = (w: World): number => Math.max(11, Math.round(w.w * HERO_X))

function heroBand(w: World): [number, number] {
  const cast = CASTS[w.land]
  const tall = cast.hero[0]!.length
  // On the ground, the feet are on the grass line.
  if (cast.top === 1) return [Math.round(w.h * 0.85) - tall / 2, Math.round(w.h * 0.85) - tall / 2]
  return [Math.max(tall / 2 + 1, w.h * cast.top), w.h * cast.low]
}

export function burstOut(w: World, x: number, y: number, count: number, force: number): void {
  for (let i = 0; i < count; i++) {
    const turn = (i / count) * Math.PI * 2 + noise(w.tick + i)
    const push = force * (0.35 + noise(w.tick * 31 + i) * 0.75)
    w.sparks.push({ x, y, dx: Math.cos(turn) * push, dy: Math.sin(turn) * push * 0.8, age: 0, color: FIRE[i % FIRE.length]! })
  }
  if (w.sparks.length > MOST_SPARKS) w.sparks.splice(0, w.sparks.length - MOST_SPARKS)
}

function send(w: World, isBig: boolean): void {
  const kind = Math.floor(noise(w.tick + 17) * CASTS[w.land].foes.length)
  const scale = isBig && w.h >= 26 ? 2 : 1
  const home = w.h * (0.2 + noise(w.tick + 71) * 0.42)
  w.foes.push({ x: w.w + 8 * scale, y: home, home, kind, life: isBig ? 7 : 3, flash: 0, scale, isBig })
}

/** A shot at a place, or straight ahead. */
export function fire(w: World, at: { x: number; y: number } | null): void {
  const cast = CASTS[w.land]
  const from = { x: heroX(w) + cast.muzzle.x, y: w.y + cast.muzzle.y }
  const to = at ?? { x: from.x + 10, y: from.y }
  const reach = Math.hypot(to.x - from.x, to.y - from.y) || 1
  w.shots.push({ ...from, dx: ((to.x - from.x) / reach) * SHOT_SPEED, dy: ((to.y - from.y) / reach) * SHOT_SPEED })
  if (w.shots.length > MOST_SHOTS) w.shots.shift()
  w.pew.push({ x: from.x + w.burst * 4 - 2, y: from.y - 7 - w.burst, text: 'pew', color: cast.pew })
  w.burst = (w.burst + 1) % 3
}

/** One frame on. `isBusy` false lets what is in the air finish and brings nothing new. */
export function step(w: World, isBusy: boolean): void {
  w.tick++
  w.downed = []
  w.far += SPEED
  if (w.wipe > 0 && --w.wipe === 0) w.from = null

  const isPlayed = w.playing > 0
  if (isPlayed) w.playing--
  if (isPlayed && w.nextFoe > w.gap) w.nextFoe = w.gap
  if ((isBusy || isPlayed) && w.foes.length < (isPlayed ? w.crowd : 2) && w.wipe === 0) {
    if (w.trouble > 0) {
      w.trouble--
      send(w, true)
    } else if (--w.nextFoe <= 0) {
      send(w, false)
      w.nextFoe = GAP[0] + Math.floor(noise(w.tick + 5) * GAP[1])
    }
  }

  const cast = CASTS[w.land]
  const x = heroX(w)
  const [top, low] = heroBand(w)
  const target = w.foes.filter(f => f.x > x + 14).sort((a, b) => a.x - b.x)[0]
  // With nobody about it drifts up and down a little.
  const want = Math.min(low, Math.max(top, target ? target.y - cast.muzzle.y : (top + low) / 2 + Math.sin(w.tick / 14) * w.h * 0.07))
  const isHeld = w.hand > 0
  if (isHeld) w.hand--
  if (top === low) {
    // On the ground, up is a jump.
    if (w.isJump && w.hop === 0) w.rise = 2.6
    w.hop = Math.max(0, w.hop + w.rise)
    w.rise = w.hop > 0 ? w.rise - 0.32 : 0
    w.y = top - w.hop
  } else if (isHeld) {
    w.want = Math.min(low, Math.max(top, w.want))
    w.y += Math.max(-3, Math.min(3, w.want - w.y))
  } else {
    w.y += Math.max(-1, Math.min(1, want - w.y))
  }
  w.isJump = false

  if (w.reload > 0) w.reload--
  if (!isHeld && target && w.reload === 0 && target.x < w.w * 0.84 && (top === low || Math.abs(target.y - w.y - cast.muzzle.y) < 3)) {
    fire(w, target)
    w.reload = w.burst === 0 ? 14 : 3
  }

  for (const f of w.foes) {
    f.x -= (f.scale === 2 ? 0.45 : 0.6) * (isPlayed ? w.pace : 1)
    f.y = f.home + Math.sin(w.tick / 7 + f.home) * 2
    if (f.flash > 0) f.flash--
  }
  w.shots = w.shots.filter(s => {
    s.x += s.dx
    s.y += s.dy
    const hit = w.foes.find(f => Math.abs(s.x - f.x) < 6 * f.scale && Math.abs(s.y - f.y) < 4 * f.scale)
    if (!hit) return s.x < w.w + 2 && s.y > -2 && s.y < w.h + 2
    hit.life--
    hit.flash = 2
    burstOut(w, s.x, s.y, 4, 0.9)
    if (hit.life === 0) {
      burstOut(w, hit.x, hit.y, hit.scale === 2 ? 46 : 24, hit.scale === 2 ? 2.6 : 1.8)
      w.score++
      w.downed.push(hit.isBig)
    }
    return false
  })
  w.foes = w.foes.filter(f => f.life > 0 && f.x > -12)
  for (const s of w.sparks) {
    s.x += s.dx
    s.y += s.dy
    s.dx *= 0.88
    s.dy = s.dy * 0.88 + 0.03
    s.age++
  }
  w.sparks = w.sparks.filter(s => s.age < 13)
  for (const word of w.pew) word.y -= 0.6
  w.pew = w.pew.filter(word => word.y > w.y - 13 && word.y > 0).slice(-3)
}

export function paint(w: World, isPlain = false, over?: (p: Pixels) => Word[]): string {
  const p = new Pixels(w.w, w.h)
  LANDS[w.land](p, w.far, w.tick)
  if (w.from && w.wipe > 0) {
    const old = new Pixels(w.w, w.h)
    LANDS[w.from](old, w.far, w.tick)
    // The new place comes in from the right behind a ragged, lit edge.
    const edge = (w.wipe / WIPE) * (w.w + 8) - 4
    for (let y = 0; y < w.h; y++) {
      const at = edge + noise(y >> 1) * 6 - 3
      for (let x = 0; x < w.w && x < at; x++) p.px[y * w.w + x] = old.px[y * w.w + x]!
      p.tint(at, y, 0xffffff, 0.7)
    }
  }
  const cast = CASTS[w.land]
  for (const f of w.foes) {
    const foe = cast.foes[f.kind]!
    p.sprite(foe.frames[(w.tick >> 2) % foe.frames.length]!, foe.inks, f.x, f.y, f.scale, f.flash > 0 ? 0xffffff : undefined)
  }
  for (const s of w.shots) {
    for (let i = 0; i < 4; i++) p.tint(s.x - (s.dx / SHOT_SPEED) * i, s.y - (s.dy / SHOT_SPEED) * i, i === 0 ? 0xffffff : cast.shot, i === 3 ? 0.5 : 1)
  }
  if (!w.isHidden) p.sprite(cast.hero[(w.tick >> 1) % cast.hero.length]!, cast.inks, heroX(w), w.y)
  for (const s of w.sparks) p.tint(s.x, s.y, s.color, s.age < 7 ? 1 : 0.5)
  const words = over?.(p) ?? []
  return p.cells([...w.pew, ...words], isPlain)
}
