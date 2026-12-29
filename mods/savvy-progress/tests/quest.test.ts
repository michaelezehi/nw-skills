import { describe, expect, mock, test } from 'claude-code/testing'
import type { RenderPropsOf } from 'claude-code'

import { VIEWS } from '../hooks/quest/lands'
import type { ViewName } from '../hooks/quest/lands'
import { HOLD, MINI, isSettled, newQuest, paintQuest, restingQuest, stepQuest } from '../hooks/quest/quest'
import type { Now } from '../hooks/quest/quest'
import { viewFor, viewOf } from '../hooks/quest/work'

const now = (over: Partial<Now> = {}): Now => ({ view: 'think', coins: 0, failed: 0, end: null, ...over })
const words = (cells: string): Uint32Array => new Uint32Array(Uint8Array.from(atob(cells), c => c.charCodeAt(0)).buffer)
const paneOf = (bodyRows: number, bodyColumns = 70): never =>
  ({ plugin: 'savvy-progress', surface: 'terminal', component: 'Pane', requestId: 'savvy-agents', props: { title: 'Agents', isFocused: false, bodyColumns, placement: 'dock', scroll: { offset: 0, bodyRows } } as unknown as RenderPropsOf['Pane'] }) as never

describe('quest', () => {
  test('each kind of work has its own land', () => {
    const cases: [string, string, ViewName][] = [
      ['Read', '', 'read'],
      ['Grep', '', 'search'],
      ['mcp__codegraph__codegraph_explore', '', 'search'],
      ['WebSearch', '', 'web'],
      ['Edit', '', 'build'],
      ['Agent', '', 'crew'],
      ['Bash', 'npx vitest run a.test.ts', 'test'],
      ['Bash', 'git push origin main', 'ship'],
      ['Bash', 'grep -rn createStore src', 'search'],
      ['Bash', 'sed -n 1,40p a.ts', 'read'],
      ['Bash', 'curl -s https://example.com', 'web'],
      ['Bash', 'node build.mjs', 'command'],
      ['Mystery', '', 'town'],
    ]
    for (const [tool, said, land] of cases) expect([tool, said, viewFor(tool, said)]).toEqual([tool, said, land])
    const base = { isBusy: true, turnAt: 0, lastTurnMs: 0, active: [], log: [], tick: 0 }
    expect(viewOf({ ...base, phase: { kind: 'thinking', at: 0 } })).toBe('think')
    expect(viewOf({ ...base, phase: { kind: 'writing', at: 0 } })).toBe('write')
    // Which land a call belongs to is not known while it is still being written.
    expect(viewOf({ ...base, phase: { kind: 'calling', tool: 'Bash', at: 0 } })).toBeNull()
  })

  test('every land and the whole finish draw in the square, inside the colours a picture may hold', () => {
    const check = (cells: string): void => {
      const c = words(cells)
      expect(c.length).toBe(MINI.columns * MINI.rows * 3)
      const pairs = new Set<number>()
      for (let k = 0; k < c.length; k += 3) pairs.add(c[k + 1]! * 0x2000000 + c[k + 2]!)
      expect(pairs.size).toBeLessThan(1024)
    }
    // As wide as it is tall on screen, where a cell is two squares high.
    expect(MINI.columns).toBeLessThan(MINI.rows * 2.4)
    for (const view of Object.keys(VIEWS) as ViewName[]) {
      if (view === 'castle') continue
      const q = newQuest(7, view)
      for (let i = 0; i < 90; i++) {
        stepQuest(q, now({ view, coins: Math.floor(i / 9), failed: i > 20 ? 1 : 0 }))
        if (i % 15 === 0) check(paintQuest(q))
      }
    }
    const q = newQuest(7, 'build')
    let frames = 0
    while (!isSettled(q) && frames < 400) {
      stepQuest(q, now({ view: null, end: { isStopped: false } }))
      if (frames++ % 9 === 0) check(paintQuest(q))
    }
    expect(frames).toBeLessThan(260)
  })

  test('home, the crab comes out of the castle and is never still for long, asleep or awake', () => {
    for (const isStopped of [false, true]) {
      const q = restingQuest(7, isStopped)
      expect(isSettled(q)).toBe(true)
      const shut = paintQuest(q)
      const seen = new Set<string>()
      for (let i = 0; i < 400; i++) {
        stepQuest(q, now({ view: null, end: { isStopped } }))
        if (i === 20) expect(paintQuest(q)).not.toBe(shut)
        if (i >= 20 && i < 80) seen.add(paintQuest(q))
        if (i === 320) seen.clear()
        if (i > 320) seen.add(paintQuest(q))
      }
      expect(seen.size).toBeGreaterThan(8)
      expect(isSettled(q)).toBe(true)
    }
  })

  test('the next land waits its turn, rolls in from the right and takes over', () => {
    const q = newQuest(3, 'read')
    q.held = 0
    stepQuest(q, now({ view: 'test' }))
    expect(q.view).toBe('read')
    for (let i = 0; i < HOLD; i++) stepQuest(q, now({ view: 'test' }))
    expect([q.from, q.view]).toEqual(['read', 'test'])
    for (let i = 0; i < 60; i++) stepQuest(q, now({ view: 'test' }))
    expect([q.from, q.view]).toEqual([null, 'test'])
  })

  test('a finished call pays a coin, and a failed one sends a bug that ends flat', () => {
    const q = newQuest(3, 'build')
    let most = 0
    let wasFlat = false
    for (let i = 0; i < 120; i++) {
      stepQuest(q, now({ view: 'build', coins: 3, failed: 1 }))
      most = Math.max(most, q.pops.length)
      if (q.bug?.flat != null) wasFlat = true
    }
    expect(most).toBeGreaterThan(0)
    expect(wasFlat).toBe(true)
    expect(q.bug).toBeNull()
  })

  test('a turn cut short stops where it is, and new work leads out of the castle', () => {
    const q = newQuest(3, 'build')
    for (let i = 0; i < 40; i++) stepQuest(q, now({ view: null, end: { isStopped: true } }))
    expect(q.view).toBe('build')
    expect(isSettled(q)).toBe(true)

    const home = newQuest(3, 'build')
    for (let i = 0; i < 300; i++) stepQuest(home, now({ view: null, end: { isStopped: false } }))
    expect(home.view).toBe('castle')
    expect(isSettled(home)).toBe(true)
    for (let i = 0; i < 80; i++) stepQuest(home, now({ view: 'read' }))
    expect([home.view, home.gate, home.end]).toEqual(['read', null, null])
  })

  test('it stands in a square left of the words, walks to the castle when the turn is answered, waits there and in time keeps no timer', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    on('session.cwd', () => ({ value: '/work' }))
    on('ui.panes', () => ({ value: [] }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('turn.complete', () => ({ text: '' }) as never)
    let blits = 0
    let last = ''
    on('ui.blit', ($, e) => {
      if (e.key === 'quest') {
        blits++
        last = String((e as unknown as { cells: string }).cells)
      }
      return { value: {} } as never
    })
    on('tool.call', () => ({ result: 'ok' }) as never)
    await $.command.run({ command: 'idle', args: 'off' } as never)
    const panel = await $.ui.mount(paneOf(50))
    expect(await panel.find({ key: 'quest' })).toBeUndefined()
    await $.tool.call({ tool: 'Bash', command: 'npx vitest run', description: 'Run the tests' } as never)
    await clock.advance(3_000)
    const square = await panel.find({ key: 'quest' })
    expect(square?.props).toMatchObject({ columns: MINI.columns, rows: MINI.rows })
    expect(await panel.find({ key: 'now-words' })).toBeDefined()
    expect(blits).toBeGreaterThan(10)

    await $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
    await clock.advance(30_000)
    const home = last
    const quick = blits
    await clock.advance(10_000)
    // Still alive in front of its castle, at a slower pace.
    expect(last).not.toBe(home)
    expect(blits - quick).toBeGreaterThan(20)
    expect(blits - quick).toBeLessThan(60)

    await clock.advance(11 * 60_000)
    const still = blits
    await clock.advance(60_000)
    expect(blits).toBe(still)
    expect(await panel.find({ key: 'quest' })).toBeDefined()

    await $.command.run({ command: 'quest', args: 'off' } as never)
    await clock.settle()
    expect(await panel.find({ key: 'quest' })).toBeUndefined()
    expect(await panel.find({ key: 'now-main' })).toBeDefined()
  })

  test('a short pane or a narrow one does without it, and an ordinary dock has it', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    on('session.cwd', () => ({ value: '/work' }))
    on('ui.panes', () => ({ value: [] }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('ui.blit', () => ({ value: {} }) as never)
    on('tool.call', () => ({ result: 'ok' }) as never)
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
    await clock.settle()
    for (const [pane, has] of [[paneOf(12), false], [paneOf(50, 48), false], [paneOf(20, 60), true]] as const) {
      const panel = await $.ui.mount(pane)
      expect(await panel.find({ key: 'now-main' })).toBeDefined()
      expect((await panel.find({ key: 'quest' })) !== undefined).toBe(has)
      await panel.unmount()
    }
  })
})
