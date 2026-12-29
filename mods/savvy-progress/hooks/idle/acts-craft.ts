// Acts that make something: a garden, a snowman, a noise and dinner.
import { mix } from '../cells'

import type { Act } from './acts'
import { bounce, clamp, clawAt, crab, disc, ease, line, roll } from './rig'
import type { Spot, Stage } from './rig'

const LINE = 0x2a1720

type Plant = 'sunflower' | 'cactus' | 'beanstalk'
const plantOf = (s: { seed: number }): Plant => (['sunflower', 'cactus', 'beanstalk'] as const)[Math.floor(roll(s, 17) * 3)]!

export const garden: Act = {
  name: 'garden',
  title: 'Gardening',
  frames: 200,
  places: ['meadow', 'desert', 'beach', 'room'],
  start: ['The packet had no label.', 'Just add water.', 'Grow, please.'],
  middle: ['Did it move?', 'A bit more. For luck.', 'I talk to it. It helps.'],
  end: s => ({ sunflower: ['It is taller than me.', 'Good morning, you.'], cactus: ['Do not hug it.', 'It asked for none of that.'], beanstalk: ['I should not climb that.', 'Oh no. The giant.'] })[plantOf(s)],
  draw(s) {
    const { t, u, p, ground, w } = s
    const kind = plantOf(s)
    const x = Math.round(w * 0.2)
    const pot = Math.round(w * 0.69)
    const grown = ease(t, 52, 150)
    const sway = Math.sin(s.tick / 9) * 0.6 * u
    const soil = ground - 4 * u
    if (kind === 'cactus') {
      const tall = Math.round(grown * 11 * u)
      p.rect(pot - 2 * u, soil - tall, 4 * u, tall, 0x3f9a62)
      p.rect(pot - 2 * u, soil - tall, u, tall, 0x66c98a)
      if (grown > 0.5) for (const side of [-1, 1]) {
        const arm = Math.round((grown - 0.5) * 8 * u)
        p.rect(side < 0 ? pot - 5 * u : pot + 2 * u, soil - 6 * u, 3 * u, 2 * u, 0x3f9a62)
        p.rect(side < 0 ? pot - 5 * u : pot + 3 * u, soil - 6 * u - arm, 2 * u, arm, 0x3f9a62)
      }
      if (grown >= 1) p.rect(pot - u, soil - tall - 2 * u, 2 * u, 2 * u, 0xff6fb5)
    } else {
      const top = kind === 'beanstalk' ? soil + 6 * u : Math.min(14 * u, soil - 5 * u)
      const tall = grown * top
      for (let i = 0; i < tall; i++) {
        const lean = kind === 'beanstalk' ? Math.sin(i / (4 * u)) * 2 * u : (i / Math.max(1, top)) * sway
        p.rect(pot + lean - (kind === 'beanstalk' ? u : 0), soil - i, kind === 'beanstalk' ? 2 * u : Math.max(1, u), 1, i % (3 * u) < u ? 0x5fbf6a : 0x3f9a52)
        if (i > 0 && i % (6 * u) === 0) p.rect(pot + lean + ((i / (6 * u)) % 2 ? u : -4 * u), soil - i, 3 * u, 2 * u, 0x66c98a)
      }
      if (kind === 'sunflower' && grown > 0.55) {
        const r = (grown - 0.55) * 9 * u
        const at = { x: pot + sway, y: soil - tall }
        for (let k = 0; k < 10; k++) disc(p, at.x + Math.cos(k * 0.628) * r, at.y + Math.sin(k * 0.628) * r, Math.max(1, r * 0.35), k % 2 ? 0xffd23d : 0xffb52e)
        disc(p, at.x, at.y, r * 0.75, 0x7a4a2c)
        if (grown >= 1 && u > 1) for (const side of [-1, 1]) p.rect(at.x + side * 2 * u - 1, at.y - u, u, u, LINE)
      }
    }
    p.rect(pot - 5 * u, soil - 1, 10 * u, 2 * u, LINE)
    p.rect(pot - 5 * u + 1, soil, 10 * u - 2, 2 * u - 2, 0xd97a4a)
    p.rect(pot - 4 * u, soil + 2 * u - 1, 8 * u, 2 * u + 1, 0xc2623a)

    const isPouring = t > 22 && t < 146 && t % 54 > 16
    const reach: Spot = isPouring ? { x: 5 * u, y: -4 * u } : { x: 2 * u, y: 0 }
    const step = ease(t, 0, 20)
    const at = x - (1 - step) * 6 * u + 3 * u
    const isBig = t > 150
    const head = crab(s, at, ground, { right: isBig ? { x: u, y: -4 * u } : reach, left: isBig ? { x: -u, y: -4 * u } : undefined, step: t < 20 ? t / 2 : undefined, look: 1, hat: 'cap', eyes: isBig ? (kind === 'beanstalk' ? 'wide' : 'happy') : 'open' })
    if (!isBig) {
      const claw = clawAt(s, head, 1, reach)
      p.rect(claw.x, claw.y - 3 * u, 5 * u, 4 * u, LINE)
      p.rect(claw.x + 1, claw.y - 3 * u + 1, 5 * u - 2, 4 * u - 2, 0x5fa8e8)
      line(p, { x: claw.x + 5 * u, y: claw.y }, { x: claw.x + 8 * u, y: claw.y - (isPouring ? 0 : 2 * u) }, 0x5fa8e8, u)
      if (isPouring) for (let i = 0; i < 9; i++) p.rect(claw.x + (8 + (i % 3)) * u + ((s.tick + i) % 2), claw.y + ((s.tick * 2 + i * 5) % Math.max(2, soil - claw.y)), 1, u, 0x9fe0ff)
    }
    return { head: isBig ? { x: head.x, y: head.y + 10 * u } : head }
  },
}

const isMelted = (s: { seed: number }): boolean => roll(s, 18) < 0.4

export const snowman: Act = {
  name: 'snowman',
  title: 'Making a friend',
  frames: 210,
  places: ['snow'],
  start: ['One big one first.', 'Roll, roll, roll.', 'My claws are cold.'],
  middle: ['And a head. Easy.', 'He needs a nose.', 'Do not look at him yet.'],
  end: s => (isMelted(s) ? ['He was here a minute ago.', 'I miss him already.'] : ['He looks like my boss.', 'I will call him Kevin.', 'He never interrupts.']),
  draw(s) {
    const { t, u, p, ground, w } = s
    const spot = Math.round(w * 0.64)
    // As big as the picture lets it be, hat and all.
    const fit = Math.min(1, (ground - 4 * u) / (22 * u))
    const sizes = [5, 3.6, 2.6].map(r => r * u * fit)
    const each = 46
    const laid = Math.min(3, Math.floor(t / each))
    const f = (t % each) / each
    const melt = isMelted(s) ? ease(t, 164, 194) : 0
    let y = ground
    const tops: number[] = []
    sizes.forEach((r, i) => {
      const flat = r * (1 - melt * 0.78)
      y -= flat * (i === 0 ? 0.95 : 0.8)
      tops.push(y)
      if (i < laid) for (let j = -Math.ceil(flat); j <= flat; j++) {
        const half = Math.sqrt(Math.max(0, 1 - (j / flat) ** 2)) * r * (1 + melt * 0.7)
        p.rect(spot - half - 1, y + j, half * 2 + 2, 1, LINE)
        p.rect(spot - half, y + j, half * 2, 1, j > flat * 0.3 ? 0xc3d3ee : 0xffffff)
      }
      y -= flat * 0.8
    })
    const isDressed = t > each * 3 + 6
    if (laid === 3 && melt < 0.5) {
      const face = tops[2]!
      for (const side of [-1, 1]) p.rect(spot + side * u - (side < 0 ? u : 0), face - u, Math.max(1, u - 1), Math.max(1, u - 1), LINE)
      if (isDressed) {
        p.rect(spot - 4 * u, face, 4 * u, u, 0xff8a2d)
        p.rect(spot - 3 * u, face - sizes[2]! - u + 1, 6 * u, u, LINE)
        p.rect(spot - 2 * u - 1, face - sizes[2]! - 3 * u - 1, 4 * u + 2, 2 * u + 2, LINE)
        p.rect(spot - 2 * u, face - sizes[2]! - 3 * u, 4 * u, 2 * u + 1, 0x7d86b0)
        p.rect(spot - 2 * u, face - sizes[2]! - 2 * u, 4 * u, Math.max(1, u - 1), 0xff5d6c)
        for (const k of [0, 1]) p.rect(spot - 1, tops[1]! - u + k * 2 * u, u, u, LINE)
      }
    } else if (melt >= 0.5) {
      p.rect(spot - 3 * u, ground - 3 * u, 6 * u, u, LINE)
      p.rect(spot - 2 * u, ground - 6 * u, 4 * u, 3 * u, 0x7d86b0)
      p.rect(spot + 5 * u, ground - u, 4 * u, u, 0xff8a2d)
    }
    const isRolling = t < each * 3
    const from = w * 0.16
    const at = isRolling ? from + ease(f, 0, 0.8) * (spot - 11 * u - from) : spot - (6 + 6 * fit) * u
    const throwUp = isRolling && f > 0.8 ? ease(f, 0.8, 1) : 0
    if (isRolling) {
      const r = Math.max(u, sizes[laid]! * Math.min(1, 0.35 + f * 0.8))
      const by = ground - r + (tops[laid]! - (ground - r)) * throwUp
      const bx = at + 6 * u + r + (spot - at - 6 * u - r) * throwUp
      disc(p, bx, by, r + 1, LINE)
      disc(p, bx, by, r, 0xffffff)
      for (let k = 0; k < 3; k++) p.set(bx + Math.cos(t / 3 + k * 2.1) * r * 0.6, by + Math.sin(t / 3 + k * 2.1) * r * 0.6, 0xb7c9e8)
    }
    const head = crab(s, at, ground, { step: isRolling && throwUp === 0 ? t / 2 : undefined, right: { x: 2 * u, y: throwUp > 0 ? -5 * u : 0 }, left: !isRolling && !isMelted(s) ? { x: 0, y: -4 * u } : undefined, look: 1, hat: 'beanie', eyes: isRolling ? 'open' : isMelted(s) && t > 176 ? 'wide' : 'happy' })
    return { head: laid === 3 ? { x: head.x, y: head.y + 10 * u } : head }
  },
}

const doesDrop = (s: { seed: number }): boolean => roll(s, 19) < 0.5
const TONES = [0xffd23d, 0xff6fb5, 0x5fe3ff, 0x9dff7a]

function drum(s: Stage, x: number, y: number, wide: number, tall: number, color: number, isHit: boolean): void {
  const { p, u } = s
  p.rect(x - wide - 1, y - 1, wide * 2 + 2, tall + 2, LINE)
  p.rect(x - wide, y, wide * 2, tall, color)
  p.rect(x - wide, y + (isHit ? 1 : 0), wide * 2, u, 0xfdf6e8)
  p.rect(x - wide, y + tall - u, wide * 2, Math.max(1, u - 1), mix(color, 0, 0.35))
}

export const drums: Act = {
  name: 'drums',
  title: 'Drum solo',
  frames: 200,
  places: ['club', 'hall', 'city'],
  start: ['Neighbours are out.', 'A one, a two.', 'This one is slow. At first.'],
  middle: ['Faster!', 'Cannot stop now.', 'More cymbal.'],
  end: s => (doesDrop(s) ? ['The stick was slippery.', 'That was part of it.'] : ['Thank you. I am here all week.', 'My ears are ringing.']),
  draw(s) {
    const { t, u, p, ground, w } = s
    const x = Math.round(w * 0.48)
    const over = 160
    const pace = t < 60 ? 9 : t < 110 ? 6 : 4
    const hit = Math.floor(t / pace)
    const isOn = t < over && t > 10
    const down = isOn && t % pace < pace / 2
    const left = hit % 2 === 0
    // On a stool behind the kit.
    const seat = ground - 4 * u
    p.rect(x - 3 * u, seat, 6 * u, 4 * u, LINE)
    const rise = { x: 0, y: -4 * u }
    const pose = t >= over ? { left: { x: -u, y: -6 * u }, right: { x: u, y: -6 * u } } : { left: down && left ? { x: -u, y: u } : rise, right: down && !left ? { x: u, y: u } : rise }
    const head = crab(s, x, seat, { ...pose, hop: isOn && t % (pace * 4) < 2 ? u : 0, eyes: t >= over ? (doesDrop(s) ? 'wide' : 'happy') : t > 60 ? 'shut' : 'open', hat: 'band' })
    for (const side of [-1, 1] as const) {
      const claw = clawAt(s, head, side, side < 0 ? pose.left : pose.right)
      const isFlying = t >= over && side === 1
      if (!isFlying) line(p, claw, { x: claw.x + side * 4 * u, y: claw.y - (t >= over ? 4 : down && left === side < 0 ? -1 : 2) * u }, 0xf0c48a, Math.max(1, u - 1))
      else {
        const k = t - over
        const y = doesDrop(s) ? Math.max(0, k < 14 ? 4 * 15 * (k / 28) * (1 - k / 28) : bounce(k - 14, 15, 8)) : k < 24 ? 4 * 12 * (k / 24) * (1 - k / 24) : 0
        const at = { x: claw.x + (doesDrop(s) ? Math.min(k, 26) * 0.5 : 0) * u, y: (doesDrop(s) && k > 14 ? ground - u : claw.y - 2 * u) - y * u * (doesDrop(s) && k > 14 ? 0.7 : 1) }
        const a = k < 26 ? k / 1.7 : 0
        line(p, { x: at.x - Math.cos(a) * 2 * u, y: at.y - Math.sin(a) * 2 * u }, { x: at.x + Math.cos(a) * 2 * u, y: at.y + Math.sin(a) * 2 * u }, 0xf0c48a, Math.max(1, u - 1))
      }
    }
    drum(s, x - 6 * u, ground - 5 * u, 4 * u, 5 * u, 0xe0344c, down && left)
    drum(s, x + 6 * u, ground - 5 * u, 4 * u, 5 * u, 0x3f7ae0, down && !left)
    for (const side of [-1, 1]) {
      const cx = x + side * 12 * u
      const wobble = isOn && hit % 4 === 0 ? Math.sin(t * 1.7) * u : 0
      p.rect(cx, ground - 12 * u, 1, 12 * u, 0xb7bdd0)
      line(p, { x: cx - 3 * u, y: ground - 12 * u - wobble }, { x: cx + 3 * u, y: ground - 12 * u + wobble }, 0xffd23d, u)
    }
    if (isOn) for (let i = 0; i < 6; i++) {
      const up = ((t + i * 7) % 36) / 36
      p.rect(x + (i % 2 ? 1 : -1) * (8 + i * 2 + up * 4) * u, ground - (10 + up * 14) * u, u, 2 * u, TONES[i % TONES.length]!)
    }
    return { head, plates: t < over ? [{ side: 1, text: `${t < 60 ? 90 : t < 110 ? 140 : 220} BPM` }] : [] }
  },
}

const isHatted = (s: { seed: number }): boolean => roll(s, 20) < 0.5

export const pizza: Act = {
  name: 'pizza',
  title: 'Pizza night',
  frames: 200,
  places: ['room', 'city', 'beach'],
  start: ['It is all in the wrist.', 'Family recipe.', 'Stand clear of the flour.'],
  middle: ['Higher.', 'Do not tell the ceiling.', 'Still got it.'],
  end: s => (isHatted(s) ? ['I meant to do that.', 'Extra cheese, extra hat.'] : ['Who ordered the large?', 'Nobody touch it. It is mine.']),
  draw(s) {
    const { t, u, p, ground, w } = s
    const x = Math.round(w * 0.42)
    const each = 34
    const toss = Math.floor(t / each)
    const over = each * 4
    const f = t < over ? (t % each) / each : 1
    const high = Math.min(ground - 14 * u, (6 + toss * 4) * u)
    const size = Math.min(7, 3.5 + Math.min(4, toss + f) * 0.9) * u
    const lands = ground - 10 * u
    const isUp = t < over
    const y = isUp ? lands - 4 * high * f * (1 - f) : lands
    const head = { x, y: ground - 8 * u }
    const reach = isUp && f > 0.12 && f < 0.88 ? -3 * u : -4 * u
    const done = !isUp && !isHatted(s)
    const drop = isHatted(s) && !isUp ? ease(t, over, over + 5) : 0
    crab(s, x, ground, { left: done ? { x: -2 * u, y: -5 * u } : { x: u, y: drop > 0 ? -2 * u : reach }, right: done ? { x: 0, y: -u } : { x: -u, y: drop > 0 ? -2 * u : reach }, eyes: drop > 0 ? 'shut' : isUp ? 'open' : 'happy' })
    if (drop > 0) {
      // Over its eyes, down both sides.
      p.rect(x - 6 * u, head.y - u, 12 * u, 3 * u, LINE)
      p.rect(x - 6 * u + 1, head.y - u + 1, 12 * u - 2, 3 * u - 2, 0xffd98a)
      for (const [i, j] of [[-6, 2], [5, 3], [-3, 2], [3, 2]] as const) p.rect(x + i * u, head.y + u, u, j * u, 0xffd98a)
      for (const i of [-4, 0, 3]) p.rect(x + i * u, head.y - u + 1, u, u, 0xe0344c)
      return { head }
    }
    const [px, py] = done ? [clawAt(s, head, -1, { x: -2 * u, y: -5 * u }).x, head.y - 3 * u] : [x, y]
    const turn = isUp ? Math.abs(Math.cos(t / 3)) : 0.35
    const flat = Math.max(1, Math.round((0.25 + turn * 0.25) * size * 0.5))
    for (let j = -flat - 1; j <= flat + 1; j++) {
      const half = Math.sqrt(Math.max(0, 1 - (j / (flat + 1)) ** 2)) * size
      p.rect(px - half, py + j, half * 2, 1, Math.abs(j) > flat ? LINE : done ? 0xffc23d : 0xfbe7c0)
      if (Math.abs(j) <= flat) p.rect(px - half, py + j, Math.max(1, u - 1), 1, 0xd99a5b), p.rect(px + half - Math.max(1, u - 1), py + j, Math.max(1, u - 1), 1, 0xd99a5b)
    }
    if (done) for (const [i, j] of [[-4, 0], [-1, -1], [2, 0], [4, -1]] as const) p.rect(px + i * u, py + j, u, Math.max(1, u - 1), 0xe0344c)
    if (isUp && f < 0.25) for (let i = 0; i < 7; i++) p.tint(x + (i - 3) * 2 * u, lands + clamp(f * 20, 0, 5) * u - i % 3, 0xffffff, 0.7)
    return { head, plates: isUp ? [{ side: -1, text: `TOSS ${toss + 1}` }] : [] }
  },
}

