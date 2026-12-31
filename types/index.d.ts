// What the process map keeps. The agent reports through the `progress` tool;
// live state (forms, permission prompts, subagents) comes from events.

/** As the agent sees it. `missed`: a later stage started while this one was never marked. */
export type StageStatus = 'ahead' | 'run' | 'done' | 'wait' | 'skipped' | 'missed'

export type Round = {
  verdict: string
  issues?: number
  note?: string
  at: number
  /** What was done with the remarks: shown dimmed under the round. */
  fixed?: string
  /** The refs of the decisions this round challenged. */
  disputes?: string[]
  /** The refs of the decisions this round looked at (`covers`): each is marked reviewed with its verdict. */
  covers?: string[]
}

/** One of the options weighed for a decision: the chosen one(s) flagged. */
export type DecisionOption = {
  label: string
  description?: string
  isChosen?: boolean
}

export type ItemKind = 'need' | 'answer' | 'decision' | 'status'

export type CardItem = {
  kind: ItemKind
  /**
   * A stable id within its task (n1, n2…) for any item but a decision, which its `ref` names: the panel's rows and
   * «?» name an item by it, as its place in the stage shifts when old notes are trimmed. Given on read when absent.
   */
  id?: string
  text: string
  why?: string
  rejected?: string
  /** The user's own note on a decision they made in a form (its `annotations`): theirs, apart from the agent's `why`. */
  userNote?: string
  /**
   * Whose decision: the user's or the agent's. `po`: stored by 0.4 and earlier, read as `user`. A decision stored
   * before 0.7 may have none: shown as «no author».
   */
  by?: 'user' | 'agent' | 'po'
  /** A decision's stable id within its task (D1, D2… or the agent's own): the agent names it to change the decision. */
  ref?: string
  /** A decision's options, as a form offered them or the agent weighed them (at most 6). */
  options?: DecisionOption[]
  /** The ref of the decision this one replaced. */
  replaces?: string
  /** A decision a later one replaced: that one's ref and when; no longer in force. */
  replacedBy?: string
  replacedAt?: number
  /** When a review round challenged this decision; a decision that replaces it, or a later `upheld`, settles it. */
  disputedAt?: number
  /** When the agent kept a challenged decision after the review (`upheld`): the challenge is settled; «?» says so. */
  upheldAt?: number
  /** Why the agent kept it then: shown apart from the decision's own `why`, which it fills only when there is none. */
  upheldWhy?: string
  /** When a review round looked at this decision (`covers`), and that round's verdict. */
  reviewedAt?: number
  reviewVerdict?: string
  /** An answer or a decision the user gave in a form (AskUserQuestion), not the agent's answer to their question. */
  isFormAnswer?: true
  /**
   * A request closed with its stage while no answer to it was recorded (with `isDone`): its card says so in orange, as
   * the log does, until the agent records its answer with `need_done` and its id, or asks it again in the same words
   * on any stage of the task. Kept on the request: never worked out again from the log.
   */
  isClosedUnanswered?: true
  isDone?: boolean
  at: number
  explain?: string
}

export type AgentRun = {
  key: string
  label: string
  /** `failed`: the agent stopped or failed. Only one at work (`run`) shows: the head says the agent works. */
  status: 'run' | 'done' | 'failed'
  startedAt: number
  endedAt?: number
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
  /** When the agent last went back to it: a stage at work again counts its running time from there. */
  returnedAt?: number
  /**
   * The map closed it by itself (`done`: another stage started, its parent was marked done, the list took up other
   * work) or passed it over as not needed (`skipped`, an optional stage): shown in orange, unlike a skip of the agent's.
   */
  isAutoClosed?: boolean
  /** Closed by the map because its parent stage was marked done while it still ran or waited (with `isAutoClosed`). */
  isClosedWithParent?: true
  /**
   * Closed by the map because the agent's own list took up other work while this item of it was still open (with
   * `isAutoClosed`): the list stayed a task of its own.
   */
  isClosedForOtherWork?: true
  /** Skipped because its parent stage was skipped or dropped: taken up later, it is no return; ahead again with the parent. */
  isSkippedWithParent?: true
  /** Dropped from the plan on purpose (`drop`): shown as skipped, not counted as a deviation. */
  isDropped?: boolean
  /** Its substages run side by side: none is missed or closed because another one started. */
  isParallel?: boolean
  /** Set in the plan, after the fact: not news for «what changed». */
  isBackfill?: boolean
  /** A stage where the user decides: the first one ahead is their next stop. */
  isStop?: boolean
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

/**
 * What a log entry is about, as the panel tells entries apart: a stage started, done or waiting; a review round; a
 * stage missed, gone back to, closed by the map, dropped from the plan or off it; a request, a request closed with its
 * stage before an answer, the answer to such a request recorded later, a decision, an answer; the end of the agent's
 * turn. `failed`, a subagent that failed, only an older log has: such an entry is dropped when it is read.
 */
export type FeedKind =
  | 'start'
  | 'done'
  | 'wait'
  | 'round'
  | 'missed'
  | 'return'
  | 'closed'
  | 'dropped'
  | 'offPlan'
  | 'need'
  | 'needClosed'
  | 'needAnswered'
  | 'decision'
  | 'answer'
  | 'failed'
  | 'turn'

export type FeedItem = {
  at: number
  text: string
  /**
   * What the entry is about. Entries written before kinds were kept are read from the flags and the sign they carry
   * (see `legacyKind` in model.ts); the flags themselves are no longer kept.
   */
  kind?: FeedKind
  /**
   * Shown in orange: a stage missed (`missed`) or closed by the map (`closed`), a request closed with its stage before an
   * answer was recorded (`needClosed`). A return, a stage off the plan and a round are never in orange; the agent still
   * hears of a return and a stage off the plan (see `isDeviationEntry` in model.ts).
   */
  isWarn?: boolean
  /** The stage it is about: a row of «what changed» opens its card. */
  stage?: string
  /**
   * The request a `needClosed` or `needAnswered` entry is about, by its id (n1…). An entry a 0.8 pre-release build
   * wrote, with none, is matched to its request when its task is read, from the stored board or from a file, until it
   * is written back with the id, or with `-` where it matched none (`NO_REQUEST` in model.ts): never matched again.
   */
  need?: string
}

/** A document of the task (a brief, a prototype, a spec) on the line of documents in the task's head. */
export type TaskDoc = {
  id: string
  name: string
  /** `ahead`: not yet; `run`: in progress; `done`. */
  status: 'ahead' | 'run' | 'done'
  /** The verdict of its last review. */
  verdict?: string
  /** Where it is: an https address is drawn as a link (http too in a terminal), a local path as plain text. */
  url?: string
}

export type Task = {
  id: string
  title: string
  goal?: string
  result?: string
  next?: string
  /** When `next` was last written: while the agent works, the head says it only if no stage moved and you did nothing since. */
  nextAt?: number
  /** The act of yours (its time) the agent was last asked its next step after: once per act. */
  askedAt?: number
  file?: string
  stages: Stage[]
  updatedAt: number
  lastMarkAt: number
  /** The agent's answers to «?» on the other rows of the task's head, each under its own row. */
  explains?: { [row in HeadRow]?: string }
  /** The stage the answer to «?» on «your next decision» is about: it goes once the next stop is another stage. */
  explainStop?: string
  /**
   * Where «what changed» counts from: the user's last act here before an absence, or their «mark as read». While
   * «while you were away» shows, a form answer or a message does not move it.
   */
  seenAt?: number
  /**
   * When the user first acted while «while you were away» showed (they came back): a chat message 10 minutes or
   * more after that, with no absence between, clears the block.
   */
  backAt?: number
  /** What happened, newest last: the log view. */
  feed?: FeedItem[]
  /** The skill whose stages the plan took in, and those stages. */
  skill?: string
  skillStages?: SkillStage[]
  /** The task's documents, in the order the agent first named them. */
  docs?: TaskDoc[]
  /** What the task is and the way the agent recommends, for someone back after hours; when the agent last set it. */
  summary?: string
  summaryAt?: number
  /** The main risks, one line. */
  risks?: string
  /** One line on what others (competitors, best practice) do and what we take, and where that research is. */
  research?: string
  researchUrl?: string
  /**
   * Built by the map from the agent's own task list (TodoWrite, TaskCreate, the app's plan list, an approved plan)
   * while the agent keeps no plan of its own on the map: no file, dropped once the agent makes a plan.
   */
  isAuto?: boolean
  /**
   * The items of the lists that stayed tasks of their own when this list took up other work, every such list since
   * this one began: each item as the agent's tool sent it then, its name and its status (`items`, once per item), and
   * their stage ids (`ids`, `todo-<id>`). An item of a later whole list with the same name and status is left out, no
   * more of them than there are here; one with another status, or one more of a name, is new work. An item of
   * TaskCreate or TaskUpdate is left out by its id alone. Kept until a whole list comes with none of these names and
   * none of this one's.
   */
  retired?: { items: { name: string; status: 'ahead' | 'run' | 'done' }[]; ids: string[] }
}

/**
 * A row of the task's head that «?» can ask about (the title has none): `t:<task>:<row>`. The summary, the documents
 * line, the line of «while you were away», risks, known approaches, the goal, the next step and your next decision.
 */
export type HeadRow = 'sum' | 'docs' | 'away' | 'risks' | 'research' | 'goal' | 'next' | 'stop'

/** A stage a skill declares for the map. */
export type SkillStage = {
  id: string
  name: string
  parent?: string
  cycle?: boolean
  maxRounds?: number
  optional?: boolean
  parallel?: boolean
  /** A stage where the user decides (`{stop}`). */
  stop?: boolean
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
  /**
   * A form where the user decides (`metadata.source` "decision") and the task its answer goes to: while it is open, a
   * stage of that task where the user decides and that waits on its own is one request with it.
   */
  isDecision?: true
  taskId?: string
}

export type Live = {
  needs: LiveNeed[]
  status: 'busy' | 'waiting' | 'idle'
  /** When the user last acted here: a typed prompt or an answered form. */
  seenAt: number
  /**
   * Where a «?» (explain) request was sent from and is not answered yet: the row's key, or, for a row shown in a
   * second place, that place's key (`log:` or `need:` and the row's key), so «explaining…» shows under the
   * row that was asked.
   */
  asked: string[]
  /**
   * Where each row was last asked about, by the row's key: the place's key as in `asked`. The agent's answer shows
   * there alone, so a decision drawn in two places does not repeat it.
   */
  askedWhere?: Record<string, string>
  /** When the user typed: tells a restore whether the user's last act was a message. */
  prompts?: number[]
  /**
   * The first line of the user's latest message of four words or more: names a task the map builds from the agent's
   * own list, and renames it when the list takes up other work.
   */
  lastPrompt?: string
  /** When the session last went idle: the agent's turn ended there, whether or not the map heard its reply. */
  idleAt?: number
  /** Requests the user opened from the panel: seen, so they stop pulsing. */
  seenNeeds?: string[]
  /**
   * Tasks past what the session stores even cut short: no call for them is recorded in this session, and the panel
   * says so under the task's title. The latest ten.
   */
  fullTasks?: string[]
}

export type PanelUi = {
  expanded: string[]
  explain?: string
  showOther: boolean
  /** The task the user chose to look at; none: the one the agent works on. */
  viewId?: string
  /**
   * The row a «→» row took the user to last: a stage (`s:task:stage`) or an item on its card (`d:…`, `i:…`). It is
   * tinted, and a Button of its own lets the pane scroll to it, until the next toggle or a press on it.
   */
  jump?: string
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
