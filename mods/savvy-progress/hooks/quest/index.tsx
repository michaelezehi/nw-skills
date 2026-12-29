// The quest on screen: a small square at the left of the Working panel, or a strip across it when
// the person asks for that, painted again in place (`$.ui.blit`). It runs while Claude works and until the crab is home, then slower while it waits
// in front of its castle; ten minutes on it keeps no timer.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { MainThread, SceneState } from '../../types'

import { fmtAgo, mainNow } from '../now'
import { isPlainTerminal } from '../scene'
import { VIEWS } from './lands'
import type { ViewName } from './lands'
import { isSettled, newQuest, paintQuest, reshape, restingQuest, stepQuest } from './quest'
import type { End, Now, Quest } from './quest'
import { SQUARE, WIDE_LEAST, WIDE_MOST, isSame, wideOf } from './shape'
import type { Shape } from './shape'
import { viewOf } from './work'

const scene = atom({ plugin: 'savvy-progress', key: 'scene' } as const, { pick: 'auto', land: 'space', score: 0, isShut: false } as SceneState)

export const QUEST = 'quest'
/** What the square and the air beside it take of the panel's width, and the least the words keep. */
export const QUEST_COLUMNS = SQUARE.columns + 2
const LEAST_WORDS = 24
const FRAME_MS = 110
const REST_MS = 240
const REST_FOR_MS = 10 * 60_000
/** Frames each land gets on a tour. */
const TOUR_FRAMES = 44

let quest: Quest | null = null
let shape: Shape = SQUARE
let cells = ''
let timer: { handle: Timer; isSlow: boolean } | null = null
/** When the crab came to rest. */
let restAt = 0
/** Lands still to be shown on a tour, with frames to go in this one. */
let tour: { left: ViewName[]; frames: number; coins: number } | null = null

function halt(): void {
  timer?.handle.cancel()
  timer = null
}

/** Whether the panel, this wide inside and with this many rows to spare, has room for the strip. */
export const fitsWide = (inside: number, spare: number): boolean => inside >= WIDE_LEAST.columns && spare > WIDE_LEAST.rows

/** How the quest is shown: as the person chose it, the square where the strip does not fit, or not at all. */
export async function questShape($: EngineInterface, inside: number, spare: number, wanted: number): Promise<Shape | null> {
  const s = await read($, scene)
  if (s.isQuestOff || spare < 0) return null
  if (s.isQuestWide && fitsWide(inside, spare)) return wideOf(inside, Math.max(WIDE_LEAST.rows, Math.min(WIDE_MOST.rows, spare - 1 - wanted)))
  return inside - QUEST_COLUMNS >= LEAST_WORDS ? SQUARE : null
}

/** The rows the strip adds to the panel when it is chosen; the square is as high as the words beside it. */
export async function questRows($: EngineInterface): Promise<number> {
  const s = await read($, scene)
  return s.isQuestWide && !s.isQuestOff ? WIDE_MOST.rows + 1 : 0
}

export async function setQuestWide($: EngineInterface, isQuestWide: boolean): Promise<void> {
  await update($, scene, s => ({ ...s, isQuestWide }))
  await $.store.set('questWide', isQuestWide)
}

function endOf(m: MainThread): End {
  const calls = m.calls ?? 0
  return { isStopped: m.isStopped === true, line: [calls ? `${calls} ${calls === 1 ? 'coin' : 'coins'}` : '', m.lastTurnMs ? fmtAgo(m.lastTurnMs) : ''].filter(Boolean).join(', ') }
}

function nowOf(m: MainThread): Now {
  if (tour) {
    if (--tour.frames <= 0) {
      tour.left.shift()
      Object.assign(tour, { frames: TOUR_FRAMES, coins: tour.coins + 1 })
    }
    const [view] = tour.left
    if (view) return { view, coins: tour.coins, failed: tour.left.length < 8 ? 1 : 0, end: null }
    const end = { isStopped: false, line: `${tour.coins} coins, on tour` }
    tour = null
    return { view: null, coins: 0, failed: 0, end }
  }
  return { view: m.isBusy ? viewOf(m) : null, coins: m.calls ?? 0, failed: m.failed ?? 0, end: m.isBusy ? null : endOf(m) }
}

async function beat($: EngineInterface, mine: Timer, requestId: string): Promise<void> {
  if (timer?.handle !== mine || !quest) return mine.cancel()
  const m = await mainNow($)
  if (timer?.handle !== mine) return
  // Real work ends a tour.
  if (m.isBusy) tour = null
  stepQuest(quest, nowOf(m), shape)
  cells = paintQuest(quest, shape, isPlainTerminal())
  const shown = await $.ui.blit({ requestId, key: QUEST, cells, columns: shape.columns, rows: shape.h / 2 })
  if (timer?.handle !== mine) return
  // The pane is shut or another size now: its next drawing starts the clock again.
  if (shown.deny !== undefined) return halt()
  run($, requestId, m.isBusy, await $.clock.now())
}

/** Sees to it that the clock runs at the pace the moment asks for, or not at all. */
function run($: EngineInterface, requestId: string, isBusy: boolean, at: number): void {
  if (!quest) return
  const isSlow = !isBusy && tour === null && isSettled(quest, shape)
  if (!isSlow) restAt = 0
  else if (restAt === 0) restAt = at
  if (isSlow && at - restAt > REST_FOR_MS) return halt()
  if (timer?.isSlow === isSlow) return
  halt()
  const handle: Timer = $.clock.every(isSlow ? REST_MS : FRAME_MS, () => void beat($, handle, requestId).catch(halt))
  timer = { handle, isSlow }
}

/** The picture in this shape, and its clock. */
export function questPicture($: EngineInterface, requestId: string | undefined, m: MainThread, at: number, to: Shape, Raster: (p: Record<string, unknown>) => JSX.Element): JSX.Element {
  if (!isSame(shape, to)) {
    if (quest) reshape(quest, shape, to)
    shape = to
    cells = ''
  }
  // Loaded anew after the work was done, it takes up where the turn ended.
  quest ??= m.isBusy ? newQuest(at, viewOf(m) ?? 'think') : restingQuest(at, endOf(m), shape)
  if (cells === '' || timer === null) cells = paintQuest(quest, shape, isPlainTerminal())
  if (requestId) run($, requestId, m.isBusy, at)
  return <Raster key={QUEST} columns={shape.columns} rows={shape.h / 2} cells={cells} />
}

export const registerQuest = (on: Parameters<Register>[0]): void => {
  on('command.run', { command: 'quest' }, async ($, e) => {
    const said = String(e.args ?? '').trim().toLowerCase()
    const isSize = said === 'wide' || said === 'square'
    if (said !== 'on' && said !== 'off' && said !== 'tour' && !isSize) return { text: 'Choose with /quest on | off | wide | square | tour. A tour shows every land and the castle.' }
    if (isSize) await setQuestWide($, said === 'wide')
    if (said === 'tour') {
      const m = await mainNow($)
      if (m.isBusy) return { text: 'Claude is working, so the quest is already on.' }
      if (!m.log.some(c => c.at >= m.turnAt)) return { text: 'The quest lives in the Working panel, which shows after the first task. Try again then.' }
      const lands = (Object.keys(VIEWS) as ViewName[]).filter(v => v !== 'castle')
      tour = { left: lands, frames: TOUR_FRAMES, coins: 0 }
      quest = newQuest(await $.clock.now(), lands[0])
    }
    halt()
    const at = await $.clock.now()
    const isQuestOff = said === 'off'
    await update($, scene, s => ({ ...s, isQuestOff, tick: at }))
    await $.store.set('questOff', isQuestOff)
    if (isSize) return { text: said === 'wide' ? 'The quest takes the full width of the Working panel now, where that fits.' : 'The quest is a small square now.' }
    return { text: said === 'off' ? 'The quest is off.' : said === 'tour' ? 'Off we go: every land, then the castle.' : 'The quest is on. It plays in the Working panel.' }
  })
}

export async function startQuest($: EngineInterface): Promise<void> {
  halt()
  const isQuestOff = (await $.store.get('questOff').catch(() => undefined)) === true
  const isQuestWide = (await $.store.get('questWide').catch(() => undefined)) === true
  await update($, scene, s => ({ ...s, isQuestOff, isQuestWide }))
  await $.command.register({ name: 'quest', description: 'The little 8-bit world in the Working panel, or a tour of all its lands', argumentHint: '[on | off | wide | square | tour]' }).catch(() => undefined)
}
