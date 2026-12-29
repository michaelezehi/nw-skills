// One line above the prompt for a panel that waits undrawn: the window is narrow and nobody has
// asked for it yet. A press on it is asking, so the panel comes up under the chat.
import { atom, read } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { readerOf } from './activity'
import { fmtAgo, mainNow } from './now'
import { paneOf, showPane } from './open'

const now = atom({ plugin: 'savvy-progress', key: 'now' } as const, 0)

const CYAN = '#5fd7ff'
const MUTED = '#8a8a8a'

type Ui = Record<'Box' | 'Text' | 'Button', (p: Record<string, unknown>) => JSX.Element>

async function waitingLine($: EngineInterface, e: Parameters<EngineInterface['ui']['resolve']>[0]): Promise<JSX.Element | null> {
  await read($, now)
  const m = await mainNow($)
  if (!m.isBusy) return null
  const pane = await paneOf($)
  if (!pane || pane.isPlaced) return null
  const at = await $.clock.now()
  const { item } = readerOf(m, at)
  const { Box, Text, Button } = $.ui.resolve(e) as unknown as Ui
  return (
    <Box key="savvy-waiting" flexDirection="row" gap={2}>
      <Box flexShrink={0}>
        <Text color={CYAN} bold>{`● Working ${fmtAgo(at - m.turnAt)}`}</Text>
      </Box>
      <Box flexGrow={1} flexShrink={1}>
        <Text color={MUTED} wrap="truncate-end">{item ? `${item.kind === 'phase' ? '' : `${item.tool} `}${item.label}` : ''}</Text>
      </Box>
      <Box flexShrink={0}>
        <Button key="savvy-show" label="show panel" plain onPress={() => void showPane($).catch(() => undefined)} />
      </Box>
    </Box>
  )
}

export const registerWaiting = (on: Parameters<Register>[0]): void => {
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.hasSurvey) return next(e)
    const line = await waitingLine($, e)
    if (line === null) return next(e)
    const { Box } = $.ui.resolve(e)
    return (
      <Box key="savvy-above" flexDirection="column">
        {line}
        {await next(e)}
      </Box>
    )
  })
}
