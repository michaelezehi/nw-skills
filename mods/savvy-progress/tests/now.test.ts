import { describe, expect, mock, test } from 'claude-code/testing'
import type { RenderPropsOf } from 'claude-code'

import { labelOf, toolName } from '../hooks/now'

const pane = { title: 'Agents', isFocused: false, bodyColumns: 70, placement: 'dock', scroll: { offset: 0, bodyRows: 40 } } as unknown as RenderPropsOf['Pane']

const mountPane = ($: Parameters<Parameters<typeof test>[1]>[0]) =>
  $.ui.mount({ plugin: 'savvy-progress', surface: 'terminal', component: 'Pane', requestId: 'savvy-agents', props: pane } as never)

describe('now', () => {
  test('a call reads in the words it gives: description, then path, then pattern', () => {
    expect(labelOf('Bash', { command: 'pnpm test', description: 'Run the tests' }, '/w')).toBe('Run the tests')
    expect(labelOf('Edit', { file_path: '/w/src/a.ts' }, '/w')).toBe('src/a.ts')
    expect(labelOf('Grep', { pattern: 'TODO' }, '/w')).toBe('TODO')
    expect(toolName('mcp__devdeck__devdeck_status')).toBe('devdeck_status')
    expect(toolName('Read')).toBe('Read')
  })

  test('the pane shows the main thread working, with the call it just ran in its own words', async ($, on) => {
    const clock = mock.clock(on)
    on('session.cwd', () => ({ value: '/work' }))
    on('tool.call', () => ({ result: 'ok' }))
    await $.tool.call({ tool: 'Bash', command: 'pnpm test', description: 'Run the unit tests' } as never)
    await clock.settle()

    const panel = await mountPane($)
    expect(await panel.find({ type: 'Text', text: /Working/ })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: /Run the unit tests/ })).toBeDefined()
  })
})
