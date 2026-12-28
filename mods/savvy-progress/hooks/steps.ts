// The plan's steps as the panel lists them, and what on the panel has gone stale: agents that
// stopped reporting, and steps left over once nobody is working on them.
import type { AgentRun, Flow, PlannedTask } from '../types'

import { norm, rowsOf } from './board'
import type { RowStatus } from './board'

export type Planned = PlannedTask & { n: number; status: RowStatus }

/** The steps with no agent of their own yet, each where the board above the prompt has it. */
export function plannedOf(f: Flow | null, list: readonly AgentRun[], isBusy = false): Planned[] {
  if (!f || f.isFinished) return []
  const started = new Set(list.map(a => norm(a.description)))
  const status = new Map(rowsOf(f, list, isBusy).map(r => [r.n, r.status]))
  return (f.tasks ?? [])
    .map((t, i) => ({ ...t, n: i + 1, status: status.get(i + 1) ?? 'queued' }))
    .filter(t => !started.has(norm(t.title)))
}

/** An agent this long without a word is stale: longer than nearly any single command runs. */
export const SILENT_MS = 10 * 60_000

export const isSilent = (a: AgentRun, at: number): boolean => a.status === 'running' && at - Math.max(a.startedAt, a.seenAt ?? 0) > SILENT_MS

const STALE_MS = 30 * 60_000
// A named agent never reports its turns here, so its run would say "running" for good.
export const isStale = (a: AgentRun, at: number): boolean => a.steps === 0 && at - a.startedAt > STALE_MS
export const live = (list: AgentRun[], at: number): AgentRun[] => list.filter(a => a.status !== 'running' || !isStale(a, at))

export type Stale = { runs: number; steps: number }

/** Steps count only while neither Claude nor an agent that still reports is at work. */
export function staleOf(f: Flow | null, list: readonly AgentRun[], at: number, isBusy: boolean): Stale {
  const runs = list.filter(a => isSilent(a, at)).length
  const isWorked = isBusy || list.some(a => a.status === 'running' && !isSilent(a, at))
  return { runs, steps: isWorked ? 0 : plannedOf(f, list).filter(s => s.status !== 'done').length }
}
