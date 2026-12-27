// A flowchart drawn as text: filled boxes with black words, and lines in the colour of the box
// they leave, so one can be followed where two meet.
import type { Elements } from 'claude-code'

import { wrapWords } from './flow-layout'
import type { FlowPicture } from './flow-layout'
import type { Flow } from './flow-parse'
import { DASH, FG, INK, ROLES } from './theme'
import type { Theme } from './theme'

type Ui = Elements['terminal']
type Cell = { ch: string; fg: string; bg?: string; isBold?: boolean }
const LABEL = '#d0d0d0'

export function flowBlock(ui: Ui, t: Theme, flow: Flow, p: FlowPicture, key: string): JSX.Element {
  const { Box, Text } = ui
  const rows: (Cell | null)[][] = Array.from({ length: p.height }, () => Array<Cell | null>(p.width).fill(null))
  const put = (x: number, y: number, c: Cell): void => {
    if (rows[y] && x >= 0 && x < p.width) rows[y]![x] = c
  }
  const hue = new Map(flow.nodes.map((n, i) => [n.id, t.series[i % t.series.length]!]))
  for (const c of p.cells) put(c.x, c.y, { ch: c.glyph, fg: hue.get(c.from) ?? FG })
  for (const b of p.boxes) {
    const fill = ROLES[b.role]
    // Half a row of fill above and below the words.
    for (let x = 0; x < b.width; x++) {
      put(b.x + x, b.y, { ch: '▄', fg: fill })
      put(b.x + x, b.y + b.height - 1, { ch: '▀', fg: fill })
      for (let y = 1; y < b.height - 1; y++) put(b.x + x, b.y + y, { ch: ' ', fg: INK, bg: fill })
    }
    const top = b.y + 1 + Math.floor((b.height - 2 - b.lines.length) / 2)
    b.lines.forEach((line, i) => [...line].forEach((ch, k) => put(b.x + Math.floor((b.width - line.length) / 2) + k, top + i, { ch, fg: INK, bg: fill, isBold: true })))
  }
  for (const l of p.labels) [...` ${l.text} `].forEach((ch, k) => put(l.x + k, l.y, { ch, fg: INK, bg: LABEL }))

  return (
    <Box key={key} flexDirection="column">
      {rows.map((row, y) => {
        const spans: Cell[] = []
        for (const c of row) {
          const now = c ?? { ch: ' ', fg: FG }
          const last = spans[spans.length - 1]
          if (last && last.fg === now.fg && last.bg === now.bg && last.isBold === now.isBold) last.ch += now.ch
          else spans.push({ ...now })
        }
        return (
          <Text key={`${key}-${y}`} wrap="truncate">
            {spans.map((s, i) => (
              <Text key={`${key}-${y}-${i}`} color={s.fg} {...(s.bg ? { backgroundColor: s.bg } : {})} bold={s.isBold === true}>
                {s.ch}
              </Text>
            ))}
          </Text>
        )
      })}
    </Box>
  )
}

/** A chart too wide or too knotted to draw with lines that can be followed: each step, and where it goes. */
export function flowList(ui: Ui, flow: Flow, columns: number, key: string): JSX.Element {
  const { Box, Text } = ui
  const name = new Map(flow.nodes.map(n => [n.id, n.text]))
  const from = flow.nodes.filter(n => flow.links.some(l => l.from === n.id))
  const alone = flow.nodes.filter(n => !flow.links.some(l => l.from === n.id || l.to === n.id))
  return (
    <Box key={key} flexDirection="column">
      {[...from, ...alone].map((n, i) => (
        <Box key={`${key}-${n.id}`} flexDirection="column">
          {i > 0 && (
            <Text color={DASH} wrap="truncate">
              {'╌ '.repeat(Math.floor(Math.min(columns, 120) / 2))}
            </Text>
          )}
          <Text color={INK} backgroundColor={n.isChoice ? ROLES.choice : ROLES.step} bold>
            {` ${n.isChoice ? '◆ ' : ''}${n.text} `}
          </Text>
          {flow.links.filter(l => l.from === n.id).map((l, k) => (
            <Text key={`${key}-${n.id}-${k}`} color={FG}>
              {'  ╰► '}
              {l.label && (
                <Text color={INK} backgroundColor={LABEL}>
                  {` ${l.label} `}
                </Text>
              )}
              {l.label ? ' ' : ''}
              {wrapWords(name.get(l.to) ?? l.to, 400).join(' ')}
            </Text>
          ))}
        </Box>
      ))}
    </Box>
  )
}
