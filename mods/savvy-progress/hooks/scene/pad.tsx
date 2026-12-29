// The invisible layer over the picture that hears the mouse and, once clicked, the keys. It
// draws nothing. One post a frame gets through, so each carries running totals: none is lost.
// It also says when the window loses the focus, so an idle show can rest with nobody looking.
import type { ClientModule } from 'claude-code'

import type { PadInput } from './play'

const told = new WeakMap<object, PadInput>()

const Pad: ClientModule<null, PadInput> = (_props, surface) => {
  const { Box } = surface.elements
  const view = { isAway: !surface.isWindowFocused, isStill: surface.isMotionReduced }
  const last = told.get(surface)
  if (last === undefined) {
    const sum = (): PadInput => told.get(surface)!
    const tell = (more: Partial<PadInput>): void => {
      const now: PadInput = { ...sum(), isView: false, ...more }
      told.set(surface, now)
      surface.post(now)
    }
    const first: PadInput = { fires: 0, ups: 0, downs: 0, x: -1, y: -1, isKeys: false, isView: true, ...view }
    told.set(surface, first)
    surface.onPointer(p => {
      const s = sum()
      if (p.type === 'down') tell({ fires: s.fires + 1, x: p.x, y: p.y, isKeys: false })
      else if (p.type === 'move' && s.fires + s.ups + s.downs > 0 && (p.x !== s.x || p.y !== s.y)) tell({ x: p.x, y: p.y, isKeys: false })
    })
    surface.onKey(k => {
      if (k.key === 'up' || k.key === 'w') tell({ ups: sum().ups + 1, isKeys: true })
      else if (k.key === 'down' || k.key === 's') tell({ downs: sum().downs + 1, isKeys: true })
      else if (k.key === ' ' || k.key === 'space' || k.key === 'return') tell({ fires: sum().fires + 1, isKeys: true })
    })
    surface.setState(first)
    surface.post(first)
  } else if (last.isAway !== view.isAway || last.isStill !== view.isStill) {
    const now: PadInput = { ...last, ...view, isView: true }
    told.set(surface, now)
    surface.post(now)
  }
  return <Box width="100%" height="100%" />
}

export default Pad
