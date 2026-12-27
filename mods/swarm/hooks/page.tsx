// One agent's page: who it is, how far it is, what it does this minute, what it was told, every
// call it made and what it answered. Sections stand apart by a dashed line, never a box.
import type { Elements } from 'claude-code'

import type { SwarmEvent } from '../types'
import type { Bee, Page } from './events'
import { shortType } from './events'
import { portrait } from './hive'

const FG = '#eeeeee'
const SOFT = '#bcbcbc'
const MUTED = '#8a8a8a'
const FAINT = '#585858'
const GREEN = '#87d75f'
const AMBER = '#ffd75f'
const RED = '#ff8787'
const CODE = '#87d7ff'
/** Calls listed; the pane scrolls. */
const LISTED = 60

export type PageProps = {
  page: Page
  crew: readonly Bee[]
  columns: number
  now: number
  frame: number
  unfolded: readonly string[]
  pick: (id: string | null) => void
  unfold: (key: string) => void
  copy: (text: string, what: string) => void
}

const clock = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
}
/** A Button's text wraps whatever it is told, so it is cut to fit. */
const cut = (text: string, room: number): string => (text.length > room ? `${text.slice(0, Math.max(1, room - 1))}…` : text)
const thousands = (n: number): string => (n < 1000 ? String(n) : n < 1e6 ? `${Math.round(n / 1000)}k` : `${(n / 1e6).toFixed(1)}M`)

/** `claude-haiku-5-5` as `Haiku 5.5`. */
const modelName = (id: string): string => {
  const [, name, ...v] = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(id) ?? []
  return name ? `${name[0]!.toUpperCase()}${name.slice(1)} ${v.filter(Boolean).join('.')}` : id
}

const LOOK = { working: ['working', AMBER], done: ['done', GREEN], failed: ['stopped early', RED], idle: ['waiting for you', '#afafaf'] } as const
const GLYPH: Readonly<Record<string, readonly [string, string]>> = {
  tool: ['›', CODE], file: ['▪', '#ffc857'], step: ['◆', '#afafff'], say: ['"', SOFT], message: ['←', '#ff9fd0'], done: ['✓', GREEN], failed: ['✗', RED],
}

/** What a line of the log says when the event itself has no words. */
const wordsOf = (e: SwarmEvent): string =>
  e.kind === 'file' ? `Wrote ${e.text.split('/').slice(-2).join('/')}`
  : e.kind === 'done' ? 'Finished'
  : e.kind === 'failed' ? 'Stopped before it was done'
  : e.kind === 'message' ? 'Got a message from the main session'
  : e.kind === 'step' ? `${e.total ? `Step ${e.done ?? 0} of ${e.total}  ` : ''}${e.text}`
  : e.text

export function pageView(ui: Elements['terminal'], p: PageProps): JSX.Element {
  const { Box, Text, Button, Raster } = ui
  const { page } = p
  const width = Math.max(20, p.columns - 2)
  const isWorking = page.status === 'working'
  const [state, color] = LOOK[page.status]
  const face = portrait(page.type, page.status, isWorking ? p.frame : 0)

  const dash = (key: string): JSX.Element => (
    <Box key={key} height={1} marginY={1} overflow="hidden">
      <Text color="#444444" wrap="wrap">
        {'╌ '.repeat(200)}
      </Text>
    </Box>
  )
  const heading = (text: string, extra = ''): JSX.Element => (
    <Text color={FG} bold>
      {text}
      <Text color={MUTED} bold={false}>
        {extra}
      </Text>
    </Text>
  )
  /** A long text, its first lines shown until it is opened out. */
  const long = (key: string, text: string, lines: number): JSX.Element => {
    const all = text.split('\n').filter((l, i, list) => l.trim() || list[i - 1]?.trim())
    const isOpen = p.unfolded.includes(key)
    // A long line wraps, so rows are reckoned by width.
    const shown: string[] = []
    for (let room = lines; shown.length < all.length && (isOpen || room > 0); ) {
      const line = all[shown.length]!
      shown.push(isOpen || line.length <= room * width ? line : `${line.slice(0, room * width - 1)}…`)
      room -= Math.max(1, Math.ceil(line.length / width))
    }
    const hasMore = shown.length < all.length || shown.some((l, i) => l !== all[i])
    return (
      <Box flexDirection="column">
        {shown.map((l, i) => (
          <Text key={`${key}-${i}`} color={SOFT}>
            {l || ' '}
          </Text>
        ))}
        {(hasMore || isOpen) && <Button key={`fold-${key}`} label={isOpen ? '▴ less' : '▾ show it all'} plain onPress={() => p.unfold(key)} />}
      </Box>
    )
  }

  // Steps it reported make a bar that fills; without them a light runs along while it works.
  const bar = Array.from({ length: width }, (_, i) => {
    if (page.status === 'done') return true
    if (page.total > 0) return i < Math.round((page.done / page.total) * width)
    return isWorking && (i - p.frame * 2 + width * 1000) % width < width / 6
  })
  const filled = bar.lastIndexOf(true) + 1
  const from = Math.max(0, bar.indexOf(true))
  const isWhole = from === 0
  const far = page.total > 0 ? `Step ${Math.min(page.done, page.total)} of ${page.total}` : page.status === 'done' ? 'Finished' : isWorking ? 'It has not reported steps, so no percentage' : ''
  const live = page.log.find(e => e.kind === 'tool' || e.kind === 'file' || e.kind === 'step')
  // Its last call is over, so it reads the result and decides what is next.
  const isThinking = live !== undefined && (live.ms !== undefined || live.kind === 'file')
  const facts = [
    page.id === 'main' ? '' : shortType(page.type),
    modelName(page.model),
    clock((page.endedAt ?? p.now) - page.startedAt),
    `${page.calls} ${page.calls === 1 ? 'call' : 'calls'}`,
    page.errors ? `${page.errors} failed` : '',
    page.tokens ? `${thousands(page.tokens)} tokens` : '',
  ].filter(Boolean).join('  ·  ')

  return (
    <Box key="agent-page" flexDirection="column" paddingX={1}>
      <Box flexDirection="row" flexWrap="wrap" columnGap={1} rowGap={1}>
        <Button key="page-back" label="All agents" plain onPress={() => p.pick(null)}>
          <Text color="#000000" backgroundColor={AMBER} bold>
            {' ‹ All agents '}
          </Text>
        </Button>
        {[{ id: 'main', title: 'Main', status: 'idle' }, ...p.crew].map(b => (
          <Button key={`tab-${b.id}`} label={b.title} plain onPress={() => p.pick(b.id)}>
            <Text color={b.id === page.id ? '#000000' : SOFT} backgroundColor={b.id === page.id ? '#eeeeee' : '#383838'}>
              {` ${b.status === 'working' ? '●' : b.status === 'done' ? '✓' : b.status === 'failed' ? '✗' : '◆'} ${b.title.length > 22 ? `${b.title.slice(0, 21)}…` : b.title} `}
            </Text>
          </Button>
        ))}
      </Box>
      <Box flexDirection="row" gap={2} marginTop={2}>
        <Raster key="page-face" columns={face.columns} rows={face.rows} cells={face.cells} />
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          <Text color={FG} bold>
            {page.title}
          </Text>
          <Text color={MUTED}>{facts}</Text>
          <Box marginTop={1}>
            <Text color="#000000" backgroundColor={color} bold>
              {` ${state} `}
            </Text>
          </Box>
        </Box>
      </Box>
      {page.id !== 'main' && (
        <Box flexDirection="column" marginTop={1}>
          <Text wrap="truncate">
            <Text color="#444444">{'━'.repeat(isWhole ? 0 : from)}</Text>
            <Text color={page.status === 'failed' ? RED : isWorking ? AMBER : GREEN}>{'━'.repeat(Math.max(0, filled - from))}</Text>
            <Text color="#444444">{'━'.repeat(width - Math.max(filled, 0))}</Text>
          </Text>
          <Text color={MUTED}>{far}</Text>
        </Box>
      )}

      {isWorking && live && (
        <Box flexDirection="column">
          {dash('d-now')}
          {heading(isThinking ? 'Thinking' : 'Doing now', isThinking ? '  its last call:' : `  ${clock(p.now - live.at)}`)}
          <Text color={AMBER}>{page.note && live.kind !== 'step' ? `${page.note}: ${wordsOf(live)}` : wordsOf(live)}</Text>
          {live.full && live.full !== live.text && <Text color={CODE}>{live.full.split('\n').slice(0, 4).join('\n')}</Text>}
        </Box>
      )}
      {isWorking && page.says && (
        <Box flexDirection="column" marginTop={1}>
          {heading('It says')}
          {long('says', page.says, 4)}
        </Box>
      )}
      {page.answer && (
        <Box flexDirection="column">
          {dash('d-answer')}
          <Box flexDirection="row" justifyContent="space-between">
            {heading('Its answer')}
            <Button key="copy-answer" label="copy" plain dimColor onPress={() => p.copy(page.answer, 'Answer')} />
          </Box>
          {long('answer', page.answer, 10)}
        </Box>
      )}
      {page.brief && (
        <Box flexDirection="column">
          {dash('d-brief')}
          {heading('What it was asked to do')}
          {long('brief', page.brief, 4)}
        </Box>
      )}
      {page.files.length > 0 && (
        <Box flexDirection="column">
          {dash('d-files')}
          {heading('Files it made', `  ${page.files.length}`)}
          {page.files.map(f => (
            <Button key={`page-file-${f}`} label={f} plain onPress={() => p.copy(f, 'Path')}>
              <Text color="#ffc857" wrap="truncate-start">
                {f}
              </Text>
            </Button>
          ))}
        </Box>
      )}
      {dash('d-log')}
      {heading('Everything it did', `  newest first${page.log.length ? ', click one to see it whole' : ''}`)}
      {page.log.length === 0 && <Text color={MUTED}>Nothing yet.</Text>}
      {page.log.slice(0, LISTED).map((e, i) => {
        const [glyph, ink] = e.isError ? ['✗', RED] : (GLYPH[e.kind] ?? ['·', MUTED])
        const key = `row-${e.n ?? `${e.at}-${e.kind}-${page.log.length - i}`}`
        const whole = e.full ?? (e.kind === 'say' ? e.text : '')
        const isOpen = p.unfolded.includes(key)
        return (
          <Box key={key} flexDirection="column">
            <Box flexDirection="row" gap={1}>
              <Box flexShrink={0} width={7}>
                <Text color={FAINT}>{clock(e.at - page.startedAt)}</Text>
              </Box>
              <Box flexShrink={0}>
                <Text color={ink}>{glyph}</Text>
              </Box>
              <Box flexGrow={1} flexShrink={1}>
                <Button key={`open-${key}`} label={wordsOf(e)} plain onPress={() => p.unfold(key)}>
                  <Text color={e.isError ? RED : i === 0 && isWorking ? FG : SOFT} wrap="truncate-end">
                    {cut(wordsOf(e).split('\n')[0] ?? '', width - 17)}
                  </Text>
                </Button>
              </Box>
              <Box flexShrink={0}>
                <Text color={FAINT}>{e.ms !== undefined ? (e.ms < 1000 ? '<1s' : clock(e.ms)) : e.kind === 'tool' && isWorking && i === 0 ? 'running' : ''}</Text>
              </Box>
            </Box>
            {isOpen && (
              <Box paddingLeft={10} marginBottom={1} flexDirection="column">
                {(whole || 'Nothing more was recorded.').split('\n').map((l, k) => (
                  <Text key={`${key}-${k}`} color={e.kind === 'say' ? SOFT : CODE}>
                    {l || ' '}
                  </Text>
                ))}
              </Box>
            )}
          </Box>
        )
      })}
      {page.log.length > LISTED && <Text color={MUTED}>{`and ${page.log.length - LISTED} earlier`}</Text>}
    </Box>
  )
}

/** A cell that stands for several agents, or for work not started: who and what is in it. */
export function groupView(ui: Elements['terminal'], p: { title: string; bees: readonly Bee[]; queued: readonly string[]; pick: (id: string | null) => void }): JSX.Element {
  const { Box, Text, Button } = ui
  return (
    <Box key="agent-page" flexDirection="column" paddingX={1} rowGap={1}>
      <Button key="page-back" label="All agents" plain onPress={() => p.pick(null)}>
        <Text color="#000000" backgroundColor={AMBER} bold>
          {' ‹ All agents '}
        </Text>
      </Button>
      <Text color={FG} bold>
        {p.title}
      </Text>
      {p.bees.map(b => (
        <Button key={`tab-${b.id}`} label={b.title} plain onPress={() => p.pick(b.id)}>
          <Text wrap="truncate-end">
            <Text color={LOOK[b.status][1]}>{b.status === 'working' ? '● ' : b.status === 'done' ? '✓ ' : '✗ '}</Text>
            <Text color={FG}>{b.title}</Text>
            <Text color={MUTED}>{b.now ? `  ${b.now}` : ''}</Text>
          </Text>
        </Button>
      ))}
      {p.queued.map((t, i) => (
        <Text key={`queued-${i}`} color={MUTED} wrap="truncate-end">
          {`○ ${t}  not started, no agent has taken it yet`}
        </Text>
      ))}
    </Box>
  )
}
