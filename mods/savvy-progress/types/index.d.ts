export type Phase = 'plan' | 'design' | 'delegate' | 'review' | 'close'

export type PlannedTask = {
  title: string
  tier: string
  after: number[]
  /** Where a step the driver does itself stands, when the reporter says. */
  state?: 'queued' | 'running' | 'done'
}

export type Flow = {
  title: string
  total: number
  done: number
  running: number
  phase: Phase
  isFinished: boolean
  tasks: PlannedTask[]
  /** When the plan last had news: a report, or an agent starting. */
  touchedAt?: number
}

export type AgentStatus = 'running' | 'done' | 'failed'

export type AgentRun = {
  id: string
  agentId?: string
  type: string
  description: string
  model: string
  effort?: string
  status: AgentStatus
  startedAt: number
  /** When it last finished a request or a tool call. */
  seenAt?: number
  endedAt?: number
  contextTokens: number
  contextMax: number
  tokens: number
  costUsd: number
  steps: number
  round: number
  /** Self-reported by the worker through the `step` tool. */
  stepDone?: number
  stepTotal?: number
  stepNote?: string
  /** The call it is in now, in plain words, or that it is thinking. */
  doing?: string
  /** The run's final answer, capped; what its digest is cut from. */
  report?: string
  /** Sent with the worker's last `step`; each wins over the report. */
  summary?: string
  followUp?: string
}

export type LandName = 'space' | 'reef' | 'meadow' | 'city'

/** The moving picture in the free space at the foot of the pane. */
export type SceneState = {
  /** What the person chose: a place, `auto` for one that suits the work, or none. */
  pick: LandName | 'auto' | 'off'
  land: LandName
  score: number
  /** Closed from the pane; one line stays to open it. */
  isShut?: boolean
  isPlayed?: boolean
  /** What the crab is up to while nobody works, and whether the person turned that off. */
  act?: string
  /** Moves when an act is asked for, so the pane draws again. */
  tick?: number
  isIdleOff?: boolean
  /** The quest in the activity panel is turned off. */
  isQuestOff?: boolean
  /** It takes the panel's full width, not the small square. */
  isQuestWide?: boolean
}

export type Panel = {
  isCompact: boolean
  isDoneCollapsed: boolean
  /** The person opened what a short pane had folded: it stays open though it must scroll. */
  isKept?: boolean
  autoOpenedFor: string
  /** Closed by hand: the panel stands as a slim strip until opened again. */
  isStrip?: boolean
  /** The rows of the board above the prompt are folded away. */
  isBoardFolded?: boolean
  /** The activity panel's list of finished calls is open; folded unless asked for. */
  isLogOpen?: boolean
  /** Finished runs whose card is open to show its digest. */
  expanded: string[]
}

/** One file read, written or git action, as the strip under the agents lists it. */
export type FileTouch = {
  id: number
  kind: 'read' | 'write' | 'git' | 'failed'
  text: string
  at: number
}

export type FilesStrip = {
  log: FileTouch[]
  lastAt: number
  /** Kept open and taller until pressed again. */
  more: boolean
  /** The last touch when the person hid the strip; a newer one opens it again. */
  dismissedId: number
  tick: number
}

/** One main-thread tool call, as the pane's activity list shows it. */
export type MainCall = {
  id: string
  tool: string
  label: string
  /** The command itself, when the label is its description. */
  detail?: string
  at: number
  ms: number
  isError: boolean
  isWrite: boolean
  /** Sent to the background: the call is over, its process may not be. */
  isBackground?: boolean
}

/** What the main thread does between its calls, read off the response as it streams. */
export type MainPhase = {
  kind: 'asking' | 'thinking' | 'writing' | 'calling'
  /** The tool whose arguments are being written, for `calling`. */
  tool?: string
  at: number
}

export type MainThread = {
  isBusy: boolean
  turnAt: number
  lastTurnMs: number
  active: MainCall[]
  log: MainCall[]
  phase?: MainPhase
  /** This turn's finished calls and how many of them failed; the log keeps only the newest. */
  calls?: number
  failed?: number
  /** The last turn was cut short, not answered. */
  isStopped?: boolean
  tick: number
}

declare module 'claude-code' {
  interface PluginState {
    'savvy-progress': {
      flow: Flow | null
      agents: AgentRun[]
      panel: Panel
      now: number
      files: FilesStrip
      main: MainThread
      scene: SceneState
    }
  }
}
