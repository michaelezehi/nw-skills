// When the agents pane comes up, and in which form. Claude Code draws a pane that a plugin opens by
// itself only in a window 144 columns wide, or 110 once the person has opened it; one opened as the
// answer to something they typed or pressed it draws in any window, under the chat in a narrow one.
// So a prompt brings it up, and a call only makes up for a turn no prompt of theirs began.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Panel } from '../types'

import { begin, mainTurnAt } from './now'
import { rowsNeeded } from './room'
import { PANEL_COLUMNS, STRIP_COLUMNS, STRIP_ROWS } from './strip'

const panel = atom({ plugin: 'savvy-progress', key: 'panel' } as const, { isCompact: false, isDoneCollapsed: false, autoOpenedFor: '', expanded: [] } as Panel)
const now = atom({ plugin: 'savvy-progress', key: 'now' } as const, 0)

export const PANE = 'savvy-agents'

let title = 'Agents'
/** Where the terminal seated the pane when it last drew it. */
let seat = ''

export function namePane(name: string): void {
  title = name
}

export const isInline = (): boolean => seat === 'inline'

/** The pane as the surface holds it; undefined when it is closed or the host cannot say, so a
 * failed lookup never costs the bar or the spawn. */
export async function paneOf($: EngineInterface): Promise<{ isPlaced: boolean } | undefined> {
  try {
    return (await $.ui.panes()).find(p => p.id === PANE)
  } catch {
    return undefined
  }
}

/** Opens the pane, or resizes an open one: tall enough for every card, or the slim strip. */
export async function openPane($: EngineInterface): Promise<void> {
  if ((await read($, panel)).isStrip) await $.ui.open({ id: PANE, title, rows: STRIP_ROWS, columns: STRIP_COLUMNS })
  else await $.ui.open({ id: PANE, title, rows: await rowsNeeded($), columns: PANEL_COLUMNS })
}

/** Opens the whole panel, or shrinks an open one to its strip. */
export async function setStrip($: EngineInterface, isStrip: boolean): Promise<void> {
  await update($, panel, prev => ({ ...prev, isStrip }))
  await openPane($)
}

/** Fits an open pane to what it holds now. */
export async function refit($: EngineInterface): Promise<void> {
  if ((await paneOf($))?.isPlaced) await openPane($)
}

/** Brings the panel up in the form the person left it: whole or the strip. Closed by hand it stays
 * shut for the rest of the turn. `isAsked` when it answers something the person did. */
export async function bringUp($: EngineInterface, isAsked: boolean): Promise<void> {
  const key = `turn-${await mainTurnAt($)}`
  const isTried = (await read($, panel)).autoOpenedFor === key
  if (isTried && !isAsked) return
  const pane = await paneOf($)
  if (pane?.isPlaced || (isTried && !pane)) return
  // The hive already shows the agents, and one window beside the chat is enough.
  // `$.ui.panes` lists this mod's own panes alone, so the swarm mod says it itself.
  const hive = (await $.state.get({ plugin: 'swarm', key: 'isOpen' } as never).catch(() => undefined)) as { value?: unknown } | undefined
  if (hive?.value === true) return
  await update($, panel, prev => ({ ...prev, autoOpenedFor: key }))
  await openPane($).catch(() => undefined)
}

/** The whole panel, asked for from the line above the prompt. */
export async function showPane($: EngineInterface): Promise<void> {
  await setStrip($, false)
  // The line reads the time, so it is drawn again and finds the pane on screen.
  const at = await $.clock.now()
  await update($, now, () => at)
}

export const registerOpen = (on: Parameters<Register>[0]): void => {
  on('prompt.submit', async ($, e, next) => {
    await begin($)
    await bringUp($, true).catch(() => undefined)
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (e.surface === 'terminal') seat = e.props.placement
    return next(e)
  })
}
