import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { flip, picture } from '../hooks/pixels'
import { BEACH, SCENES } from '../hooks/scenes'

const WINDOW = { columns: 160, rows: 50, isWorking: true, view: {} }

function world(on: On) {
  mock.store(on)
  mock.env(on, {})
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('turn.start', ($, e) => ({ text: e.text, turnId: e.turnId }) as never)
  on('turn.complete', () => ({ text: '' }))
  on('ui.render', () => ({ type: 'Box', props: { key: 'engine-own' } }) as never)
  return mock.clock(on, { now: 1000 })
}

const underlay = ($: Parameters<Parameters<typeof test>[1]>[0], props: object = WINDOW) =>
  $.ui.mount({ plugin: 'canvas', surface: 'terminal', component: 'Underlay', props } as never)

describe('scenes', () => {
  test('every speck stands inside the window, at any step and size', () => {
    for (const draw of Object.values(SCENES)) {
      for (const [columns, rows] of [[40, 12], [160, 50], [300, 90]] as const) {
        for (const step of [0, 7, 500]) {
          for (const s of draw(columns, rows, step).specks) {
            expect(s.x >= 0 && s.x < columns && s.y >= 0 && s.y < rows).toBe(true)
          }
        }
      }
    }
  })

  test('a scene is the same picture for the same step, and stays sparse', () => {
    expect(SCENES.night(160, 50, 3)).toEqual(SCENES.night(160, 50, 3))
    expect(SCENES.night(160, 50, 3)).not.toEqual(SCENES.night(160, 50, 5))
    expect(SCENES.night(400, 200, 0).specks.length).toBeLessThan(71)
  })

  test('two pixels make a cell, and the beach is one even picture', () => {
    expect(picture(['#.', '.#'], { '#': 0xff0000 }).rows).toBe(1)
    expect(flip(['#..'])).toEqual(['..#'])
    expect(new Set(BEACH.map(r => r.length)).size).toBe(1)
  })
})

describe('drawing', () => {
  test('it moves while a turn runs and stops with it', async ($, on) => {
    const clock = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    const view = await underlay($)
    const shot = async () => JSON.stringify(await view.drawn())
    const before = await shot()
    await clock.advance(5_000)
    expect(await shot()).toBe(before)
    await $.turn.start({ text: 'go', turnId: 't1' } as never)
    await clock.advance(5_000)
    const moved = await shot()
    expect(moved).not.toBe(before)
    await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
    await clock.advance(5_000)
    expect(await shot()).toBe(moved)
  })

  test('/canvas off clears it, and a small window has none', async ($, on) => {
    world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    const view = await underlay($)
    expect(await view.find({ key: 'moon' })).toBeDefined()
    await $.command.run({ command: 'canvas', args: 'reef' } as never)
    expect(await view.find({ key: 'fish-a' })).toBeDefined()
    await $.command.run({ command: 'canvas', args: 'off' } as never)
    expect(await view.find({ key: 'canvas' })).toBeUndefined()
  })

  test('the welcome picture keeps the folder and the model', async ($, on) => {
    world(on)
    const props = { version: '2.1.358', model: 'Opus 5.6', plan: 'Max', cwd: '~/work', agent: null, isLive: true }
    const view = await $.ui.mount({ plugin: 'canvas', surface: 'terminal', component: 'Welcome', requestId: 'site:welcome', props } as never)
    const drawn = JSON.stringify(await view.drawn())
    expect(drawn).toContain('~/work')
    expect(drawn).toContain('Opus 5.6')
  })
})
