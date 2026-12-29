import { describe, expect, test } from 'claude-code/testing'

import { badgeTone, gradient, lastFence, openByDefault, parseTracker, progressOf, splitFences, splitRight } from '../hooks/parse'

const FENCE = [
  '● **Avatar Polish · 24 Colours & Ink Text**                    3 / 3 done · 100%',
  '████████████████████████',
  'Live on example.com · sha deb5ce4 · 24 tones · 2m 8s',
  '',
  '● 1. Expand to 24 colours with app ink text                  [24 tones ✓]',
  '● 2. Run tests, lint & typecheck                             [4/4 · 0 errs ✓]',
  '● 3. Commit, push & deploy to production                     [live · deb5ce4 ✓]',
  '     Committed (deb5ce4), pushed to origin/main in 2m 8s.',
].join('\n')

describe('tracker parse', () => {
  test('reads header, metrics, steps and detail', () => {
    const t = parseTracker(FENCE)!
    expect(t.title).toBe('Avatar Polish · 24 Colours & Ink Text')
    expect(t.metrics).toBe('Live on example.com · sha deb5ce4 · 24 tones · 2m 8s')
    expect(t.steps.length).toBe(3)
    expect(t.steps[1]!.badge).toBe('4/4 · 0 errs ✓')
    expect(t.steps[2]!.detail).toEqual(['Committed (deb5ce4), pushed to origin/main in 2m 8s.'])
    expect(progressOf(t)).toEqual({ done: 3, total: 3, percent: 100 })
    expect(openByDefault(t.steps)).toBe(2)
  })

  test('counts from the steps when the header has no count', () => {
    const t = parseTracker('◐ Ship it\n● 1. Build | ok\n◐ 2. Test | running\n  vitest\n○ 3. Deploy | queued')!
    expect(progressOf(t)).toEqual({ done: 1, total: 3, percent: 33 })
    expect(t.steps[2]!.status).toBe('queued')
    expect(openByDefault(t.steps)).toBe(1)
  })

  test('finds the last closed fence of a reply that draws as a card', () => {
    expect(lastFence('a\n```tracker\n● One\n● 1. x\n```\nb\n```tracker\n● Two\n● 1. y\n```\n')).toBe('● Two\n● 1. y')
    expect(lastFence('a\n```tracker\n● One\n● 1. x\n```\nb\n```tracker\n● Two\n```\n')).toBe('● One\n● 1. x')
    expect(lastFence('```tracker\n● No steps\n```')).toBeNull()
    expect(lastFence('```tracker\n● open')).toBeNull()
    expect(lastFence('```sh\nls\n```')).toBeNull()
  })

  test('an older card folds to one line, the newest stays whole, a click opens the old one', async ($, on) => {
    on('turn.step', async function* () {
      return { turnId: 't', index: 0, answer: '```tracker\n● Newer\n● 1. Ship it [ok]\n```\n', toolUses: [], stopReason: null, usage: null }
    } as never)
    const mount = (requestId: string, source: string) =>
      $.ui.mount({ plugin: 'tracker', surface: 'terminal', component: 'CodeBlock', requestId, props: { language: 'tracker', source, isClosed: true } } as never)
    const old = await mount('old', FENCE)
    expect(await old.find({ key: 'tracker-card' })).toBeDefined()
    for await (const _ of $.turn.step({ turnId: 't', index: 0, model: 'claude-opus-5-6', messages: [], system: [] } as never) as unknown as AsyncIterable<unknown>);
    expect(await old.find({ key: 'tracker-old' })).toBeDefined()
    expect(await (await mount('new', '● Newer\n● 1. Ship it [ok]')).find({ key: 'tracker-card' })).toBeDefined()
    await old.press({ key: 'tracker-open' })
    expect(await old.find({ key: 'tracker-card' })).toBeDefined()
  })

  test('a fence with no steps leaves the newest card whole', async ($, on) => {
    on('turn.step', async function* () {
      return { turnId: 't', index: 0, answer: '```tracker\n● Nothing to list yet\n```\n', toolUses: [], stopReason: null, usage: null }
    } as never)
    const card = await $.ui.mount({ plugin: 'tracker', surface: 'terminal', component: 'CodeBlock', requestId: 'only', props: { language: 'tracker', source: FENCE, isClosed: true } } as never)
    for await (const _ of $.turn.step({ turnId: 't', index: 0, model: 'claude-opus-5-6', messages: [], system: [] } as never) as unknown as AsyncIterable<unknown>);
    expect(await card.find({ key: 'tracker-old' })).toBeUndefined()
    expect(await card.find({ key: 'tracker-card' })).toBeDefined()
  })

  test('reads steps with no dot after the number, as replies often write them', () => {
    const t = parseTracker('◐ Guided create · 7 / 10 done · 70%\n1,039 tests passed\n● 1 Build steps 1 to 6 [done]\n○ 4 Live run [blocked]')!
    expect(t.steps.map(s => [s.n, s.title, s.badge])).toEqual([[1, 'Build steps 1 to 6', 'done'], [4, 'Live run', 'blocked']])
    expect(badgeTone('blocked')).toBe('bad')
    expect(badgeTone('needs you')).toBe('wait')
    expect(badgeTone('4/4 · 0 errs ✓')).toBe('none')
  })

  test('takes its fence out of a reply before a mod beneath can draw it as code', async ($, on) => {
    const asked: string[] = []
    on('ui.render', { component: 'AssistantMessage' }, ($, e) => {
      asked.push(e.props.text)
      const { Text } = $.ui.resolve(e)
      return Text({ children: [e.props.text] })
    })
    const text = `Before.\n\n\`\`\`tracker\n${FENCE}\n\`\`\`\n\nAfter.`
    expect(splitFences(text).map(p => p.kind)).toEqual(['markdown', 'tracker', 'markdown'])
    const msg = await $.ui.mount({ plugin: 'tracker', surface: 'terminal', component: 'AssistantMessage', requestId: 'm', props: { text, isFirstOfReply: true } } as never)
    expect(asked).toEqual(['Before.', 'After.'])
    expect(await msg.find({ key: 'tracker-card' })).toBeDefined()
    expect(JSON.stringify(await msg.drawn())).toContain('Committed (deb5ce4)')
    await msg.press({ key: 'fold-2' })
    expect(JSON.stringify(await msg.drawn())).not.toContain('Committed (deb5ce4)')
  })

  test('refuses text with no steps', () => {
    expect(parseTracker('just code')).toBe(null)
  })

  test('splits right side three ways', () => {
    expect(splitRight('a b  [x]')).toEqual({ left: 'a b', right: 'x' })
    expect(splitRight('a b | x y')).toEqual({ left: 'a b', right: 'x y' })
    expect(splitRight('a b    x y')).toEqual({ left: 'a b', right: 'x y' })
  })

  test('gradient ends on its stops', () => {
    expect(gradient(['#000000', '#ffffff'], 0)).toBe('#000000')
    expect(gradient(['#000000', '#ffffff'], 1)).toBe('#ffffff')
  })
})
