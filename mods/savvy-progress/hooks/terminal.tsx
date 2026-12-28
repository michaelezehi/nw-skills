// Terminal drawing: the desktop's look painted in colored cells. A Raster cell
// holds a glyph with a 24-bit foreground and background, so half blocks give two
// square pixels per cell and the crabs, the gradient bar and the pill survive in
// any truecolor terminal, with no image protocol. Every drawing is a pure
// function of its inputs and the frame, so a redraw never shimmers.
import type { Elements } from 'claude-code'

import type { AgentRun } from '../types'

import type { Planned } from './steps'
import { cardTitle, digestBlock, isFinished } from './digest'
import { DEFAULT, BG, FAINT, Grid, POLE, WHITE, mix, rgbOf } from './cells'
import { partyFrame } from './motion'
import { CLAY, COSTUMES, INK, crabBody } from './sprites'
import type { Fill } from './sprites'
import { breathe, gradientBar, lineCells } from './swag'

type Ui = Elements['terminal']

export type Look = {
  s: Record<string, string>
  accent: string
  done: string
  tierColor: Record<string, string>
  tierModel: Record<string, string>
  colorOf: (tier: string) => string
  tierOf: (type: string) => string
  costumeOf: (type: string) => string
  modelName: (id: string) => string
  fmtTokens: (n: number) => string
  fmtCost: (usd: number) => string
  fmtTime: (ms: number) => string
  elapsed: (a: AgentRun, at: number) => number
  ctxOf: (a: AgentRun) => number
  progressOf: (a: AgentRun) => number | null
}

// --- crabs: hand-drawn minis colored from the shared 30×28 sprites.

const SPRITE_W = 30
const SPRITE_H = 28
const INK_RGB = rgbOf(INK)

function spritePixels(costume: string, tint: string): Int32Array {
  const px = new Int32Array(SPRITE_W * SPRITE_H).fill(-1)
  const fill: Fill = (x, y, w, h, c) => {
    const rgba = /rgba\((\d+),(\d+),(\d+),([.\d]+)\)/.exec(c.replace(/\s/g, ''))
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (xx < 0 || yy < 0 || xx >= SPRITE_W || yy >= SPRITE_H) continue
        const i = yy * SPRITE_W + xx
        if (rgba) {
          const color = (Number(rgba[1]) << 16) | (Number(rgba[2]) << 8) | Number(rgba[3])
          const under = (px[i] ?? -1) < 0 ? BG : (px[i] ?? BG)
          px[i] = mix(under, color, Number(rgba[4]))
        } else {
          px[i] = rgbOf(c)
        }
      }
    }
  }
  const draw = COSTUMES[costume] ?? ((g: Fill) => crabBody(g))
  draw(fill, tint)
  return px
}

// A crab drawn for 6×4 pixels: a shrunk sprite loses its eyes and legs, so
// only the body and hat colors come from the full costume.
const MINI = ['.HHHH.', 'CICCIC', '.CCCC.']
const LEGS = ['.C..C.', 'C.CC.C']

function colorsOf(px: Int32Array): { body: number; hat: number } {
  const tally = (y0: number, y1: number, skip: number[]) => {
    const counts = new Map<number, number>()
    for (let i = y0 * SPRITE_W; i < y1 * SPRITE_W; i++) {
      const c = px[i] ?? -1
      if (c >= 0 && !skip.includes(c)) counts.set(c, (counts.get(c) ?? 0) + 1)
    }
    return [...counts].sort((x, y) => y[1] - x[1])[0]?.[0]
  }
  const body = tally(12, SPRITE_H, [INK_RGB]) ?? rgbOf(CLAY)
  return { body, hat: tally(0, 10, [INK_RGB, body]) ?? body }
}

function miniPixels(costume: string, tint: string, step: number, isBlinking: boolean): Int32Array {
  const { body, hat } = colorsOf(spritePixels(costume, tint))
  const color: Record<string, number> = { H: hat, C: body, I: isBlinking ? mix(body, INK_RGB, 0.35) : INK_RGB }
  const rows = [...MINI, LEGS[step % 2] ?? '']
  const out = new Int32Array(CRAB_COLS * rows.length).fill(-1)
  rows.forEach((row, y) => [...row].forEach((ch, x) => (out[y * CRAB_COLS + x] = color[ch] ?? -1)))
  return out
}

function halfBlocks(px: Int32Array, w: number, h: number, dim: boolean): Grid {
  const grid = new Grid(w, Math.ceil(h / 2))
  const tone = (c: number) => (dim ? mix(c, BG, 0.55) : c)
  for (let r = 0; r < grid.rows; r++) {
    for (let x = 0; x < w; x++) {
      const top = px[2 * r * w + x] ?? -1
      const bottom = px[(2 * r + 1) * w + x] ?? -1
      if (top >= 0 && bottom >= 0) grid.set(x, r, '▀', tone(top), tone(bottom))
      else if (top >= 0) grid.set(x, r, '▀', tone(top), DEFAULT)
      else if (bottom >= 0) grid.set(x, r, '▄', tone(bottom), DEFAULT)
    }
  }
  return grid
}

// Cards seat the crab in 8 columns: the body in the first 6, a planted flag
// beside it once the run is done.
const CRAB_COLS = 8
const CRAB_ROWS = 2
// A leg step every half second.
const WALK_FRAMES = 4

// Frames between blinks, and how long the eyes stay shut.
const BLINK_EVERY = 28
const BLINK_FOR = 2

function crabCells(costume: string, tint: string, frame: number | null, dim: boolean): string {
  const step = frame === null ? 0 : Math.floor(frame / WALK_FRAMES)
  const px = miniPixels(costume, tint, step, frame !== null && frame % BLINK_EVERY < BLINK_FOR)
  // Dust behind a walking crab: one puff, now near, now far.
  if (frame !== null) px[3 * CRAB_COLS + 6 + (step % 2)] = FAINT
  return halfBlocks(px, CRAB_COLS, CRAB_ROWS * 2, dim).cells()
}

// The done pose: the body in the done green, the hat swapped for a flag on a
// pole in the tier's color. While `party` counts frames into the celebration the
// far claw waves and the pennant cycles three flutter frames; null rests still.
function doneCells(tint: string, done: number, party: number | null): string {
  const flag = rgbOf(tint)
  const fold = mix(flag, WHITE, 0.4)
  const isUp = party !== null && Math.floor(party / 2) % 2 === 0
  const flutter: [number, number][] = [[flag, flag], [flag, fold], [fold, flag]]
  const [top, low] = flutter[party === null ? 0 : party % 3] ?? [flag, flag]
  const color: Record<string, number> = { C: done, I: INK_RGB, P: POLE, F: top, G: low }
  const rows = [isUp ? 'C.....PF' : '......PF', isUp ? '.ICCICPG' : 'CICCICPG', '.CCCC.P.', `${LEGS[0]}P.`]
  const px = new Int32Array(CRAB_COLS * rows.length).fill(-1)
  rows.forEach((row, y) => [...row].forEach((ch, x) => (px[y * CRAB_COLS + x] = color[ch] ?? -1)))
  return halfBlocks(px, CRAB_COLS, CRAB_ROWS * 2, false).cells()
}

// A card's crab: walking while the run runs, the done pose once it is done.
// `party` is frames into the done celebration (see partyFrame), null after it.
export function cardCrabCells(costume: string, tint: string, status: string, frame: number, party: number | null, done: string): string {
  if (status === 'done') return doneCells(tint, rgbOf(done), party)
  return crabCells(costume, tint, status === 'running' ? frame : null, false)
}

export type Mood = 'walk' | 'idle' | 'party' | 'rest'

// A six-pixel crab for the one-row band: the legs swap each half second while
// busy; once the flow closes it turns the done green and waves for a moment.
export function miniCrabCells(frame: number, mood: Mood, done: number): string {
  const body = mood === 'party' || mood === 'rest' ? done : rgbOf(CLAY)
  const legs = mood === 'walk' && Math.floor(frame / WALK_FRAMES) % 2 === 1 ? [0, 1, 0, 0, 1, 0] : [1, 0, 1, 1, 0, 1]
  const grid = new Grid(6, 1)
  legs.forEach((b, x) => grid.set(x, 0, b ? '█' : '▀', body, DEFAULT))
  grid.set(2, 0, '▀', INK_RGB, body)
  grid.set(3, 0, '▀', INK_RGB, body)
  if (mood === 'party') grid.set(5, 0, Math.floor(frame / 2) % 2 === 0 ? '▀' : '▄', body, DEFAULT)
  return grid.cells()
}

export const STATUS: Record<string, { glyph: string; color: string }> = {
  running: { glyph: '●', color: '#5fbf8f' },
  done: { glyph: '✓', color: '#3B9C5F' },
  failed: { glyph: '✗', color: '#D0453F' },
}

// --- the agents pane.

export type PaneProps = {
  title: string
  running: AgentRun[]
  finished: AgentRun[]
  planned: Planned[]
  totals: { active: number; session: number; tokens: number; time: number }
  at: number
  frame: number
  columns: number
  isCompact: boolean
  isDoneCollapsed: boolean
  toggleCompact: JSX.Element
  /** The button that takes stale agents and steps away, when there are any. */
  clear: JSX.Element | false
  toggleDone: JSX.Element
  look: Look
  // Finished runs whose card is open, and what a click on a card's title does.
  expanded: string[]
  toggleOpen: (id: string) => void
}

function agentCard(ui: Ui, p: PaneProps, a: AgentRun): JSX.Element {
  const { Box, Text, Raster } = ui
  const { look } = p
  const tier = look.tierOf(a.type)
  const costume = look.costumeOf(a.type)
  const tint = look.colorOf(tier === 'other' && costume === 'explore' ? 'medium' : tier)
  const status = STATUS[a.status] ?? STATUS.running!
  const model = a.effort ? `${look.modelName(a.model)} · ${a.effort}` : look.modelName(a.model)
  const steps = a.stepTotal ? `${a.stepDone ?? 0}/${a.stepTotal}${a.stepNote ? ' · ' + a.stepNote : ''}` : ''
  const doing = a.status === 'running' ? (a.doing ?? '') : ''
  const stats = `ctx ${look.ctxOf(a)}% · ${look.fmtTokens(a.contextTokens)} ≈${look.fmtCost(a.costUsd)} ${look.fmtTime(look.elapsed(a, p.at))}`
  const isRunning = a.status === 'running'
  const lineW = Math.max(10, p.columns - CRAB_COLS - 3)
  const crab = cardCrabCells(costume, tint, a.status, p.frame, partyFrame(a.endedAt, p.at), look.done)
  const isOpen = isFinished(a) && p.expanded.includes(a.id)

  return (
    <Box key={a.id} flexDirection="row" gap={2} marginBottom={1}>
      <Raster key={`crab-${a.id}`} columns={CRAB_COLS} rows={CRAB_ROWS} cells={crab} />
      <Box flexDirection="column" flexGrow={1}>
        <Box flexDirection="row" justifyContent="space-between">
          {cardTitle(ui, a, isOpen, lineW - 2, () => p.toggleOpen(a.id))}
          <Text color={status.color}>{status.glyph}</Text>
        </Box>
        <Text wrap="truncate-end">
          <Text color={tint}>{tier === 'other' ? a.type : tier}</Text>
          <Text dimColor> {model}</Text>
        </Text>
        <Box flexDirection="row" justifyContent="space-between">
          <Box flexGrow={1} flexShrink={1}>
            <Text wrap="truncate-end">
              {steps}
              {steps && doing ? ' · ' : ''}
              <Text color="#5fd7ff">{doing}</Text>
            </Text>
          </Box>
          <Box flexShrink={0} marginLeft={2}>
            <Text dimColor>{stats}</Text>
          </Box>
        </Box>
        <Raster key={`line-${a.id}`} columns={lineW} rows={1} cells={lineCells(lineW, look.progressOf(a), rgbOf(tint), isRunning ? p.frame : null)} />
        {isOpen && digestBlock(ui, a, lineW, look.s.noReport ?? 'No report yet')}
      </Box>
    </Box>
  )
}

const LIVE = '#5fd7af'

// A step with no agent of its own: one row, numbered as planned, with where it stands.
function plannedCard(ui: Ui, p: PaneProps, pl: Planned): JSX.Element {
  const { Box, Text } = ui
  const { look } = p
  const tier = pl.tier in look.tierColor ? pl.tier : 'other'
  const isLive = pl.status === 'running'
  const isDone = pl.status === 'done'
  return (
    <Box key={`plan-${pl.n}`} flexDirection="row" gap={1}>
      <Text color={isLive ? LIVE : isDone ? look.done : look.colorOf(tier)}>{isLive ? '●' : isDone ? '✓' : '○'}</Text>
      <Box flexGrow={1} flexShrink={1}>
        <Text dimColor={!isLive} bold={isLive} wrap="truncate-end">
          {pl.n}. {pl.title}
        </Text>
      </Box>
      <Box flexShrink={0}>
        {isLive ? (
          <Text color="#000000" backgroundColor={LIVE} bold>{` ${look.s.isRunning} `}</Text>
        ) : (
          <Text color={pl.status === 'next' ? '#5fd7ff' : isDone ? look.done : undefined} dimColor={pl.status === 'queued'}>
            {isDone ? look.s.doneWord : pl.status === 'next' ? look.s.next : pl.after.length ? `${look.s.after} ${pl.after.join(', ')}` : look.s.queued}
          </Text>
        )}
      </Box>
    </Box>
  )
}

// The rows the inline pane needs to show every card, so the last agent is not
// cut off by the default third of the screen. `open` is the rows the open
// finished cards add (digestRows).
export function paneRows(p: { title: string; running: number; finished: number; planned: number; isCompact: boolean; isDoneCollapsed: boolean; open?: number }): number {
  const header = (p.title !== '' ? 1 : 0) + 3
  if (p.isCompact) return header + 1
    const finished = p.finished > 0 ? 2 + (p.isDoneCollapsed ? 0 : p.finished * 5 + (p.open ?? 0)) : 0
  return header + 1 + Math.max(1, p.running * 7 + finished + (p.planned > 0 ? 2 + p.planned : 0))
}

export function terminalPane(ui: Ui, p: PaneProps): JSX.Element {
  const { Box, Text, Raster } = ui
  const { look } = p
  const s = look.s
  const isEmpty = p.running.length + p.finished.length + p.planned.length === 0

  const count = { running: p.running.length, done: p.finished.length, queued: 0 }
  for (const pl of p.planned) count[pl.status === 'running' || pl.status === 'done' ? pl.status : 'queued']++
  const all = p.running.length + p.finished.length + p.planned.length
  const width = Math.max(10, p.columns - 2)
  const chip = (text: string, color: string, fill: string): JSX.Element => (
    <Text color={color} backgroundColor={fill} bold>
      {` ${text} `}
    </Text>
  )

  if (isEmpty) {
    return (
      <Box flexDirection="column" alignItems="center" marginTop={2} rowGap={1}>
        <Raster key="crab-idle" columns={CRAB_COLS} rows={CRAB_ROWS} cells={crabCells('other', '#d97757', null, false)} />
        <Text bold>{s.empty}</Text>
        <Text dimColor>{s.emptyHint}</Text>
      </Box>
    )
  }

  // Who is out, at a glance: a chip a state, the crew's own bar, the numbers under it.
  const header = (
    <Box flexDirection="column">
      {p.title !== '' && (
        <Text bold wrap="truncate-end">
          {p.title}
        </Text>
      )}
      <Box flexDirection="row" justifyContent="space-between">
        <Box flexDirection="row" gap={1}>
          {count.running > 0 && chip(`${count.running} ${s.isRunning}`, '#000000', '#5fd7af')}
          {count.queued > 0 && chip(`${count.queued} ${s.queued}`, '#eeeeee', '#444444')}
          {count.done > 0 && chip(`${count.done} ${s.doneWord}`, '#87ffd7', '#005f5f')}
        </Box>
        <Box flexDirection="row" gap={2}>
          {p.clear}
          {p.toggleCompact}
        </Box>
      </Box>
      <Raster key="crew-bar" columns={width} rows={1} cells={gradientBar(width, count.done / all, { frame: p.frame, isMoving: p.running.length > 0, party: null })} />
      <Text dimColor wrap="truncate-end">
        {[look.fmtCost(p.totals.session), `${look.fmtTokens(p.totals.tokens)} ${s.tokensWord}`, look.fmtTime(p.totals.time)].join('  ·  ')}
      </Text>
    </Box>
  )

  if (p.isCompact) {
    return (
      <Box flexDirection="column">
        {header}
        <Text wrap="truncate-end">
          {[...p.running, ...p.finished].map(a => (
            <Text key={a.id} color={look.colorOf(look.tierOf(a.type))}>
              {(STATUS[a.status] ?? STATUS.running!).glyph}{' '}
            </Text>
          ))}
          {p.planned.map(pl => (
            <Text key={`plan-${pl.n}`} dimColor>
              ◷{' '}
            </Text>
          ))}
        </Text>
      </Box>
    )
  }

  return (
    <Box flexDirection="column">
      {header}
      <Box flexDirection="column" marginTop={1}>
        {p.running.flatMap(a => [
          agentCard(ui, p, a),
          // The dashed line under a running agent glows in its tier's colour.
          <Box key={`rule-${a.id}`} height={1} marginBottom={1} overflow="hidden">
            <Text color={breathe(rgbOf(look.colorOf(look.tierOf(a.type))), p.frame)} wrap="wrap">
              {'╌ '.repeat(200)}
            </Text>
          </Box>,
        ])}
        {p.finished.length > 0 && <Box marginTop={1}>{p.toggleDone}</Box>}
        {!p.isDoneCollapsed && p.finished.map(a => agentCard(ui, p, a))}
        {p.planned.length > 0 && (
          <Box marginTop={1}>
            <Text bold dimColor>{s.steps} · {p.planned.length}</Text>
          </Box>
        )}
        {p.planned.map(pl => plannedCard(ui, p, pl))}
      </Box>
    </Box>
  )
}
