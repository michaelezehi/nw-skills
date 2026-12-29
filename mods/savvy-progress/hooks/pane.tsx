import { atom, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Panel } from '../types'

import { activityUnder } from './activity'
import { filesUnder } from './files'
import { showOpener, showUnder } from './idle'
import { setQuestWide } from './quest'
import { roomOf } from './room'
import { sceneUnder } from './scene'

const panel = atom({ plugin: 'savvy-progress', key: 'panel' } as const, { isCompact: false, isDoneCollapsed: false, autoOpenedFor: '', expanded: [] } as Panel)

type Site = Parameters<typeof sceneUnder>[1] & { props: { bodyColumns: number; placement?: string; scroll: { bodyRows: number } } }

/** The pane from the top: the agents, what the main thread is doing, one picture, the files strip. */
export async function paneUnder($: EngineInterface, e: Site, body: JSX.Element, refit: () => Promise<void>): Promise<JSX.Element> {
  const room = await roomOf($, e.props, e.surface === 'terminal')
  // Each changes how many rows the panel takes, so the pane is fitted to it after.
  const then = (change: Promise<unknown>): void => void change.then(refit).catch(() => undefined)
  const toggle = {
    log: () => then(update($, panel, prev => ({ ...prev, isLogOpen: !prev.isLogOpen }))),
    questWide: () => then(setQuestWide($, room.quest?.isWide !== true)),
  }
  const top = await activityUnder($, e, room, body, toggle)
  const space = { columns: room.columns, rows: room.scene }
  return filesUnder($, e, room.isShow ? await showUnder($, e, space, top) : await sceneUnder($, e, space, top, await showOpener($, e)))
}
