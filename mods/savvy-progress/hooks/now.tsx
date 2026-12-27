import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { MainCall, MainThread } from '../types'

// The foot of the agents pane: what the main thread is doing right now, in the words its own
// tool calls give (a Bash call's description, an edit's path). The agents come first.

const main = atom({ plugin: 'savvy-progress', key: 'main' } as const, {
  isBusy: false,
  turnAt: 0,
  lastTurnMs: 0,
  active: [],
  log: [],
  tick: 0,
} as MainThread)

/** Rows the section takes in the pane, so its height never jumps. */
export const NOW_ROWS = 3
const TICK_MS = 1_000
const QUIET = /^mcp__savvy-progress__/
const WRITES = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

function rel(path: string, cwd: string): string {
  return cwd && path.startsWith(cwd + '/') ? path.slice(cwd.length + 1) : path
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
    str('command') ||
    str('skill') ||
    str('prompt')
  return text.replace(/\s+/g, ' ').trim().slice(0, 120)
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

// Called from the pane's own tool.call: the engine allows one bare handler per event.
export async function mainCallStart($: EngineInterface, e: { tool: string }): Promise<MainCall | null> {
  const input = e as unknown as Record<string, unknown>
  if (input.agentId || QUIET.test(e.tool)) return null
  const at = await $.clock.now()
  const cwd = await $.session.cwd().catch(() => '')
  const id = typeof input.tool_use_id === 'string' ? input.tool_use_id : `${e.tool}-${at}`
  const call: MainCall = { id, tool: toolName(e.tool), label: labelOf(e.tool, input, cwd), at, ms: 0, isError: false, isWrite: WRITES.has(e.tool) }
  const wasBusy = (await read($, main)).isBusy
  await update($, main, p => ({ ...p, isBusy: true, turnAt: p.isBusy ? p.turnAt : at, active: [...p.active, call] }))
  if (!wasBusy) tick($)
  return call
}

export async function mainCallDone($: EngineInterface, call: MainCall | null, ran: { deny?: string; isError?: true }): Promise<void> {
  if (!call) return
  const end = await $.clock.now()
  const done: MainCall = { ...call, ms: end - call.at, isError: ran.deny !== undefined || ran.isError === true }
  await update($, main, p => ({ ...p, active: p.active.filter(c => c.id !== call.id), log: [...p.log, done].slice(-20) }))
}

export async function isMainBusy($: EngineInterface): Promise<boolean> {
  return (await read($, main)).isBusy
}

/** When this turn began, which tells one turn from the next. */
export async function mainTurnAt($: EngineInterface): Promise<number> {
  return (await read($, main)).turnAt
}

export async function mainTurnDone($: EngineInterface): Promise<void> {
  const at = await $.clock.now()
  await update($, main, p => ({ ...p, isBusy: false, active: [], lastTurnMs: p.turnAt ? at - p.turnAt : 0 }))
}

export const registerNow = (on: Parameters<Register>[0]): void => {
  on('prompt.submit', async ($, e, next) => {
    const at = await $.clock.now()
    const wasBusy = (await read($, main)).isBusy
    await update($, main, p => ({ ...p, isBusy: true, turnAt: p.isBusy ? p.turnAt : at }))
    if (!wasBusy) tick($)
    return next(e)
  })
}

type Ui = {
  Box: (p: Record<string, unknown>) => JSX.Element
  Text: (p: Record<string, unknown>) => JSX.Element
}

/** Whether Claude works or waits, and for how long, in a few words. */
export async function mainHead($: EngineInterface): Promise<string> {
  const m = await read($, main)
  if (m.isBusy) return `Working ${fmtAgo((await $.clock.now()) - m.turnAt)}`
  return m.lastTurnMs ? 'Waiting for you' : 'Ready'
}

/** The pane's body, agents first, with one line under it for what the main thread is doing. */
export async function nowOver($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0], body: JSX.Element): Promise<JSX.Element> {
  const { Box, Text } = $.ui.resolve(e) as unknown as Ui
  const m = await read($, main)
  const at = await $.clock.now()
  const current = m.active.at(-1) ?? (m.isBusy ? m.log.at(-1) : undefined)
  const head = m.isBusy ? `Working ${fmtAgo(at - m.turnAt)}` : m.lastTurnMs ? `Waiting for you · last turn ${fmtAgo(m.lastTurnMs)}` : 'Ready'

  return (
    <Box flexDirection="column">
      {body}
      <Box key="now-main" flexDirection="column" height={2} marginTop={1} paddingLeft={1}>
        <Text color={m.isBusy ? '#5fd7ff' : '#8a8a8a'} bold={m.isBusy} wrap="truncate-end">
          {m.isBusy ? '● ' : '○ '}
          {head}
        </Text>
        {current && (
          <Text color="#8a8a8a" wrap="truncate-end">
            {'  '}
            {current.label || current.tool}
          </Text>
        )}
      </Box>
    </Box>
  )
}
