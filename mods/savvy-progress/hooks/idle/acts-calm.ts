// The slower acts, and the nap the show ends on.
import { mix } from '../cells'

import type { Act } from './acts'
import { bounce, clamp, clawAt, crab, disc, ease, glow, line, reachTo, roll, stamp } from './rig'
import type { Spot, Stage } from './rig'

const LINE = 0x2a1720

type Catch = { art: readonly string[]; inks: Record<string, number>; say: readonly string[] }
const CATCHES: readonly Catch[] = [
  { art: ['...ooo....', '.ooooooo.o', 'owkooroooo', 'oooooooooo', '.ooooooo.o', '...oo.....'], inks: { o: 0x5fd0ff, w: 0xffffff, k: 0x1b1014, r: 0x2f8fd0 }, say: ['Look at the size of it.', 'Dinner is sorted.', 'Got one!'] },
  { art: ['.bbbb..', '.bbbb..', '.bBbb..', '.bbbbbb', '.bbbbbb', 'kkkkkkk'], inks: { b: 0x8a5a3c, B: 0xd9a46a, k: 0x3a241a }, say: ['One more and I have a pair.', 'Size nine. Not mine.'] },
  { art: ['y..y..y', 'yy.y.yy', 'yyyyyyy', 'yryyyry', 'YYYYYYY'], inks: { y: 0xffd23d, Y: 0xc9962a, r: 0xff4d6d }, say: ['Finders keepers.', 'Somebody will miss this.'] },
]
const caught = (s: { seed: number }): Catch => CATCHES[roll(s, 5) < 0.45 ? 0 : roll(s, 5) < 0.75 ? 1 : 2]!

export const fish: Act = {
  name: 'fish',
  title: 'Gone fishing',
  frames: 200,
  places: ['lake'],
  start: ['Waiting for a byte.', 'Quiet out here.', 'Shh.'],
  middle: ['Something moved.', 'Any minute now.', 'Patience.'],
  end: s => caught(s).say,
  draw(s) {
    const { t, u, p, ground, w, h } = s
    const bite = 118
    const x = Math.round(w * 0.26)
    const pier = Math.round(x + 7 * u)
    const deck = ground + 1
    for (let i = 3; i < pier; i += 9 * u) p.rect(i, deck, 2 * u, h - deck, 0x4f3323)
    p.rect(0, deck, pier, 2 * u, 0x9c6b45)
    p.rect(0, deck, pier, 1, 0xd9a46a)
    for (let i = 4; i < pier; i += 5 * u) p.rect(i, deck, 1, 2 * u, 0x6b4630)

    const prey = caught(s)
    const swim = { x: w * 0.9 - ease(t, 30, bite) * w * 0.26 + Math.sin(t / 9) * 3 * u, y: h * 0.88 }
    if (t > 30 && t < bite) for (let i = -4 * u; i < 4 * u; i++) for (let j = -u; j <= u; j++) if (Math.abs(j) * 4 < 4 * u - Math.abs(i) + 1) p.tint(swim.x + i, swim.y + j, 0x06152e, 0.5)

    const isBit = t >= bite && t < bite + 14
    const pull = ease(t, bite + 14, bite + 26)
    const float = { x: Math.round(w * 0.64), y: h * 0.77 + Math.sin(s.tick / 5) * 0.8 + (isBit ? 2 + (t % 3) : 0) }
    const head = { x, y: ground - 7 * u }
    const held: Spot = { x: x + 1.5 * u, y: head.y - 5 * u }
    const isOut = t >= bite + 14
    const prize = { x: float.x + (held.x - float.x) * pull, y: float.y + (held.y - float.y) * pull - Math.sin(pull * Math.PI) * 6 * u }
    const grip: Spot = isOut ? { x: u, y: -u } : { x: 1.5 * u, y: isBit ? -u : 0 }
    const isHeld = pull >= 1
    const tug = isBit ? (t % 2) * u : 0
    const lifted = { x: 4 * u, y: -6.5 * u }
    crab(s, x, ground, {
      isSat: true,
      left: isHeld ? { x: 3 * u, y: -6.5 * u } : isBit ? { x: 0, y: -3 * u } : undefined,
      right: isHeld ? { ...lifted, x: -u } : grip,
      look: 1,
      eyes: isBit ? 'wide' : isHeld ? 'happy' : 'open',
      hat: 'beanie',
    })
    if (!isHeld) {
      const claw = clawAt(s, head, 1, grip)
      const tip = { x: claw.x + 11 * u, y: claw.y - (isBit ? 5 : 8) * u + tug + pull * -3 * u }
      line(p, { x: claw.x - 2 * u, y: claw.y + u }, tip, 0x6b4630, Math.max(1, u - 1))
      const end = isOut ? prize : float
      for (let i = 0; i <= 80; i++) {
        const f = i / 80
        p.set(tip.x + (end.x - tip.x) * f, tip.y + (end.y - tip.y) * f + (isOut || isBit ? 0 : Math.sin(f * Math.PI) * 3 * u), 0xf3f6ff)
      }
    }
    if (!isOut) {
      disc(p, float.x, float.y, u, 0xff4d6d)
      p.rect(float.x - u, float.y, 2 * u + 1, 1, 0xffffff)
      const ring = (s.tick % 16) / 16
      for (const side of [-1, 1]) p.tint(float.x + side * (2 + ring * 5 * u), float.y + u, 0xffffff, 0.7 - ring * 0.6)
      if (isBit) for (const i of [-3, -1, 1, 3]) p.rect(float.x + i * u, Math.round(float.y - (2 + ((t + i) % 3)) * u), 1, 2, 0xffffff)
    } else {
      stamp(p, prey.art, prey.inks, Math.round(prize.x), Math.round(prize.y), u)
      if (t < bite + 34) for (let i = 0; i < 4; i++) p.rect(Math.round(prize.x + (i - 2) * 2 * u), Math.round(prize.y + (3 + ((t + i * 2) % 5)) * u), 1, 2, 0xbfeaff)
    }
    return { head }
  },
}

const isBurnt = (s: { seed: number }): boolean => roll(s, 6) < 0.5
const TOAST = [0xffffff, 0xfff0cf, 0xf0bd72, 0xc9803c]

export const campfire: Act = {
  name: 'campfire',
  title: 'By the fire',
  frames: 200,
  places: ['woods'],
  start: ['Golden brown. Promise.', 'Marshmallow number six.', 'Nobody needs me? Good.'],
  middle: ['Nearly.', 'Do not rush it.', 'Nice night for it.'],
  end: s => (isBurnt(s) ? ['I like it burnt.', 'That is flavour.'] : ['Perfect.', 'Now that is done right.']),
  draw(s) {
    const { t, u, p, ground, w } = s
    const x = Math.round(w * 0.34)
    const fire = { x: x + 17 * u, y: ground }
    const over = s.frames - 60
    glow(p, fire.x, fire.y - 3 * u, (13 + (Math.sin(s.tick / 2) + Math.sin(s.tick / 5)) * 0.5) * u, 0xff9a3d, 0.42)
    // One star falls while it cooks.
    const star = t - 40 - Math.floor(roll(s, 7) * 60)
    if (star >= 0 && star < 12) for (let i = 0; i < 8; i++) p.tint(w * 0.75 - star * 4 + i, p.h * 0.08 + star * 1.6 - i * 0.4, 0xffffff, 1 - i / 8)

    p.rect(x - 6 * u, ground - 2 * u, 12 * u, 2 * u + 1, 0x5a3a28)
    p.rect(x - 6 * u, ground - 2 * u, 12 * u, 1, 0x8a5f42)
    const seat = ground - 2 * u
    const head = { x, y: seat - 7 * u }
    const away = ease(t, over, over + 12)
    const reach: Spot = { x: 2 * u - away * u, y: -away * 2 * u + Math.sin(s.tick / 9) * 0.6 }
    crab(s, x, seat, { isSat: true, right: reach, look: 1, hat: 'beanie', eyes: t < over ? 'open' : isBurnt(s) ? 'wide' : 'happy' })
    for (const side of [-1, 1]) line(p, { x: fire.x - side * 5 * u, y: ground }, { x: fire.x + side * 3 * u, y: ground - 2 * u }, side < 0 ? 0x6b4630 : 0x8a5a3c, 1.5 * u)
    for (let i = -4 * u; i <= 4 * u; i++) {
      const lean = Math.sin(s.tick / 3 + i / (2 * u)) * 0.8
      const tall = (1 - Math.abs(i) / (4.6 * u)) * (7 + Math.sin(s.tick * 0.9 + i * 1.7) * 1.8 + Math.sin(s.tick * 0.5 + i) * 1.2) * u
      for (let j = 0; j < tall; j++) {
        const f = j / tall
        p.set(fire.x + i + lean * f * u, ground - u - j, Math.abs(i) < 1.6 * u && f < 0.5 ? 0xfff3b0 : f < 0.45 ? 0xffc23d : f < 0.78 ? 0xff8a2d : 0xe8482a)
      }
    }
    for (let i = 0; i < 5; i++) {
      const up = (s.tick * 0.9 + i * 11) % 34
      p.tint(fire.x + Math.sin(up / 4 + i * 2) * 3 * u, fire.y - (6 + up * 0.5) * u, 0xffc23d, 1 - up / 34)
    }
    const claw = clawAt(s, head, 1, reach)
    const treat = { x: Math.round(claw.x + (9.5 - away * 1.5) * u), y: Math.round(claw.y - (1 + away * 6) * u) }
    line(p, claw, treat, 0xb98a5a, Math.max(1, u - 1))
    const done = clamp((t / over) * (TOAST.length - 1), 0, TOAST.length - 1)
    const color = isBurnt(s) && t > over - 26 ? 0x2b1c17 : mix(TOAST[Math.floor(done)]!, TOAST[Math.min(TOAST.length - 1, Math.floor(done) + 1)]!, done % 1)
    p.rect(treat.x - u - 1, treat.y - u - 1, 2 * u + 2, 2 * u + 2, LINE)
    p.rect(treat.x - u, treat.y - u, 2 * u, 2 * u, color)
    if (isBurnt(s) && t > over - 26 && t < over + 30) for (let i = 0; i < 3 * u; i++) p.rect(Math.round(treat.x - u + (i % (2 * u))), treat.y - u - 1 - ((i * 3 + s.tick) % (3 * u)), 1, 2, i % 2 ? 0xffc23d : 0xff7a2d)
    return { head }
  },
}

export const kite: Act = {
  name: 'kite',
  title: 'Flying a kite',
  frames: 200,
  places: ['beach', 'meadow', 'snow'],
  start: ['Good wind today.', 'Up it goes.', 'Hold on tight.'],
  middle: ['Whoa. Whoa.', 'It has me!', 'Too much wind!'],
  end: () => ['Still on the ground. Just.', 'I was flying it. Honest.', 'Same again tomorrow.'],
  draw(s) {
    const { t, u, p, ground, w, h } = s
    const at = (n: number): Spot => ({ x: w * 0.66 + Math.cos(n / 15) * w * 0.17, y: h * 0.27 + Math.sin(n / 7.5) * h * 0.13 })
    const now = at(t < s.frames ? t : t + Math.sin(s.tick / 8) * 2)
    const gust = Math.sin(clamp((t - 92) / 50, 0, 1) * Math.PI)
    for (let i = 0; i < 5; i++) {
      const x = ((s.tick * (2 + gust * 3) + i * 37) % (w + 30)) - 15
      for (let k = 0; k < 9; k++) p.tint(x + k, h * (0.18 + i * 0.12) + Math.sin(k / 3 + i), 0xffffff, 0.35)
    }
    const x = Math.round(w * 0.28 + gust * 3 * u)
    const head = { x, y: Math.round(ground - gust * 7 * u) - 8 * u }
    const reach: Spot = { x: 2 * u, y: -4 * u }
    crab(s, x, ground, { hop: gust * 7 * u, right: reach, left: { x: 0, y: gust > 0.3 ? -3 * u : 0 }, step: gust > 0.3 ? t / 1.5 : undefined, look: 1, hat: s.place === 'snow' ? 'beanie' : 'cap', eyes: gust > 0.3 ? 'wide' : t > 150 ? 'happy' : 'open' })
    const claw = clawAt(s, head, 1, reach)
    for (let i = 0; i <= 60; i++) {
      const f = i / 60
      p.set(claw.x + (now.x - claw.x) * f, claw.y + (now.y - claw.y) * f + Math.sin(f * Math.PI) * (1 - gust) * 5 * u, 0xfdf6e8)
    }
    const hues = [[0xff4d6d, 0xffd23d], [0x3f7ae0, 0xff8df0], [0x2fa37c, 0xffe27a]][Math.floor(roll(s, 8) * 3)]!
    for (let i = 1; i < 9; i++) {
      const tail = at(t - i * 1.6)
      p.rect(Math.round(tail.x + Math.sin(s.tick / 2 + i) * u * 0.7), Math.round(tail.y + (3 + i * 0.7) * u), i % 3 === 0 ? 2 * u : u, Math.max(1, u - 1), hues[i % 2]!)
    }
    const size = 4 * u
    for (let j = -size - 1; j <= size + 1; j++) for (let i = -size - 1; i <= size + 1; i++) {
      const d = Math.abs(i) * 1.35 + Math.abs(j)
      if (d <= size + 1) p.set(now.x + i, now.y + j, d > size - 0.4 ? LINE : i === 0 || j === 0 ? 0xfdf6e8 : (i < 0) === (j < 0) ? hues[0]! : hues[1]!)
    }
    return { head }
  },
}

const ARTS: readonly { rows: readonly string[]; say: readonly string[] }[] = [
  { rows: ['ssssssssssss', 'ssssssssssss', 'ssccccccccss', 'ssckccccckss', 'ccccccccccc.', 'ccccccccccc.', 'ssccccccccss', 'ssccccccccss', 'sscscsscscss', 'gggggggggggg'], say: ['Self portrait.', 'Got my good side.'] },
  { rows: ['nnnnnnnnnnnn', 'nnyynnnnnnnn', 'nyyyynnnwnnn', 'nnyynnnnnnnn', 'nnnnnnnnnnwn', 'nwnnnbbnnnnn', 'nnnnbbbbnnnn', 'bnnbbbbbbnnb', 'bbbbbbbbbbbb', 'gggggggggggg'], say: ['Untitled. Number four.', 'It is about loneliness.'] },
  { rows: ['ssssssssssss', 'ssssrrrsssss', 'sssrrrrrssss', 'sssrryrrssss', 'sssrrrrrssss', 'ssssrrrsssss', 'sssssgssgsss', 'ssgssgsggsss', 'sssggggsssss', 'gggggggggggg'], say: ['For whoever asks nicely.', 'A flower. Obviously.'] },
  { rows: ['oooooooooooo', 'oooooyyooooo', 'ooooyyyyoooo', 'ooooyyyyoooo', 'rrrryyyyrrrr', 'bbbbwwwwbbbb', 'bbbbbwwbbbbb', 'bbbbwwwwbbbb', 'bbbbbwwbbbbb', 'bbbbbbbbbbbb'], say: ['Painted from memory.', 'Not for sale.'] },
]
const PAINTS: Record<string, number> = { s: 0x9fdcf5, c: 0xe08763, k: 0x1b1014, g: 0x4fae6a, n: 0x1c2452, y: 0xffd86b, w: 0xffffff, b: 0x3a63b8, r: 0xff4d6d, o: 0xff9a5c, '.': 0x9fdcf5 }
const artOf = (s: { seed: number }): (typeof ARTS)[number] => ARTS[Math.floor(roll(s, 11) * ARTS.length)]!

export const paint: Act = {
  name: 'paint',
  title: 'Painting',
  frames: 210,
  places: ['room', 'meadow', 'beach', 'snow'],
  start: ['Hold still.', 'Do not look yet.', 'I had an idea.'],
  middle: ['A little more orange.', 'Trust the process.', 'Is that straight?'],
  end: s => artOf(s).say,
  draw(s) {
    const { t, u, p, ground, w } = s
    const over = s.frames - 50
    const { rows } = artOf(s)
    const [aw, ah] = [rows[0]!.length, rows.length]
    const step = ease(t, over, over + 10)
    const x = Math.round(Math.max(10 * u, w * 0.32) - step * 2 * u)
    const left = Math.min(w - (aw + 3) * u, Math.round(w * 0.32 + 10 * u))
    const top = Math.max(3, ground - 14 * u)
    const mid = left + (aw * u) / 2
    for (const [from, to] of [[mid, left], [mid, left + aw * u], [mid, mid]] as const) line(p, { x: from, y: top - 2 * u }, { x: to, y: ground }, 0x7a5236, u)
    p.rect(left - 2, top - 2, aw * u + 4, ah * u + 4, 0x8a5a3c)
    p.rect(left - 1, top - 1, aw * u + 2, ah * u + 2, 0xfdf6e8)
    p.rect(left - u, top + ah * u + 2, (aw + 2) * u, u, 0x9c6b45)

    // Each dab lands a little out of order, so it fills like a painting and not like a page.
    const dabs = rows.flatMap((row, j) => [...row].map((ch, i) => ({ i, j, color: PAINTS[ch]!, rank: j * aw + i + roll(s, 200 + j * aw + i) * aw * 2.4 }))).sort((a, b) => a.rank - b.rank)
    const count = Math.floor(clamp((t - 10) / (over - 14), 0, 1) * dabs.length)
    for (const d of dabs.slice(0, count)) p.rect(left + d.i * u, top + d.j * u, u, u, d.color)

    const head = { x, y: ground - 8 * u }
    const next = dabs[Math.min(dabs.length - 1, count)]!
    const isDone = t >= over
    const goal = { x: left + next.i * u - 4 * u, y: top + next.j * u + u + Math.sin(t) * u * 0.6 }
    const reach = isDone ? { x: 0, y: u } : reachTo(s, head, 1, goal)
    crab(s, x, ground, { right: reach, left: { x: -u, y: 0 }, look: 1, hat: 'beret', eyes: isDone ? 'happy' : t % 60 < 10 ? 'shut' : 'open' })
    const claw = clawAt(s, head, 1, reach)
    line(p, claw, { x: claw.x + 3 * u, y: claw.y - u }, 0xd9a46a, Math.max(1, u - 1))
    p.rect(claw.x + 3 * u, claw.y - 2 * u, u, u, next.color)
    const tray = clawAt(s, head, -1, { x: -u, y: 0 })
    p.rect(tray.x - 3 * u, tray.y - u, 5 * u, 2 * u, LINE)
    p.rect(tray.x - 3 * u + 1, tray.y - u + 1, 5 * u - 2, 2 * u - 2, 0xc98a55)
    ;[0xff4d6d, 0xffd23d, 0x3dd6ff].forEach((c, i) => p.rect(tray.x - 2 * u + i * Math.round(1.4 * u), tray.y, Math.max(1, u - 1), Math.max(1, u - 1), c))
    return { head }
  },
}

const ZED = ['zzzz', '..z.', '.z..', 'zzzz']

export const nap: Act = {
  name: 'nap',
  title: 'Asleep',
  frames: 110,
  places: ['room'],
  start: ['Wake me when you need me.'],
  middle: [],
  end: () => [],
  draw(s) {
    const { u, p, ground, w, tick } = s
    const x = Math.round(w * 0.36)
    const bed = ground - 4 * u
    p.rect(x - 12 * u, bed - 5 * u, 2 * u, 9 * u, 0x6b4630)
    p.rect(x + 15 * u, bed - u, 2 * u, 5 * u, 0x6b4630)
    p.rect(x - 11 * u, bed, 27 * u, 3 * u, 0xf3e6d3)
    p.rect(x - 10 * u, bed - 2 * u, 7 * u, 2 * u, 0xffffff)
    const breath = Math.round(Math.sin(tick / 8) * 0.5 * u)
    const head = crab(s, x - 4 * u, bed + 2 * u, { eyes: 'shut', hat: 'night' })
    p.rect(x - 9 * u, bed - 2 * u - breath, 24 * u, 5 * u + breath, 0x3f5fb0)
    p.rect(x - 9 * u, bed - 2 * u - breath, 24 * u, u, 0xdfe8ff)
    for (let i = 0; i < 6; i++) p.rect(x - 7 * u + i * 4 * u, bed + (i % 2) * u - breath, u, u, 0x7f9cf0)
    // They start once it has said good night.
    if (s.t > 48) for (let i = 0; i < 3; i++) {
      const up = ((tick + i * 14) % 42) / 42
      p.sprite(ZED, { z: mix(0xffffff, 0x7a6f9a, up * 0.6) }, head.x + (6 + up * 11) * u + Math.sin(up * 7) * 2, head.y - (1 + up * 15) * u, up < 0.35 ? 1 : u)
    }
    return { head }
  },
}

const isFallen = (s: { seed: number }): boolean => roll(s, 12) < 0.55
const BLOCKS = [0xff5d6c, 0xffc23d, 0x4cc98a, 0x3f9ae0, 0xb48cff, 0xff8d5c]

export const stack: Act = {
  name: 'stack',
  title: 'Building up',
  frames: 210,
  places: ['room', 'city', 'snow', 'moon', 'desert'],
  start: ['Up we go.', 'How hard can it be?', 'One block at a time.'],
  middle: ['Do not look down.', 'Is it meant to lean?', 'One more. Just one.'],
  end: s => (isFallen(s) ? ['It was load bearing.', 'We rebuild on Monday.'] : ['Nice view from here.', 'Now how do I get down?']),
  draw(s) {
    const { t, u, p, ground } = s
    const [bw, bh] = [9 * u, 2 * u]
    const most = clamp(Math.floor((ground - 8 * u - 4) / bh), 2, 9)
    const each = Math.floor(136 / most)
    const topped = 12 + most * each
    const cx = Math.round(s.w * 0.4)
    const up = clamp((t - 12) / each, 0, most)
    const laid = Math.min(most, Math.floor(up + 0.5))
    const sway = (i: number): number => Math.sin(t / 8) * i * i * 0.035 * u * Math.min(1, laid / 5)
    const gone = isFallen(s) ? t - topped - 8 : -1
    const block = (x: number, y: number, i: number): void => {
      const color = BLOCKS[(i + Math.floor(roll(s, 13) * 6)) % BLOCKS.length]!
      p.rect(Math.round(x - bw / 2), Math.round(y - bh), bw, bh, LINE)
      p.rect(Math.round(x - bw / 2) + 1, Math.round(y - bh), bw - 2, bh - 1, color)
      p.rect(Math.round(x - bw / 2) + 1, Math.round(y - bh), bw - 2, 1, mix(color, 0xffffff, 0.45))
    }
    for (let i = 0; i < laid; i++) {
      if (gone < 0) block(cx + sway(i), ground - i * bh, i)
      else {
        const side = roll(s, 40 + i) < 0.5 ? -1 : 1
        const push = Math.min(gone, 16 + i)
        block(cx + side * push * (0.3 + roll(s, 50 + i) * 0.9) * u * (0.4 + i / most), ground - bounce(Math.max(0, gone), i * bh, 4 + i * 0.6), i)
      }
    }
    const f = up % 1
    const isHop = up > 0 && up < most
    const stood = gone < 0 ? laid * bh : 0
    const hop = isHop ? (f < 0.5 ? 4 * f * (1 - f) * 4 * u : Math.max(0, 4 * f * (1 - f) * 4 * u - bh)) : 0
    const fall = gone >= 0 ? bounce(gone, most * bh, 9) : 0
    const isDown = gone >= 9
    const head = crab(s, cx + (gone < 0 ? sway(laid) : 0), ground - stood, {
      hop: hop + fall,
      squash: isHop && f < 0.1 ? u : 0,
      isSat: isDown,
      left: { x: 0, y: gone >= 0 && !isDown ? -5 * u : t > topped ? -3 * u : -u },
      right: { x: 0, y: gone >= 0 && !isDown ? -5 * u : t > topped && !isDown ? -3 * u : -u },
      eyes: gone >= 0 ? (isDown ? 'shut' : 'wide') : t > topped ? 'happy' : 'open',
    })
    return { head, plates: [{ side: -1, text: `${laid} HIGH` }] }
  },
}

const NOTE = ['.kkkk', '.k..k', '.k..k', 'kk.kk', 'kk.kk']
const LIGHTS = [0xff3d81, 0x3dd6ff, 0xffd23d, 0x8a5cff, 0x4dff9a]

function moveOf(s: Stage, bar: number, t: number): { x: number; hop: number; left: Spot; right: Spot; look: number; step?: number } {
  const { u } = s
  const f = (t % 16) / 16
  const wave = Math.sin(f * Math.PI * 4)
  const kind = Math.floor(roll(s, 60 + bar) * 4)
  if (kind === 0) return { x: Math.sin(f * Math.PI * 2) * 7 * u, hop: 0, left: { x: 0, y: wave * 3 * u - 2 * u }, right: { x: 0, y: -wave * 3 * u - 2 * u }, look: Math.cos(f * Math.PI * 2), step: t / 2 }
  if (kind === 1) return { x: 0, hop: Math.abs(wave) * 4 * u, left: { x: -u, y: -6 * u }, right: { x: u, y: -6 * u }, look: 0 }
  if (kind === 2) return { x: wave * 2 * u, hop: 0, left: { x: -3 * u, y: -wave * 4 * u }, right: { x: 3 * u, y: wave * 4 * u }, look: wave }
  return { x: 0, hop: f < 0.5 ? 0 : Math.abs(wave) * 2 * u, left: { x: f < 0.5 ? -u : 4 * u, y: f < 0.5 ? -7 * u : u }, right: { x: f < 0.5 ? -4 * u : u, y: f < 0.5 ? u : -7 * u }, look: f < 0.5 ? -1 : 1, step: t / 3 }
}

export const dance: Act = {
  name: 'dance',
  title: 'Dancing',
  frames: 192,
  places: ['club'],
  start: ['This is my song.', 'Nobody is watching. Right?', 'Turn it up.'],
  middle: ['Left, left, other left.', 'Everybody sideways.', 'I made this one up.'],
  end: () => ['Encore?', 'Ta-da.', 'Same time tomorrow.'],
  draw(s) {
    const { t, u, p, ground, w } = s
    const isOver = t >= s.frames - 14
    const m = moveOf(s, Math.floor(t / 16), t)
    // Two friends, half a beat behind.
    if (w >= 60) {
      for (const [side, skin, late] of [[-1, 0x5fd0ff, 3], [1, 0x9be564, 6]] as const) {
        const f = moveOf(s, Math.floor(Math.max(0, t - late) / 16), Math.max(0, t - late))
        const small: Stage = { ...s, u: Math.max(1, u - 1), tick: s.tick + late * 5 }
        crab(small, w / 2 + side * Math.min(w * 0.3, 21 * u) + f.x / 2, ground - 2 * u, { hop: isOver ? 0 : f.hop / 2, left: { x: f.left.x / 2, y: f.left.y / 2 }, right: { x: f.right.x / 2, y: f.right.y / 2 }, step: f.step, skin })
      }
    }
    const head = crab(s, w / 2 + (isOver ? 0 : m.x), ground, isOver ? { left: { x: -2 * u, y: -6 * u }, right: { x: 2 * u, y: -2 * u }, hat: 'shades' } : { ...m, hat: 'shades' })
    for (let i = 0; i < 4; i++) {
      const up = ((s.tick + i * 13) % 52) / 52
      const at = { x: w * (i % 2 ? 0.87 : 0.13) + Math.sin(up * 9 + i) * 4, y: p.h * (0.5 - up * 0.42) }
      p.sprite(NOTE, { k: LIGHTS[i % LIGHTS.length]! }, at.x, at.y)
    }
    return { head }
  },
}
