import type { EngineInterface } from 'claude-code'

import { activityUnder } from './activity'
import { filesUnder } from './files'
import { showOpener, showUnder } from './idle'
import { roomOf } from './room'
import { sceneUnder } from './scene'

type Site = Parameters<typeof sceneUnder>[1] & { props: { bodyColumns: number; scroll: { bodyRows: number } } }

/** The pane from the top: the agents, what the main thread is doing, one picture, the files strip. */
export async function paneUnder($: EngineInterface, e: Site, body: JSX.Element, toggleLog: () => void): Promise<JSX.Element> {
  const room = await roomOf($, e.props, e.surface === 'terminal')
  const top = await activityUnder($, e, room, body, toggleLog)
  const space = { columns: room.columns, rows: room.scene }
  return filesUnder($, e, room.isShow ? await showUnder($, e, space, top) : await sceneUnder($, e, space, top, await showOpener($, e)))
}
