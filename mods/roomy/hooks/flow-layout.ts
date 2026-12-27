// A flowchart laid out on a grid of cells: nodes in layers, every link drawn from its node's
// edge to an arrow on the other's. The rule it keeps is that a line can be followed: two links
// share a stretch only when they leave one node or enter one, and no line touches a box it does
// not belong to. A layout that would break it is thrown away, and the next one tried.
//
// `main` is the way the chart runs and `cross` the way across it, so one set of steps lays out
// both a chart that runs right and one that runs down.
import type { Flow, FlowLink } from './flow-parse'

export type Role = 'start' | 'step' | 'choice' | 'end'
export type FlowBox = { id: string; x: number; y: number; width: number; height: number; lines: string[]; role: Role }
export type FlowLabel = { x: number; y: number; text: string }
/** One cell of line: which sides it joins, and the node its colour comes from. */
export type FlowCell = { x: number; y: number; glyph: string; from: string }
export type FlowPicture = { width: number; height: number; boxes: FlowBox[]; cells: FlowCell[]; labels: FlowLabel[] }

type Item = { key: string; id: string | null; layer: number; main: number; cross: number; mainSize: number; crossSize: number; lines: string[] }
type Hop = { a: Item; b: Item; link: FlowLink; isFirst: boolean; isLast: boolean }

const N = 1, E = 2, S = 4, W = 8
const GLYPHS: Readonly<Record<number, string>> = {
  [N]: '│', [S]: '│', [N | S]: '│', [E]: '─', [W]: '─', [E | W]: '─',
  [N | E]: '╰', [N | W]: '╯', [S | E]: '╭', [S | W]: '╮',
  [N | S | E]: '├', [N | S | W]: '┤', [E | W | S]: '┬', [E | W | N]: '┴', [N | E | S | W]: '┼',
}
const DOTTED: Readonly<Record<string, string>> = { '─': '╌', '│': '╎' }

export function wrapWords(text: string, width: number): string[] {
  const out: string[] = []
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word.length > width) {
      out.push(word.slice(0, width))
      word = word.slice(width)
    }
    const last = out[out.length - 1]
    if (last !== undefined && last.length + 1 + word.length <= width) out[out.length - 1] = `${last} ${word}`
    else out.push(word)
  }
  return out.length ? out : ['']
}

const portOf = (i: Item): number => i.cross + Math.floor(i.crossSize / 2)

export function layoutFlow(flow: Flow, isAcross: boolean, wrap: number): FlowPicture | null {
  const { nodes } = flow
  // A link from a node to itself, or a second one between the same two, says nothing a line can.
  const seen = new Set<string>()
  for (const l of flow.links) {
    const pair = `${l.from}\u0000${l.to}`
    if (l.from === l.to || seen.has(pair)) return null
    seen.add(pair)
  }

  // Links that close a loop are found first and drawn last, round the outside.
  const next = new Map(nodes.map(n => [n.id, flow.links.filter(l => l.from === n.id)]))
  const state = new Map<string, 1 | 2>()
  const back = new Set<FlowLink>()
  const visit = (id: string): void => {
    state.set(id, 1)
    for (const l of next.get(id)!) {
      if (state.get(l.to) === 1) back.add(l)
      else if (!state.has(l.to)) visit(l.to)
    }
    state.set(id, 2)
  }
  const entered = new Set(flow.links.map(l => l.to))
  for (const n of nodes) if (!entered.has(n.id) && !state.has(n.id)) visit(n.id)
  for (const n of nodes) if (!state.has(n.id)) visit(n.id)
  const links = flow.links.filter(l => !back.has(l))

  // A node stands one layer past the furthest that leads to it; one with nothing before it
  // stands just before what it leads to, not far off at the start.
  const layer = new Map(nodes.map(n => [n.id, 0]))
  for (let i = 0; i < nodes.length; i++) for (const l of links) layer.set(l.to, Math.max(layer.get(l.to)!, layer.get(l.from)! + 1))
  for (const n of nodes) {
    const out = links.filter(l => l.from === n.id)
    if (out.length && !links.some(l => l.to === n.id)) layer.set(n.id, Math.min(...out.map(l => layer.get(l.to)!)) - 1)
  }

  const items = new Map<string, Item>()
  const layers: Item[][] = []
  const put = (i: Item): Item => {
    items.set(i.key, i)
    ;(layers[i.layer] ??= []).push(i)
    return i
  }
  for (const n of nodes) {
    // A name such as `createCleanBuffer` is kept whole, and widens its box, unless it is very long.
    const longest = Math.max(...n.text.split(/\s+/).map(w => w.length))
    const lines = wrapWords(n.isChoice ? `◆ ${n.text}` : n.text, Math.max(wrap, Math.min(28, longest)))
    // Down the page a label sits over the box it leads to, so the box is as wide as the label.
    const over = isAcross ? 0 : Math.max(0, ...flow.links.filter(l => l.to === n.id || l.from === n.id).map(l => l.label.length + 4))
    const width = Math.max(over, ...lines.map(l => l.length + 6))
    const height = lines.length + 2
    put({ key: n.id, id: n.id, layer: layer.get(n.id)!, main: 0, cross: 0, mainSize: isAcross ? width : height, crossSize: isAcross ? height : width | 1, lines })
  }
  for (let i = 0; i < layers.length; i++) layers[i] ??= []

  // A link that passes a layer gets a stop in it, so its line has a place of its own there.
  const hops: Hop[] = []
  links.forEach((link, n) => {
    let a = items.get(link.from)!
    const end = items.get(link.to)!
    for (let at = a.layer + 1; at < end.layer; at++) {
      const stop = put({ key: `stop-${n}-${at}`, id: null, layer: at, main: 0, cross: 0, mainSize: 0, crossSize: 1, lines: [] })
      hops.push({ a, b: stop, link, isFirst: a.id !== null, isLast: false })
      a = stop
    }
    hops.push({ a, b: end, link, isFirst: a.id !== null, isLast: true })
  })

  // Order each layer by the middle of what it joins, back and forth, to undo crossings.
  const before = (i: Item): Item[] => hops.filter(h => h.b === i).map(h => h.a)
  const after = (i: Item): Item[] => hops.filter(h => h.a === i).map(h => h.b)
  const looped = new Set([...back].flatMap(l => [l.from, l.to]))
  for (let turn = 0; turn < 8; turn++) {
    const isDown = turn % 2 === 0
    for (const row of isDown ? layers : [...layers].reverse()) {
      const weight = new Map(row.map((i, k) => {
        const near = isDown ? before(i) : after(i)
        // What a loop joins goes last, on the side the loop runs round.
        if (i.id !== null && looped.has(i.id)) return [i, 9]
        return [i, near.length ? near.reduce((s, x) => s + layers[x.layer]!.indexOf(x) / Math.max(1, layers[x.layer]!.length - 1 || 1), 0) / near.length : k / Math.max(1, row.length - 1)]
      }))
      row.sort((x, y) => weight.get(x)! - weight.get(y)!)
    }
  }

  // Place across: each item where its neighbours are, pushed apart evenly both ways.
  const gap = isAcross ? 1 : 3
  const spread = (row: Item[], want: number[]): void => {
    const lo: number[] = []
    row.forEach((i, k) => lo.push(k === 0 ? want[k]! : Math.max(want[k]!, lo[k - 1]! + row[k - 1]!.crossSize + gap)))
    const hi: number[] = []
    for (let k = row.length - 1; k >= 0; k--) hi[k] = k === row.length - 1 ? want[k]! : Math.min(want[k]!, hi[k + 1]! - row[k]!.crossSize - gap)
    row.forEach((i, k) => (i.cross = Math.round((lo[k]! + hi[k]!) / 2)))
    for (let k = 1; k < row.length; k++) row[k]!.cross = Math.max(row[k]!.cross, row[k - 1]!.cross + row[k - 1]!.crossSize + gap)
  }
  for (const row of layers) spread(row, row.map(() => 0))
  for (let turn = 0; turn < 12; turn++) {
    const isDown = turn % 2 === 0
    for (const row of isDown ? layers : [...layers].reverse()) {
      spread(row, row.map(i => {
        const near = isDown ? before(i) : after(i)
        const all = near.length ? near : isDown ? after(i) : before(i)
        if (!all.length) return i.cross
        const ports = all.map(portOf).sort((x, y) => x - y)
        const mid = (ports[Math.floor((ports.length - 1) / 2)]! + ports[Math.ceil((ports.length - 1) / 2)]!) / 2
        return Math.round(mid) - Math.floor(i.crossSize / 2)
      }))
    }
  }

  // Pushing apart can leave a pair a cell or two out of line. Where there is room, one moves
  // back level, and takes with it the run of boxes that is level with it on its other side.
  const canShift = (i: Item, by: number): boolean => {
    const row = layers[i.layer]!
    const k = row.indexOf(i)
    const lo = k === 0 ? -Infinity : row[k - 1]!.cross + row[k - 1]!.crossSize + gap
    const hi = k === row.length - 1 ? Infinity : row[k + 1]!.cross - i.crossSize - gap
    return i.cross + by >= lo && i.cross + by <= hi
  }
  for (let turn = 0; turn < 6; turn++) {
    const isDown = turn % 2 === 0
    const near = isDown ? before : after
    const far = isDown ? after : before
    for (const i of (isDown ? layers : [...layers].reverse()).flat()) {
      if (near(i).length !== 1) continue
      const by = portOf(near(i)[0]!) - portOf(i)
      if (by === 0) continue
      const moved = [i]
      let isFree = true
      for (let last = i; ; ) {
        const level = far(last).filter(f => portOf(f) === portOf(last))
        if (!level.length) break
        if (level.length > 1 || near(level[0]!).length > 1) {
          isFree = false
          break
        }
        moved.push((last = level[0]!))
      }
      if (isFree && moved.every(m => canShift(m, by))) for (const m of moved) m.cross += by
    }
  }

  // Between two layers: a lane for each node that has to turn, then room for the labels.
  type Channel = { lane: Map<Item, number>; count: number; lead: number; room: number }
  const channels: Channel[] = []
  for (let at = 0; at + 1 < layers.length; at++) {
    const here = hops.filter(h => h.a.layer === at)
    const sources = [...new Set(here.map(h => h.a))]
    const turning = sources.filter(s => here.some(h => h.a === s && portOf(h.b) !== portOf(s)))
    const reach = new Map(turning.map(s => {
      const c = [portOf(s), ...here.filter(h => h.a === s).map(h => portOf(h.b))]
      return [s, [Math.min(...c), Math.max(...c)] as const]
    }))
    // `s` must turn off before `t` turns on to the row `s` left by, or the two would read as one line.
    const mustPrecede = (s: Item, t: Item): boolean => here.some(h => h.a === t && portOf(h.b) === portOf(s) && !here.some(g => g.a === s && g.b === h.b))
    const lane = new Map<Item, number>()
    let left = [...turning]
    while (left.length) {
      const free = left.filter(s => !left.some(t => t !== s && mustPrecede(t, s)))
      if (!free.length) return null
      const s = free.sort((x, y) => portOf(x) - portOf(y))[0]!
      const [lo, hi] = reach.get(s)!
      let k = Math.max(0, ...[...lane].filter(([t]) => mustPrecede(t, s)).map(([, n]) => n + 1))
      while ([...lane].some(([t, n]) => n === k && reach.get(t)![0] <= hi && lo <= reach.get(t)![1])) k++
      lane.set(s, k)
      left = left.filter(x => x !== s)
    }
    const count = lane.size ? Math.max(...lane.values()) + 1 : 0
    channels.push({ lane, count, lead: 0, room: 0 })
  }

  // A label goes by its arrow; where several links share that arrow, by the node it leaves.
  const byArrow = (h: Hop): boolean => links.filter(l => l.to === h.link.to).length === 1
  const spots = new Map<FlowLink, 'lead' | 'room'>()
  for (const h of hops) {
    if (!h.link.label) continue
    if (h.isLast && byArrow(h)) spots.set(h.link, 'room')
    else if (h.isFirst && !byArrow(h)) {
      if (links.filter(l => l.from === h.link.from).length > 1) return null
      spots.set(h.link, 'lead')
    }
  }
  for (const h of hops) {
    const c = channels[h.a.layer]!
    const spot = spots.get(h.link)
    const size = isAcross ? h.link.label.length + 4 : 2
    if (spot === 'room' && h.isLast) c.room = Math.max(c.room, size)
    if (spot === 'lead' && h.isFirst) c.lead = Math.max(c.lead, size)
  }

  const pitch = isAcross ? 2 : 1
  const starts: number[] = []
  const sizes = layers.map(row => Math.max(0, ...row.map(i => i.mainSize)))
  let main = 0
  layers.forEach((row, k) => {
    starts.push(main)
    // Boxes of a layer share a depth, so every line starts and ends on one edge.
    for (const i of row) {
      i.main = main
      i.mainSize = sizes[k]!
    }
    const c = channels[k]
    main += sizes[k]! + (c ? c.lead + c.count * pitch + c.room + (isAcross ? 4 : 2) : 0)
  })

  const low = Math.min(...[...items.values()].map(i => i.cross))
  for (const i of items.values()) i.cross -= low
  let crossEnd = Math.max(...[...items.values()].map(i => i.cross + i.crossSize))

  // --- draw the lines, keeping who owns each stretch.
  type Cell = { bits: number; h: FlowLink[]; v: FlowLink[]; from: string; isDotted: boolean; head?: string }
  const grid = new Map<string, Cell>()
  let isClear = true
  const at = (m: number, c: number): Cell => {
    const key = isAcross ? `${m},${c}` : `${c},${m}`
    let cell = grid.get(key)
    if (!cell) grid.set(key, (cell = { bits: 0, h: [], v: [], from: '', isDotted: true }))
    return cell
  }
  const has = (from: string, to: string): boolean => links.some(l => l.from === from && l.to === to)
  // Or when every way to read the shared stretch is a link the chart has.
  const isKin = (a: FlowLink, b: FlowLink): boolean => a.from === b.from || a.to === b.to || (has(a.from, b.to) && has(b.from, a.to))
  /** A straight run of `link`, along the chart or across it. */
  const run = (link: FlowLink, isMain: boolean, fixed: number, a: number, b: number): void => {
    const [lo, hi] = a < b ? [a, b] : [b, a]
    for (let k = lo; k <= hi; k++) {
      const cell = isMain ? at(k, fixed) : at(fixed, k)
      const isFlat = isMain === isAcross
      const own = isFlat ? cell.h : cell.v
      if (own.some(o => !isKin(o, link))) isClear = false
      own.push(link)
      cell.from ||= link.from
      cell.isDotted &&= link.isDotted
      if (k > lo) cell.bits |= isFlat ? W : N
      if (k < hi) cell.bits |= isFlat ? E : S
    }
  }
  const labels: { m: number; c: number; text: string }[] = []
  for (const h of hops) {
    const c = channels[h.a.layer]!
    const from = h.a.id === null ? starts[h.a.layer]! : starts[h.a.layer]! + sizes[h.a.layer]!
    const to = starts[h.b.layer]! + (h.b.id === null ? sizes[h.b.layer]! : -1)
    const p = portOf(h.a)
    const q = portOf(h.b)
    if (p === q) run(h.link, true, p, from, to)
    else {
      const lane = starts[h.a.layer]! + sizes[h.a.layer]! + 1 + c.lead + c.lane.get(h.a)! * pitch - (isAcross ? 0 : 1)
      run(h.link, true, p, from, lane)
      run(h.link, false, lane, p, q)
      run(h.link, true, q, lane, to)
    }
    // The first and last cells also join the box beside them.
    if (h.isFirst) at(from, p).bits |= isAcross ? W : N
    if (h.isLast) at(to, q).bits |= isAcross ? E : S
    if (h.isLast && h.link.hasHead) at(to, q).head = isAcross ? '►' : '▼'
    const spot = spots.get(h.link)
    if (spot === 'room' && h.isLast) labels.push({ m: isAcross ? to - 1 - h.link.label.length - 2 : to - 1, c: q, text: h.link.label })
    if (spot === 'lead' && h.isFirst) labels.push({ m: isAcross ? from + 1 : from, c: p, text: h.link.label })
  }

  // Loops go round the far side, each on a lane of its own, where both ends face it.
  for (const link of back) {
    const a = items.get(link.from)!
    const b = items.get(link.to)!
    const isOutmost = (i: Item): boolean => layers[i.layer]!.indexOf(i) === layers[i.layer]!.length - 1
    if (!isOutmost(a) || !isOutmost(b)) return null
    const lane = crossEnd + (isAcross ? 1 : 2)
    crossEnd = lane + 1
    const ma = a.main + Math.floor(a.mainSize / 2) + (isAcross ? 1 : 0)
    const mb = b.main + Math.floor(b.mainSize / 2) - (isAcross ? 1 : 0)
    if (ma === mb) return null
    run(link, false, ma, a.cross + a.crossSize, lane)
    run(link, true, lane, ma, mb)
    run(link, false, mb, lane, b.cross + b.crossSize)
    for (const [m, i] of [[ma, a], [mb, b]] as const) at(m, i.cross + i.crossSize).bits |= isAcross ? N : W
    if (link.hasHead) at(mb, b.cross + b.crossSize).head = isAcross ? '▲' : '◄'
    if (link.label) {
      if (isAcross && Math.abs(ma - mb) < link.label.length + 4) return null
      const mid = Math.round((ma + mb) / 2)
      labels.push({ m: isAcross ? mid - Math.floor((link.label.length + 2) / 2) : mid, c: lane, text: link.label })
      if (!isAcross) crossEnd = Math.max(crossEnd, lane + Math.ceil((link.label.length + 2) / 2) + 1)
    }
  }
  if (!isClear) return null

  const width = isAcross ? main : crossEnd
  const height = isAcross ? crossEnd : main
  const boxes: FlowBox[] = [...items.values()].filter(i => i.id !== null).map(i => {
    const id = i.id!
    const isStart = !flow.links.some(l => l.to === id)
    const isEnd = !flow.links.some(l => l.from === id)
    const role: Role = nodes.find(n => n.id === id)!.isChoice ? 'choice' : isStart ? 'start' : isEnd ? 'end' : 'step'
    return { id, lines: i.lines, role, ...(isAcross ? { x: i.main, y: i.cross, width: i.mainSize, height: i.crossSize } : { x: i.cross, y: i.main, width: i.crossSize, height: i.mainSize }) }
  })
  const cells: FlowCell[] = []
  for (const [key, cell] of grid) {
    const [x = 0, y = 0] = key.split(',').map(Number)
    if (boxes.some(b => x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height)) return null
    // Two links that only cross are not joined: the flat one passes over.
    const isCrossing = cell.h.length > 0 && cell.v.length > 0 && !cell.h.some(a => cell.v.some(b => isKin(a, b)))
    const glyph = isCrossing ? '─' : (GLYPHS[cell.bits] ?? '─')
    cells.push({ x, y, glyph: cell.head ?? (cell.isDotted ? (DOTTED[glyph] ?? glyph) : glyph), from: isCrossing ? cell.h[0]!.from : cell.from })
  }
  const said: FlowLabel[] = labels.map(l => ({ text: l.text, ...(isAcross ? { x: l.m, y: l.c } : { x: l.c - Math.floor((l.text.length + 2) / 2), y: l.m }) }))
  for (const [k, l] of said.entries()) {
    const end = l.x + l.text.length + 2
    if (l.x < 0 || said.some((o, j) => j !== k && o.y === l.y && l.x < o.x + o.text.length + 2 && o.x < end)) return null
    if (boxes.some(b => l.y >= b.y && l.y < b.y + b.height && l.x < b.x + b.width && b.x < end)) return null
  }
  return { width: Math.max(width, ...said.map(l => l.x + l.text.length + 2)), height, boxes, cells, labels: said }
}

/** The first layout that fits: the chart's own way round, then the other, each with tighter boxes. */
export function fitFlow(flow: Flow, columns: number): FlowPicture | null {
  for (const isAcross of [flow.isAcross, !flow.isAcross]) {
    for (const wrap of [28, 22, 17, 13]) {
      const p = layoutFlow(flow, isAcross, wrap)
      if (p && p.width <= columns) return p
    }
  }
  return null
}
