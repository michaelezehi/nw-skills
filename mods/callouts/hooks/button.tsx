// One button, three looks. `round` is a filled box with round corners, three rows tall; `pill`
// is one row with half-circle caps, which needs a Nerd Font; `flat` is one row, a plain chip.
import type { Elements } from 'claude-code'

import type { Look } from '../types'

import { INK, LINE } from './palette'

export type Table = Elements['terminal'] | Elements['desktop'] | Elements['vscode'] | Elements['mobile']

export type ButtonSpec = {
  key: string
  label: string
  look: Look
  /** The fill of a main button; absent draws a quiet outline. */
  fill?: string
  hotkey?: string
  /** The rows the label takes, when it was wrapped to fit; else the label on one row. */
  lines?: string[]
  /** Drawn after the label in a round button: the recommended mark. */
  badge?: string
  /** The width of a button that spans the card. */
  width?: number
  isFirst?: boolean
  onPress: () => void
}

const CAPS = ['\ue0b6', '\ue0b4'] as const
const QUIET = '#3a3a3a'
const FG = '#eeeeee'

export function button(ui: Table, b: ButtonSpec): JSX.Element {
  const { Box, Text, Button } = ui
  const props = {
    key: b.key,
    label: b.label,
    onPress: b.onPress,
    ...(b.hotkey ? { hotkey: b.hotkey } : {}),
    ...(b.isFirst ? { autoFocus: true as const } : {}),
  }
  const ink = b.fill ? INK : FG
  const lines = b.lines ?? [b.label]
  if (b.look === 'round') {
    return (
      <Button {...props}>
        <Box
          key={`${b.key}-box`}
          flexDirection="column"
          borderStyle="round"
          borderColor={b.fill ?? LINE}
          backgroundColor={b.fill}
          paddingX={2}
          width={b.width}
          hover={{ borderColor: '#ffffff' }}
        >
          {b.badge && (
            <Text color={ink} bold>
              {b.badge}
            </Text>
          )}
          {lines.map((line, i) => (
            <Text key={`${b.key}-line-${i}`} color={ink} bold={b.fill !== undefined}>
              {b.hotkey ? (i === 0 ? `${b.hotkey}  ` : '   ') : ''}
              {line}
            </Text>
          ))}
        </Box>
      </Button>
    )
  }
  const fill = b.fill ?? QUIET
  const text = `${b.badge ? `${b.badge}  ` : ''}${lines.join(' ')}`
  // `plain` writes the hotkey before the label itself.
  return (
    <Button {...props} plain>
      {b.look === 'pill' && <Text color={fill}>{CAPS[0]}</Text>}
      <Text color={ink} backgroundColor={fill} bold={b.fill !== undefined}>
        {b.look === 'pill' ? text : ` ${text} `}
      </Text>
      {b.look === 'pill' && <Text color={fill}>{CAPS[1]}</Text>}
    </Button>
  )
}
