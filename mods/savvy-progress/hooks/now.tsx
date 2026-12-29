import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, TurnStepChunk } from 'claude-code'

import type { MainCall, MainPhase, MainThread } from '../types'

// What the main thread is doing right now, in the words its own tool calls give (a Bash call's
// description, an edit's path), and between calls what the response streams. activity.tsx draws it.

const main = atom({ plugin: 'savvy-progress', key: 'main' } as const, {
  isBusy: false,
  turnAt: 0,
  lastTurnMs: 0,
  active: [],
  log: [],
  tick: 0,
} as MainThread)

const TICK_MS = 1_000
const KEEP = 60
export const QUIET = /^mcp__savvy-progress__/
const WRITES = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

// Under the working folder the path from there; anywhere else its end, where the file's name is.
function rel(path: string, cwd: string): string {
  if (cwd && path.startsWith(cwd + '/')) return path.slice(cwd.length + 1)
  const parts = path.split('/')
  return parts.length > 4 ? `…/${parts.slice(-3).join('/')}` : path
}

const LEAD = /^\s*(?:cd\s+(?:"[^"]*"|'[^']*'|[^\s;&|]+)|(?:export\s+)?\w+=(?:"[^"]*"|'[^']*'|[^\s;&|]*))\s*(?:&&|;|\n)\s*/

/** A command without the `cd` and the variables it opens with, which say nothing of what it does. */
export function bareCommand(command: string): string {
  let rest = command
  for (let i = 0; i < 8; i++) {
    const next = rest.replace(LEAD, '')
    if (next === rest || !next.trim()) break
    rest = next
  }
  return rest
}

const flat = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 240)

/** The command itself, for a call whose words are its own description. */
export function detailOf(input: Record<string, unknown>): string | undefined {
  const { command, description } = input
  return typeof command === 'string' && typeof description === 'string' && description.trim() ? flat(bareCommand(command)) : undefined
}

/** A call in plain words: what the call says it does, else what it touches. */
export function labelOf(tool: string, input: Record<string, unknown>, cwd: string): string {
  const str = (k: string): string => (typeof input[k] === 'string' ? (input[k] as string) : '')
  const path = str('file_path') || str('notebook_path')
  const text =
    str('description') ||
    (path ? rel(path, cwd) : '') ||
    str('pattern') ||
    str('query') ||
    str('url') ||
    bareCommand(str('command')) ||
    str('skill') ||
    str('prompt')
  return flat(text)
}

/** Short tool name: MCP tools lose their server prefix. */
export function toolName(tool: string): string {
  const m = /^mcp__[^_]+(?:_[^_]+)*?__(.+)$/.exec(tool)
  return m ? m[1]! : tool
}

export function fmtAgo(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

// Redraws once a second while the main thread works, so the clocks move; no
// timer while it waits for the person.
function tick($: EngineInterface): void {
  $.clock.after(TICK_MS, () =>
    void read($, main).then(m => {
      if (!m.isBusy) return
      void update($, main, p => ({ ...p, tick: p.tick + 1 }))
      tick($)
    }),
  )
}

// The turn's first sign of work, whichever comes first: a prompt, a request or a call.
async function begin($: EngineInterface): Promise<void> {
  const at = await $.clock.now()
  const wasBusy = (await read($, main)).isBusy
  await update($, main, p => (p.isBusy ? p : { ...p, isBusy: true, turnAt: at, calls: 0, failed: 0, phase: undefined }))
  if (!wasBusy) tick($)
}

async function setPhase($: EngineInterface, kind: MainPhase['kind'] | null, tool?: string): Promise<void> {
  const at = await $.clock.now()
  await update($, main, p => ({ ...p, phase: kind ? { kind, tool, at } : undefined }))
}

/** The main thread's response passed on untouched, its phase noted each time it changes. */
export async function* watched<C extends TurnStepChunk, R>($: EngineInterface, stream: AsyncIterable<C> & { readonly result: Promise<R> }): AsyncGenerator<C, R> {
  let last = ''
  const enter = async (kind: MainPhase['kind'], tool?: string): Promise<void> => {
    if (last === `${kind} ${tool}`) return
    last = `${kind} ${tool}`
    await setPhase($, kind, tool).catch(() => undefined)
  }
  await begin($).catch(() => undefined)
  await enter('asking')
  try {
    for await (const chunk of stream) {
      if (chunk.kind === 'thinking') await enter('thinking')
      else if (chunk.kind === 'text') await enter('writing')
      else if (chunk.kind === 'tool' && !QUIET.test(chunk.name)) await enter('calling', toolName(chunk.name))
      yield chunk
    }
  } finally {
    await setPhase($, null).catch(() => undefined)
  }
  return stream.result
}

// Called from the pane's own tool.call: the engine allows one bare handler per event.
export async function mainCallStart($: EngineInterface, e: { tool: string }): Promise<MainCall | null> {
  const input = e as unknown as Record<string, unknown>
  if (input.agentId || QUIET.test(e.tool)) return null
  // Before the call's own time is read, so its first call never predates the turn.
  await begin($)
  const at = await $.clock.now()
  const cwd = await $.session.cwd().catch(() => '')
  const id = typeof input.tool_use_id === 'string' ? input.tool_use_id : `${e.tool}-${at}`
  const call: MainCall = { id, tool: toolName(e.tool), label: labelOf(e.tool, input, cwd), detail: detailOf(input), at, ms: 0, isError: false, isWrite: WRITES.has(e.tool) }
  if (input.run_in_background === true) call.isBackground = true
  await update($, main, p => ({ ...p, active: [...p.active, call] }))
  return call
}

export async function mainCallDone($: EngineInterface, call: MainCall | null, ran: { deny?: string; isError?: true; result?: unknown }): Promise<void> {
  if (!call) return
  const end = await $.clock.now()
  const done: MainCall = { ...call, ms: end - call.at, isError: ran.deny !== undefined || ran.isError === true }
  // Sent there by hand, with ctrl+b: only the result says so.
  if ((ran.result as { backgroundTaskId?: unknown } | null | undefined)?.backgroundTaskId) done.isBackground = true
  await update($, main, p => ({
    ...p,
    active: p.active.filter(c => c.id !== call.id),
    log: [...p.log, done].slice(-KEEP),
    // A call left over from a turn that was stopped counts for neither.
    calls: (p.calls ?? 0) + (call.at >= p.turnAt ? 1 : 0),
    failed: (p.failed ?? 0) + (done.isError && call.at >= p.turnAt ? 1 : 0),
  }))
}

export async function mainNow($: EngineInterface): Promise<MainThread> {
  return read($, main)
}

export async function isMainBusy($: EngineInterface): Promise<boolean> {
  return (await read($, main)).isBusy
}

/** When this turn began, which tells one turn from the next. */
export async function mainTurnAt($: EngineInterface): Promise<number> {
  return (await read($, main)).turnAt
}

export async function mainTurnDone($: EngineInterface, isStopped = false): Promise<void> {
  const at = await $.clock.now()
  await update($, main, p => ({ ...p, isBusy: false, isStopped, active: [], phase: undefined, lastTurnMs: p.turnAt ? at - p.turnAt : 0 }))
}

export const registerNow = (on: Parameters<Register>[0]): void => {
  on('prompt.submit', async ($, e, next) => {
    await begin($)
    return next(e)
  })
}

/** Whether Claude works or waits, and for how long, in a few words. */
export async function mainHead($: EngineInterface): Promise<string> {
  const m = await read($, main)
  if (m.isBusy) return `Working ${fmtAgo((await $.clock.now()) - m.turnAt)}`
  return m.lastTurnMs ? 'Waiting for you' : 'Ready'
}
