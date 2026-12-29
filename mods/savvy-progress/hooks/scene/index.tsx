// The moving picture in the free space at the foot of the agents pane. It runs while Claude or
// an agent works and holds still when nobody does. Each frame repaints the one picture in place
// (`$.ui.blit`), so the pane around it is not drawn again.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { AgentRun, LandName, SceneState } from '../../types'

import { isMainBusy } from '../now'
import { LANDS } from './lands'
import { HOLD, isCalm, moveTo, newWorld, paint, step } from './world'
import type { World } from './world'
import { isInput, isPress, play } from './play'
import type { PadInput } from './play'
import { canRestart, drawGame, newGame, stepGame } from './game'
import type { Game } from './game'

const scene = atom({ plugin: 'savvy-progress', key: 'scene' } as const, { pick: 'auto', land: 'space', score: 0, isShut: false } as SceneState)
const agents = atom({ plugin: 'savvy-progress', key: 'agents' } as const, [] as AgentRun[])

/** The one picture in the pane, and the layer that hears clicks on it. The idle show uses both. */
export const KEY = 'scene'
export const PAD = 'scene-pad'
const FRAME_MS = 110
/** Frames between looks at whether anybody still works. */
const LOOK_EVERY = 5
/** How long one place is kept before the work may change it. */
const STAY_MS = 40_000
const LEAST_ROWS = 9
export const MOST_ROWS = 30
export const LEAST_COLUMNS = 36
export const MOST_COLUMNS = 200
const TITLES: Record<LandName, string> = { space: 'Space', reef: 'Reef', meadow: 'Meadow', city: 'City' }
const NAMES = Object.keys(TITLES).join(' | ')

let world: World | null = null
let cells = ''
let timer: Timer | null = null
let isBusy = false
let changedAt = 0
let trouble = 0
let heard: PadInput | null = null
let game: Game | null = null
let best = 0
/** Whether this terminal is held to 256 colours. */
let isPlain = false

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

/** The idle show has the picture now. */
export const pauseScene = stop

export const isPlainTerminal = (): boolean => isPlain

/** The world at this size, so a click on the idle show can start a game in it. */
export function keepWorld(w: number, rows: number, land: LandName): World {
  if (!world) world = newWorld(w, rows * 2, land)
  else if (world.w !== w || world.h !== rows * 2) Object.assign(world, { w, h: rows * 2 })
  return world
}

const picture = (w: World): string => paint(w, isPlain, game ? p => drawGame(p, w, game!) : undefined)

/** Puts the best score away and gives the ship back to the crab. */
async function keepBest($: EngineInterface, points: number): Promise<void> {
  if (points <= best) return
  best = points
  await $.store.set('sceneBest', best)
}

async function look($: EngineInterface): Promise<void> {
  isBusy = (await isMainBusy($)) || (await read($, agents)).some(a => a.status === 'running')
}

async function frame($: EngineInterface, mine: Timer, requestId: string): Promise<void> {
  if (timer !== mine || !world) return mine.cancel()
  if (world.tick % LOOK_EVERY === 0) await look($)
  if (!isBusy && world.playing === 0 && isCalm(world)) return stop()
  world.trouble += trouble
  trouble = 0
  const before = world.score
  const wasPlayed = world.playing > 0
  step(world, isBusy)
  if (game) {
    const wasOver = game.over !== null
    stepGame(world, game)
    if (!wasOver && game.over !== null) void keepBest($, game.points)
    if (world.playing === 0) {
      void keepBest($, game.points)
      game = null
      Object.assign(world, { isHidden: false, hand: 0, trouble: 0, foes: [] })
    }
  }
  cells = picture(world)
  const shown = await $.ui.blit({ requestId, key: KEY, cells, columns: world.w, rows: world.h / 2 })
  // The pane is shut or another size now: its next drawing starts the clock again.
  if (shown.deny !== undefined && timer === mine) return stop()
  if (world.score > before) await update($, scene, s => ({ ...s, score: s.score + 1 }))
  if (wasPlayed && world.playing === 0) await update($, scene, s => ({ ...s, isPlayed: false }))
}

/** Starts the clock when somebody works and the picture is on screen. */
async function wake($: EngineInterface, requestId: string): Promise<void> {
  await look($)
  if (timer !== null || !world || (!isBusy && world.playing === 0)) return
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
  on('ui.message', { element: PAD }, async ($, e, next) => {
    if (!world || !isInput(e.data)) return next(e)
    if (!isPress(e.data, heard)) {
      heard = e.data
      return next(e)
    }
    const wasPlayed = world.playing > 0
    const fires = play(world, e.data, heard, game?.over != null)
    if (!game || (fires > 0 && canRestart(game))) {
      game = newGame(best)
      Object.assign(world, { foes: [], nextFoe: 12, trouble: 0, isHidden: false, hand: HOLD })
    }
    heard = e.data
    await wake($, e.requestId)
    // The words under the picture change with it.
    if (!wasPlayed) await update($, scene, s => ({ ...s, isPlayed: true }))
    return next(e)
  })

  on('command.run', { command: 'scene' }, async ($, e) => {
    const said = String(e.args ?? '').trim().toLowerCase()
    const want: SceneState['pick'] | null = isLand(said) || said === 'auto' || said === 'off' ? said : null
    const now = await read($, scene)
    if (want === null) return { text: `The scene is ${now.pick === 'auto' ? `${now.land}, picked by the work` : now.pick}. Choose with /scene auto | ${NAMES} | off.` }
    await update($, scene, s => ({ ...s, pick: want, land: isLand(want) ? want : s.land, isShut: false }))
    await $.store.set('sceneShut', false)
    await $.store.set('scene', want)
    return { text: want === 'off' ? 'The scene is off.' : want === 'auto' ? 'The scene follows the work now.' : `The scene is ${want} now.` }
  })
}

export async function startScene($: EngineInterface): Promise<void> {
  stop()
  // Claude Code itself keeps to 256 colours inside tmux unless it was started with this set.
  isPlain = Boolean(await $.env.get('TMUX').catch(() => undefined)) && !(await $.env.get('CLAUDE_CODE_TMUX_TRUECOLOR').catch(() => undefined))
  const kept = await $.store.get('sceneBest').catch(() => undefined)
  best = typeof kept === 'number' ? kept : 0
  const isShut = (await $.store.get('sceneShut').catch(() => undefined)) === true
  await update($, scene, s => ({ ...s, isShut, isPlayed: false }))
  const saved = await $.store.get('scene').catch(() => undefined)
  if (isLand(saved)) await update($, scene, s => ({ ...s, pick: saved, land: saved }))
  else if (saved === 'off' || saved === 'auto') {
    const pick: SceneState['pick'] = saved
    await update($, scene, s => ({ ...s, pick }))
  }
  await $.command.register({ name: 'scene', description: 'The moving picture under the agents, or off for none', argumentHint: `[auto | ${NAMES} | off]` }).catch(() => undefined)
}

async function shut($: EngineInterface, isShut: boolean): Promise<void> {
  if (isShut) {
    stop()
    if (world) world.playing = 0
    game = null
  }
  await update($, scene, s => ({ ...s, isShut, isPlayed: isShut ? false : s.isPlayed }))
  await $.store.set('sceneShut', isShut)
}

/** On to the next place, and stay there. */
async function nextPlace($: EngineInterface): Promise<void> {
  const all = Object.keys(TITLES) as LandName[]
  const s = await read($, scene)
  const land = all[(all.indexOf(s.land) + 1) % all.length]!
  await update($, scene, p => ({ ...p, pick: land, land }))
  await $.store.set('scene', land)
}

type Ui = {
  Button: (p: Record<string, unknown>) => JSX.Element
  Box: (p: Record<string, unknown>) => JSX.Element
  Text: (p: Record<string, unknown>) => JSX.Element
  Raster: (p: Record<string, unknown>) => JSX.Element
}

export async function isScenePlayed($: EngineInterface): Promise<boolean> {
  return (await read($, scene)).isPlayed === true
}

/** The rows the scene needs at the least: a picture, its one line when shut, or none when off. */
export async function sceneRows($: EngineInterface): Promise<number> {
  const s = await read($, scene)
  return s.isPlayed ? LEAST_ROWS + 2 : s.pick === 'off' ? 0 : s.isShut ? 2 : LEAST_ROWS + 2
}

/** The pane's body with the picture in the rows under it, when there are enough of them. */
export async function sceneUnder(
  $: EngineInterface,
  e: Parameters<EngineInterface['ui']['resolve']>[0] & { requestId?: string },
  room: { columns: number; rows: number },
  body: JSX.Element,
  /** A button for its line, when something else can be opened from here. */
  more: JSX.Element | false = false,
): Promise<JSX.Element> {
  const s = await read($, scene)
  // One row of air above, one for the line of words.
  const rows = Math.min(MOST_ROWS, room.rows - 2)
  if (e.surface !== 'terminal' || (s.pick === 'off' && !s.isPlayed) || rows < LEAST_ROWS || room.columns < LEAST_COLUMNS || !e.requestId) return body

  const { Box, Button } = $.ui.resolve(e) as unknown as Ui
  // A game started from the idle show plays on though the scene is shut.
  if (s.isShut && !s.isPlayed) {
    return (
      <Box flexDirection="column">
        {body}
        <Box key="scene-shut" flexDirection="row" gap={2} marginTop={1}>
          <Button key="scene-open" label="▸ Scene" plain dimColor onPress={() => void shut($, false)} />
          {more}
        </Box>
      </Box>
    )
  }

  const w = Math.min(MOST_COLUMNS, room.columns)
  const isResized = world?.w !== w || world.h !== rows * 2
  const here = keepWorld(w, rows, s.land)
  if (here.land !== s.land) moveTo(here, s.land)
  if (isResized || cells === '' || timer === null) cells = picture(here)
  void wake($, e.requestId).catch(() => undefined)

  const isPlayed = here.playing > 0
  return pictureUnder($, e, { w, rows, cells }, body, {
    words: [isPlayed ? '' : TITLES[s.land], s.score ? `${s.score} shot down` : '', isPlayed ? '↑ ↓ fly, space shoots, esc to type' : 'click to play'],
    buttons: [
      more,
      <Button key="scene-next" label="next" plain onPress={() => void nextPlace($)} />,
      <Button key="scene-shut-it" label="✕ close" plain onPress={() => void shut($, true)} />,
    ],
  })
}

/** The body, the picture under it with the layer that hears clicks, and one line of words and buttons. */
export function pictureUnder(
  $: EngineInterface,
  e: Parameters<EngineInterface['ui']['resolve']>[0],
  picture: { w: number; rows: number; cells: string },
  body: JSX.Element,
  line: { words: string[]; buttons: (JSX.Element | false)[] },
): JSX.Element {
  const { Box, Text, Raster } = $.ui.resolve(e) as unknown as Ui
  const { Client } = $.ui.resolve(e as { surface: 'terminal'; component: 'Pane' } & typeof e)
  const { w, rows } = picture
  return (
    <Box flexDirection="column">
      {body}
      <Box key="scene-box" flexDirection="column" marginTop={1}>
        <Box width={w} height={rows}>
          <Raster key={KEY} columns={w} rows={rows} cells={picture.cells} />
          <Box position="absolute" left={0} top={0} width={w} height={rows}>
            <Client key={PAD} module="./pad.tsx" props={null} width={w} height={rows} />
          </Box>
        </Box>
        <Box flexDirection="row" justifyContent="space-between">
          <Box flexGrow={1} flexShrink={1}>
            <Text dimColor wrap="truncate-end">{line.words.filter(Boolean).join(' · ')}</Text>
          </Box>
          <Box flexShrink={0} flexDirection="row" gap={2} marginLeft={2}>
            {line.buttons}
          </Box>
        </Box>
      </Box>
    </Box>
  )
}
