// Tracker: a ```tracker fence in a reply, drawn as a progress card.

export type Status = 'done' | 'active' | 'queued'

export type Step = {
  status: Status
  n: number
  title: string
  /** The right-side badge, brackets dropped. */
  badge: string
  /** Indented lines under the step, shown when it is open. */
  detail: string[]
}

export type Tracker = {
  status: Status
  title: string
  /** The header's right side, such as `3 / 3 done · 100%`. */
  count: string
  /** The one metric line under the bar. */
  metrics: string
  steps: Step[]
}

declare module 'claude-code' {
  interface PluginState {
    tracker: {
      /** Step indexes whose open state the person flipped, per fence. */
      flipped: number[]
      /** The newest tracker fence's source: every other one folds to a line. */
      latest: string
      /** Older cards the person opened, one value per fence. */
      isOpen: boolean
    }
  }
}
