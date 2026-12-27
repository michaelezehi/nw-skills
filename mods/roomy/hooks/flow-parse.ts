// A Mermaid flowchart read into nodes and links. Null for what this does not draw (subgraphs,
// for one), which goes to the mod beneath.

export type FlowNode = { id: string; text: string; isChoice: boolean }
export type FlowLink = { from: string; to: string; label: string; isDotted: boolean; hasHead: boolean }
export type Flow = { isAcross: boolean; nodes: FlowNode[]; links: FlowLink[] }

const HEAD = /^(?:flowchart|graph)(?:-elk)?\s+(TB|TD|BT|LR|RL)\s*;?\s*(.*)$/i
/** Lines that only style: what they name is drawn in our own colours. */
const STYLING = /^(classDef|class|style|linkStyle|click|accTitle|accDescr|title)\b/
const SHAPES: readonly [string, string][] = [
  ['([', '])'], ['[[', ']]'], ['[(', ')]'], ['(((', ')))'], ['((', '))'], ['{{', '}}'], ['[/', '/]'], ['[/', '\\]'], ['[\\', '\\]'], ['[\\', '/]'],
  ['[', ']'], ['(', ')'], ['{', '}'], ['>', ']'],
]
const LINK = /^\s*(<)?(?:(-\.+-?|={2,}|-{2,})(?:\s*([^\s|>=.-][^|]*?)\s*(\.+->|\.+-|={2,}>|={3,}|-{2,}>|-{3,}|-{2,}[ox](?=\s)))|(-\.+->|-\.+-|={2,}>|={3,}|-{2,}>|-{3,}|-{2,}[ox](?=\s)))\s*(?:\|([^|]*)\|)?\s*/

const clean = (text: string): string =>
  text
    .trim()
    .replace(/^"([\s\S]*)"$/, '$1')
    .replace(/^`([\s\S]*)`$/, '$1')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\*\*|`/g, '')
    .replace(/#quot;/g, '"')
    .replace(/#amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

export function parseFlow(code: string): Flow | null {
  const lines = code.replace(/\r/g, '').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('%%'))
  const head = HEAD.exec(lines[0] ?? '')
  if (!head) return null
  const nodes = new Map<string, FlowNode>()
  const links: FlowLink[] = []

  /** One node from the front of `s`; its shape, when it has one, names it. */
  const node = (s: string): { id: string; rest: string } | null => {
    const m = /^\s*([\p{L}\p{N}_]+(?:[-.][\p{L}\p{N}_]+)*)/u.exec(s)
    if (!m) return null
    const id = m[1]!
    let rest = s.slice(m[0].length)
    const known = nodes.get(id) ?? { id, text: id, isChoice: false }
    const shape = SHAPES.find(([open, close]) => rest.startsWith(open) && closing(rest, open, close) >= 0)
    if (shape) {
      const end = closing(rest, shape[0], shape[1])
      known.text = clean(rest.slice(shape[0].length, end)) || id
      known.isChoice = shape[0] === '{'
      rest = rest.slice(end + shape[1].length)
    } else if (/^[[({>]/.test(rest)) return null
    nodes.set(id, known)
    return { id, rest: rest.replace(/^:::[\w-]+/, '') }
  }
  /** `a & b & c`. */
  const group = (s: string): { ids: string[]; rest: string } | null => {
    const ids: string[] = []
    for (;;) {
      const n = node(s)
      if (!n) return null
      ids.push(n.id)
      s = n.rest
      if (!/^\s*&/.test(s)) return { ids, rest: s }
      s = s.replace(/^\s*&/, '')
    }
  }

  const body = [head[2] ?? '', ...lines.slice(1)].flatMap(l => splitOutside(l, ';')).map(l => l.trim()).filter(Boolean)
  for (const line of body) {
    if (STYLING.test(line)) continue
    if (/^(subgraph|end|direction)\b/.test(line)) return null
    let left = group(line)
    if (!left) return null
    while (left.rest.trim()) {
      const m = LINK.exec(left.rest)
      if (!m || m[0] === '') return null
      const right = group(left.rest.slice(m[0].length))
      if (!right) return null
      const tail = m[4] ?? m[5] ?? ''
      const label = clean(m[6] ?? m[3] ?? '')
      for (const a of left.ids) for (const b of right.ids) links.push({ from: a, to: b, label, isDotted: (m[2] ?? tail).startsWith('-.'), hasHead: tail.endsWith('>') })
      left = right
    }
  }
  if (nodes.size === 0) return null
  const dir = head[1]!.toUpperCase()
  // Drawn the way it is read here: a chart that runs right to left or upwards keeps its links.
  return { isAcross: dir === 'LR' || dir === 'RL', nodes: [...nodes.values()], links }
}

/** Where `close` ends what `open` began, quotes skipped; -1 when nothing does. */
function closing(s: string, open: string, close: string): number {
  let inQuote = false
  for (let i = open.length; i < s.length; i++) {
    if (s[i] === '"') inQuote = !inQuote
    else if (!inQuote && s.startsWith(close, i)) return i
  }
  return -1
}

function splitOutside(s: string, mark: string): string[] {
  const out = ['']
  let inQuote = false
  let depth = 0
  for (const ch of s) {
    if (ch === '"') inQuote = !inQuote
    else if ('[({'.includes(ch)) depth++
    else if ('])}'.includes(ch)) depth--
    if (ch === mark && !inQuote && depth <= 0) out.push('')
    else out[out.length - 1] += ch
  }
  return out
}
