// The run as a list of events, and the hive as it stood after any number of them.
import type { SwarmEvent } from '../types'

export type Bee = {
  id: string
  title: string
  type: string
  status: 'working' | 'done' | 'failed'
  done: number
  total: number
  /** What it is on: a step's note, else its last tool call. */
  now: string
  files: string[]
}

export type Queued = { title: string; after: number[] }

export type Cell = { key: string; title: string; bees: Bee[]; isQueued: boolean; done: number; total: number; ratio: number }

/** Events kept. Past it the oldest tool calls go first: they say least, and a bee needs its start. */
export const MOST = 600

export function addEvent(events: readonly SwarmEvent[], e: SwarmEvent): SwarmEvent[] {
  const next = [...events, e]
  if (next.length <= MOST) return next
  const drop = next.findIndex(x => x.kind === 'tool' || x.kind === 'say')
  next.splice(drop < 0 ? 0 : drop, 1)
  return next
}

/**
 * What an agent said, put before the calls it led to: the words are known only when the whole
 * request is in, by when those calls have begun. `since` is when the request went out.
 */
export function addSaid(events: readonly SwarmEvent[], e: SwarmEvent, since: number, calls: number): SwarmEvent[] {
  let to = events.length
  let left = calls
  for (let i = events.length - 1; i >= 0 && left > 0 && events[i]!.at >= since; i--) {
    if (events[i]!.id !== e.id || (events[i]!.kind !== 'tool' && events[i]!.kind !== 'file' && events[i]!.kind !== 'step')) continue
    to = i
    left--
  }
  const at = to < events.length ? events[to]!.at : e.at
  const next = addEvent(events.slice(0, to), { ...e, at })
  return [...next, ...events.slice(to)]
}

/**
 * The run that began at `act`: agents who finished before it have left, until one of them is
 * written to or works again, and then it is back with all it did.
 */
export function sinceAct(events: readonly SwarmEvent[], act: number): readonly SwarmEvent[] {
  if (act === 0) return events
  const back = new Set(events.filter(e => e.at >= act && e.id !== 'main').map(e => e.id))
  return events.filter(e => e.at >= act || back.has(e.id))
}

/** Every bee as it stood after the first `count` events. */
export function beesAt(events: readonly SwarmEvent[], count: number): Bee[] {
  const bees = new Map<string, Bee>()
  for (const e of events.slice(0, count)) {
    if (e.kind === 'start') {
      bees.set(e.id, { id: e.id, title: e.text, type: e.type ?? '', status: 'working', done: 0, total: 0, now: '', files: [] })
      continue
    }
    const b = bees.get(e.id)
    if (!b) continue
    if (e.kind === 'done' || e.kind === 'failed') {
      b.status = e.kind
      b.now = ''
      continue
    }
    // A finished agent that is written to again goes back to work.
    if (e.kind !== 'message') b.status = 'working'
    if (e.kind === 'file' && !b.files.includes(e.text)) b.files.push(e.text)
    if (e.kind === 'step') {
      b.done = e.done ?? b.done
      b.total = e.total ?? b.total
    }
    if (e.text && e.kind !== 'say') b.now = e.text
  }
  return [...bees.values()]
}

/** How far a bee is: its reported steps, a finished one whole, else unknown and so nothing. */
const ratioOf = (b: Bee): number => (b.status === 'done' ? 1 : b.total > 0 ? Math.min(1, b.done / b.total) : 0)

export const shortType = (type: string): string => type.replace(/^[^:]*:/, '').replace(/^savvy-/, '') || 'agent'

export const CELLS = 6

/** Bees and what is still queued as at most six cells: one each while they fit, else one a kind of agent. */
export function cellsOf(bees: readonly Bee[], queued: readonly Queued[]): Cell[] {
  const cell = (key: string, title: string, own: Bee[]): Cell => ({
    key,
    title,
    bees: own,
    isQueued: false,
    done: own.filter(b => b.status === 'done').length,
    total: own.length,
    ratio: own.reduce((n, b) => n + ratioOf(b), 0) / Math.max(1, own.length),
  })
  const waiting = queued.map((q, i): Cell => ({ key: `queued-${i}`, title: q.title, bees: [], isQueued: true, done: 0, total: 1, ratio: 0 }))
  if (bees.length + waiting.length <= CELLS) return [...bees.map(b => cell(b.id, b.title || shortType(b.type), [b])), ...waiting]
  const kinds = new Map<string, Bee[]>()
  for (const b of bees) kinds.set(shortType(b.type), [...(kinds.get(shortType(b.type)) ?? []), b])
  const groups = [...kinds].sort((a, b) => b[1].length - a[1].length)
  const room = CELLS - (waiting.length ? 1 : 0)
  const kept = groups.length <= room ? groups : [...groups.slice(0, room - 1), ['other', groups.slice(room - 1).flatMap(g => g[1])] as [string, Bee[]]]
  const out = kept.map(([name, own]) => cell(`kind-${name}`, name, own))
  if (waiting.length) out.push({ key: 'queued', title: `${waiting.length} queued`, bees: [], isQueued: true, done: 0, total: waiting.length, ratio: 0 })
  return out
}

/** Which bees just did something: a line lights for them. The live view goes by the clock, a replay by its last events. */
export function lit(events: readonly SwarmEvent[], count: number, now: number | null): Map<string, SwarmEvent> {
  const out = new Map<string, SwarmEvent>()
  for (const e of events.slice(Math.max(0, count - 40), count)) if (now !== null && now - e.at < 2_500) out.set(e.id, e)
  if (now === null) for (const e of events.slice(Math.max(0, count - 2), count)) out.set(e.id, e)
  return out
}

/** The main session's own part of the run: its last call, and the files it wrote. */
export function queenAt(events: readonly SwarmEvent[], count: number): { now: string; files: string[] } {
  const out = { now: '', files: [] as string[] }
  for (const e of events.slice(0, count)) {
    if (e.id !== 'main') continue
    if (e.kind === 'file' && !out.files.includes(e.text)) out.files.push(e.text)
    if (e.text && e.kind !== 'say') out.now = e.text
  }
  return out
}

/** All there is to know of one agent, or of the main session as `main`. */
export type Page = {
  id: string
  title: string
  type: string
  model: string
  status: Bee['status'] | 'idle'
  startedAt: number
  /** When it ended, or null while it works. */
  endedAt: number | null
  brief: string
  answer: string
  /** The last thing it said of its own accord. */
  says: string
  done: number
  total: number
  note: string
  calls: number
  errors: number
  tokens: number
  files: string[]
  /** What it did, newest first. */
  log: SwarmEvent[]
}

export function pageOf(events: readonly SwarmEvent[], count: number, id: string, isMainBusy: boolean): Page | null {
  const own = events.slice(0, count).filter(e => e.id === id)
  const bee = beesAt(own, own.length)[0]
  const start = own.find(e => e.kind === 'start')
  if (id !== 'main' && (!bee || !start)) return null
  const last = own[own.length - 1]
  const status = bee ? bee.status : isMainBusy ? 'working' : 'idle'
  const calls = own.filter(e => e.kind === 'tool' || e.kind === 'file')
  const files = [...new Set(own.filter(e => e.kind === 'file').map(e => e.text))]
  const says = own.filter(e => e.kind === 'say')
  return {
    id,
    title: bee?.title || (id === 'main' ? 'Main session' : shortType(start?.type ?? '')),
    type: id === 'main' ? 'main' : (start?.type ?? ''),
    model: start?.model ?? '',
    status,
    startedAt: own[0]?.at ?? 0,
    endedAt: status === 'working' ? null : (last?.at ?? 0),
    brief: start?.full ?? '',
    answer: status === 'done' || status === 'failed' ? (own.filter(e => e.kind === 'done' || e.kind === 'failed').at(-1)?.full ?? '') : '',
    says: says.filter(e => e.text).at(-1)?.text ?? '',
    done: bee?.done ?? 0,
    total: bee?.total ?? 0,
    note: own.filter(e => e.kind === 'step' && e.text).at(-1)?.text ?? '',
    calls: calls.length,
    errors: calls.filter(e => e.isError).length,
    tokens: says.reduce((n, e) => n + (e.tokens ?? 0), 0),
    files,
    log: own.filter(e => e.kind !== 'start' && (e.kind !== 'say' || e.text)).reverse(),
  }
}
