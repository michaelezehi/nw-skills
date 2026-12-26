// Reads and redraws trees another mod drew. A tree is plain data by the time it gets here; a
// Button keeps its `press`, so it still runs its own mod's handler.
import type { RenderElement, RenderNode } from 'claude-code'

export type Look = 'round' | 'pill' | 'flat'

const MINT = '#5fd7af'
const LINE = '#585858'
const QUIET = '#3a3a3a'
const INK = '#000000'
const FG = '#eeeeee'

type Loose = { type: string; props?: Record<string, unknown>; children?: RenderNode[]; press?: unknown }

const el = (type: string, props: Record<string, unknown>, children: RenderNode[]): RenderElement => ({ type, props, children }) as unknown as RenderElement

/** Every string a tree draws, joined. */
export function textOf(node: RenderNode): string {
  if (typeof node === 'string') return node
  const { props, children } = node as unknown as Loose
  const own = [props?.label, props?.text].filter((x): x is string => typeof x === 'string')
  return [...own, ...(children ?? []).map(textOf)].join(' ')
}

/** The face of one button: a filled one for the main action, a quiet one for the rest. */
function face(key: string, label: string, isMain: boolean, look: Look): RenderNode[] {
  const ink = isMain ? INK : FG
  if (look === 'round') {
    const box = { key: `${key}-box`, borderStyle: 'round', borderColor: isMain ? MINT : LINE, paddingX: 2, ...(isMain ? { backgroundColor: MINT } : {}) }
    return [el('Box', box, [el('Text', { color: ink, bold: isMain }, [label])])]
  }
  const fill = isMain ? MINT : QUIET
  const body = el('Text', { color: ink, backgroundColor: fill, bold: isMain }, [look === 'pill' ? label : ` ${label} `])
  return look === 'pill' ? [el('Text', { color: fill }, ['\ue0b6']), body, el('Text', { color: fill }, ['\ue0b4'])] : [body]
}

/** `node` with each bracketed `[ label ]` button drawn in `look`. Plain ones stay as they are. */
export function roundButtons(node: RenderNode, look: Look): RenderNode {
  if (typeof node === 'string') return node
  const n = node as unknown as Loose
  if (n.type === 'Button') {
    const label = n.props?.label
    if (n.props?.plain || n.children?.length || typeof label !== 'string') return node
    const props = { ...n.props, ...(look === 'round' ? {} : { plain: true }) }
    return { ...n, props, children: face(String(n.props?.key ?? label), label, n.props?.variant === 'primary', look) } as unknown as RenderNode
  }
  if (!n.children) return node
  return { ...n, children: n.children.map(c => roundButtons(c, look)) } as unknown as RenderNode
}

/** `node` with each Markdown element under it replaced by what `draw` returns for it. */
export function mapMarkdown(node: RenderNode, draw: (text: string, node: RenderElement) => RenderNode): RenderNode {
  if (typeof node === 'string') return node
  const n = node as unknown as Loose
  if (n.type === 'Markdown' && typeof n.props?.text === 'string') return draw(n.props.text, node)
  if (!n.children) return node
  return { ...n, children: n.children.map(c => mapMarkdown(c, draw)) } as unknown as RenderNode
}
