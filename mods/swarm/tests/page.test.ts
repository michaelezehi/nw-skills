import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import type { SwarmEvent } from '../types'

import { DEMO } from '../hooks/demo'
import { addSaid, pageOf } from '../hooks/events'
import { cellAt } from '../hooks/hit'
import { canvasFor, layout, pack } from '../hooks/hive'
import { clean, fullOf } from '../hooks/register'

type Engine = Parameters<Parameters<typeof test>[1]>[0]
type Hands = { pointer: (e: object) => Promise<void> }
const PANE = { title: 'Swarm', isFocused: false, bodyColumns: 72, placement: 'dock', scroll: { offset: 0, bodyRows: 60 } }

function world(on: On) {
  mock.env(on, {})
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
  on('ui.panes', () => ({ value: [{ id: 'swarm', title: 'Swarm', isShown: true, isFocused: false, isPlaced: true }] }) as never)
  on('agent.spawn', ($, e) => ({ model: 'claude-haiku-5-5', agentId: `id-${e.description}` }))
  on('tool.call', ($, e) => (JSON.stringify(e).includes('/nope') ? { result: 'no such file', isError: true } : { result: 'ok' }) as never)
  on('turn.complete', () => ({ text: 'The router lives in app/routes.ts.' }))
  return mock.clock(on, { now: 1000 })
}
const pane = ($: Engine) => $.ui.mount({ plugin: 'swarm', surface: 'terminal', component: 'Pane', requestId: 'swarm', props: PANE } as never)

describe('page', () => {
  test('a click finds its cell, and only its cell, at any size', () => {
    for (const [w, h] of [[72, 40], [120, 30], [60, 50]] as const) {
      const { r, at, seats } = layout(w, h, 6)
      const all = [{ key: 'main', ...at }, ...seats.map((s, i) => ({ key: `c${i}`, ...s }))]
      for (const s of all) expect(cellAt(all, r, Math.floor(s.x), Math.floor(s.y / 2))).toBe(s.key)
      expect(cellAt(all, r, 0, 0)).toBe(null)
    }
  })

  test('a page holds its own agent alone, as it stood at that point', () => {
    const whole = pageOf(DEMO, DEMO.length, 'api', false)!
    expect(whole.status).toBe('done')
    expect(whole.files).toEqual(['/demo/api/schema.ts', '/demo/api/invite.ts'])
    expect(whole.log.every(e => e.id === 'api')).toBe(true)
    expect(pageOf(DEMO, 8, 'api', false)!.status).toBe('working')
    expect(pageOf(DEMO, 8, 'test', false)).toBe(null)
    expect(pageOf(DEMO, DEMO.length, 'main', true)!.status).toBe('working')
  })

  test('what an agent said stands before the calls it led to, and leaves the others where they are', () => {
    const ev = (at: number, kind: SwarmEvent['kind'], id: string, text: string): SwarmEvent => ({ at, kind, id, text })
    const list = [ev(1, 'tool', 'a', 'old'), ev(5, 'tool', 'a', 'one'), ev(6, 'tool', 'b', 'other'), ev(7, 'tool', 'a', 'two')]
    expect(addSaid(list, ev(9, 'say', 'a', 'I will look'), 4, 2).map(e => e.text)).toEqual(['old', 'I will look', 'one', 'other', 'two'])
    expect(addSaid(list, ev(9, 'say', 'a', 'Done'), 8, 0).at(-1)?.text).toBe('Done')
  })

  test('a call is kept whole, without the codes that would move the cursor', () => {
    expect(fullOf({ command: 'pnpm test --run', description: 'Run the tests' })).toBe('pnpm test --run')
    expect(fullOf({ pattern: 'useRouter', path: 'src' })).toBe('useRouter  in src')
    expect(clean('\u001b[31mred\u001b[0m\u0007\tend', 50)).toBe('red  end')
  })

  test('clicking a cell opens all the agent is doing, and back returns to the hive', async ($, on) => {
    const clock = world(on)
    await $.agent.spawn({ prompt: 'Find where the routes are declared.', description: 'Map routes', subagentType: 'Explore', tool_use_id: 't1', background: true, fork: false } as never)
    await $.tool.call({ tool: 'Bash', command: 'grep -rn "route" app', description: 'Search for routes', agentId: 'id-Map routes' } as never)
    await $.tool.call({ tool: 'Bash', command: 'ls /nope', description: 'List a folder', agentId: 'id-Map routes' } as never)
    await clock.settle()
    const view = await pane($)
    const hive = (await view.find({ key: 'hive' })) as unknown as { props: { rows: number; columns: number } }
    const seat = layout(hive.props.columns, hive.props.rows, 1).seats[0]!
    await (view as unknown as Hands).pointer({ type: 'down', x: Math.floor(seat.x), y: Math.floor(seat.y / 2), button: 'left' })
    const drawn = JSON.stringify(await view.drawn())
    for (const words of ['Map routes', 'working', 'Thinking', 'List a folder', 'ls /nope', 'Find where the routes are declared.', 'Search for routes', '1 failed', '2 calls', 'Haiku 5.5']) expect(drawn).toContain(words)

    await $.turn.complete({ reason: 'answer', answer: 'x', durationMs: 1, agentId: 'id-Map routes', turnId: 't', isAborted: false } as never)
    await clock.settle()
    expect(JSON.stringify(await view.drawn())).toContain('The router lives in app/routes.ts.')
    await view.press({ key: 'page-back' })
    expect(await view.find({ key: 'hive' })).toBeDefined()
  })
})

describe('shared cells', () => {
  test('tiny ones never touch each other or leave the cell, at any size', () => {
    for (let r = 11; r <= 22; r += 0.5) {
      for (let n = 2; n <= 14; n++) {
        const at = pack(r, n)
        expect(at.length).toBeGreaterThan(1)
        at.forEach((a, i) => {
          for (const x of [a.x - 2.5, a.x + 2.5]) for (const y of [a.y - 2, a.y + 2]) expect(Math.abs(x) <= r - Math.abs(y) / Math.sqrt(3) + 0.01).toBe(true)
          for (const b of at.slice(i + 1)) expect(Math.abs(a.x - b.x) >= 6 || Math.abs(a.y - b.y) >= 5).toBe(true)
        })
      }
    }
  })
})

describe('fit', () => {
  test('every count is even left and right, and a wide window does not make cells bigger', () => {
    for (let n = 1; n <= 6; n++) {
      const { at, seats } = layout(120, 60, n)
      expect(Math.abs(seats.reduce((sum, p) => sum + p.x - at.x, 0))).toBeLessThan(0.01)
      expect(layout(200, 90, n).r).toBe(layout(120, 60, n).r)
    }
  })

  test('the canvas is only as big as the hive, and the hive is the same size on it', () => {
    for (const [w, h] of [[60, 20], [72, 40], [120, 30], [200, 70]] as const) {
      for (let n = 0; n <= 6; n++) {
        const c = canvasFor(w, h, n)
        expect(c.columns <= w && c.rows <= h).toBe(true)
        expect(Math.abs(layout(c.columns, c.rows, n).r - layout(w, h, n).r)).toBeLessThan(0.6)
      }
    }
  })
})
