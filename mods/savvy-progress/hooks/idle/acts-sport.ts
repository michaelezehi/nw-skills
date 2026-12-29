// The acts with sweat in them. Every act is drawn from its frame alone, so any frame can be drawn
// again, and its dice (`roll`) decide how it ends.
import type { Act } from './acts'
import { ball, bounce, clamp, clawAt, crab, disc, ease, line, reachTo, roll, stamp } from './rig'
import type { Spot } from './rig'

const BALLS = [0xff4d6d, 0x3dd6ff, 0xffd23d, 0x5ddf8a, 0xb48cff]
const LINE = 0x2a1720

const isDropped = (s: { seed: number }): boolean => roll(s, 1) < 0.45

export const juggle: Act = {
  name: 'juggle',
  title: 'Juggling',
  frames: 180,
  places: ['hall', 'beach', 'meadow', 'city', 'reef', 'moon', 'snow'],
  start: ['Watch this.', 'No agents out. So, this.', 'I have been practising.', 'Three is easy. Watch.'],
  middle: ['Do not clap yet.', 'Eyes on the red one.', 'Still going.', 'Look, no bugs.'],
  end: s => (isDropped(s) ? ['You saw nothing.', 'That one was a test.', 'It slipped. On purpose.'] : ['Thank you, thank you.', 'All caught.', 'And that is the show.']),
  draw(s) {
    const { t, u, ground } = s
    const n = 3 + Math.floor(roll(s, 2) * 3)
    const half = 9 + n
    const over = s.frames - 46
    const head = { x: Math.round(s.w * 0.38), y: ground - 8 * u }
    const hand = (side: number): Spot => ({ x: head.x + side * 6 * u, y: head.y + 3.4 * u })
    const high = clamp(hand(1).y - 6, 6 * u, 17 * u)
    const dip = { left: 0, right: 0 }
    const balls: { at: Spot; color: number }[] = []
    const held = { left: 0, right: 0 }
    let first = Infinity
    const lands = Array.from({ length: n }, (_, i) => {
      const shift = (i * 2 * half) / n
      const leg = Math.floor((over + shift) / half)
      const at = (leg + 1) * half - shift
      first = Math.min(first, at)
      return { shift, at, side: leg % 2 === 0 ? 1 : -1 }
    })
    lands.forEach(({ shift, at, side }, i) => {
      const color = BALLS[i % BALLS.length]!
      if (t >= at) {
        const to = hand(side)
        if (isDropped(s) && at === first) {
          const gone = t - at
          balls.push({ at: { x: to.x + side * gone * 0.7 * u, y: ground - u - bounce(gone, ground - to.y) }, color })
          return
        }
        const under = side < 0 ? held.left++ : held.right++
        balls.push({ at: { x: to.x, y: to.y - 2 * u - under * 2.4 * u }, color })
        return
      }
      const f = ((t + shift) % half) / half
      const from = hand(Math.floor((t + shift) / half) % 2 === 0 ? -1 : 1)
      const to = hand(Math.floor((t + shift) / half) % 2 === 0 ? 1 : -1)
      balls.push({ at: { x: from.x + (to.x - from.x) * f, y: from.y - high * 4 * f * (1 - f) - u }, color })
      const push = Math.max(0, 1 - Math.min(f, 1 - f) * half * 0.5) * u
      if ((f > 0.5) === to.x > from.x) dip.right = Math.max(dip.right, push)
      else dip.left = Math.max(dip.left, push)
    })
    const isOops = isDropped(s) && t > first
    const isDone = t > first + half
    crab(s, head.x, ground, {
      left: { x: -u, y: 0.4 * u + dip.left },
      right: { x: u, y: 0.4 * u + dip.right },
      look: isOops ? 1 : t < over ? Math.sin(t / 4) : 0,
      eyes: isOops ? 'wide' : isDone ? 'happy' : 'open',
    })
    for (const b of balls) ball(s, b.at.x, b.at.y, b.color)
    return { head }
  },
}

const BUMPS: Record<string, { art: readonly string[]; inks: Record<string, number> }> = {
  desert: { art: ['..g..', 'g.g.g', 'ggGgg', '..g..', '..G..'], inks: { g: 0x3f9a5a, G: 0x2c7443 } },
  meadow: { art: ['.bbbb.', 'bbBbow', 'bBbbbo'], inks: { b: 0x8a5a3c, B: 0x6b4229, o: 0xd9a46a, w: 0xf0c990 } },
  snow: { art: ['.www.', '.kwk.', '.wow.', 'rrrrr', 'wwwww', 'wwwww'], inks: { w: 0xffffff, k: 0x1b1014, o: 0xff9a3d, r: 0xff4d6d } },
  city: { art: ['..o..', '.www.', '.ooo.', 'ooooo'], inks: { o: 0xff7a3d, w: 0xffffff } },
}

const PACE = 1.5
const JUMP = 14
const isTripped = (s: { seed: number }): boolean => roll(s, 3) < 0.5
const runOver = (s: { frames: number }): number => s.frames - 48

export const run: Act = {
  name: 'run',
  title: 'Out for a run',
  frames: 210,
  places: ['desert', 'meadow', 'snow', 'city'],
  start: ['Back in a minute.', 'Legs day. All of them.', 'Just once round the block.', 'It is quiet. Off I go.'],
  middle: ['Who left that there?', 'New record, surely.', 'I can do this all day.'],
  end: s => (isTripped(s) ? ['It jumped at me.', 'Ow. Worth it.', 'Who put that there?'] : ['Need a minute.', 'Right. Where was I?', 'That is enough of that.']),
  far: s => Math.min(s.t, runOver(s)) * PACE * s.u + (isTripped(s) ? 0 : 8 * s.u * (1 - (1 - ease(s.t, runOver(s), runOver(s) + 12)) ** 2)),
  draw(s) {
    const { t, u, p, ground } = s
    const over = runOver(s)
    const reach = over * PACE * u
    const x = Math.round(s.w * 0.24)
    const gone = this.far!(s)
    const spots: number[] = []
    for (let at = 40 * u, k = 0; at < reach + s.w; k++, at += (30 + roll(s, 20 + k) * 20) * u) {
      // Nothing stands where the run ends, but for what ends it.
      if (at < reach - 14 * u || at > reach + 34 * u) spots.push(at)
    }
    let hop = 0
    for (const at of spots) {
      const f = ((t - at / (PACE * u)) + JUMP / 2) / JUMP
      if (t < over && f > 0 && f < 1) hop = 4 * f * (1 - f) * clamp(13 * u, 0, ground - 9 * u)
    }
    if (isTripped(s)) spots.push(reach + 7 * u)
    const bump = BUMPS[s.place] ?? BUMPS.desert!
    for (const at of spots) stamp(p, bump.art, bump.inks, Math.round(x + at - gone), ground - (bump.art.length * u) / 2 + 1, u)

    const isDown = isTripped(s) && t >= over
    const since = t - over
    const back = isDown ? ease(since, 0, 8) * 5 * u : 0
    const head = crab(s, x - back, ground, {
      step: t < over ? (hop ? 0 : t / 1.5) : undefined,
      hop: isDown && since < 9 ? 4 * (since / 9) * (1 - since / 9) * 5 * u : hop,
      isSat: isDown && since >= 9,
      squash: t < over || isDown ? 0 : (Math.sin(s.tick / 2) + 1) * 0.5 * u,
      left: hop ? { x: 0, y: -2 * u } : { x: 0, y: Math.sin(t) * u },
      right: hop ? { x: 0, y: -2 * u } : { x: 0, y: -Math.sin(t) * u },
      look: 1,
      hat: 'band',
      eyes: isDown ? 'shut' : hop ? 'wide' : 'open',
    })
    if (t < over && !hop && t % 3 === 0) p.rect(x - 7 * u, ground - 1, u, 1, 0xffffff)
    if (isDown) {
      for (let i = 0; i < 3; i++) {
        const a = s.tick / 3 + (i * Math.PI * 2) / 3
        p.rect(Math.round(head.x + Math.cos(a) * 6 * u), Math.round(head.y - 2 * u + Math.sin(a) * 1.5 * u), u, u, 0xffe27a)
      }
    }
    const score = String(Math.floor(Math.min(t, over) * 3.7)).padStart(5, '0')
    const text = `HI ${String(600 + Math.floor(roll(s, 9) * 900)).padStart(5, '0')}  ${score}`
    return { head, plates: [{ side: 1, text }] }
  },
}

const isLetGo = (s: { seed: number }): boolean => roll(s, 4) < 0.45

export const lift: Act = {
  name: 'lift',
  title: 'Lifting',
  frames: 200,
  places: ['beach', 'hall', 'city', 'moon', 'room'],
  start: ['Arm day. Both of them.', 'Warming up.', 'Light one first.'],
  middle: ['Breathe.', 'One more.', 'Feel that?'],
  end: s => (isLetGo(s) ? ['The floor is fine.', 'I meant to do that.'] : ['Easy.', 'Personal best.', 'And hold it there.']),
  draw(s) {
    const { t, u, p, ground } = s
    const REP = 24
    const last = s.frames - 80
    const reps = Math.min(Math.floor(last / REP), Math.floor((t + 8) / REP))
    const at = t % REP
    // The last one goes up slowly and shakes.
    const up = t < last ? ease(at, 3, 11) - ease(at, 15, 22) : ease(t, last + 4, last + 36)
    const strain = t > last + 4 && t < last + 44 ? Math.round(Math.sin(t * 2.4)) : 0
    const dropAt = last + 46
    const isGone = isLetGo(s) && t >= dropAt
    const head = { x: Math.round(s.w * 0.4), y: ground - 8 * u }
    const squash = t < last + 40 ? (1 - up) * u * 0.8 : 0
    const barY = head.y + 3.4 * u - up * 7.6 * u + squash
    const bar = { x: head.x + strain, y: isGone ? ground - 3 * u - bounce(t - dropAt, ground - 3 * u - (head.y - 4.2 * u)) : barY }
    const jolt = isGone && t - dropAt > 4 && t - dropAt < 9 ? 1 : 0
    const claws = isGone ? { left: { x: -2 * u, y: -3 * u }, right: { x: 2 * u, y: -3 * u } } : { left: reachTo(s, { x: head.x, y: head.y + squash }, -1, { x: bar.x - 5.5 * u, y: barY }), right: reachTo(s, { x: head.x, y: head.y + squash }, 1, { x: bar.x + 5.5 * u, y: barY }) }
    const barbell = (): void => {
      p.rect(Math.round(bar.x - 12 * u), Math.round(bar.y - u / 2), 24 * u, Math.max(1, u), 0xd7dcec)
      for (const side of [-1, 1]) {
        for (const [d, tall, color] of [[9.5, 6, 0xff4d6d], [11, 4.4, 0x3f7ae0]] as const) {
          const [px, py] = [Math.round(bar.x + side * d * u - u * 0.75), Math.round(bar.y - (tall * u) / 2)]
          p.rect(px - 1, py - 1, Math.round(1.5 * u) + 2, Math.round(tall * u) + 2, LINE)
          p.rect(px, py, Math.round(1.5 * u), Math.round(tall * u), color)
        }
      }
    }
    if (!isGone) barbell()
    crab(s, head.x + (isGone ? 0 : strain), ground + jolt, { ...claws, squash, hat: 'band', eyes: isGone ? 'wide' : t > last + 4 && t < last + 40 ? 'shut' : t >= last + 40 ? 'happy' : 'open' })
    if (isGone) barbell()
    if (strain) for (const side of [-1, 1]) p.rect(head.x + side * (6 * u + (t % 6)), head.y - u + (t % 6), 1, 2, 0x9fe8ff)
    if (jolt) for (let i = 0; i < 8; i++) p.rect(head.x + (i - 3.5) * 4 * u, ground - 2 - (i % 3), u, u, 0xe9dcc4)
    const count = reps + (t > last + 38 ? 1 : 0)
    return { head, plates: [{ side: -1, text: `REPS ${String(count + 5).padStart(2, '0')}` }] }
  },
}

const SHOTS = 4
const isIn = (s: { seed: number }, i: number): boolean => roll(s, 30 + i) < 0.62
const scored = (s: { seed: number }): number => Array.from({ length: SHOTS }, (_, i) => isIn(s, i)).filter(Boolean).length

export const hoops: Act = {
  name: 'hoops',
  title: 'Shooting hoops',
  frames: 200,
  places: ['city', 'beach', 'hall', 'moon'],
  start: ['From way out.', 'Best of four.', 'Watch the wrist.'],
  middle: ['Wind was wrong.', 'Next one is in.', 'Call that a warm up.'],
  end: s => (scored(s) === SHOTS ? ['Every single one.', 'Could not miss.'] : scored(s) === 0 ? ['The hoop moved.', 'Not my game.'] : [`${scored(s)} of ${SHOTS}. I will take it.`, 'We count the good ones.']),
  draw(s) {
    const { t, u, p, ground, w } = s
    const EACH = 40
    const FLY = 15
    const x = Math.round(w * 0.24)
    const rim = { x: Math.round(Math.min(w - 13 * u, x + 38 * u)), y: Math.max(9 + u, ground - 17 * u) }
    p.rect(rim.x + 5 * u, rim.y - 2 * u, u, ground - rim.y + 2 * u, 0x8c93b8)
    p.rect(rim.x + 4 * u, rim.y - 6 * u, u, 8 * u, 0xf3f6ff)
    p.rect(rim.x + 4 * u, rim.y - 3 * u, u, 3 * u, 0xff5d5d)

    const shot = Math.min(SHOTS - 1, Math.floor(t / EACH))
    const at = t - shot * EACH
    const wind = ease(at, 4, 11) - ease(at, 12, 15)
    const head = { x, y: ground - 8 * u }
    const isUp = at >= 12 && at < 22
    const raise: Spot = { x: isUp ? 2 * u : u, y: isUp ? -6 * u : -2.5 * u + wind * 2 * u }
    const hand = clawAt(s, head, 1, raise)
    let from = { x: hand.x, y: hand.y - 2 * u }
    if (at >= 13) {
      from = { x: x + 7 * u, y: head.y - 5 * u }
      const f = (at - 13) / FLY
      const isGood = isIn(s, shot)
      const to = { x: rim.x + (isGood ? 0 : 3.4 * u), y: rim.y - (isGood ? 0 : u) }
      // As high as the picture lets it go and still be seen.
      const arch = clamp((from.y + to.y) / 2 - 3 * u, 3 * u, 11 * u)
      if (f <= 1) from = { x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f - arch * 4 * f * (1 - f) }
      else {
        const gone = at - 13 - FLY
        const drop = ground - 1.5 * u - to.y
        from = { x: to.x + (isGood ? gone * 0.1 * u : -gone * 1.1 * u), y: ground - 1.5 * u - bounce(gone, drop, 6) }
      }
    }
    const isShown = at < 13 + FLY + 12 || t >= s.frames
    const isThrough = isIn(s, shot) && at >= 13 + FLY && at < 13 + FLY + 5
    crab(s, x, ground, { left: { x: 0, y: isUp ? -3 * u : wind * u }, right: raise, squash: wind * u, hop: isUp ? 4 * ((at - 12) / 10) * (1 - (at - 12) / 10) * 2 * u : 0, look: 1, hat: 'band', eyes: isThrough ? 'happy' : 'open' })
    if (isShown) {
      disc(p, from.x, from.y, 1.5 * u + 1, LINE)
      disc(p, from.x, from.y, 1.5 * u, 0xf08a3c)
      p.rect(Math.round(from.x - u), Math.round(from.y), 2 * u, 1, 0x7a3f16)
    }
    // The near side of the rim and its net, over the ball.
    p.rect(rim.x - 3 * u, rim.y, 7 * u, Math.max(1, u - 1), 0xff7a3d)
    const sway = isThrough ? u : 0
    for (let i = 0; i <= 3; i++) for (let k = 1; k <= 4 * u; k++) if (k % 2) p.set(rim.x - 3 * u + i * 2 * u + ((k * 0.5 * (1.5 - i)) / 2) * (u / 2) + sway * (k % 3 ? 0 : 1), rim.y + k, 0xffffff)
    const made = Array.from({ length: SHOTS }, (_, i) => i).filter(i => isIn(s, i) && t >= i * EACH + 13 + FLY).length
    return { head, plates: [{ side: -1, text: `IN ${made}/${shot + (at >= 13 + FLY ? 1 : 0)}` }] }
  },
}

export const skate: Act = {
  name: 'skate',
  title: 'Skating',
  frames: 200,
  places: ['city', 'beach', 'meadow', 'moon'],
  start: ['Dropping in.', 'Learned this last week.', 'Stand back.'],
  middle: ['Big air.', 'Look at that.', 'Higher this time.'],
  end: () => ['Landed it.', 'Nobody filmed that?', 'Four out of four legs.'],
  draw(s) {
    const { t, u, p, ground, w } = s
    const mid = Math.round(w / 2)
    const flat = Math.min(9 * u, w * 0.16)
    const r = Math.min(10 * u, w * 0.46 - flat, ground * 0.34)
    const edge = flat + (r * Math.PI) / 2
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - mid) - flat
      if (d <= 0) continue
      const y = Math.round(d >= r ? ground - r : ground - (r - Math.sqrt(r * r - d * d)))
      if (d > r + 7 * u) continue
      p.rect(x, y, 1, ground - y + 1, x % 6 === 0 ? 0x7f5435 : 0xa9713f)
      p.rect(x, y, 1, Math.max(1, u - 1), 0xf0c27a)
    }
    for (const side of [-1, 1]) p.rect(mid + side * (flat + r) - (side < 0 ? 1 : 0), Math.round(ground - r) - 1, 2, 2, 0xdfe3f2)

    const over = s.frames - 50
    const size = (edge * 0.8 + ease(t, 0, 90) * (edge * 0.2 + clamp(ground - r - 15 * u, 1.5 * u, 9 * u))) * (1 - ease(t, over, over + 26))
    const along = -size * Math.cos((t / 46) * Math.PI * 2)
    const side = along < 0 ? -1 : 1
    const far = Math.abs(along)
    const turn = clamp((far - flat) / r, 0, Math.PI / 2)
    const air = Math.max(0, far - edge)
    const wheel = { x: mid + side * (Math.min(far, flat) + r * Math.sin(turn)), y: ground - r * (1 - Math.cos(turn)) - air }
    // On the wall the board stands against it; in the air it is level under the feet again.
    const tilt = turn * 0.6 * Math.max(0, 1 - air / (3 * u))
    const board = { x: wheel.x - side * Math.sin(turn) * 2.5 * u - (air > 0 ? side * Math.min(air, 3 * u) : 0), y: wheel.y - u - Math.cos(turn) * u * 0.4 }
    const isAir = air > 2 * u
    const head = crab(s, board.x - side * Math.sin(tilt) * 3 * u, board.y - Math.sin(tilt) * 1.5 * u, {
      left: { x: 0, y: isAir ? -4 * u : -u + Math.sin(t / 3) * u * 0.5 },
      right: { x: 0, y: isAir ? -4 * u : -u - Math.sin(t / 3) * u * 0.5 },
      look: Math.sin((t / 46) * Math.PI * 2) > 0 ? 1 : -1,
      squash: isAir ? 0 : u * 0.6,
      hat: 'cap',
      eyes: isAir ? 'wide' : t > over + 26 ? 'happy' : 'open',
    })
    const lean = { x: Math.cos(tilt) * 5 * u, y: -side * Math.sin(tilt) * 5 * u }
    line(p, { x: board.x - lean.x, y: board.y - lean.y }, { x: board.x + lean.x, y: board.y + lean.y }, LINE, u + 1)
    line(p, { x: board.x - lean.x, y: board.y - lean.y }, { x: board.x + lean.x, y: board.y + lean.y }, 0xff4fa3, u)
    for (const f of [-0.6, 0.6]) p.rect(Math.round(board.x + lean.x * f - u / 2), Math.round(board.y + lean.y * f + u / 2), u, u, 0xf3f6ff)
    return { head, plates: isAir ? [{ side: -1, text: `AIR ${Math.round(air * 7)}`, color: 0xffe27a }] : [] }
  },
}
