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

export const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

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

const QUIET_MS = 30 * 60_000

/** Whether the rows are folded: as the person last chose, else once a plan has had no news for half an hour. */
export function isFoldedAt(f: Flow, chosen: boolean | undefined, isRunning: boolean, at: number): boolean {
  return chosen ?? (!isRunning && at - (f.touchedAt ?? 0) > QUIET_MS)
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
  /** Opens the agents panel, or closes it: the title, the count and the bar all do. */
  togglePanel: () => void
  dismiss: JSX.Element
  look: Look
}

/** The click layer over the bar; `register` hears it. */
export const BAR_PAD = 'savvy-bar-pad'

const FG = '#eeeeee'
const MUTED = '#8a8a8a'
const MINT = '#5fd7af'
const CYAN = '#5fd7ff'
const RED = '#ff8787'
const STEP_W = 10

export function board(ui: Elements['terminal'], p: BoardProps): JSX.Element {
  const { Box, Text, Raster, Button, Client } = ui
  const { f, look } = p
  const mood: Mood = f.isFinished ? (p.party !== null ? 'party' : 'rest') : p.isWorking ? 'walk' : 'idle'
  const count = f.total && !f.isFinished ? `${f.done} / ${f.total} ${look.s.doneWord} · ${p.percent}` : p.label
  // A step takes two rows, its dashed line included.
  const { shown, done, more } = p.isFolded || f.isFinished ? { shown: [], done: 0, more: 0 } : fitRows(p.rows, Math.min(6, Math.max(2, Math.floor((p.maxRows - 8) / 2))))
  const [before, glow, rest] = p.isMoving ? shimmer(f.title, p.frame) : [f.title, '', '']
  const width = Math.max(10, p.columns)
  const canFold = !f.isFinished && p.rows.length > 0

  const pill = (text: string, fg: string, bg: string): JSX.Element => (
    <Text color={fg} backgroundColor={bg} bold>
      {` ${text} `}
    </Text>
  )

  const right = (r: BoardRow): JSX.Element => {
    if (r.status === 'running') return pill(look.s.isRunning ?? 'running', '#000000', MINT)
    if (r.status === 'failed') return pill(look.s.failed ?? 'error', '#000000', RED)
    if (r.status === 'next') return pill(look.s.next ?? 'up next', '#000000', CYAN)
    return <Text color={MUTED}>{r.after.length ? `${look.s.after} ${r.after.join(', ')}` : look.s.queued}</Text>
  }

  const dash = (key: string): JSX.Element => (
    <Box key={key} height={1} overflow="hidden">
      <Text color="#444444" wrap="wrap">
        {'╌ '.repeat(200)}
      </Text>
    </Box>
  )

  const row = (r: BoardRow, at: number): JSX.Element => {
    const isLive = r.status === 'running'
    const run = r.run
    const tier = run ? look.tierOf(run.type) : 'other'
    const tint = rgbOf(look.colorOf(tier === 'other' ? 'medium' : tier))
    const color = isLive ? MINT : r.status === 'failed' ? RED : r.status === 'next' ? CYAN : '#444444'
    // The chip says which step; a running one spins instead, as its number is no longer news.
    const mark = isLive && p.isMoving ? spinner(p.frame) : r.status === 'failed' ? '✗' : r.n === null ? '•' : String(r.n)
    return (
      <Box key={r.key} flexDirection="column">
        {at > 0 && dash(`${r.key}-dash`)}
        <Box flexDirection="row" gap={2}>
          {pill(mark, r.status === 'queued' ? FG : '#000000', color)}
          <Box flexGrow={1} flexShrink={1}>
            <Text color={isLive || r.status === 'next' ? FG : '#a8a8a8'} bold={isLive || r.status === 'next'} wrap="truncate-end">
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
    <Box key="savvy-board" flexDirection="column" marginY={1}>
      <Box flexDirection="row" gap={2}>
        <Raster key="savvy-mini" columns={6} rows={1} cells={miniCrabCells(p.frame, mood, rgbOf(look.done))} />
        <Box flexGrow={1} flexShrink={1}>
          <Button key="savvy-open" label={f.title} plain onPress={p.togglePanel}>
            <Text color={FG} bold wrap="truncate-end">
              {before}
              <Text color={CYAN}>{glow}</Text>
              {rest}
            </Text>
          </Button>
        </Box>
        {canFold && (
          <Box flexShrink={0}>
            <Button key="savvy-fold" label={p.isFolded ? 'show the steps' : 'hide the steps'} plain onPress={p.toggle}>
              <Text color={MUTED}>{p.isFolded ? ' ▸ ' : ' ▾ '}</Text>
            </Button>
          </Box>
        )}
        <Box flexShrink={0}>
          <Button key="savvy-count" label={count} plain onPress={p.togglePanel}>
            {pill(count, f.isFinished ? '#000000' : FG, f.isFinished ? MINT : '#303030')}
          </Button>
        </Box>
        {p.crewButton}
        {p.dismiss}
      </Box>
      <Box width={width} height={1}>
        <Raster key="savvy-bar" columns={width} rows={1} cells={gradientBar(width, p.ratio, { frame: p.frame, isMoving: p.isMoving && !f.isFinished, party: p.party })} />
        <Box position="absolute" left={0} top={0} width={width} height={1}>
          <Client key={BAR_PAD} module="./bar-pad.tsx" props={null} width={width} height={1} />
        </Box>
      </Box>
      {(shown.length > 0 || done > 0) && (
        <Box key="savvy-rows" flexDirection="column" marginTop={1}>
          {done > 0 && (
            <Box flexDirection="row" gap={2}>
              {pill('✓', '#000000', MINT)}
              <Text color={MINT}>{`${done} ${look.s.doneWord}`}</Text>
            </Box>
          )}
          {shown.map((r, i) => row(r, i + (done > 0 ? 1 : 0)))}
          {more > 0 && <Text color={MUTED}>{`     +${more} ${look.s.queued}`}</Text>}
        </Box>
      )}
    </Box>
  )
}
