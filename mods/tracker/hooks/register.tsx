// tracker: a ```tracker fence in a reply draws as a progress card. A bold title with its
// status dot and a count pill, a full-width gradient bar, the metric line, then numbered
// steps split by dashed rules, each with its badge pill. A step with detail lines opens on
// a click; the active step (or the last finished one) starts open. Only the newest card is
// drawn whole: a later one says all an earlier one did, so earlier ones fold to a line.
import { atom, memberOf, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Status } from '../types'

import { gradient, lastFence, openByDefault, parseTracker, progressOf } from './parse'

export const STOPS = ['#34d399', '#22d3ee', '#818cf8']
// Exact greys: a 256-colour terminal rounds a tinted one to something else.
const FG = '#eeeeee'
const MUTED = '#8a8a8a'
const LINE = '#444444'
const TRACK = '#303030'
const CELLS = 48

const TONE: Record<Status, { dot: string; pill: string; text: string }> = {
  done: { dot: '#34d399', pill: '#005f5f', text: '#87ffd7' },
  active: { dot: '#22d3ee', pill: '#00afd7', text: '#000000' },
  queued: { dot: '#767676', pill: '#303030', text: '#a8a8a8' },
}

const flippedAtom = atom({ plugin: 'tracker', key: 'flipped' } as const, [] as number[])

const latestAtom = atom({ plugin: 'tracker', key: 'latest' } as const, '')
const isOpenAtom = atom({ plugin: 'tracker', key: 'isOpen' } as const, false)

export const register: Register = on => {
  // A step's text is whole before its rows settle, mid-turn replies included.
  on('turn.step', async function* ($, e, next) {
    const result = yield* next(e)
    const fence = e.agentId === undefined ? lastFence(result.answer) : null
    if (fence !== null) await update($, latestAtom, () => fence)
    return result
  })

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
    const latest = await read($, latestAtom)
    const isOld = latest !== '' && latest !== e.props.source.trim()
    const openRef = memberOf(isOpenAtom, e)
    if (isOld && !(await read($, openRef))) {
      return (
        <Box key="tracker-old" flexDirection="row" gap={1}>
          <Text color={TONE[isDone ? 'done' : t.status].dot}>{isDone ? '●' : '◐'}</Text>
          <Button key="tracker-open" label={t.title} plain onPress={() => update($, openRef, () => true)}>
            <Text color={MUTED}>{`${t.title}  ${done} / ${total} · ${percent}%`}</Text>
            <Text color={LINE}>{'  ▸'}</Text>
          </Button>
        </Box>
      )
    }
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
