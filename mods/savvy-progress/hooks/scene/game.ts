// The game a click starts: five lives, foes that shoot back, a big one at the end of each
// level and a heart after it. While the player's hands are off, the crab flies and nothing
// hurts; a player gone for good ends it.
import { CASTS } from './cast'
import type { Pixels, Word } from './pixels'
import { noise } from './pixels'
import { burstOut, heroX } from './world'
import type { World } from './world'

type Thing = { x: number; y: number; dx: number; dy: number }

export type Game = {
  lives: number
  points: number
  best: number
  level: number
  /** Shot down on this level. */
  downed: number
  isBossOut: boolean
  /** Frames nothing can hurt for, after a hit. */
  shield: number
  bolts: Thing[]
  hearts: Thing[]
  /** Frames since the last life went, or null while it goes on. */
  over: number | null
  /** Frames the level's name still shows. */
  banner: number
}

export const LIVES = 5
const PER_LEVEL = 8
const SHIELD = 18
const BANNER = 16
/** Frames before a press can start again, so the last shots do not skip the score. */
const REST = 9
const HEART = ['r.r', 'rrr', '.r.']
const HEARTS = { full: { r: 0xff4d6d }, gone: { r: 0x4a3f55 } } as const
const BOLT = 0xff5a4d

export const newGame = (best: number): Game => ({ lives: LIVES, points: 0, best, level: 1, downed: 0, isBossOut: false, shield: SHIELD, bolts: [], hearts: [], over: null, banner: BANNER })

export const canRestart = (g: Game): boolean => g.over !== null && g.over >= REST

function pace(w: World, g: Game): void {
  w.pace = Math.min(2.2, 1 + (g.level - 1) * 0.15)
  w.crowd = Math.min(6, 2 + g.level)
  w.gap = Math.max(7, 22 - g.level * 2)
}

/** After the world's own step: what hits the player, what they earned. */
export function stepGame(w: World, g: Game): void {
  if (g.banner > 0) g.banner--
  if (g.over !== null) {
    g.over++
    w.isHidden = true
    return
  }
  pace(w, g)
  const isMine = w.hand > 0
  if (g.shield > 0) g.shield--

  for (const isBig of w.downed) {
    if (!isMine) continue
    g.points += isBig ? 50 : 10
    if (!isBig) g.downed++
    if (g.isBossOut && isBig) {
      g.level++
      g.downed = 0
      g.isBossOut = false
      g.banner = BANNER
      g.hearts.push({ x: w.w * 0.8, y: w.h * 0.45, dx: -0.8, dy: 0 })
    } else if (g.downed >= PER_LEVEL && !g.isBossOut) {
      g.isBossOut = true
    }
  }
  // The big one comes until it is shot down: one that got past turns round.
  if (g.isBossOut && w.trouble === 0 && !w.foes.some(f => f.isBig)) w.trouble++

  const cast = CASTS[w.land]
  const x = heroX(w)
  const half = { x: cast.hero[0]![0]!.length / 2 - 2, y: cast.hero[0]!.length / 2 - 1 }
  const touches = (t: { x: number; y: number }, more = 0): boolean => Math.abs(t.x - x) < half.x + more && Math.abs(t.y - w.y) < half.y + more

  if (isMine) {
    w.foes.forEach((f, i) => {
      const every = Math.max(14, 38 - g.level * 3)
      if (f.x < x + 16 || f.x > w.w || (w.tick + i * 11) % every !== 0) return
      const reach = Math.hypot(f.x - x, f.y - w.y) || 1
      const speed = 1.3 + g.level * 0.12
      // Never quite on the mark, so standing still is not always wrong.
      const aim = (noise(w.tick + i) - 0.5) * 8
      g.bolts.push({ x: f.x - 6, y: f.y, dx: ((x - f.x) / reach) * speed, dy: ((w.y + aim - f.y) / reach) * speed })
    })
  }
  const fly = (t: Thing): boolean => {
    t.x += t.dx
    t.y += t.dy
    return t.x > -3 && t.y > -3 && t.y < w.h + 3
  }
  let isHit = false
  g.bolts = g.bolts.filter(b => {
    if (!fly(b)) return false
    if (!touches(b)) return true
    isHit = true
    return false
  })
  g.hearts = g.hearts.filter(h => {
    // It leans towards the player, who only has to be near.
    h.y += Math.sign(w.y - h.y) * 0.35
    if (!fly(h)) return false
    if (!touches(h, 2)) return true
    g.lives = Math.min(LIVES, g.lives + 1)
    return false
  })
  w.foes = w.foes.filter(f => {
    if (!isMine || !touches(f, 2)) return true
    isHit = true
    burstOut(w, f.x, f.y, 18, 1.6)
    return false
  })
  if (isHit && isMine && g.shield === 0) {
    g.lives--
    g.shield = SHIELD
    burstOut(w, x, w.y, 16, 1.4)
    if (g.lives === 0) {
      burstOut(w, x, w.y, 44, 2.6)
      g.over = 0
      g.bolts = []
      g.best = Math.max(g.best, g.points)
    }
  }
  w.isHidden = g.shield > 0 && g.shield % 4 < 2 && g.over === null && g.banner < BANNER - 4
}

/** Lives, points and the big words, over the finished picture. */
export function drawGame(p: Pixels, w: World, g: Game): Word[] {
  for (const b of g.bolts) {
    p.set(b.x, b.y, 0xfff0d0)
    p.set(b.x + 1, b.y, BOLT)
    p.tint(b.x + 2, b.y, BOLT, 0.5)
  }
  for (const h of g.hearts) p.sprite(HEART, HEARTS.full, h.x, h.y, 2)
  for (let i = 0; i < LIVES; i++) p.sprite(HEART, i < g.lives ? HEARTS.full : HEARTS.gone, 3.5 + i * 4, 3.5)

  const words: Word[] = []
  const say = (text: string, y: number, color: number): void => void words.push({ text, x: Math.round((p.w - text.length) / 2), y, color })
  const tally = `${g.points}  lv ${g.level}`
  words.push({ text: tally, x: p.w - tally.length - 1, y: 2, color: 0xffffff })
  if (g.over !== null) {
    const mid = p.h >> 1
    p.rect(Math.round(p.w / 2) - 16, mid - 7, 32, 15, 0x14101f)
    say('GAME OVER', mid - 4, 0xff6b81)
    say(g.points > 0 && g.points === g.best ? `${g.points} points, your best yet` : `${g.points} points, best ${g.best}`, mid, 0xffffff)
    say('space to play again', mid + 4, 0xffe27a)
  } else if (g.banner > 0) {
    p.rect(Math.round(p.w / 2) - 8, (p.h >> 1) - 3, 16, 6, 0x14101f)
    say(`LEVEL ${g.level}`, p.h >> 1, 0xffe27a)
  }
  return words
}
