// What the process map keeps. The agent reports through the `progress` tool;
// live state (forms, permission prompts, subagents) comes from events.

/** As the agent sees it. `missed`: a later stage started while this one was never marked. */
export type StageStatus = 'ahead' | 'run' | 'done' | 'wait' | 'skipped' | 'missed'

export type Round = {
  verdict: string
  issues?: number
  note?: string
  /** A spot check after the last round: shown, never counted as a round. */
  isPoint?: boolean
  at: number
}

export type ItemKind = 'need' | 'answer' | 'decision' | 'status'

export type CardItem = {
  kind: ItemKind
  text: string
  why?: string
  rejected?: string
  /** Whose decision: the user's or the agent's. `po`: stored by 0.4 and earlier, read as `user`. */
  by?: 'user' | 'agent' | 'po'
  isDone?: boolean
  at: number
  explain?: string
}

export type AgentRun = {
  key: string
  label: string
  /** `failed`: the agent stopped or failed: shown in orange. */
  status: 'run' | 'done' | 'failed'
  startedAt: number
  endedAt?: number
  /** The first line of the agent's report. */
  result?: string
}

export type Cycle = { max?: number; rounds: Round[] }

export type Stage = {
  id: string
  name: string
  parent?: string
  status: StageStatus
  note?: string
  isOffPlan?: boolean
  isOptional?: boolean
  isReturn?: boolean
  isAutoClosed?: boolean
  /** Dropped from the plan on purpose (`drop`): shown as skipped, not counted as a deviation. */
  isDropped?: boolean
  /** Its substages run side by side: none is missed or closed because another one started. */
  isParallel?: boolean
  /** Set in the plan, after the fact: not news for «what changed». */
  isBackfill?: boolean
  /** Brought into the plan by the skill that runs. */
  isFromSkill?: boolean
  cycle?: Cycle
  agents: AgentRun[]
  items: CardItem[]
  at?: number
  /** When work on it began: its first run or wait, kept through a return. */
  startedAt?: number
  /** When it was done; cleared when it runs again. */
  endedAt?: number
  explain?: string
}

export type FeedItem = {
  at: number
  text: string
  isWarn?: boolean
  /** The stage it is about: a row of «what changed» opens its card. */
  stage?: string
  /** What a turn of the agent came to. */
  isTurn?: boolean
  /** The map closed a stage itself because another began: the agent hears of it. Entries before 0.5 lack it. */
  isAutoClose?: boolean
}

/** The first line of an answer of the agent: what the turn came to. */
export type TurnNote = { at: number; text: string }

export type Task = {
  id: string
  title: string
  goal?: string
  result?: string
  next?: string
  file?: string
  stages: Stage[]
  updatedAt: number
  lastMarkAt: number
  explain?: string
  /** When the user last looked at this task: «what changed» counts from here. */
  seenAt?: number
  /** What happened, newest last: the log view. */
  feed?: FeedItem[]
  turns?: TurnNote[]
  /** The skill whose stages the plan took in, and those stages. */
  skill?: string
  skillStages?: SkillStage[]
}

/** A stage a skill declares for the map. */
export type SkillStage = {
  id: string
  name: string
  parent?: string
  cycle?: boolean
  maxRounds?: number
  optional?: boolean
  parallel?: boolean
}

export type Board = {
  tasks: Task[]
  /** The task the agent works on. */
  activeId?: string
  /** A skill that just started, waiting for the plan it shapes. */
  skill?: { name: string; stages: SkillStage[]; at: number }
  /** Tasks the board no longer keeps whole: each lives on in its progress.json. */
  archive?: { id: string; title: string; file?: string; at: number }[]
}

export type LiveNeed = {
  key: string
  text: string
  since: number
  kind: 'form' | 'permission'
}

export type Live = {
  needs: LiveNeed[]
  status: 'busy' | 'waiting' | 'idle'
  /** When the user last acted here: a typed prompt or an answered form. */
  seenAt: number
  /** Kept for values stored by 0.1.x; the log now lives in each task. */
  feed?: FeedItem[]
  /** Rows whose «?» (explain) request was sent and is not answered yet. */
  asked: string[]
  /** When the user typed: tells a request left open after the user answered. */
  prompts?: number[]
  /** Requests the user opened from the panel: seen, so they stop pulsing. */
  seenNeeds?: string[]
}

export type PanelUi = {
  open?: string
  expanded: string[]
  cycles: string[]
  explain?: string
  showOther: boolean
  /** The task the user chose to look at; none: the one the agent works on. */
  viewId?: string
}

declare module 'claude-code' {
  interface PluginState {
    'process-map': {
      board: Shaped<Board>
      live: Shaped<Live>
      ui: Shaped<PanelUi>
      now: number
    }
  }
}
