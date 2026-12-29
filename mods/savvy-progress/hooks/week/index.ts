// Reads the past week once a day and keeps what came of it for every session: `/week` prints it, and
// the idle show's board puts it up. Only the areas' names and their newest commit subjects are sent,
// to the small model of this same Claude Code account, and only while ideas are on.
import type { EngineInterface, Register } from 'claude-code'

import { DAY_MS, WEEK_MS, askFor, commitsOf, ideasFrom, plainIdeas, projectsSince, reportOf, topAreas } from './tally'
import type { Area, Commit } from './tally'

export type Week = { at: number; areas: Area[]; ideas: string[] }

const KEY = 'week'
/** Set before the work, so of many sessions open at once only one does it. */
const TRIED = 'weekTried'
const TRY_AGAIN_MS = 15 * 60_000
const TAIL_BYTES = 4 * 1024 * 1024
const MOST_PROJECTS = 16

let week: Week | null = null
let isOff = false
let isAtWork = false

export const weekNow = (): Week | null => (isOff ? null : week)

const isWeek = (v: unknown): v is Week => typeof v === 'object' && v !== null && Array.isArray((v as Week).areas) && Array.isArray((v as Week).ideas) && typeof (v as Week).at === 'number'

async function historyTail($: EngineInterface): Promise<{ text: string; isCut: boolean }> {
  const home = (await $.env.get('CLAUDE_CONFIG_DIR').catch(() => undefined)) || `${await $.env.get('HOME')}/.claude`
  const path = `${home}/history.jsonl`
  const { size } = await $.fs.stat(path)
  const offset = Math.max(0, size - TAIL_BYTES)
  return { text: await $.fs.read(path, { offset, length: size - offset }), isCut: offset > 0 }
}

const git = async ($: EngineInterface, cwd: string, args: readonly string[]): Promise<string> => {
  const ran = await $.process.run(['git', '-C', cwd, ...args], { timeoutMs: 15_000 }).catch(() => null)
  return ran && ran.exitCode === 0 ? ran.stdout : ''
}

/** The person's own commits of the week in one project, or everybody's where none carry their address. */
async function commitsIn($: EngineInterface, project: string): Promise<Commit[]> {
  const log = ['log', '--since=7.days', '--no-merges', '-n', '500', '--format=%h%x09%s']
  const me = (await git($, project, ['config', 'user.email'])).trim()
  const mine = me ? await git($, project, [...log, `--author=${me}`]) : ''
  return commitsOf(project, mine || (await git($, project, log)))
}

async function readWeek($: EngineInterface, at: number): Promise<Week> {
  const { text, isCut } = await historyTail($)
  const projects = projectsSince(text, at - WEEK_MS, isCut).slice(0, MOST_PROJECTS)
  const areas = topAreas((await Promise.all(projects.map(p => commitsIn($, p)))).flat())
  if (areas.length === 0) return { at, areas, ideas: [] }
  const named = areas.map(a => ({ ...a, project: a.project.split('/').filter(Boolean).at(-1) ?? a.project }))
  const reply = await $.model.complete({ model: 'haiku', prompt: askFor(named), maxTokens: 900, effort: 'low', timeoutMs: 45_000 }).catch(() => null)
  const ideas = reply?.isAnswered ? ideasFrom(reply.text) : []
  return { at, areas: named, ideas: ideas.length > 3 ? ideas : plainIdeas(named) }
}

/** The week as kept, read anew when it is a day old. Answers what there is meanwhile. */
export async function freshWeek($: EngineInterface, isForced = false): Promise<Week | null> {
  if (isOff && !isForced) return null
  const kept = await $.store.get(KEY).catch(() => undefined)
  if (isWeek(kept)) week = kept
  const at = await $.clock.now()
  if (isAtWork || (!isForced && week && at - week.at < DAY_MS)) return week
  const tried = await $.store.get(TRIED).catch(() => undefined)
  if (!isForced && typeof tried === 'number' && at - tried < TRY_AGAIN_MS) return week
  isAtWork = true
  try {
    await $.store.set(TRIED, at)
    week = await readWeek($, at)
    await $.store.set(KEY, week)
  } catch {
    // No history file, or no git: the show goes on without a board.
  } finally {
    isAtWork = false
  }
  return week
}

export const registerWeek = (on: Parameters<Register>[0]): void => {
  on('command.run', { command: 'week' }, async ($, e) => {
    const said = String(e.args ?? '').trim().toLowerCase()
    if (said !== '' && said !== 'new' && said !== 'on' && said !== 'off') return { text: 'Choose with /week, /week new, /week on or /week off.' }
    if (said === 'on' || said === 'off') {
      isOff = said === 'off'
      await $.store.set('weekOff', isOff)
      if (isOff) return { text: 'The week is off: nothing is read and no ideas are asked for.' }
    }
    const now = await freshWeek($, said === 'new' || !week)
    return { text: now ? reportOf(now.areas, now.ideas) : 'Nothing to tell yet: this reads your prompt history and git, and one of them could not be read.' }
  })
}

export async function startWeek($: EngineInterface): Promise<void> {
  isOff = (await $.store.get('weekOff').catch(() => undefined)) === true
  const kept = await $.store.get(KEY).catch(() => undefined)
  if (isWeek(kept)) week = kept
  await $.command.register({ name: 'week', description: 'Your ten busiest areas this week and ideas for what to do next', argumentHint: '[new | on | off]' }).catch(() => undefined)
}
