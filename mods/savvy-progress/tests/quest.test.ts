import { describe, expect, mock, test } from 'claude-code/testing'
import type { RenderPropsOf } from 'claude-code'

import { VIEWS } from '../hooks/quest/lands'
import type { ViewName } from '../hooks/quest/lands'
import { HOLD, isSettled, newQuest, paintQuest, resizeQuest, stepQuest } from '../hooks/quest/quest'
import type { Now } from '../hooks/quest/quest'
import { viewFor, viewOf } from '../hooks/quest/work'

const now = (over: Partial<Now> = {}): Now => ({ view: 'think', coins: 0, failed: 0, end: null, ...over })
const words = (cells: string): Uint32Array => new Uint32Array(Uint8Array.from(atob(cells), c => c.charCodeAt(0)).buffer)
const textOf = (cells: string): string => {
  const w = words(cells)
  let out = ''
  for (let i = 0; i < w.length; i += 3) out += String.fromCodePoint(w[i]!)
  return out
}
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

  for (const [w, h] of [[44, 16], [66, 20], [120, 20]] as const) {
    test(`every land and the whole finish draw at ${w} by ${h}, inside the colours a picture may hold`, () => {
      const check = (cells: string): void => {
        const c = words(cells)
        expect(c.length).toBe(w * (h / 2) * 3)
        const pairs = new Set<number>()
        for (let k = 0; k < c.length; k += 3) pairs.add(c[k + 1]! * 0x2000000 + c[k + 2]!)
        expect(pairs.size).toBeLessThan(1024)
      }
      for (const view of Object.keys(VIEWS) as ViewName[]) {
        if (view === 'castle') continue
        const q = newQuest(7, view)
        for (let i = 0; i < 90; i++) {
          stepQuest(q, w, h, now({ view, coins: Math.floor(i / 9), failed: i > 20 ? 1 : 0 }))
          if (i % 15 === 0) check(paintQuest(q, w, h))
        }
      }
      const q = newQuest(7, 'build')
      const end = { isStopped: false, line: '3 coins, 12s' }
      let frames = 0
      while (!isSettled(q, w, h) && frames < 400) {
        stepQuest(q, w, h, now({ view: null, end }))
        if (frames++ % 9 === 0) check(paintQuest(q, w, h))
      }
      expect(frames).toBeLessThan(260)
      const last = textOf(paintQuest(q, w, h))
      expect(last).toContain('All done')
      expect(last).toContain('3 coins, 12s')
    })
  }

  test('the next land waits its turn, rolls in from the right and takes over', () => {
    const q = newQuest(3, 'read')
    q.held = 0
    stepQuest(q, 60, 20, now({ view: 'test' }))
    expect(q.view).toBe('read')
    for (let i = 0; i < HOLD; i++) stepQuest(q, 60, 20, now({ view: 'test' }))
    expect([q.from, q.view]).toEqual(['read', 'test'])
    for (let i = 0; i < 60; i++) stepQuest(q, 60, 20, now({ view: 'test' }))
    expect([q.from, q.view]).toEqual([null, 'test'])
  })

  test('a finished call pays a coin, and a failed one sends a bug that ends flat', () => {
    const q = newQuest(3, 'build')
    let most = 0
    let wasFlat = false
    for (let i = 0; i < 120; i++) {
      stepQuest(q, 60, 20, now({ view: 'build', coins: 3, failed: 1 }))
      most = Math.max(most, q.pops.length)
      if (q.bug?.flat != null) wasFlat = true
    }
    expect(most).toBeGreaterThan(0)
    expect(wasFlat).toBe(true)
    expect(q.bug).toBeNull()
    expect(textOf(paintQuest(q, 60, 20))).toContain('● 3')
  })

  test('a turn cut short stops where it is, and new work leads out of the castle', () => {
    const q = newQuest(3, 'build')
    for (let i = 0; i < 40; i++) stepQuest(q, 60, 20, now({ view: null, end: { isStopped: true, line: '' } }))
    expect(q.view).toBe('build')
    expect(isSettled(q, 60, 20)).toBe(true)
    expect(textOf(paintQuest(q, 60, 20))).toContain('Stopped')

    const home = newQuest(3, 'build')
    for (let i = 0; i < 300; i++) stepQuest(home, 60, 20, now({ view: null, end: { isStopped: false, line: '' } }))
    expect(home.view).toBe('castle')
    // The same finish at another width is still a finish.
    resizeQuest(home, 90)
    expect(isSettled(home, 90, 20)).toBe(true)
    resizeQuest(home, 60)
    for (let i = 0; i < 80; i++) stepQuest(home, 60, 20, now({ view: 'read' }))
    expect([home.view, home.gate, home.end]).toEqual(['read', null, null])
  })

  test('it plays in the Working panel, walks to the castle when the turn is answered, and then keeps no timer', async ($, on) => {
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
        last = textOf(String((e as unknown as { cells: string }).cells))
      }
      return { value: {} } as never
    })
    on('tool.call', () => ({ result: 'ok' }) as never)
    await $.command.run({ command: 'idle', args: 'off' } as never)
    const panel = await $.ui.mount(paneOf(50))
    expect(await panel.find({ key: 'quest' })).toBeUndefined()
    await $.tool.call({ tool: 'Bash', command: 'npx vitest run', description: 'Run the tests' } as never)
    await clock.advance(3_000)
    expect(await panel.find({ key: 'quest' })).toBeDefined()
    expect(blits).toBeGreaterThan(10)

    await $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
    await clock.advance(30_000)
    expect(last).toContain('All done')
    expect(last).toContain('1 coin,')
    const still = blits
    await clock.advance(20_000)
    expect(blits).toBe(still)

    await $.command.run({ command: 'quest', args: 'off' } as never)
    await clock.settle()
    expect(await panel.find({ key: 'quest' })).toBeUndefined()
  })

  test('a short or a narrow pane does without it', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    on('session.cwd', () => ({ value: '/work' }))
    on('ui.panes', () => ({ value: [] }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('ui.blit', () => ({ value: {} }) as never)
    on('tool.call', () => ({ result: 'ok' }) as never)
    await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
    await clock.settle()
    for (const pane of [paneOf(17), paneOf(50, 40)]) {
      const panel = await $.ui.mount(pane)
      expect(await panel.find({ key: 'now-main' })).toBeDefined()
      expect(await panel.find({ key: 'quest' })).toBeUndefined()
      await panel.unmount()
    }
  })
})
