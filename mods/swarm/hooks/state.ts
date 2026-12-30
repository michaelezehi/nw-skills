// What the hive keeps, and what every part of it asks: which run is on show, and whether it can be seen.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { SwarmEvent } from '../types'
import { DEMO } from './demo'
import { sinceAct } from './events'

export const PANE = 'swarm'
/** The layer that hears the mouse, over the hive and over the stage. */
export const PAD = 'hive-pad'

// The engine lists what a file reads and writes from the file itself, so each names its own.
const eventsAtom = atom({ plugin: 'swarm', key: 'events' } as const, [] as SwarmEvent[])
const frameAtom = atom({ plugin: 'swarm', key: 'frame' } as const, 0)
const demoAtom = atom({ plugin: 'swarm', key: 'isDemo' } as const, false)
const actAtom = atom({ plugin: 'swarm', key: 'act' } as const, 0)

/** The main session: whether a turn of it runs, when the last one ended, and when the person last touched the hive. */
export const main = { isBusy: false, restedAt: 0, touchedAt: 0 }

/** The run on show: the session's own, or the sample. */
export async function shown($: EngineInterface): Promise<readonly SwarmEvent[]> {
  return (await read($, demoAtom)) ? DEMO : sinceAct(await read($, eventsAtom), await read($, actAtom))
}

export async function isOnScreen($: EngineInterface): Promise<boolean> {
  return $.ui.panes().then(list => list.some(p => p.id === PANE && p.isShown), () => false)
}

/** Claude Code itself keeps to 256 colours inside tmux unless it was started with this set. */
export const terminal = { isPlain: false }
export async function lookAtTerminal($: EngineInterface): Promise<void> {
  terminal.isPlain = Boolean(await $.env.get('TMUX').catch(() => undefined)) && !(await $.env.get('CLAUDE_CODE_TMUX_TRUECOLOR').catch(() => undefined))
}

/** Draws the pane once more. */
export async function redraw($: EngineInterface): Promise<number> {
  return update($, frameAtom, n => n + 1)
}
