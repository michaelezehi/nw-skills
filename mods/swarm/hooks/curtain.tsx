// When the curtain call comes and goes (finale.ts draws it). A minute after all is done the hive
// folds and the crew takes its bow. Work that begins later is a new run: the crew that finished
// waves goodbye and leaves, and the hive opens for whoever comes next.
import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, Timer } from 'claude-code'

import type { SwarmActor, SwarmEvent, SwarmShow } from '../types'
import { beesAt, shortType, sinceAct } from './events'
import type { Bee } from './events'
import { ONE_CALL, drawScene, lineUp, phaseOf } from './finale'
import type { Phase } from './finale'
import { SIZES } from './crew'
import { PAD, PANE, isOnScreen, main, redraw, shown, terminal } from './state'

const eventsAtom = atom({ plugin: 'swarm', key: 'events' } as const, [] as SwarmEvent[])
const cursorAtom = atom({ plugin: 'swarm', key: 'cursor' } as const, null as number | null)
const playingAtom = atom({ plugin: 'swarm', key: 'isPlaying' } as const, false)
const demoAtom = atom({ plugin: 'swarm', key: 'isDemo' } as const, false)
const pickedAtom = atom({ plugin: 'swarm', key: 'picked' } as const, null as string | null)
const overAtom = atom({ plugin: 'swarm', key: 'over' } as const, null as string | null)
const actAtom = atom({ plugin: 'swarm', key: 'act' } as const, 0)
const showAtom = atom({ plugin: 'swarm', key: 'show' } as const, null as SwarmShow | null)

/** How long all must be quiet before the curtain call; the sample run does not make anyone wait. */
export const QUIET_MS = 60_000
const DEMO_QUIET_MS = 3_000
export const SHOW_FRAME_MS = 100
export const SCENE = 'hive-show'
/** Under this the crew and the flag do not fit, and the hive stays as it is. */
const LEAST = { columns: 48, rows: 18 }
const MOST = { columns: 110, rows: 36 }

let waiting: Timer | null = null
/** The size the scene was last drawn at, and the stage of it, so a frame can be painted in place. */
let box: { columns: number; rows: number } | null = null
let drawn = ''

export const sceneBox = (columns: number, rows: number): { columns: number; rows: number } | null =>
  columns < LEAST.columns || rows < LEAST.rows ? null : { columns: Math.min(MOST.columns, columns), rows: Math.min(MOST.rows, rows) }

const isEnded = (bees: readonly Bee[]): boolean => bees.some(b => b.status === 'done') && bees.every(b => b.status !== 'working')

const castOf = (bees: readonly Bee[]): SwarmActor[] =>
  bees.flatMap(b => (b.status === 'working' ? [] : [{ id: b.id, type: b.type, title: b.title || shortType(b.type), status: b.status }]))

/** When anything last happened: in the run, or by the person's hand. */
const lastOf = (events: readonly SwarmEvent[]): number => Math.max(events[events.length - 1]?.at ?? 0, main.restedAt)

/** The show as it stands now, or null when there is none or it has run out. */
export function showNow(show: SwarmShow | null, now: number): { show: SwarmShow; kind: 'finale' | 'bye'; phase: Phase } | null {
  if (!show || show.kind === 'off') return null
  const phase = phaseOf(show.kind, Math.max(0, now - show.since))
  return phase.stage === 'over' ? null : { show, kind: show.kind, phase }
}

/** Waits for the quiet to be long enough. Asked for at every drawing of a hive that is done, it waits once. */
export function awaitCurtain($: EngineInterface, ms = 0): void {
  if (waiting !== null) return
  waiting = $.clock.after(ms, () => {
    waiting = null
    void begin($).catch(() => undefined)
  })
}

export function dropCurtain(): void {
  waiting?.cancel()
  waiting = null
}

async function begin($: EngineInterface): Promise<void> {
  const show = await read($, showAtom)
  if (main.isBusy || (show && (show.kind === 'off' || showNow(show, await $.clock.now()))) || (await read($, cursorAtom)) !== null || (await read($, playingAtom)) || (await read($, pickedAtom)) !== null) return
  const events = await shown($)
  if (!isEnded(beesAt(events, events.length)) || !(await isOnScreen($))) return
  const isDemo = await read($, demoAtom)
  const from = isDemo ? main.touchedAt : Math.max(lastOf(events), main.touchedAt)
  const left = from + (isDemo ? DEMO_QUIET_MS : QUIET_MS) - (await $.clock.now())
  if (left > 0) return awaitCurtain($, left)
  await callCrew($)
}

/** Brings the crew out now. False when nobody has finished yet. */
export async function callCrew($: EngineInterface): Promise<boolean> {
  const events = await shown($)
  const bees = beesAt(events, events.length)
  if (!isEnded(bees)) return false
  const since = await $.clock.now()
  await update($, overAtom, () => null)
  await update($, showAtom, (): SwarmShow => ({ kind: 'finale', since, cast: castOf(bees) }))
  return true
}

/** The person wants the hive back: it stays until there is a new run to end. */
export async function endShow($: EngineInterface): Promise<void> {
  main.touchedAt = await $.clock.now()
  await update($, overAtom, () => null)
  await update($, showAtom, show => (show ? { ...show, kind: 'off' as const } : null))
}

/**
 * New work: a turn of the main session, or an agent setting off. When the run before it was over,
 * its crew says goodbye and the hive starts again. A run is over a minute after all of it is done.
 */
export async function onWork($: EngineInterface): Promise<void> {
  dropCurtain()
  const now = await $.clock.now()
  const show = await read($, showAtom)
  if (show?.kind === 'bye' && showNow(show, now)) return
  const events = sinceAct(await read($, eventsAtom), await read($, actAtom))
  const bees = beesAt(events, events.length)
  const isDemo = await read($, demoAtom)
  const isOver = isEnded(bees) && ((show !== null && !isDemo) || now - lastOf(events) >= QUIET_MS)
  if (isOver) await update($, actAtom, () => now)
  if (isDemo) return void (await update($, showAtom, was => (was ? { ...was, kind: 'off' as const } : null)))
  const isSeen = isOver && (await isOnScreen($))
  await update($, overAtom, () => null)
  await update($, showAtom, (): SwarmShow | null => (isSeen ? { kind: 'bye', since: now, cast: castOf(bees) } : null))
}

/** One frame of the show. Says whether it goes on, is over, or rests until something moves again. */
export async function beat($: EngineInterface, show: SwarmShow): Promise<'on' | 'over' | number> {
  const now = await $.clock.now()
  const call = showNow(show, now)
  const isDemo = await read($, demoAtom)
  if (!call) {
    drawn = ''
    await update($, showAtom, (): SwarmShow | null => (isDemo ? { ...show, kind: 'off' } : null))
    return 'over'
  }
  // The sample shows all of it: one curtain call, then the goodbye.
  if (isDemo && call.kind === 'finale' && now - show.since > ONE_CALL) {
    await update($, showAtom, (): SwarmShow => ({ ...show, kind: 'bye', since: now }))
    return 'on'
  }
  const { phase, kind } = call
  const stage = `${show.since}/${phase.stage}`
  const isSame = drawn === stage
  drawn = stage
  if (!isSame || phase.stage !== 'scene' || !box) await redraw($)
  else {
    const painted = await $.ui.blit({ requestId: PANE, key: SCENE, ...box, cells: drawScene({ ...box, kind, t: phase.t, cast: show.cast, isStill: phase.isStill, isPlain: terminal.isPlain }) })
    if (painted.deny !== undefined) await redraw($)
  }
  return phase.isStill ? Math.max(SHOW_FRAME_MS, phase.left) : 'on'
}

type Ui = Pick<Elements['terminal'], 'Box' | 'Text' | 'Button' | 'Raster' | 'Client'>

export type SceneProps = {
  show: SwarmShow
  kind: 'finale' | 'bye'
  phase: Phase
  size: { columns: number; rows: number }
  over: string | null
  /** What the run came to, in one line. */
  sum: string
  back: () => void
}

/** The scene with what it says under it. Each of the crew is a button to its own page. */
export function sceneView({ Box, Text, Button, Raster, Client }: Ui, p: SceneProps): JSX.Element {
  box = p.size
  const { columns, rows } = p.size
  const { cast } = p.show
  const { spots, size } = lineUp(columns, rows, cast)
  const seats = spots.map(s => ({ key: s.actor.id, x: s.x, y: s.y - SIZES[size].h / 2 }))
  const who = p.over === null ? undefined : cast.find(a => a.id === p.over)
  const line = p.kind === 'bye' ? 'Something new is starting. The crew says goodbye.' : who ? `${who.title} · click for what it did` : p.sum
  return (
    <Box key="swarm-show" flexDirection="column" alignItems="center" marginTop={1}>
      <Box width={columns} height={rows}>
        <Raster key={SCENE} columns={columns} rows={rows} cells={drawScene({ ...p.size, kind: p.kind, t: p.phase.t, cast, isStill: p.phase.isStill, isPlain: terminal.isPlain })} />
        {p.kind === 'finale' && (
          <Box position="absolute" left={0} top={0} width={columns} height={rows}>
            <Client key={PAD} module="./hive-pad.tsx" props={{ r: SIZES[size].w * 0.7, seats }} width={columns} height={rows} />
          </Box>
        )}
      </Box>
      <Box marginTop={1}>
        <Text color={who ? '#eeeeee' : '#8a8a8a'} wrap="truncate-end">
          {line}
        </Text>
      </Box>
      {p.kind === 'finale' && (
        <Box marginTop={1}>
          <Button key="show-hive" label="Back to the hive" plain onPress={p.back}>
            <Text color="#eeeeee" backgroundColor="#303030" bold>
              {' ‹ Back to the hive '}
            </Text>
          </Button>
        </Box>
      )}
    </Box>
  )
}
