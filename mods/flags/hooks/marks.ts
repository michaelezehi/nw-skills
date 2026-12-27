// The person's messages as checkpoints: their order, the next one along, and what a folded one says.
import type { Mark } from '../types'

const MOST = 300

/** `marks` with `mark` added at the end, or its text brought up to date. */
export function withMark(marks: readonly Mark[], mark: Mark): Mark[] {
  if (marks.some(m => m.id === mark.id)) return marks.map(m => (m.id === mark.id ? mark : m))
  return [...marks, mark].slice(-MOST)
}

/** `marks` in the order of `ids`, the chat's own; one the chat does not list keeps its place at the end. */
export function inOrder(marks: readonly Mark[], ids: readonly string[]): Mark[] {
  const at = new Map(ids.map((id, i) => [id, i]))
  return marks
    .map((m, i) => ({ m, n: at.get(m.id) ?? ids.length + i }))
    .sort((a, b) => a.n - b.n)
    .map(x => x.m)
}

/**
 * `marks` with one for each message. A message is first drawn under a passing id, then under
 * the one the chat stores: the passing one goes once the stored one is here, or, where the
 * chat lists neither, once the same words follow straight after it.
 */
export function settle(marks: readonly Mark[], ids: readonly string[]): Mark[] {
  const stored = new Set(ids)
  return marks.filter((m, i) => {
    if (stored.has(m.id)) return true
    if (marks.some(o => stored.has(o.id) && o.text === m.text)) return false
    const next = marks[i + 1]
    return !(next && next.text === m.text)
  })
}

/** Where an arrow goes from `at`: up from the foot is the newest, down past the newest is the foot (null). */
export function step(marks: readonly Mark[], at: string, by: -1 | 1): Mark | null {
  const i = marks.findIndex(m => m.id === at)
  if (i < 0) return by < 0 ? (marks.at(-1) ?? null) : null
  return marks[by < 0 ? Math.max(0, i - 1) : i + 1] ?? null
}

/** Lines a message may take before it folds, and what stays when it does. */
const LONG_LINES = 4
const LONG_CHARS = 320
const KEEP = 2

/** An image's marker, and the wrapper round pasted text, are not the person's words. */
const words = (text: string): string[] =>
  text
    .replace(/<\/?pasted_content[^>]*>/g, '')
    .replace(/\[Image #\d+\]/g, '')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)

/** A long message as its first lines and the count of what is hidden; null when it is short enough. */
export function foldOf(text: string): { head: string[]; hidden: string } | null {
  const lines = words(text)
  if (lines.length <= LONG_LINES && lines.join(' ').length <= LONG_CHARS) return null
  if (lines.length > KEEP) return { head: lines.slice(0, KEEP), hidden: `${lines.length - KEEP} more ${lines.length - KEEP === 1 ? 'line' : 'lines'}` }
  return { head: lines, hidden: 'the rest' }
}

/** One line that names a message in the strip and the list. */
export const titleOf = (text: string): string => words(text).join(' ') || (/\[Image #/.test(text) ? 'A picture' : 'Your message')
