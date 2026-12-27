// The card above the prompt: everything that waits on the person, in one place. The most
// urgent item is open, with room around it and its answers as buttons, the recommended one
// first and filled; the rest sit under it as one line each, and a click opens one.
import type { Elements } from 'claude-code'

import type { Callout, CalloutKind, Look, Palette } from '../types'

import { ART, picture } from './art'
import { button } from './button'
import type { ButtonSpec, Table } from './button'
import { CARD, FIELD, INK, LINE, fillOf, neutral } from './palette'
import { plain } from './parse'

export type BandInput = {
  ui: Table
  isTerminal: boolean
  open: Callout[]
  palette: Palette
  look: Look
  /** The open item's index in `open`; anything else opens the most urgent. */
  shown: number
  columns: number
  /** Rows the band may take; a card too tall for them draws its buttons on one row each. */
  maxRows: number
  /** False in a reply, where a field never gets the keys and a hotkey never fires. */
  hasFields: boolean
  /** Dots to show for each SECRET's field, by its index in `open`. */
  masked: Record<number, number>
  show: (index: number) => void
  /** Send `text` as the person's message for item `index`. */
  answer: (index: number, text: string) => void
  /** Drop item `index` without sending anything. */
  dismiss: (index: number) => void
  /** What is typed in item `index`'s note, kept to go with whichever button is pressed. */
  note: (index: number, value: string) => void
  /** Send the note on its own; the item stays. */
  sendNote: (index: number, value: string) => void
  /** Notes sent so far: a new number gives an empty field. */
  sent: number
  secretInput: (index: number, value: string) => void
  secretSubmit: (index: number) => void
}

const HEADS: Record<CalloutKind, string> = {
  action: '⚑ NEEDS YOU',
  secret: '✱ KEY NEEDED',
  ask: '? YOUR CALL',
  input: '✎ NEEDS INPUT',
  review: '◇ WORTH A LOOK',
  done: '✓ DONE',
}

/** Blockers, then questions, then things worth a look. */
const RANK: Record<CalloutKind, number> = { action: 0, secret: 1, ask: 2, input: 3, review: 4, done: 5 }

/** A kind's picture; only the terminal draws one. */
export function pictureOf(ui: Table, kind: CalloutKind, color: string): JSX.Element {
  const { Raster } = ui as Elements['terminal']
  const { columns, rows, cells } = picture(ART[kind], color)
  return <Raster key={`art-${kind}`} columns={columns} rows={rows} cells={cells} />
}

export const PICK = '★ RECOMMENDED'

/** `text` broken at spaces into lines of at most `width` cells; a word longer than that is split. */
export function wrapText(text: string, width: number): string[] {
  const room = Math.max(8, width)
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let rest = word
    while (rest.length > room) {
      if (line) lines.push(line)
      lines.push(rest.slice(0, room))
      line = ''
      rest = rest.slice(room)
    }
    if (!line) line = rest
    else if (line.length + 1 + rest.length <= room) line = `${line} ${rest}`
    else {
      lines.push(line)
      line = rest
    }
  }
  if (line) lines.push(line)
  return lines.length > 0 ? lines : ['']
}

/** An ASK's options as drawn: the recommended one first, the rest in the reply's order. */
export function orderOptions(c: Callout): { text: string; isPick: boolean }[] {
  const all = c.options.map((text, i) => ({ text, isPick: i === c.recommended }))
  return [...all.filter(o => o.isPick), ...all.filter(o => !o.isPick)].slice(0, 9)
}

/**
 * Hotkeys are letters, which fire only while the band holds the focus (ctrl+x tab or a
 * click). Never digits: the engine lets a bare digit in an empty prompt press a band Button,
 * so a message starting "1." would answer the band instead of reaching the chat.
 */
export function band(p: BandInput): JSX.Element | null {
  const press = (spec: ButtonSpec): JSX.Element => {
    const { hotkey, isFirst, ...rest } = spec
    return button(p.ui, p.hasFields ? spec : rest)
  }
  const { Box, Text, Button, Input } = p.ui
  if (p.open.length === 0) return null
  const order = [...p.open.entries()].sort(([a, x], [b, y]) => RANK[x.kind] - RANK[y.kind] || a - b)
  const at = Math.max(0, order.findIndex(([i]) => i === p.shown))
  const [i, c] = order[at]!
  const others = order.filter((_, n) => n !== at)

  const fill = fillOf(c.kind, p.palette)
  const text = neutral(p.palette.text)
  const muted = neutral(p.palette.muted)
  // Border and padding take three cells a side.
  const inner = Math.max(20, p.columns - 6)
  // The picture stands left of the words, so they wrap in what is left beside it.
  const hasArt = p.isTerminal && p.columns >= 60 && p.maxRows >= 16
  const beside = hasArt ? inner - 11 : inner
  // A round button keeps a column at its left for the focus mark; the words step in to match.
  const words = beside - 1
  const title = wrapText(plain(c.title), words)
  const body = c.body.flatMap(line => wrapText(plain(line), words))
  const options = c.kind === 'ask' ? orderOptions(c) : []

  // Rows the roomy card needs; without them the buttons go flat and the padding goes.
  const optionRows = options.reduce((n, o) => n + wrapText(plain(o.text), beside - 9).length + 2 + (o.isPick ? 1 : 0), 0)
  const need = 8 + title.length + (body.length ? body.length + 1 : 0) + optionRows + 4 + (others.length ? 2 : 0) + (hasArt ? Math.max(0, 4 - title.length - body.length) : 0) + others.length * 2
  const isTight = need > p.maxRows
  const art = hasArt && !isTight ? pictureOf(p.ui, c.kind, fill) : null
  const look: Look = isTight && p.look === 'round' ? 'flat' : p.look

  const later = press({ key: `later-${i}`, label: 'Not now', look, hotkey: 'x', onPress: () => p.dismiss(i) })
  const row = (...children: (JSX.Element | null)[]): JSX.Element => (
    <Box key={`answers-${i}`} flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={2}>
      {children}
    </Box>
  )

  let answers: JSX.Element
  if (c.kind === 'action') {
    answers = row(
      press({ key: `done-${i}`, label: 'Done', look, fill, hotkey: 'd', isFirst: true, onPress: () => p.answer(i, `Done: ${c.title}`) }),
      later,
    )
  } else if (c.kind === 'review') {
    answers = row(press({ key: `seen-${i}`, label: 'Seen', look, fill, hotkey: 's', isFirst: true, onPress: () => p.dismiss(i) }))
  } else if (c.kind === 'ask') {
    answers = (
      <Box key={`answers-${i}`} flexDirection="column">
        {options.map((o, n) => (
          <Box key={`opt-${i}-${n}`} flexDirection="row">
            {press({
              key: `opt-btn-${i}-${n}`,
              label: plain(o.text),
              lines: wrapText(plain(o.text), beside - 9),
              look,
              ...(o.isPick ? { fill, badge: PICK } : {}),
              hotkey: String.fromCharCode(97 + n),
              isFirst: n === 0,
              ...(look === 'round' ? { width: beside - 1 } : {}),
              onPress: () => p.answer(i, o.text),
            })}
          </Box>
        ))}
        <Box key={`later-row-${i}`} flexDirection="row" marginTop={look === 'round' ? 0 : 1}>
          {later}
        </Box>
      </Box>
    )
  } else if (!p.hasFields) {
    // INPUT is answered in the prompt; a key must never be, so it waits for its own field.
    answers = (
      <Box key={`answers-${i}`} flexDirection="column">
        <Text color={fill} bold>
          {c.kind === 'input' ? 'Type your answer in the prompt below.' : 'Press ctrl+x ctrl+a to open the key field. Never paste a key in the prompt.'}
        </Text>
        {row(later)}
      </Box>
    )
  } else if (c.kind === 'input') {
    answers = row(
      <Input key={`input-${i}`} placeholder="type here" submitLabel="send" onSubmit={value => value.trim() && p.answer(i, value.trim())} />,
      later,
    )
  } else {
    const where = c.secret ? `Saved to ${c.secret.path}, never sent to the chat` : 'The title names no .env file, so it cannot be saved'
    answers = (
      <Box key={`secret-row-${i}`} flexDirection="column">
        {row(
          c.secret ? (
            <Input
              key={`secret-${i}`}
              placeholder="paste the key"
              value={'•'.repeat(p.masked[i] ?? 0)}
              submitLabel="save"
              onInput={value => p.secretInput(i, value)}
              onSubmit={() => p.secretSubmit(i)}
            />
          ) : null,
          later,
        )}
        <Text color={muted}>{where}</Text>
      </Box>
    )
  }

  return (
    <Box key="callouts-band" flexDirection="column" marginTop={isTight ? 0 : 1}>
      <Box
        key="callout-card"
        flexDirection="column"
        borderStyle="round"
        borderColor={fill}
        backgroundColor={CARD}
        paddingX={2}
        paddingY={isTight ? 0 : 1}
        rowGap={isTight ? 0 : 1}
      >
        <Box key="callout-head" flexDirection="row" justifyContent="space-between">
          <Text color={INK} backgroundColor={fill} bold>
            {` ${HEADS[c.kind]} `}
          </Text>
          {order.length > 1 && <Text color={muted}>{`${at + 1} of ${order.length}`}</Text>}
        </Box>
        <Box key="callout-main" flexDirection="row" gap={3}>
          {art}
          <Box key="callout-body" flexDirection="column" flexGrow={1} flexShrink={1} rowGap={isTight ? 0 : 1}>
            <Box key="callout-text" flexDirection="column" paddingLeft={1}>
              {title.map((line, n) => (
                <Text key={`title-${i}-${n}`} color={text} bold>
                  {line}
                </Text>
              ))}
              {body.map((line, n) => (
                <Text key={`body-${i}-${n}`} color={muted}>
                  {line}
                </Text>
              ))}
            </Box>
            {answers}
            {p.hasFields && c.kind !== 'input' && c.kind !== 'secret' && (
              <Box key="callout-note" flexDirection="row" paddingLeft={1}>
                <Box flexDirection="row" gap={1} flexGrow={1} paddingX={1} backgroundColor={FIELD}>
                  <Text color={fill} bold>
                    ✎
                  </Text>
                  <Input
                    key={`note-${i}-${p.sent}`}
                    placeholder="Add a note. Enter sends it alone"
                    submitLabel="send"
                    onInput={value => p.note(i, value)}
                    onSubmit={value => p.sendNote(i, value)}
                  />
                </Box>
              </Box>
            )}
          </Box>
        </Box>
        {others.length > 0 && (
          <Box key="callout-queue" flexDirection="column">
            {others.map(([k, o]) => (
              <Box key={`more-${k}`} flexDirection="column">
                <Box height={1} overflow="hidden">
                  <Text color={LINE} wrap="wrap">
                    {'╌ '.repeat(200)}
                  </Text>
                </Box>
                <Box flexDirection="row" gap={2}>
                  <Text color={INK} backgroundColor={fillOf(o.kind, p.palette)} bold>
                    {` ${HEADS[o.kind].charAt(0)} `}
                  </Text>
                  <Box flexGrow={1} flexShrink={1}>
                    <Button key={`show-${k}`} label={plain(o.title)} plain onPress={() => p.show(k)}>
                      <Text color={text} wrap="truncate-end">
                        {plain(o.title)}
                      </Text>
                    </Button>
                  </Box>
                  <Text color={muted}>open ▸</Text>
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </Box>
    </Box>
  )
}

/** The label of the option a question's own text recommends, for the line above the dialog. */
export function pickOf(question: unknown): string | null {
  const options = (question as { options?: unknown } | null)?.options
  if (!Array.isArray(options)) return null
  for (const o of options as { label?: unknown }[]) {
    if (typeof o?.label === 'string' && /\(recommended\)/i.test(o.label)) return o.label.replace(/\s*\(recommended\)/i, '').trim()
  }
  return null
}

/** Above Claude Code's own question dialog: whose turn it is, and what is recommended. */
export function askHeader(ui: Table, questions: readonly unknown[]): JSX.Element {
  const { Box, Text } = ui
  const fill = fillOf('ask', { accent: '', activity: '', text: '', muted: '', line: '', error: '' })
  const picks = questions.map(pickOf).filter((x): x is string => x !== null)
  return (
    <Box key="callouts-ask" flexDirection="row" flexWrap="wrap" columnGap={2} marginY={1}>
      <Text color={INK} backgroundColor={fill} bold>
        {` ${HEADS.ask} `}
      </Text>
      {picks.slice(0, 4).map((pick, n) => (
        <Text key={`pick-${n}`} color={fill} bold>
          {`★ Recommended: ${pick}`}
        </Text>
      ))}
    </Box>
  )
}
