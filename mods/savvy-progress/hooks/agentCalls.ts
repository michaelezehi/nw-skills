import { atom, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { AgentRun } from '../types'

import { QUIET, labelOf, toolName } from './now'

// What each subagent is doing, for its card: the call it is in, in plain words.

const agents = atom({ plugin: 'savvy-progress', key: 'agents' } as const, [] as AgentRun[])

type Call = { tool: string; agentId?: string }

export async function agentCallStart($: EngineInterface, e: Call): Promise<void> {
  const { agentId } = e
  if (!agentId || QUIET.test(e.tool)) return
  const cwd = await $.session.cwd().catch(() => '')
  const doing = `${toolName(e.tool)} ${labelOf(e.tool, e as unknown as Record<string, unknown>, cwd)}`.trim()
  await update($, agents, list => list.map(a => (a.agentId === agentId ? { ...a, doing } : a)))
}

/** The call is over: the agent was just heard from, and thinks until its next one. */
export async function agentCallDone($: EngineInterface, e: Call): Promise<void> {
  const { agentId } = e
  if (!agentId) return
  const seenAt = await $.clock.now()
  await update($, agents, list => list.map(a => (a.agentId === agentId ? { ...a, seenAt, doing: 'Thinking' } : a)))
}
