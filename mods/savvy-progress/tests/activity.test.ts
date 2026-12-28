import { describe, expect, mock, test } from 'claude-code/testing'
import type { AgentSpawnInput, RenderPropsOf, TurnStepChunk } from 'claude-code'

import { entriesOf } from '../hooks/activity'
import { bareCommand, labelOf } from '../hooks/now'
import type { MainCall, MainThread } from '../types'

const props = { title: 'Agents', isFocused: false, bodyColumns: 100, placement: 'dock', scroll: { offset: 0, bodyRows: 60 } } as unknown as RenderPropsOf['Pane']
const PANE = { plugin: 'savvy-progress', surface: 'terminal', component: 'Pane', requestId: 'savvy-agents', props } as never

const call = (id: string, over: Partial<MainCall> = {}): MainCall => ({ id, tool: 'Bash', label: id, at: 1_000, ms: 1_800, isError: false, isWrite: false, ...over })
const thread = (over: Partial<MainThread>): MainThread => ({ isBusy: true, turnAt: 1_000, lastTurnMs: 0, active: [], log: [], tick: 0, ...over })

const gate = (): { open: () => void; wait: Promise<void> } => {
  let open = (): void => undefined
  const wait = new Promise<void>(r => (open = r))
  return { open: () => open(), wait }
}

describe('activity', () => {
  test('a command reads without the cd and the variables it opens with', () => {
    expect(bareCommand('cd /Users/me/shop && git push origin main 2>&1 | tail -3')).toBe('git push origin main 2>&1 | tail -3')
    expect(bareCommand('S=/tmp/x; R="/Users/me/a b"; cd "$S" && ls')).toBe('ls')
    expect(bareCommand('cd /tmp')).toBe('cd /tmp')
    expect(bareCommand('CI=1 pnpm test')).toBe('CI=1 pnpm test')
    expect(labelOf('Read', { file_path: '/Users/me/.claude/mods/calm/hooks/register.tsx' }, '/w')).toBe('…/calm/hooks/register.tsx')
  })

  test('what runs now comes first, then the newest finished; earlier turns stay out', () => {
    const m = thread({
      active: [call('push', { at: 9_000 }), call('show', { at: 9_500 })],
      phase: { kind: 'thinking', at: 9_800 },
      log: [call('old turn', { at: 500 }), call('one'), call('two', { isError: true }), call('three', { isBackground: true })],
      calls: 3,
    })
    const all = entriesOf(m, 10_000, 10)
    expect(all.entries.map(n => [n.label, n.kind])).toEqual([
      ['push', 'live'], ['show', 'live'], ['Thinking', 'phase'], ['three', 'background'], ['two', 'failed'], ['one', 'done'],
    ])
    expect(all.earlier).toBe(0)
    const short = entriesOf(m, 10_000, 4)
    expect(short.entries.map(n => n.label)).toEqual(['push', 'show', 'Thinking', 'three'])
    expect(short.earlier).toBe(2)
  })

  test('with no agent out, every running call is listed with its clock in place of the empty picture', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    on('session.cwd', () => ({ value: '/work' }))
    on('ui.panes', () => ({ value: [] }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    const push = gate()
    on('tool.call', async ($, e) => {
      const { command } = e as unknown as { command: string }
      if (command.includes('push')) await push.wait
      return (command.includes('vitest') ? { result: 'x', isError: true } : { result: 'ok' }) as never
    })
    const panel = await $.ui.mount(PANE)
    expect(await panel.find({ type: 'Text', text: 'No agents out' })).toBeDefined()

    await $.tool.call({ tool: 'Bash', command: 'cd /work && npx vitest run' } as never)
    const pushing = $.tool.call({ tool: 'Bash', command: 'cd /work && git push origin main' } as never)
    await clock.advance(12_000)

    expect(await panel.find({ type: 'Text', text: 'No agents out' })).toBeUndefined()
    expect(await panel.find({ type: 'Text', text: 'git push origin main' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: '12s' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: 'npx vitest run' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: '1 failed' })).toBeDefined()

    push.open()
    await pushing
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: '2 done' })).toBeDefined()
  })

  test('between calls the pane says what the response is doing, and passes every chunk on', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    on('session.cwd', () => ({ value: '/work' }))
    const steps = [gate(), gate(), gate()]
    on('turn.step', async function* ($, e) {
      await steps[0]!.wait
      yield { kind: 'thinking', index: 0, text: 'hm' } as unknown as TurnStepChunk
      await steps[1]!.wait
      yield { kind: 'tool', index: 1, id: 't1', name: 'Bash' } as unknown as TurnStepChunk
      await steps[2]!.wait
      return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'tool_use', usage: null } as never
    })
    const panel = await $.ui.mount(PANE)
    const seen: string[] = []
    const stream = $.turn.step({ turnId: 't', index: 0, model: 'claude-opus-5-6', messageCount: 1 } as never) as unknown as AsyncIterable<TurnStepChunk>
    const reading = (async () => {
      for await (const chunk of stream) seen.push(chunk.kind)
    })()
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'Waiting for Claude' })).toBeDefined()
    steps[0]!.open()
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'Thinking' })).toBeDefined()
    steps[1]!.open()
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'Writing a Bash call' })).toBeDefined()
    steps[2]!.open()
    await reading
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'Writing a Bash call' })).toBeUndefined()
    expect(seen).toEqual(['thinking', 'tool'])
  })

  test("an agent's card says which call it is in, and the main thread's list stays under it", async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    on('session.cwd', () => ({ value: '/work' }))
    on('ui.panes', () => ({ value: [] }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('agent.spawn', () => ({ model: 'claude-opus-5-5', agentId: 'a1' }))
    const grep = gate()
    on('tool.call', async ($, e) => {
      if (e.agentId) await grep.wait
      return { result: 'ok' } as never
    })
    await $.agent.spawn({ prompt: 'x', description: 'Find callers', subagentType: 'Explore', tool_use_id: 't1', background: true, fork: false } as unknown as AgentSpawnInput)
    await $.tool.call({ tool: 'Read', file_path: '/work/src/a.ts' } as never)
    const searching = $.tool.call({ tool: 'Grep', pattern: 'createCleanBuffer', agentId: 'a1' } as never)
    await clock.settle()
    const panel = await $.ui.mount(PANE)
    expect(await panel.find({ type: 'Text', text: 'Grep createCleanBuffer' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: 'src/a.ts' })).toBeDefined()
    grep.open()
    await searching
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'Grep createCleanBuffer' })).toBeUndefined()
  })
})
