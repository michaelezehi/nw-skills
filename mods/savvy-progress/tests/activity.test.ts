import { describe, expect, mock, test } from 'claude-code/testing'
import type { AgentSpawnInput, RenderPropsOf, TurnStepChunk } from 'claude-code'

import { logOf, readerOf, ticksOf } from '../hooks/activity'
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

  test('the reader holds the call out longest, then the phase, then the last one finished', () => {
    const push = call('push', { at: 9_000, detail: 'git push' })
    const show = call('show', { at: 9_500 })
    const phase = { kind: 'thinking', at: 9_800 } as const
    const log = [call('one'), call('two', { isError: true })]
    const busy = readerOf(thread({ active: [push, show], phase, log }), 21_000)
    expect([busy.item?.kind, busy.item?.label, busy.item?.detail, busy.item?.time]).toEqual(['live', 'push', 'git push', '12s'])
    expect(busy.others.map(c => c.id)).toEqual(['show'])
    expect(readerOf(thread({ phase, log }), 10_000).item?.label).toBe('Thinking')
    expect(readerOf(thread({ isBusy: false, log }), 10_000).item).toMatchObject({ kind: 'failed', label: 'two' })
    expect(readerOf(thread({ isBusy: false, log: [call('old turn', { at: 500 })] }), 10_000).item).toBeNull()
  })

  test('the list holds this turn, newest first, and the ticks run oldest first', () => {
    const m = thread({ log: [call('old turn', { at: 500 }), call('one'), call('two'), call('three', { isError: true })], calls: 3 })
    expect(logOf(m, 10).entries.map(n => n.label)).toEqual(['three', 'two', 'one'])
    expect(logOf(m, 2)).toMatchObject({ earlier: 1 })
    expect(logOf(m, 0).entries).toEqual([])
    expect(ticksOf(m, 10)).toEqual([{ kind: 'done', count: 2 }, { kind: 'failed', count: 1 }])
    expect(ticksOf(m, 0)).toEqual([])
  })

  test('with no agent out the panel shows the running call, and a click opens what finished', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    on('session.cwd', () => ({ value: '/work' }))
    on('ui.panes', () => ({ value: [] }))
    on('ui.open', () => ({ value: { isPlaced: true } }))
    on('turn.complete', () => ({ text: '' }) as never)
    let blits = 0
    on('ui.blit', ($, e) => {
      if (e.key === 'now-line') blits++
      return { value: {} } as never
    })
    const push = gate()
    on('tool.call', async ($, e) => {
      const { command } = e as unknown as { command: string }
      if (command.includes('push')) await push.wait
      return (command.includes('vitest') ? { result: 'x', isError: true } : { result: 'ok' }) as never
    })
    await $.command.run({ command: 'idle', args: 'off' } as never)
    const panel = await $.ui.mount(PANE)
    expect(await panel.find({ type: 'Text', text: 'No agents out' })).toBeDefined()

    await $.tool.call({ tool: 'Bash', command: 'cd /work && npx vitest run' } as never)
    const pushing = $.tool.call({ tool: 'Bash', command: 'cd /work && git push origin main', description: 'Push to main' } as never)
    await clock.advance(12_000)

    expect(await panel.find({ type: 'Text', text: 'No agents out' })).toBeUndefined()
    expect(await panel.find({ type: 'Text', text: 'Push to main' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: 'git push origin main' })).toBeDefined()
    expect(await panel.find({ key: 'now-line' })).toBeDefined()
    expect(blits).toBeGreaterThan(10)

    // Folded: the count and the failure show, the call itself does not.
    expect(await panel.find({ type: 'Text', text: '1 finished' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: '  1 failed' })).toBeDefined()
    expect(await panel.find({ type: 'Text', text: 'npx vitest run' })).toBeUndefined()
    await panel.press({ key: 'now-fold' })
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'npx vitest run' })).toBeDefined()
    await panel.press({ key: 'now-fold' })
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'npx vitest run' })).toBeUndefined()

    push.open()
    await pushing
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: '2 finished' })).toBeDefined()

    // Nobody works: the light stops.
    await $.turn.complete({ answer: 'done', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as never)
    await clock.advance(500)
    const still = blits
    await clock.advance(2_000)
    expect(blits).toBe(still)
  })

  test('between calls the pane says what the response is doing, and passes every chunk on', async ($, on) => {
    const clock = mock.clock(on, { now: 1_000 })
    mock.store(on)
    on('session.cwd', () => ({ value: '/work' }))
    on('ui.blit', () => ({ value: {} }) as never)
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
    expect(await panel.find({ type: 'Text', text: 'Waiting for a response' })).toBeDefined()
    steps[0]!.open()
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'Thinking' })).toBeDefined()
    steps[1]!.open()
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'Preparing a Bash call' })).toBeDefined()
    steps[2]!.open()
    await reading
    await clock.settle()
    expect(await panel.find({ type: 'Text', text: 'Preparing a Bash call' })).toBeUndefined()
    expect(seen).toEqual(['thinking', 'tool'])
  })

  test("an agent's card says which call it is in, and the main thread's panel stays under it", async ($, on) => {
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
