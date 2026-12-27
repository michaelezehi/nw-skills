// What closing the agents panel leaves: a slim strip in its place at the top right, with a
// button to open it again, what is running now, and a second button when something went stale.
import type { Elements } from 'claude-code'

import type { Stale } from './steps'

/** The whole panel's width; the terminal caps it at 45% of its own. A width dragged by hand wins over both. */
export const PANEL_COLUMNS = 116
/** The narrowest a dock may be. */
export const STRIP_COLUMNS = 24
export const STRIP_ROWS = 9

const INK = '#000000'
const MINT = '#5fd7af'
const AMBER = '#ffd75f'
const MUTED = '#8a8a8a'

export type StripProps = {
  /** What the main thread is doing: "Working 12s", "Ready". */
  head: string
  isBusy: boolean
  running: number
  stale: Stale
  open: () => void
  clear: () => void
}

export function strip(ui: Elements['terminal'], p: StripProps): JSX.Element {
  const { Box, Text, Button } = ui
  const pill = (key: string, text: string, fill: string, onPress: () => void): JSX.Element => (
    <Button key={key} label={text} plain onPress={onPress}>
      <Text color={INK} backgroundColor={fill} bold>
        {` ${text} `}
      </Text>
    </Button>
  )
  const stale = p.stale.runs + p.stale.steps
  return (
    <Box key="savvy-strip" flexDirection="column" paddingLeft={1} rowGap={1}>
      {pill('strip-open', '◧ Open panel', MINT, p.open)}
      <Box flexDirection="column">
        <Text color={p.isBusy ? '#5fd7ff' : MUTED} bold={p.isBusy} wrap="truncate-end">
          {`${p.isBusy ? '●' : '○'} ${p.head}`}
        </Text>
        {p.running > 0 && (
          <Text color={MINT} wrap="truncate-end">
            {`● ${p.running} agent${p.running > 1 ? 's' : ''} running`}
          </Text>
        )}
      </Box>
      {stale > 0 && pill('strip-clear', `↻ Clear ${stale} stale`, AMBER, p.clear)}
    </Box>
  )
}
