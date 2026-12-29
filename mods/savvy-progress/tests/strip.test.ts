import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const dock = { title: 'Agents', isFocused: false, bodyColumns: 22, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} }

function world(on: On) {
  const clock = mock.clock(on, { now: 1_000 })
  mock.store(on)
  mock.env(on, { HOME: '/Users/me', LANG: 'en_GB.UTF-8' })
  const panes: { id: string; isPlaced: boolean }[] = []
  const opens: string[] = []
  const widths: (number | undefined)[] = []
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('tool.register', ($, e) => ({ value: { tool: e.name } }) as never)
  on('command.register', ($, e) => ({ value: { command: e.name } }) as never)
  on('prompt.submit', ($, e) => ({ text: e.text }) as never)
  on('tool.call', () => ({ result: 'ok' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('ui.toast', () => ({ value: undefined }) as never)
  on('ui.render', () => ({ type: 'Box', props: { key: 'engine-own' } }) as never)
  on('ui.panes', () => ({ value: [...panes] }) as never)
  on('ui.open', ($, e) => {
    opens.push(e.id)
    widths.push(e.columns)
    if (!panes.some(p => p.id === e.id)) panes.push({ id: e.id, isPlaced: true })
    return { value: { isPlaced: true } }
  })
  return { clock, panes, opens, widths }
}
const settle = () => new Promise(r => setTimeout(r, 20))

describe('strip', () => {
  test('a prompt opens the panel; closed by hand it stays shut until the next turn', async ($, on) => {
    const { clock, panes, opens } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.prompt.submit({ text: 'go' } as never)
    expect(opens).toEqual(['savvy-agents'])
    await $.tool.call({ tool: 'Read', file_path: '/repo/a.ts' } as never)
    await settle()
    expect(opens.length).toBe(1)
    panes.length = 0
    await $.prompt.submit({ text: 'typed over the running turn' } as never)
    await $.tool.call({ tool: 'Read', file_path: '/repo/b.ts' } as never)
    await settle()
    expect(opens.length).toBe(1)
    await $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
    await clock.advance(5_000)
    await $.prompt.submit({ text: 'more' } as never)
    await $.tool.call({ tool: 'Read', file_path: '/repo/c.ts' } as never)
    await settle()
    expect(opens.length).toBe(2)
  })

  test('closing the panel leaves a strip with open and clear stale; opening brings the whole panel back', async ($, on) => {
    const { widths } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.tool.call({ tool: 'mcp__savvy-progress__progress', title: 'Ship', total: 2, done: 0, tasks: [{ title: 'One', tier: 'light' }, { title: 'Two', tier: 'light' }] } as never)
    const slim = await $.ui.mount({ plugin: 'savvy-progress', surface: 'terminal', component: 'Pane', requestId: 'savvy-agents', props: dock } as never)
    expect(await slim.find({ key: 'savvy-strip' })).toBeUndefined()
    await $.command.run({ command: 'agents-info', args: '' } as never)
    expect(widths.at(-1)).toBe(116)
    await $.command.run({ command: 'agents-info', args: '' } as never)
    expect(widths.at(-1)).toBe(24)
    expect(await slim.find({ key: 'strip-open' })).toBeDefined()
    expect(await slim.find({ type: 'Text', text: ' ↻ Clear 2 stale ' })).toBeDefined()
    await slim.press({ key: 'strip-clear' })
    await settle()
    expect(await slim.find({ key: 'strip-clear' })).toBeUndefined()
    await slim.press({ key: 'strip-open' })
    await settle()
    expect(widths.at(-1)).toBe(116)
    expect(await slim.find({ key: 'savvy-strip' })).toBeUndefined()
  })
})
