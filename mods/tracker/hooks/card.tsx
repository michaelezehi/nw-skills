// The progress card itself: a bold title with its status dot and a count pill, a gradient bar,
// the metric line, then numbered steps under dashed lines, each with its badge. An older card is one line.
import type { Elements } from 'claude-code'

import type { Status, Tracker } from '../types'

import { badgeTone, gradient, openByDefault, progressOf } from './parse'

type Ui = Elements['terminal'] | Elements['desktop'] | Elements['vscode'] | Elements['mobile']

export const STOPS = ['#34d399', '#22d3ee', '#818cf8']
// Exact greys: a 256-colour terminal rounds a tinted one to something else.
const FG = '#eeeeee'
const MUTED = '#8a8a8a'
const LINE = '#585858'
const TRACK = '#303030'
const CELLS = 48

const TONE: Record<Status, { dot: string; pill: string; text: string }> = {
  done: { dot: '#34d399', pill: '#005f5f', text: '#87ffd7' },
  active: { dot: '#22d3ee', pill: '#00afd7', text: '#000000' },
  queued: { dot: '#767676', pill: '#303030', text: '#a8a8a8' },
}

const ALERT = { dot: '#ff8787', pill: '#ff8787', text: '#000000' }
const WAIT = { dot: '#ffd75f', pill: '#ffd75f', text: '#000000' }

/** Steps are numbered per card, 1000 apart; a card's own flip is the one below its first. */
export const flipOf = (card: number, step: number): number => card * 1000 + step + 1

export type CardInput = {
  t: Tracker
  /** The card's place in its reply, which names its keys and flips. */
  card: number
  /** A later card says all this one does. */
  isOld: boolean
  flipped: ReadonlySet<number>
  flip: (id: number) => void
}

export function trackerCard(ui: Ui, p: CardInput): JSX.Element {
  const { Box, Text, Button } = ui
  const { t } = p
  const id = p.card === 0 ? '' : `-${p.card}`
  const start = openByDefault(t.steps)
  const { done, total, percent } = progressOf(t)
  const isDone = total > 0 && done >= total
  if (p.isOld && !p.flipped.has(flipOf(p.card, -1))) {
    return (
      <Box key={`tracker-old${id}`} flexDirection="row" gap={1}>
        <Text color={TONE[isDone ? 'done' : t.status].dot}>{isDone ? '●' : '◐'}</Text>
        <Button key={`tracker-open${id}`} label={t.title} plain onPress={() => p.flip(flipOf(p.card, -1))}>
          <Text color={MUTED}>{`${t.title}  ${done} / ${total} · ${percent}%`}</Text>
          <Text color={LINE}>{'  ▸'}</Text>
        </Button>
      </Box>
    )
  }
  const headTone = TONE[isDone ? 'done' : t.status]
  const filled = Math.round((percent / 100) * CELLS)
  const hasDetail = t.steps.some(s => s.detail.length > 0)

  const pill = (key: string, text: string, status: Status) => {
    const tone = { bad: ALERT, wait: WAIT, none: TONE[status] }[badgeTone(text)]
    return (
      <Box key={key} flexShrink={0}>
        <Text color={tone.text} backgroundColor={tone.pill} bold wrap="truncate-end">
          {` ${text} `}
        </Text>
      </Box>
    )
  }
  const cells: JSX.Element[] = []
  for (let i = 0; i < CELLS; i++) {
    cells.push(
      <Box key={`cell-${i}`} flexGrow={1} overflow="hidden" height={1}>
        <Text color={i < filled ? gradient(STOPS, i / (CELLS - 1)) : TRACK} wrap="truncate">
          {'▄'.repeat(8)}
        </Text>
      </Box>,
    )
  }

  const rows: JSX.Element[] = []
  for (const [i, s] of t.steps.entries()) {
    const tone = TONE[s.status]
    const canOpen = s.detail.length > 0
    const isOpen = canOpen && (i === start) !== p.flipped.has(flipOf(p.card, i))
    const label = `${s.n}. ${s.title}`
    rows.push(
      <Box key={`rule-${i}`} height={1} overflow="hidden">
        <Text color={LINE} wrap="truncate">
          {'╌ '.repeat(200)}
        </Text>
      </Box>,
      <Box key={`step-${i}`} flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Box flexShrink={0}>
            <Text color={tone.dot}>{s.status === 'done' ? '●' : s.status === 'active' ? '◐' : '○'}</Text>
          </Box>
          <Box flexGrow={1} flexShrink={1}>
            {canOpen ? (
              <Button key={`title${id}-${i}`} plain onPress={() => p.flip(flipOf(p.card, i))}>
                <Text color={s.status === 'queued' ? MUTED : FG} bold>
                  {label}
                </Text>
              </Button>
            ) : (
              <Text color={s.status === 'queued' ? MUTED : FG} bold wrap="truncate-end">
                {label}
              </Text>
            )}
          </Box>
          {s.badge ? pill(`badge-${i}`, s.badge, s.status) : null}
          <Box flexShrink={0} width={1}>
            {canOpen ? <Button key={`fold${id}-${i}`} label={isOpen ? '−' : '+'} plain dimColor onPress={() => p.flip(flipOf(p.card, i))} /> : <Text> </Text>}
          </Box>
        </Box>
        {isOpen &&
          s.detail.map((line, j) => (
            <Box key={`detail-${i}-${j}`} paddingLeft={4}>
              <Text color={MUTED}>{line}</Text>
            </Box>
          ))}
      </Box>,
    )
  }

  return (
    <Box key={`tracker-card${id}`} flexDirection="column" marginY={1} paddingX={1}>
      <Box flexDirection="row" gap={1}>
        <Box flexShrink={0}>
          <Text color={headTone.dot}>{isDone ? '●' : t.status === 'queued' ? '○' : '◐'}</Text>
        </Box>
        <Box flexGrow={1} flexShrink={1}>
          <Text color={FG} bold wrap="truncate-end">
            {t.title}
          </Text>
        </Box>
        {pill('count', `${done} / ${total} done · ${percent}%`, isDone ? 'done' : 'active')}
      </Box>
      <Box key="bar" flexDirection="row" marginTop={1}>
        {cells}
      </Box>
      <Box flexDirection="row" gap={2} marginBottom={1}>
        <Box flexGrow={1} flexShrink={1}>
          <Text color={MUTED} wrap="truncate-end">
            {t.metrics || ' '}
          </Text>
        </Box>
        {hasDetail && (
          <Box flexShrink={0}>
            <Text color={MUTED}>Click any step</Text>
          </Box>
        )}
      </Box>
      {rows}
    </Box>
  )
}
