// The colours tables and charts draw in. Every value is one a 256-colour terminal has exactly,
// so nothing shifts there.
import type { ThemeName, Variant } from '../types'

export type Theme = {
  /** The header's fill and the frame. */
  head: string
  frame: string
  /** The first column, which names the row. */
  name: string
  code: string
  /** A chart's bars, in order. */
  series: readonly string[]
}

export const THEMES: Readonly<Record<ThemeName, Theme>> = {
  aurora: { head: '#5fd7d7', frame: '#5f8787', name: '#afffff', code: '#87d7ff', series: ['#5fd7af', '#5fd7ff', '#af87ff', '#ff87d7', '#ffd75f', '#ff875f'] },
  ocean: { head: '#5fafff', frame: '#5f87af', name: '#afd7ff', code: '#87ffff', series: ['#5fafff', '#5fd7ff', '#5fffff', '#87afff', '#5f87ff', '#afd7ff'] },
  sunset: { head: '#ffaf5f', frame: '#af875f', name: '#ffd7af', code: '#ffaf87', series: ['#ffaf5f', '#ff875f', '#ff5f87', '#ff87d7', '#d787ff', '#ffd75f'] },
  forest: { head: '#87d787', frame: '#5f875f', name: '#d7ffaf', code: '#afd787', series: ['#87d787', '#5faf5f', '#afd75f', '#d7d75f', '#5fd7af', '#87afaf'] },
  mono: { head: '#d0d0d0', frame: '#767676', name: '#ffffff', code: '#bcbcbc', series: ['#eeeeee', '#bcbcbc', '#949494', '#d0d0d0', '#a8a8a8', '#808080'] },
}

export const VARIANTS: readonly Variant[] = ['airy', 'stripes', 'cards']

export const INK = '#000000'
export const FG = '#eeeeee'
export const MUTED = '#8a8a8a'
export const RULE = '#444444'
export const DASH = '#585858'
export const STRIPE = '#262626'
export const TRACK = '#303030'

export type Tone = 'good' | 'bad' | 'wait' | 'live'

/** A status word's own colours, the same in every theme: they carry meaning. */
export const TONES: Readonly<Record<Tone, string>> = { good: '#5fd7af', bad: '#ff8787', wait: '#ffd75f', live: '#5fd7ff' }

const WORDS: readonly [Tone, RegExp][] = [
  ['good', /^(✓|✔|✅|yes|ok|done|pass(ed|es|ing)?|live|ready|complete(d)?|merged|shipped|fixed|approved|success)$/i],
  ['bad', /^(✗|✘|✕|❌|no|fail(ed|s|ing)?|error|blocked|broken|missing|down|rejected|critical)$/i],
  ['wait', /^(pending|queued|waiting|next|todo|to do|needs you|needs review|in review|warning|partial|skipped|not run)$/i],
  ['live', /^(running|in progress|active|now|building|deploying|open)$/i],
]

/** The tone of a cell that is a status and nothing else, or null. */
export function toneOf(cell: string): Tone | null {
  const word = cell.trim().replace(/^[✓✔✅✗✘✕❌]\s+(?=\S)/u, '').replace(/[.!]$/, '')
  return WORDS.find(([, re]) => re.test(word))?.[0] ?? null
}
