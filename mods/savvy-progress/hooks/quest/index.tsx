// The quest on screen: one picture inside the Working panel, painted again in place (`$.ui.blit`)
// while Claude works and until the crab is home, with no timer after that.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { MainThread, SceneState } from '../../types'

import { fmtAgo, mainNow } from '../now'
import { isPlainTerminal } from '../scene'
import { VIEWS } from './lands'
import type { ViewName } from './lands'
import { isSettled, newQuest, paintQuest, resizeQuest, stepQuest } from './quest'
import type { Now, Quest } from './quest'
import { viewOf } from './work'

const scene = atom({ plugin: 'savvy-progress', key: 'scene' } as const, { pick: 'auto', land: 'space', score: 0, isShut: false } as SceneState)

export const QUEST = 'quest'
export const QUEST_LEAST = 8
export const QUEST_MOST = 10
/** The panel's own width that the castle and the way to it need. */
const LEAST_WIDTH = 44
const FRAME_MS = 110
/** Frames each land gets on a tour. */
const TOUR_FRAMES = 44

let quest: Quest | null = null
let cells = ''
let size = { w: 0, rows: 0 }
let timer: Timer | null = null
/** Lands still to be shown on a tour, with frames to go in this one. */
let tour: { left: ViewName[]; frames: number; coins: number } | null = null

function halt(): void {
  timer?.cancel()
  timer = null
}

/** Whether the picture still has somewhere to go. */
export const isQuestMoving = (): boolean => tour !== null || (quest !== null && !isSettled(quest, size.w, size.rows * 2))

/** What the quest's part of the panel takes of `free` rows, its line of air not counted. Nothing until there was work. */
export async function questRows($: EngineInterface, columns: number, free: number, wanted: number, isBusy: boolean): Promise<number> {
  if ((await read($, scene)).isQuestOff || columns - 4 < LEAST_WIDTH || (!quest && !isBusy) || free - 1 < QUEST_LEAST) return 0
  const spare = free - 1 - wanted
  // At rest it only stays where what comes under it fits as well.
  if (spare < QUEST_LEAST && !isBusy && !isQuestMoving()) return 0
  return Math.max(QUEST_LEAST, Math.min(QUEST_MOST, spare))
}

function nowOf(m: MainThread): Now {
  const calls = m.calls ?? 0
  const line = [calls ? `${calls} ${calls === 1 ? 'coin' : 'coins'}` : '', fmtAgo(m.lastTurnMs)].filter(Boolean).join(', ')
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
  return { view: m.isBusy ? viewOf(m) : null, coins: calls, failed: m.failed ?? 0, end: m.isBusy ? null : { isStopped: m.isStopped === true, line } }
}

async function beat($: EngineInterface, mine: Timer, requestId: string): Promise<void> {
  if (timer !== mine || !quest) return mine.cancel()
  const m = await mainNow($)
  if (timer !== mine) return
  // Real work ends a tour.
  if (m.isBusy) tour = null
  stepQuest(quest, size.w, size.rows * 2, nowOf(m))
  cells = paintQuest(quest, size.w, size.rows * 2, isPlainTerminal())
  const shown = await $.ui.blit({ requestId, key: QUEST, cells, columns: size.w, rows: size.rows })
  // The pane is shut or another size now: its next drawing starts the clock again.
  if (shown.deny !== undefined && timer === mine) return halt()
  if (timer === mine && !m.isBusy && !isQuestMoving()) {
    halt()
    // The rows are shared out anew now that it stands still.
    const at = await $.clock.now()
    await update($, scene, s => ({ ...s, tick: at }))
  }
}

/** The picture at this size, and its clock when there is something to show. */
export function questPicture($: EngineInterface, requestId: string | undefined, m: MainThread, at: number, w: number, rows: number, Raster: (p: Record<string, unknown>) => JSX.Element): JSX.Element {
  quest ??= newQuest(at, viewOf(m) ?? 'think')
  if (size.w !== w || size.rows !== rows) {
    resizeQuest(quest, w)
    size = { w, rows }
    cells = ''
  }
  if (cells === '' || timer === null) cells = paintQuest(quest, w, rows * 2, isPlainTerminal())
  if (timer === null && requestId && (m.isBusy || isQuestMoving())) {
    const mine: Timer = $.clock.every(FRAME_MS, () => void beat($, mine, requestId).catch(halt))
    timer = mine
  }
  return <Raster key={QUEST} columns={w} rows={rows} cells={cells} />
}

export const registerQuest = (on: Parameters<Register>[0]): void => {
  on('command.run', { command: 'quest' }, async ($, e) => {
    const said = String(e.args ?? '').trim().toLowerCase()
    if (said !== 'on' && said !== 'off' && said !== 'tour') return { text: 'Choose with /quest on | off | tour. A tour shows every land and the castle.' }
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
    return { text: said === 'off' ? 'The quest is off.' : said === 'tour' ? 'Off we go: every land, then the castle.' : 'The quest is on. It plays in the Working panel.' }
  })
}

export async function startQuest($: EngineInterface): Promise<void> {
  halt()
  const isQuestOff = (await $.store.get('questOff').catch(() => undefined)) === true
  await update($, scene, s => ({ ...s, isQuestOff }))
  await $.command.register({ name: 'quest', description: 'The little 8-bit world in the Working panel, or a tour of all its lands', argumentHint: '[on | off | tour]' }).catch(() => undefined)
}
