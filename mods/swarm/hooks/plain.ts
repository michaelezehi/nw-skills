// Colours for a terminal held to 256 of them.
const LEVELS = [0, 95, 135, 175, 215, 255]
const near = new Map<number, number>()

/**
 * The closest of the 256 colours a plainer terminal has. The nearest by number is often a grey,
 * which turns a night sky to mud, so a colour with a hue keeps one.
 */
export function plain(color: number): number {
  const known = near.get(color)
  if (known !== undefined) return known
  const c = [(color >> 16) & 255, (color >> 8) & 255, color & 255] as const
  const isHued = Math.max(...c) - Math.min(...c) > 14
  let best = 0
  let least = Infinity
  const offer = (r: number, g: number, b: number): void => {
    const [dr, dg, db] = [r - c[0], g - c[1], b - c[2]]
    // How far apart the channels sit matters more than how bright they are.
    const lean = (dr - dg) ** 2 + (dg - db) ** 2 + (db - dr) ** 2
    const far = dr * dr + dg * dg + db * db + lean * 0.8 + (isHued && r === g && g === b && r > 0 ? 9000 : 0)
    if (far < least) [least, best] = [far, (r << 16) | (g << 8) | b]
  }
  for (const r of LEVELS) for (const g of LEVELS) for (const b of LEVELS) offer(r, g, b)
  if (!isHued) for (let v = 8; v < 240; v += 10) offer(v, v, v)
  if (near.size > 4000) near.clear()
  near.set(color, best)
  return best
}
