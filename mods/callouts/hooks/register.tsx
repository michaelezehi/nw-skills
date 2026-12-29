// callouts: what a reply marks for the person stands out. `> [!ACTION]` and `> [!SECRET]`
// draw as yellow cards, `> [!ASK]` and `> [!INPUT]` as violet ones, `> [!REVIEW]` as a violet
// outline, and all stay listed above the prompt, each with its answer, until answered or
// dismissed; a key typed into a SECRET goes straight into its .env file. `> [!DONE]` draws
// as a finished banner.
// Every function that takes `$` lives in this file: the engine follows `$` across no import.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Callout, Look } from '../types'

import { askHeader, band } from './band'
import type { BandInput } from './band'
import type { Table } from './button'
import { calloutBlock } from './draw'
import { DEFAULT_PALETTE, parsePalette, themePath } from './palette'
import { addNew, openOf, parseCallouts, upsertEnv } from './parse'

const openAtom = atom({ plugin: 'callouts', key: 'open' } as const, [])
const paletteAtom = atom({ plugin: 'callouts', key: 'palette' } as const, DEFAULT_PALETTE)
const lookAtom = atom({ plugin: 'callouts', key: 'look' } as const, 'round' as Look)
const shownAtom = atom({ plugin: 'callouts', key: 'shown' } as const, '')
const LOOKS: readonly Look[] = ['round', 'pill', 'flat']
const sentAtom = atom({ plugin: 'callouts', key: 'sent' } as const, 0)
/** The width of the panel above the prompt while the person has it hidden; 0 while it shows. */
const hiddenAtom = atom({ plugin: 'callouts', key: 'hidden' } as const, 0)
/** The newest reply, which carries the card while the panel is hidden. */
const hostAtom = atom({ plugin: 'callouts', key: 'host' } as const, '')
const typedAtom = atom({ plugin: 'callouts', key: 'typed' } as const, {})

/**
 * What the person has typed into each SECRET field, by item key. Module memory only: never
 * in $.state, the transcript or a message, and dropped once saved or dismissed.
 */
const secrets = new Map<string, string>()
/** The note typed beside each item, by item key, until a button or Enter sends it. */
const notes = new Map<string, string>()

/** `text` with the note typed beside it, if there is one. */
export const withNote = (text: string, note: string | undefined): string => (note?.trim() ? `${text}\n${note.trim()}` : text)

/** Whether `text` is the closing block of `answer`. */
export const isLastOf = (answer: string, text: string): boolean => text.trim() !== '' && answer.trimEnd().endsWith(text.trim())

/** The hidden panel's width as the last drawing saw it, 0 while it shows. */
let seenWidth = 0
/** How often that is copied to state: a drawing may not write state, even through a timer it starts. */
const WATCH_MS = 300

/** What this turn has marked so far, before its closing reply. */
let midTurn: Callout[] = []
const keyOf = (c: Callout): string => `${c.kind}:${c.title}`

/**
 * The key after an edit, from the masked value the field now holds: the dots before and after the
 * new text stand for the key's own ends. Empty when dots alone went, or text landed in two places:
 * dots do not say which characters they were, and a wrong guess would save a broken key.
 */
export function nextSecret(current: string, fieldValue: string): string {
  if (/^•*$/.test(fieldValue)) return fieldValue.length === current.length ? current : ''
  const [, before, typed, after] = fieldValue.match(/^(•*)([^•]+)(•*)$/) ?? []
  if (before === undefined || typed === undefined || after === undefined) return ''
  return current.slice(0, before.length) + typed + current.slice(Math.max(before.length, current.length - after.length))
}

/** Read the Devdeck theme, so the cards share the palette the person picked. */
async function loadPalette($: EngineInterface): Promise<void> {
  const xdg = await $.env.get('XDG_CONFIG_HOME').catch(() => undefined)
  const home = await $.env.get('HOME').catch(() => undefined)
  const path = themePath(xdg, home)
  const text = path === null ? null : await $.fs.read(path).then(out => (typeof out === 'string' ? out : null), () => null)
  await update($, paletteAtom, () => parsePalette(text))
}

/** Drop item `c`, and anything typed into it. */
async function drop($: EngineInterface, c: Callout): Promise<void> {
  secrets.delete(keyOf(c))
  notes.delete(keyOf(c))
  await update($, typedAtom, typed => Object.fromEntries(Object.entries(typed).filter(([k]) => k !== keyOf(c))))
  await update($, openAtom, list => list.filter(x => keyOf(x) !== keyOf(c)))
}

/** Write the typed key into its .env file and tell the chat where it went, without the value. */
async function saveSecret($: EngineInterface, c: Callout): Promise<void> {
  const value = secrets.get(keyOf(c)) ?? ''
  if (!c.secret || !value || /[\r\n]/.test(value)) {
    $.ui.toast(value ? 'A key cannot hold a line break.' : 'Paste the key first.')
    return
  }
  const { name } = c.secret
  // Anchored to the session's folder, so the key lands in this repo whatever the process cwd.
  const cwd = await $.session.cwd()
  if (!cwd.startsWith('/')) throw new Error('no working directory')
  const path = `${cwd.replace(/\/+$/, '')}/${c.secret.path}`
  // Only a missing file starts empty. One that is there but cannot be read stops the save, or its other keys are lost.
  const before = (await $.fs.exists(path)) ? await $.fs.read(path) : ''
  await $.fs.write(path, upsertEnv(before, name, value))
  await drop($, c)
  await $.prompt.submit({ text: `Saved ${name} to ${c.secret.path} (${value.length} characters; the value is not in this chat).`, wait: false })
}

/** Where the card is drawn: the room it has, and whether a field there can be typed in. */
type Place = Pick<BandInput, 'isTerminal' | 'columns' | 'maxRows' | 'hasFields'>

/** The card of everything open, its buttons wired; null when nothing is. */
async function card($: EngineInterface, ui: Table, place: Place): Promise<JSX.Element | null> {
  const palette = await read($, paletteAtom)
  const open = await read($, openAtom)
  const typed = await read($, typedAtom)
  const shown = await read($, shownAtom)
  const sent = await read($, sentAtom)
  const at = (index: number): Callout | undefined => open[index]
  return band({
    ui,
    ...place,
    open,
    palette,
    look: await read($, lookAtom),
    shown: open.findIndex(c => keyOf(c) === shown),
    show: index => {
      const c = at(index)
      if (c) void update($, shownAtom, () => keyOf(c)).catch(() => undefined)
    },
    masked: Object.fromEntries(open.map((c, i) => [i, typed[keyOf(c)] ?? 0])),
    answer: (index, text) => {
      const c = at(index)
      if (!c) return
      const full = withNote(text, notes.get(keyOf(c)))
      // `wait: false` lets it into a turn that is running, so it need not finish first.
      void drop($, c)
        .then(() => $.prompt.submit({ text: full, wait: false }))
        .catch(() => undefined)
    },
    dismiss: index => {
      const c = at(index)
      if (!c) return
      const note = notes.get(keyOf(c))?.trim()
      void drop($, c)
        .then(() => (note ? $.prompt.submit({ text: withNote(`${c.kind === 'review' ? 'Seen' : 'Not now'}: ${c.title}`, note), wait: false }) : undefined))
        .catch(() => undefined)
    },
    note: (index, value) => {
      const c = at(index)
      if (c) notes.set(keyOf(c), value)
    },
    sendNote: (index, value) => {
      const c = at(index)
      if (!c || !value.trim()) return
      notes.delete(keyOf(c))
      void update($, sentAtom, n => n + 1)
        .then(() => $.prompt.submit({ text: `About "${c.title}": ${value.trim()}`, wait: false }))
        .catch(() => undefined)
    },
    sent,
    secretInput: (index, value) => {
      const c = at(index)
      if (!c) return
      const typedNow = nextSecret(secrets.get(keyOf(c)) ?? '', value)
      secrets.set(keyOf(c), typedNow)
      if (value && !typedNow) $.ui.toast('Part of the key was deleted. Paste it again.')
      void update($, typedAtom, t => ({ ...t, [keyOf(c)]: typedNow.length })).catch(() => undefined)
    },
    secretSubmit: index => {
      const c = at(index)
      if (c) void saveSecret($, c).catch(() => $.ui.toast('The key could not be saved.'))
    },
  })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    secrets.clear()
    await update($, openAtom, () => [])
    await update($, typedAtom, () => ({}))
    await update($, shownAtom, () => '')
    await update($, hostAtom, () => '')
    let written = -1
    $.clock.every(WATCH_MS, () => {
      if (written === seenWidth) return
      written = seenWidth
      void update($, hiddenAtom, () => seenWidth).catch(() => (written = -1))
    })
    await loadPalette($).catch(() => undefined)
    const saved = await $.store.get('look').catch(() => undefined)
    if (LOOKS.includes(saved as Look)) await update($, lookAtom, () => saved as Look)
    await $.command
      .register({ name: 'buttons', description: 'How buttons above the prompt draw: round, pill (needs a Nerd Font) or flat', argumentHint: '[round | pill | flat]' })
      .catch(() => undefined)
    return started
  })

  on('command.run', { command: 'buttons' }, async ($, e) => {
    const want = String(e.args ?? '').trim().toLowerCase() as Look
    if (!LOOKS.includes(want)) return { text: `Buttons are ${await read($, lookAtom)}. Choose with /buttons round, /buttons pill or /buttons flat.` }
    await update($, lookAtom, () => want)
    await $.store.set('look', want)
    return { text: `Buttons are ${want} now.` }
  })

  // What a reply marks between two tool calls counts too: focus mode never shows that text, so
  // the card is the only place the person sees it.
  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined) midTurn = []
    return next(e)
  })
  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    if (e.agentId === undefined && result.answer.includes('[!')) {
      const found = openOf(parseCallouts(result.answer))
      if (found.length > 0) {
        midTurn = addNew(midTurn, found)
        await update($, openAtom, list => addNew(list, found))
        await update($, hostAtom, () => result.answer)
        // With the panel hidden, focus mode shows nothing of this until the turn ends.
        if ((await read($, hiddenAtom)) > 0) $.ui.toast(`Needs you: ${found[0]!.title}`, { timeoutMs: 12_000 })
      }
    }
    return result
  })

  // A reply that marks something replaces the list; a reply that marks nothing leaves it, so
  // an open question survives an unrelated command. The theme is read again with it.
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    // A subagent's turn is not the reply the person reads.
    if (e.agentId === undefined && !e.isAborted) {
      // The closing reply's own wording first, then what the turn marked before it, less what the
      // person already answered while it ran.
      const waiting = new Set((await read($, openAtom)).map(keyOf))
      const own = openOf(parseCallouts(e.answer))
      const open = addNew(own, midTurn.filter(c => waiting.has(keyOf(c))))
      midTurn = []
      if (e.answer.trim()) await update($, hostAtom, () => e.answer)
      if (open.length > 0) {
        secrets.clear()
        await update($, typedAtom, () => ({}))
        await update($, shownAtom, () => '')
        await update($, openAtom, () => open)
      }
      await loadPalette($).catch(() => undefined)
    }
    return done
  })

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const segments = parseCallouts(e.props.text)
    const ui = $.ui.resolve(e)
    // The panel above the prompt is hidden, so the card goes under the newest reply instead.
    const width = e.surface === 'terminal' ? await read($, hiddenAtom) : 0
    const isHost = width > 0 && isLastOf(await read($, hostAtom), e.props.text)
    const mine = isHost ? await card($, ui, { isTerminal: true, columns: Math.max(24, width - 4), maxRows: 60, hasFields: false }) : null
    if (mine === null && !segments.some(s => s.kind === 'callout')) return next(e)
    const palette = await read($, paletteAtom)
    const parts: JSX.Element[] = []
    for (const [i, s] of segments.entries()) {
      // Markdown between the cards keeps the engine's own drawing: tables, code, lists.
      if (s.kind === 'markdown') parts.push(<ui.Box key={`md-${i}`}>{await next({ ...e, props: { ...e.props, text: s.text } })}</ui.Box>)
      else parts.push(calloutBlock(ui, s.callout, palette, `callout-${i}`, e.surface === 'terminal'))
    }
    return (
      <ui.Box key="callouts-message" flexDirection="column">
        {parts}
        {mine}
      </ui.Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    // Only the terminal hides the panel.
    if (e.surface === 'terminal') seenWidth = e.props.isCollapsed ? e.props.bodyColumns : 0
    if ((await read($, openAtom)).length === 0 || e.props.hasSurvey) return next(e)
    const mine = await card($, $.ui.resolve(e), { isTerminal: e.surface === 'terminal', columns: e.props.bodyColumns, maxRows: e.props.maxRows, hasFields: true })
    if (mine === null) return next(e)
    const ui = $.ui.resolve(e)
    return (
      <ui.Box key="callouts-above" flexDirection="column">
        {mine}
        {await next(e)}
      </ui.Box>
    )
  })

  // Claude Code's own dialog stays whole; a line above it says what is recommended.
  on('ui.render', { component: 'AskUserQuestion' }, async ($, e, next) => {
    const ui = $.ui.resolve(e)
    return (
      <ui.Box key="callouts-question" flexDirection="column">
        {askHeader(ui, e.props.questions)}
        {await next(e)}
      </ui.Box>
    )
  })
}
