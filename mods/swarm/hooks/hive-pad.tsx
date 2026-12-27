// The invisible layer over the hive that hears the mouse. It works out which cell the pointer
// is in, and speaks only when that changes or a cell is clicked.
import type { ClientModule } from 'claude-code'

import { cellAt } from './hit'
import type { Seat } from './hit'

const HivePad: ClientModule<{ r: number; seats: Seat[] }, true> = (props, surface) => {
  const { Box } = surface.elements
  let over: string | null = null
  surface.onPointer(p => {
    const key = p.type === 'leave' ? null : cellAt(props.seats, props.r, p.x, p.y)
    if (p.type === 'down') surface.post({ pick: key, over: key })
    else if (key !== over) surface.post({ over: key })
    over = key
  })
  return <Box width="100%" height="100%" />
}

export default HivePad
