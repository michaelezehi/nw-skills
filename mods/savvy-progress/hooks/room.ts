import { atom, read } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { AgentRun, Flow, Panel } from '../types'

import { isFinished } from './digest'
import { filesRows } from './files'
import { isMainBusy, mainNow } from './now'
import { sceneRows } from './scene'
import { live, plannedOf } from './steps'
import { digestRows } from './summary'
import { paneRows } from './terminal'

// How the pane's rows are shared out: the agents take what their cards need, then come the
// activity list, the scene and the files strip.

const flow = atom({ plugin: 'savvy-progress', key: 'flow' } as const, null as Flow | null)
const agents = atom({ plugin: 'savvy-progress', key: 'agents' } as const, [] as AgentRun[])
const panel = atom({ plugin: 'savvy-progress', key: 'panel' } as const, { isCompact: false, isDoneCollapsed: false, autoOpenedFor: '', expanded: [] } as Panel)

/** The line above the list, with the air over it. */
const HEAD_ROWS = 3
/** One entry and the dashed line under it. */
export const ENTRY_ROWS = 2
const LEAST_ENTRIES = 2
const MOST_ENTRIES = 24
/** With agents out the list is second to them. */
const MOST_UNDER_AGENTS = 8
/** What the "No agents out" picture takes over an empty panel's rows. */
const EMPTY_ROWS = 4

export type Room = {
  columns: number
  /** Nothing to list above the activity: no agent and no step waiting for one. */
  isAlone: boolean
  /** Entries the activity list may show. */
  entries: number
  /** The list keeps its full height, so a scene under it is not resized by every call. */
  isFixed: boolean
  scene: number
}

type Crew = { isAlone: boolean; rows: number }

async function crewOf($: EngineInterface): Promise<Crew> {
  const list = live(await read($, agents), await $.clock.now())
  const f = await read($, flow)
  const p = await read($, panel)
  const planned = plannedOf(f, list, await isMainBusy($)).length
  const running = list.filter(a => a.status === 'running').length
  const rows = paneRows({
    title: f && !f.isFinished ? f.title : '',
    running,
    finished: list.length - running,
    planned,
    isCompact: p.isCompact,
    isDoneCollapsed: p.isDoneCollapsed,
    open: list.filter(a => isFinished(a) && (p.expanded ?? []).includes(a.id)).reduce((n, a) => n + digestRows(a), 0),
  })
  return { isAlone: list.length + planned === 0, rows }
}

/** The rows to ask for when the pane opens: every card whole, and a short list under them. */
export async function rowsNeeded($: EngineInterface): Promise<number> {
  const { isAlone, rows } = await crewOf($)
  return HEAD_ROWS + (isAlone ? Math.max(rows, 6 * ENTRY_ROWS) : rows + 3 * ENTRY_ROWS)
}

export async function roomOf($: EngineInterface, props: { bodyColumns: number; scroll: { bodyRows: number } }): Promise<Room> {
  const crew = await crewOf($)
  const m = await mainNow($)
  // Only once Claude has done something does the list stand in for the empty picture.
  const isListed = m.isBusy || m.log.length > 0
  const above = crew.isAlone ? (isListed ? 0 : crew.rows + EMPTY_ROWS) : crew.rows
  const left = props.scroll.bodyRows - above - HEAD_ROWS - (await filesRows($))
  const wanted = await sceneRows($)
  const isFixed = isListed && wanted > ENTRY_ROWS
  const most = (crew.isAlone ? MOST_ENTRIES : MOST_UNDER_AGENTS) / (isFixed ? 2 : 1)
  const entries = isListed ? Math.max(LEAST_ENTRIES, Math.min(most, Math.floor((left - wanted) / ENTRY_ROWS))) : 0
  return { columns: props.bodyColumns, isAlone: crew.isAlone, entries, isFixed, scene: left - entries * ENTRY_ROWS }
}
