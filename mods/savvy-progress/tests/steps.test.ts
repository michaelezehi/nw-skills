import { describe, expect, mock, test } from 'claude-code/testing'
import type { RenderPropsOf } from 'claude-code'

import { SILENT_MS, plannedOf, staleOf } from '../hooks/steps'
import type { AgentRun, Flow } from '../types'

const flow = (more: Partial<Flow> = {}): Flow => ({
  title: 'Ship it', total: 3, done: 1, running: 1, phase: 'delegate', isFinished: false,
  tasks: [
    { title: 'One', tier: 'light', after: [], state: 'done' },
    { title: 'Two', tier: 'light', after: [], state: 'running' },
    { title: 'Three', tier: 'light', after: [2], state: 'queued' },
  ],
  ...more,
})
const run = (more: Partial<AgentRun>): AgentRun => ({
  id: 'a', type: 'Explore', description: 'Look around', model: 'claude-haiku-5-5', status: 'running', startedAt: 0,
  contextTokens: 0, contextMax: 1, tokens: 0, costUsd: 0, steps: 3, round: 1, ...more,
})
const pane = { title: 'Agents', isFocused: false, bodyColumns: 68, placement: 'dock', scroll: { offset: 0, bodyRows: 60 } } as unknown as RenderPropsOf['Pane']

describe('steps', () => {
  test('each step shows where the report left it, not queued for all', () => {
    expect(plannedOf(flow(), []).map(s => s.status)).toEqual(['done', 'running', 'queued'])
    const silent = flow({ tasks: flow().tasks.map(({ state: _, ...t }) => t), done: 2 })
    expect(plannedOf(silent, []).map(s => s.status)).toEqual(['done', 'done', 'queued'])
  })

  test('steps are stale only when nobody works; an agent only after ten silent minutes', () => {
    expect(staleOf(flow(), [], 0, true)).toEqual({ runs: 0, steps: 0 })
    expect(staleOf(flow(), [], 0, false)).toEqual({ runs: 0, steps: 2 })
    const late = SILENT_MS + 1
    expect(staleOf(flow(), [run({ seenAt: 5 * 60_000 })], late, false)).toEqual({ runs: 0, steps: 0 })
    expect(staleOf(flow(), [run({})], late, false)).toEqual({ runs: 1, steps: 2 })
    expect(staleOf(null, [run({ status: 'done' })], late, false)).toEqual({ runs: 0, steps: 0 })
  })

  test('the panel shows the states, and clear stale takes the leftovers away', async ($, on) => {
    mock.clock(on)
    on('ui.toast', () => ({ value: undefined }) as never)
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('ui.panes', () => ({ value: [] }) as never)
    await $.tool.call({ tool: 'mcp__savvy-progress__progress', ...flow(), finished: false } as never)
    const panel = await $.ui.mount({ plugin: 'savvy-progress', surface: 'terminal', component: 'Pane', requestId: 'savvy-agents', props: pane } as never)
    expect(await panel.find({ type: 'Text', text: ' 1 running ' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: ' 1 done ' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: ' 1 queued ' })).toBeDefined()
    await panel.press({ key: 'clear-stale' })
    expect(await panel.find({ key: 'plan-3' })).toBeUndefined()
    expect(await panel.find({ key: 'clear-stale' })).toBeUndefined()
  })
})
