export type SwarmEventKind = 'start' | 'say' | 'tool' | 'file' | 'step' | 'message' | 'done' | 'failed'

/** One thing that happened, as the timeline replays it. */
export type SwarmEvent = {
  at: number
  kind: SwarmEventKind
  /** The agent it happened to, or that did it; `main` for the main session. */
  id: string
  /** What it was: a task's title, a tool and its target, a path, a step's note. */
  text: string
  type?: string
  done?: number
  total?: number
  /** Which call this was, so its end can find it. */
  n?: number
  /** All of it: a whole command or path, an agent's instructions, its answer. */
  full?: string
  model?: string
  ms?: number
  isError?: boolean
  /** Tokens the request that said this used. */
  tokens?: number
}

/** One of the crew at the curtain call. */
export type SwarmActor = { id: string; type: string; title: string; status: 'done' | 'failed' }

/** The curtain call: `finale` once all is done, `bye` as new work begins, `off` when the person asked for the hive back. */
export type SwarmShow = { kind: 'finale' | 'bye' | 'off'; since: number; cast: SwarmActor[] }

declare module 'claude-code' {
  interface PluginState {
    swarm: {
      events: SwarmEvent[]
      /** How many events the view shows, or null while it is live. */
      cursor: number | null
      isPlaying: boolean
      /** Counts the frames drawn while something moves. */
      frame: number
      /** `solo` shows the main session alone, until an agent starts. */
      mode: 'swarm' | 'solo'
      /** The sample run is on, in place of the session's own. */
      isDemo: boolean
      /** The hive is open, so another mod's agents panel can stay shut. */
      isOpen: boolean
      /** When the run on show began: agents who finished before it have left the hive. 0 shows them all. */
      act: number
      show: SwarmShow | null
      /** The cell whose page is open: an agent's id, `main`, or a kind of agent; null for the hive. */
      picked: string | null
      over: string | null
      /** Parts of the page opened out: `brief`, `answer` or a call's number. */
      unfolded: string[]
    }
  }
}
