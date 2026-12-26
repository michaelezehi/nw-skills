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
  /** The pastel variant: two row fills that take turns, and one deep colour for the header. The words on a row are all near-black. */
  pastel: { deep: string; rows: readonly [string, string] }
}

export const THEMES: Readonly<Record<ThemeName, Theme>> = {
  aurora: { head: '#5fd7d7', frame: '#5f8787', name: '#afffff', code: '#87d7ff', series: ['#5fd7af', '#5fd7ff', '#af87ff', '#ff87d7', '#ffd75f', '#ff875f'], pastel: { deep: '#5546b8', rows: ['#dcd6f7', '#c9f0e4'] } },
  ocean: { head: '#5fafff', frame: '#5f87af', name: '#afd7ff', code: '#87ffff', series: ['#5fafff', '#5fd7ff', '#5fffff', '#87afff', '#5f87ff', '#afd7ff'], pastel: { deep: '#1f5a99', rows: ['#cfe8fc', '#cdf3ee'] } },
  sunset: { head: '#ffaf5f', frame: '#af875f', name: '#ffd7af', code: '#ffaf87', series: ['#ffaf5f', '#ff875f', '#ff5f87', '#ff87d7', '#d787ff', '#ffd75f'], pastel: { deep: '#a03c26', rows: ['#ffe1cc', '#ffd6e0'] } },
  forest: { head: '#87d787', frame: '#5f875f', name: '#d7ffaf', code: '#afd787', series: ['#87d787', '#5faf5f', '#afd75f', '#d7d75f', '#5fd7af', '#87afaf'], pastel: { deep: '#2c6339', rows: ['#dcefcf', '#f3efc9'] } },
  mono: { head: '#d0d0d0', frame: '#767676', name: '#ffffff', code: '#bcbcbc', series: ['#eeeeee', '#bcbcbc', '#949494', '#d0d0d0', '#a8a8a8', '#808080'], pastel: { deep: '#3f3f3f', rows: ['#e8e8e8', '#d2d2d2'] } },
}

export const VARIANTS: readonly Variant[] = ['pastel', 'airy', 'stripes', 'cards']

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

/** The same meanings on a pastel row, deep enough to carry white. */
export const DEEP_TONES: Readonly<Record<Tone, string>> = { good: '#1b7a50', bad: '#b3261e', wait: '#8a5a00', live: '#1a659e' }

/** What a cell's text draws in: on the terminal's own dark, or on a pastel row. */
export type Inks = { text: string; name: string; code: string; label: string; tones: Readonly<Record<Tone, string>>; onTone: string; bar: string; track: string }

export const darkInks = (t: Theme): Inks => ({ text: FG, name: t.name, code: t.code, label: MUTED, tones: TONES, onTone: INK, bar: t.series[0]!, track: TRACK })
/** No coloured words on a pastel: the fill is the colour, and near-black reads best on it. */
export const pastelInks = (t: Theme): Inks => ({ text: '#121212', name: '#121212', code: '#121212', label: '#3a3a3a', tones: DEEP_TONES, onTone: '#ffffff', bar: t.pastel.deep, track: '#ffffff' })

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
