import type { EngineInterface } from 'claude-code'

import type { MainCall, MainPhase, MainThread } from '../types'

import { rgbOf } from './cells'
import { frameOf } from './motion'
import { fmtAgo, mainNow } from './now'
import { LINE, wakeLine } from './pulse'
import { QUEST_COLUMNS, questPicture } from './quest'
import { ENTRY_ROWS, TEXT_ROWS } from './room'
import type { Room } from './room'
import { wrap } from './summary'
import { lineCells } from './swag'

// What the main thread is doing, in one panel: a reader that shows the item in hand, and under it
// one folded line for the turn's finished calls, which a click opens as a list.

type Kind = 'live' | 'phase' | 'done' | 'write' | 'failed' | 'background'

export type Entry = { id: string; kind: Kind; tool: string; label: string; detail?: string; time: string }

const LOOK: Record<Kind, { glyph: string; color: string; word: string }> = {
  live: { glyph: '●', color: '#5fd7ff', word: 'running' },
  phase: { glyph: '◆', color: '#af87ff', word: '' },
  done: { glyph: '✓', color: '#5fd7af', word: '✓ done' },
  write: { glyph: '✎', color: '#ffd75f', word: '✎ edited' },
  failed: { glyph: '✗', color: '#ff5f5f', word: '✗ failed' },
  background: { glyph: '◌', color: '#af87ff', word: '◌ in background' },
}
const MUTED = '#8a8a8a'
const FRAME = '#4e4e4e'
const TOOL_COLUMNS = 12
const MOST_TICKS = 40

const phaseText = (p: MainPhase): string =>
  p.kind === 'asking' ? 'Waiting for a response' : p.kind === 'thinking' ? 'Thinking' : p.kind === 'writing' ? 'Writing the reply' : `Preparing a ${p.tool} call`

const spent = (ms: number): string => (ms < 1_000 ? `${Math.max(0, Math.round(ms))}ms` : ms < 10_000 ? `${(ms / 1_000).toFixed(1)}s` : fmtAgo(ms))

const kindOf = (c: MainCall): Kind => (c.isError ? 'failed' : c.isBackground ? 'background' : c.isWrite ? 'write' : 'done')

const finished = (c: MainCall): Entry => ({
  id: c.id,
  kind: kindOf(c),
  tool: c.tool,
  label: c.label,
  detail: c.detail,
  time: c.isBackground && !c.isError ? '' : spent(c.ms),
})

const pastOf = (m: MainThread): MainCall[] => m.log.filter(c => c.at >= m.turnAt)

/** The item in hand and what runs beside it: the call out longest, so quick ones do not push it off. */
export function readerOf(m: MainThread, at: number): { item: Entry | null; others: MainCall[] } {
  const [first, ...others] = m.active
  if (first) return { item: { id: first.id, kind: 'live', tool: first.tool, label: first.label, detail: first.detail, time: fmtAgo(at - first.at) }, others }
  if (m.isBusy && m.phase) return { item: { id: 'phase', kind: 'phase', tool: 'Claude', label: phaseText(m.phase), time: fmtAgo(at - m.phase.at) }, others: [] }
  const last = pastOf(m).at(-1)
  return { item: last ? finished(last) : null, others: [] }
}

/** This turn's finished calls that fit in `most`, newest first, and how many did not. */
export function logOf(m: MainThread, most: number): { entries: Entry[]; earlier: number } {
  const past = pastOf(m)
  const entries = past.slice(-most).reverse().map(finished)
  return { entries: most > 0 ? entries : [], earlier: Math.max(m.calls ?? 0, past.length) - (most > 0 ? entries.length : 0) }
}

/** The turn as a row of ticks, oldest first, runs of one kind together. */
export function ticksOf(m: MainThread, most: number): { kind: Kind; count: number }[] {
  const runs: { kind: Kind; count: number }[] = []
  for (const c of most > 0 ? pastOf(m).slice(-most) : []) {
    const last = runs.at(-1)
    if (last?.kind === kindOf(c)) last.count++
    else runs.push({ kind: kindOf(c), count: 1 })
  }
  return runs
}

type Ui = Record<'Box' | 'Text' | 'Button' | 'Raster', (p: Record<string, unknown>) => JSX.Element>

function row({ Box }: Ui, key: string, left: JSX.Element, right: JSX.Element | false): JSX.Element {
  return (
    <Box key={key} flexDirection="row" justifyContent="space-between">
      <Box flexGrow={1} flexShrink={1}>{left}</Box>
      <Box flexShrink={0} marginLeft={2}>{right}</Box>
    </Box>
  )
}

function reader(ui: Ui, item: Entry | null, others: MainCall[], isBusy: boolean, width: number, rows: number, line: JSX.Element | false): JSX.Element {
  const { Box, Text } = ui
  const look = LOOK[item?.kind ?? 'phase']
  const isNow = item?.kind === 'live' || item?.kind === 'phase'
  const words = wrap(item ? item.label || item.tool : isBusy ? 'Starting' : '', width, item?.detail ? Math.max(1, rows / 2) : rows)
  const detail = item?.detail ? wrap(item.detail, width, rows - words.length) : []
  const beside = others.map(c => `${c.tool} ${c.label}`.trim()).join('  ·  ')
  return (
    <Box key="now-reader" flexDirection="column" marginTop={1}>
      {row(
        ui,
        'now-item',
        <Text wrap="truncate-end">
          {item && <Text color={isNow ? '#000000' : '#eeeeee'} backgroundColor={isNow ? look.color : '#444444'} bold>{` ${item.tool} `}</Text>}
          {item && look.word !== '' && <Text color={look.color}>{`  ${look.word}`}</Text>}
        </Text>,
        item !== null && <Text color={isNow ? look.color : MUTED} bold={isNow}>{item.time}</Text>,
      )}
      <Box flexDirection="column" height={rows} overflow="hidden">
        {words.map((text, i) => (
          <Box key={`now-text-${i}`}>
            <Text color={isNow ? undefined : MUTED} bold={isNow} wrap="truncate-end">
              {text}
            </Text>
          </Box>
        ))}
        {detail.map((text, i) => (
          <Box key={`now-detail-${i}`}>
            <Text color={MUTED} wrap="truncate-end">
              {text}
            </Text>
          </Box>
        ))}
      </Box>
      {line}
      <Box height={1}>
        {others.length > 0 && (
          <Text wrap="truncate-end">
            <Text color={LOOK.live.color}>{`+${others.length} running  `}</Text>
            <Text color={MUTED}>{beside}</Text>
          </Text>
        )}
      </Box>
    </Box>
  )
}

function entryRow({ Box, Text }: Ui, n: Entry, width: number): JSX.Element {
  const look = LOOK[n.kind]
  const color = n.kind === 'failed' ? look.color : MUTED
  return (
    <Box key={`act-${n.id}`} flexDirection="column">
      <Text dimColor wrap="truncate-end">
        {'╌ '.repeat(Math.max(1, Math.floor(width / 2)))}
      </Text>
      <Box flexDirection="row" gap={1}>
        <Box flexShrink={0}>
          <Text color={look.color}>{look.glyph}</Text>
        </Box>
        <Box width={TOOL_COLUMNS} flexShrink={0}>
          <Text color={color} wrap="truncate-end">{n.tool}</Text>
        </Box>
        <Box flexGrow={1} flexShrink={1}>
          <Text color={MUTED} wrap="truncate-end">{n.label}</Text>
        </Box>
        <Box flexShrink={0}>
          <Text color={color}>{n.time || 'in background'}</Text>
        </Box>
      </Box>
    </Box>
  )
}

/** The pane's body with the activity panel under it, or in its place while no agent is out. */
export async function activityUnder(
  $: EngineInterface,
  e: Parameters<EngineInterface['ui']['resolve']>[0] & { requestId?: string },
  room: Room,
  body: JSX.Element,
  toggle: { log: () => void; questWide: () => void },
): Promise<JSX.Element> {
  const ui = $.ui.resolve(e) as unknown as Ui
  const { Box, Text, Button, Raster } = ui
  const m = await mainNow($)
  const at = await $.clock.now()
  const { item, others } = readerOf(m, at)
  const state = <Text color={m.isBusy ? LOOK.live.color : MUTED} bold={m.isBusy} wrap="truncate-end">{m.isBusy ? '● Working' : m.lastTurnMs ? '○ Waiting for you' : '○ Ready'}</Text>
  const clock = m.isBusy ? fmtAgo(at - m.turnAt) : m.lastTurnMs ? `last turn ${fmtAgo(m.lastTurnMs)}` : ''
  const isTerminal = e.surface === 'terminal'

  if (!m.isBusy && !item) {
    return (
      <Box flexDirection="column">
        {!room.isBare && body}
        <Box key="now-main" marginTop={1} paddingLeft={1}>
          {row(ui, 'now-head', state, <Text color={MUTED}>{clock}</Text>)}
        </Box>
      </Box>
    )
  }

  // Inside the frame and its padding, and the words' part of that beside the quest.
  const inside = Math.max(16, room.columns - (room.isFramed ? 4 : 0))
  const isSquare = room.quest !== null && !room.quest.isWide
  const width = inside - (isSquare ? QUEST_COLUMNS : 0)
  const isNow = item?.kind === 'live' || item?.kind === 'phase'
  const tint = rgbOf(LOOK[item?.kind ?? 'phase'].color)
  if (isTerminal && m.isBusy && e.requestId) wakeLine($, e.requestId, width, tint)
  const line = isTerminal && <Raster key={LINE} columns={width} rows={1} cells={lineCells(width, null, tint, m.isBusy ? frameOf(at) : null)} />

  const calls = m.calls ?? 0
  const failed = m.failed ?? 0
  const { entries, earlier } = logOf(m, room.isLogOpen ? room.entries : 0)
  const fold = (
    <Button key="now-fold" label={`${room.isLogOpen ? '▾' : '▸'} ${calls} finished`} plain onPress={toggle.log}>
      <Text color={MUTED}>{room.isLogOpen ? '▾ ' : '▸ '}</Text>
      <Text bold>{`${calls} finished`}</Text>
      {failed > 0 && <Text color={LOOK.failed.color}>{`  ${failed} failed`}</Text>}
      {room.isLogOpen && earlier > 0 && <Text color={MUTED}>{`  ${earlier} earlier not shown`}</Text>}
    </Button>
  )
  const ticks = (
    <Text>
      {ticksOf(m, room.isLogOpen ? 0 : Math.min(MOST_TICKS, width - 32)).map((t, i) => (
        <Text key={`tick-${i}`} color={LOOK[t.kind].color}>{'▪'.repeat(t.count)}</Text>
      ))}
    </Text>
  )

  const picture = room.quest && questPicture($, e.requestId, m, at, room.quest, Raster)
  // The strip or the square, whichever is not on; beside the square there may be room for one word only.
  const size = isSquare ? (width < 40 ? 'wide' : 'full width') : 'square'
  const head = (
    <Box flexDirection="row" gap={2}>
      {room.hasWide && <Button key="quest-size" label={size} plain dimColor onPress={toggle.questWide} />}
      <Text color={m.isBusy ? LOOK.live.color : MUTED}>{!m.isBusy && m.lastTurnMs && width < 40 ? fmtAgo(m.lastTurnMs) : clock}</Text>
    </Box>
  )

  return (
    <Box flexDirection="column">
      {!(isTerminal && room.isAlone) && body}
      <Box
        key="now-main"
        flexDirection="column"
        marginTop={room.isFramed ? 1 : 0}
        {...(isTerminal && room.isFramed ? { width: room.columns, borderStyle: 'round', borderColor: isNow ? LOOK[item!.kind].color : FRAME, paddingLeft: 1, paddingRight: 1 } : {})}
      >
        <Box key="now-body" flexDirection="row">
          {isSquare && <Box flexShrink={0} width={QUEST_COLUMNS}>{picture}</Box>}
          <Box key="now-words" flexDirection="column" {...(isTerminal ? { width } : { flexGrow: 1 })}>
            {row(ui, 'now-head', state, head)}
            {picture && !isSquare && <Box key="now-quest" marginTop={1}>{picture}</Box>}
            {reader(ui, item, others, m.isBusy, width, TEXT_ROWS, line)}
            {calls > 0 ? row(ui, 'now-done', fold, ticks) : <Text color={MUTED}>Nothing finished yet</Text>}
          </Box>
        </Box>
        {room.isLogOpen && (
          <Box key="now-log" flexDirection="column" height={room.isFixed ? room.entries * ENTRY_ROWS : undefined}>
            {entries.map(n => entryRow(ui, n, inside))}
          </Box>
        )}
      </Box>
    </Box>
  )
}
