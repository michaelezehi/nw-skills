// calm: what is not for the person steps back, what is stands out. Four parts, one hook each:
// earlier replies fold, the band above the prompt is put in order, other mods' buttons there
// draw round, and the Plan pane is laid out to be read.
// Listed first in enabledPlugins, so its hooks run above the mods whose drawings it changes.
import { atom, memberOf, read, update } from 'claude-code'
import type { AbovePromptRow, Register, RenderElement } from 'claude-code'

import { headline, isLong } from './parse'
import { planBody } from './plan'
import { mapMarkdown, roundButtons, textOf } from './restyle'
import type { Look } from './restyle'

const epochAtom = atom({ plugin: 'calm', key: 'epoch' } as const, 0)
const offAtom = atom({ plugin: 'calm', key: 'isOff' } as const, false)
const openAtom = atom({ plugin: 'calm', key: 'isOpen' } as const, false)
const rulesAtom = atom({ plugin: 'calm', key: 'showRules' } as const, false)
const foldedAtom = atom({ plugin: 'calm', key: 'folded' } as const, [] as string[])

const RULES = 'reflect-mod'
const NEEDS = 'callouts'
/** Rows worth seeing only while nothing else is going on. */
const AMBIENT = new Set(['skins', 'cache-tax'])
/** Mods whose buttons are already drawn as they should be. */
const OWN = new Set(['callouts', 'calm'])
/** A meter this full is news, so it shows whatever else is on screen. */
const HIGH = 80
const TYPED = new Set(['composer', 'bridge'])
const MUTED = '#8a8a8a'
const LINE = '#585858'

/** Which prompt each reply was first drawn under. Module memory: a reload starts it over. */
const firstSeen = new Map<string, number>()

// Other mods' values, read as they are; undefined when that mod is not here.
const LOOK = { plugin: 'callouts', key: 'look' } as const
const PENDING = { plugin: 'reflect-mod', key: 'pending' } as const

export const isHigh = (text: string): boolean => [...text.matchAll(/(\d{1,3})%/g)].some(m => Number(m[1]) >= HIGH)

/** The band in reading order: what is only ambient first, what needs the person last. */
export function arrange(rows: readonly AbovePromptRow[], isBusy: boolean, showRules: boolean): AbovePromptRow[] {
  const needs = rows.filter(r => r.plugin === NEEDS)
  const isQuiet = isBusy || needs.length > 0
  const rest = rows.filter(r => {
    if (r.plugin === NEEDS) return false
    if (r.plugin === RULES) return showRules && !isQuiet
    return !AMBIENT.has(r.plugin) || !isQuiet || isHigh(textOf(r.tree))
  })
  return [...rest, ...needs]
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    if ((await $.store.get('isOff').catch(() => undefined)) === true) await update($, offAtom, () => true)
    await $.command.register({ name: 'calm', description: 'Fold earlier replies to one line, or stop folding them' }).catch(() => undefined)
    return started
  })

  on('command.run', { command: 'calm' }, async $ => {
    const isOff = await update($, offAtom, v => !v)
    await $.store.set('isOff', isOff)
    return { text: isOff ? 'Earlier replies stay open now.' : 'Earlier replies fold to one line. Click one to open it.' }
  })

  // Only the person's own prompt makes the replies above it old: a background task that starts
  // a turn must not fold a reply they have not read.
  on('prompt.submit', async ($, e, next) => {
    if (TYPED.has(e.origin.kind) && !e.text.trim().startsWith('/')) await update($, epochAtom, n => n + 1)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AssistantMessage' }, async ($, e, next) => {
    const epoch = await read($, epochAtom)
    const id = e.requestId ?? ''
    const seen = firstSeen.get(id) ?? epoch
    if (id) firstSeen.set(id, seen)
    if (!id || !isLong(e.props.text)) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    // The mods beneath each draw a part of the reply, so the copy of all of it is made here.
    const whole = async (): Promise<JSX.Element> => (
      <Box key="calm-whole" flexDirection="column">
        {await next(e)}
        {e.surface === 'terminal' && (
          <Box flexDirection="row" justifyContent="flex-end">
            <Button
              key="calm-copy"
              label="Copy reply"
              plain
              dimColor
              onPress={() => $.ui.copy({ text: e.props.text, surface: e.surface }).then(r => $.ui.toast(r.isCopied ? 'Copied' : 'Could not copy here'))}
            />
          </Box>
        )}
      </Box>
    )
    if (seen === epoch || (await read($, offAtom))) return whole()

    const mine = memberOf(openAtom, e)
    const isOpen = await read($, mine)
    const lines = e.props.text.split('\n').filter(l => l.trim()).length
    return (
      <Box key="calm-reply" flexDirection="column">
        <Box flexDirection="row" gap={2}>
          <Box flexShrink={1}>
            <Button key="calm-fold" label={isOpen ? 'Fold this reply' : headline(e.props.text)} plain onPress={() => update($, mine, v => !v)}>
              <Text color={LINE}>{isOpen ? '▾ ' : '▸ '}</Text>
              <Text color={MUTED} wrap="truncate-end">
                {isOpen ? 'Fold' : headline(e.props.text)}
              </Text>
            </Button>
          </Box>
          {!isOpen && (
            <Box flexShrink={0}>
              <Text color={LINE}>{`${lines} lines`}</Text>
            </Box>
          )}
        </Box>
        {isOpen && (await whole())}
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt', plugin: '*' }, async ($, e, next) => {
    const tree = await next(e)
    if (!tree || typeof tree !== 'object' || OWN.has(String(e.plugin)) || e.surface !== 'terminal') return tree
    const look = ((await $.state.get(LOOK as never).catch(() => undefined)) as { value?: Look } | undefined)?.value ?? 'round'
    return roundButtons(tree as RenderElement, look) as RenderElement
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePromptList' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const showRules = await read($, rulesAtom)
    const rows = arrange(e.props.rows, e.props.isWorking, showRules)
    const settled = await next({ ...e, props: { ...e.props, rows } })
    const hasRules = e.props.rows.some(r => r.plugin === RULES)
    const isQuiet = e.props.isWorking || e.props.rows.some(r => r.plugin === NEEDS)
    if (!hasRules || isQuiet) return settled
    const pending = ((await $.state.get(PENDING as never).catch(() => undefined)) as { value?: unknown } | undefined)?.value
    const n = Array.isArray(pending) ? pending.length : 0
    const { Box, Text, Button } = $.ui.resolve(e)
    return (
      <Box key="calm-band" flexDirection="column">
        <Button key="calm-rules" label="Rule suggestions" plain onPress={() => update($, rulesAtom, v => !v)}>
          <Text color={MUTED}>{`${showRules ? '▾' : '▸'} ${n} suggested ${n === 1 ? 'rule' : 'rules'} to save`}</Text>
        </Button>
        {settled}
      </Box>
    )
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', plugin: '*' }, async ($, e, next) => {
    const tree = await next(e)
    if (e.props.title !== 'Plan' || e.surface !== 'terminal' || !tree || typeof tree !== 'object') return tree
    const folded = await read($, foldedAtom)
    const ui = $.ui.resolve(e)
    let n = 0
    return mapMarkdown(tree as RenderElement, (text, source) =>
      planBody({
        ui,
        text,
        source,
        id: String(n++),
        folded,
        toggle: heading => void update($, foldedAtom, list => (list.includes(heading) ? list.filter(h => h !== heading) : [...list, heading])).catch(() => undefined),
      }),
    ) as RenderElement
  }).catch(($, e, next) => next(e))
}
