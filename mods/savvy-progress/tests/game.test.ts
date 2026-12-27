import { describe, expect, test } from 'claude-code/testing'

import { LIVES, canRestart, newGame, stepGame } from '../hooks/scene/game'
import type { Game } from '../hooks/scene/game'
import { newWorld, step } from '../hooks/scene/world'
import type { World } from '../hooks/scene/world'

const start = (): [World, Game] => {
  const w = newWorld(66, 44, 'space')
  Object.assign(w, { hand: 1e6, playing: 1e6 })
  return [w, { ...newGame(0), shield: 0 }]
}
const foe = (x: number, y: number) => ({ x, y, home: y, kind: 0, life: 3, flash: 0, scale: 1, isBig: false })

describe('game', () => {
  test('a player who does nothing loses five lives, one hit at a time, and the game ends', () => {
    const [w, g] = start()
    let least = LIVES
    let frames = 0
    while (g.over === null && frames < 6000) {
      step(w, false)
      stepGame(w, g)
      expect(g.lives === least || g.lives === least - 1).toBe(true)
      least = g.lives
      frames++
    }
    expect(g.over).toBe(0)
    expect(g.lives).toBe(0)
    // Long enough to be a game: over ten seconds even for somebody asleep.
    expect(frames).toBeGreaterThan(90)
    expect(canRestart(g)).toBe(false)
    for (let i = 0; i < 12; i++) stepGame(w, g)
    expect(canRestart(g)).toBe(true)
  })

  test('running into a foe costs one life, and nothing hurts right after', () => {
    const [w, g] = start()
    w.foes = [foe(13, w.y)]
    stepGame(w, g)
    expect(g.lives).toBe(4)
    w.foes = [foe(13, w.y)]
    stepGame(w, g)
    expect(g.lives).toBe(4)
  })

  test('eight down brings the big one; that one down is the next level and a heart', () => {
    const [w, g] = start()
    g.lives = 2
    for (let i = 0; i < 8; i++) {
      w.downed = [false]
      stepGame(w, g)
    }
    expect(w.trouble).toBe(1)
    expect(g.points).toBe(80)
    w.downed = [false]
    stepGame(w, g)
    expect(g.level).toBe(1)
    w.downed = [true]
    stepGame(w, g)
    expect(g.level).toBe(2)
    expect(g.points).toBe(140)
    w.downed = []
    w.foes = []
    for (let i = 0; i < 80; i++) stepGame(w, g)
    expect(g.lives).toBe(3)
  })

  test('with the hands off, the crab flies and no life is lost', () => {
    const [w, g] = start()
    w.hand = 0
    for (let i = 0; i < 600; i++) {
      step(w, false)
      stepGame(w, g)
    }
    expect(g.lives).toBe(LIVES)
    expect(g.points).toBe(0)
  })
})
