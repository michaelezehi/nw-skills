// How callouts look in a reply: one coloured line for each open item (yellow when it blocks
// the person, violet for a question or a look) and a finished banner for DONE. The card above
// the prompt that holds the open ones is in band.tsx.
import type { Elements } from 'claude-code'

import type { Callout, CalloutKind, Palette } from '../types'

import { pictureOf } from './band'
import { VIOLET, fillOf, neutral } from './palette'
import { plain } from './parse'

type Table = Elements['terminal'] | Elements['desktop'] | Elements['vscode'] | Elements['mobile']

export const LABELS: Record<CalloutKind, string> = {
  action: '⚑  N E E D S   Y O U',
  ask: '?  Y O U R   C A L L',
  input: '✎  N E E D S   I N P U T',
  secret: '✱  K E Y   N E E D E D',
  review: '◇  W O R T H   A   L O O K',
  done: '✓  D O N E',
}

/** One callout as it sits in the reply. */
export function calloutBlock(ui: Table, c: Callout, palette: Palette, key: string, isTerminal: boolean): JSX.Element {
  const { Box, Text } = ui
  if (c.kind === 'done') {
    return (
      <Box key={key} flexDirection="row" gap={3} marginY={1}>
        {isTerminal && pictureOf(ui, 'done', palette.accent)}
        <Box flexDirection="column" flexShrink={1}>
        <Text key={`${key}-label`} color={palette.accent} bold>
          {LABELS.done}
        </Text>
        {c.title && (
          <Text key={`${key}-title`} color={neutral(palette.text)} bold>
            {plain(c.title)}
          </Text>
        )}
        {c.body.map((line, i) => (
          <Text key={`${key}-body-${i}`} color={neutral(palette.text)}>
            {line || ' '}
          </Text>
        ))}
        </Box>
      </Box>
    )
  }
  // Every other kind stays pinned above the prompt with its buttons, so the reply holds one
  // line for it: the kind's glyph in its colour, the title, and the quoted lines under it.
  const color = c.kind === 'review' ? VIOLET : fillOf(c.kind, palette)
  return (
    <Box key={key} flexDirection="column" marginTop={1}>
      <Box key={`${key}-head`} flexDirection="row" gap={1}>
        <Text key={`${key}-glyph`} color={color} bold>
          {LABELS[c.kind].charAt(0)}
        </Text>
        <Box flexShrink={1}>
          <Text key={`${key}-title`} color={neutral(palette.text)} bold>
            {plain(c.title)}
          </Text>
        </Box>
      </Box>
      {c.body.map((line, i) => (
        <Text key={`${key}-body-${i}`} color={neutral(palette.text)}>
          {'  '}
          {line || ' '}
        </Text>
      ))}
    </Box>
  )
}
