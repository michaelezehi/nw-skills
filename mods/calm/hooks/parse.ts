// Pure text work: what a folded reply says of itself, and a plan split into its sections.

/** Markdown marks dropped, for a line drawn as plain text. */
export const plain = (text: string): string =>
  text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]*)\*\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')

/** Rows a reply takes before folding it is worth a click. */
const FOLD_LINES = 5
const FOLD_CHARS = 420

export function isLong(text: string): boolean {
  return text.length > FOLD_CHARS || text.split('\n').filter(l => l.trim()).length > FOLD_LINES
}

/** The reply's first line of prose, plain: the outcome, as our replies lead with it. */
export function headline(text: string): string {
  const line = text.split('\n').find(l => l.trim() && !/^\s*(```|~~~|\||>|[-*_]{3,}\s*$)/.test(l)) ?? text.trim().split('\n')[0] ?? ''
  const clean = plain(line.replace(/^\s*(#{1,6}\s+|[-*•]\s+|\d+[.)]\s+)/, '')).trim()
  const cut = /[.!?](\s|$)/.exec(clean)
  return cut ? clean.slice(0, cut.index + 1) : clean
}

export type PlanItem =
  | { kind: 'step'; n: number; title: string; text: string }
  | { kind: 'point'; text: string }
  | { kind: 'text'; text: string }
export type PlanSection = { heading: string; level: number; items: PlanItem[] }

const HEADING = /^(#{1,6})\s+(.+?)\s*#*$/
const BOLD_LINE = /^\*\*([^*]+?):?\*\*:?$/
const POINT = /^([-*•])\s+(.*)$/
const STEP = /^(\d+)[.)]\s+(.*)$/
const FENCE = /^\s*(```|~~~)/

/** A step's bold lead as its title, the rest as its text. */
export function splitStep(text: string): { title: string; text: string } {
  const m = /^\*\*([^*]+?)[.:]?\*\*[.:]?\s*([\s\S]*)$/.exec(text)
  return m ? { title: (m[1] ?? '').trim(), text: (m[2] ?? '').trim() } : { title: '', text }
}

/** A plan's markdown as sections. Tables, fences and nested lists stay markdown, in their item. */
export function parsePlan(source: string): PlanSection[] {
  const sections: PlanSection[] = [{ heading: '', level: 0, items: [] }]
  let raw: string[] = []
  let into: 'text' | 'step' | 'point' = 'text'
  let n = 0
  let inFence = false
  const flush = (): void => {
    const text = raw.join('\n').replace(/^\n+|\s+$/g, '')
    raw = []
    if (!text.trim()) return
    const items = sections[sections.length - 1]!.items
    if (into === 'step') items.push({ kind: 'step', n, ...splitStep(text) })
    else items.push({ kind: into, text })
  }
  for (const line of source.split('\n')) {
    if (FENCE.test(line)) inFence = !inFence
    else if (!inFence) {
      const head = HEADING.exec(line) ?? null
      const bold = head ? null : BOLD_LINE.exec(line.trim())
      if (head || bold) {
        flush()
        into = 'text'
        sections.push({ heading: plain(head ? (head[2] ?? '') : (bold?.[1] ?? '')).trim(), level: head ? (head[1] ?? '').length : 2, items: [] })
        continue
      }
      const step = STEP.exec(line)
      const point = POINT.exec(line)
      if (step || point) {
        flush()
        into = step ? 'step' : 'point'
        n = Number(step?.[1] ?? 0)
        raw.push((step ?? point)?.[2] ?? '')
        continue
      }
      // A blank line then unindented prose ends the item above it.
      if (into !== 'text' && line.trim() && !/^\s/.test(line) && raw[raw.length - 1]?.trim() === '') {
        flush()
        into = 'text'
      }
    }
    // An item's own indented lines lose the list's indent.
    raw.push(into === 'text' || inFence ? line : line.replace(/^ {1,3}/, ''))
  }
  flush()
  return sections.filter(s => s.heading || s.items.length > 0)
}
