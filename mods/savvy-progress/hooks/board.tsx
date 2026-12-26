// The board above the prompt: the running task's plan, pinned. A title with its count, a
// gradient bar, then one row a step: what runs now with its detail, what is up next, what is
// queued and why. Finished steps fold into a count. A click on the title folds the rows.
import type { Elements } from 'claude-code'

import type { AgentRun, Flow } from '../types'

import { rgbOf } from './cells'
import { gradientBar, lineCells, shimmer, spinner } from './swag'
import { miniCrabCells } from './terminal'
import type { Look, Mood } from './terminal'

export type RowStatus = 'done' | 'running' | 'next' | 'failed' | 'queued'

export type BoardRow = {
  key: string
  n: number | null
  title: string
  status: RowStatus
  after: number[]
  run?: AgentRun
}

const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * The plan's steps with where each stands. A step's own run says it best, then what the
 * reporter sent; what is left of the reported count goes to the first steps that say nothing.
 * `next` is the first step free to start while nothing else runs.
 */
export function rowsOf(f: Flow, list: readonly AgentRun[], isBusy: boolean): BoardRow[] {
  const latest = new Map<string, AgentRun>()
  for (const a of list) latest.set(norm(a.description), a)
  const tasks = f.tasks ?? []
  const rows: BoardRow[] = tasks.map((t, i) => {
    const run = latest.get(norm(t.title))
    const status: RowStatus = f.isFinished && run?.status !== 'failed' ? 'done' : (run?.status ?? t.state ?? 'queued')
    return { key: run ? `band-${run.id}` : `row-${i + 1}`, n: i + 1, title: t.title, status, after: t.after, ...(run ? { run } : {}) }
  })
  let left = f.done - rows.filter(r => r.status === 'done').length
  rows.forEach((r, i) => {
    if (left > 0 && r.status === 'queued' && !r.run && !tasks[i]?.state) {
      r.status = 'done'
      left--
    }
  })
  const known = new Set(tasks.map(t => norm(t.title)))
  for (const a of list) {
    if (a.status === 'running' && !known.has(norm(a.description)))
      rows.push({ key: `band-${a.id}`, n: null, title: a.description || a.type, status: 'running', after: [], run: a })
  }
  if (isBusy && !f.isFinished && !rows.some(r => r.status === 'running')) {
    const done = new Set(rows.filter(r => r.status === 'done').map(r => r.n))
    const next = rows.find(r => r.status === 'queued' && r.after.every(n => done.has(n)))
    if (next) next.status = 'next'
  }
  return rows
}

/** The rows that fit: what runs first, then failures, next and queued, back in plan order. */
export function fitRows(rows: readonly BoardRow[], room: number): { shown: BoardRow[]; done: number; more: number } {
  const open = rows.filter(r => r.status !== 'done')
  const rank: Record<RowStatus, number> = { running: 0, failed: 1, next: 2, queued: 3, done: 4 }
  const keep = new Set([...open].sort((a, b) => rank[a.status] - rank[b.status]).slice(0, Math.max(0, room)))
  return { shown: open.filter(r => keep.has(r)), done: rows.length - open.length, more: open.length - keep.size }
}

export type BoardProps = {
  f: Flow
  rows: BoardRow[]
  label: string
  ratio: number
  percent: string
  /** The main thread or an agent works: the board moves. */
  isMoving: boolean
  isWorking: boolean
  frame: number
  party: number | null
  at: number
  columns: number
  maxRows: number
  isFolded: boolean
  toggle: () => void
  crewButton: JSX.Element
  dismiss: JSX.Element
  look: Look
}

const FG = '#eeeeee'
const MUTED = '#8a8a8a'
const FAINT = '#585858'
const MINT = '#5fd7af'
const CYAN = '#5fd7ff'
const RED = '#ff8787'
const STEP_W = 10

export function board(ui: Elements['terminal'], p: BoardProps): JSX.Element {
  const { Box, Text, Raster, Button } = ui
  const { f, look } = p
  const mood: Mood = f.isFinished ? (p.party !== null ? 'party' : 'rest') : p.isWorking ? 'walk' : 'idle'
  const count = f.total && !f.isFinished ? `${f.done} / ${f.total} ${look.s.doneWord} · ${p.percent}` : p.label
  // A step with a detail line takes two rows, so the room is counted for that.
  const { shown, done, more } = p.isFolded || f.isFinished ? { shown: [], done: 0, more: 0 } : fitRows(p.rows, Math.min(7, Math.max(2, p.maxRows - 10)))
  const [before, glow, rest] = p.isMoving ? shimmer(f.title, p.frame) : [f.title, '', '']
  const canFold = !f.isFinished && p.rows.length > 0

  const pill = (text: string, fg: string, bg: string): JSX.Element => (
    <Text color={fg} backgroundColor={bg} bold>
      {` ${text} `}
    </Text>
  )

  const right = (r: BoardRow): JSX.Element => {
    if (r.status === 'running') return pill(look.s.isRunning ?? 'running', '#87ffd7', '#005f5f')
    if (r.status === 'failed') return pill(look.s.failed ?? 'error', '#000000', RED)
    if (r.status === 'next') return <Text color={CYAN}>{look.s.next}</Text>
    return <Text color={FAINT}>{r.after.length ? `${look.s.after} ${r.after.join(', ')}` : look.s.queued}</Text>
  }

  const row = (r: BoardRow): JSX.Element => {
    const isLive = r.status === 'running'
    const run = r.run
    const tier = run ? look.tierOf(run.type) : 'other'
    const tint = rgbOf(look.colorOf(tier === 'other' ? 'medium' : tier))
    const glyph = isLive ? spinner(p.isMoving ? p.frame : 0) : r.status === 'failed' ? '✗' : r.status === 'next' ? '▸' : '○'
    const color = isLive ? MINT : r.status === 'failed' ? RED : r.status === 'next' ? CYAN : FAINT
    return (
      <Box key={r.key} flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Text color={color}>{glyph}</Text>
          <Box flexGrow={1} flexShrink={1}>
            <Text color={isLive || r.status === 'next' ? FG : MUTED} bold={isLive} wrap="truncate-end">
              {r.n === null ? '' : `${r.n}. `}
              {r.title}
            </Text>
          </Box>
          {isLive && run && (
            <Box flexShrink={0} flexDirection="row" gap={1}>
              <Raster key={`steps-${run.id}`} columns={STEP_W} rows={1} cells={lineCells(STEP_W, look.progressOf(run), tint, p.frame)} />
              <Text color={MUTED}>{`${run.stepTotal ? `${run.stepDone ?? 0}/${run.stepTotal} · ` : ''}${look.fmtTime(look.elapsed(run, p.at))}`}</Text>
            </Box>
          )}
          <Box flexShrink={0}>{right(r)}</Box>
        </Box>
        {isLive && run?.stepNote && (
          <Box paddingLeft={5}>
            <Text color={MUTED} wrap="truncate-end">
              {run.stepNote}
            </Text>
          </Box>
        )}
      </Box>
    )
  }

  return (
    <Box key="savvy-board" flexDirection="column" marginTop={1}>
      <Box flexDirection="row" gap={1}>
        <Raster key="savvy-mini" columns={6} rows={1} cells={miniCrabCells(p.frame, mood, rgbOf(look.done))} />
        <Box flexGrow={1} flexShrink={1}>
          <Button key="savvy-fold" label={f.title} plain onPress={p.toggle}>
            <Text color={FG} bold wrap="truncate-end">
              {before}
              <Text color={CYAN}>{glow}</Text>
              {rest}
            </Text>
            {canFold && <Text color={FAINT}>{p.isFolded ? ' ▸' : ' ▾'}</Text>}
          </Button>
        </Box>
        <Box flexShrink={0}>{pill(count, f.isFinished ? '#000000' : FG, f.isFinished ? MINT : '#303030')}</Box>
        {p.crewButton}
        {p.dismiss}
      </Box>
      <Raster key="savvy-bar" columns={Math.max(10, p.columns)} rows={1} cells={gradientBar(Math.max(10, p.columns), p.ratio, { frame: p.frame, isMoving: p.isMoving && !f.isFinished, party: p.party })} />
      {(shown.length > 0 || done > 0) && (
        <Box key="savvy-rows" flexDirection="column" marginTop={1}>
          {done > 0 && <Text color={MINT}>{`✓ ${done} ${look.s.doneWord}`}</Text>}
          {shown.map(row)}
          {more > 0 && <Text color={FAINT}>{`  +${more} ${look.s.queued}`}</Text>}
        </Box>
      )}
    </Box>
  )
}
