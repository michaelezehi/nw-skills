import { describe, expect, mock, test } from 'claude-code/testing'
import type { RenderPropsOf } from 'claude-code'

import { ACTS, NAP } from '../hooks/idle/acts'
import { canvasOf } from '../hooks/idle/edge'
import { REST, cutTo, isOver, lineAt, newShow, paintShow, stepShow } from '../hooks/idle/show'
import { DEFAULT } from '../hooks/cells'

const paneOf = (bodyRows: number): never =>
  ({
    plugin: 'savvy-progress',
    surface: 'terminal',
    component: 'Pane',
    requestId: 'savvy-agents',
    props: { title: 'Agents', isFocused: false, bodyColumns: 70, placement: 'dock', scroll: { offset: 0, bodyRows } } as unknown as RenderPropsOf['Pane'],
  }) as never

const words = (cells: string): Uint32Array => new Uint32Array(Uint8Array.from(atob(cells), c => c.charCodeAt(0)).buffer)

type Mocks = Parameters<typeof mock.clock>[0]
function site(on: Mocks): { count: () => number } {
  let blits = 0
  mock.store(on)
  on('session.cwd', () => ({ value: '/work' }))
  on('ui.panes', () => ({ value: [] }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('ui.blit', ($, e) => {
    if (e.key === 'scene') blits++
    return { value: {} } as never
  })
  on('tool.call', () => ({ result: 'ok' }) as never)
  return { count: () => blits }
}
type Panel = {
  find: (e: object) => Promise<unknown>
  press: (e: object) => Promise<void>
  pointer: (e: object) => Promise<void>
  setWindowFocused: (isFocused: boolean) => Promise<void>
  setMotionReduced: (isReduced: boolean) => Promise<void>
}
const turnDone = { answer: 'done', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never

describe('idle show', () => {
  for (const [w, h] of [[36, 20], [66, 44], [160, 60]] as const) {
    test(`every act draws in each of its places at ${w} by ${h}, inside the colours a picture may hold`, () => {
      for (const act of [...ACTS, NAP]) {
        act.places.forEach((place, i) => {
          const show = newShow(i + 3, act.name)
          Object.assign(show, { place, wipe: 0 })
          for (let t = 0; t <= act.frames; t += 57) {
            Object.assign(show, { t, tick: t * 2 })
            const cells = words(paintShow(show, w, h))
            expect(cells.length).toBe(w * (h / 2) * 3)
            const pairs = new Set<number>()
            for (let k = 0; k < cells.length; k += 3) pairs.add(cells[k + 1]! * 0x2000000 + cells[k + 2]!)
            expect(pairs.size).toBeLessThan(1024)
          }
        })
      }
    })
  }

  test('the canvas is a ragged patch: bare corners, uneven sides, another shape for another act', () => {
    const [w, h] = [90, 60]
    const shapes = [3, 8, 21].map(seed => canvasOf(w, h, 2, seed))
    for (const on of shapes) {
      expect(on[0]! + on[w - 1]!).toBe(0)
      const covered = on.reduce((n, v) => n + v, 0) / on.length
      expect(covered > 0.7 && covered < 0.95).toBe(true)
      const lefts = new Set(Array.from({ length: h }, (_, y) => on.subarray(y * w, (y + 1) * w).findIndex((v, x) => v === 1 && x > 1)))
      expect(lefts.size).toBeGreaterThan(3)
    }
    expect(shapes[0]!.join('')).not.toBe(shapes[1]!.join(''))
    const show = newShow(3, 'juggle')
    show.wipe = 0
    const cells = words(paintShow(show, w, h))
    expect([cells[1], cells[2]]).toEqual([DEFAULT, DEFAULT])
  })

  test('each act is painted on, plays, rests, and none comes back before all have been', () => {
    const show = newShow(11)
    const seen: string[] = []
    for (let i = 0; i < ACTS.length; i++) {
      seen.push(show.act.name)
      const said = new Set<string>()
      let beats = 0
      while (!isOver(show)) {
        stepShow(show)
        const line = lineAt(show)
        if (line) said.add(line.text)
        beats++
      }
      expect(beats).toBe(show.act.frames + REST)
      expect(said.size).toBe(3)
      expect(show.wipe).toBe(0)
      cutTo(show, 100 + i * 13)
    }
    expect(new Set(seen).size).toBe(ACTS.length)
    expect(show.act.name).not.toBe(seen.at(-1))
  })

  test('the dice change how an act goes: its place, its words and its ending', () => {
    const shows = Array.from({ length: 30 }, (_, i) => newShow(i * 7 + 1, 'juggle'))
    expect(new Set(shows.map(s => s.place)).size).toBeGreaterThan(4)
    const ends = shows.map(s => lineAt({ ...s, t: s.act.frames })!.text)
    expect(ends.some(l => /slipped|test|nothing/.test(l)) && ends.some(l => /Thank|caught|show/.test(l))).toBe(true)
  })

  test('it plays while nobody works, hands the picture to the scene for the work, and opens on a new act after', async ($, on) => {
    const clock = mock.clock(on, { now: 5_000 })
    const { count } = site(on)
    const panel = (await $.ui.mount(paneOf(50))) as unknown as Panel
    expect(await panel.find({ key: 'scene' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: 'No agents out' })).toBeUndefined()
    const titleNow = async (): Promise<string | undefined> => {
      for (const act of ACTS) if (await panel.find({ type: 'Text', text: `${act.title} · click to play` })) return act.title
      return undefined
    }
    const first = await titleNow()
    expect(first).toBeDefined()
    await clock.advance(3_000)
    expect(count()).toBeGreaterThan(20)

    await $.tool.call({ tool: 'Read', file_path: '/work/a.ts' })
    await clock.settle()
    expect(await titleNow()).toBeUndefined()
    expect(await panel.find({ key: 'scene-next' })).toBeDefined()

    await $.turn.complete(turnDone)
    await clock.settle()
    const second = await titleNow()
    expect(second).toBeDefined()
    expect(second).not.toBe(first)
    await panel.press({ key: 'idle-next' })
    await clock.settle()
    expect(await titleNow()).not.toBe(second)
  })

  test('asleep it keeps no timer, and next wakes it', async ($, on) => {
    const clock = mock.clock(on, { now: 5_000 })
    const { count } = site(on)
    const panel = (await $.ui.mount(paneOf(50))) as unknown as Panel
    await $.command.run({ command: 'idle', args: 'nap' } as never)
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'Asleep · click to play' })).toBeDefined()
    await clock.advance(30_000)
    const asleep = count()
    await clock.advance(60_000)
    expect(count()).toBe(asleep)
    await panel.press({ key: 'idle-next' })
    await clock.advance(2_000)
    expect(count()).toBeGreaterThan(asleep + 10)
    expect(await panel.find({ type: 'Text', text: 'Asleep · click to play' })).toBeUndefined()
  })

  test('ten minutes in, the next act is the nap; a new turn starts the show again', async ($, on) => {
    const clock = mock.clock(on, { now: 5_000 })
    site(on)
    const panel = (await $.ui.mount(paneOf(50))) as unknown as Panel
    const asleep = { type: 'Text', text: 'Asleep · click to play' }
    await clock.advance(1_000)
    // Held still, no frame is drawn, so ten minutes pass at once.
    await panel.setMotionReduced(true)
    await clock.advance(11 * 60_000)
    expect(await panel.find(asleep)).toBeUndefined()
    await panel.setMotionReduced(false)
    await clock.advance(32_000)
    expect(await panel.find(asleep)).toBeDefined()
    await $.tool.call({ tool: 'Read', file_path: '/work/a.ts' } as never)
    await $.turn.complete(turnDone)
    await clock.settle()
    expect(await panel.find(asleep)).toBeUndefined()
    expect(await panel.find({ key: 'idle-next' })).toBeDefined()
  })

  test('with nobody looking it ends its act and rests; less motion holds one frame', async ($, on) => {
    const clock = mock.clock(on, { now: 5_000 })
    const { count } = site(on)
    const panel = (await $.ui.mount(paneOf(50))) as unknown as Panel
    await clock.advance(1_000)
    await panel.setWindowFocused(false)
    await clock.advance(30_000)
    const away = count()
    await clock.advance(30_000)
    expect(count()).toBe(away)
    await panel.setWindowFocused(true)
    await clock.advance(3_000)
    const back = count()
    expect(back).toBeGreaterThan(away + 3)

    await panel.setMotionReduced(true)
    await clock.advance(500)
    const still = count()
    await clock.advance(5_000)
    expect(count()).toBe(still)
    expect(await panel.find({ key: 'scene' })).toBeDefined()
  })

  test('a click starts the game though the scene is shut, close puts the show away, and one button brings it back', async ($, on) => {
    const clock = mock.clock(on, { now: 5_000 })
    site(on)
    const panel = (await $.ui.mount(paneOf(50))) as unknown as Panel
    await panel.pointer({ type: 'down', x: 30, y: 5, button: 'left' })
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: /esc to type/ })).toBeDefined()
    await panel.press({ key: 'scene-shut-it' })
    await clock.settle()
    expect(await panel.find({ key: 'idle-shut' })).toBeDefined()
    await panel.pointer({ type: 'down', x: 30, y: 5, button: 'left' })
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: /esc to type/ })).toBeDefined()
    await panel.press({ key: 'scene-shut-it' })
    await clock.settle()

    await panel.press({ key: 'idle-shut' })
    await clock.settle()
    expect(await panel.find({ key: 'scene' })).toBeUndefined()
    expect(await panel.find({ type: 'Text', text: 'No agents out' })).toBeDefined()
    await panel.press({ key: 'idle-open' })
    await clock.settle()
    expect(await panel.find({ key: 'idle-shut' })).toBeDefined()
  })

  test('a pane with no room for it keeps the small crab', async ($, on) => {
    mock.clock(on, { now: 5_000 })
    site(on)
    const panel = await $.ui.mount(paneOf(13))
    expect(await panel.find({ key: 'scene' })).toBeUndefined()
    expect(await panel.find({ type: 'Text', text: 'No agents out' })).toBeDefined()
  })
})
