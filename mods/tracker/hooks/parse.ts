// Reads a ```tracker fence into a header, a metric line and numbered steps.
//
//   ● Avatar Polish · 24 Colours & Ink Text        3 / 3 done · 100%
//   ████████████████████████
//   Live on example.com · sha deb5ce4 · 2m 8s
//
//   ● 1. Expand to 24 colours with app ink text    [24 tones ✓]
//   ◐ 2. Run tests, lint & typecheck               [running · subagent]
//        One detail line, indented under its step.
//
// The bar line is optional and ignored: the mod draws its own from the count. A header or
// step splits its right side off at `[...]`, at ` | `, or at a run of two or more spaces.
import type { Status, Step, Tracker } from '../types'

const DOTS: Record<string, Status> = { '●': 'done', '◐': 'active', '○': 'queued' }
const HEAD = /^\s*([●◐○])?\s*(.+)$/
// The dot after a step's number is often left out.
const STEP = /^\s*([●◐○])\s*(\d+)[.)]?\s+(.+)$/
const BAR = /^\s*[█░▓▒■□\s]+$/
const COUNT = /(\d+)\s*\/\s*(\d+)\s*done(?:\s*·\s*(\d+)\s*%)?/i

/** `text` split into what sits left and the badge right of it. */
export function splitRight(text: string): { left: string; right: string } {
  const t = text.trim()
  const bracket = t.match(/^(.*?)\s*\[([^\]]*)\]\s*$/)
  if (bracket) return { left: bracket[1]!.trim(), right: bracket[2]!.trim() }
  const pipe = t.lastIndexOf(' | ')
  if (pipe > 0) return { left: t.slice(0, pipe).trim(), right: t.slice(pipe + 3).trim() }
  const gap = t.match(/^(.*\S)\s{2,}(\S.*)$/)
  if (gap) return { left: gap[1]!.trim(), right: gap[2]!.trim() }
  return { left: t, right: '' }
}

const unbold = (s: string): string => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1')

/** The tracker in `source`, or null when its first line is no header. */
export function parseTracker(source: string): Tracker | null {
  const lines = source.replace(/\r/g, '').split('\n')
  let at = 0
  while (at < lines.length && !lines[at]!.trim()) at++
  const first = lines[at]
  if (first === undefined || STEP.test(first)) return null
  const head = first.match(HEAD)
  if (!head) return null
  const { left, right } = splitRight(head[2]!)
  const tracker: Tracker = { status: DOTS[head[1] ?? ''] ?? 'active', title: unbold(left), count: right, metrics: '', steps: [] }
  at++

  for (; at < lines.length; at++) {
    const line = lines[at]!
    if (!line.trim() || BAR.test(line)) continue
    const step = line.match(STEP)
    if (step) {
      const parts = splitRight(step[3]!)
      tracker.steps.push({ status: DOTS[step[1]!]!, n: Number(step[2]), title: unbold(parts.left), badge: parts.right, detail: [] })
      continue
    }
    const last = tracker.steps.at(-1)
    if (last) last.detail.push(unbold(line.trim()))
    else if (!tracker.metrics) tracker.metrics = unbold(line.trim())
  }
  return tracker.steps.length > 0 ? tracker : null
}

/** The source of the last closed tracker fence in a reply, or null when it holds none. */
export function lastFence(text: string): string | null {
  const all = [...text.replace(/\r/g, '').matchAll(/^```tracker[^\n]*\n([\s\S]*?)^```\s*$/gm)]
  return all.at(-1)?.[1]?.trim() ?? null
}

export type Part = { kind: 'markdown'; text: string } | { kind: 'tracker'; tracker: Tracker; source: string }

/** A reply as its tracker cards and the markdown around them; a fence that reads as none stays text. */
export function splitFences(text: string): Part[] {
  const out: Part[] = []
  const clean = text.replace(/\r/g, '')
  let at = 0
  const prose = (part: string): void => {
    const md = part.replace(/^\n+|\s+$/g, '')
    if (md) out.push({ kind: 'markdown', text: md })
  }
  for (const m of clean.matchAll(/^```tracker[^\n]*\n([\s\S]*?)^```[ \t]*$/gm)) {
    const source = (m[1] ?? '').trim()
    const tracker = parseTracker(source)
    if (!tracker) continue
    prose(clean.slice(at, m.index))
    out.push({ kind: 'tracker', tracker, source })
    at = m.index + m[0].length
  }
  prose(clean.slice(at))
  return out
}

/** What a badge asks for: a stop reads red, something waiting on a person yellow. */
export function badgeTone(badge: string): 'bad' | 'wait' | 'none' {
  if (/\b(blocked|fail(ed|s)?|error|broken)\b/i.test(badge) && !/\b0 (fail|err)/i.test(badge)) return 'bad'
  return /\bneeds (you|review|input)\b/i.test(badge) ? 'wait' : 'none'
}

/** Done and total from the header's `X / N done`, or counted from the steps. */
export function progressOf(t: Tracker): { done: number; total: number; percent: number } {
  const m = t.count.match(COUNT)
  const done = m ? Number(m[1]) : t.steps.filter(s => s.status === 'done').length
  const total = m ? Number(m[2]) : t.steps.length
  const percent = m?.[3] !== undefined ? Number(m[3]) : total > 0 ? Math.round((done / total) * 100) : 0
  return { done, total, percent: Math.max(0, Math.min(100, percent)) }
}

/** The step that starts open: the active one, else the last done step with a detail. */
export function openByDefault(steps: Step[]): number {
  const active = steps.findIndex(s => s.status === 'active' && s.detail.length > 0)
  if (active >= 0) return active
  for (let i = steps.length - 1; i >= 0; i--) if (steps[i]!.status === 'done' && steps[i]!.detail.length > 0) return i
  return -1
}

/** `#rrggbb` between `stops` at `t` in 0..1. */
export function gradient(stops: string[], t: number): string {
  const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(x))
  const a = rgb(stops[i]!)
  const b = rgb(stops[i + 1]!)
  const f = x - i
  return `#${a.map((v, k) => Math.round(v + (b[k]! - v) * f).toString(16).padStart(2, '0')).join('')}`
}

export type { Status }
