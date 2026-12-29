// A person at the controls: what the pad heard, turned into moves and shots.
import { CASTS } from './cast'
import { HOLD, fire, heroX } from './world'
import type { World } from './world'

export type PadInput = {
  /** Totals since the pad was drawn. */
  fires: number
  ups: number
  downs: number
  /** The cell the pointer was last over. */
  x: number
  y: number
  /** The last thing pressed was a key, so shots go straight ahead. */
  isKeys: boolean
  /** Told because the window's focus or the wish for less motion changed, not for a press. */
  isView?: boolean
  isAway?: boolean
  isStill?: boolean
}

/** Frames the clock keeps going for a player when nobody works: about 20 seconds. */
export const PLAY = 180
const NUDGE = 4
const MOST_AT_ONCE = 3

export function isInput(v: unknown): v is PadInput {
  const p = v as PadInput | null
  return typeof p === 'object' && p !== null && [p.fires, p.ups, p.downs, p.x, p.y].every(n => Number.isFinite(n)) && typeof p.isKeys === 'boolean'
}

/** Whether anything was pressed since `last`: a press and a change of view may share one post. */
export const isPress = (now: PadInput, last: PadInput | null): boolean =>
  !now.isView || now.fires > (last?.fires ?? 0) || now.ups > (last?.ups ?? 0) || now.downs > (last?.downs ?? 0)

/** `last` is what the pad said before; a smaller total means it was drawn anew. Answers the shots asked for. */
export function play(w: World, now: PadInput, last: PadInput | null, isOver = false): number {
  const since = (key: 'fires' | 'ups' | 'downs'): number => {
    const n = now[key] - (last?.[key] ?? 0)
    return Math.min(MOST_AT_ONCE, n < 0 ? now[key] : n)
  }
  const [fires, ups, downs] = [since('fires'), since('ups'), since('downs')]
  if (now.isKeys) {
    if (w.hand === 0) w.want = w.y
    w.want += (downs - ups) * NUDGE
    if (ups > 0) w.isJump = true
  } else {
    w.want = now.y * 2 + 1 - CASTS[w.land].muzzle.y
  }
  w.playing = PLAY
  // With the ship gone, a press only asks to start again.
  if (isOver) return fires
  w.hand = HOLD
  for (let i = 0; i < fires; i++) fire(w, now.isKeys || now.x <= heroX(w) + 8 ? null : { x: now.x, y: now.y * 2 + 1 })
  return fires
}
