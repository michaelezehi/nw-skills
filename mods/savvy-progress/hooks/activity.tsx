import type { EngineInterface } from 'claude-code'

import type { MainCall, MainPhase, MainThread } from '../types'

import { fmtAgo, mainNow } from './now'
import { ENTRY_ROWS } from './room'
import type { Room } from './room'

// What the main thread is doing, as a live list: the calls running now with their clocks, what
// it does between calls, then this turn's finished calls, newest first.

type Kind = 'live' | 'phase' | 'done' | 'write' | 'failed' | 'background'

export type Entry = { id: string; kind: Kind; tool: string; label: string; time: string }

const LOOK: Record<Kind, { glyph: string; color: string }> = {
  live: { glyph: '●', color: '#5fd7ff' },
  phase: { glyph: '◆', color: '#af87ff' },
  done: { glyph: '✓', color: '#5fd7af' },
  write: { glyph: '✎', color: '#ffd75f' },
  failed: { glyph: '✗', color: '#ff5f5f' },
  background: { glyph: '◌', color: '#af87ff' },
}
const MUTED = '#8a8a8a'
const TOOL_COLUMNS = 12

const phaseText = (p: MainPhase): string =>
  p.kind === 'asking' ? 'Waiting for Claude' : p.kind === 'thinking' ? 'Thinking' : p.kind === 'writing' ? 'Writing the reply' : `Writing a ${p.tool} call`

const spent = (ms: number): string => (ms < 1_000 ? `${Math.max(0, Math.round(ms))}ms` : ms < 10_000 ? `${(ms / 1_000).toFixed(1)}s` : fmtAgo(ms))

const finished = (c: MainCall): Entry => ({
  id: c.id,
  kind: c.isError ? 'failed' : c.isBackground ? 'background' : c.isWrite ? 'write' : 'done',
  tool: c.tool,
  label: c.label,
  time: c.isBackground && !c.isError ? 'in background' : spent(c.ms),
})

/** This turn's entries that fit in `most`, what runs now first, and how many finished calls did not. */
export function entriesOf(m: MainThread, at: number, most: number): { entries: Entry[]; earlier: number } {
  const now: Entry[] = m.active.map(c => ({ id: c.id, kind: 'live', tool: c.tool, label: c.label, time: fmtAgo(at - c.at) }))
  if (m.isBusy && m.phase) now.push({ id: 'phase', kind: 'phase', tool: '', label: phaseText(m.phase), time: fmtAgo(at - m.phase.at) })
  const past = m.log.filter(c => c.at >= m.turnAt).reverse()
  const shown = past.slice(0, Math.max(0, most - now.length)).map(finished)
  return { entries: [...now.slice(0, most), ...shown], earlier: Math.max(m.calls ?? 0, past.length) - shown.length }
}

type Ui = {
  Box: (p: Record<string, unknown>) => JSX.Element
  Text: (p: Record<string, unknown>) => JSX.Element
}

function entryRow({ Box, Text }: Ui, n: Entry, columns: number): JSX.Element {
  const look = LOOK[n.kind]
  const isNow = n.kind === 'live' || n.kind === 'phase'
  return (
    <Box key={`act-${n.id}`} flexDirection="column">
      <Box flexDirection="row" gap={1}>
        <Box flexShrink={0}>
          <Text color={look.color}>{look.glyph}</Text>
        </Box>
        {n.tool !== '' && (
          <Box width={TOOL_COLUMNS} flexShrink={0}>
            <Text color={isNow || n.kind === 'failed' ? look.color : MUTED} bold={isNow} wrap="truncate-end">
              {n.tool}
            </Text>
          </Box>
        )}
        <Box flexGrow={1} flexShrink={1}>
          <Text color={isNow ? undefined : MUTED} bold={isNow} wrap="truncate-end">
            {n.label}
          </Text>
        </Box>
        <Box flexShrink={0}>
          <Text color={isNow || n.kind === 'failed' ? look.color : MUTED}>{n.time}</Text>
        </Box>
      </Box>
      <Text dimColor wrap="truncate-end">
        {'╌ '.repeat(Math.max(1, Math.floor(columns / 2)))}
      </Text>
    </Box>
  )
}

/** The pane's body with the activity list under it, or in its place while no agent is out. */
export async function activityUnder($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], room: Room, body: JSX.Element): Promise<JSX.Element> {
  const ui = $.ui.resolve(e) as unknown as Ui
  const { Box, Text } = ui
  const m = await mainNow($)
  const at = await $.clock.now()
  const { entries, earlier } = entriesOf(m, at, room.entries)
  const head = m.isBusy ? `Working ${fmtAgo(at - m.turnAt)}` : m.lastTurnMs ? `Waiting for you · last turn ${fmtAgo(m.lastTurnMs)}` : 'Ready'
  const calls = m.calls ?? 0
  const failed = m.failed ?? 0
  // Said here, not on a row of its own, so the list never grows past its share.
  const count = [calls > 0 && `${calls} done`, earlier > 0 && entries.length > 0 && `${earlier} not shown`].filter(Boolean).join(' · ')
  const isInstead = e.surface === 'terminal' && room.isAlone && (m.isBusy || entries.length > 0)

  return (
    <Box flexDirection="column">
      {!isInstead && body}
      <Box key="now-main" flexDirection="column" marginTop={1} paddingLeft={1} height={room.isFixed ? 2 + room.entries * ENTRY_ROWS : undefined}>
        <Box flexDirection="row" justifyContent="space-between" marginBottom={1}>
          <Box flexGrow={1} flexShrink={1}>
            <Text color={m.isBusy ? '#5fd7ff' : MUTED} bold={m.isBusy} wrap="truncate-end">
              {m.isBusy ? '● ' : '○ '}
              {head}
            </Text>
          </Box>
          <Box flexShrink={0} flexDirection="row" gap={1}>
            {failed > 0 && <Text color={LOOK.failed.color}>{failed} failed</Text>}
            <Text color={MUTED}>{count}</Text>
          </Box>
        </Box>
        {entries.map(n => entryRow(ui, n, Math.max(20, room.columns - 1)))}
      </Box>
    </Box>
  )
}
