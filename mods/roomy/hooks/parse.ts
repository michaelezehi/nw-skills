// A reply's markdown split into the blocks that get room between them, and the tables and
// charts among them read into data. Anything unsure stays markdown for the engine to draw.

import { parseFlow } from './flow-parse'
import type { Flow } from './flow-parse'

export type Align = 'left' | 'right' | 'center'
export type Table = { header: string[]; rows: string[][]; align: Align[] }
export type Chart = { title: string; unit: string; bars: { label: string; value: number }[] }
export type Block = { kind: 'markdown'; text: string; isFence: boolean } | { kind: 'table'; table: Table } | { kind: 'chart'; chart: Chart } | { kind: 'code'; lang: string; code: string } | { kind: 'flow'; flow: Flow; source: string }

const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w-]*)/
const DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/
const ITEM = /^([-*+•]|\d+[.)])\s+/
/** A list whose items all fit well inside a line reads better kept together. */
const SHORT_ITEM = 60
/** Past this many blocks the reply is drawn by paragraph alone. */
const MAX_BLOCKS = 40

/** One row's cells: an escaped pipe, or one inside code, is text. */
export function splitCells(line: string): string[] {
  const cells: string[] = []
  let cell = ''
  let inCode = false
  const text = line.trim().replace(/^\|/, '')
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (ch === '\\' && text[i + 1] === '|') {
      cell += '|'
      i++
    } else if (ch === '`') {
      inCode = !inCode
      cell += ch
    } else if (ch === '|' && !(inCode && text.indexOf('`', i) >= 0)) {
      cells.push(cell.trim())
      cell = ''
    } else cell += ch
  }
  if (cell.trim() || !/\|\s*$/.test(text)) cells.push(cell.trim())
  return cells
}

const NUMBER = /^[~≈+\-−$£€]*\s?\d[\d,. ]*\s?(%|ms|s|m|h|k|m|b|kb|mb|gb|x|px)?$/i
export const isNumber = (cell: string): boolean => NUMBER.test(plain(cell).trim())

function readTable(lines: string[]): Table | null {
  const header = splitCells(lines[0] ?? '')
  const marks = splitCells(lines[1] ?? '')
  if (header.length < 2 || marks.length !== header.length) return null
  const rows = lines.slice(2).map(l => {
    const cells = splitCells(l)
    return header.map((_, i) => (i === header.length - 1 ? cells.slice(i).join(' | ') : (cells[i] ?? '')))
  })
  if (rows.length === 0) return null
  const align = marks.map((m, i): Align => {
    if (/^:-+:$/.test(m)) return 'center'
    if (/^-+:$/.test(m)) return 'right'
    const filled = rows.map(r => r[i] ?? '').filter(c => c.trim())
    // A column of numbers lines up on the right unless the reply says otherwise.
    return i > 0 && !m.startsWith(':') && filled.length > 0 && filled.every(isNumber) ? 'right' : 'left'
  })
  return { header, rows, align }
}

const list = (text: string): string[] => (text.match(/\s*"[^"]*"\s*|[^,]+/g) ?? []).map(s => s.trim().replace(/^"|"$/g, '')).filter(Boolean)

/** A Mermaid pie, or an xychart of one row of bars; null for anything with more in it. */
export function readChart(code: string): Chart | null {
  const lines = code.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('%%'))
  const first = lines[0] ?? ''
  if (/^pie\b/.test(first)) {
    const titled = [first.replace(/^pie\b\s*(showData)?\s*/, ''), ...lines.slice(1)].find(l => /^title\s+/.test(l))
    const bars: Chart['bars'] = []
    for (const l of lines.slice(1)) {
      const m = /^"([^"]+)"\s*:\s*(\d+(?:\.\d+)?)$/.exec(l)
      if (m) bars.push({ label: m[1]!, value: Number(m[2]) })
      else if (!/^(title\s|showData$)/.test(l)) return null
    }
    return bars.length > 0 ? { title: titled?.replace(/^title\s+/, '') ?? '', unit: 'share', bars } : null
  }
  if (!/^xychart(-beta)?\b/.test(first)) return null
  let title = ''
  let labels: string[] = []
  let unit = ''
  let values: number[] | null = null
  for (const l of lines.slice(1)) {
    const bar = /^bar\s+(?:"[^"]*"\s*)?\[(.*)\]$/.exec(l)
    const x = /^x-axis\s+(?:"[^"]*"\s*|[^["\s]+\s+)?\[(.*)\]$/.exec(l)
    const y = /^y-axis\s+(?:"([^"]*)"|([^\d\s]\S*))?/.exec(l)
    if (/^title\s/.test(l)) title = l.replace(/^title\s+/, '').replace(/^"|"$/g, '')
    else if (bar) {
      if (values !== null) return null
      values = list(bar[1] ?? '').map(Number)
    } else if (x) labels = list(x[1] ?? '')
    else if (y) unit = y[1] ?? y[2] ?? ''
    else return null
  }
  if (values === null || values.length === 0 || values.length !== labels.length || values.some(v => !Number.isFinite(v) || v < 0)) return null
  return { title, unit, bars: values.map((value, i) => ({ label: labels[i]!, value })) }
}

/** `text` as blocks, in order; every word of it is in one of them. */
export function parseBlocks(text: string): Block[] {
  const lines = text.replace(/\r/g, '').split('\n')
  const out: Block[] = []
  let prose: string[] = []
  let hasGap = false
  const push = (part: string[], isFence = false): void => {
    const md = part.join('\n').replace(/^\n+|\s+$/g, '')
    if (md.trim()) out.push({ kind: 'markdown', text: md, isFence })
  }
  const flush = (): void => {
    push(prose)
    prose = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const fence = FENCE.exec(line)
    if (fence) {
      const mark = fence[2]!
      let end = i + 1
      while (end < lines.length && !(lines[end]!.trim().startsWith(mark) && /^[`~]+$/.test(lines[end]!.trim()))) end++
      const whole = lines.slice(i, end + 1)
      // One inside a list item belongs to the item.
      if (fence[1]) prose.push(...whole)
      else {
        flush()
        const chart = fence[3] === 'mermaid' && end < lines.length ? readChart(whole.slice(1, -1).join('\n')) : null
        const flow = fence[3] === 'mermaid' && !chart && end < lines.length ? parseFlow(whole.slice(1, -1).join('\n')) : null
        if (chart) out.push({ kind: 'chart', chart })
        else if (flow) out.push({ kind: 'flow', flow, source: whole.join('\n') })
        // Mermaid beyond a simple chart, and a fence still open, are the engine's to draw.
        else if (fence[3] !== 'mermaid' && end < lines.length && whole.length > 2) out.push({ kind: 'code', lang: (fence[3] ?? '').toLowerCase(), code: whole.slice(1, -1).join('\n') })
        else push(whole, true)
      }
      i = end
      hasGap = false
      continue
    }
    if (line.includes('|') && DIVIDER.test(lines[i + 1] ?? '') && (lines[i + 1] ?? '').includes('|')) {
      let end = i + 2
      while (end < lines.length && lines[end]!.trim() && lines[end]!.includes('|')) end++
      const table = readTable(lines.slice(i, end))
      if (table) {
        flush()
        out.push({ kind: 'table', table })
        i = end - 1
        hasGap = false
        continue
      }
    }
    if (!line.trim()) {
      hasGap = true
      prose.push(line)
      continue
    }
    // An indented line goes with what stands above it, blank row or not.
    if (hasGap && !/^\s/.test(line)) flush()
    hasGap = false
    prose.push(line)
  }
  flush()
  const loose = out.flatMap(b => (b.kind === 'markdown' && !b.isFence ? splitList(b.text) : [b]))
  return loose.length <= MAX_BLOCKS ? loose : out
}

/** A list of long items as a block each; a short one, or prose, whole. */
function splitList(text: string): Block[] {
  const parts: string[][] = []
  for (const line of text.split('\n')) {
    const startsItem = ITEM.test(line)
    // Prose straight under an item with no indent is the item's own (a lazy line).
    if (startsItem || parts.length === 0) parts.push([line])
    else parts[parts.length - 1]!.push(line)
  }
  const items = parts.filter(p => ITEM.test(p[0]!))
  const isLong = items.some(p => p.join(' ').length > SHORT_ITEM)
  const md = (t: string): Block => ({ kind: 'markdown', text: t, isFence: false })
  return items.length > 1 && isLong ? parts.map(p => md(p.join('\n').trimEnd())) : [md(text)]
}

export type Span = { text: string; kind: 'plain' | 'bold' | 'code' | 'link'; href?: string }

const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:[^)\s]+|file:[^)\s]+)\)/g

/** A cell's inline markdown as spans. */
export function spansOf(cell: string): Span[] {
  const text = cell.replace(/<br\s*\/?>/gi, '\n')
  const out: Span[] = []
  let at = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index), kind: 'plain' })
    if (m[1] !== undefined) out.push({ text: m[1], kind: 'code' })
    else if (m[2] !== undefined) out.push({ text: m[2].replace(/`/g, ''), kind: 'bold' })
    else out.push({ text: m[3]!, kind: 'link', href: m[4]! })
    at = m.index + m[0].length
  }
  if (at < text.length) out.push({ text: text.slice(at), kind: 'plain' })
  return out
}

export const plain = (cell: string): string => spansOf(cell).map(s => s.text).join('')

const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\u{1f300}-\u{1faff}✅❌]/u
export const widthOf = (text: string): number => [...text].reduce((n, ch) => n + (WIDE.test(ch) ? 2 : 1), 0)

const MIN_COLUMN = 10

/**
 * The columns' widths within `room` cells of text, or null when they cannot all be read there.
 * Columns that fit keep their natural width; the wide ones share what is left.
 */
export function fitColumns(table: Table, room: number): number[] | null {
  const natural = table.header.map((h, i) => Math.max(3, ...[h, ...table.rows.map(r => r[i] ?? '')].map(c => Math.max(...plain(c).split('\n').map(widthOf)))))
  if (natural.reduce((a, b) => a + b, 0) <= room) return natural
  const widths = natural.map(() => 0)
  let left = room
  let open = natural.map((_, i) => i)
  for (;;) {
    const share = Math.floor(left / open.length)
    const fits = open.filter(i => natural[i]! <= share)
    if (fits.length === 0) {
      if (share < MIN_COLUMN) return null
      for (const i of open) widths[i] = share
      return widths
    }
    for (const i of fits) {
      widths[i] = natural[i]!
      left -= natural[i]!
    }
    open = open.filter(i => !fits.includes(i))
    if (open.length === 0) return widths
  }
}
