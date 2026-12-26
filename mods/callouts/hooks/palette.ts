// The colours callouts draw with: the palette picked in Devdeck, read from its theme.json,
// each token checked on its own. A copy of the devdeck mod's reader, so neither needs the other.
import type { CalloutKind, Palette } from '../types'

export const DEFAULT_PALETTE: Palette = {
  accent: '#fde047',
  activity: '#f5a524',
  text: '#ecebe4',
  muted: '#8a887f',
  line: '#3d3c38',
  error: '#f87171',
}

/**
 * Text on a filled chip or button. Pure black: on a 256-colour terminal an off-black like
 * #1c1b19 rounds to olive (#5f5f00), which cannot be read on yellow or violet.
 */
export const INK = '#000000'

/** The card's own fill and its quiet lines: exact greys, which every colour depth keeps grey. */
export const CARD = '#1c1c1c'
export const LINE = '#585858'
/** Behind a field, so it reads as a place to type. */
export const FIELD = '#303030'

/** A near-grey colour as the exact grey beside it, so 256 colours cannot tint it. */
export function neutral(hex: string): string {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  if (Math.max(r, g, b) - Math.min(r, g, b) > 14) return hex
  const v = Math.round((r + g + b) / 3).toString(16).padStart(2, '0')
  return `#${v}${v}${v}`
}

/** The question tier's fill: ASK, INPUT and the REVIEW outline. */
export const VIOLET = '#a78bfa'

/** The colour a callout draws in: yellow for what blocks, violet for questions and reviews. */
export function fillOf(kind: CalloutKind, palette: Palette): string {
  return kind === 'ask' || kind === 'input' || kind === 'review' ? VIOLET : palette.accent
}

const TOKENS = Object.keys(DEFAULT_PALETTE) as (keyof Palette)[]
const HEX = /^#[0-9a-fA-F]{6}$/
const THEME_FILE = 'devdeck/theme.json'

export function themePath(xdgConfigHome: string | undefined, home: string | undefined): string | null {
  if (xdgConfigHome?.startsWith('/')) return `${xdgConfigHome.replace(/\/+$/, '')}/${THEME_FILE}`
  if (home?.startsWith('/')) return `${home.replace(/\/+$/, '')}/.config/${THEME_FILE}`
  return null
}

export function parsePalette(text: string | null): Palette {
  let raw: unknown = null
  try {
    raw = text === null ? null : JSON.parse(text)
  } catch {
    raw = null
  }
  const colors = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).colors : null
  const given = typeof colors === 'object' && colors !== null ? (colors as Record<string, unknown>) : {}
  const out = { ...DEFAULT_PALETTE }
  for (const token of TOKENS) {
    const value = given[token]
    if (typeof value === 'string' && HEX.test(value)) out[token] = value.toLowerCase()
  }
  return out
}
