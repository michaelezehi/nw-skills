// The square's crab, seven pixels by four, and all it carries, bumps into and is paid with.
import { mix } from '../cells'
import { glow, line } from '../idle/rig'
import type { Pose, Spot, Stage } from '../idle/rig'
import type { Inks } from '../scene/pixels'

import { BLOCK_GAP, blockTop, groundOf, swell } from './lands'
import type { ViewName } from './lands'

const SHELL = 0xe08763
const INK = 0x1b1014
const EDGE = 0x2a1720
const FRIENDS = [0x5fd0ff, 0x9be564, 0xb48cff]
const TALL = 4

/** What it wears: rows of art over its head, or on it from `sink` down. */
const HATS: Partial<Record<NonNullable<Pose['hat']>, { art: readonly string[]; inks: Inks; sink: number }>> = {
  band: { art: ['rrrrr'], inks: { r: 0xff4d6d }, sink: 1 },
  cap: { art: ['.bbb..', '.bbbww'], inks: { b: 0x3f7ae0, w: 0xdfe8ff }, sink: 0 },
  helmet: { art: ['.yyy.', 'ooooo'], inks: { y: 0xffc82e, o: 0xe09a1a }, sink: 0 },
  beret: { art: ['.vvv.', 'vvvv.'], inks: { v: 0x7a4fd0 }, sink: 0 },
  beanie: { art: ['.ggg.', 'wwwww'], inks: { g: 0x2fa37c, w: 0xf3f6ff }, sink: 0 },
  shades: { art: ['kkkkk'], inks: { k: 0x14101f }, sink: 2 },
  night: { art: ['wbb..', '.bbbb'], inks: { b: 0x6f8df0, w: 0xf3f6ff }, sink: 0 },
}

/** Poses are given in the big crab's pixels; its claws reach about half as far here. */
const near = (n: number | undefined): number => Math.round((n ?? 0) * 0.6)

/** The small crab with its feet at `foot`. Answers the middle of the top of its head. */
export function smallCrab(s: Stage, at: number, foot: number, pose: Pose = {}): Spot {
  const { p } = s
  const x = Math.round(at)
  const base = Math.round(foot - (pose.hop ?? 0))
  const top = base - (pose.isSat ? TALL - 1 : TALL) + Math.max(-1, Math.min(1, Math.round(pose.squash ?? 0)))
  const shell = pose.skin ?? SHELL
  const dark = mix(shell, INK, 0.3)
  const claws = [
    { x: x - 3 + near(pose.left?.x), y: top + 1 + near(pose.left?.y) },
    { x: x + 3 + near(pose.right?.x), y: top + 1 + near(pose.right?.y) },
  ]
  // A thin shade round it, so it stands out from any land.
  for (let j = -1; j < base - top; j++) for (let i = -3; i <= 3; i++) if (Math.abs(i) < 3 || j >= 0) p.tint(x + i, top + j, EDGE, 0.62)
  for (const c of claws) for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) p.tint(c.x + i, c.y + j, EDGE, 0.62)
  const step = pose.step === undefined ? null : Math.floor(pose.step) % 2
  for (let i = 0; i < 3; i++) if (step === null || i % 2 === step || base - top <= 3) p.rect(x - 2 + i * 2, top + 3, 1, base - top - 3, dark)
  p.rect(x - 2, top, 5, 3, shell)
  p.rect(x - 2, top, 5, 1, mix(shell, 0xffffff, 0.28))
  for (const c of claws) p.set(c.x, c.y, mix(shell, 0xffffff, 0.12))
  const blink = s.tick % 31 < 1
  if (pose.eyes === 'shut' || blink) for (const i of [-1, 1]) p.set(x + i, top + 1, dark)
  else for (const i of [-1, 1]) p.rect(x + i, top + 1, 1, pose.eyes === 'wide' ? 2 : 1, INK)
  const hat = pose.hat && HATS[pose.hat]
  if (hat) hat.art.forEach((row, j) => [...row].forEach((ch, i) => hat.inks[ch] !== undefined && p.set(x - 2 + i, top + j + hat.sink - (hat.sink ? 1 : hat.art.length), hat.inks[ch]!)))
  return { x, y: top }
}

type Walk = { s: Stage; x: number; far: number; hop: number; look?: Pose }

/** Draws the small crab at its work and answers the top of its head. */
export function performSmall(view: ViewName, { s, x, far, hop, look }: Walk): Spot {
  const { p, tick } = s
  const g = groundOf(p.h)
  const step = tick / 3
  const walk: Pose = { step, hop, ...look }
  switch (view) {
    case 'think': {
      const at = (((x + far) % BLOCK_GAP) + BLOCK_GAP) % BLOCK_GAP
      const from = at > BLOCK_GAP / 2 ? at - BLOCK_GAP : at
      const reach = Math.max(1, g - TALL - (blockTop(p.h) + 5))
      const up = Math.max(hop, reach - Math.abs(from) * 0.7, 0)
      const isLit = from >= 0 && from < 7
      const head = smallCrab(s, x, g, { step: up > 0 ? undefined : step, hop: up, eyes: isLit ? 'wide' : 'open', left: { x: 0, y: isLit ? -2 : 0 }, right: { x: 0, y: isLit ? -2 : 0 }, ...look })
      return head
    }
    case 'read': {
      const head = smallCrab(s, x, g, walk)
      p.rect(x + 2, head.y + 1, 5, 3, 0x5a3420)
      p.rect(x + 3, head.y + 1, 4, 2, 0xfdf6e8)
      p.set(x + 4 + (tick % 12 < 3 ? 1 : 0), head.y + 1, 0x8a94b8)
      return head
    }
    case 'search': {
      glow(p, x + 3, g - 3, 9, 0xffe2a0, 0.34)
      const lens = { x: x + 5, y: g - hop - 5 + Math.round(Math.sin(tick / 7)) }
      const head = smallCrab(s, x, g, { ...walk, right: { x: 0, y: -2 } })
      p.rect(lens.x - 1, lens.y - 1, 3, 3, 0xf3f6ff)
      p.set(lens.x, lens.y, 0x6fc8dc)
      p.set(lens.x - 1, lens.y + 2, 0x8a5a3c)
      return head
    }
    case 'web': {
      const ride = Math.round(swell(x, far, tick))
      const foot = g - 1 + ride
      const head = smallCrab(s, x, foot, { hop, left: { x: 0, y: -2 }, right: { x: 0, y: 1 }, hat: 'shades', ...look })
      p.rect(x - 4, foot, 9, 1, 0xffd23d)
      p.set(x + 5, foot - 1, 0xffd23d)
      for (let i = 0; i < 4; i++) p.set(x - 5 - ((tick * 2 + i * 3) % 6), foot + 1 - ((tick + i * 3) % 3), 0xffffff)
      return head
    }
    case 'build': {
      const isDown = tick % 10 >= 7
      const head = smallCrab(s, x, g, { ...walk, right: { x: 0, y: isDown ? 1 : -3 }, hat: 'helmet' })
      const y = head.y + (isDown ? 1 : -1)
      p.set(x + 4, y, 0xb98a5a)
      p.rect(x + 5, y - 1, 2, isDown ? 3 : 2, 0xc9d1de)
      if (isDown) for (const [i, j] of [[8, -1], [8, 2]] as const) p.set(x + i, head.y + j, 0xfff3b0)
      return head
    }
    case 'command': {
      const isUp = tick % 6 < 3
      const head = smallCrab(s, x, g, { step: tick / 1.6, hop: hop + (tick % 4 < 2 ? 1 : 0), left: { x: 0, y: isUp ? -1 : 1 }, right: { x: 0, y: isUp ? 1 : -1 }, hat: 'band', ...look })
      for (let i = 0; i < 2; i++) p.rect(x - 6 - ((tick * 2 + i * 4) % 5), g - 2 - i * 2, 2, 1, 0x7cc6cf)
      return head
    }
    case 'test': {
      const head = smallCrab(s, x, g, { ...walk, right: { x: 0, y: -2 } })
      const y = head.y + (tick % 4 < 2 ? 0 : -1)
      p.set(x + 5, y - 2, 0xf4ffff)
      p.rect(x + 4, y - 1, 3, 2, 0xff6fb5)
      const up = tick % 20
      if (up > 3) for (const [i, j] of [[0, 1], [1, 2], [2, 1], [3, 0]] as const) p.set(x + 6 + i * 0.99, y - 2 - up * 0.35 + j, 0x1f9d57)
      return head
    }
    case 'ship': {
      const y = Math.round(g - 2 + Math.sin(tick / 7) * 1.2)
      const flame = 2 + (tick % 3)
      p.rect(x - 5 - flame, y, flame, 1, 0xff7a2d)
      p.set(x - 6, y, 0xffe27a)
      p.rect(x - 5, y - 1, 10, 3, 0xe8ecf6)
      p.rect(x - 5, y + 1, 10, 1, 0xa3abc4)
      p.rect(x + 5, y - 1, 1, 3, 0xff6b6b)
      p.set(x + 6, y, 0xff6b6b)
      for (const j of [-2, 2]) p.rect(x - 5, y + j, 2, 1, 0xff6b6b)
      return smallCrab(s, x, y - 1, { isSat: true, hop, ...look })
    }
    case 'crew': {
      FRIENDS.forEach((skin, i) => {
        const at = x - 8 * (i + 1)
        if (at > -4) smallCrab({ ...s, tick: tick + i * 9 }, at, g, { step: step + i + 1, skin, hop: tick % 16 === i * 4 ? 1 : 0 })
      })
      const head = smallCrab(s, x, g, { ...walk, right: { x: 0, y: -3 } })
      p.rect(x + 4, head.y - 5, 1, 6, 0xe8ecf6)
      for (let i = 0; i < 4; i++) p.rect(x + 5 + i, head.y - 5 + (Math.sin(tick / 2 + i) > 0.3 ? 1 : 0), 1, 2, 0xff6b6b)
      return head
    }
    case 'write': {
      const head = smallCrab(s, x, g, { ...walk, right: { x: 0, y: tick % 6 < 3 ? -1 : 0 }, hat: 'beret' })
      line(p, { x: x + 4, y: head.y }, { x: x + 5, y: head.y - 2 }, 0xffffff)
      const t = tick % 30
      const [px, py] = [Math.round(x + 5 + t * 0.9), Math.round(g - 6 - t * 0.12 + Math.sin(t / 5))]
      p.rect(px, py, 4, 1, 0xffffff)
      p.rect(px + 1, py + 1, 2, 1, 0xd9dcf0)
      return head
    }
    case 'town': {
      const head = smallCrab(s, x, g, { ...walk, right: { x: 0, y: 1 }, hat: 'cap' })
      p.rect(x + 3, head.y, 4, 3, 0xd9a46a)
      p.rect(x + 3, head.y, 4, 1, 0xf0c48c)
      p.rect(x + 5, head.y, 1, 3, 0xff6b6b)
      return head
    }
    case 'castle':
      return smallCrab(s, x, g, walk)
  }
}

export const SMALL_BUG = { walks: [['.rkr.', 'rwkwr', 'k.k.k'], ['.rkr.', 'rwkwr', '.k.k.']], flat: ['rrkrr'] } as const
export const SMALL_COIN = [['.o.', 'oyo', 'oyo', '.o.'], ['.o.', '.y.', '.y.', '.o.']] as const
