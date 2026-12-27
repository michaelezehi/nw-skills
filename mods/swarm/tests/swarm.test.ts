import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import type { SwarmEvent } from '../types'
import { DEMO } from '../hooks/demo'
import { MOST, addEvent, beesAt, cellsOf, lit, queenAt } from '../hooks/events'
import { drawHive, layout } from '../hooks/hive'
import { brief, sayTool } from '../hooks/register'

const ev = (kind: SwarmEvent['kind'], id: string, over: Partial<SwarmEvent> = {}): SwarmEvent => ({ at: 0, kind, id, text: '', ...over })
const RUN = [
  ev('start', 'a', { text: 'Build the form', type: 'savvy-flow:savvy-careful' }),
  ev('start', 'b', { text: 'Map the routes', type: 'Explore' }),
  ev('step', 'a', { text: 'Wiring', done: 1, total: 4 }),
  ev('file', 'a', { text: '/r/form.ts' }),
  ev('file', 'a', { text: '/r/form.ts' }),
  ev('done', 'b'),
]

describe('events', () => {
  test('the hive stands as it did at any point of the run', () => {
    expect(beesAt(RUN, 1).map(b => b.id)).toEqual(['a'])
    expect(beesAt(RUN, 2).map(b => b.status)).toEqual(['working', 'working'])
    const [a, b] = beesAt(RUN, RUN.length)
    expect(a).toEqual({ id: 'a', title: 'Build the form', type: 'savvy-flow:savvy-careful', status: 'working', done: 1, total: 4, now: '/r/form.ts', files: ['/r/form.ts'] })
    expect(b?.status).toBe('done')
  })

  test('a finished agent goes back to work on its next call, and one never started is no bee', () => {
    expect(beesAt([...RUN, ev('tool', 'b', { text: 'Read x' })], 99)[1]?.status).toBe('working')
    expect(beesAt([...RUN, ev('message', 'b')], 99)[1]?.status).toBe('done')
    expect(beesAt([ev('tool', 'ghost')], 9)).toEqual([])
  })

  test('a long run drops tool calls before it drops a start', () => {
    let list: SwarmEvent[] = [ev('start', 'a', { text: 'Long one' })]
    for (let i = 0; i < MOST + 50; i++) list = addEvent(list, ev('tool', 'a', { text: `t${i}` }))
    expect(list.length).toBe(MOST)
    expect(list[0]?.kind).toBe('start')
  })

  test('six fit a cell each; more share one a kind, and what is queued keeps a cell', () => {
    const bees = beesAt(RUN, 99)
    expect(cellsOf(bees, [{ title: 'Ship', after: [1] }]).map(c => [c.title, c.isQueued])).toEqual([['Build the form', false], ['Map the routes', false], ['Ship', true]])
    expect(cellsOf(bees, [])[0]?.ratio).toBe(0.25)
    const many = beesAt(Array.from({ length: 20 }, (_, i) => ev('start', `n${i}`, { text: `T${i}`, type: `kind-${i % 8}` })), 99)
    const cells = cellsOf(many, [{ title: 'Later', after: [] }])
    expect(cells.length).toBe(6)
    expect(cells.at(-1)?.title).toBe('1 queued')
    expect(cells.reduce((n, c) => n + c.bees.length, 0)).toBe(20)
  })

  test('live lines fade with time; a replay lights its own last events', () => {
    const late = [...RUN, ev('tool', 'a', { at: 9_000 })]
    expect([...lit(late, late.length, 10_000).keys()]).toEqual(['a'])
    expect([...lit(late, late.length, 60_000).keys()]).toEqual([])
    expect([...lit(RUN, RUN.length, null).keys()].sort()).toEqual(['a', 'b'])
  })
})

describe('hive', () => {
  test('every seat is inside the window, for any count and size', () => {
    for (const [columns, rows] of [[60, 34], [72, 40], [180, 55], [100, 20]] as const) {
      for (let n = 0; n <= 6; n++) {
        const { r, at, seats } = layout(columns, rows, n)
        for (const s of [at, ...seats]) {
          expect(s.x - r >= -1 && s.x + r <= columns + 1).toBe(true)
          expect(s.y - r * 0.87 >= -1 && s.y + r * 0.87 <= rows * 2 + 1).toBe(true)
        }
      }
    }
  })

  test('it moves while bees work, and the same frame is the same picture', () => {
    const at = (frame: number) => drawHive({ columns: 72, rows: 36, cells: cellsOf(beesAt(RUN, 99), []), lit: new Map(), frame, queen: '1 of 2 done', ratio: 0.5, now: '', files: 0, isBusy: true })
    expect(at(1)).not.toBe(at(3))
    expect(at(3)).toBe(at(3))
    // Three words a cell, four bytes each, as a Raster wants.
    expect(atob(at(0)).length).toBe(72 * 36 * 12)
  })

  test('a title a cell cannot hold is made safe', () => {
    const cells = cellsOf(beesAt([ev('start', 'a', { text: '修复 🚀 the build', type: 'x' })], 9), [])
    const raw = atob(drawHive({ columns: 72, rows: 36, cells, lit: new Map(), frame: 0, queen: '', ratio: 0, now: '', files: 0, isBusy: true }))
    for (let i = 0; i < raw.length; i += 12) {
      const code = raw.charCodeAt(i) | (raw.charCodeAt(i + 1) << 8) | (raw.charCodeAt(i + 2) << 16)
      expect(code >= 0x20 && code < 0x2600).toBe(true)
    }
  })
})

const PANE = { title: 'Swarm', isFocused: false, bodyColumns: 72, placement: 'dock', scroll: { offset: 0, bodyRows: 50 } }

function world(on: On) {
  mock.env(on, {})
  const opens: Record<string, unknown>[] = []
  const sent: string[] = []
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('ui.open', ($, e) => {
    opens.push(e as never)
    return { value: { isPlaced: true } } as never
  })
  on('ui.panes', () => ({ value: [{ id: 'swarm', title: 'Swarm', isShown: true, isFocused: false, isPlaced: true }] }) as never)
  on('agent.spawn', ($, e) => ({ model: 'claude-opus-5-6', agentId: `id-${e.description}` }))
  on('tool.call', () => ({ result: 'ok' }) as never)
  on('tool.register', ($, e) => ({ value: { tool: `mcp__swarm__${e.name}` } }) as never)
  on('turn.complete', () => ({ text: '' }))
  on('prompt.submit', ($, e) => {
    sent.push(e.text)
    return { text: e.text }
  })
  return { clock: mock.clock(on, { now: 1000 }), opens, sent }
}
type Engine = Parameters<Parameters<typeof test>[1]>[0]
const pane = ($: Engine) => $.ui.mount({ plugin: 'swarm', surface: 'terminal', component: 'Pane', requestId: 'swarm', props: PANE } as never)
const spawn = ($: Engine, description: string) => $.agent.spawn({ prompt: 'x', description, subagentType: 'Explore', tool_use_id: `t-${description}`, background: true, fork: false } as never)

describe('pane', () => {
  test('an agent gets a cell, its files are listed, and it ends as done', async ($, on) => {
    const { clock } = world(on)
    await spawn($, 'Look')
    await $.tool.call({ tool: 'Write', file_path: '/repo/src/a.ts', content: '', agentId: 'id-Look' } as never)
    await clock.settle()
    const view = await pane($)
    expect((await view.find({ key: 'hive' }))?.type).toBe('Raster')
    expect(JSON.stringify(await view.drawn())).toContain('1 working')
    expect(JSON.stringify(await view.find({ key: 'swarm-files' }))).toContain('src/a.ts')
    await $.turn.complete({ reason: 'answer', answer: 'ok', durationMs: 1, agentId: 'id-Look', turnId: 't', isAborted: false } as never)
    expect(JSON.stringify(await view.drawn())).toContain('1 done')
  })

  test('stepping back leaves live, and the end is live again', async ($, on) => {
    world(on)
    await spawn($, 'One')
    await spawn($, 'Two')
    const view = await pane($)
    expect(JSON.stringify(await view.drawn())).toContain('● Live')
    await view.press({ key: 'back' })
    const back = JSON.stringify(await view.drawn())
    expect(back).toContain('○ Replay')
    expect(back).toContain('1/2')
    await view.press({ key: 'forward' })
    expect(JSON.stringify(await view.drawn())).toContain('● Live')
  })

  test('with no agents it says how to send some', async ($, on) => {
    world(on)
    expect(JSON.stringify(await (await pane($)).drawn())).toContain('Type /swarm and a task')
  })

  test('/swarm fills the window; with a task it sits beside the chat and sends the brief', async ($, on) => {
    const { clock, opens, sent } = world(on)
    await $.command.run({ command: 'swarm', args: '' } as never)
    expect(opens[0]?.placement).toBe('full')
    expect(sent).toEqual([])
    await $.command.run({ command: 'swarm', args: 'fix the flaky tests' } as never)
    await clock.settle()
    expect(opens[1]?.placement).toBeUndefined()
    expect(sent).toEqual([brief('fix the flaky tests')])
  })

  test('Claude opens it: solo shows the main session alone, and an agent turns it into a swarm', async ($, on) => {
    const { clock, opens } = world(on)
    await $.tool.call({ tool: 'mcp__swarm__open', mode: 'solo' } as never)
    expect(opens[0]?.placement).toBeUndefined()
    await $.tool.call({ tool: 'Write', file_path: '/repo/a.ts', content: '' } as never)
    await clock.settle()
    const view = await pane($)
    const drawn = JSON.stringify(await view.drawn())
    expect(drawn).toContain('main session')
    expect(drawn).toContain('1 file made')
    await spawn($, 'Look')
    expect(JSON.stringify(await view.drawn())).toContain('1 working')
  })

  test('/swarm demo plays a sample and leaves the session\'s own run alone', async ($, on) => {
    const { clock } = world(on)
    await spawn($, 'Real one')
    await $.command.run({ command: 'swarm', args: 'demo' } as never)
    const view = await pane($)
    expect(JSON.stringify(await view.drawn())).toContain('sample run')
    await clock.advance(60_000)
    expect(JSON.stringify(await view.drawn())).toContain('4 done')
    await $.command.run({ command: 'swarm', args: 'side' } as never)
    expect(JSON.stringify(await view.drawn())).toContain('1 working')
  })

  test('the sample is a whole run: every bee starts, and every one ends', () => {
    const bees = beesAt(DEMO, DEMO.length)
    expect(bees.map(b => b.status)).toEqual(['done', 'done', 'done', 'done'])
    expect(queenAt(DEMO, DEMO.length).now).toBe('Reading each result')
    expect(DEMO.every((e, i) => i === 0 || e.at >= DEMO[i - 1]!.at)).toBe(true)
  })

  test('every command stands at the foot of the hive, with agents or without', async ($, on) => {
    world(on)
    const view = await pane($)
    for (const k of ['/swarm side', '/swarm demo', '/swarm clear']) expect(JSON.stringify(await view.find({ key: 'swarm-help' }))).toContain(k)
    await spawn($, 'Look')
    expect(await view.find({ key: 'swarm-help' })).toBeDefined()
  })

  test('a tool call reads as what it does', () => {
    expect(sayTool('Bash', { command: 'x', description: 'Run the tests' })).toBe('Run the tests')
    expect(sayTool('Read', { file_path: '/a/b/c.ts' })).toBe('Read b/c.ts')
    expect(sayTool('mcp__devdeck__devdeck_status', {})).toBe('devdeck_status')
  })
})
