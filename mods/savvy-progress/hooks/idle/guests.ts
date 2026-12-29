// Somebody passing through behind the act, now and then: it has nothing to do with it.
import type { Inks } from '../scene/pixels'

import type { PlaceName } from './places'
import { roll } from './rig'
import type { Stage } from './rig'

type Guest = { frames: readonly (readonly string[])[]; inks: Inks; places: readonly PlaceName[]; pace: number; young?: number; up?: number }

const GUESTS: readonly Guest[] = [
  {
    frames: [['.gg......', 'ykgg.....', '.ggwwwww.', '..wwwwwww', '..wwwwww.', '...o..o..'], ['.gg......', 'ykgg.....', '.ggwwwww.', '..wwwwwww', '..wwwwww.', '....oo...']],
    inks: { g: 0x2f8f5a, y: 0xffb52e, k: 0x1b1014, w: 0xf1e9dc, o: 0xff8a2d }, places: ['meadow', 'beach', 'snow', 'city'], pace: 0.55, young: 3,
  },
  {
    frames: [['k.k..bbb..', '.kk.bBbBb.', '.yy.bbBbb.', 'yyyyyyyyyy'], ['k.k..bbb..', '.kk.bBbBb.', '.yy.bbBbb.', '.yyyyyyyyy']],
    inks: { k: 0x5a4632, y: 0xd9b77a, b: 0xb5623f, B: 0x7f3f28 }, places: ['meadow', 'desert', 'beach', 'reef'], pace: 0.16,
  },
  {
    frames: [['k.k......k', 'kkk.....k.', 'yky.kkkkk.', 'kkkkkkkkk.', '..kkkkkkk.', '..k.k.k.k.'], ['k.k.....k.', 'kkk......k', 'yky.kkkkk.', 'kkkkkkkkk.', '..kkkkkkk.', '...k.kk.k.']],
    inks: { k: 0x2b2436, y: 0xffe27a }, places: ['city', 'room', 'hall'], pace: 0.7,
  },
  {
    frames: [['....ggg....', '...gkgkg...', '..vvvvvvv..', 'vvvyvvvyvvv', '..uuuuuuu..'], ['....ggg....', '...gkgkg...', '..vvvvvvv..', 'vyvvvyvvvyv', '..uuuuuuu..']],
    inks: { g: 0x8dffb0, k: 0x12301c, v: 0xb9a6ff, y: 0xffe96b, u: 0x6d55c9 }, places: ['moon', 'desert'], pace: 0.8, up: 0.24,
  },
]

/** Three acts in five have a guest, when one lives there. */
export function drawGuest(s: Stage): void {
  if (roll(s, 300) > 0.6) return
  const here = GUESTS.filter(g => g.places.includes(s.place))
  const guest = here[Math.floor(roll(s, 301) * here.length)]
  const since = s.t - 20 - Math.floor(roll(s, 302) * 40)
  if (!guest || since < 0) return
  const art = guest.frames[(s.tick >> 2) % guest.frames.length]!
  const x = s.w + 6 - since * guest.pace
  if (guest.up) return s.p.sprite(art, guest.inks, x, s.h * guest.up + Math.sin(s.tick / 6) * 2)
  s.p.sprite(art, guest.inks, x, s.ground - art.length / 2 + 1)
  for (let i = 0; i < (guest.young ?? 0); i++) {
    const at = Math.round(x + 9 + i * 6)
    const bob = (s.tick + i * 3) % 8 < 4 ? 0 : 1
    s.p.rect(at, s.ground - 3 - bob, 3, 2, 0xffd84d)
    s.p.set(at, s.ground - 4 - bob, 0xffd84d)
    s.p.set(at - 1, s.ground - 4 - bob, 0xff8a2d)
  }
}
