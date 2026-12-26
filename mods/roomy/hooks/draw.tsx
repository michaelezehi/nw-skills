// Tables and charts, drawn with room around every cell.
import type { Elements } from 'claude-code'

import type { Variant } from '../types'
import { fitColumns, plain, spansOf, widthOf } from './parse'
import type { Align, Chart, Table } from './parse'
import { DASH, FG, INK, MUTED, RULE, STRIPE, TONES, TRACK, toneOf } from './theme'
import type { Theme } from './theme'

type Ui = Elements['terminal']

const PAD = 2
const BAR = 8
const JUSTIFY: Record<Align, 'flex-start' | 'center' | 'flex-end'> = { left: 'flex-start', center: 'center', right: 'flex-end' }
const EIGHTHS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉']

/** A bar `width` cells long at `ratio`, to an eighth of a cell. */
export function barText(ratio: number, width: number): string {
  const n = Math.round(Math.min(1, Math.max(0, ratio)) * width * 8)
  return '█'.repeat(Math.floor(n / 8)) + EIGHTHS[n % 8]!
}

const percentOf = (cell: string): number | null => {
  const m = /^(\d{1,3}(?:\.\d+)?)\s?%$/.exec(plain(cell).trim())
  return m && Number(m[1]) <= 100 ? Number(m[1]) : null
}

function cellText(ui: Ui, t: Theme, cell: string, isName: boolean, key: string): JSX.Element {
  const { Text, Link } = ui
  const tone = toneOf(plain(cell))
  if (tone !== null)
    return (
      <Text key={key} color={INK} backgroundColor={TONES[tone]} bold>
        {` ${plain(cell).trim()} `}
      </Text>
    )
  return (
    <Text key={key} color={isName ? t.name : FG} bold={isName}>
      {spansOf(cell).map((s, i) =>
        s.kind === 'link' ? (
          <Link key={`${key}-${i}`} href={s.href!}>
            {s.text}
          </Link>
        ) : (
          <Text key={`${key}-${i}`} color={s.kind === 'code' ? t.code : undefined} bold={isName || s.kind === 'bold'}>
            {s.text}
          </Text>
        ),
      )}
    </Text>
  )
}

export function tableBlock(ui: Ui, t: Theme, variant: Variant, table: Table, columns: number, key: string): JSX.Element {
  const { Box, Text } = ui
  // A status pill takes a cell of its own colour on each side, a percentage a bar beside it.
  const hasBar = table.header.map((_, i) => table.rows.some(r => percentOf(r[i] ?? '') !== null))
  const extra = table.header.map((_, i) => (hasBar[i] ? BAR + 1 : table.rows.some(r => toneOf(plain(r[i] ?? '')) !== null) ? 2 : 0))
  const chrome = 2 + table.header.length * PAD * 2 + extra.reduce((a, b) => a + b, 0)
  const widths = variant === 'cards' ? null : fitColumns(table, columns - chrome)
  if (widths === null) return tableCards(ui, t, table, key)

  const outer = widths.map((w, i) => w + extra[i]! + PAD * 2)
  const total = outer.reduce((a, b) => a + b, 0)
  const row = (cells: string[], r: number): JSX.Element => (
    <Box key={`${key}-row-${r}`} flexDirection="row" width={total} backgroundColor={variant === 'stripes' && r % 2 === 1 ? STRIPE : undefined}>
      {cells.map((cell, i) => {
        const percent = percentOf(cell)
        return (
          <Box key={`${key}-${r}-${i}`} width={outer[i]} paddingX={PAD} flexShrink={0} flexDirection="row" gap={1} justifyContent={JUSTIFY[table.align[i]!]}>
            {percent !== null && (
              <Box width={BAR} flexShrink={0} backgroundColor={TRACK}>
                <Text color={t.series[0]}>{barText(percent / 100, BAR)}</Text>
              </Box>
            )}
            {cellText(ui, t, cell, i === 0, `${key}-${r}-${i}-text`)}
          </Box>
        )
      })}
    </Box>
  )

  return (
    <Box key={key} flexDirection="row">
      <Box key={`${key}-frame`} flexDirection="column" borderStyle="round" borderColor={t.frame}>
        <Box key={`${key}-head`} flexDirection="row" width={total} backgroundColor={t.head}>
          {table.header.map((cell, i) => (
            <Box key={`${key}-head-${i}`} width={outer[i]} paddingX={PAD} flexShrink={0} justifyContent={JUSTIFY[table.align[i]!]}>
              <Text color={INK} bold>
                {plain(cell)}
              </Text>
            </Box>
          ))}
        </Box>
        {table.rows.flatMap((cells, r) => [
          ...(variant === 'airy' && r > 0
            ? [
                <Text key={`${key}-rule-${r}`} color={RULE}>
                  {'─'.repeat(total)}
                </Text>,
              ]
            : []),
          row(cells, r),
        ])}
      </Box>
    </Box>
  )
}

/** A block a row, dashed lines between: the first cell as its title, the others beside their column's name. */
function tableCards(ui: Ui, t: Theme, table: Table, key: string): JSX.Element {
  const { Box, Text } = ui
  const labels = table.header.slice(1).map(plain)
  const labelW = Math.min(20, Math.max(...labels.map(widthOf)))
  return (
    <Box key={key} flexDirection="column" paddingX={1}>
      {table.rows.flatMap((cells, r) => [
        ...(r > 0
          ? [
              <Box key={`${key}-dash-${r}`} height={1} marginY={1} overflow="hidden">
                <Text color={DASH} wrap="truncate">
                  {'╌ '.repeat(200)}
                </Text>
              </Box>,
            ]
          : []),
        <Box key={`${key}-card-${r}`} flexDirection="column">
          {cellText(ui, t, cells[0] || plain(table.header[0] ?? ''), true, `${key}-${r}-0`)}
          {labels.map((label, i) =>
            cells[i + 1] ? (
              <Box key={`${key}-${r}-${i + 1}-line`} flexDirection="row" gap={2}>
                <Box width={labelW} flexShrink={0}>
                  <Text color={MUTED}>{label}</Text>
                </Box>
                <Box flexGrow={1} flexShrink={1}>
                  {cellText(ui, t, cells[i + 1]!, false, `${key}-${r}-${i + 1}`)}
                </Box>
              </Box>
            ) : null,
          )}
        </Box>,
      ])}
    </Box>
  )
}

const amount = (n: number): string => (Number.isInteger(n) ? n.toLocaleString('en-GB') : String(Math.round(n * 100) / 100))

/** Bars that run across, longest value full width, a blank row between while there are few. */
export function chartBlock(ui: Ui, t: Theme, chart: Chart, columns: number, key: string): JSX.Element {
  const { Box, Text } = ui
  const isShare = chart.unit === 'share'
  const sum = chart.bars.reduce((n, b) => n + b.value, 0)
  const top = Math.max(...chart.bars.map(b => b.value), 0) || 1
  const labelW = Math.min(24, Math.max(...chart.bars.map(b => widthOf(b.label))))
  const values = chart.bars.map(b => (isShare && sum > 0 ? `${Math.round((b.value / sum) * 100)}%` : amount(b.value)))
  const valueW = Math.max(...values.map(widthOf))
  const barW = Math.max(10, Math.min(56, columns - labelW - valueW - 10))
  return (
    <Box key={key} flexDirection="column" borderStyle="round" borderColor={t.frame} paddingX={PAD} paddingY={1} rowGap={1}>
      {chart.title && (
        <Text color={t.name} bold>
          {chart.title}
        </Text>
      )}
      <Box key={`${key}-bars`} flexDirection="column" rowGap={chart.bars.length <= 8 ? 1 : 0}>
        {chart.bars.map((b, i) => (
          <Box key={`${key}-bar-${i}`} flexDirection="row" gap={2}>
            <Box width={labelW} flexShrink={0}>
              <Text color={FG} wrap="truncate-end">
                {b.label}
              </Text>
            </Box>
            <Box width={barW} flexShrink={0} backgroundColor={TRACK}>
              <Text color={t.series[i % t.series.length]}>{barText(b.value / top, barW)}</Text>
            </Box>
            <Text color={FG} bold>
              {values[i]!}
            </Text>
          </Box>
        ))}
      </Box>
      {chart.unit && !isShare && <Text color={MUTED}>{chart.unit}</Text>}
    </Box>
  )
}

/** Code lines shown before the rest folds. */
const FOLD = 24

export type CodeInput = {
  lang: string
  code: string
  isOpen: boolean
  toggle: () => void
  copy: () => void
}

/** Code as an editor panel: a bar with its language and a copy button, then numbered lines. */
export function codeBlock(ui: Ui, t: Theme, p: CodeInput, key: string): JSX.Element {
  const { Box, Text, Button, Code } = ui
  const lines = p.code.split('\n')
  const isText = /^(|text|txt|plain|plaintext|console|output|log)$/.test(p.lang)
  const isShell = /^(sh|bash|zsh|shell|fish)$/.test(p.lang)
  const isLong = lines.length > FOLD + 4
  const source = (isLong && !p.isOpen ? lines.slice(0, FOLD) : lines).join('\n')
  return (
    <Box key={key} flexDirection="column" borderStyle="round" borderColor={t.frame} paddingX={1}>
      <Box key={`${key}-bar`} flexDirection="row" justifyContent="space-between" marginBottom={1}>
        <Text color={INK} backgroundColor={t.head} bold>
          {` ${isText ? 'text' : p.lang} `}
        </Text>
        <Button key={`${key}-copy`} label="Copy" plain dimColor onPress={p.copy} />
      </Box>
      {isText ? (
        <Text color={FG}>{source}</Text>
      ) : (
        <Code source={source} language={p.lang} {...(p.lang === 'diff' ? { format: 'diff' as const } : isShell || lines.length < 4 ? {} : { startLine: 1 })} />
      )}
      {isLong && (
        <Button key={`${key}-fold`} label={p.isOpen ? 'Show less' : `${lines.length - FOLD} more lines`} plain onPress={p.toggle}>
          <Text color={t.head}>{p.isOpen ? '▴ Show less' : `▾ ${lines.length - FOLD} more lines`}</Text>
        </Button>
      )}
    </Box>
  )
}
