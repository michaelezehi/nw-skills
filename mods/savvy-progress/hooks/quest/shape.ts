// The two ways the quest is shown: a small square left of the words, or a strip as wide as the
// panel. The square has a crab and a castle of its own, drawn for its size.

export type Shape = {
  /** The land, in pixels, and how many columns of it are on show. */
  w: number
  h: number
  columns: number
  isWide: boolean
}

/** A square on screen: a cell is twice as tall as it is wide. It is as high as the words beside it. */
export const SQUARE: Shape = { w: 34, h: 16, columns: 16, isWide: false }

export const WIDE_LEAST = { columns: 44, rows: 8 }
/** Wider would only be more sky. */
export const WIDE_MOST = { columns: 120, rows: 10 }

export const wideOf = (columns: number, rows: number): Shape => {
  const w = Math.min(WIDE_MOST.columns, columns)
  return { w, h: rows * 2, columns: w, isWide: true }
}

export const isSame = (a: Shape, b: Shape): boolean => a.w === b.w && a.h === b.h && a.columns === b.columns

/** The crab's own measures: half its width with the claws, its height, and its run-up to the pole. */
export const bodyOf = (s: Shape): { half: number; tall: number; runUp: number; pace: number } => (s.isWide ? { half: 6, tall: 8, runUp: 13, pace: 1.2 } : { half: 3, tall: 4, runUp: 8, pace: 0.9 })

/** Where the crab stands while the land goes by. */
export const homeOf = (s: Shape): number => (s.isWide ? Math.max(13, Math.min(44, Math.round(s.w * 0.3))) : 9)
