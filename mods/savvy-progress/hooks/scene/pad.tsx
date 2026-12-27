// The invisible layer over the picture that hears the mouse and, once clicked, the keys. It
// draws nothing. One post a frame gets through, so each carries running totals: none is lost.
import type { ClientModule } from 'claude-code'

import type { PadInput } from './play'

const Pad: ClientModule<null, PadInput> = (_props, surface) => {
  const { Box } = surface.elements
  if (surface.state === undefined) {
    let sum: PadInput = { fires: 0, ups: 0, downs: 0, x: -1, y: -1, isKeys: false }
    const tell = (more: Partial<PadInput>): void => {
      sum = { ...sum, ...more }
      surface.post(sum)
    }
    surface.onPointer(p => {
      if (p.type === 'down') tell({ fires: sum.fires + 1, x: p.x, y: p.y, isKeys: false })
      else if (p.type === 'move' && sum.fires + sum.ups + sum.downs > 0 && (p.x !== sum.x || p.y !== sum.y)) tell({ x: p.x, y: p.y, isKeys: false })
    })
    surface.onKey(k => {
      if (k.key === 'up' || k.key === 'w') tell({ ups: sum.ups + 1, isKeys: true })
      else if (k.key === 'down' || k.key === 's') tell({ downs: sum.downs + 1, isKeys: true })
      else if (k.key === ' ' || k.key === 'space' || k.key === 'return') tell({ fires: sum.fires + 1, isKeys: true })
    })
    surface.setState(sum)
  }
  return <Box width="100%" height="100%" />
}

export default Pad
