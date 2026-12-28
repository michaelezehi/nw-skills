import type { EngineInterface, Timer } from 'claude-code'

import { FRAME_MS, frameOf } from './motion'
import { isMainBusy } from './now'
import { lineCells } from './swag'

// The light that crosses the activity panel's line while Claude works. Only the line is painted
// again (`$.ui.blit`), so the pane around it is not drawn eight times a second.

export const LINE = 'now-line'

let timer: Timer | null = null
let columns = 0
let tint = 0

function halt(): void {
  timer?.cancel()
  timer = null
}

async function beat($: EngineInterface, mine: Timer, requestId: string): Promise<void> {
  if (timer !== mine) return mine.cancel()
  if (!(await isMainBusy($))) return halt()
  const cells = lineCells(columns, null, tint, frameOf(await $.clock.now()))
  const shown = await $.ui.blit({ requestId, key: LINE, cells, columns, rows: 1 })
  // The pane is shut or another size now: its next drawing starts the light again.
  if (shown.deny !== undefined && timer === mine) halt()
}

/** Keeps the line moving at this width and colour until Claude stops working. */
export function wakeLine($: EngineInterface, requestId: string, width: number, color: number): void {
  columns = width
  tint = color
  if (timer !== null) return
  const mine: Timer = $.clock.every(FRAME_MS, () => void beat($, mine, requestId).catch(halt))
  timer = mine
}
