import { describe, expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { COLORS, colorOf, flagCells } from '../hooks/flag'
import { CHORDS } from '../hooks/register'
import { foldOf, inOrder, settle, step, titleOf, withMark } from '../hooks/marks'

const m = (id: string, text = id) => ({ id, text })
const LONG = Array.from({ length: 9 }, (_, i) => `line ${i + 1}`).join('\n')

describe('marks', () => {
  test('a message drawn twice is one mark, and the chat decides the order', () => {
    expect(withMark(withMark([m('a')], m('b')), m('a', 'new'))).toEqual([m('a', 'new'), m('b')])
    expect(inOrder([m('c'), m('a'), m('x')], ['a', 'b', 'c']).map(x => x.id)).toEqual(['a', 'c', 'x'])
    // Ids the chat does not know leave the order as it was.
    expect(inOrder([m('c'), m('a')], ['z']).map(x => x.id)).toEqual(['c', 'a'])
  })

  test('a message drawn under a passing id, then its own, is one; the same words sent twice are two', () => {
    expect(settle([m('tmp', 'go'), m('a', 'go')], ['a']).map(x => x.id)).toEqual(['a'])
    expect(settle([m('a', 'go'), m('b', 'go')], ['a', 'b']).map(x => x.id)).toEqual(['a', 'b'])
    expect(settle([m('t1', 'go'), m('t2', 'go'), m('t3', 'stop')], []).map(x => x.id)).toEqual(['t2', 't3'])
  })

  test('up from the foot is the newest, up stops at the first, down past the newest is the foot', () => {
    const list = [m('a'), m('b'), m('c')]
    expect(step(list, '', -1)?.id).toBe('c')
    expect(step(list, 'c', -1)?.id).toBe('b')
    expect(step(list, 'a', -1)?.id).toBe('a')
    expect(step(list, 'b', 1)?.id).toBe('c')
    expect(step(list, 'c', 1)).toBeNull()
    expect(step(list, '', 1)).toBeNull()
    expect(step([], '', -1)).toBeNull()
  })

  test('only a long message folds, and a picture marker is not its words', () => {
    expect(foldOf('short one')).toBeNull()
    expect(foldOf(LONG)).toEqual({ head: ['line 1', 'line 2'], hidden: '7 more lines' })
    expect(foldOf('word '.repeat(100))?.hidden).toBe('the rest')
    expect(titleOf('[Image #3] make it nice')).toBe('make it nice')
    expect(titleOf('[Image #3]')).toBe('A picture')
  })

  test('two flags in a row differ', () => {
    for (let i = 0; i < COLORS.length + 1; i++) expect(flagCells(colorOf(i))).not.toBe(flagCells(colorOf(i + 1)))
  })
})

const BAND = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 30, bodyColumns: 100, scroll: { offset: 0, bodyRows: 30 }, view: {} }

function world(on: On) {
  const clock = mock.clock(on, { now: 1000 })
  const toasts: string[] = []
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('prompt.submit', ($, e) => ({ text: e.text }))
  on('session.messages', () => ({ value: ['a', 'b', 'c'].map(uuid => ({ role: 'user', text: uuid, toolUses: [], uuid })) }) as never)
  on('ui.toast', ($, e) => {
    toasts.push(String(e.text))
    return { value: undefined } as never
  })
  on('ui.render', () => ({ type: 'Box', props: { key: 'engine-own' } }) as never)
  return { clock, toasts }
}

type Engine = Parameters<Parameters<typeof test>[1]>[0]
const message = ($: Engine, id: string, text: string, kind = 'composer') =>
  $.ui.mount({ plugin: 'flags', surface: 'terminal', component: 'UserMessage', requestId: id, props: { text, origin: { kind }, isExpanded: false } } as never)
const strip = ($: Engine) => $.ui.mount({ plugin: 'flags', surface: 'terminal', component: 'AbovePrompt', props: BAND } as never)

describe('drawing', () => {
  test('a typed message gets a flag, a task notice does not', async ($, on) => {
    world(on)
    expect((await (await message($, 'a', 'hello')).find({ key: 'flag' }))?.type).toBe('Raster')
    expect(await (await message($, 'n', 'done', 'task-notification')).find({ key: 'flag' })).toBeUndefined()
  })

  test('a long message stays whole while it is the newest, then folds, and opens on a click', async ($, on) => {
    const { clock } = world(on)
    const first = await message($, 'a', LONG)
    await clock.settle()
    expect(await first.find({ key: 'flag-fold' })).toBeUndefined()
    await message($, 'b', 'next')
    await clock.settle()
    expect(JSON.stringify(await first.find({ key: 'flag-fold' }))).toContain('7 more lines')
    await first.press({ key: 'flag-open' })
    expect(await first.find({ key: 'engine-own' })).toBeDefined()
    await first.press({ key: 'flag-close' })
    expect(await first.find({ key: 'flag-fold' })).toBeDefined()
  })

  test('the strip needs two messages, counts them, and lists them on a click', async ($, on) => {
    const { clock } = world(on)
    await message($, 'a', 'first ask')
    await clock.settle()
    const row = await strip($)
    expect(await row.find({ key: 'flags-strip' })).toBeUndefined()
    await message($, 'b', 'second ask')
    await clock.settle()
    expect(JSON.stringify(await row.drawn())).toContain('⚑ 2/2')
    await row.press({ key: 'flags-toggle' })
    expect(JSON.stringify(await row.find({ key: 'flags-list' }))).toContain('first ask')
  })

  // The test engine has no chat to move, so every jump is refused here: `step` is tested above,
  // and this holds that a refusal says so and leaves the strip where the chat is.
  test('a jump the chat refuses says so and moves no flag', async ($, on) => {
    const { clock, toasts } = world(on)
    for (const id of ['a', 'b', 'c']) await message($, id, `ask ${id}`)
    await clock.settle()
    const row = await strip($)
    await row.press({ key: 'flag-up' })
    expect(toasts).toEqual(['That message is out of reach here.'])
    expect(JSON.stringify(await row.drawn())).toContain('⚑ 3/3')
    expect(await row.find({ key: 'flag-end' })).toBeUndefined()
  })

  // The test engine cannot press a key at the prompt; this holds the two halves in step.
  test('every chord goes somewhere, and none ends in anything but a letter', () => {
    expect(CHORDS).toEqual({ 'ctrl+x u': 'up', 'ctrl+x n': 'down', 'ctrl+x l': 'end' })
    for (const chord of Object.keys(CHORDS)) expect(chord).toMatch(/^ctrl\+x [a-z]$/)
  })

  test('the strip names the keys', async ($, on) => {
    const { clock } = world(on)
    for (const id of ['a', 'b']) await message($, id, `ask ${id}`)
    await clock.settle()
    expect(JSON.stringify(await (await strip($)).drawn())).toContain('⌥↑ ⌥↓')
  })
})
