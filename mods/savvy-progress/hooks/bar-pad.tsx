// The invisible layer over the progress bar that hears a click: a Button cannot hold a picture.
import type { ClientModule } from 'claude-code'

const BarPad: ClientModule<null, true> = (_props, surface) => {
  const { Box } = surface.elements
  if (surface.state === undefined) {
    let clicks = 0
    surface.onPointer(p => {
      if (p.type === 'down') surface.post(++clicks)
    })
    surface.setState(true)
  }
  return <Box width="100%" height="100%" />
}

export default BarPad
