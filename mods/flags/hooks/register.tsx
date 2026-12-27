// flags: a checkpoint beside every message the person typed, and a way back to each. The flag
// goes beside whatever draws the message beneath; a long message folds once a newer one is
// sent. List it before mods that draw messages (paste-view, skins) in enabledPlugins.
import { atom, memberOf, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Mark } from '../types'
import { FLAG_COLUMNS, FLAG_ROWS, REACHED, colorOf, flagCells } from './flag'
import { foldOf, inOrder, settle, step, titleOf, withMark } from './marks'

const marksAtom = atom({ plugin: 'flags', key: 'marks' } as const, [] as Mark[])
const atAtom = atom({ plugin: 'flags', key: 'at' } as const, '')
const listAtom = atom({ plugin: 'flags', key: 'isListOpen' } as const, false)
const openAtom = atom({ plugin: 'flags', key: 'isOpen' } as const, false)

const TYPED = new Set(['composer', 'bridge', 'sdk'])
const INK = '#000000'
const FG = '#eeeeee'
const MUTED = '#8a8a8a'
const FAINT = '#585858'
const QUIET = '#303030'
/** Messages the open list shows at once, newest last. */
const LISTED = 8

/**
 * The newest row's id: the foot of the chat has no name of its own to jump to. The line that
 * closes a turn is best, as a reply taller than the window would show its top.
 */
let lastReply = ''
const seenRows = new Set<string>()
/** Take a row for the foot the first time it is drawn; old ones are drawn again on a scroll. */
function foot(id: string | undefined): void {
  if (!id || seenRows.has(id)) return
  seenRows.add(id)
  lastReply = id
}
/** The person folded the panel above the prompt away. */
let isStripHidden = false
/** The chat was scrolled back when the strip last drew. */
let wasBack = false

/** Keys at the prompt, and where each goes. Plain up and down stay the prompt's own history. */
export const CHORDS: Readonly<Record<string, 'up' | 'down' | 'end'>> = { 'ctrl+x u': 'up', 'ctrl+x n': 'down', 'ctrl+x l': 'end' }

/** A button's words wrap whatever their `wrap` says, so a long title is cut here. */
const clip = (text: string, room: number): string => {
  const chars = [...text]
  return chars.length > room ? `${chars.slice(0, Math.max(8, room) - 1).join('')}…` : text
}

/** The marks in the chat's own order, one a message: rows can be drawn out of it, as on a resume. */
async function ordered($: EngineInterface): Promise<Mark[]> {
  const marks = await read($, marksAtom)
  const rows = await $.session.messages({ last: 4096 }).catch(() => [])
  const ids = Array.isArray(rows) ? rows.flatMap(r => (r.uuid ? [r.uuid] : [])) : []
  return inOrder(settle(marks, ids), ids)
}

/** Whether the chat moved; a refusal and a failure read the same to the person. */
const reveal = async ($: EngineInterface, id: string, block: 'start' | 'end'): Promise<boolean> =>
  $.ui.scroll({ to: { requestId: id }, block }).then(r => r.deny === undefined, () => false)

/** Bring message `id` to the top of the view. Only a press or a typed command may move the chat. */
async function jump($: EngineInterface, id: string): Promise<boolean> {
  if (!(await reveal($, id, 'start'))) return false
  await update($, atAtom, () => id)
  return true
}

async function toFoot($: EngineInterface): Promise<boolean> {
  await update($, atAtom, () => '')
  const to = lastReply || (await read($, marksAtom)).at(-1)?.id
  return to ? reveal($, to, 'end') : true
}

// Reads only what is already sorted: a key has 50 ms to be answered before it goes on to the prompt.
/** Down from here leaves the last flag behind; the strip then stands at the foot. */
async function isPastLast($: EngineInterface): Promise<boolean> {
  if (step(await read($, marksAtom), await read($, atAtom), 1)) return false
  await update($, atAtom, () => '')
  return true
}

async function go($: EngineInterface, by: -1 | 1): Promise<void> {
  const marks = await read($, marksAtom)
  const next = step(marks, await read($, atAtom), by)
  if (!(next ? await jump($, next.id) : await toFoot($))) $.ui.toast('That message is out of reach here.')
  // With the panel hidden, nothing else says where the chat went.
  else if (isStripHidden) $.ui.toast(next ? `⚑ ${marks.indexOf(next) + 1}/${marks.length}  ${titleOf(next.text).slice(0, 60)}` : 'Back at the end.')
}

/** Add a message, then put them all in the chat's order. */
async function keep($: EngineInterface, mark: Mark): Promise<void> {
  await update($, marksAtom, list => withMark(list, mark))
  const before = new Set((await read($, marksAtom)).map(m => m.id))
  const sorted = (await ordered($)).map(m => m.id)
  // One that came in while the chat was read is in neither list; it stays, at the end.
  await update($, marksAtom, list => inOrder(list, sorted).filter(m => sorted.includes(m.id) || !before.has(m.id)))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await $.command.register({ name: 'flag', description: 'Jump to one of your messages: by number, or the one before', argumentHint: '[number | end]' }).catch(() => undefined)
    return started
  })

  // A cleared chat has none of its old messages to go back to.
  on('classic.SessionStart', async ($, e, next) => {
    if (e.source === 'clear') {
      lastReply = ''
      await update($, marksAtom, () => [])
      await update($, atAtom, () => '')
      await update($, listAtom, () => false)
    }
    return next(e)
  })

  on('command.run', { command: 'flag' }, async ($, e) => {
    const word = String(e.args ?? '').trim().toLowerCase()
    const marks = await ordered($)
    if (word === 'end') return { text: (await toFoot($)) ? 'Back at the end.' : 'Could not move the chat here.' }
    const target = word === '' ? step(marks, await read($, atAtom), -1) : marks[Number(word) - 1]
    if (!target) return { text: marks.length ? `Flags run from 1 to ${marks.length}.` : 'No flags yet.' }
    return { text: (await jump($, target.id)) ? `Flag ${marks.indexOf(target) + 1}: ${titleOf(target.text).slice(0, 80)}` : 'Could not move the chat here.' }
  })

  on('prompt.submit', async ($, e, next) => {
    if (TYPED.has(e.origin.kind)) {
      await update($, atAtom, () => '')
      await update($, listAtom, () => false)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // A jump is made before `next`, so it counts as the person's own and the key goes no further.
  // Down past the newest message, and `end`, run the engine's own scroll to the bottom instead.
  on('ui.key', { component: 'Prompt', key: ['up', 'down'], meta: true }, async ($, e, next) => {
    if ((await read($, marksAtom)).length === 0) return next(e)
    if (e.key === 'down' && (await isPastLast($))) return next({ ...e, action: 'scroll:bottom' })
    await go($, e.key === 'up' ? -1 : 1)
    return {}
  }).catch(($, e, next) => next(e))
  on('ui.key', { component: 'Prompt', key: ['ctrl+x u', 'ctrl+x n', 'ctrl+x l'] }, async ($, e, next) => {
    const to = CHORDS[e.key]
    if (!to || (await read($, marksAtom)).length === 0) return next(e)
    if (to === 'end') await update($, atAtom, () => '')
    if (to === 'end' || (to === 'down' && (await isPastLast($)))) return next({ ...e, action: 'scroll:bottom' })
    await go($, to === 'up' ? -1 : 1)
    return {}
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    foot(e.requestId)
    return next(e)
  })
  on('ui.render', { component: 'TurnDuration' }, ($, e, next) => {
    foot(e.requestId)
    return next(e)
  })

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || !TYPED.has(e.props.origin.kind) || !e.requestId || !e.props.text.trim()) return next(e)
    const { requestId: id } = e
    const { text } = e.props
    const marks = await read($, marksAtom)
    const known = marks.findIndex(m => m.id === id)
    // Written after this drawing is done: a hook that draws does not change what it reads.
    if (known < 0 || marks[known]!.text !== text) $.clock.after(0, () => void keep($, { id, text }).catch(() => undefined))

    const n = known < 0 ? marks.length : known
    const color = (await read($, atAtom)) === id ? REACHED : colorOf(n)
    const { Box, Text, Button, Raster } = $.ui.resolve(e)
    const mine = memberOf(openAtom, e)
    // The newest stays whole: it is what the work on screen is about.
    const fold = n < marks.length - 1 && !e.props.isExpanded ? foldOf(text) : null
    const isOpen = fold !== null && (await read($, mine))
    const toggle = () => update($, mine, v => !v)

    return (
      <Box key="flag-row" flexDirection="row" gap={1} marginTop={1}>
        <Box flexDirection="column" flexShrink={0} width={FLAG_COLUMNS + 1}>
          <Raster key="flag" columns={FLAG_COLUMNS} rows={FLAG_ROWS} cells={flagCells(color)} />
          <Text color={INK} backgroundColor={color} bold>
            {` ${n + 1} `}
          </Text>
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          {fold && !isOpen ? (
            <Box key="flag-fold" flexDirection="column" paddingY={1}>
              {fold.head.map((line, i) => (
                <Text key={`head-${i}`} color={FG} wrap="truncate-end">
                  {line}
                </Text>
              ))}
              <Button key="flag-open" label={`Show ${fold.hidden}`} plain onPress={toggle}>
                <Text color={color}>{`▾ ${fold.hidden}`}</Text>
              </Button>
            </Box>
          ) : (
            await next(e)
          )}
          {isOpen && (
            <Button key="flag-close" label="Fold this message" plain onPress={toggle}>
              <Text color={color}>▴ Fold</Text>
            </Button>
          )}
        </Box>
      </Box>
    )
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const marks = await read($, marksAtom)
    if (e.surface !== 'terminal' || e.props.hasSurvey || e.props.view.agentId !== undefined || marks.length < 2) return next(e)
    isStripHidden = e.props.isCollapsed
    // Scrolled back to the end by hand: the next arrow starts from there.
    if (wasBack && e.props.view.isScrolledBack === false) $.clock.after(0, () => void update($, atAtom, () => '').catch(() => undefined))
    wasBack = e.props.view.isScrolledBack === true
    const { Box, Text, Button } = $.ui.resolve(e)
    const at = e.props.view.isScrolledBack === false ? '' : await read($, atAtom)
    const i = marks.findIndex(m => m.id === at)
    const isListOpen = await read($, listAtom)
    const shown = i < 0 ? marks.length - 1 : i
    const color = i < 0 ? colorOf(shown) : REACHED

    // No hotkey: a plain button writes it out in front (`[: `), which reads as noise.
    const arrow = (key: string, glyph: string, label: string, onPress: () => Promise<unknown>): JSX.Element => (
      <Button key={key} label={label} onPress={onPress} plain>
        <Text color={FG} backgroundColor={QUIET} bold>
          {` ${glyph} `}
        </Text>
      </Button>
    )
    const room = Math.max(2, Math.min(LISTED, e.props.maxRows - 8))
    const from = Math.max(0, Math.min(marks.length - room, shown - Math.floor(room / 2)))

    return (
      <Box key="flags-strip" flexDirection="column" marginTop={1}>
        {isListOpen && (
          <Box key="flags-list" flexDirection="column" marginY={1}>
            {marks.slice(from, from + room).map((m, k) => {
              const n = from + k
              return (
                <Box key={`pick-row-${n}`} flexDirection="row" gap={1}>
                  <Box width={5} flexShrink={0}>
                    <Text color={INK} backgroundColor={colorOf(n)} bold>
                      {` ${String(n + 1).padStart(2)} `}
                    </Text>
                  </Box>
                  <Box flexGrow={1} flexShrink={1}>
                    <Button key={`pick-${n}`} label={titleOf(m.text)} plain onPress={() => jump($, m.id).then(ok => (ok ? undefined : $.ui.toast('That message is out of reach here.')))}>
                      <Text color={n === shown ? FG : MUTED} wrap="truncate-end">
                        {clip(titleOf(m.text), e.props.bodyColumns - 8)}
                      </Text>
                    </Button>
                  </Box>
                </Box>
              )
            })}
          </Box>
        )}
        <Box flexDirection="row" gap={1}>
          {arrow('flag-up', '↑', 'Your message before', () => go($, -1))}
          {arrow('flag-down', '↓', 'Your next message', () => go($, 1))}
          <Box flexShrink={0}>
            <Text color={INK} backgroundColor={color} bold>
              {` ⚑ ${shown + 1}/${marks.length} `}
            </Text>
          </Box>
          <Box flexGrow={1} flexShrink={1}>
            <Button key="flags-toggle" label="All your messages" plain onPress={() => update($, listAtom, v => !v)}>
              <Text color={MUTED} wrap="truncate-end">
                {`${isListOpen ? '▾' : '▸'} ${clip(titleOf(marks[shown]!.text), e.props.bodyColumns - 40)}`}
              </Text>
            </Button>
          </Box>
          {i >= 0 && (
            <Button key="flag-end" label="Back to the end" plain onPress={() => toFoot($)}>
              <Text color={FAINT}>end ⤓</Text>
            </Button>
          )}
          <Box flexShrink={0}>
            <Text color={FAINT}>⌥↑ ⌥↓</Text>
          </Box>
        </Box>
      </Box>
    )
  }).catch(($, e, next) => next(e))
}
