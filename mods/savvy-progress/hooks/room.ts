import { atom, read } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { AgentRun, Flow, MainThread, Panel } from '../types'

import { isFinished } from './digest'
import { filesRows } from './files'
import { SHOW_ROWS, fitsShow, isShowWanted } from './idle'
import { isMainBusy, mainNow } from './now'
import { fitsWide, questRows, questShape } from './quest'
import type { Shape } from './quest/shape'
import { isScenePlayed, sceneRows } from './scene'
import { live, plannedOf } from './steps'
import { digestRows } from './summary'
import { paneRows } from './terminal'

// How the pane's rows are shared out: the agents take what their cards need, then come the
// activity panel with its list when that is open, the scene and the files strip.

const flow = atom({ plugin: 'savvy-progress', key: 'flow' } as const, null as Flow | null)
const agents = atom({ plugin: 'savvy-progress', key: 'agents' } as const, [] as AgentRun[])
const panel = atom({ plugin: 'savvy-progress', key: 'panel' } as const, { isCompact: false, isDoneCollapsed: false, autoOpenedFor: '', expanded: [] } as Panel)

/** Before Claude has done anything: one line and the air round it. */
const HEAD_ROWS = 3
/** What the reader shows of its item. */
export const TEXT_ROWS = 2
/** The activity panel folded, always this tall: air, the frame 2, the head 2, the item's row, its
 * text, the moving line, what runs beside it, and the fold. */
const PANEL_ROWS = 9 + TEXT_ROWS
/** Of those, the frame and the air over it. */
const FRAME_ROWS = 3
/** One entry of the open list and the dashed line over it. */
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
  isLogOpen: boolean
  /** Entries the open list may show. */
  entries: number
  /** The list keeps its full height, so a scene under it is not resized by every call. */
  isFixed: boolean
  scene: number
  /** Under the chat and with nobody above it, the pane's own frame is the only one. */
  isFramed: boolean
  /** The quest in the activity panel: its small square, the strip across, or none. */
  quest: Shape | null
  /** The strip would fit, so there is a choice to offer. */
  hasWide: boolean
  /** Nobody works and there is room: the picture is the idle show. */
  isShow: boolean
  /** The picture has the crab in it, so the empty pane's own small one steps aside. */
  isBare: boolean
}

/** Only once Claude has done something does the panel stand in for the empty picture. */
const isListedNow = (m: MainThread): boolean => m.isBusy || m.log.some(c => c.at >= m.turnAt)

type Crew = { isAlone: boolean; rows: number; isLogOpen: boolean }

type Props = { bodyColumns: number; placement?: string; scroll: { bodyRows: number } }

/** The panel's folds as the person left them and, where its rows run out, folded further: first the
 * finished agents, then every card, so that what goes on now stays in sight. */
export async function fittedPanel($: EngineInterface, props: Props, isTerminal: boolean): Promise<Panel> {
  const p = await read($, panel)
  if (!isTerminal || p.isKept) return p
  const m = await mainNow($)
  const left = props.scroll.bodyRows - (isListedNow(m) ? PANEL_ROWS : HEAD_ROWS)
  for (const more of [{}, { isDoneCollapsed: true }, { isDoneCollapsed: true, isCompact: true }]) {
    const crew = await crewOf($, { ...p, ...more })
    if (crew.isAlone || crew.rows <= left) return { ...p, ...more }
  }
  return { ...p, isDoneCollapsed: true, isCompact: true }
}

async function crewOf($: EngineInterface, p: Panel): Promise<Crew> {
  const list = live(await read($, agents), await $.clock.now())
  const f = await read($, flow)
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
  return { isAlone: list.length + planned === 0, rows, isLogOpen: p.isLogOpen === true }
}

/** The rows to ask for when the pane opens: every card whole and the activity panel, its list too when open. */
export async function rowsNeeded($: EngineInterface): Promise<number> {
  const { isAlone, rows, isLogOpen } = await crewOf($, await read($, panel))
  return (isAlone ? 0 : rows) + PANEL_ROWS + (await questRows($)) + (isLogOpen ? 6 * ENTRY_ROWS : 0)
}

export async function roomOf($: EngineInterface, props: Props, isTerminal: boolean): Promise<Room> {
  const crew = await crewOf($, await fittedPanel($, props, isTerminal))
  const m = await mainNow($)
  const isListed = isListedNow(m)
  const isFramed = !(crew.isAlone && props.placement === 'inline')
  const inside = props.bodyColumns - (isFramed ? 4 : 0)
  const free = props.scroll.bodyRows - (isListed ? PANEL_ROWS - (isFramed ? 0 : FRAME_ROWS) : HEAD_ROWS) - (await filesRows($))
  const isEmpty = crew.isAlone && !isListed
  const isIdle = isTerminal && (await isShowWanted($))
  const isBare = isEmpty && (isIdle || (await isScenePlayed($))) && fitsShow(props.bodyColumns, free)
  const spare = free - (crew.isAlone ? (isListed || isBare ? 0 : crew.rows + EMPTY_ROWS) : crew.rows)
  const wanted = isIdle ? SHOW_ROWS : await sceneRows($)
  const isLogOpen = isListed && crew.isLogOpen
  const quest = isListed && isTerminal ? await questShape($, inside, spare, wanted + (isLogOpen ? LEAST_ENTRIES * ENTRY_ROWS : 0)) : null
  const under = spare - (quest?.isWide ? quest.h / 2 + 1 : 0)
  const isFixed = isLogOpen && wanted > ENTRY_ROWS
  const most = (crew.isAlone ? MOST_ENTRIES : MOST_UNDER_AGENTS) / (isFixed ? 2 : 1)
  const entries = isLogOpen ? Math.max(LEAST_ENTRIES, Math.min(most, Math.floor((under - wanted) / ENTRY_ROWS))) : 0
  const scene = under - entries * ENTRY_ROWS
  return { columns: props.bodyColumns, isAlone: crew.isAlone, isLogOpen, entries, isFixed, scene, isFramed, quest, hasWide: quest !== null && fitsWide(inside, spare), isShow: isIdle && fitsShow(props.bodyColumns, scene), isBare }
}
