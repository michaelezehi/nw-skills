// The quest on screen: a small square at the left of the Working panel, painted again in place
// (`$.ui.blit`). It runs while Claude works and until the crab is home, then slower while it waits
// in front of its castle; ten minutes on it keeps no timer.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { MainThread, SceneState } from '../../types'

import { mainNow } from '../now'
import { isPlainTerminal } from '../scene'
import { VIEWS } from './lands'
import type { ViewName } from './lands'
import { MINI, isSettled, newQuest, paintQuest, restingQuest, stepQuest } from './quest'
import type { Now, Quest } from './quest'
import { viewOf } from './work'

const scene = atom({ plugin: 'savvy-progress', key: 'scene' } as const, { pick: 'auto', land: 'space', score: 0, isShut: false } as SceneState)

export const QUEST = 'quest'
/** What the square and the air beside it take of the panel's width, and the least the words keep. */
export const QUEST_COLUMNS = MINI.columns + 2
const LEAST_WORDS = 24
const FRAME_MS = 110
const REST_MS = 240
const REST_FOR_MS = 10 * 60_000
/** Frames each land gets on a tour. */
const TOUR_FRAMES = 44

let quest: Quest | null = null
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

/** Whether the square fits beside the words in a panel this wide inside. */
export async function isQuestShown($: EngineInterface, width: number): Promise<boolean> {
  return !(await read($, scene)).isQuestOff && width - QUEST_COLUMNS >= LEAST_WORDS
}

function nowOf(m: MainThread): Now {
  if (tour) {
    if (--tour.frames <= 0) {
      tour.left.shift()
      Object.assign(tour, { frames: TOUR_FRAMES, coins: tour.coins + 1 })
    }
    const [view] = tour.left
    if (view) return { view, coins: tour.coins, failed: tour.left.length < 8 ? 1 : 0, end: null }
    tour = null
    return { view: null, coins: 0, failed: 0, end: { isStopped: false } }
  }
  return { view: m.isBusy ? viewOf(m) : null, coins: m.calls ?? 0, failed: m.failed ?? 0, end: m.isBusy ? null : { isStopped: m.isStopped === true } }
}

async function beat($: EngineInterface, mine: Timer, requestId: string): Promise<void> {
  if (timer?.handle !== mine || !quest) return mine.cancel()
  const m = await mainNow($)
  if (timer?.handle !== mine) return
  // Real work ends a tour.
  if (m.isBusy) tour = null
  stepQuest(quest, nowOf(m))
  cells = paintQuest(quest, isPlainTerminal())
  const shown = await $.ui.blit({ requestId, key: QUEST, cells, columns: MINI.columns, rows: MINI.rows })
  if (timer?.handle !== mine) return
  // The pane is shut or another size now: its next drawing starts the clock again.
  if (shown.deny !== undefined) return halt()
  run($, requestId, m.isBusy, await $.clock.now())
}

/** Sees to it that the clock runs at the pace the moment asks for, or not at all. */
function run($: EngineInterface, requestId: string, isBusy: boolean, at: number): void {
  if (!quest) return
  const isSlow = !isBusy && tour === null && isSettled(quest)
  if (!isSlow) restAt = 0
  else if (restAt === 0) restAt = at
  if (isSlow && at - restAt > REST_FOR_MS) return halt()
  if (timer?.isSlow === isSlow) return
  halt()
  const handle: Timer = $.clock.every(isSlow ? REST_MS : FRAME_MS, () => void beat($, handle, requestId).catch(halt))
  timer = { handle, isSlow }
}

/** The square, and its clock. */
export function questPicture($: EngineInterface, requestId: string | undefined, m: MainThread, at: number, Raster: (p: Record<string, unknown>) => JSX.Element): JSX.Element {
  // Loaded anew after the work was done, it takes up where the turn ended.
  quest ??= m.isBusy ? newQuest(at, viewOf(m) ?? 'think') : restingQuest(at, m.isStopped === true)
  if (cells === '' || timer === null) cells = paintQuest(quest, isPlainTerminal())
  if (requestId) run($, requestId, m.isBusy, at)
  return <Raster key={QUEST} columns={MINI.columns} rows={MINI.rows} cells={cells} />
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
