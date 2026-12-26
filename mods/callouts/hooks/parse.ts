// Finds callout blocks in a reply's markdown. A block is a run of quoted lines whose first
// reads `> [!ACTION] title` (or ASK, INPUT, SECRET, REVIEW, DONE). Everything else stays
// markdown, in order.
import type { Callout, CalloutKind } from '../types'

export type Segment = { kind: 'markdown'; text: string } | { kind: 'callout'; callout: Callout }

const MARKER = /^\s*>\s*\[!(ACTION|ASK|INPUT|SECRET|REVIEW|DONE)\][ \t]*(.*)$/i
const QUOTED = /^\s*>/
const ITEM = /^[-*]\s+(.+)$/

/** The reply split into markdown and callouts. One markdown segment when it holds none. */
export function parseCallouts(text: string): Segment[] {
  const lines = text.split('\n')
  const out: Segment[] = []
  let prose: string[] = []
  const flush = (): void => {
    const md = prose.join('\n').replace(/^\n+|\n+$/g, '')
    if (md.trim()) out.push({ kind: 'markdown', text: md })
    prose = []
  }
  for (let i = 0; i < lines.length; i++) {
    const m = MARKER.exec(lines[i] ?? '')
    if (!m) {
      prose.push(lines[i] ?? '')
      continue
    }
    flush()
    const callout: Callout = { kind: (m[1] ?? 'action').toLowerCase() as CalloutKind, title: (m[2] ?? '').trim(), body: [], options: [] }
    while (i + 1 < lines.length && QUOTED.test(lines[i + 1] ?? '') && !MARKER.test(lines[i + 1] ?? '')) {
      i++
      const line = (lines[i] ?? '').replace(/^\s*>\s?/, '').trimEnd()
      const item = ITEM.exec(line.trim())
      if (callout.kind === 'ask' && item) {
        const { text: option, isRecommended } = readOption(item[1] ?? '')
        if (isRecommended && callout.recommended === undefined) callout.recommended = callout.options.length
        callout.options.push(option)
      }
      else if (line.trim() || callout.body.length) callout.body.push(line)
    }
    while (callout.body.length && !callout.body[callout.body.length - 1]?.trim()) callout.body.pop()
    if (!callout.title && callout.body.length) callout.title = (callout.body.shift() ?? '').trim()
    if (callout.kind === 'secret') {
      const target = secretTarget(callout.title)
      if (target) callout.secret = target
    }
    out.push({ kind: 'callout', callout })
  }
  flush()
  return out
}

const PICK = /\s*\(recommended\)|^\s*★\s*|^\s*\*{0,2}recommended:\*{0,2}\s*/i

/** An option without its `(recommended)` mark, and whether it had one. */
export function readOption(raw: string): { text: string; isRecommended: boolean } {
  const text = raw.replace(PICK, '').trim()
  return PICK.test(raw) && text ? { text, isRecommended: true } : { text: raw.trim(), isRecommended: false }
}

/** Markdown marks dropped: the card draws plain text, where backticks and stars are noise. */
export const plain = (text: string): string => text.replace(/`([^`]*)`/g, '$1').replace(/\*\*([^*]*)\*\*/g, '$1')

const wordsOf = (text: string): Set<string> => new Set(plain(text).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])

/** Whether two callouts ask the same thing in other words. */
export function isSame(a: Callout, b: Callout): boolean {
  if (a.kind !== b.kind) return false
  const x = wordsOf(a.title)
  const y = wordsOf(b.title)
  const both = [...x].filter(w => y.has(w)).length
  return a.title === b.title || both / Math.max(1, x.size + y.size - both) >= 0.6
}

/** `list` with each of `more` that asks something new added at the end. */
export function addNew(list: readonly Callout[], more: readonly Callout[]): Callout[] {
  const out = [...list]
  for (const c of more) if (!out.some(x => isSame(x, c))) out.push(c)
  return out
}

const SECRET_TITLE = /^`?([A-Z][A-Z0-9_]{1,63})`?\s+(?:in|to|into)\s+`?([^\s`]+)`?/

/**
 * The variable and file a SECRET names: `OPENROUTER_API_KEY in apps/web/.env.local`. Only a
 * `.env` file inside the working directory: no absolute path, no `..`, so a reply can never
 * point a key at another file.
 */
export function secretTarget(title: string): { name: string; path: string } | undefined {
  const m = SECRET_TITLE.exec(title.trim())
  if (!m) return undefined
  const path = m[2] ?? ''
  const base = path.split('/').pop() ?? ''
  if (path.startsWith('/') || path.startsWith('~') || path.split('/').includes('..') || !/^\.env(\.[\w.-]+)?$/.test(base)) return undefined
  return { name: m[1] ?? '', path }
}

/** `text` with the line for `name` set to `value`, added at the end when there is none. */
export function upsertEnv(text: string, name: string, value: string): string {
  const line = `${name}=${/[\s#"'\\$`]/.test(value) ? JSON.stringify(value) : value}`
  const lines = text.split('\n')
  const at = lines.findIndex(l => new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=`).test(l))
  if (at >= 0) lines[at] = line
  else {
    if (lines.length && lines[lines.length - 1] === '') lines.pop()
    lines.push(line, '')
  }
  return lines.join('\n')
}

/** The blocks that wait on the person: every ACTION, ASK, INPUT, SECRET and REVIEW. */
export const openOf = (segments: readonly Segment[]): Callout[] =>
  segments.flatMap(s => (s.kind === 'callout' && s.callout.kind !== 'done' ? [s.callout] : []))

/** The message a press sends back for this callout. */
export function answerText(c: Callout, answer?: string): string {
  if (c.kind === 'action') return `Done: ${c.title}`
  return answer ?? ''
}
