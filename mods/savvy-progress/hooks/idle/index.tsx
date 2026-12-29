// The idle show on screen. While nobody works the pane's one picture is the crab passing the time:
// an act, a rest, then another. It rests with nobody looking, naps after ten minutes and then
// keeps no timer; a new turn, the next button or coming back to the window wakes it.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { AgentRun, SceneState } from '../../types'

import { isMainBusy, mainNow } from '../now'
import { KEY, LEAST_COLUMNS, MOST_COLUMNS, MOST_ROWS, PAD, isPlainTerminal, keepWorld, pauseScene, pictureUnder } from '../scene'
import { isInput } from '../scene/play'
import { live } from '../steps'
import { freshWeek, weekNow } from '../week'
import { ACTS, BOARD, NAP } from './acts'
import { hasBoard, setBoard, sheetOf } from './board'
import { FRAME_MS, REST_MS, cutTo, isOver, isResting, newShow, paintShow, stepShow } from './show'
import type { Show } from './show'

const scene = atom({ plugin: 'savvy-progress', key: 'scene' } as const, { pick: 'auto', land: 'space', score: 0, isShut: false } as SceneState)
const agents = atom({ plugin: 'savvy-progress', key: 'agents' } as const, [] as AgentRun[])

const NAP_AFTER_MS = 10 * 60_000
const LEAST_ROWS = 10
/** What the show needs at the least: the picture, the air over it and its line of words. */
export const SHOW_ROWS = LEAST_ROWS + 2
/** The frame held for somebody who asked for less motion. */
const STILL_FRAME = 60
const NAMES = [...ACTS, BOARD].map(a => a.name).join(' | ')
/** How often a session looks whether the week has to be read anew. */
const WEEK_LOOK_MS = 30 * 60_000

let show: Show | null = null
let cells = ''
let size = { w: 0, rows: 0 }
let timer: Timer | null = null
/** The turn this spell of idleness follows, and when the crab was last given a reason to be up. */
let spell = -1
let wokeAt = 0
let isAway = false
let isStill = false
let lookedAt = -Infinity

function halt(): void {
  timer?.cancel()
  timer = null
}

const isAsleep = (): boolean => show !== null && show.act === NAP && isOver(show)

/** Nobody works, no game is on, and the person has not turned it off. */
export async function isShowWanted($: EngineInterface): Promise<boolean> {
  const s = await read($, scene)
  if (s.isIdleOff || s.isPlayed || s.pick === 'off' || (await isMainBusy($))) return false
  return !live(await read($, agents), await $.clock.now()).some(a => a.status === 'running')
}

export const fitsShow = (columns: number, rows: number): boolean => columns >= LEAST_COLUMNS && rows >= SHOW_ROWS

async function beat($: EngineInterface, mine: Timer, requestId: string): Promise<void> {
  if (timer !== mine || !show) return
  if (!(await isShowWanted($)) || isStill || (isAway && isResting(show))) return halt()
  const was = show.act
  stepShow(show)
  if (isAsleep()) return halt()
  if (isOver(show)) {
    const at = await $.clock.now()
    cutTo(show, at, at - wokeAt > NAP_AFTER_MS ? NAP.name : undefined)
  }
  if (timer !== mine) return
  cells = paintShow(show, size.w, size.rows * 2, isPlainTerminal())
  const shown = await $.ui.blit({ requestId, key: KEY, cells, columns: size.w, rows: size.rows })
  if (timer !== mine) return
  // The pane is shut or another size now: its next drawing starts the clock again.
  if (shown.deny !== undefined) return halt()
  arm($, requestId)
  const { name } = show.act
  if (show.act !== was) await update($, scene, s => ({ ...s, act: name }))
}

/** The next beat: quick in an act, slow while the crab rests. */
function arm($: EngineInterface, requestId: string): void {
  const mine: Timer = $.clock.after(show && isResting(show) ? REST_MS : FRAME_MS, () => void beat($, mine, requestId).catch(halt))
  timer = mine
}

function wake($: EngineInterface, requestId: string): void {
  if (timer === null && show && !isStill && !isAsleep() && !(isAway && isResting(show))) arm($, requestId)
}

/** Puts the week on the board, read anew in the background once it is a day old. */
function fillBoard($: EngineInterface, at: number): void {
  setBoard(weekNow())
  if (at - lookedAt < WEEK_LOOK_MS) return
  lookedAt = at
  void freshWeek($).then(setBoard).catch(() => undefined)
}

/** Cuts to an act and draws it at once. */
async function goTo($: EngineInterface, name?: string): Promise<void> {
  const at = await $.clock.now()
  wokeAt = at
  if (show) cutTo(show, at, name)
  else show = newShow(at, name)
  halt()
  const act = show.act.name
  await update($, scene, s => ({ ...s, act, tick: at }))
}

async function setOff($: EngineInterface, isIdleOff: boolean): Promise<void> {
  if (isIdleOff) halt()
  await update($, scene, s => ({ ...s, isIdleOff }))
  await $.store.set('idleOff', isIdleOff)
}

export const registerShow = (on: Parameters<Register>[0]): void => {
  on('ui.message', { element: PAD }, async ($, e, next) => {
    if (isInput(e.data)) {
      const isBack = isAway && e.data.isAway !== true
      const isFree = isStill && e.data.isStill !== true
      isAway = e.data.isAway === true
      isStill = e.data.isStill === true
      if ((isBack || isFree) && show && (await isShowWanted($))) {
        // Somebody is looking again: a crab that dozed off gets up.
        if (isBack && isAsleep()) await goTo($)
        else {
          if (isBack) wokeAt = await $.clock.now()
          wake($, e.requestId)
        }
      }
    }
    return next(e)
  })

  on('command.run', { command: 'idle' }, async ($, e) => {
    const said = String(e.args ?? '').trim().toLowerCase()
    const isAct = [...ACTS, BOARD, NAP].some(a => a.name === said)
    if (said !== 'on' && said !== 'off' && said !== 'next' && !isAct) return { text: `Choose with /idle on | off | next | ${NAMES} | ${NAP.name}.` }
    if (said === BOARD.name && !hasBoard()) return { text: 'The board has nothing on it yet. /week reads the past seven days and fills it.' }
    await setOff($, said === 'off')
    if (said === 'off') return { text: 'The idle show is off.' }
    if (said !== 'on') await goTo($, isAct ? said : undefined)
    if ((await read($, scene)).pick === 'off') return { text: 'The idle show is on, but /scene off hides every picture. /scene auto brings them back.' }
    return { text: said === 'on' ? 'The idle show is on. It plays when nobody is working.' : `${show!.act.title}. It plays when nobody is working.` }
  })
}

export async function startShow($: EngineInterface): Promise<void> {
  halt()
  const isIdleOff = (await $.store.get('idleOff').catch(() => undefined)) === true
  await update($, scene, s => ({ ...s, isIdleOff }))
  await $.command.register({ name: 'idle', description: 'What the crab does in the agents pane while nobody works', argumentHint: `[on | off | next | ${NAMES}]` }).catch(() => undefined)
}

type Site = Parameters<EngineInterface['ui']['resolve']>[0] & { requestId?: string }
type Press = (p: { label: string; plain: true; dimColor?: boolean; onPress: () => void }) => JSX.Element

/** The button that brings the show back, for the scene's own line; nothing while it is on or somebody works. */
export async function showOpener($: EngineInterface, e: Site): Promise<JSX.Element | false> {
  const s = await read($, scene)
  if (!s.isIdleOff || s.isPlayed || (await isMainBusy($))) return false
  const { Button } = $.ui.resolve(e) as unknown as { Button: Press }
  return <Button key="idle-open" label="▸ Idle show" plain dimColor onPress={() => void setOff($, false)} />
}

/** The pane's body with the show in the rows under it. */
export async function showUnder($: EngineInterface, e: Site, room: { columns: number; rows: number }, body: JSX.Element): Promise<JSX.Element> {
  const rows = Math.min(MOST_ROWS, room.rows - 2)
  const w = Math.min(MOST_COLUMNS, room.columns)
  const { turnAt } = await mainNow($)
  const at = await $.clock.now()
  fillBoard($, at)
  if (!show || spell !== turnAt) {
    // Work was done since: the show opens on something new, painted on the bare pane.
    if (show) cutTo(show, at)
    else show = newShow(at)
    show.from = null
    halt()
    spell = turnAt
    wokeAt = at
  }
  if (isStill) Object.assign(show, { from: null, wipe: 0, t: STILL_FRAME })
  if (size.w !== w || size.rows !== rows || timer === null || cells === '') {
    size = { w, rows }
    cells = paintShow(show, w, rows * 2, isPlainTerminal())
  }
  pauseScene()
  keepWorld(w, rows, (await read($, scene)).land)
  if (e.requestId) wake($, e.requestId)

  const { Button } = $.ui.resolve(e) as unknown as { Button: Press }
  const sheet = show.act === BOARD ? sheetOf(show.seed) : null
  const idea = sheet?.idea
  return pictureUnder($, e, { w, rows, cells }, body, {
    words: [sheet && !idea ? 'The week so far' : show.act.title, 'click to play'],
    buttons: [
      !!idea && <Button key="idle-try" label="try it" plain onPress={() => void $.prompt.fill({ text: `Have a look at ${idea}. What would it take?`, mode: 'insert' })} />,
      <Button key="idle-next" label="next" plain onPress={() => void goTo($)} />,
      <Button key="idle-shut" label="✕ close" plain onPress={() => void setOff($, true)} />,
    ],
  })
}
