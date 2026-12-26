import { describe, expect, mock, test } from 'claude-code/testing'
import type { AbovePromptRow, On, RenderPropsOf } from 'claude-code'

import { headline, isLong, parsePlan } from '../hooks/parse'
import { arrange, isHigh } from '../hooks/register'

const BAND = {
  hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 30, bodyColumns: 100,
  scroll: { offset: 0, bodyRows: 30 }, view: {},
} as RenderPropsOf['AbovePrompt']

const PLAN = [
  '# Ask before creating',
  '',
  '## Why it failed',
  '- The driver knows one flow (`src/driver.ts:12`).',
  '  Any other goes to Q&A.',
  '- The app map has gaps.',
  '',
  '## Steps',
  '1. **Create catalogue.** New `create/` module.',
  '2. **Coverage.** Documents first.',
  '',
  'Closing words.',
].join('\n')

const row = (plugin: string, text = 'x') => ({ plugin, tree: { type: 'Text', props: {}, children: [text] } }) as unknown as AbovePromptRow
const names = (rows: AbovePromptRow[]) => rows.map(r => r.plugin)

describe('band order', () => {
  test('what needs the person is last and alone; meters return when nothing does', () => {
    const rows = [row('callouts'), row('skins', '13% context'), row('reflect-mod'), row('savvy-progress')]
    expect(names(arrange(rows, false, true))).toEqual(['savvy-progress', 'callouts'])
    const idle = rows.slice(1)
    expect(names(arrange(idle, false, false))).toEqual(['skins', 'savvy-progress'])
    expect(names(arrange(idle, false, true))).toEqual(['skins', 'reflect-mod', 'savvy-progress'])
    expect(names(arrange(idle, true, true))).toEqual(['savvy-progress'])
  })

  test('a meter at 80% or more shows even while Claude works', () => {
    expect(isHigh('79% context 13% 7d')).toBe(false)
    expect(names(arrange([row('skins', '86% context')], true, false))).toEqual(['skins'])
  })
})

describe('text', () => {
  test('a reply folds to its first sentence, plain', () => {
    expect(headline('**PR #100** passes `every` check. It can merge.\n\nMore.')).toBe('PR #100 passes every check.')
    expect(headline('| a |\n|---|\n\nThe result.')).toBe('The result.')
    expect(isLong('Short.')).toBe(false)
    expect(isLong('a\nb\nc\nd\ne\nf')).toBe(true)
  })

  test('a plan splits into its sections, points and steps, and loses no words', () => {
    const s = parsePlan(PLAN)
    expect(s.map(x => x.heading)).toEqual(['Ask before creating', 'Why it failed', 'Steps'])
    expect(s[1]?.items[0]).toEqual({ kind: 'point', text: 'The driver knows one flow (`src/driver.ts:12`).\n Any other goes to Q&A.'.replace('\n ', '\n') })
    expect(s[2]?.items).toEqual([
      { kind: 'step', n: 1, title: 'Create catalogue', text: 'New `create/` module.' },
      { kind: 'step', n: 2, title: 'Coverage', text: 'Documents first.' },
      { kind: 'text', text: 'Closing words.' },
    ])
  })

  test('a heading or list mark inside a fence is code', () => {
    const s = parsePlan('## A\n```sh\n# not a heading\n- not a point\n```')
    expect(s.length).toBe(1)
    expect(s[0]?.items).toEqual([{ kind: 'text', text: '```sh\n# not a heading\n- not a point\n```' }])
  })
})

function world(on: On) {
  mock.store(on)
  mock.clock(on, { now: 1000 })
  const pressed: string[] = []
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('ui.render', { component: 'AssistantMessage' }, ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box key="engine-own">
        <Text>{e.props.text}</Text>
      </Box>
    )
  })
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box, Button } = $.ui.resolve(e)
    return (
      <Box flexDirection="row">
        <Button key="save" label="Save" variant="primary" onPress={() => void pressed.push('save')} />
        <Button key="x" label="x" plain onPress={() => void pressed.push('x')} />
      </Box>
    )
  })
  on('ui.render', { component: 'Pane' }, ($, e) => {
    const { Box, Markdown } = $.ui.resolve(e)
    return (
      <Box>
        <Markdown text={PLAN} />
      </Box>
    )
  })
  return { pressed }
}

const LONG = `The popup is wider. Details follow.\n${'- a point\n'.repeat(8)}`

describe('drawing', () => {
  test('a long reply folds once the person writes again, and a click opens it', async ($, on) => {
    world(on)
    const msg = await $.ui.mount({ plugin: 'calm', surface: 'terminal', component: 'AssistantMessage', requestId: 'm1', props: { text: LONG, isFirstOfReply: true } } as never)
    expect(await msg.find({ key: 'engine-own' })).toBeDefined()
    // A task that reports back starts a turn too; it folds nothing.
    await $.prompt.submit({ text: 'done', wait: false, origin: { kind: 'task-notification' } } as never)
    expect(await msg.find({ key: 'calm-reply' })).toBeUndefined()
    await $.prompt.submit({ text: 'next thing', wait: false, origin: { kind: 'composer' } } as never)
    expect(await msg.find({ key: 'engine-own' })).toBeUndefined()
    expect(JSON.stringify(await msg.drawn())).toContain('The popup is wider.')
    await msg.press({ key: 'calm-fold' })
    expect(await msg.find({ key: 'engine-own' })).toBeDefined()
  })

  test("another mod's bracketed button draws round and still runs its own press", async ($, on) => {
    const { pressed } = world(on)
    const band = await $.ui.mount({ plugin: 'test', surface: 'terminal', component: 'AbovePrompt', props: BAND } as never)
    const box = await band.find({ key: 'save-box' })
    expect(box?.props.borderStyle).toBe('round')
    expect(await band.find({ key: 'x-box' })).toBeUndefined()
    await band.press({ key: 'save' })
    expect(pressed).toEqual(['save'])
  })

  test('the Plan pane draws sections and numbered steps; another pane is left alone', async ($, on) => {
    world(on)
    const props = { title: 'Plan', isFocused: false, bodyColumns: 70, placement: 'dock', scroll: { offset: 0, bodyRows: 40 } }
    const mount = (title: string) => $.ui.mount({ plugin: 'calm', surface: 'terminal', component: 'Pane', requestId: title, props: { ...props, title } } as never)
    const plan = await mount('Plan')
    const drawn = JSON.stringify(await plan.drawn())
    expect(drawn).toContain('Create catalogue')
    expect(drawn).toContain('▾ Steps')
    await plan.press({ key: 'plan-0-2-fold' })
    const folded = JSON.stringify(await plan.drawn())
    expect(folded).toContain('▸ Steps')
    expect(folded).not.toContain('Create catalogue')
    expect(JSON.stringify(await (await mount('Agents')).drawn())).toContain('## Steps')
  })
})
