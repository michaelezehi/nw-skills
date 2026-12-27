import { describe, expect, mock, test } from 'claude-code/testing'
import type { RenderPropsOf } from 'claude-code'

import { landFor } from '../hooks/scene'
import { isCalm, moveTo, newWorld, paint, step } from '../hooks/scene/world'
import type { LandName } from '../types'

const LANDS: LandName[] = ['space', 'reef', 'meadow', 'city']
const mountPane = ($: Parameters<Parameters<typeof test>[1]>[0], bodyRows: number) =>
  $.ui.mount({
    plugin: 'savvy-progress',
    surface: 'terminal',
    component: 'Pane',
    requestId: 'savvy-agents',
    props: { title: 'Agents', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows } } as unknown as RenderPropsOf['Pane'],
  } as never)

const words = (cells: string): Uint32Array => {
  const raw = atob(cells)
  return new Uint32Array(Uint8Array.from(raw, c => c.charCodeAt(0)).buffer)
}

describe('scene', () => {
  test('every place shoots foes down, at any size, inside the colours a terminal picture may hold', () => {
    for (const land of LANDS) {
      for (const [w, h] of [[36, 18], [66, 44], [120, 60]] as const) {
        const world = newWorld(w, h, land)
        for (let i = 0; i < 400; i++) {
          if (i === 200) world.trouble = 1
          step(world, true)
          if (i % 20) continue
          const cells = words(paint(world))
          expect(cells.length).toBe(w * (h / 2) * 3)
          const pairs = new Set<string>()
          for (let k = 0; k < cells.length; k += 3) pairs.add(`${cells[k + 1]}/${cells[k + 2]}`)
          expect(pairs.size).toBeLessThan(1024)
        }
        expect(world.score).toBeGreaterThan(1)
        expect(world.sparks.length).toBeLessThan(91)
      }
    }
  })

  test('when the work ends it finishes the fight and comes to rest', () => {
    const world = newWorld(60, 40, 'space')
    for (let i = 0; i < 60; i++) step(world, true)
    let left = 0
    while (!isCalm(world) && left < 300) {
      step(world, false)
      left++
    }
    expect(isCalm(world)).toBe(true)
    expect(left).toBeLessThan(200)
  })

  test('a new place wipes in, then the old one is gone', () => {
    const world = newWorld(60, 40, 'space')
    moveTo(world, 'reef')
    expect(world.from).toBe('space')
    for (let i = 0; i < 20; i++) step(world, true)
    expect(world.from).toBe(null)
  })

  test('the place suits the work', () => {
    expect(landFor('Read')).toBe('reef')
    expect(landFor('mcp__codegraph__codegraph_explore')).toBe('reef')
    expect(landFor('Edit')).toBe('meadow')
    expect(landFor('Bash')).toBe('space')
    expect(landFor('WebSearch')).toBe('city')
    expect(landFor('Agent')).toBe('city')
  })

  test('it fills the free rows of a tall pane, stays out of a short one, and /scene off removes it', async ($, on) => {
    const clock = mock.clock(on)
    mock.store(on)
    on('session.cwd', () => ({ value: '/work' }))
    const tall = await mountPane($, 50)
    expect(await tall.find({ key: 'scene' })).toBeDefined()
    await tall.unmount()
    const short = await mountPane($, 20)
    expect(await short.find({ key: 'scene' })).toBeUndefined()
    await short.unmount()

    await $.command.run({ command: 'scene', args: 'off' } as never)
    await clock.settle()
    expect(await (await mountPane($, 50)).find({ key: 'scene' })).toBeUndefined()
  })
})
