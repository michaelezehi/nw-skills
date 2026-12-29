// A board the crab carries on with something worth reading: an idea for what to do next, or the
// week's ten busiest areas. week/ says what goes on it.
import { noise } from '../scene/pixels'
import type { Word } from '../scene/pixels'

import type { Act } from './acts'
import { INSET } from './edge'
import { clamp, crab, line, reachTo, rowsOfText } from './rig'
import type { Stage } from './rig'

export type Notes = { ideas: readonly string[]; areas: readonly { project: string; area: string; count: number }[] }
export type Sheet = { title: string; idea: string | null; rows: readonly string[] }

let notes: Notes | null = null

export const setBoard = (now: Notes | null): void => {
  notes = now
}
export const hasBoard = (): boolean => notes !== null && notes.ideas.length + notes.areas.length > 0

/** What is on the board this time: three ideas in four, else the list. */
export function sheetOf(seed: number): Sheet | null {
  if (!notes || !hasBoard()) return null
  const { ideas, areas } = notes
  if (ideas.length > 0 && (areas.length === 0 || noise(seed + 71) < 0.75)) {
    const idea = ideas[Math.floor(noise(seed + 72) * ideas.length)]!
    return { title: 'HAVE YOU THOUGHT OF', idea, rows: [`${idea}?`] }
  }
  return { title: 'TOP 10 THIS WEEK', idea: null, rows: areas.map((a, i) => `${String(i + 1).padStart(2)} ${a.area}, ${a.project}`) }
}

const PLACES = ['room', 'meadow', 'beach', 'snow', 'city', 'hall', 'desert'] as const
const WOOD = 0x8a5a3c
const SLATE = 0x1f3a36
const CHALK = 0xf3fff6

export const board: Act = {
  name: 'board',
  title: 'An idea',
  frames: 320,
  places: PLACES,
  start: [],
  middle: [],
  end: () => [],
  draw(stage) {
    // Words need the room, so the crab is its small self unless the picture is very wide.
    const s: Stage = { ...stage, u: stage.w >= 110 ? stage.u : 1 }
    const { t, u, p, ground, w } = s
    const sheet = sheetOf(s.seed) ?? { title: 'NOTHING YET', idea: null, rows: ['Work a little, then look here.'] }
    const [inX, inY] = [INSET.x * stage.u + 1, INSET.y * stage.u]
    const wide = clamp(w - 2 * inX - 13 * u, 16, 46)
    const most = Math.max(2, Math.floor((ground - 2 * u - inY) / 2) - 2)
    // An idea wraps; a list is cut to what the board holds.
    const lines = (sheet.idea ? rowsOfText(sheet.rows[0]!, wide - 2) : sheet.rows.map(r => r.slice(0, wide - 2))).slice(0, most)
    const row = Math.max(Math.ceil(inY / 2), Math.floor((ground - 2 * u) / 2) - lines.length - 2)
    const [left, top, tall] = [inX, row * 2, (lines.length + 2) * 2]
    for (const x of [left + 3, left + wide - 5]) p.rect(x, top + tall, 2, Math.max(0, ground - top - tall), 0x6b4630)
    p.rect(left - 2, top - 2, wide + 4, tall + 3, 0x2a1720)
    p.rect(left - 1, top - 1, wide + 2, tall + 1, WOOD)
    p.rect(left, top, wide, tall - 1, SLATE)
    p.rect(left + wide - 7, top + tall - 1, 4, 1, CHALK)

    const x = Math.min(w - inX - 5 * u, left + wide + 8 * u)
    const head = { x, y: ground - 8 * u }
    const said = Math.floor((t - 16) * 1.3)
    const total = lines.reduce((n, l) => n + l.length, 0)
    const isWriting = said > 0 && said < total
    const goal = { x: left + wide + u, y: clamp(top + 4 + Math.sin(t / 4) * 2, head.y - 2 * u, ground - 3 * u) }
    crab(s, x, ground, { left: isWriting ? reachTo(s, head, -1, goal) : { x: -u, y: -2 * u }, right: { x: 0, y: t % 90 > 78 ? -3 * u : 0 }, look: -1, hat: 'beret', eyes: said > total + 30 ? 'happy' : 'open', hop: said > total && said < total + 12 ? (s.tick % 4 < 2 ? u : 0) : 0 })
    if (!isWriting) line(p, { x: x - 6 * u, y: head.y + u }, { x: left + wide - 1, y: top + 5 }, 0xd9a46a)

    let shown = Math.max(0, said)
    const words: Word[] = [{ x: left + 1, y: top, text: sheet.title.slice(0, wide - 2), color: 0xffd86b }]
    lines.forEach((text, i) => {
      words.push({ x: left + 1, y: top + 2 + i * 2, text: text.slice(0, shown), color: CHALK })
      shown = Math.max(0, shown - text.length)
    })
    return { head, words }
  },
}
