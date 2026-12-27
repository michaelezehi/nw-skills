import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { AgentRun, Flow, Panel, Phase, PlannedTask } from '../types'

import { cardTitle, digestBlock, isFinished } from './digest'
import { frameOf, partyFrame, startMotion } from './motion'
import type { Motion } from './motion'
import { digestRows } from './summary'
import { H, agentSvg, compactSvg, headerHeight, headerSvg, plannedSvg, rowSvg } from './svg'
import { costOf, windowOf } from './pricing'
import { filesRows, filesUnder, keepFilesShut, noteFiles } from './files'
import { NOW_ROWS, isMainBusy, mainCallDone, mainCallStart, mainHead, mainTurnAt, mainTurnDone, nowOver, registerNow } from './now'
import { BAR_PAD, board, isFoldedAt, norm, rowsOf } from './board'
import { isSilent, plannedOf, staleOf } from './steps'
import { PANEL_COLUMNS, STRIP_COLUMNS, STRIP_ROWS, strip } from './strip'
import { paneRows, terminalPane } from './terminal'
import type { Look } from './terminal'
import { registerScene, sceneCall, sceneTrouble, sceneUnder, startScene } from './scene'

const flow = atom({ plugin: 'savvy-progress', key: 'flow' } as const, null)
const agents = atom({ plugin: 'savvy-progress', key: 'agents' } as const, [])
const panel = atom({ plugin: 'savvy-progress', key: 'panel' } as const, {
  isCompact: false,
  isDoneCollapsed: false,
  autoOpenedFor: '',
  expanded: [] as string[],
})
const now = atom({ plugin: 'savvy-progress', key: 'now' } as const, 0)

const TOOL = 'mcp__savvy-progress__progress'
const STEP_TOOL = 'mcp__savvy-progress__step'
const PANE = 'savvy-agents'
const PHASES: readonly Phase[] = ['plan', 'design', 'delegate', 'review', 'close']
const ACCENT = '#8f8cf4'
const DONE = '#5fbf8f'

type ProgressInput = {
  title?: string
  total?: number
  done?: number
  phase?: Phase
  finished?: boolean
  tasks?: { title?: string; tier?: string; after?: number[]; state?: PlannedTask['state'] }[]
}

// ---------------------------------------------------------------------------
// Language: the `language` option, else Claude Code's `language` setting, else the
// process locale; English when nothing says Russian.

type Lang = 'en' | 'ru'

const STRINGS = {
  en: {
    pane: 'Agents',
    active: 'Active',
    session: 'Session',
    tokens: 'Tokens',
    time: 'Time',
    collapse: 'Collapse',
    expand: 'Expand',
    running: 'Running',
    finished: 'Finished',
    planned: 'Planned',
    empty: 'No agents out',
    emptyHint: 'They show up here as soon as one starts.',
    round: 'round',
    failed: 'error',
    after: 'after',
    tokensWord: 'tokens',
    agentsCount: 'agents',
    isRunning: 'running',
    isFinished: 'finished',
    isPlanned: 'planned',
    opened: 'Agents panel opened.',
    closed: 'Agents panel closed.',
    done: 'Done',
    plan: 'Plan',
    design: 'Design',
    tasks: 'Tasks',
    review: 'Review',
    busy: 'running',
    noReport: 'No report yet',
    queued: 'queued',
    steps: 'Steps',
    clearStale: 'clear stale',
    next: 'up next',
    doneWord: 'done',
  },
  ru: {
    pane: 'Агенты',
    active: 'Активные',
    session: 'Сессия',
    tokens: 'Токены',
    time: 'Время',
    collapse: 'Свернуть',
    expand: 'Развернуть',
    running: 'Работают',
    finished: 'Завершены',
    planned: 'Запланированы',
    empty: 'Субагентов пока нет',
    emptyHint: 'Появятся здесь, как только начнут работу.',
    round: 'раунд',
    failed: 'ошибка',
    after: 'после',
    tokensWord: 'токенов',
    agentsCount: 'агентов',
    isRunning: 'работает',
    isFinished: 'завершён',
    isPlanned: 'запланирована',
    opened: 'Панель агентов открыта.',
    closed: 'Панель агентов закрыта.',
    done: 'Готово',
    plan: 'План',
    design: 'Дизайн',
    tasks: 'Задачи',
    review: 'Ревью',
    busy: 'в работе',
    noReport: 'Отчёта пока нет',
    queued: 'в очереди',
    steps: 'Шаги',
    clearStale: 'убрать зависшие',
    next: 'следующая',
    doneWord: 'готово',
  },
} as const

// Module scope is fine here: session.start sets it again on every (re)load.
let lang: Lang = 'en'
const tr = () => STRINGS[lang]

const isRussian = (v: unknown): boolean => typeof v === 'string' && /^(ru|russian|рус)/i.test(v.trim())

async function detectLang($: EngineInterface, option: unknown): Promise<Lang> {
  if (option === 'en' || option === 'ru') return option
  try {
    const settings = (await $.settings.read()) as Record<string, unknown>
    if (typeof settings.language === 'string' && settings.language.trim()) return isRussian(settings.language) ? 'ru' : 'en'
  } catch {
    // No settings: fall through to the locale.
  }
  const locale = (await $.env.get('LC_ALL')) || (await $.env.get('LC_MESSAGES')) || (await $.env.get('LANG'))
  return isRussian(locale) ? 'ru' : 'en'
}

const blank = (): Flow => ({
  title: 'savvy-flow',
  total: 0,
  done: 0,
  running: 0,
  phase: 'plan',
  isFinished: false,
  tasks: [],
})

const STALE_MS = 30 * 60_000
// A named agent never reports its turns here, so its run would say "running" for good.
const isStale = (a: AgentRun, at: number): boolean => a.steps === 0 && at - a.startedAt > STALE_MS
const live = (list: AgentRun[], at: number): AgentRun[] => list.filter(a => a.status !== 'running' || !isStale(a, at))

// Takes the runs that went quiet for good off the panel.
async function dropStale($: EngineInterface): Promise<void> {
  const at = await $.clock.now()
  if ((await read($, agents)).some(a => a.status === 'running' && isStale(a, at)))
    await update($, agents, list => live(list, at))
}

const isNewFlow = (prev: Flow | null, input: ProgressInput): boolean =>
  !prev || prev.isFinished || (input.title !== undefined && input.title.trim() !== prev.title)

const cleanTasks = (tasks: ProgressInput['tasks']): PlannedTask[] | undefined =>
  tasks
    ?.filter(t => t.title?.trim())
    .map(t => ({
      title: (t.title ?? '').trim(),
      tier: (t.tier ?? '').replace(/^savvy-/, '').trim().toLowerCase(),
      after: (t.after ?? []).filter(n => Number.isInteger(n) && n > 0),
      ...(t.state === 'done' || t.state === 'running' || t.state === 'queued' ? { state: t.state } : {}),
    }))

const merge = (prev: Flow | null, input: ProgressInput): Flow => {
  // A new title means a new flow: never carry counters over from an earlier one.
  const base = isNewFlow(prev, input) || !prev ? blank() : { ...blank(), ...prev }
  const tasks = cleanTasks(input.tasks) ?? base.tasks
  const total = Math.max(0, Math.round(input.total ?? (input.tasks ? tasks.length : base.total)))
  const done = Math.min(total || Infinity, Math.max(0, Math.round(input.done ?? base.done)))
  const phase = input.phase && PHASES.includes(input.phase) ? input.phase : base.phase
  return {
    ...base,
    title: input.title?.trim() || base.title,
    total,
    done,
    phase: input.finished ? 'close' : phase,
    isFinished: input.finished === true,
    tasks,
  }
}

const label = (f: Flow): string => {
  const s = tr()
  if (f.isFinished) return s.done
  if (f.phase === 'plan') return s.plan
  if (f.phase === 'design') return s.design
  const count = f.total ? `${f.done}/${f.total}` : `${f.running} ${s.busy}`
  return `${f.phase === 'review' ? s.review : s.tasks} ${count}`
}

const ratio = (f: Flow): number => (f.isFinished ? 1 : f.total ? f.done / f.total : 0)

// ---------------------------------------------------------------------------
// Agents panel: every subagent of the session, plus the tasks the flow planned.

const TIER_COLOR: Record<string, string> = {
  fable: '#7F77DD',
  heavy: '#D85A30',
  careful: '#BA7517',
  medium: '#378ADD',
  light: '#1D9E75',
  other: '#888780',
}

// What each savvy tier runs on, for planned tasks that have no run yet.
const colorOf = (tier: string): string => TIER_COLOR[tier] ?? '#888780'

const TIER_MODEL: Record<string, string> = {
  fable: 'Fable · high',
  heavy: 'Opus · xhigh',
  careful: 'Opus · high',
  medium: 'Opus · medium',
  light: 'Opus · low',
}

// `savvy-careful`, or `savvy-flow:savvy-careful` when the agents ship in a plugin.
const tierOf = (type: string): string => {
  const bare = type.replace(/^[^:]*:/, '')
  const t = bare.replace(/^savvy-/, '').toLowerCase()
  return t in TIER_COLOR && bare.startsWith('savvy-') ? t : 'other'
}

const modelName = (id: string): string => {
  const m = /(fable|mythos|opus|sonnet|haiku)-(\d+)(?:-(\d{1,2})(?!\d))?/i.exec(id)
  const [, family = '', major = '', minor] = m ?? []
  if (!family) return id.replace(/^claude-/, '').replace(/\[.*\]$/, '') || '—'
  return `${family.charAt(0).toUpperCase()}${family.slice(1).toLowerCase()} ${major}${minor ? '.' + minor : ''}`
}

const fmtTokens = (n: number): string =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${Math.round(n)}`

const fmtCost = (usd: number): string => `$${usd < 10 ? usd.toFixed(2) : usd.toFixed(1)}`

const fmtTime = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

const elapsed = (a: AgentRun, at: number): number => (a.endedAt ?? Math.max(at, a.startedAt)) - a.startedAt

// `active` is what the running agents have cost so far; `session` is the whole
// session as /cost totals it, main thread included, or the agents' sum when the
// host keeps no ledger.
const totals = (list: AgentRun[], at: number, sessionUsd: number | undefined) => {
  const active = list.filter(a => a.status === 'running').reduce((s, a) => s + a.costUsd, 0)
  const session = sessionUsd ?? list.reduce((s, a) => s + a.costUsd, 0)
  const tokens = list.reduce((s, a) => s + a.tokens, 0)
  const start = Math.min(...list.map(a => a.startedAt))
  const end = Math.max(...list.map(a => a.endedAt ?? Math.max(at, a.startedAt)))
  return { active, session, tokens, time: list.length ? end - start : 0 }
}

async function sessionCost($: EngineInterface): Promise<number | undefined> {
  try {
    return (await $.session.usage()).cost?.usd
  } catch {
    return undefined
  }
}

const costumeOf = (type: string): string => (type === 'Explore' ? 'explore' : tierOf(type))
// The task's own progress when the worker reports steps; a finished run is full.
const progressOf = (a: AgentRun): number | null => {
  if (a.status === 'done') return 1
  if (a.stepTotal) return Math.min(1, (a.stepDone ?? 0) / a.stepTotal)
  return null
}

const ctxOf = (a: AgentRun): number => (a.contextMax ? Math.min(100, Math.round((a.contextTokens / a.contextMax) * 100)) : 0)

// --- terminal drawing: the same rows in text.

const ctxBar = (pct: number, width: number): string => {
  const filled = Math.round((width * pct) / 100)
  return '█'.repeat(filled) + '░'.repeat(Math.max(0, width - filled))
}

const STATUS_GLYPH: Record<string, string> = { running: '●', done: '✓', failed: '✗', planned: '◷' }

// What the terminal drawing borrows from here: strings, palette and formatters.
const look = (): Look => ({
  s: tr(),
  accent: ACCENT,
  done: DONE,
  tierColor: TIER_COLOR,
  tierModel: TIER_MODEL,
  colorOf,
  tierOf,
  costumeOf,
  modelName,
  fmtTokens,
  fmtCost,
  fmtTime,
  elapsed,
  ctxOf,
  progressOf,
})

// The agents pane as the surface holds it; undefined when it is closed or the
// host cannot say, so a failed lookup never costs the bar or the spawn.
async function paneOf($: EngineInterface): Promise<{ isPlaced: boolean } | undefined> {
  try {
    return (await $.ui.panes()).find(p => p.id === PANE)
  } catch {
    return undefined
  }
}

// The rows the pane's own drawing takes, with every card whole.
async function rowsNeeded($: EngineInterface): Promise<number> {
  const list = await read($, agents)
  const f = await read($, flow)
  const p = await read($, panel)
  const running = list.filter(a => a.status === 'running').length
  return NOW_ROWS + paneRows({
    title: f && !f.isFinished ? f.title : '',
    running,
    finished: list.length - running,
    planned: plannedOf(f, list).length,
    isCompact: p.isCompact,
    isDoneCollapsed: p.isDoneCollapsed,
    open: list.filter(a => isFinished(a) && (p.expanded ?? []).includes(a.id)).reduce((n, a) => n + digestRows(a), 0),
  })
}

// What the pane has left for the scene, under its own drawing and over the files strip.
async function freeRoom($: EngineInterface, props: { bodyColumns: number; scroll: { bodyRows: number } }): Promise<{ columns: number; rows: number }> {
  const isEmpty = (await read($, agents)).length === 0 && !(await read($, flow))
  const used = (await rowsNeeded($)) + (await filesRows($)) + (isEmpty ? 4 : 0)
  return { columns: props.bodyColumns, rows: props.scroll.bodyRows - used }
}

// Opens the pane, or resizes an open one: tall enough for every card, or the slim strip.
async function openPane($: EngineInterface): Promise<void> {
  if ((await read($, panel)).isStrip) await $.ui.open({ id: PANE, title: tr().pane, rows: STRIP_ROWS, columns: STRIP_COLUMNS })
  else await $.ui.open({ id: PANE, title: tr().pane, rows: await rowsNeeded($), columns: PANEL_COLUMNS })
}

// Takes what has gone stale off the panel. It stops no process: an agent that speaks up again
// is still running, the panel has only stopped listing it.
async function clearStale($: EngineInterface): Promise<void> {
  const at = await $.clock.now()
  const list = await read($, agents)
  const { runs, steps } = staleOf(await read($, flow), list, at, await isMainBusy($))
  if (runs > 0) await update($, agents, prev => prev.filter(a => !isSilent(a, at)))
  if (steps > 0) await update($, flow, () => null)
  const count = (n: number, word: string): string => (n > 0 ? `${n} ${word}${n > 1 ? 's' : ''}` : '')
  $.ui.toast(`Cleared ${[count(runs, 'silent agent'), count(steps, 'step')].filter(Boolean).join(' and ') || 'nothing'}`)
}

// Opens the whole panel, or shrinks an open one to its strip.
async function setStrip($: EngineInterface, isStrip: boolean): Promise<void> {
  await update($, panel, prev => ({ ...prev, isStrip }))
  await openPane($)
}

// Opens the agents pane, or shrinks it when it is up; true when it ends up open.
async function togglePane($: EngineInterface): Promise<boolean> {
  const isOpen = (await paneOf($)) !== undefined && !(await read($, panel)).isStrip
  const at = await $.clock.now()
  await update($, now, () => at)
  await setStrip($, isOpen)
  return !isOpen
}

// Opens or closes a finished card's digest, then fits the pane to it.
async function toggleOpen($: EngineInterface, id: string): Promise<void> {
  await update($, panel, prev => {
    const ids = prev.expanded ?? []
    return { ...prev, expanded: ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id].slice(-50) }
  })
  if ((await paneOf($))?.isPlaced) await openPane($)
}

// Any work brings the panel up, once a turn, in the form the person left it: whole or the strip.
async function autoOpen($: EngineInterface): Promise<void> {
  const key = `turn-${await mainTurnAt($)}`
  const p = await read($, panel)
  if (p.autoOpenedFor === key) return
  // The hive already shows the agents, and one window beside the chat is enough.
  // `$.ui.panes` lists this mod's own panes alone, so the swarm mod says it itself.
  const hive = (await $.state.get({ plugin: 'swarm', key: 'isOpen' } as never).catch(() => undefined)) as { value?: unknown } | undefined
  if (hive?.value === true) return
  await update($, panel, prev => ({ ...prev, autoOpenedFor: key }))
  if (!(await paneOf($))?.isPlaced) await openPane($).catch(() => undefined)
}

export const register: Register = (on, options) => {
  // Module scope is fine: session.start runs again on every (re)load, and a hot
  // reload cancels the old module's timers with its environment; `stop` covers a
  // second session.start within one load.
  let motion: Motion | null = null
  // When the flow last closed, so the band celebrates it for a moment.
  let finishedAt = 0
  const kick = (): void => motion?.kick()

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    lang = await detectLang($, options.language)
    await dropStale($)
    await $.tool.register({
      name: 'progress',
      description:
        'Report /savvy-flow progress to the progress bar above the prompt and the agents panel. ' +
        'Call it after presenting the plan (title, total, tasks, phase "delegate"), each time a task is accepted (done), ' +
        'when switching phase or re-planning (tasks), and once at the end with finished: true. Fields left out keep their previous value.',
      inputSchema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short name of the overall task, a few words.' },
          total: { type: 'integer', minimum: 0, description: 'Number of planned worker tasks.' },
          done: { type: 'integer', minimum: 0, description: 'Number of tasks accepted after review.' },
          phase: { type: 'string', enum: [...PHASES] },
          finished: { type: 'boolean', description: 'True once the flow is closed.' },
          tasks: {
            type: 'array',
            description:
              'The planned worker tasks in order, numbered from 1. Each title must equal the Agent tool `description` the task will be delegated with, so the panel can match runs to tasks.',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'A few words; reused verbatim as the Agent description.' },
                tier: { type: 'string', enum: ['fable', 'heavy', 'careful', 'medium', 'light'] },
                after: { type: 'array', items: { type: 'integer' }, description: 'Numbers of the tasks this one waits for.' },
                state: { type: 'string', enum: ['queued', 'running', 'done'], description: 'Where a task you do yourself stands; a delegated one is followed by its run.' },
              },
              required: ['title', 'tier'],
            },
          },
        },
      },
    })
    await $.tool.register({
      name: 'step',
      description:
        'For savvy-flow workers: report progress on your own task to the agents panel. ' +
        'Right after reading the brief, call it with `total` (your plan in 3-8 steps) and `done: 0`; ' +
        'call it again as each step finishes. Cheap and silent: it only draws a bar. ' +
        'With your last step, send `summary` and, when you need the person, `followUp`.',
      inputSchema: {
        type: 'object',
        properties: {
          done: { type: 'integer', minimum: 0, description: 'Steps finished so far.' },
          total: { type: 'integer', minimum: 1, description: 'Steps planned; may change if the plan changes.' },
          note: { type: 'string', description: 'The step in progress, a few words.' },
          summary: { type: 'string', description: 'What you did, one or two plain sentences, sent with your last step.' },
          followUp: { type: 'string', description: 'What the person must do or decide, one sentence; leave out when nothing.' },
        },
        required: ['done'],
      },
    })
    await $.command.register({
      name: 'agents-info',
      description: 'Show or hide the panel of subagents: running, finished and planned, with model, context, cost and time',
    })

    await startScene($)

    // Ticks the running agents' clocks and every animation; no timer when nothing moves.
    motion?.stop()
    motion = startMotion($, {
      state: async () => ({
        f: await read($, flow),
        list: live(await read($, agents), await $.clock.now()),
        finishedAt,
        isBusy: await isMainBusy($),
      }),
      draw: async at => void (await update($, now, () => at)),
    })
    kick()
    return started
  })
  registerNow(on)
  registerScene(on)

  on('ui.message', { element: BAR_PAD }, async ($, e, next) => {
    await togglePane($)
    return next(e)
  })

  on('command.run', { command: 'agents-info' }, async $ => {
    const isOpen = await togglePane($)
    return { text: isOpen ? tr().opened : tr().closed }
  })

  on('tool.call', { tool: TOOL }, async ($, e) => {
    const input = e as unknown as ProgressInput
    const prev = await read($, flow)
    if (isNewFlow(prev, input) && input.title !== undefined) {
      // A new flow starts with a clean list; agents still running stay.
      const at = await $.clock.now()
      await update($, agents, list => list.filter(a => a.status === 'running' && !isStale(a, at)))
    }
    const told = await $.clock.now()
    const next = await update($, flow, p => ({ ...merge(p, input), touchedAt: told }))
    if (isNewFlow(prev, input)) await update($, panel, p => ({ ...p, isBoardFolded: undefined }))
    if (next?.isFinished && !prev?.isFinished) {
      finishedAt = await $.clock.now()
      await update($, now, () => finishedAt)
    }
    kick()
    return { result: `ok: ${label(next ?? blank())}` }
  })

  // A worker's own progress: the call runs in the worker's loop, so agentId names it.
  on('tool.call', { tool: STEP_TOOL }, async ($, e) => {
    const input = e as unknown as { done?: number; total?: number; note?: string; summary?: string; followUp?: string }
    const agentId = e.agentId
    if (!agentId) return { result: 'ignored: only subagents report steps' }
    await update($, agents, list =>
      list.map(a => {
        if (a.agentId !== agentId) return a
        const total = Math.max(0, Math.round(input.total ?? a.stepTotal ?? 0))
        const done = Math.max(0, Math.round(input.done ?? a.stepDone ?? 0))
        const told = { summary: input.summary?.trim() || a.summary, followUp: input.followUp?.trim() || a.followUp }
        return { ...a, ...told, stepTotal: total, stepDone: total ? Math.min(total, done) : done, stepNote: input.note?.trim() || undefined }
      }),
    )
    return { result: 'ok' }
  })

  // Safety net: worker launches move the faint layer even if the orchestrator forgets to report.
  on('tool.call', { tool: 'Agent' }, async ($, e, next) => {
    const type = String(e.subagent_type ?? '')
    if (!type.startsWith('savvy-')) return next(e)

    await update($, flow, prev => {
      const base = prev && !prev.isFinished ? { ...blank(), ...prev } : blank()
      return { ...base, running: base.running + 1, phase: base.phase === 'plan' ? 'delegate' : base.phase }
    })
    kick()
    try {
      return await next(e)
    } finally {
      await update($, flow, prev => (prev ? { ...prev, running: Math.max(0, prev.running - 1) } : prev))
    }
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.deny !== undefined) return started

    const at = await $.clock.now()
    await update($, agents, list => {
      const round = 1 + list.filter(a => norm(a.description) === norm(e.description) && e.description).length
      const run: AgentRun = {
        id: started.agentId ?? e.tool_use_id,
        agentId: started.agentId,
        type: e.subagentType,
        description: e.description,
        model: started.model,
        status: 'running',
        startedAt: at,
        contextTokens: 0,
        contextMax: windowOf(started.model),
        tokens: 0,
        costUsd: 0,
        steps: 0,
        round,
      }
      return [...list.filter(a => a.id !== run.id), run].slice(-200)
    })
    await update($, now, () => at)
    await update($, flow, p => (p ? { ...p, touchedAt: at } : p))
    kick()
    await autoOpen($)
    if ((await paneOf($))?.isPlaced) await openPane($)
    return started
  })

  // Each model request of a subagent: live context, tokens and cost.
  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    const agentId = e.agentId
    const usage = result.usage
    if (!usage) return result
    if (!agentId) {
      // A main-thread request moves only the session total: redraw for it.
      const at = await $.clock.now()
      await update($, now, () => at)
      return result
    }

    const model = usage.model || e.model
    const seenAt = await $.clock.now()
    await update($, agents, list =>
      list.map(a =>
        a.agentId !== agentId
          ? a
          : {
              ...a,
              model,
              effort: typeof e.effort === 'string' ? e.effort : a.effort,
              status: 'running',
              endedAt: undefined,
              contextTokens:
                (usage.input_tokens || 0) +
                (usage.cache_read_input_tokens || 0) +
                (usage.cache_creation_input_tokens || 0) +
                (usage.output_tokens || 0),
              contextMax: windowOf(model),
              tokens:
                a.tokens +
                (usage.input_tokens || 0) +
                (usage.output_tokens || 0) +
                (usage.cache_read_input_tokens || 0) +
                (usage.cache_creation_input_tokens || 0),
              costUsd: a.costUsd + costOf(model, usage),
              steps: a.steps + 1,
              seenAt,
            },
      ),
    )
    return result
  })

  // A subagent's last turn: its final answer is kept, capped, for the digest.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    const agentId = e.agentId
    const text = typeof result?.text === 'string' && result.text.trim() ? result.text : e.answer
    const report = text?.trim() ? text.slice(0, 6000) : undefined
    if (agentId) {
      const at = await $.clock.now()
      await update($, agents, list =>
        list.map(a => {
          if (a.agentId !== agentId) return a
          // A run whose steps went unseen still gets the turn's own sum.
          const fallback = a.steps === 0 && e.usage
          return {
            ...a,
            status: e.reason === 'answer' ? 'done' : 'failed',
            endedAt: at,
            report: report ?? a.report,
            ...(fallback && e.usage
              ? {
                  model: e.usage.model || a.model,
                  tokens:
                    e.usage.input_tokens +
                    e.usage.output_tokens +
                    e.usage.cache_read_input_tokens +
                    e.usage.cache_creation_input_tokens,
                  costUsd: costOf(e.usage.model || a.model, e.usage),
                }
              : {}),
          }
        }),
      )
      await update($, now, () => at)
      kick()
    } else {
      await dropStale($)
      await mainTurnDone($)
    }
    return result
  })

  on('tool.call', async ($, e, next) => {
    const call = await mainCallStart($, e)
    if (call) {
      kick()
      void autoOpen($).catch(() => undefined)
    }
    void sceneCall($, e.tool).catch(() => undefined)
    const result = await next(e)
    if (result.deny === undefined && result.isError === true) sceneTrouble()
    await mainCallDone($, call, result)
    const { agentId } = e
    if (agentId) {
      const seenAt = await $.clock.now()
      await update($, agents, list => list.map(a => (a.agentId === agentId ? { ...a, seenAt } : a)))
    }
    void noteFiles($, e, result)
    return result
  })

  on('ui.open', async ($, e, next) => ((await keepFilesShut($, next.origin.plugin, e.focus, PANE)) ? undefined : next(e)))

  // The person's close leaves the strip; closing the strip takes it away until there is work.
  on('ui.close', async ($, e, next) => {
    if (e.id !== PANE || e.origin.kind !== 'person' || (await read($, panel)).isStrip) return next(e)
    await setStrip($, true)
    // Answered without next, the pane stays.
    return { value: undefined }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (e.surface !== 'terminal' || !(await read($, panel)).isStrip) return next(e)
    const at = await $.clock.now()
    const list = live(await read($, agents), Math.max(at, await read($, now)))
    const isBusy = await isMainBusy($)
    return strip($.ui.resolve(e), {
      head: await mainHead($),
      isBusy,
      running: list.filter(a => a.status === 'running' && !isSilent(a, at)).length,
      stale: staleOf(await read($, flow), list, at, isBusy),
      open: () => void setStrip($, false).catch(() => undefined),
      clear: () => void clearStale($).catch(() => undefined),
    })
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => filesUnder($, e, await sceneUnder($, e, await freeRoom($, e.props), await nowOver($, e, await (async () => {
    const s = tr()
    const ui = $.ui.resolve(e)
    const { Box, Text, Button } = ui
    const list = live(await read($, agents), await $.clock.now())
    const f = await read($, flow)
    const p: Panel = await read($, panel)
    const expanded = p.expanded ?? []
    const at = Math.max(await read($, now), ...list.map(a => a.startedAt), 0)

    const running = list.filter(a => a.status === 'running').reverse()
    const finished = list.filter(a => a.status !== 'running').reverse()
    const isBusy = await isMainBusy($)
    const planned = plannedOf(f, list, isBusy)
    const stale = staleOf(f, list, await $.clock.now(), isBusy)
    const t = totals(list, at, await sessionCost($))
    // The pane's title says "Agents"; inside, only the flow's own name.
    const title = f && !f.isFinished ? f.title : ''

    const toggleCompact = (
      <Button
        key="compact"
        label={p.isCompact ? s.expand : s.collapse}
        plain
        onPress={() => update($, panel, prev => ({ ...prev, isCompact: !prev.isCompact }))}
      />
    )
    const toggleDone = (
      <Button
        key="done"
        label={`${p.isDoneCollapsed ? '▸' : '▾'} ${s.finished} · ${finished.length}`}
        plain
        onPress={() => update($, panel, prev => ({ ...prev, isDoneCollapsed: !prev.isDoneCollapsed }))}
      />
    )
    const clear = stale.runs + stale.steps > 0 && <Button key="clear-stale" label={s.clearStale} plain onPress={() => void clearStale($)} />
    const isEmpty = list.length === 0 && planned.length === 0
    const summary = `${s.active} ≈${fmtCost(t.active)}, ${s.session} ${fmtCost(t.session)}, ${fmtTokens(t.tokens)} ${s.tokensWord}, ${fmtTime(t.time)}`

    if (e.surface === 'desktop' && 'Svg' in ui) {
      const { Svg } = ui
      const W = Math.max(240, Math.min(900, (e.props.bodyColumns || 40) * 8 - 8))
      const section = (key: string, text: string) => (
        <Text key={key} dimColor>
          {text}
        </Text>
      )

      if (p.isCompact) {
        return (
          <Box flexDirection="column" gap={1}>
            <Svg source={compactSvg(W, list, planned, t, at, look())} alt={`${list.length} ${s.agentsCount}, ${summary}`} width={W} height={32} />
            {toggleCompact}
          </Box>
        )
      }
      return (
        <Box flexDirection="column">
          <Svg source={headerSvg(W, title, t, look())} alt={title ? `${title}: ${summary}` : summary} width={W} height={headerHeight(title)} />
          {toggleCompact}
          {clear}
          {isEmpty && <Text dimColor>{s.empty}</Text>}
          {running.length > 0 && section('h-run', `${s.running} · ${running.length}`)}
          {running.map(a => (
            <Svg key={a.id} source={agentSvg(W, a, at, look())} alt={`${a.description}: ${modelName(a.model)}, ${s.isRunning}`} width={W} height={66} />
          ))}
          {finished.length > 0 && toggleDone}
          {!p.isDoneCollapsed &&
            finished.map(a => (
              <Box key={`card-${a.id}`} flexDirection="column">
                <Svg key={a.id} source={agentSvg(W, a, at, look())} alt={`${a.description}: ${modelName(a.model)}, ${s.isFinished}`} width={W} height={66} />
                {cardTitle(ui, a, expanded.includes(a.id), Math.floor(W / 8), () => void toggleOpen($, a.id))}
                {expanded.includes(a.id) && digestBlock(ui, a, Math.floor(W / 8), s.noReport)}
              </Box>
            ))}
          {planned.length > 0 && section('h-plan', `${s.steps} · ${planned.length}`)}
          {planned.map(pl => (
            <Svg key={`plan-${pl.n}`} source={plannedSvg(W, pl, look())} alt={`${pl.n}. ${pl.title}: ${s.isPlanned}`} width={W} height={46} />
          ))}
        </Box>
      )
    }

    if (e.surface === 'terminal') {
      return terminalPane($.ui.resolve(e), {
        title,
        running,
        finished,
        planned,
        totals: t,
        at,
        frame: frameOf(at),
        columns: Math.max(24, e.props.bodyColumns || 40),
        isCompact: p.isCompact,
        isDoneCollapsed: p.isDoneCollapsed,
        toggleCompact,
        clear,
        toggleDone,
        look: look(),
        expanded,
        toggleOpen: id => void toggleOpen($, id),
      })
    }

    // Other surfaces without the desktop's SVG rows: the same content in text rows.
    const cols = Math.max(24, e.props.bodyColumns || 40)
    const barW = Math.max(6, Math.min(20, cols - 34))
    const row = (a: AgentRun) => {
      const tier = tierOf(a.type)
      const color = colorOf(tier)
      const ctx = ctxOf(a)
      const progress = progressOf(a)
      const model = a.effort ? `${modelName(a.model)} · ${a.effort}` : modelName(a.model)
      const steps = a.stepTotal ? `${a.stepDone ?? 0}/${a.stepTotal}${a.stepNote ? ' ' + a.stepNote : ''} · ` : ''
      return (
        <Box key={a.id} flexDirection="column" marginBottom={1}>
          <Box flexDirection="row" gap={1}>
            <Text color={color}>▣</Text>
            {cardTitle(ui, a, expanded.includes(a.id), cols - 4, () => void toggleOpen($, a.id))}
            <Text color={a.status === 'failed' ? 'red' : a.status === 'done' ? 'green' : color}>{STATUS_GLYPH[a.status]}</Text>
          </Box>
          <Text dimColor wrap="truncate-end">
            {'  '}
            {tier === 'other' ? a.type : tier} · {model}
            {a.round > 1 ? ` · ${s.round} ${a.round}` : ''}
          </Text>
          <Text wrap="truncate-end">
            {'  '}
            {progress === null ? <Text dimColor>{ctxBar(ctx, barW)}</Text> : <Text color={color}>{ctxBar(progress * 100, barW)}</Text>}
            <Text dimColor>
              {' '}
              {steps}ctx {ctx}% · {fmtTokens(a.contextTokens)} ≈{fmtCost(a.costUsd)} {fmtTime(elapsed(a, at))}
            </Text>
          </Text>
          {isFinished(a) && expanded.includes(a.id) && digestBlock(ui, a, cols - 2, s.noReport)}
        </Box>
      )
    }

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" justifyContent="space-between">
          <Text bold wrap="truncate-end">
            {title}
          </Text>
          {toggleCompact}
        </Box>
        <Text dimColor>
          {s.active} ≈{fmtCost(t.active)} · {s.session} {fmtCost(t.session)} · {fmtTokens(t.tokens)} {s.tokensWord} · {fmtTime(t.time)}
        </Text>
        {p.isCompact ? (
          <Text wrap="truncate-end">
            {[...running, ...finished].map(a => (
              <Text key={a.id} color={colorOf(tierOf(a.type))}>
                {STATUS_GLYPH[a.status]}{' '}
              </Text>
            ))}
            {planned.map(pl => (
              <Text key={`plan-${pl.n}`} dimColor>
                ◷{' '}
              </Text>
            ))}
          </Text>
        ) : (
          <Box flexDirection="column" marginTop={1}>
            {isEmpty && <Text dimColor>{s.empty}</Text>}
            {running.length > 0 && <Text dimColor>{s.running} · {running.length}</Text>}
            {running.map(row)}
            {finished.length > 0 && toggleDone}
            {!p.isDoneCollapsed && finished.map(row)}
            {clear}
            {planned.length > 0 && <Text dimColor>{s.steps} · {planned.length}</Text>}
            {planned.map(pl => {
              const tier = pl.tier in TIER_COLOR ? pl.tier : 'other'
              return (
                <Box key={`plan-${pl.n}`} flexDirection="column" marginBottom={1}>
                  <Text dimColor wrap="truncate-end">
                    <Text color={colorOf(tier)}>▢</Text> {pl.n}. {pl.title} {pl.status === 'done' ? '✓' : pl.status === 'running' ? '●' : '◷'}
                  </Text>
                  <Text dimColor wrap="truncate-end">
                    {'  '}
                    {tier} · {TIER_MODEL[tier] ?? ''}
                    {pl.after.length ? ` · ${s.after} ${pl.after.join(', ')}` : ''}
                  </Text>
                </Box>
              )
            })}
          </Box>
        )}
      </Box>
    )
  })()))))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const f = await read($, flow)
    if (f === null || e.props.hasSurvey) return next(e)

    const ui = $.ui.resolve(e)
    const { Box, Button } = ui
    const list = live(await read($, agents), await $.clock.now())
    const crew = list.length + plannedOf(f, list).length
    const isWorking = list.some(a => a.status === 'running')
    const crewButton = (
      <Button key="savvy-agents" label={`×${crew}`} plain onPress={() => void togglePane($)} />
    )
    const percent = `${Math.round(ratio(f) * 100)}%`
    const dismiss = (
      <Button
        key="savvy-dismiss"
        label="✕"
        plain
        role="dismiss"
        onPress={() => update($, flow, () => null)}
      />
    )

    // Every surface's table names every element (a missing one draws an empty
    // fragment), so the terminal is told apart by name, not by 'Svg' in ui.
    const at = Math.max(await read($, now), ...list.map(a => a.startedAt), 0)
    // Frames into the finish's celebration, or null once it settled.
    const party = f.isFinished ? partyFrame(finishedAt, at) : null

    if (e.surface === 'terminal') {
      const isBusy = await isMainBusy($)
      const isFolded = isFoldedAt(f, (await read($, panel)).isBoardFolded, isWorking, await $.clock.now())
      return board($.ui.resolve(e), {
        f,
        rows: rowsOf(f, list, isBusy),
        label: label(f),
        ratio: ratio(f),
        percent,
        isMoving: isWorking || isBusy || f.running > 0,
        isWorking: isWorking || isBusy,
        frame: frameOf(at),
        party,
        at,
        columns: e.props.bodyColumns,
        maxRows: e.props.maxRows,
        isFolded,
        toggle: () => void update($, panel, prev => ({ ...prev, isBoardFolded: !isFolded })).catch(() => undefined),
        crewButton,
        togglePanel: () => void togglePane($).catch(() => undefined),
        dismiss,
        look: look(),
      })
    }

    if ('Svg' in ui) {
      const { Svg } = ui
      // About 8 CSS px per reported column; the rest is the count, the dismiss
      // and their gaps. No floor above the slot: a row wider than it would wrap.
      const width = Math.max(180, Math.min(1600, (e.props.bodyColumns || 100) * 8 - 96))
      return (
        <Box flexDirection="row" alignItems="center" gap={1}>
          <Svg source={rowSvg(f, width, isWorking, look(), label(f), ratio(f), party !== null)} alt={`${f.title}: ${label(f)}, ${percent}`} width={width} height={H} />
          {crewButton}
          {dismiss}
        </Box>
      )
    }

    return next(e)
  })
}
