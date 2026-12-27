// Which cell of the hive a terminal cell falls in.
export type Seat = { key: string; x: number; y: number }

const SIN60 = Math.sqrt(3) / 2

export function cellAt(seats: readonly Seat[], r: number, column: number, row: number): string | null {
  const x = column + 0.5
  const y = row * 2 + 1
  for (const s of seats) {
    const up = Math.abs(y - s.y)
    if (up <= r * SIN60 && Math.abs(x - s.x) <= r - up / (2 * SIN60)) return s.key
  }
  return null
}
