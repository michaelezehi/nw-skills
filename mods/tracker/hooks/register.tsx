// tracker: a ```tracker fence in a reply draws as a progress card. A bold title with its
// status dot and a count pill, a full-width gradient bar, the metric line, then numbered
// steps split by dashed rules, each with its badge pill. A step with detail lines opens on
// a click; the active step (or the last finished one) starts open.
import { atom, memberOf, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Status } from '../types'

import { gradient, openByDefault, parseTracker, progressOf } from './parse'

export const STOPS = ['#34d399', '#22d3ee', '#818cf8']
const FG = '#e4e4e7'
const MUTED = '#8b8b94'
const LINE = '#3f3f46'
const TRACK = '#27272a'
const CELLS = 48

const TONE: Record<Status, { dot: string; pill: string; text: string }> = {
  done: { dot: '#34d399', pill: '#063b2a', text: '#34d399' },
  active: { dot: '#22d3ee', pill: '#083344', text: '#22d3ee' },
  queued: { dot: '#71717a', pill: '#27272a', text: '#a1a1aa' },
}

const flippedAtom = atom({ plugin: 'tracker', key: 'flipped' } as const, [] as number[])

export const register: Register = on => {
  on('ui.render', { component: 'CodeBlock', props: { language: 'tracker' } }, async ($, e, next) => {
    if (!e.props.isClosed) return next(e)
    const t = parseTracker(e.props.source)
    if (!t) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const flippedRef = memberOf(flippedAtom, e)
    const flipped = new Set(await read($, flippedRef))
    const flip = (i: number) => void update($, flippedRef, list => (list.includes(i) ? list.filter(x => x !== i) : [...list, i]))
    const start = openByDefault(t.steps)
    const { done, total, percent } = progressOf(t)
    const isDone = total > 0 && done >= total
    const headTone = TONE[isDone ? 'done' : t.status]
    const filled = Math.round((percent / 100) * CELLS)
    const hasDetail = t.steps.some(s => s.detail.length > 0)

    const pill = (key: string, text: string, status: Status) => (
      <Box key={key} flexShrink={0}>
        <Text color={TONE[status].text} backgroundColor={TONE[status].pill} wrap="truncate-end">
          {` ${text} `}
        </Text>
      </Box>
    )
    const rule = (key: string) => (
      <Box key={key} overflow="hidden" height={1}>
        <Text color={LINE} wrap="truncate-end">
          {'╌ '.repeat(200)}
        </Text>
      </Box>
    )

    const cells: JSX.Element[] = []
    for (let i = 0; i < CELLS; i++) {
      cells.push(
        <Box key={`cell-${i}`} flexGrow={1} backgroundColor={i < filled ? gradient(STOPS, i / (CELLS - 1)) : TRACK}>
          <Text> </Text>
        </Box>,
      )
    }

    const rows: JSX.Element[] = []
    for (const [i, s] of t.steps.entries()) {
      const tone = TONE[s.status]
      const canOpen = s.detail.length > 0
      const isOpen = canOpen && (i === start) !== flipped.has(i)
      const label = `${s.n}. ${s.title}`
      rows.push(
        <Box key={`step-${i}`} flexDirection="column">
          <Box flexDirection="row" gap={1}>
            <Box flexShrink={0}>
              <Text color={tone.dot}>{s.status === 'done' ? '●' : s.status === 'active' ? '◐' : '○'}</Text>
            </Box>
            <Box flexGrow={1} flexShrink={1}>
              {canOpen ? (
                <Button key={`title-${i}`} plain onPress={() => flip(i)}>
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
              {canOpen ? <Button key={`fold-${i}`} label={isOpen ? '−' : '+'} plain dimColor onPress={() => flip(i)} /> : <Text> </Text>}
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
      rows.push(rule(`rule-${i}`))
    }

    return (
      <Box key="tracker-card" flexDirection="column" marginY={1}>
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
        {rule('rule-top')}
        {rows}
      </Box>
    )
  })
}
