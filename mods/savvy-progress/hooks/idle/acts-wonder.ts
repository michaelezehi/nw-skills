// Acts with something to look up at: a telescope, a rocket, bubbles and a magic trick.
import { mix } from '../cells'
import { noise } from '../scene/pixels'
import type { Inks } from '../scene/pixels'

import type { Act } from './acts'
import { bounce, clamp, clawAt, crab, disc, ease, glow, line, roll, stamp } from './rig'
import type { Spot } from './rig'

const LINE = 0x2a1720

type Sight = { art: readonly string[]; inks: Inks; say: readonly string[] }
const SIGHTS: readonly Sight[] = [
  { art: ['.....yy...', '..oooooyy.', '.oOoooooy.', '.ooooOoo..', 'yoooooooo.', 'yyooooo...', '.yy.......'], inks: { o: 0xffb36b, O: 0xd9824a, y: 0xffe9b0 }, say: ['It has a ring. Fancy.', 'Room for one more up there.'] },
  { art: ['....ggg....', '...gkgkg...', '..vvvvvvv..', 'vvvyvvvyvvv', '..uuuuuuu..'], inks: { g: 0x8dffb0, k: 0x12301c, v: 0xb9a6ff, y: 0xffe96b, u: 0x6d55c9 }, say: ['They waved first.', 'Nobody will believe me.'] },
  { art: ['w.w....w.w', 'www....www', '.w.wwww.w.', '..wwwwww..', '..wkwwkw..', '..wwwwww..', '..w.ww.w..'], inks: { w: 0xdfe8ff, k: 0x0b0d22 }, say: ['That one looks like me.', 'I knew I was famous.'] },
  { art: ['......www.', '....wwwww.', '..bbwwwww.', 'bbbbbwww..', '..bb......'], inks: { w: 0xffffff, b: 0x7fb8ff }, say: ['Make a wish.', 'Gone. Did you see it?'] },
]
const sightOf = (s: { seed: number }): Sight => SIGHTS[Math.floor(roll(s, 14) * SIGHTS.length)]!

export const stargaze: Act = {
  name: 'stargaze',
  title: 'Stargazing',
  frames: 200,
  places: ['woods', 'moon'],
  start: ['Lights out, please.', 'Clear night for it.', 'Left a bit.'],
  middle: ['Hold on. What is that?', 'Something moved.', 'Come closer.'],
  end: s => sightOf(s).say,
  draw(s) {
    const { t, u, p, ground, w, h } = s
    const x = Math.round(w * 0.24)
    const isFound = t > 118
    const tilt = isFound ? 0 : Math.sin(t / 17) * 2 * u
    const eye: Spot = { x: x + 7 * u, y: ground - 6 * u }
    const far: Spot = { x: eye.x + 8 * u, y: eye.y - 6 * u + tilt }
    for (const to of [-3, 1, 5]) line(p, { x: eye.x + 5 * u, y: eye.y - 3 * u }, { x: eye.x + (5 + to) * u, y: ground }, 0x6b4630, Math.max(1, u - 1))
    line(p, eye, far, LINE, 3 * u + 2)
    line(p, eye, far, 0xb7c0d6, 3 * u)
    line(p, { x: (eye.x + far.x) / 2, y: (eye.y + far.y) / 2 }, far, 0x8f9ab8, 2 * u)
    const head = crab(s, x, ground, { right: { x: u, y: -3 * u }, look: 1, eyes: isFound ? 'wide' : 'open', hat: s.place === 'woods' ? 'beanie' : undefined })

    // What it sees, in a round of its own.
    const r = Math.round(Math.min(8 * u, h * 0.2))
    const lens = { x: w - 7 * u - r - 2, y: 4 * u + r }
    disc(p, lens.x, lens.y, r + 2, 0xd9b45a)
    disc(p, lens.x, lens.y, r, 0x070a1c)
    const drift = isFound ? 0 : t
    for (let i = 0; i < 16; i++) {
      const [a, b] = [((noise(i + 70) * 4 * r + drift * 0.6) % (2 * r)) - r, noise(i + 90) * 2 * r - r]
      if (a * a + b * b < (r - 1) ** 2) p.set(lens.x + a, lens.y + b, (s.tick + i * 5) % 24 < 3 ? 0xffffff : 0x8d99cf)
    }
    const { art, inks } = sightOf(s)
    const slide = (1 - ease(t, 104, 122)) * 2.4 * r
    const scale = r > 12 ? 2 : 1
    art.forEach((row, j) => [...row].forEach((ch, i) => {
      const ink = inks[ch]
      if (ink === undefined) return
      for (let a = 0; a < scale; a++) for (let b = 0; b < scale; b++) {
        const [px, py] = [(i - row.length / 2) * scale + a + slide, (j - art.length / 2) * scale + b + Math.sin(s.tick / 9) * 0.8]
        if (px * px + py * py < (r - 1) ** 2) p.set(lens.x + px, lens.y + py, ink)
      }
    }))
    // It talks below the round, not over it.
    return { head: { x: head.x, y: head.y + 8 * u } }
  },
}

const isDud = (s: { seed: number }): boolean => roll(s, 15) < 0.4
const ROCKET = ['...rr...', '..rrrr..', '..wwww..', '..wbbw..', '..wbbw..', '..wwww..', '..wwww..', '.rwwwwr.', 'rrwwwwrr', 'rr.kk.rr']

export const rocket: Act = {
  name: 'rocket',
  title: 'Lift off',
  frames: 200,
  places: ['desert', 'moon', 'beach', 'snow'],
  start: ['All systems go.', 'I read half the manual.', 'Stand back.'],
  middle: ['This is the good part.', 'Cover your ears.', 'Do not sneeze.'],
  end: s => (isDud(s) ? ['It worked on my machine.', 'We call that a test.', 'Who packed the fuel?'] : ['Did we put a cat in it?', 'It is so small now.', 'Shipped.']),
  draw(s) {
    const { t, u, p, ground, w } = s
    const zero = 104
    const x = Math.round(w * 0.24)
    const pad = Math.round(w * 0.71)
    const since = t - zero
    const isUp = since >= 0 && !isDud(s)
    const climb = isUp ? (since * since) / 26 * u : 0
    const shake = since > -14 && since < 24 ? (s.tick % 2) * Math.max(1, u - 1) : 0
    const fall = isDud(s) ? ease(t, zero + 22, zero + 34) : 0
    p.rect(pad - 7 * u, ground - 1, 14 * u, 2, 0x7a8098)
    for (let j = 0; j < 14 * u; j++) p.rect(pad + 6 * u, ground - 2 - j, 1 + (j % 4 === 0 ? u : 0), 1, 0xb0475a)
    const mid = { x: pad + shake + fall * 6 * u, y: ground - 6 * u - climb + fall * 3 * u }
    if (since >= 0 && since < 60) {
      const puffs = isDud(s) ? 5 : 11
      for (let i = 0; i < puffs; i++) {
        const age = clamp(since - i * 1.4, 0, 40)
        const side = i % 2 ? 1 : -1
        const r = (1.4 + age * 0.12) * u
        if (age > 0 && age < 38) disc(p, pad + side * (1 + age * 0.34 * (0.4 + roll(s, 80 + i))) * u * 1.4, ground - r * 0.6, r, mix(0xffffff, 0x9aa3bd, 0.15 + roll(s, 90 + i) * 0.4))
      }
    }
    if (isUp && mid.y > -14 * u) {
      const long = (6 + (s.tick % 3) * 2) * u
      for (let j = 0; j < long; j++) for (let i = -2 * u; i < 2 * u; i++) if (Math.abs(i) < 2 * u * (1 - j / long)) p.set(mid.x + i, mid.y + 5 * u + j, j < long * 0.35 ? 0xfff3b0 : j < long * 0.7 ? 0xffb52e : 0xff6a2d)
      glow(p, mid.x, mid.y + 7 * u, 8 * u, 0xffb35c, 0.3)
    }
    if (fall < 0.5) stamp(p, ROCKET, { r: 0xff5d6c, w: 0xf3f6ff, b: 0x5fd0ff, k: 0x3a3f55 }, Math.round(mid.x), Math.round(mid.y), u)
    else {
      // On its side, nose to the crab.
      const turned = Array.from({ length: ROCKET[0]!.length }, (_, j) => ROCKET.map(row => row[j]).join(''))
      stamp(p, turned, { r: 0xff5d6c, w: 0xf3f6ff, b: 0x5fd0ff, k: 0x3a3f55 }, pad - 2 * u, ground - 4 * u, u)
    }
    const isPressed = since > -4 && since < 6
    const box = { x: x + 9 * u, y: ground - 3 * u }
    p.rect(box.x - 2 * u, box.y, 4 * u, 3 * u, 0x3a3f55)
    p.rect(box.x - u, box.y - (isPressed ? 0 : u), 2 * u, u, 0xff5d6c)
    const head = crab(s, x, ground, {
      right: isPressed ? { x: 3 * u, y: 0 } : { x: 2 * u, y: -3 * u },
      left: isUp && since > 20 ? { x: 0, y: -5 * u } : undefined,
      look: 1,
      hat: 'helmet',
      eyes: since < 0 ? 'open' : isDud(s) ? (since > 30 ? 'shut' : 'wide') : since > 40 ? 'happy' : 'wide',
    })
    const left = Math.ceil(-since / 14)
    return { head, plates: since < 0 && left <= 5 ? [{ side: 1, text: String(left), color: 0xffd23d }] : since < 16 && since >= 0 ? [{ side: 1, text: 'GO', color: 0x9dff7a }] : [] }
  },
}

export const bubbles: Act = {
  name: 'bubbles',
  title: 'Blowing bubbles',
  frames: 200,
  places: ['meadow', 'beach', 'room', 'reef', 'city'],
  start: ['Bigger this time.', 'Soap, water, patience.', 'Deep breath.'],
  middle: ['Oh. That is a big one.', 'Wait. Wait, wait.', 'I am in it. Why am I in it?'],
  end: () => ['Worth it.', 'Ten out of ten landing.', 'I can still taste soap.'],
  draw(s) {
    const { t, u, p, ground, w, h } = s
    const x = Math.round(w * 0.36)
    const [caught, popped] = [96, 158]
    const most = Math.max(3 * u, ground - 13 * u)
    const lift = t < caught ? 0 : t < popped ? ease(t, caught, popped - 14) * Math.min(12 * u, most) + Math.sin(t / 6) * u : bounce(t - popped, Math.min(12 * u, most), 7)
    const isIn = t >= caught && t < popped
    for (let i = 0; i < 12; i++) {
      const age = (t < caught ? t : caught + (t - caught)) - 14 - i * 9
      if (age < 0 || age > 70) continue
      const r = (1 + roll(s, 100 + i) * 1.6) * u
      const [bx, by] = [x + (9 + age * 0.34) * u + Math.sin(age / 6 + i) * 2 * u, ground - 9 * u - age * 0.42 * u]
      ring(bx, by, r)
    }
    function ring(cx: number, cy: number, r: number): void {
      const n = Math.max(14, Math.round(r * 7))
      for (let k = 0; k < n; k++) {
        const a = (k * 2 * Math.PI) / n
        p.tint(cx + Math.cos(a) * r, cy + Math.sin(a) * r, k % 6 < 2 ? 0xff9ff0 : k % 6 < 4 ? 0x9fe8ff : 0xffffff, 0.75)
      }
      p.rect(cx - r * 0.45, cy - r * 0.55, Math.max(1, u - 1), Math.max(1, u - 1), 0xffffff)
    }
    const head = crab(s, x, ground, {
      hop: lift,
      left: isIn ? { x: -u, y: -3 * u + Math.sin(t / 3) * u } : undefined,
      right: isIn ? { x: u, y: -3 * u - Math.sin(t / 3) * u } : { x: 2 * u, y: -2 * u },
      eyes: isIn ? 'wide' : t > popped + 8 ? 'happy' : 'open',
      isSat: t > popped && t < popped + 26,
      look: 1,
    })
    if (!isIn && t < caught) {
      const claw = clawAt(s, head, 1, { x: 2 * u, y: -2 * u })
      line(p, claw, { x: claw.x + 2 * u, y: claw.y - 3 * u }, 0xff6fb5, Math.max(1, u - 1))
      ring(claw.x + 3 * u, claw.y - 5 * u, 2 * u + ease(t, 60, caught) * 6 * u)
    }
    if (isIn) ring(x, ground - lift - 4 * u, Math.min(10 * u, h * 0.42))
    if (t >= popped && t < popped + 8) for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6
      p.rect(x + Math.cos(a) * (9 + t - popped) * u, ground - most * 0.5 - 4 * u + Math.sin(a) * (7 + t - popped) * u, u, Math.max(1, u - 1), 0xffffff)
    }
    return { head }
  },
}

const TRICKS: readonly Sight[] = [
  { art: ['.ww..ww.', '.wp..pw.', '.ww..ww.', '.wwwwww.', 'wwkwwkww', 'wwwppwww', '.wwwwww.'], inks: { w: 0xfdf6f0, p: 0xff9fb5, k: 0x1b1014 }, say: ['He lives in there.', 'Every single time.'] },
  { art: ['...ggg..', '..gkggg.', 'yyygggg.', '...ggg..', '..wwwww.', '.wwwwwww', '..wwwww.'], inks: { g: 0x2f8f5a, y: 0xffb52e, k: 0x1b1014, w: 0xf1e9dc }, say: ['That is not my rabbit.', 'You again.'] },
  { art: ['..r..y..', '.rrryyy.', '..r.by..', '...bbb..', '...gbg..', '....g...', '...ggg..'], inks: { r: 0xff5d6c, y: 0xffd23d, b: 0x7aa8ff, g: 0x3fa468 }, say: ['For the front row.', 'They were fresh on Monday.'] },
  { art: ['.kkkkk..', '.kkkkk..', '.krrrk..', '.kkkkk..', 'kkkkkkkk'], inks: { k: 0x2b2436, r: 0xff5d6c }, say: ['A smaller hat. Of course.', 'It is hats all the way down.'] },
]
const trickOf = (s: { seed: number }): Sight => TRICKS[Math.floor(roll(s, 16) * TRICKS.length)]!
const TOP_HAT = ['..kkkkkk..', '..kkkkkk..', '..kkkkkk..', '..rrrrrr..', 'kkkkkkkkkk']

export const magic: Act = {
  name: 'magic',
  title: 'Magic show',
  frames: 200,
  places: ['hall'],
  start: ['Nothing in the hat. Look.', 'Nothing up my sleeve.', 'I will need silence.'],
  middle: ['Abra. Something.', 'And now, the hard part.', 'Do not watch my left claw.'],
  end: s => trickOf(s).say,
  draw(s) {
    const { t, u, p, ground, w } = s
    const x = Math.round(w * 0.27)
    const table = { x: Math.round(w * 0.68), y: ground - 3 * u }
    p.rect(table.x - 8 * u, table.y, 16 * u, u, 0xffd23d)
    p.rect(table.x - 7 * u, table.y + u, 14 * u, 2 * u, 0x6a2f8f)
    for (let i = -6; i < 7; i += 3) p.rect(table.x + i * u, table.y + u, 1, 2 * u, 0x8d4db8)
    const out = ease(t, 126, 144)
    const { art, inks } = trickOf(s)
    const brim = table.y - 5 * u
    if (out > 0) {
      // It comes up from behind the hat, which hides what is not out yet.
      const shown = Math.ceil(art.length * out)
      art.slice(0, shown).forEach((row, j) => [...row].forEach((ch, i) => {
        const ink = inks[ch]
        if (ink !== undefined) p.rect(table.x + (i - row.length / 2) * u, brim - (shown - j) * u + u, u, u, ink)
      }))
    }
    stamp(p, TOP_HAT, { k: 0x2b2436, r: 0xff5d6c }, table.x, table.y - 2.5 * u, u)
    const beat = t > 70 && t < 126 ? Math.sin(t / 3) : 0
    const head = { x, y: ground - 8 * u }
    const reach = { x: 2 * u, y: t < 60 ? -4 * u + Math.sin(t / 5) * u : -3 * u + beat * 2 * u }
    crab(s, x, ground, { right: reach, left: { x: -u, y: t > 146 ? -5 * u : -2 * u }, look: 1, eyes: t > 146 ? 'happy' : 'open' })
    const claw = clawAt(s, head, 1, reach)
    line(p, claw, { x: claw.x + 5 * u, y: claw.y - 2 * u }, 0x14101f, Math.max(1, u - 1))
    p.rect(claw.x + 5 * u, claw.y - 2 * u - 1, u, u, 0xffffff)
    if (t > 96 && t < 156) for (let i = 0; i < 9; i++) {
      const age = (s.tick + i * 3) % 14
      const a = i * 0.7
      p.rect(table.x + Math.cos(a) * age * u * 0.8, brim - 2 * u - Math.abs(Math.sin(a)) * age * u * 0.7, u, u, [0xffd23d, 0xff9ff0, 0x9fe8ff][i % 3]!)
    }
    // The end is said lower down, clear of what came out.
    return { head: out > 0 ? { x, y: head.y + 10 * u } : head }
  },
}
