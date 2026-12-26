// The Plan pane, laid out to be read: the title on its own, each section under a coloured
// heading that folds it, a blank row between items, and steps as numbered chips with their
// name on a line of its own. Text stays markdown, so code and links keep their look.
import type { Elements, RenderElement, RenderNode } from 'claude-code'

import { parsePlan } from './parse'
import type { PlanItem } from './parse'

type Table = Elements['terminal'] | Elements['desktop'] | Elements['vscode'] | Elements['mobile']

const INK = '#000000'
const FG = '#ffffff'
const MUTED = '#8a8a8a'
const CYCLE = ['#5fd7ff', '#af87ff', '#5fd7af', '#ffd75f']

/** A section's colour: what it is about when the heading says, else its place. */
export function toneOf(heading: string, at: number): string {
  if (/\b(why|fail|problem|risk|bug|wrong)/i.test(heading)) return '#ff8787'
  if (/\b(step|phase|build|implementation|approach)/i.test(heading)) return '#af87ff'
  if (/\b(proof|test|verif|check|done when|acceptance)/i.test(heading)) return '#5fd7af'
  if (/\b(good to know|note|caveat|open|question|out of scope)/i.test(heading)) return '#ffd75f'
  if (/\b(what|goal|outcome|result|summary)/i.test(heading)) return '#5fd7ff'
  return CYCLE[at % CYCLE.length]!
}

export type PlanInput = {
  ui: Table
  text: string
  /** The element being replaced, whose key and link presses its pieces keep. */
  source: RenderElement
  /** Names this drawing's keys; one plan may arrive as several elements. */
  id: string
  folded: readonly string[]
  toggle: (heading: string) => void
}

export function planBody(p: PlanInput): RenderNode {
  const { Box, Text, Button } = p.ui
  const from = p.source as unknown as { props: Record<string, unknown> }
  let piece = 0
  const md = (text: string): JSX.Element =>
    ({ ...from, props: { ...from.props, key: `${String(from.props.key ?? 'plan')}-${p.id}-${piece++}`, text } }) as unknown as JSX.Element

  const item = (it: PlanItem, key: string, tone: string): JSX.Element => {
    if (it.kind === 'text') return <Box key={key}>{md(it.text)}</Box>
    if (it.kind === 'point')
      return (
        <Box key={key} flexDirection="row" gap={1}>
          <Box flexShrink={0}>
            <Text color={tone}>•</Text>
          </Box>
          <Box flexGrow={1} flexShrink={1}>
            {md(it.text)}
          </Box>
        </Box>
      )
    return (
      <Box key={key} flexDirection="row" gap={1}>
        <Box flexShrink={0} width={4}>
          <Text color={INK} backgroundColor={tone} bold>
            {` ${it.n} `}
          </Text>
        </Box>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          {it.title && (
            <Text color={FG} bold>
              {it.title}
            </Text>
          )}
          {it.text && md(it.text)}
        </Box>
      </Box>
    )
  }

  const sections = parsePlan(p.text)
  return (
    <Box key={`plan-${p.id}`} flexDirection="column" rowGap={1} paddingX={1}>
      {sections.map((s, i) => {
        const key = `plan-${p.id}-${i}`
        const tone = toneOf(s.heading, i)
        const isFolded = s.heading !== '' && p.folded.includes(s.heading)
        const body = s.items.map((it, j) => item(it, `${key}-${j}`, tone))
        if (s.level === 1)
          return (
            <Box key={key} flexDirection="column" rowGap={1}>
              <Box borderStyle="round" borderColor={tone} paddingX={2}>
                <Text color={FG} bold>
                  {s.heading}
                </Text>
              </Box>
              {body}
            </Box>
          )
        return (
          <Box key={key} flexDirection="column" rowGap={1} marginTop={i === 0 ? 0 : 1}>
            {s.heading && (
              <Button key={`${key}-fold`} label={s.heading} plain onPress={() => p.toggle(s.heading)}>
                <Text color={tone} bold>
                  {`${isFolded ? '▸' : '▾'} ${s.heading}`}
                </Text>
                {isFolded && <Text color={MUTED}>{`  ${s.items.length}`}</Text>}
              </Button>
            )}
            {!isFolded && body.length > 0 && (
              <Box flexDirection="column" rowGap={1} paddingLeft={s.heading ? 2 : 0}>
                {body}
              </Box>
            )}
          </Box>
        )
      })}
    </Box>
  ) as unknown as RenderNode
}
