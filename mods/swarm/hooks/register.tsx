// swarm: the session's agents as a hive (hive.ts draws it, events.ts keeps the run). It hears
// the agents itself, so it needs no other mod; with savvy-progress it also shows what is queued.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import type { SwarmEvent } from '../types'
import { DEMO } from './demo'
import { addEvent, addSaid, beesAt, cellsOf, lit, pageOf, queenAt } from './events'
import type { Queued } from './events'
import { SMALLEST, canvasFor, drawHive, layout } from './hive'
import { groupView, pageView } from './page'

const eventsAtom = atom({ plugin: 'swarm', key: 'events' } as const, [] as SwarmEvent[])
const cursorAtom = atom({ plugin: 'swarm', key: 'cursor' } as const, null as number | null)
const playingAtom = atom({ plugin: 'swarm', key: 'isPlaying' } as const, false)
const frameAtom = atom({ plugin: 'swarm', key: 'frame' } as const, 0)
const modeAtom = atom({ plugin: 'swarm', key: 'mode' } as const, 'swarm' as 'swarm' | 'solo')
const demoAtom = atom({ plugin: 'swarm', key: 'isDemo' } as const, false)
const isOpenAtom = atom({ plugin: 'swarm', key: 'isOpen' } as const, false)
const pickedAtom = atom({ plugin: 'swarm', key: 'picked' } as const, null as string | null)
const overAtom = atom({ plugin: 'swarm', key: 'over' } as const, null as string | null)
const unfoldedAtom = atom({ plugin: 'swarm', key: 'unfolded' } as const, [] as string[])
const FLOW = { plugin: 'savvy-progress', key: 'flow' } as const

const PANE = 'swarm'
const OPEN = 'mcp__swarm__open'
/** Calls that run the hive or the progress bar say nothing about the work. */
const OWN = /^mcp__(swarm|savvy-progress)__|^(ToolSearch|SubagentHandback)$/
const FRAME_MS = 200
/** Frames each event of a replay stays up. */
const HOLD = 4
const WRITES = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const STEP = 'mcp__savvy-progress__step'
const SEEK = 32
/** What a person can type and press, at the foot of the hive. */
const HELP: readonly [string, string][] = [
  ['click a cell', 'see all it is doing'],
  ['/swarm <task>', 'split a job across agents'],
  ['/swarm', 'full screen'],
  ['/swarm side', 'beside the chat'],
  ['/swarm demo', 'sample run'],
  ['/swarm clear', 'drop finished agents'],
  ['▸', 'play it back'],
  ['‹ ›', 'one step'],
  ['click the line', 'jump there'],
  ['esc', 'close full screen'],
]

const FG = '#eeeeee'
const MUTED = '#8a8a8a'
const FAINT = '#585858'
const GREEN = '#87d75f'

const PAD = 'hive-pad'
/** Tells one call from another, so its end finds its start. */
let calls = 0

/** Running while the hive is on screen and something in it moves. */
let timer: Timer | null = null
/** A turn of the main session is running. */
let isMainBusy = false

const short = (path: string): string => path.split('/').slice(-2).join('/')

/** A tool call in a few words. */
export function sayTool(tool: string, input: Record<string, unknown>): string {
  const name = /^mcp__.*__(.+)$/.exec(tool)?.[1] ?? tool
  const target = ['file_path', 'notebook_path', 'pattern', 'query', 'url', 'skill'].map(k => input[k]).find((v): v is string => typeof v === 'string')
  const words = typeof input.description === 'string' ? input.description : target ? short(target) : ''
  return words ? (typeof input.description === 'string' ? words : `${name} ${words}`) : name
}

/** Text as a terminal may show it: no escape codes, tabs as spaces, and only so much. */
export const clean = (text: string, most: number): string => {
  // eslint-disable-next-line no-control-regex
  const plain = text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\t/g, '  ').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '').trim()
  return plain.length > most ? `${plain.slice(0, most)}…` : plain
}

/** The whole of a call: its command, path or question. */
export function fullOf(input: Record<string, unknown>): string {
  const say = ['command', 'file_path', 'notebook_path', 'url', 'query', 'pattern', 'skill', 'prompt'].map(k => input[k]).find((v): v is string => typeof v === 'string')
  const where = typeof input.pattern === 'string' && typeof input.path === 'string' ? `  in ${input.path}` : ''
  return say ? clean(say, 600) + where : ''
}

/** What `/swarm <task>` asks of Claude. */
export const brief = (task: string): string =>
  [
    task,
    '',
    'Work on this as a swarm: I am asking for several agents in parallel.',
    '- Split it into 2 to 6 pieces that can be done independently, each owning its own files. Say the split in one short list first.',
    '- Report the plan with the savvy-progress `progress` tool if it is there, each task title equal to the agent description you will use.',
    '- Start the independent pieces together, in one message. Keep each description under six words: it names the bee.',
    '- Tell each agent which paths it owns, what done looks like, and to report its steps with the savvy-progress `step` tool if it is there.',
    '- If a piece depends on another, start it when that one is done. If the task is too small to split, say so and do it yourself.',
    '- Read each result and its diff before you accept it, then finish with one summary.',
  ].join('\n')

async function note($: EngineInterface, e: Omit<SwarmEvent, 'at'>): Promise<void> {
  const at = await $.clock.now()
  await update($, eventsAtom, list => addEvent(list, { ...e, at }))
  await wake($)
}

/** The run on show: the session's own, or the sample. */
async function shown($: EngineInterface): Promise<readonly SwarmEvent[]> {
  return (await read($, demoAtom)) ? DEMO : read($, eventsAtom)
}

/** Open the hive beside the chat, live. */
async function openBeside($: EngineInterface): Promise<boolean> {
  const placed = await $.ui.open({ id: PANE, title: 'Hive', rows: 40, columns: 72 })
  // Open but waiting undrawn in a narrow window, it leaves the agents to the panel that does show.
  await update($, isOpenAtom, () => placed.isPlaced)
  await wake($)
  return placed.isPlaced
}

async function pick($: EngineInterface, id: string | null): Promise<void> {
  await update($, unfoldedAtom, () => [])
  await update($, overAtom, () => null)
  await update($, pickedAtom, () => id)
  await wake($)
}

async function isOnScreen($: EngineInterface): Promise<boolean> {
  return $.ui.panes().then(list => list.some(p => p.id === PANE && p.isShown), () => false)
}

function stop(): void {
  timer?.cancel()
  timer = null
}

async function tick($: EngineInterface): Promise<void> {
  const events = await shown($)
  const isPlaying = await read($, playingAtom)
  const cursor = await read($, cursorAtom)
  const last = events[events.length - 1]
  const isFresh = last !== undefined && (await $.clock.now()) - last.at < 3_000
  const isLive = cursor === null && (isMainBusy || isFresh || beesAt(events, events.length).some(b => b.status === 'working'))
  if (!(isPlaying || isLive) || !(await isOnScreen($))) return stop()
  const frame = await update($, frameAtom, n => n + 1)
  if (isPlaying && frame % HOLD === 0) {
    const next = (cursor ?? 0) + 1
    // A replay that catches up is live again.
    await update($, cursorAtom, () => (next >= events.length ? null : next))
    if (next >= events.length) await update($, playingAtom, () => false)
  }
}

/** Start the clock if the hive can be seen; its first tick stops it when nothing moves. */
async function wake($: EngineInterface): Promise<void> {
  if (timer !== null || !(await isOnScreen($)) || timer !== null) return
  timer = $.clock.every(FRAME_MS, () => void tick($).catch(stop))
}

async function seek($: EngineInterface, to: number | null): Promise<void> {
  const n = (await shown($)).length
  await update($, playingAtom, () => false)
  await update($, cursorAtom, () => (to === null || to >= n ? null : Math.max(0, to)))
  await wake($)
}

type Plan = { queued: Queued[]; ratio: number; total: number; done: number }
const NO_PLAN: Plan = { queued: [], ratio: 0, total: 0, done: 0 }

/** The reported plan: what no agent took yet, and how far it all is. */
async function planNow($: EngineInterface, titles: ReadonlySet<string>): Promise<Plan> {
  const got = (await $.state.get(FLOW as never).catch(() => undefined)) as { value?: { isFinished?: boolean; done?: number; total?: number; tasks?: { title: string; after?: number[]; state?: string }[] } | null } | undefined
  const flow = got?.value
  if (!flow) return NO_PLAN
  const total = flow.total ?? 0
  const done = flow.isFinished ? total : Math.min(total, flow.done ?? 0)
  const far = { ratio: flow.isFinished ? 1 : total > 0 ? done / total : 0, total, done }
  if (flow.isFinished) return { queued: [], ...far }
  // Tasks no agent took are the main session's; the reported count says how many of them are done.
  const tasks = flow.tasks ?? []
  const open = tasks.filter(t => !titles.has(t.title.toLowerCase()) && t.state !== 'done')
  const own = tasks.some(t => t.state) ? 0 : Math.max(0, (flow.done ?? 0) - (tasks.length - open.length))
  return { queued: open.slice(own).map(t => ({ title: t.title, after: t.after ?? [] })), ...far }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    stop()
    const isOpen = await $.ui.panes().then(list => list.some(p => p.id === PANE && p.isPlaced), () => false)
    await update($, isOpenAtom, () => isOpen)
    await $.command
      .register({ name: 'swarm', description: 'Watch your agents as a hive, or give a task to split across several', argumentHint: '[task | side | demo | clear]' })
      .catch(() => undefined)
    await $.tool
      .register({
        name: 'open',
        description:
          'Open the hive, a live picture of this session beside the chat. Mode "swarm" when you are about to send out several agents: each gets a cell. ' +
          'Mode "solo" when you will do the work yourself: one cell for the main session. Call it once, after deciding how to split the work. Cheap and silent.',
        inputSchema: {
          type: 'object',
          properties: { mode: { type: 'string', enum: ['swarm', 'solo'], description: 'swarm for several agents, solo for the main session alone.' } },
          required: ['mode'],
        },
      })
      .catch(() => undefined)
    return started
  })

  on('tool.call', { tool: OPEN }, async ($, e) => {
    const mode = (e as unknown as { mode?: unknown }).mode === 'solo' ? ('solo' as const) : ('swarm' as const)
    await update($, demoAtom, () => false)
    await update($, modeAtom, () => mode)
    await pick($, null)
    await update($, cursorAtom, () => null)
    const isPlaced = await openBeside($).catch(() => false)
    return { result: isPlaced ? `ok: the hive is open, ${mode}` : 'ok: the window is too narrow for the hive; /swarm opens it' }
  })

  on('command.run', { command: 'swarm' }, async ($, e) => {
    const args = String(e.args ?? '').trim()
    if (args === 'clear') {
      await update($, eventsAtom, list => {
        const working = new Set(beesAt(list, list.length).filter(b => b.status === 'working').map(b => b.id))
        return list.filter(x => working.has(x.id))
      })
      await seek($, null)
      return { text: 'The hive holds only the agents still at work.' }
    }
    const isDemo = args === 'demo'
    await pick($, null)
    await update($, demoAtom, () => isDemo)
    await update($, cursorAtom, () => (isDemo ? 0 : null))
    await update($, playingAtom, () => isDemo)
    if (!isDemo) await update($, modeAtom, () => 'swarm')
    const isSide = args === 'side'
    // A task is best watched beside the chat; the hive alone gets the whole window.
    const hasTask = args !== '' && !isSide && !isDemo
    await update($, isOpenAtom, () => true)
    await $.ui.open({ id: PANE, title: 'Hive', closeOnEscape: true, rows: 40, columns: 72, ...(isSide || hasTask ? {} : { placement: 'full' as const, focus: true as const }) })
    await wake($)
    if (isDemo) return { text: 'A sample run is playing. Escape goes back to the chat.' }
    if (!hasTask) return { text: isSide ? 'The hive is open beside the chat.' : 'The hive is open. Escape goes back to the chat.' }
    $.clock.after(0, () => void $.prompt.submit({ text: brief(args), asUser: true }).catch(() => $.ui.toast('The swarm could not start.')))
    return { text: 'Swarm started. Each agent gets a cell as it sets off.' }
  })

  on('ui.close', async ($, e, next) => {
    const closed = await next(e)
    if (e.id === PANE) await update($, isOpenAtom, () => false).catch(() => undefined)
    return closed
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.deny === undefined && started.agentId) {
      await update($, demoAtom, () => false).catch(() => undefined)
      await update($, modeAtom, () => 'swarm').catch(() => undefined)
    }
    if (started.deny === undefined && started.agentId) await note($, { kind: 'start', id: started.agentId, text: e.description, type: e.subagentType, model: started.model, full: clean(e.prompt ?? '', 4000) }).catch(() => undefined)
    return started
  })

  on('tool.call', async ($, e, next) => {
    const input = e as unknown as Record<string, unknown>
    if (e.tool === 'SendMessage' && typeof input.to === 'string') void note($, { kind: 'message', id: input.to.split(' ')[0]!, text: '' }).catch(() => undefined)
    if (OWN.test(e.tool) && e.tool !== STEP) return next(e)
    const id = e.agentId ?? 'main'
    if (e.tool === STEP) {
      if (!e.agentId) return next(e)
      const num = (v: unknown): number | undefined => (typeof v === 'number' && v >= 0 ? v : undefined)
      void note($, { kind: 'step', id, text: typeof input.note === 'string' ? input.note : '', done: num(input.done), total: num(input.total) }).catch(() => undefined)
      return next(e)
    }
    const isWrite = WRITES.has(e.tool)
    const n = ++calls
    const from = await $.clock.now()
    if (!isWrite) void note($, { kind: 'tool', id, text: clean(sayTool(e.tool, input), 200), n, full: fullOf(input) }).catch(() => undefined)
    const ran = await next(e)
    const ms = (await $.clock.now()) - from
    const isError = ran.deny !== undefined || ran.isError === true
    if (!isWrite) void update($, eventsAtom, list => list.map(x => (x.n === n ? { ...x, ms, ...(isError ? { isError } : {}) } : x))).catch(() => undefined)
    const path = input.file_path ?? input.notebook_path
    // Honey is for files that were written, not ones a refused call named.
    if (isWrite && typeof path === 'string' && ran.deny === undefined && !ran.isError) void note($, { kind: 'file', id, text: path, n, ms, full: path }).catch(() => undefined)
    return ran
  }).catch(($, e, next) => next(e))

  // What the agent says between its calls, and what each request used.
  on('turn.step', async function* ($, e, next) {
    const since = await $.clock.now()
    const step = yield* next(e)
    const u = step.usage
    const tokens = u ? u.input_tokens + u.output_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens : 0
    const text = clean(step.answer ?? '', 1500)
    if (text || tokens) {
      const at = await $.clock.now()
      await update($, eventsAtom, list => addSaid(list, { at, kind: 'say', id: e.agentId ?? 'main', text, tokens }, since, step.toolUses.length)).catch(() => undefined)
    }
    return step
  })

  on('ui.message', { element: PAD }, async ($, e, next) => {
    const said = e.data as { pick?: unknown; over?: unknown } | null
    const name = (v: unknown): string | null => (typeof v === 'string' ? v : null)
    if (typeof said === 'object' && said !== null) {
      if (name(said.pick) !== null) await pick($, name(said.pick))
      else if ('over' in said && name(said.over) !== (await read($, overAtom))) await update($, overAtom, () => name(said.over))
    }
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      isMainBusy = true
      void wake($).catch(() => undefined)
    }
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId === undefined) {
      isMainBusy = false
      // Drawn once more, so the hive says so.
      await update($, frameAtom, n => n + 1).catch(() => undefined)
    }
    if (e.agentId) await note($, { kind: e.reason === 'answer' ? 'done' : 'failed', id: e.agentId, text: '', full: clean((typeof done?.text === 'string' && done.text) || e.answer || '', 6000) }).catch(() => undefined)
    return done
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (e.surface !== 'terminal') {
      const { Text } = $.ui.resolve(e)
      return <Text dimColor>The hive draws in the terminal.</Text>
    }
    const ui = $.ui.resolve(e)
    const { Box, Text, Button, Raster, Client } = ui
    const isDemo = await read($, demoAtom)
    const events = await shown($)
    const cursor = await read($, cursorAtom)
    const isPlaying = await read($, playingAtom)
    const frame = await read($, frameAtom)
    const count = cursor ?? events.length
    const bees = beesAt(events, count)
    const isSolo = !isDemo && bees.length === 0 && (await read($, modeAtom)) === 'solo'
    const plan = cursor === null && !isDemo ? await planNow($, new Set(beesAt(events, events.length).map(b => b.title.toLowerCase()))) : NO_PLAN
    const queued = isSolo ? [] : plan.queued
    const cells = cellsOf(bees, queued)
    const queen = queenAt(events, count)
    const working = bees.filter(b => b.status === 'working').length
    const done = bees.filter(b => b.status === 'done').length
    const files = [...queen.files.map(path => ({ path, by: 'Main session' })), ...bees.flatMap(b => b.files.map(path => ({ path, by: b.title })))]
    const isBusy = working > 0 || (cursor === null && !isDemo && isMainBusy)
    if (timer === null && (isBusy || isPlaying)) $.clock.after(0, () => void wake($).catch(() => undefined))

    const columns = Math.max(30, Math.min(200, e.props.bodyColumns))
    const isShort = e.props.scroll.bodyRows < 34
    const help_ = isShort ? HELP.slice(0, 4) : HELP
    const helpRows = Math.ceil(help_.reduce((n, [k, v]) => n + k.length + v.length + 6, 0) / Math.max(20, columns - 4)) + 1
    const spare = e.props.scroll.bodyRows - (isShort ? 6 : 8) - helpRows
    // A wide window puts the files beside the hive; a narrow one puts them under it.
    const SIDE = 36
    const beside = canvasFor(Math.max(30, columns - SIDE), Math.max(10, spare), cells.length)
    const under = (n: number): { columns: number; rows: number } => canvasFor(columns, Math.max(10, spare - (n ? n + 2 : 0)), cells.length)
    const isDrawn = (c: { columns: number; rows: number }): boolean => layout(c.columns, c.rows, cells.length).r >= SMALLEST
    // Not where the files would leave too little room to draw it at all.
    const isBeside = files.length > 0 && columns - beside.columns >= SIDE && (isDrawn(beside) || !isDrawn(under(0)))
    // Short of rows, the picture comes before the files: each agent's page lists its own.
    const below = Math.min(files.length, isShort ? 2 : 4)
    const listed = isBeside ? Math.min(files.length, Math.max(4, beside.rows - 2)) : isDrawn(under(below)) || !isDrawn(under(0)) ? below : 0
    const canvas = isBeside ? beside : under(listed)
    const { rows } = canvas

    const chip = (text: string, color: string, fill: string): JSX.Element => (
      <Text color={color} backgroundColor={fill} bold>
        {` ${text} `}
      </Text>
    )
    const head = (
      <Box key="swarm-head" flexDirection="row" justifyContent="space-between" paddingX={1}>
        <Box flexDirection="row" gap={1}>
          <Text color={FG} bold>
            {isDemo ? 'Hive · sample run' : 'Hive'}
          </Text>
          {isSolo && chip(isBusy ? 'main session working' : 'main session', '#000000', '#ffd75f')}
          {working > 0 && chip(`${working} working`, '#000000', '#ffd75f')}
          {done > 0 && chip(`${done} done`, '#000000', GREEN)}
          {queued.length > 0 && chip(`${queued.length} queued`, FG, '#444444')}
        </Box>
        <Text color={cursor === null ? GREEN : FAINT}>{cursor === null ? '● Live' : '○ Replay'}</Text>
      </Box>
    )

    const help = (
      <Box key="swarm-help" flexDirection="column" paddingX={1}>
        <Text color="#444444" wrap="truncate">
          {'╌ '.repeat(Math.floor(Math.max(10, e.props.bodyColumns - 2) / 2))}
        </Text>
        <Box flexDirection="row" flexWrap="wrap" columnGap={3}>
          {help_.map(([k, v]) => (
            <Box key={`help-${k}`} flexDirection="row" gap={1} flexShrink={0}>
              <Text color="#000000" backgroundColor="#ffd75f" bold>
                {` ${k} `}
              </Text>
              <Text color={MUTED}>{v}</Text>
            </Box>
          ))}
        </Box>
      </Box>
    )

    if (cells.length === 0 && !isSolo && events.length === 0) {
      return (
        <Box flexDirection="column" rowGap={1}>
          {head}
          <Box flexDirection="row" justifyContent="center">
          <Raster key="hive" columns={columns} rows={16} cells={drawHive({ columns, rows: 16, cells: [], lit: new Map(), frame: 0, queen: 'Nobody out yet', ratio: 0, now: '', files: 0, isBusy: false })} />
          </Box>
          <Box flexDirection="column" alignItems="center">
            <Text color={FG}>Agents show up here as soon as they start.</Text>
            <Text color={MUTED}>Type /swarm and a task to send some out.</Text>
          </Box>
          {help}
        </Box>
      )
    }

    const picked = await read($, pickedAtom)
    const open = picked === null ? undefined : cells.find(c => c.key === picked)
    const page = picked === null ? null : pageOf(events, count, picked, isMainBusy && cursor === null && !isDemo)
    const goTo = (id: string | null): void => void pick($, id).catch(() => undefined)
    if (page) {
      const lastAt = events[Math.max(0, count - 1)]?.at ?? 0
      return pageView(ui, {
        page,
        crew: bees,
        columns: Math.min(120, e.props.bodyColumns),
        now: cursor === null && !isDemo ? await $.clock.now() : lastAt,
        frame,
        unfolded: await read($, unfoldedAtom),
        pick: goTo,
        unfold: k => void update($, unfoldedAtom, list => (list.includes(k) ? list.filter(x => x !== k) : [...list, k])).catch(() => undefined),
        copy: (text, what) => void $.ui.copy({ text, surface: e.surface }).then(x => $.ui.toast(x.isCopied ? `${what} copied` : 'Could not copy here')).catch(() => undefined),
      })
    }
    if (open) return groupView(ui, { title: open.title, bees: open.bees, queued: open.isQueued ? (open.key === 'queued' ? queued.map(q => q.title) : [open.title]) : [], pick: goTo })

    const lights = new Map([...lit(events, count, cursor === null ? await $.clock.now() : null)].map(([id, x]) => [id, { isHome: x.kind !== 'start' && x.kind !== 'message' }]))
    const { r, at: middle, seats } = layout(canvas.columns, rows, cells.length)
    const spots = [{ key: 'main', ...middle }, ...cells.map((c, i) => ({ key: c.key, ...seats[i]! }))]
    const over = await read($, overAtom)
    const at = events[Math.max(0, count - 1)]?.at ?? 0
    const since = Math.max(0, Math.round((at - (events[0]?.at ?? 0)) / 1000))
    const key = (id: string, glyph: string, label: string, press: () => Promise<unknown>): JSX.Element => (
      <Button key={id} label={label} plain onPress={press}>
        <Text color={FG} backgroundColor="#303030" bold>
          {` ${glyph} `}
        </Text>
      </Button>
    )
    const play = async (): Promise<void> => {
      const isAtEnd = cursor === null
      await update($, cursorAtom, c => (isAtEnd ? 0 : c))
      await update($, playingAtom, v => !v)
      await wake($)
    }
    const listWidth = isBeside ? Math.min(66, columns - canvas.columns - 5) : Math.min(98, columns - 2)
    const hasBy = listWidth >= 56
    const pathRoom = listWidth - (hasBy ? 30 : 0)
    // A Button's text wraps, so a long path is cut at its start, where it says least.
    const cut = (path: string): string => (path.length > pathRoom ? `…${path.slice(1 - pathRoom)}` : path)
    const fileList = listed > 0 && (
      <Box key="swarm-files" flexDirection="column" flexShrink={0} paddingX={1} marginTop={isBeside ? 0 : 1} width={listWidth + 2}>
        <Text color="#ffc857" bold>{`▪ ${files.length} ${files.length === 1 ? 'file' : 'files'} made`}</Text>
        {files.slice(-listed).reverse().map((f, i) => (
          <Box key={`file-${i}`} flexDirection="row" justifyContent="space-between">
            <Button key={`copy-${i}`} label={f.path} plain onPress={() => $.ui.copy({ text: f.path, surface: e.surface }).then(x => $.ui.toast(x.isCopied ? 'Path copied' : 'Could not copy here'))}>
              <Text color={FG}>{cut(short(f.path))}</Text>
            </Button>
            {hasBy && <Text color={MUTED}>{f.by.slice(0, 28)}</Text>}
          </Box>
        ))}
      </Box>
    )
    // Each stretch of the track is a button: a click goes to that point of the run.
    const steps = Math.min(SEEK, Math.max(8, columns - 34))
    const filled = Math.round((count / Math.max(1, events.length)) * steps)

    return (
      <Box flexDirection="column">
        {head}
        <Box key="swarm-time" flexDirection="row" gap={1} paddingX={1} marginTop={1}>
          {key('first', '«', 'To the start', () => seek($, 0))}
          {key('back', '‹', 'One step back', () => seek($, count - 1))}
          {key('play', isPlaying ? '||' : '▸', isPlaying ? 'Pause' : 'Replay', play)}
          {key('forward', '›', 'One step on', () => seek($, count + 1))}
          <Box flexDirection="row">
            {Array.from({ length: steps }, (_, i) => (
              <Button key={`seek-${i}`} label={`Go to ${Math.round(((i + 1) / steps) * 100)}%`} plain onPress={() => seek($, Math.round(((i + 1) / steps) * events.length))}>
                <Text color={i < filled ? '#afafff' : '#444444'}>{i === filled - 1 ? '●' : '━'}</Text>
              </Button>
            ))}
          </Box>
          <Text color={MUTED}>{`${count}/${events.length} · ${Math.floor(since / 60)}m ${String(since % 60).padStart(2, '0')}s`}</Text>
        </Box>
        <Box key="swarm-hive" marginTop={1} flexDirection="row" justifyContent="center" gap={3}>
          {r >= SMALLEST ? (
            <Box width={canvas.columns} height={rows}>
            <Raster
              key="hive"
              columns={canvas.columns}
              rows={rows}
              cells={drawHive({
                columns: canvas.columns,
                rows,
                cells,
                lit: lights,
                frame,
                queen: cells.length > 0 ? `${done} of ${bees.length + queued.length} done` : plan.total > 0 ? `${plan.done} of ${plan.total} steps` : isBusy ? 'working' : 'ready',
                ratio: plan.total > 0 ? plan.ratio : bees.length > 0 ? done / bees.length : 0,
                now: isBusy ? queen.now : '',
                files: queen.files.length,
                isBusy,
                over,
              })}
            />
              <Box position="absolute" left={0} top={0} width={canvas.columns} height={rows}>
                <Client key={PAD} module="./hive-pad.tsx" props={{ r, seats: spots }} width={canvas.columns} height={rows} />
              </Box>
            </Box>
          ) : (
            <Box flexDirection="column" paddingX={1}>
              {cells.map(c => (
                <Button key={`row-${c.key}`} label={c.title} plain onPress={() => goTo(c.key)}>
                  <Text color={c.isQueued ? MUTED : FG} wrap="truncate-end">
                    {`${c.isQueued ? '○' : c.done === c.total ? '✓' : '◐'} ${c.title}`}
                  </Text>
                </Button>
              ))}
            </Box>
          )}
          {isBeside && fileList}
        </Box>
        {!isBeside && fileList}
        {!isShort && <Box key="swarm-legend" flexDirection="row" gap={2} paddingX={1} marginTop={1}>
          <Text color={GREEN}>━ done</Text>
          <Text color="#5f87d7">━ sent out</Text>
          <Text color="#ffc857">▪ files made</Text>
        </Box>}
        {help}
      </Box>
    )
  }).catch(($, e, next) => next(e))
}
