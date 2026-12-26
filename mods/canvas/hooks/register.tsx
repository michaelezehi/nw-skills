// canvas: the terminal's empty space as a picture. The scene is an `Underlay`, which Claude Code
// paints only where nothing else is, so it can never cover a word. It moves a step a second
// while a turn runs, stops when the turn does, and holds still while something waits on the
// person: movement is a pull on the eye, and then the card is what should have it.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { SceneName } from '../types'
import { picture } from './pixels'
import { BEACH, BEACH_INKS, SCENES } from './scenes'

const sceneAtom = atom({ plugin: 'canvas', key: 'scene' } as const, 'night' as SceneName | 'off')
const stepAtom = atom({ plugin: 'canvas', key: 'step' } as const, 0)
const WAITING = { plugin: 'callouts', key: 'open' } as const

const STEP_MS = 1_000
const isScene = (v: unknown): v is SceneName => typeof v === 'string' && v in SCENES
const NAMES = Object.keys(SCENES).join(', ')

/** The one clock, while a turn runs. */
let timer: Timer | null = null

function stop(): void {
  timer?.cancel()
  timer = null
}

async function tick($: EngineInterface): Promise<void> {
  if ((await read($, sceneAtom)) === 'off') return stop()
  const waiting = ((await $.state.get(WAITING as never).catch(() => undefined)) as { value?: unknown } | undefined)?.value
  if (!(Array.isArray(waiting) && waiting.length > 0)) await update($, stepAtom, n => n + 1)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    stop()
    const saved = await $.store.get('scene').catch(() => undefined)
    if (isScene(saved) || saved === 'off') await update($, sceneAtom, () => saved)
    await $.command.register({ name: 'canvas', description: 'The picture behind the chat, or off for none', argumentHint: `[${NAMES.replaceAll(', ', ' | ')} | off]` }).catch(() => undefined)
    return started
  })

  on('command.run', { command: 'canvas' }, async ($, e) => {
    const want = String(e.args ?? '').trim().toLowerCase()
    if (!isScene(want) && want !== 'off') return { text: `The canvas is ${await read($, sceneAtom)}. Choose with /canvas ${NAMES} or off.` }
    await update($, sceneAtom, () => want)
    await $.store.set('scene', want)
    return { text: want === 'off' ? 'The canvas is blank now.' : `The canvas is ${want} now.` }
  })

  on('turn.start', ($, e, next) => {
    if (e.agentId === undefined && timer === null) timer = $.clock.every(STEP_MS, () => void tick($).catch(() => undefined))
    return next(e)
  })
  on('turn.complete', ($, e, next) => {
    if (e.agentId === undefined) stop()
    return next(e)
  })

  on('ui.render', { component: 'Underlay' }, async ($, e, next) => {
    const name = await read($, sceneAtom)
    const { columns, rows } = e.props
    if (e.surface !== 'terminal' || name === 'off' || columns < 40 || rows < 12) return next(e)
    const { Box, Text, Raster } = $.ui.resolve(e)
    const scene = SCENES[name](columns, rows, await read($, stepAtom))
    return (
      <Box key="canvas" width={columns} height={rows} overflow="hidden">
        {scene.specks.map((s, i) => (
          <Box key={`speck-${i}`} position="absolute" left={s.x} top={s.y}>
            <Text color={s.color}>{s.glyph}</Text>
          </Box>
        ))}
        {scene.sprites.map(s => {
          const p = picture(s.art, s.inks)
          return (
            <Box key={`${s.key}-at`} position="absolute" left={s.x} top={s.y}>
              <Raster key={s.key} columns={p.columns} rows={p.rows} cells={p.cells} />
            </Box>
          )
        })}
      </Box>
    )
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Welcome' }, async ($, e, next) => {
    const name = await read($, sceneAtom)
    if (e.surface !== 'terminal' || name === 'off' || !e.props.isLive) return next(e)
    const { Box, Text, Raster } = $.ui.resolve(e)
    const p = picture(BEACH, BEACH_INKS[name])
    const facts = [e.props.model, e.props.plan, `v${e.props.version}`].filter(Boolean).join('  ·  ')
    return (
      <Box key="canvas-welcome" flexDirection="column" marginY={1} paddingX={2} rowGap={1}>
        <Raster key="beach" columns={p.columns} rows={p.rows} cells={p.cells} />
        <Box flexDirection="column">
          {e.props.cwd && (
            <Text bold wrap="truncate-start">
              {e.props.cwd}
            </Text>
          )}
          <Text dimColor wrap="truncate-end">
            {facts}
          </Text>
        </Box>
      </Box>
    )
  }).catch(($, e, next) => next(e))
}
