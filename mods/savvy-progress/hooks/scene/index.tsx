// The moving picture in the free space at the foot of the agents pane. It runs while Claude or
// an agent works and holds still when nobody does. Each frame repaints the one picture in place
// (`$.ui.blit`), so the pane around it is not drawn again.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { AgentRun, LandName, SceneState } from '../../types'

import { isMainBusy } from '../now'
import { LANDS } from './lands'
import { isCalm, moveTo, newWorld, paint, step } from './world'
import type { World } from './world'

const scene = atom({ plugin: 'savvy-progress', key: 'scene' } as const, { pick: 'auto', land: 'space', score: 0 } as SceneState)
const agents = atom({ plugin: 'savvy-progress', key: 'agents' } as const, [] as AgentRun[])

const KEY = 'scene'
const FRAME_MS = 110
/** Frames between looks at whether anybody still works. */
const LOOK_EVERY = 5
/** How long one place is kept before the work may change it. */
const STAY_MS = 40_000
const LEAST_ROWS = 9
const MOST_ROWS = 30
const TITLES: Record<LandName, string> = { space: 'Space', reef: 'Reef', meadow: 'Meadow', city: 'City' }
const NAMES = Object.keys(TITLES).join(' | ')

let world: World | null = null
let cells = ''
let timer: Timer | null = null
let isBusy = false
let changedAt = 0
let trouble = 0

const isLand = (v: unknown): v is LandName => typeof v === 'string' && v in LANDS

/** The place that suits a call: reading dives, writing walks, running flies, the rest is town. */
export function landFor(tool: string): LandName {
  if (/^(Read|Grep|Glob|LS|LSP|Explore)$|search|codegraph/i.test(tool) && !/^Web/.test(tool)) return 'reef'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return 'meadow'
  if (/^(Bash|BashOutput|Monitor)$/.test(tool)) return 'space'
  return 'city'
}

function stop(): void {
  timer?.cancel()
  timer = null
}

async function look($: EngineInterface): Promise<void> {
  isBusy = (await isMainBusy($)) || (await read($, agents)).some(a => a.status === 'running')
}

async function frame($: EngineInterface, mine: Timer, requestId: string): Promise<void> {
  if (timer !== mine || !world) return mine.cancel()
  if (world.tick % LOOK_EVERY === 0) await look($)
  if (!isBusy && isCalm(world)) return stop()
  world.trouble += trouble
  trouble = 0
  const before = world.score
  step(world, isBusy)
  cells = paint(world)
  const shown = await $.ui.blit({ requestId, key: KEY, cells, columns: world.w, rows: world.h / 2 })
  // The pane is shut or another size now: its next drawing starts the clock again.
  if (shown.deny !== undefined && timer === mine) return stop()
  if (world.score > before) await update($, scene, s => ({ ...s, score: s.score + 1 }))
}

/** Starts the clock when somebody works and the picture is on screen. */
async function wake($: EngineInterface, requestId: string): Promise<void> {
  await look($)
  if (timer !== null || !world || !isBusy) return
  const mine: Timer = $.clock.every(FRAME_MS, () => void frame($, mine, requestId).catch(() => undefined))
  timer = mine
}

/** A call began: the place follows the work, but not so often that it flickers. */
export async function sceneCall($: EngineInterface, tool: string): Promise<void> {
  const s = await read($, scene)
  if (s.pick !== 'auto') return
  const land = landFor(tool)
  const at = await $.clock.now()
  if (land === s.land || (changedAt > 0 && at - changedAt < STAY_MS)) return
  changedAt = at
  await update($, scene, p => ({ ...p, land }))
}

/** A call failed: a big one comes on. */
export function sceneTrouble(): void {
  trouble = Math.min(3, trouble + 1)
}

export const registerScene = (on: Parameters<Register>[0]): void => {
  on('command.run', { command: 'scene' }, async ($, e) => {
    const want = String(e.args ?? '').trim().toLowerCase()
    const now = await read($, scene)
    if (!isLand(want) && want !== 'auto' && want !== 'off') return { text: `The scene is ${now.pick === 'auto' ? `${now.land}, picked by the work` : now.pick}. Choose with /scene auto | ${NAMES} | off.` }
    await update($, scene, s => ({ ...s, pick: want, land: isLand(want) ? want : s.land }))
    await $.store.set('scene', want)
    return { text: want === 'off' ? 'The scene is off.' : want === 'auto' ? 'The scene follows the work now.' : `The scene is ${want} now.` }
  })
}

export async function startScene($: EngineInterface): Promise<void> {
  stop()
  const saved = await $.store.get('scene').catch(() => undefined)
  if (isLand(saved)) await update($, scene, s => ({ ...s, pick: saved, land: saved }))
  else if (saved === 'off' || saved === 'auto') await update($, scene, s => ({ ...s, pick: saved }))
  await $.command.register({ name: 'scene', description: 'The moving picture under the agents, or off for none', argumentHint: `[auto | ${NAMES} | off]` }).catch(() => undefined)
}

type Ui = {
  Box: (p: Record<string, unknown>) => JSX.Element
  Text: (p: Record<string, unknown>) => JSX.Element
  Raster: (p: Record<string, unknown>) => JSX.Element
}

/** The pane's body with the picture in the rows under it, when there are enough of them. */
export async function sceneUnder(
  $: EngineInterface,
  e: Parameters<EngineInterface['ui']['resolve']>[0] & { requestId?: string },
  room: { columns: number; rows: number },
  body: JSX.Element,
): Promise<JSX.Element> {
  const s = await read($, scene)
  // One row of air above, one for the line of words.
  const rows = Math.min(MOST_ROWS, room.rows - 2)
  if (e.surface !== 'terminal' || s.pick === 'off' || rows < LEAST_ROWS || room.columns < 36 || !e.requestId) return body

  const w = Math.min(200, room.columns)
  if (!world) world = newWorld(w, rows * 2, s.land)
  const isResized = world.w !== w || world.h !== rows * 2
  if (isResized) Object.assign(world, { w, h: rows * 2 })
  if (world.land !== s.land) moveTo(world, s.land)
  if (isResized || cells === '' || timer === null) cells = paint(world)
  void wake($, e.requestId).catch(() => undefined)

  const { Box, Text, Raster } = $.ui.resolve(e) as unknown as Ui
  return (
    <Box flexDirection="column">
      {body}
      <Box key="scene-box" flexDirection="column" marginTop={1}>
        <Raster key={KEY} columns={w} rows={rows} cells={cells} />
        <Box flexDirection="row" justifyContent="space-between">
          <Text dimColor wrap="truncate-end">{`${TITLES[s.land]}${s.score ? ` · ${s.score} shot down` : ''}`}</Text>
          <Text dimColor>/scene</Text>
        </Box>
      </Box>
    </Box>
  )
}
