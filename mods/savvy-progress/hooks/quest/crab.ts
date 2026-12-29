// What the crab does in each land, and who gets in its way.
import { clawAt, crab, glow, line } from '../idle/rig'
import type { Pose, Spot, Stage } from '../idle/rig'

import { BLOCK_GAP, blockTop, groundOf, swell } from './lands'
import type { ViewName } from './lands'
import { SMALL_BUG, SMALL_COIN } from './small'

const LINE = 0x2a1720
const LENS = ['.www.', 'whccw', 'wcccw', 'wcccw', '.www.']
const FRIENDS = [0x5fd0ff, 0x9be564, 0xb48cff]

/** Up and down again in `long` frames. */
export const arc = (t: number, long: number, high: number): number => (t < 0 || t > long ? 0 : 4 * high * (t / long) * (1 - t / long))

type Walk = { s: Stage; x: number; far: number; hop: number; look?: Pose }

const headAt = (x: number, foot: number, hop: number): Spot => ({ x, y: foot - hop - 8 })

/** Draws the crab at its work and answers the top of its head. */
export function perform(view: ViewName, { s, x, far, hop, look }: Walk): Spot {
  const { p, tick } = s
  const g = groundOf(p.h)
  const step = tick / 3
  switch (view) {
    case 'think': {
      // It jumps so its head meets each block, and has an idea.
      const at = (((x + far) % BLOCK_GAP) + BLOCK_GAP) % BLOCK_GAP
      const from = at > BLOCK_GAP / 2 ? at - BLOCK_GAP : at
      const reach = Math.max(1, g - 8 - (blockTop(p.h) + 6))
      const up = Math.max(hop, reach - Math.abs(from) * 0.8, 0)
      const isLit = from >= 0 && from < 9
      const head = crab(s, x, g, { step: up > 0 ? undefined : step, hop: up, left: { x: 0, y: isLit ? -2 : 0 }, right: { x: 0, y: isLit ? -2 : 0 }, eyes: isLit ? 'wide' : 'open', ...look })
      if (isLit) for (const [i, j] of [[-7, -1], [7, -1], [-6, -4], [6, -4]] as const) p.rect(head.x + i, head.y + j, 1, 1, 0xfff3b0)
      return head
    }
    case 'read': {
      const claw = { x: 1, y: 0 }
      const head = crab(s, x, g, { step, hop, right: claw, ...look })
      const book = { x: x + 5, y: Math.round(head.y + 1) }
      p.rect(book.x - 1, book.y, 9, 5, LINE)
      p.rect(book.x, book.y, 7, 4, 0xfdf6e8)
      p.rect(book.x + 3, book.y, 1, 4, 0xd9b48a)
      const turn = tick % 16
      if (turn < 4) p.rect(book.x + 5 - turn, book.y - 1, 1, 4, 0xffffff)
      for (const i of [0, 4]) for (const j of [1, 3]) p.rect(book.x + i, book.y + j - 1, 2, 1, 0x8a94b8)
      return head
    }
    case 'search': {
      glow(p, x + 5, g - 5, 13, 0xffe2a0, 0.34)
      const reach = { x: 2, y: -1 + Math.round(Math.sin(tick / 7) * 1.4) }
      const head = crab(s, x, g, { step, hop, right: reach, ...look })
      const claw = clawAt(s, headAt(x, g, hop), 1, reach)
      line(p, claw, { x: claw.x + 3, y: claw.y - 2 }, 0x8a5a3c)
      p.sprite(LENS, { w: 0xf3f6ff, c: 0x9fe8f2, h: 0xffffff }, claw.x + 5.5, claw.y - 3.5)
      return head
    }
    case 'web': {
      const ride = Math.round(swell(x, far, tick))
      const foot = g - 2 + ride
      const head = crab(s, x, foot, { hop, left: { x: -1, y: -2 + ride }, right: { x: 1, y: -2 - ride }, hat: 'shades', ...look })
      p.rect(x - 8, foot, 17, 1, 0xffd23d)
      p.rect(x - 7, foot + 1, 15, 1, 0xff6b6b)
      p.set(x + 9, foot - 1, 0xffd23d)
      for (let i = 0; i < 6; i++) p.set(x - 9 - ((tick * 2 + i * 5) % 11), foot + 1 - ((tick + i * 3) % 4), 0xffffff)
      return head
    }
    case 'build': {
      const beat = tick % 10
      const swing = beat < 6 ? -4 + beat * 0.3 : (beat - 6) * 2.4 - 2
      const reach = { x: 1, y: Math.min(3, Math.round(swing)) }
      const head = crab(s, x, g, { step, hop, right: reach, hat: 'helmet', ...look })
      const claw = clawAt(s, headAt(x, g, hop), 1, reach)
      line(p, claw, { x: claw.x + 3, y: claw.y - 2 }, 0xb98a5a)
      p.rect(claw.x + 2, claw.y - 4, 4, 2, 0xc9d1de)
      if (beat >= 8) for (const [i, j] of [[5, 1], [7, -1], [8, 2]] as const) p.set(claw.x + i, claw.y + j, 0xfff3b0)
      return head
    }
    case 'command': {
      const head = crab(s, x, g, { step: tick / 1.6, hop: hop + (tick % 4 < 2 ? 1 : 0), left: { x: 0, y: tick % 6 < 3 ? -1 : 1 }, right: { x: 0, y: tick % 6 < 3 ? 1 : -1 }, hat: 'band', ...look })
      for (let i = 0; i < 3; i++) p.tint(x - 8 - ((tick * 2 + i * 4) % 9), g - 2 - i * 2, 0xffffff, 0.5)
      return head
    }
    case 'test': {
      const reach = { x: 1, y: -2 + (tick % 4 < 2 ? 1 : 0) }
      const head = crab(s, x, g, { step, hop, right: reach, hat: 'shades', ...look })
      const claw = clawAt(s, headAt(x, g, hop), 1, reach)
      p.rect(claw.x + 1, claw.y - 5, 2, 2, 0xf4ffff)
      p.rect(claw.x, claw.y - 3, 4, 3, 0xff6fb5)
      p.rect(claw.x, claw.y - 3, 4, 1, 0xf4ffff)
      // A pass drifts up out of the flask.
      const up = tick % 22
      const at = { x: claw.x + 4 + up * 0.3, y: claw.y - 5 - up * 0.45 }
      if (up > 3) for (const [i, j] of [[0, 1], [1, 2], [2, 1], [3, 0]] as const) p.set(at.x + i, at.y + j, 0x1f9d57)
      return head
    }
    case 'ship': {
      const y = Math.round(g - 2 + Math.sin(tick / 7) * 1.2)
      const flame = 3 + (tick % 3) * 2
      p.rect(x - 9 - flame, y, flame, 2, 0xff7a2d)
      p.rect(x - 9 - Math.floor(flame / 2), y, Math.ceil(flame / 2), 2, 0xffe27a)
      p.rect(x - 9, y - 2, 20, 5, LINE)
      p.rect(x - 8, y - 1, 17, 3, 0xe8ecf6)
      p.rect(x - 8, y + 1, 17, 1, 0xb4bccf)
      p.rect(x + 9, y - 1, 2, 3, 0xff6b6b)
      p.rect(x + 11, y, 1, 1, 0xff6b6b)
      p.rect(x - 9, y - 3, 3, 2, 0xff6b6b)
      p.rect(x - 9, y + 3, 3, 1, 0xff6b6b)
      return crab(s, x, y - 1, { isSat: true, hop, right: { x: 1, y: -1 }, ...look })
    }
    case 'crew': {
      // Behind it, whoever fits on the picture.
      FRIENDS.forEach((skin, i) => {
        const at = x - 13 * (i + 1)
        if (at > 5) crab({ ...s, tick: tick + i * 9 }, at, g, { step: step + i + 1, skin, hop: tick % 16 === i * 4 ? 1 : 0, look: 1 })
      })
      const reach = { x: 0, y: -3 }
      const head = crab(s, x, g, { step, hop, right: reach, hat: 'cap', ...look })
      const claw = clawAt(s, headAt(x, g, hop), 1, reach)
      p.rect(claw.x + 1, claw.y - 6, 1, 7, 0xe8ecf6)
      for (let i = 0; i < 6; i++) p.rect(claw.x + 2 + i, claw.y - 6 + (Math.sin(tick / 2 + i) > 0.3 ? 1 : 0), 1, 3, 0xff6b6b)
      return head
    }
    case 'write': {
      const reach = { x: 1, y: -1 + (tick % 6 < 3 ? 0 : 1) }
      const head = crab(s, x, g, { step, hop, right: reach, left: { x: 0, y: -1 }, hat: 'beret', ...look })
      const claw = clawAt(s, headAt(x, g, hop), 1, reach)
      line(p, claw, { x: claw.x + 3, y: claw.y - 4 }, 0xffffff)
      p.set(claw.x + 4, claw.y - 5, 0xdfe8ff)
      for (let i = 0; i < 2; i++) {
        const t = (tick + i * 21) % 42
        const [px, py] = [Math.round(x + 8 + t * 1.7), Math.round(g - 6 - t * 0.12 + Math.sin(t / 5) * 1.6)]
        p.rect(px, py, 5, 1, 0xffffff)
        p.rect(px + 1, py + 1, 3, 1, 0xd9dcf0)
        p.set(px + 2, py - 1, 0xffffff)
        p.set(px + 5, py, 0xffffff)
      }
      return head
    }
    case 'town': {
      const head = crab(s, x, g, { step, hop, left: { x: 1, y: -1 }, right: { x: -1, y: -1 }, hat: 'cap', ...look })
      p.rect(x + 2, Math.round(head.y + 1), 7, 6, LINE)
      p.rect(x + 3, Math.round(head.y + 2), 5, 4, 0xd9a46a)
      p.rect(x + 5, Math.round(head.y + 2), 1, 4, 0xff6b6b)
      return head
    }
    case 'castle':
      return crab(s, x, g, { step, hop, ...look })
  }
}

const BUG = [['.k...k.', '..kkk..', '.rrkrr.', 'rrwkwrr', '.k.k.k.'], ['.k...k.', '..kkk..', '.rrkrr.', 'rrwkwrr', 'k.k.k..']]
const FLAT = ['.rrkkrr.', 'kkkkkkkk']
const BUG_INKS = { k: 0x1b1014, r: 0xe0344c, w: 0xffffff }

export type Bug = { x: number; /** Frames since it was stomped on. */ flat: number | null }
/** Pixels a frame, how near it comes before the crab jumps, and how long it lies there. */
export const BUG_PACE = 1.6
export const BUG_NEAR = { big: 12, small: 9 }
export const BUG_FLAT = 10

export function drawBug(s: Stage, bug: Bug, isSmall: boolean): void {
  const g = groundOf(s.h)
  const { walks, flat } = isSmall ? SMALL_BUG : { walks: BUG, flat: FLAT }
  const art = walks[(s.tick >> 1) % 2]!
  if (bug.flat === null) return s.p.sprite(art, BUG_INKS, bug.x, g - art.length / 2)
  if (bug.flat < 6) return s.p.sprite(flat, BUG_INKS, bug.x, g - flat.length / 2)
  for (const [i, j] of [[-3, -1], [3, -1], [-1, -3], [2, -3]] as const) s.p.rect(bug.x + i * (bug.flat - 4) * 0.5, g + j * (bug.flat - 4) * 0.4, 1, 1, 0xffffff)
}

const COIN = [['.oo.', 'oyyo', 'oyyo', '.oo.'], ['.o..', '.oy.', '.oy.', '.o..']]

/** A coin on its way up out of the crab's head, `age` frames old. */
export function drawCoin(s: Stage, x: number, top: number, age: number, isSmall: boolean): void {
  s.p.sprite((isSmall ? SMALL_COIN : COIN)[(age >> 1) % 2]!, { o: 0xffb21a, y: 0xfff0a0 }, x, Math.max(2, top - 2 - age))
}
