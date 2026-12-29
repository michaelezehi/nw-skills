import { describe, expect, mock, test } from 'claude-code/testing'
import type { AgentSpawnInput, On } from 'claude-code'

const paneOf = (bodyColumns: number, bodyRows: number): never =>
  ({ plugin: 'savvy-progress', surface: 'terminal', component: 'Pane', requestId: 'savvy-agents', props: { title: 'Agents', isFocused: false, bodyColumns, placement: 'inline', scroll: { offset: 0, bodyRows }, view: {} } }) as never
const BAND = { plugin: 'savvy-progress', surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 20, bodyColumns: 60, scroll: { offset: 0, bodyRows: 20 }, view: {} } } as never

/** A window too narrow for a pane nobody asked for: only what answers the person is drawn. */
function narrow(on: On) {
  const clock = mock.clock(on, { now: 1_000 })
  mock.store(on)
  const seen = { isAsked: false, pane: null as { id: string; isPlaced: boolean } | null, opens: 0 }
  on('session.cwd', () => ({ value: '/repo' }))
  on('prompt.submit', ($, e) => ({ text: e.text }) as never)
  on('tool.call', () => ({ result: 'ok' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('ui.blit', () => ({ value: {} }) as never)
  on('ui.render', () => ({ type: 'Box', props: { key: 'engine-own' } }) as never)
  on('ui.panes', () => ({ value: seen.pane ? [seen.pane] : [] }) as never)
  on('ui.open', ($, e) => {
    seen.opens++
    seen.pane = { id: e.id, isPlaced: seen.isAsked || seen.pane?.isPlaced === true }
    return { value: seen.pane.isPlaced ? { isPlaced: true } : { isPlaced: false, reason: 'below 144 columns' } }
  })
  return { clock, seen }
}

describe('a narrow window', () => {
  test('a typed prompt brings the panel up, also when a call had left it waiting', async ($, on) => {
    const { clock, seen } = narrow(on)
    await $.tool.call({ tool: 'Read', file_path: '/repo/a.ts' } as never)
    await clock.settle()
    expect(seen.pane?.isPlaced).toBe(false)
    seen.isAsked = true
    await $.prompt.submit({ text: 'and this' } as never)
    expect(seen.pane?.isPlaced).toBe(true)
    const opens = seen.opens
    await $.prompt.submit({ text: 'and that' } as never)
    expect(seen.opens).toBe(opens)
  })

  test('while it waits one line says what goes on, and a press on it opens the panel', async ($, on) => {
    const { clock, seen } = narrow(on)
    await $.tool.call({ tool: 'Bash', command: 'git push', description: 'Push to main' } as never)
    await clock.settle()
    const band = await $.ui.mount(BAND)
    expect(await band.find({ type: 'Text', text: /● Working/ })).toBeDefined()
    expect(await band.find({ type: 'Text', text: 'Bash Push to main' })).toBeDefined()
    seen.isAsked = true
    await band.press({ key: 'savvy-show' })
    await clock.settle()
    expect(seen.pane?.isPlaced).toBe(true)
    expect(await band.find({ key: 'savvy-waiting' })).toBeUndefined()
  })

  test('a hive that shows the agents already keeps the panel away', async ($, on) => {
    const { seen } = narrow(on)
    on('state.get', { plugin: 'swarm' } as never, () => ({ value: { value: true } }) as never)
    seen.isAsked = true
    await $.prompt.submit({ text: 'go' } as never)
    expect(seen.opens).toBe(0)
  })

  test('under the chat it has the pane for its frame, and closing it leaves one line', async ($, on) => {
    const { clock, seen } = narrow(on)
    seen.isAsked = true
    await $.prompt.submit({ text: 'go' } as never)
    await $.tool.call({ tool: 'Read', file_path: '/repo/a.ts' } as never)
    await clock.settle()
    const panel = await $.ui.mount(paneOf(50, 11))
    const main = await panel.find({ key: 'now-main' })
    expect((main?.props as { borderStyle?: string }).borderStyle).toBeUndefined()
    expect(await panel.find({ key: 'quest' })).toBeDefined()
    await panel.unmount()
    await $.command.run({ command: 'agents-info', args: '' } as never)
    const slim = await $.ui.mount(paneOf(50, 1))
    expect((await slim.find({ key: 'savvy-strip' }))?.props).toMatchObject({ flexDirection: 'row' })
    expect(await slim.find({ key: 'strip-open' })).toBeDefined()
  })

  test('short of rows, finished agents fold so that what goes on now stays in sight; opened by hand they stay open', async ($, on) => {
    const { clock, seen } = narrow(on)
    seen.isAsked = true
    on('agent.spawn', ($, e) => ({ model: 'claude-haiku-5-5', agentId: `a-${e.description}` }))
    for (const description of ['Check the prices', 'Check the law']) {
      await $.agent.spawn({ prompt: 'x', description, subagentType: 'web-fetch', tool_use_id: description, background: true, fork: false } as unknown as AgentSpawnInput)
      await $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: description, reason: 'answer', agentId: `a-${description}` } as never)
    }
    await $.tool.call({ tool: 'Read', file_path: '/repo/a.ts' } as never)
    await clock.settle()
    const card = { key: 'crab-a-Check the prices' }

    const tall = await $.ui.mount(paneOf(86, 40))
    expect(await tall.find(card)).toBeDefined()
    await tall.unmount()
    const short = await $.ui.mount(paneOf(86, 20))
    expect(await short.find(card)).toBeUndefined()
    expect(await short.find({ key: 'quest' })).toBeDefined()
    expect(await short.find({ key: 'done' })).toBeDefined()
    await short.unmount()
    // Shorter still, the agents are a row of marks and the work is still there.
    const tiny = await $.ui.mount(paneOf(86, 15))
    expect(await tiny.find({ key: 'done' })).toBeUndefined()
    expect(await tiny.find({ key: 'now-main' })).toBeDefined()
    await tiny.unmount()
    const again = await $.ui.mount(paneOf(86, 20))
    await again.press({ key: 'done' })
    await clock.settle()
    expect(await again.find(card)).toBeDefined()
  })
})
