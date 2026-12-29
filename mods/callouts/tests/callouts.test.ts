import { describe, expect, mock, test } from 'claude-code/testing'
import type { On, RenderPropsOf } from 'claude-code'

import { addNew, answerText, openOf, parseCallouts, secretTarget, upsertEnv } from '../hooks/parse'
import { nextSecret } from '../hooks/register'
import { orderOptions, pickOf, wrapText } from '../hooks/band'
import { DEFAULT_PALETTE, VIOLET, fillOf } from '../hooks/palette'

const HOME = '/home/me'
const THEME = `${HOME}/.config/devdeck/theme.json`
const BAND: RenderPropsOf['AbovePrompt'] = {
  hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 100,
  scroll: { offset: 0, bodyRows: 10 }, view: {},
}
const REPLY = [
  'The staging ship is on its i18n gate.',
  '',
  '| Change | Impact |',
  '|---|---|',
  '| MUI removed | None |',
  '',
  '> [!ACTION] Start pnpm dev and tell me after about 4 minutes.',
  '> I need the dev-memory reading.',
  '',
  '> [!DONE] The work is done.',
  '> Pushed and tagged.',
].join('\n')

function world(on: On, theme?: string) {
  const clock = mock.clock(on, { now: 1000 })
  mock.env(on, { HOME })
  const sent: string[] = []
  const waits: unknown[] = []
  // The text each engine drawing was asked for, in order.
  const drawn: string[] = []
  const files = new Map<string, string>()
  if (theme) files.set(THEME, theme)
  const toasts: string[] = []
  // Files that are there but cannot be read, such as one owned by another user.
  const locked = new Set<string>()
  on('fs.read', ($, e) => (files.has(e.path) && !locked.has(e.path) ? { value: files.get(e.path) } : { deny: locked.has(e.path) ? 'EACCES' : 'ENOENT' }))
  on('fs.exists', ($, e) => ({ value: files.has(e.path) }))
  on('fs.write', ($, e) => {
    files.set(e.path, e.text)
    return { value: null }
  })
  on('ui.toast', ($, e) => {
    toasts.push(String(e.text))
    return { value: null }
  })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: '/repo' }))
  on('ui.render', ($, e) => {
    const text = (e.props as { text?: string }).text
    if (text !== undefined) drawn.push(text)
    return { type: 'Box', props: { key: 'engine-own' } }
  })
  on('prompt.submit', ($, e) => {
    sent.push(e.text)
    waits.push((e as { wait?: boolean }).wait)
    return { text: e.text }
  })
  on('turn.complete', () => ({ text: '' }))
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  mock.store(on)
  return { sent, waits, drawn, files, locked, toasts, clock }
}

const turn = (answer: string) => ({ answer, durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' }) as never

describe('parse', () => {
  test('splits a reply into markdown and callouts in order', () => {
    const segs = parseCallouts(REPLY)
    expect(segs.map(s => s.kind)).toEqual(['markdown', 'callout', 'callout'])
    expect(segs[1]).toEqual({ kind: 'callout', callout: { kind: 'action', title: 'Start pnpm dev and tell me after about 4 minutes.', body: ['I need the dev-memory reading.'], options: [] } })
    expect(openOf(segs).map(c => c.kind)).toEqual(['action'])
  })

  test('reads an ASK with its options, an INPUT, and a title on the next line', () => {
    const segs = parseCallouts('> [!ASK] Which environment?\n> - staging\n> - production\n\n> [!input]\n> Paste the deploy tag.')
    expect(openOf(segs)).toEqual([
      { kind: 'ask', title: 'Which environment?', body: [], options: ['staging', 'production'] },
      { kind: 'input', title: 'Paste the deploy tag.', body: [], options: [] },
    ])
    expect(answerText(openOf(segs)[0]!, 'staging')).toBe('staging')
  })

  test('reads a REVIEW with its title and body, and keeps it open', () => {
    const segs = parseCallouts('> [!review] The new header copy\n> Reads well on mobile, check desktop.')
    expect(openOf(segs)).toEqual([{ kind: 'review', title: 'The new header copy', body: ['Reads well on mobile, check desktop.'], options: [] }])
  })

  test('fillOf: yellow for blockers, violet for questions and reviews', () => {
    expect(fillOf('action', DEFAULT_PALETTE)).toBe(DEFAULT_PALETTE.accent)
    expect(fillOf('secret', DEFAULT_PALETTE)).toBe(DEFAULT_PALETTE.accent)
    expect(fillOf('ask', DEFAULT_PALETTE)).toBe(VIOLET)
    expect(fillOf('input', DEFAULT_PALETTE)).toBe(VIOLET)
    expect(fillOf('review', DEFAULT_PALETTE)).toBe(VIOLET)
  })

  test('leaves a plain quote and a reply without callouts alone', () => {
    expect(parseCallouts('> just a quote\n\ntext')).toEqual([{ kind: 'markdown', text: '> just a quote\n\ntext' }])
  })
})

describe('transcript', () => {
  test('draws the action as one yellow-marked line and a banner for done, markdown left to the engine', async ($, on) => {
    const { drawn } = world(on, JSON.stringify({ colors: { accent: '#facc15' } }))
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    const msg = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AssistantMessage', props: { text: REPLY, isFirstOfReply: true } })
    expect(drawn).toEqual(['The staging ship is on its i18n gate.\n\n| Change | Impact |\n|---|---|\n| MUI removed | None |'])
    expect(await msg.find({ key: 'engine-own' })).toBeDefined()
    expect(await msg.find({ key: 'callout-1' })).toBeDefined()
    expect((await msg.find({ type: 'Text', text: '⚑' }))?.props.color).toBe('#facc15')
    expect(await msg.find({ type: 'Text', text: '⚑  N E E D S   Y O U' })).toBeUndefined()
    expect(await msg.find({ type: 'Text', text: 'Start pnpm dev and tell me after about 4 minutes.' })).toBeDefined()
    expect(await msg.find({ type: 'Text', text: '✓  D O N E' })).toBeDefined()
    expect(await msg.find({ type: 'Text', text: 'The work is done.' })).toBeDefined()
  })

  test('an ASK and a REVIEW each draw as one violet-marked line, the options left to the band', async ($, on) => {
    world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    const text = '> [!ASK] Ship to?\n> - staging\n\n> [!REVIEW] The new header copy\n> Check desktop.'
    const msg = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AssistantMessage', props: { text, isFirstOfReply: true } })
    expect((await msg.find({ type: 'Text', text: '?' }))?.props.color).toBe(VIOLET)
    expect((await msg.find({ type: 'Text', text: '◇' }))?.props.color).toBe(VIOLET)
    expect(await msg.find({ key: 'callout-1' })).toBeDefined()
    expect(await msg.find({ type: 'Text', text: /staging/ })).toBeUndefined()
    expect(await msg.find({ type: 'Text', text: /Check desktop\./ })).toBeDefined()
  })

  test('a reply with no callouts is the engine drawing alone', async ($, on) => {
    world(on)
    const msg = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AssistantMessage', props: { text: 'hello', isFirstOfReply: true } })
    expect(await msg.find({ key: 'callouts-message' })).toBeUndefined()
    expect(await msg.find({ key: 'engine-own' })).toBeDefined()
  })
})

describe('band', () => {
  test('pins the open action above the prompt, Done sends the answer and clears it', async ($, on) => {
    const { sent } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn(REPLY))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    const head = await row.find({ type: 'Text', text: ' ⚑ NEEDS YOU ' })
    expect(head?.props.backgroundColor).toBe('#fde047')
    expect(await row.find({ type: 'Text', text: 'Start pnpm dev and tell me after about 4 minutes.' })).toBeDefined()
    expect(await row.find({ key: 'engine-own' })).toBeDefined()
    await row.press({ key: 'done-0' })
    expect(sent).toEqual(['Done: Start pnpm dev and tell me after about 4 minutes.'])
    const after = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect(await after.find({ key: 'callouts-band' })).toBeUndefined()
  })

  test('an ASK offers its options as buttons; Not now drops it without sending', async ($, on) => {
    const { sent } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn('> [!ASK] Ship to?\n> - staging\n> - production'))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect(await row.find({ key: 'opt-0-1' })).toBeDefined()
    await row.press({ key: 'later-0' })
    expect(sent).toEqual([])
    const after = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect(await after.find({ key: 'callouts-band' })).toBeUndefined()
  })

  test('a long question and long options wrap onto stacked rows, never cut', async ($, on) => {
    const { sent } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    const question = 'Should the Time and pay tab replace the Attendance tab on the profile, or sit beside it?'
    const option = 'Replace it, old ?tab=attendance links open the new tab (recommended)'
    await $.turn.complete(turn(`> [!ASK] ${question}\n> - ${option}\n> - Keep both tabs`))
    const narrow = { ...BAND, bodyColumns: 40 }
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: narrow })
    const lines = wrapText(question, 34)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(' ')).toBe(question)
    for (const line of lines) expect(await row.find({ type: 'Text', text: line })).toBeDefined()
    const clean = option.replace(' (recommended)', '')
    const optionLines = wrapText(clean, 25)
    expect(optionLines.length).toBeGreaterThan(1)
    // With room the option stands on rows of its own; without it, one chip holds all of it.
    const roomy = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: { ...narrow, maxRows: 40 } })
    const drawn = JSON.stringify(await roomy.drawn())
    for (const line of optionLines) expect(drawn).toContain(line)
    expect(JSON.stringify(await row.drawn())).toContain(clean)
    await row.press({ key: 'opt-btn-0-0' })
    expect(sent).toEqual([clean])
  })

  test('the recommended option is drawn first, filled and marked; the rest are quiet', async ($, on) => {
    const { sent } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn('> [!ASK] Ship to?\n> - production\n> - staging (recommended)'))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: { ...BAND, maxRows: 40 } })
    const box = (n: number) => row.find({ key: `opt-btn-0-${n}-box` })
    expect((await box(0))?.props.backgroundColor).toBe(VIOLET)
    expect((await box(0))?.props.borderStyle).toBe('round')
    expect((await box(1))?.props.backgroundColor).toBeUndefined()
    expect(JSON.stringify(await box(0))).toContain('RECOMMENDED')
    expect(JSON.stringify(await box(1))).not.toContain('RECOMMENDED')
    await row.press({ key: 'opt-btn-0-0' })
    expect(sent).toEqual(['staging'])
  })

  test('a reply that recommends nothing gets no winner', () => {
    const [c] = openOf(parseCallouts('> [!ASK] Ship to?\n> - staging\n> - production'))
    expect(c?.recommended).toBeUndefined()
    expect(orderOptions(c!).map(o => o.isPick)).toEqual([false, false])
    expect(pickOf({ options: [{ label: 'A' }, { label: 'B (Recommended)' }] })).toBe('B')
    expect(pickOf({ options: [{ label: 'A' }] })).toBeNull()
  })

  test('the same ask in other words is kept once', () => {
    const [a] = openOf(parseCallouts('> [!ACTION] Pause the extension for `one.example.com` and `two.example.com`, then tell me to carry on.'))
    const [b] = openOf(parseCallouts('> [!ACTION] Pause the extension on `one.example.com` and `two.example.com`, then tell me to carry on.'))
    const [c] = openOf(parseCallouts('> [!ACTION] Restart the app.'))
    expect(addNew([a!], [b!, c!])).toEqual([a!, c!])
  })

  test('an ask marked between two tool calls is pinned at once, and kept when the turn ends', async ($, on) => {
    world(on)
    on('turn.step', async function* () {
      return { turnId: 't1', index: 0, answer: '> [!ACTION] Approve the copy.', toolUses: [], stopReason: null, usage: null }
    } as never)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    for await (const _ of $.turn.step({ turnId: 't1', index: 0, model: 'claude-opus-5-6', messages: [], system: [] } as never) as unknown as AsyncIterable<unknown>);
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect(await row.find({ key: 'done-0' })).toBeDefined()
    await $.turn.complete(turn('> [!REVIEW] Header copy.'))
    const drawn = JSON.stringify(await row.drawn())
    expect(drawn).toContain('Approve the copy.')
    expect(drawn).toContain('Header copy.')
  })

  test('a note goes with the button pressed, on its own with Enter, and into running work', async ($, on) => {
    const { sent, waits } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn('> [!ACTION] Approve the copy.\n\n> [!ACTION] Restart the app.'))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: { ...BAND, maxRows: 40 } })
    expect((await row.find({ key: 'art-action' }))?.type).toBe('Raster')
    await row.input({ key: 'note-0-0', text: 'who else signs it?', kind: 'submit' } as never)
    expect(sent).toEqual(['About "Approve the copy.": who else signs it?'])
    // The item is still there, with an empty field.
    await row.input({ key: 'note-0-1', text: 'but drop the footer', kind: 'change' } as never)
    await row.press({ key: 'done-0' })
    expect(sent[1]).toBe('Done: Approve the copy.\nbut drop the footer')
    await row.press({ key: 'later-0' })
    expect(sent.length).toBe(2)
    expect(waits).toEqual([false, false])
  })

  test('/buttons switches the look', async ($, on) => {
    world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn('> [!ACTION] Approve the copy.'))
    await $.command.run({ command: 'buttons', args: 'pill' } as never)
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: { ...BAND, maxRows: 40 } })
    expect(JSON.stringify(await row.find({ key: 'done-0' }))).toContain('\ue0b6')
  })

  test('no band button takes a digit, so a message starting with a number reaches the chat', async ($, on) => {
    world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn('> [!ACTION] Approve the copy.\n\n> [!ASK] Ship to?\n> - staging\n> - production'))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    const hot = (keys: string[]) => Promise.all(keys.map(async key => ((await row.find({ key })) as { props?: { hotkey?: string } } | undefined)?.props?.hotkey))
    const hotkeys = await hot(['done-0', 'later-0'])
    expect(hotkeys).toEqual(['d', 'x'])
    await row.press({ key: 'show-1' })
    const ask = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    for (const key of ['opt-btn-1-0', 'opt-btn-1-1', 'later-1']) hotkeys.push(((await ask.find({ key })) as { props?: { hotkey?: string } } | undefined)?.props?.hotkey)
    expect(hotkeys.slice(2)).toEqual(['a', 'b', 'x'])
    for (const k of hotkeys) if (k) expect(k).toMatch(/^[a-z]$/)
  })

  test('wrapText keeps every word and splits one longer than the width', () => {
    expect(wrapText('one two three', 8)).toEqual(['one two', 'three'])
    expect(wrapText('abcdefghijkl', 8)).toEqual(['abcdefgh', 'ijkl'])
  })

  test('an unrelated prompt keeps the band; the next reply with callouts replaces it', async ($, on) => {
    world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn('> [!INPUT] Release tag?\n\n> [!ACTION] Approve the copy.'))
    await $.prompt.submit({ text: '/own-goal' } as never)
    await $.turn.complete(turn('Working on it.'))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect(await row.find({ type: 'Text', text: ' ⚑ NEEDS YOU ' })).toBeDefined()
    expect(await row.find({ key: 'show-0' })).toBeDefined()
    await $.turn.complete(turn('> [!ACTION] Restart the app.'))
    const after = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect(await after.find({ type: 'Text', text: ' ⚑ NEEDS YOU ' })).toBeDefined()
    expect(await after.find({ key: 'show-0' })).toBeUndefined()
  })

  test('blockers come first, then questions, then reviews; each press reaches its own item', async ($, on) => {
    const { sent } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn('> [!REVIEW] Header copy.\n\n> [!ASK] Ship to?\n> - staging\n> - production\n\n> [!REVIEW] Footer copy.\n\n> [!ACTION] Approve the copy.'))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    const head = await row.find({ key: 'callout-head' })
    expect(JSON.stringify(head)).toContain(' ⚑ NEEDS YOU ')
    expect(JSON.stringify(head)).toContain('1 of 4')
    const drawn = JSON.stringify(await row.drawn())
    const at = (t: string): number => drawn.indexOf(t)
    expect(at('Approve the copy.')).toBeGreaterThan(-1)
    expect(at('Approve the copy.')).toBeLessThan(at('Ship to?'))
    expect(at('Ship to?')).toBeLessThan(at('Header copy.'))
    expect(at('Header copy.')).toBeLessThan(at('Footer copy.'))
    // The action's card is open; a press on another line opens that one instead.
    expect(await row.find({ key: 'done-3' })).toBeDefined()
    expect(await row.find({ key: 'seen-2' })).toBeUndefined()
    const mount = () => $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    await row.press({ key: 'show-2' })
    await (await mount()).press({ key: 'seen-2' })
    const left = JSON.stringify(await (await mount()).drawn())
    expect(left).not.toContain('Footer copy.')
    expect(left).toContain('Header copy.')
    expect(sent).toEqual([])
    // Indices are into the list as it now stands: action 2, ask 1. The action is open again.
    await (await mount()).press({ key: 'show-1' })
    await (await mount()).press({ key: 'opt-btn-1-1' })
    expect(sent).toEqual(['production'])
    await (await mount()).press({ key: 'done-1' })
    expect(sent).toEqual(['production', 'Done: Approve the copy.'])
  })

  test('a lone REVIEW takes the s hotkey for Seen', async ($, on) => {
    world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn('> [!REVIEW] Header copy.'))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect(((await row.find({ key: 'seen-0' })) as { props?: { hotkey?: string } } | undefined)?.props?.hotkey).toBe('s')
    await row.press({ key: 'seen-0' })
    const after = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect(await after.find({ key: 'callouts-band' })).toBeUndefined()
  })
})

describe('secrets', () => {
  test('a SECRET names only a .env file inside the repo', () => {
    expect(secretTarget('OPENROUTER_API_KEY in apps/web/.env.local')).toEqual({ name: 'OPENROUTER_API_KEY', path: 'apps/web/.env.local' })
    expect(secretTarget('`RESEND_API_KEY` in `.env`')).toEqual({ name: 'RESEND_API_KEY', path: '.env' })
    expect(secretTarget('KEY in ../other/.env')).toBeUndefined()
    expect(secretTarget('KEY in /etc/.env')).toBeUndefined()
    expect(secretTarget('KEY in ~/.zshrc')).toBeUndefined()
    expect(secretTarget('KEY in apps/web/config.ts')).toBeUndefined()
    expect(secretTarget('Paste your key')).toBeUndefined()
  })

  test('upsertEnv replaces the line, appends a new one, and quotes what a shell would split', () => {
    expect(upsertEnv('A=1\nKEY=old\n', 'KEY', 'new')).toBe('A=1\nKEY=new\n')
    expect(upsertEnv('A=1\n', 'KEY', 'sk-123')).toBe('A=1\nKEY=sk-123\n')
    expect(upsertEnv('', 'KEY', 'a b#c')).toBe('KEY="a b#c"\n')
  })

  test('the masked field keeps the real characters through typing and paste, wherever they land', () => {
    expect(nextSecret('', 's')).toBe('s')
    expect(nextSecret('s', '•k-12')).toBe('sk-12')
    expect(nextSecret('sk-12', '•••••')).toBe('sk-12')
    expect(nextSecret('abcd', '••x••')).toBe('abxcd')
    expect(nextSecret('abcd', 'x••••')).toBe('xabcd')
    expect(nextSecret('abcd', '•x•')).toBe('axd')
    // Two edits before the field is drawn again.
    expect(nextSecret('abxcd', '••xy••')).toBe('abxycd')
    expect(nextSecret('sk-12', 'sk-1')).toBe('sk-1')
  })

  test('a masked key with characters deleted starts over, since dots cannot say which went', () => {
    expect(nextSecret('sk-12', '••••')).toBe('')
    expect(nextSecret('axb', '•x•y')).toBe('')
    expect(nextSecret('sk-12', '')).toBe('')
  })

  test('deleting part of a pasted key clears the field and says so', async ($, on) => {
    const { toasts } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn('> [!SECRET] API_KEY in .env'))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    await row.input({ key: 'secret-0', text: 'sk-new', kind: 'change' } as never)
    await row.input({ key: 'secret-0', text: '•••••', kind: 'change' } as never)
    const after = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect((await after.find({ key: 'secret-0' }))?.props.value).toBe('')
    expect(toasts).toEqual(['Part of the key was deleted. Paste it again.'])
  })

  test('a pasted key goes into its .env file, is shown as dots, and never reaches the chat', async ($, on) => {
    const { sent, files, toasts } = world(on)
    files.set('/repo/apps/web/.env.local', 'NEXT_PUBLIC_URL=http://localhost:3000\n')
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn('> [!SECRET] OPENROUTER_API_KEY in apps/web/.env.local'))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    await row.input({ key: 'secret-0', text: 'sk-or-v1-abc', kind: 'change' } as never)
    const typed = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect((await typed.find({ key: 'secret-0' }))?.props.value).toBe('••••••••••••')
    expect(JSON.stringify(await typed.drawn())).not.toContain('sk-or')
    await typed.input({ key: 'secret-0', text: '••••••••••••', kind: 'submit' } as never)
    // The save runs after the press returns: wait for the message it ends with.
    for (let i = 0; i < 100 && sent.length === 0; i++) await new Promise(r => setTimeout(r, 5))
    expect(toasts).toEqual([])
    expect(files.get('/repo/apps/web/.env.local')).toBe('NEXT_PUBLIC_URL=http://localhost:3000\nOPENROUTER_API_KEY=sk-or-v1-abc\n')
    expect(sent).toEqual(['Saved OPENROUTER_API_KEY to apps/web/.env.local (12 characters; the value is not in this chat).'])
    expect(sent.join(' ')).not.toContain('sk-or')
  })

  const save = async ($: any, target: string) => {
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn(`> [!SECRET] ${target}`))
    const row = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    await row.input({ key: 'secret-0', text: 'sk-new', kind: 'change' } as never)
    await row.input({ key: 'secret-0', text: '••••••', kind: 'submit' } as never)
  }
  const settle = async (isDone: () => boolean) => {
    for (let i = 0; i < 100 && !isDone(); i++) await new Promise(r => setTimeout(r, 5))
  }

  test('a .env file that cannot be read is left alone, and the card stays to try again', async ($, on) => {
    const { sent, files, locked, toasts } = world(on)
    const env = '/repo/.env'
    files.set(env, 'DATABASE_URL=postgres://keep-me\n')
    locked.add(env)
    await save($, 'API_KEY in .env')
    await settle(() => toasts.length > 0 || sent.length > 0)
    expect(files.get(env)).toBe('DATABASE_URL=postgres://keep-me\n')
    expect(toasts).toEqual(['The key could not be saved.'])
    expect(sent).toEqual([])
    const after = await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: BAND })
    expect(await after.find({ key: 'secret-0' })).toBeDefined()
  })

  test('a .env file that is not there yet is made with the key', async ($, on) => {
    const { sent, files, toasts } = world(on)
    await save($, 'API_KEY in .env')
    await settle(() => toasts.length > 0 || sent.length > 0)
    expect(toasts).toEqual([])
    expect(files.get('/repo/.env')).toBe('API_KEY=sk-new\n')
  })
})

describe('hidden panel', () => {
  const hide = async ($: any, isCollapsed: boolean) => {
    await $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AbovePrompt', props: { ...BAND, isCollapsed } })
  }
  const reply = ($: any, text: string) => $.ui.mount({ plugin: 'callouts', surface: 'terminal', component: 'AssistantMessage', props: { text, isFirstOfReply: true } })
  const ASKS = 'Here.\n\n> [!ACTION] Sign in to ERP\n\n> [!ASK] Do steps 3 to 5?\n> - Yes (recommended)\n> - No'

  test('the card moves under the newest reply, answers there, and goes back when the panel shows', async ($, on) => {
    const { sent, clock } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await $.turn.complete(turn(ASKS))
    expect(await (await reply($, ASKS)).find({ key: 'callout-card' })).toBeUndefined()
    await hide($, true)
    await clock.advance(300)
    const msg = await reply($, ASKS)
    expect(await msg.find({ type: 'Text', text: ' ⚑ NEEDS YOU ' })).toBeDefined()
    expect(await msg.find({ key: 'show-1' })).toBeDefined()
    expect(await msg.find({ type: 'Input' })).toBeUndefined()
    expect(await (await reply($, 'an older reply')).find({ key: 'callout-card' })).toBeUndefined()
    await msg.press({ key: 'done-0' })
    expect(sent).toEqual(['Done: Sign in to ERP'])
    expect(await (await reply($, ASKS)).find({ key: 'opt-btn-0-0' })).toBeDefined()
    await hide($, false)
    await clock.advance(300)
    expect(await (await reply($, ASKS)).find({ key: 'callout-card' })).toBeUndefined()
  })

  test('an item still open follows the next reply, even one that marks nothing', async ($, on) => {
    const { clock } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await hide($, true)
    await clock.advance(300)
    await $.turn.complete(turn(ASKS))
    await $.turn.complete(turn('All tests pass.'))
    expect(await (await reply($, 'All tests pass.')).find({ key: 'callout-card' })).toBeDefined()
    expect(await (await reply($, ASKS)).find({ key: 'callout-card' })).toBeUndefined()
  })

  test('a key is never asked for in the prompt', async ($, on) => {
    const { clock } = world(on)
    await $.session.start({ cwd: '/repo', surface: 'terminal', isInteractive: true })
    await hide($, true)
    await clock.advance(300)
    const text = '> [!SECRET] OPENAI_API_KEY in .env.local'
    await $.turn.complete(turn(text))
    expect(await (await reply($, text)).find({ type: 'Text', text: /Never paste a key/ })).toBeDefined()
  })
})
