import { describe, expect, mock, test } from 'claude-code/testing'
import type { AgentSpawnInput, On, RenderPropsOf } from 'claude-code'

import type { AgentRun, Flow } from '../types'
import { FRAME_MS, isMoving } from '../hooks/motion'
import { fitRows, isFoldedAt, rowsOf } from '../hooks/board'
import { gradientBar, lineCells, shimmer } from '../hooks/swag'
import { cardCrabCells, miniCrabCells } from '../hooks/terminal'

const band: RenderPropsOf['AbovePrompt'] = {
  hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 100,
  scroll: { offset: 0, bodyRows: 10 }, view: {},
}
const pane = { title: 'Agents', isFocused: false, bodyColumns: 70, placement: 'dock', scroll: { offset: 0, bodyRows: 40 } } as unknown as RenderPropsOf['Pane']

const plan = {
  tool: 'mcp__savvy-progress__progress',
  title: 'Launch kit',
  total: 4,
  done: 1,
  phase: 'delegate',
  tasks: [
    { title: 'Research competitor launches', tier: 'careful' },
    { title: 'Design the launch graphics', tier: 'medium' },
    { title: 'Build the landing page', tier: 'light' },
    { title: 'Review the whole kit', tier: 'heavy', after: [1, 2, 3] },
  ],
}

const panes = (isPlaced: boolean) => () => ({
  value: [{ id: 'savvy-agents', title: 'Agents', isShown: true, isFocused: false, isPlaced }],
})

const spawn = (description: string, subagentType: string) =>
  ({ prompt: 'x', description, subagentType, tool_use_id: `t-${description}`, background: true, fork: false }) as unknown as AgentSpawnInput

describe('terminal', () => {
  test('the band paints a raster bar and crab in the terminal, an SVG on the desktop', async ($, on) => {
    mock.clock(on)
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('ui.panes', panes(true))
    await $.tool.call(plan as never)

    const row = await $.ui.mount({ plugin: 'savvy-progress', surface: 'terminal', component: 'AbovePrompt', props: band })
    expect((await row.find({ key: 'savvy-bar' }))?.type).toBe('Raster')
    expect((await row.find({ key: 'savvy-mini' }))?.type).toBe('Raster')
    expect(await row.find({ type: 'Text', text: /Launch kit/ })).toBeDefined()

    const desk = await $.ui.mount({ plugin: 'savvy-progress', surface: 'desktop', component: 'AbovePrompt', props: band })
    expect(await desk.find({ type: 'Svg' })).toBeDefined()
  })

  test('the pane paints a crab card per running agent and per planned task', async ($, on) => {
    mock.clock(on)
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('ui.panes', panes(true))
    on('agent.spawn', ($, e) => ({ model: 'claude-opus-5-5', agentId: `a-${e.description}` }))
    await $.tool.call(plan as never)
    await $.agent.spawn(spawn('Build the landing page', 'savvy-flow:savvy-light'))
    await $.agent.spawn(spawn('Design the launch graphics', 'savvy-flow:savvy-medium'))

    const row = await $.ui.mount({ plugin: 'savvy-progress', surface: 'terminal', component: 'AbovePrompt', props: band })
    const panel = await $.ui.mount({ plugin: 'savvy-progress', surface: 'terminal', component: 'Pane', requestId: 'savvy-agents', props: pane } as never)
    expect((await panel.find({ key: 'crab-a-Build the landing page' }))?.type).toBe('Raster')
    expect((await panel.find({ key: 'line-a-Build the landing page' }))?.type).toBe('Raster')
    expect(await panel.find({ key: 'plan-4' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: ' 2 running ' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: ' 1 done ' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: ' 1 queued ' })).toBeDefined()
    expect((await panel.find({ key: 'crew-bar' }))?.type).toBe('Raster')
  })

  test('a pane too narrow to place lists its running agents under the bar', async ($, on) => {
    mock.clock(on)
    const opens: { rows?: number }[] = []
    on('ui.open', ($, e) => {
      opens.push(e as { rows?: number })
      return { value: { isPlaced: false, reason: 'below 144 columns' } }
    })
    on('ui.panes', panes(false))
    on('agent.spawn', ($, e) => ({ model: 'claude-opus-5-5', agentId: `a-${e.description}` }))
    await $.tool.call(plan as never)
    await $.agent.spawn(spawn('Build the landing page', 'savvy-flow:savvy-light'))
    await $.agent.spawn(spawn('Design the launch graphics', 'savvy-flow:savvy-medium'))

    // The plan alone opens nothing; the first agent does, once: a title, header 3 and a gap, an
    // agent of 7 with its rule, the queued heading 2 and a row for each of 3, then 3 for the main
    // thread's head and 2 for each of the 3 calls under it.
    expect(opens.map(o => o.rows)).toEqual([26])
    const row = await $.ui.mount({ plugin: 'savvy-progress', surface: 'terminal', component: 'AbovePrompt', props: band })
    expect(await row.find({ key: 'band-a-Build the landing page' })).toBeDefined()
    expect(await row.find({ key: 'band-a-Design the launch graphics' })).toBeDefined()
  })
})

const flowOf = (over: Partial<Flow>): Flow => ({
  title: 'Launch kit', total: 4, done: 1, running: 1, phase: 'delegate', isFinished: false, tasks: [], ...over,
})

const runOf = (over: Partial<AgentRun>): AgentRun => ({
  id: 'a', type: 'savvy-flow:savvy-light', description: 'x', model: 'claude-opus-5-5', status: 'running', startedAt: 0,
  contextTokens: 0, contextMax: 1, tokens: 0, costUsd: 0, steps: 0, round: 1, ...over,
})

const DONE = '#5fbf8f'

describe('motion', () => {
  test('the done crab waves for three seconds, then rests still', () => {
    // `party` is frames into the celebration; null once it is over.
    const a = cardCrabCells('light', '#1D9E75', 'done', 0, 0, DONE)
    const b = cardCrabCells('light', '#1D9E75', 'done', 2, 2, DONE)
    expect(a).not.toBe(b)
    expect(cardCrabCells('light', '#1D9E75', 'done', 0, null, DONE)).toBe(cardCrabCells('light', '#1D9E75', 'done', 3, null, DONE))
    // Resting is still the done pose, not the walking costume.
    expect(cardCrabCells('light', '#1D9E75', 'done', 0, null, DONE)).not.toBe(cardCrabCells('light', '#1D9E75', 'failed', 0, null, DONE))
  })

  test('the band crab waves while the flow celebrates, then holds', () => {
    expect(miniCrabCells(0, 'party', 0x5fbf8f)).not.toBe(miniCrabCells(2, 'party', 0x5fbf8f))
    expect(miniCrabCells(0, 'rest', 0x5fbf8f)).toBe(miniCrabCells(3, 'rest', 0x5fbf8f))
  })

  test('the bar moves while work is out and holds once finished and settled', () => {
    const bar = (frame: number, isMoving: boolean, party: number | null = null) => gradientBar(60, 0.25, { frame, isMoving, party })
    expect(bar(0, true)).not.toBe(bar(5, true))
    expect(bar(5, true)).toBe(bar(5, true))
    expect(bar(0, false)).toBe(bar(5, false))
    expect(bar(0, false, 4)).not.toBe(bar(0, false, 12))
  })

  test('a line with no reported steps moves while its agent runs, and rests after', () => {
    expect(lineCells(20, null, 0x5fd7af, 2)).not.toBe(lineCells(20, null, 0x5fd7af, 6))
    expect(lineCells(20, 1, 0x5fd7af, null)).toBe(lineCells(20, 1, 0x5fd7af, null))
  })

  test('the light on a title never drops a character', () => {
    for (let i = 0; i < 60; i++) expect(shimmer('Launch kit', i).join('')).toBe('Launch kit')
  })

  test('nothing moves without a running worker or a fresh finish', () => {
    const idle = flowOf({ running: 0 })
    expect(isMoving(null, [], 10_000, 0)).toBe(false)
    expect(isMoving(idle, [], 10_000, 0)).toBe(false)
    expect(isMoving(flowOf({}), [], 10_000, 0)).toBe(true)
    expect(isMoving(idle, [], 10_000, 0, true)).toBe(true)
    expect(isMoving(null, [], 10_000, 0, true)).toBe(false)
    expect(isMoving(idle, [runOf({})], 10_000, 0)).toBe(true)
    expect(isMoving(idle, [runOf({ status: 'done', endedAt: 9_000 })], 10_000, 0)).toBe(true)
    expect(isMoving(idle, [runOf({ status: 'done', endedAt: 6_000 })], 10_000, 0)).toBe(false)
    expect(isMoving(idle, [runOf({ status: 'failed', endedAt: 9_000 })], 10_000, 0)).toBe(false)
    const closed = flowOf({ running: 0, isFinished: true })
    expect(isMoving(closed, [], 10_000, 8_000)).toBe(true)
    expect(isMoving(closed, [], 10_000, 6_000)).toBe(false)
  })

  test('the frame clock runs only while something moves', async ($, on) => {
    // A clock of the test's own, to see each timer the plugin asks for; a
    // period is held, never resolved, so a started clock shows up as one ask.
    const frames: number[] = []
    on('clock.now', () => ({ value: 1000 }))
    on('clock.every', ($, e) => {
      if (e.ms === FRAME_MS) frames.push(e.ms)
      return new Promise<never>(() => undefined)
    })
    world(on)
    // A kick reads the state before it asks for a timer: let those reads land.
    const settle = () => new Promise(done => setTimeout(done, 20))
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.tool.call(plan as never)
    await settle()
    expect(frames.length).toBe(0)

    await $.agent.spawn(spawn('Build the landing page', 'savvy-flow:savvy-light'))
    await settle()
    expect(frames.length).toBe(1)
  })
})

describe('the pane opens for agents only', () => {
  test('a session start and a plan open nothing, any kind of agent does', async ($, on) => {
    mock.clock(on)
    mock.env(on, {})
    const opens: string[] = []
    on('session.start', ($, e) => ({ cwd: e.cwd }))
    on('command.register', ($, e) => ({ value: { command: e.name } }))
    on('tool.register', ($, e) => ({ value: { tool: `mcp__savvy-progress__${e.name}` } }))
    on('ui.panes', () => ({ value: [] }))
    on('ui.open', ($, e) => {
      opens.push(e.id)
      return { value: { isPlaced: true } }
    })
    on('agent.spawn', ($, e) => ({ model: 'claude-opus-5-6', agentId: `a-${e.description}` }))
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.tool.call(plan as never)
    expect(opens).toEqual([])
    await $.agent.spawn(spawn('Look around', 'Explore'))
    expect(opens).toEqual(['savvy-agents'])
  })
})

describe('board', () => {
  const tasks = ['Research', 'Design', 'Build', 'Review'].map((title, i) => ({ title, tier: 'light', after: i === 3 ? [1, 2, 3] : [] }))

  test('a run places its own step; the reported count fills the silent ones in order', () => {
    const rows = rowsOf(flowOf({ tasks, done: 1 }), [runOf({ id: 'b', description: 'Build' })], true)
    expect(rows.map(r => r.status)).toEqual(['done', 'queued', 'running', 'queued'])
  })

  test('with nothing running, the first step free to start is next, only while work goes on', () => {
    expect(rowsOf(flowOf({ tasks, done: 1 }), [], true).map(r => r.status)).toEqual(['done', 'next', 'queued', 'queued'])
    expect(rowsOf(flowOf({ tasks, done: 1 }), [], false).map(r => r.status)).toEqual(['done', 'queued', 'queued', 'queued'])
  })

  test('a reported state wins over the count, and an agent outside the plan gets a row', () => {
    const own = [{ ...tasks[0]!, state: 'done' as const }, { ...tasks[1]!, state: 'running' as const }, tasks[2]!]
    const rows = rowsOf(flowOf({ tasks: own, done: 1 }), [runOf({ id: 'z', description: 'Extra' })], true)
    expect(rows.map(r => r.status)).toEqual(['done', 'running', 'queued', 'running'])
  })

  test('short of room, what runs stays and queued rows give way, in plan order', () => {
    const rows = rowsOf(flowOf({ tasks, done: 0 }), [runOf({ id: 'c', description: 'Build' })], true)
    const { shown, more } = fitRows(rows, 2)
    expect(shown.map(r => r.title)).toEqual(['Research', 'Build'])
    expect(more).toBe(2)
  })

  test('a plan with no news for half an hour folds, unless an agent runs or the person chose', () => {
    const f = flowOf({ touchedAt: 0 })
    const later = 31 * 60_000
    expect(isFoldedAt(f, undefined, false, 60_000)).toBe(false)
    expect(isFoldedAt(f, undefined, false, later)).toBe(true)
    expect(isFoldedAt(f, undefined, true, later)).toBe(false)
    expect(isFoldedAt(f, false, false, later)).toBe(false)
    expect(isFoldedAt(f, true, true, 0)).toBe(true)
  })

  test('the board draws its rows, and a click on the arrow folds them', async ($, on) => {
    mock.clock(on)
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('ui.panes', panes(true))
    await $.tool.call(plan as never)
    const row = await $.ui.mount({ plugin: 'savvy-progress', surface: 'terminal', component: 'AbovePrompt', props: { ...band, maxRows: 30 } })
    expect(await row.find({ key: 'row-2' })).toBeDefined()
    expect(JSON.stringify(await row.drawn())).toContain('after 1, 2, 3')
    await row.press({ key: 'savvy-fold' })
    expect(await row.find({ key: 'row-2' })).toBeUndefined()
    expect(await row.find({ key: 'savvy-bar' })).toBeDefined()
  })
})

describe('the progress line opens the panel', () => {
  test('a click on the title, the count or the bar opens the panel and shrinks an open one to its strip', async ($, on) => {
    mock.clock(on)
    let isOpen = false
    let isWhole = false
    on('ui.open', ($, e) => {
      isOpen = true
      isWhole = (e.columns ?? 0) > 24
      return { value: { isPlaced: true } }
    })
    on('ui.panes', () => ({ value: isOpen ? [{ id: 'savvy-agents', title: 'Agents', isPlaced: true }] : [] }) as never)
    await $.tool.call(plan as never)
    const row = await $.ui.mount({ plugin: 'savvy-progress', surface: 'terminal', component: 'AbovePrompt', props: { ...band, maxRows: 30 } })
    await row.press({ key: 'savvy-open' })
    expect(isWhole).toBe(true)
    await row.press({ key: 'savvy-count' })
    expect(isOpen && !isWhole).toBe(true)
    await (row as unknown as { pointer: (e: object) => Promise<void> }).pointer({ type: 'down', x: 20, y: 0, button: 'left' })
    expect(isWhole).toBe(true)
  })
})

describe('agents that stopped reporting', () => {
  test('a run quiet for half an hour leaves the panel when it loads, and a newer one stays', async ($, on) => {
    let at = 1000
    on('clock.now', () => ({ value: at }))
    on('clock.every', () => new Promise<never>(() => undefined))
    world(on)
    await $.agent.spawn(spawn('Gone quiet', 'UI Designer'))
    at += 25 * 60_000
    await $.agent.spawn(spawn('Just started', 'UI Designer'))
    at += 10 * 60_000
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    const panel = await $.ui.mount({ plugin: 'savvy-progress', surface: 'terminal', component: 'Pane', requestId: 'savvy-agents', props: pane } as never)
    expect(await panel.find({ key: 'crab-a-Gone quiet' })).toBeUndefined()
    expect(await panel.find({ key: 'crab-a-Just started' })).toBeDefined()
  })
})

// What the session's registrations and the pane answer, so the hooks run to the end.
function world(on: On) {
  mock.env(on, {})
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('tool.register', ($, e) => ({ value: { tool: `mcp__savvy-progress__${e.name}` } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', panes(true))
  on('agent.spawn', ($, e) => ({ model: 'claude-opus-5-5', agentId: `a-${e.description}` }))
}
