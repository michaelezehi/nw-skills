export type SwarmEventKind = 'start' | 'tool' | 'file' | 'step' | 'message' | 'done' | 'failed'

/** One thing that happened, as the timeline replays it. */
export type SwarmEvent = {
  at: number
  kind: SwarmEventKind
  /** The agent it happened to, or that did it. */
  id: string
  /** What it was: a task's title, a tool and its target, a path, a step's note. */
  text: string
  type?: string
  done?: number
  total?: number
}

declare module 'claude-code' {
  interface PluginState {
    swarm: {
      events: SwarmEvent[]
      /** How many events the view shows, or null while it is live. */
      cursor: number | null
      isPlaying: boolean
      /** Counts the frames drawn while something moves. */
      frame: number
    }
  }
}
