// What happens in the scene. A step moves everything one frame; a painting reads it. The hero
// lines up with the nearest foe and fires in threes; a call that failed sends a bigger one.
import type { LandName } from '../../types'

import { CASTS } from './cast'
import { LANDS } from './lands'
import { Pixels, noise } from './pixels'
import type { Word } from './pixels'

type Foe = { x: number; y: number; home: number; kind: number; life: number; flash: number; scale: number }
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
}

const HERO_X = 0.2
const SPEED = 0.9
const SHOT_SPEED = 3.4
const WIPE = 14
/** Frames between foes: about 5 to 12 seconds. */
const GAP = [48, 60] as const
const FIRE = [0xffffff, 0xffe27a, 0xff9a3d, 0xff5d5d]
const MOST_SPARKS = 90

export function newWorld(w: number, h: number, land: LandName): World {
  return { w, h, land, from: null, wipe: 0, tick: 0, far: 0, y: h * 0.5, foes: [], shots: [], sparks: [], pew: [], burst: 0, reload: 0, nextFoe: 20, trouble: 0, score: 0 }
}

export function moveTo(world: World, land: LandName): void {
  if (world.land === land) return
  Object.assign(world, { from: world.land, land, wipe: WIPE, foes: [], shots: [], pew: [], burst: 0 })
}

/** Nothing left to finish: the picture can hold still here. */
export const isCalm = (w: World): boolean => w.foes.length + w.shots.length + w.sparks.length + w.pew.length + w.wipe === 0

const heroX = (w: World): number => Math.max(11, Math.round(w.w * HERO_X))

function heroBand(w: World): [number, number] {
  const cast = CASTS[w.land]
  const tall = cast.hero[0]!.length
  // On the ground, the feet are on the grass line.
  if (cast.top === 1) return [Math.round(w.h * 0.85) - tall / 2, Math.round(w.h * 0.85) - tall / 2]
  return [Math.max(tall / 2 + 1, w.h * cast.top), w.h * cast.low]
}

function burstOut(w: World, x: number, y: number, count: number, force: number): void {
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
  w.foes.push({ x: w.w + 8 * scale, y: home, home, kind, life: isBig ? 7 : 3, flash: 0, scale })
}

/** One frame on. `isBusy` false lets what is in the air finish and brings nothing new. */
export function step(w: World, isBusy: boolean): void {
  w.tick++
  w.far += SPEED
  if (w.wipe > 0 && --w.wipe === 0) w.from = null

  if (isBusy && w.foes.length < 2 && w.wipe === 0) {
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
  w.y = top === low ? top : w.y + Math.max(-1, Math.min(1, want - w.y))

  if (w.reload > 0) w.reload--
  if (target && w.reload === 0 && target.x < w.w * 0.84 && (top === low || Math.abs(target.y - w.y - cast.muzzle.y) < 3)) {
    const from = { x: x + cast.muzzle.x, y: w.y + cast.muzzle.y }
    const reach = Math.hypot(target.x - from.x, target.y - from.y) || 1
    w.shots.push({ ...from, dx: ((target.x - from.x) / reach) * SHOT_SPEED, dy: ((target.y - from.y) / reach) * SHOT_SPEED })
    w.pew.push({ x: from.x + w.burst * 4 - 2, y: from.y - 7 - w.burst, text: 'pew', color: cast.pew })
    w.burst = (w.burst + 1) % 3
    w.reload = w.burst === 0 ? 14 : 3
  }

  for (const f of w.foes) {
    f.x -= f.scale === 2 ? 0.45 : 0.6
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

export function paint(w: World): string {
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
  p.sprite(cast.hero[(w.tick >> 1) % cast.hero.length]!, cast.inks, heroX(w), w.y)
  for (const s of w.sparks) p.tint(s.x, s.y, s.color, s.age < 7 ? 1 : 0.5)
  return p.cells(w.pew)
}
