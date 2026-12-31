// The `progress` tool as the agent sees it: its input, its description and its schema. Words for the agent, in
// English whatever the interface speaks.

export type StageDef = {
  id: string
  name: string
  parent?: string
  cycle?: boolean
  maxRounds?: number
  optional?: boolean
  /** Its substages run side by side. */
  parallel?: boolean
  /** Fills in work already done: set as is, with no missed stages and no news. */
  status?: 'run' | 'done' | 'wait' | 'skipped' | 'ahead'
  text?: string
  /** The id this stage had before: a rename keeps its history. */
  from?: string
  /** A stage where the user decides: the first one ahead shows as their next stop. */
  stop?: boolean
}

export type ProgressInput = {
  op: 'plan' | 'stage' | 'round' | 'note' | 'explain' | 'doc'
  task?: string
  title?: string
  goal?: string
  result?: string
  next?: string
  file?: string
  stages?: StageDef[]
  drop?: { id: string; reason: string }[]
  id?: string
  name?: string
  parent?: string
  status?: 'run' | 'done' | 'wait' | 'skipped' | 'ahead'
  /** Why a stage is skipped, as older callers pass it: `text` says it now. Read, never offered. */
  reason?: string
  verdict?: string
  issues?: number
  /** A spot check, as an older agent may still mark a round: accepted, counted as any round, not described any more. */
  point?: boolean
  kind?: 'need' | 'need_done' | 'answer' | 'decision' | 'status'
  text?: string
  why?: string
  rejected?: string
  /** `po`: a legacy value that 0.4 and earlier stored for the user; read as `user`. Required for a new decision; never changed. */
  by?: 'user' | 'agent' | 'po'
  /** A decision's id: names one recorded before. A new decision has none: the map gives it D1, D2…; a ref it lacks is refused. */
  ref?: string
  /** With `ref` and `why`: the agent keeps a decision a review challenged; the challenge is settled. */
  upheld?: boolean
  /** For op `doc`: where the document is. */
  url?: string
  row?: string
  /** For a new decision, or with `ref` for one that replaces none yet: the ref of the decision it replaces. */
  replaces?: string
  /** For a decision: the options weighed, the chosen one(s) flagged (`isChosen` as stored is read too). */
  options?: { label?: string; description?: string; chosen?: boolean; isChosen?: boolean }[]
  /**
   * For op `round`: what was done with the remarks, the decisions it challenged and the decisions it looked at (`covers`:
   * each is marked reviewed with the round's verdict). `checked` and `who` (what was reviewed, by whom) an older agent
   * may still send: accepted, not kept, and not described any more.
   */
  checked?: string
  who?: string
  fixed?: string
  disputes?: string[]
  covers?: string[]
  /** On any op: what the task is and the way recommended, the main risks, the known approaches and where that research is. */
  summary?: string
  risks?: string
  research?: string
  researchUrl?: string
}

export const DESCRIPTION = [
  "Shows your progress on the user's process map, a panel beside the chat: the user sees which stage you are on. It shows only what you report: report each step as it happens, not at the end.",
  'op "plan": at the start of a task or a skill run, and whenever the plan changes. task (short id), title, goal (one line), result (where it is), file (absolute path of the task\'s own state file, in a folder of its own: STATUS.md, checklist.md, never a repository\'s README; mirrored to progress.json there and restored from it later: a task taken up again keeps its id), stages: every stage of the skill or plan in order, future ones too: {id, name, parent (substage; one level), cycle: true for a review loop, maxRounds, optional, parallel: true when its substages run side by side, stop: true where the user decides, status + text: work done before the map, set as it stands, from: the old id of a renamed stage}. drop: [{id, reason}]: a stage taken out on purpose, shown skipped with its reason. A skill that declares its stages adds those your plan leaves out; drop those that do not apply.',
  'op "stage": id, status run | done (top-level: text, its gist in one line) | wait (text: what you need from the user, one line) | skipped (text: why) | ahead; text: one line on what was done. A stage not in the plan needs name: the log notes it off the plan. Starting a stage while an earlier one is unmarked shows that one missed, except among a parallel stage\'s substages.',
  'Mark a stage run before you start a subagent for it: it counts as work of the stage marked run last.',
  'op "round": a finished round of a review loop: id (the cycle stage), verdict (PASS, REVISE…), issues (major remarks), text (the main remarks, one line), fixed (what you did about the remarks), disputes (refs it challenged), covers (refs it looked at; one not challenged again is settled). A remark you turn down is your decision (by agent).',
  'op "note": kind decision (text, why, rejected: why the other options lost, options: the variants weighed, the chosen flagged, by: user | agent, required; the reply names its ref, D1…) | answer (to the user\'s question) | status (a problem or a state) | need (what you need from the user; ask it with a form; the reply names its id, n1…) | need_done (id: n1… or text: the start of an open one; with neither, the only one open; ref: the decision that answered it; before marking its stage done). For other kinds id: the stage, default the one marked run last.',
  'ref names a decision recorded before: why, rejected and options refine it, its text and by stay; upheld: true with why keeps one a review challenged; replaces links it, after the fact, to the one it replaced. To change what was decided, record a new decision with replaces.',
  'op "doc": a task document (brief, prototype, spec…): id (its key), name, status ahead | run | done, verdict (of its last review), url. Same id again when it changes.',
  'Where the user decides (not permissions, logins, manual steps), ask with AskUserQuestion with metadata {source: "decision"}, or AskUserQuestion with metadata {source: "decision", replaces: "D3"} to replace one: the answer, their own words too, is recorded as their decision and the reply names its ref.',
  'op "explain": answers the panel\'s «explain» request: row (as the request names it), text: 1–2 plain lines in place of the unclear wording; more fully in the chat too.',
  'Every op also takes next (what you do now, one line, shown as "The agent is working: …"; pass it again as you move on, "" when done), summary (what the task is and the way you recommend, 1–2 sentences for someone back after hours; update it after each stage), risks (the main ones, one line), research (known approaches: how competitors and the field solve it, what you take; 2–3 sentences), researchUrl. Write in the language the user writes in.',
  'The map speaks to the user as "you" (the polite form where there is one), never about "the user", and is read at a glance: a stage name is 1–4 plain words; a text is one short line with the gist; no ids, file names or jargon. Reasons, alternatives and figures go into notes.',
].join('\n')

export const SCHEMA = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: ['plan', 'stage', 'round', 'note', 'explain', 'doc'] },
    task: { type: 'string', description: 'Default: the task you work on.' },
    title: { type: 'string' },
    goal: { type: 'string' },
    result: { type: 'string' },
    next: { type: 'string' },
    file: { type: 'string' },
    stages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          parent: { type: 'string' },
          cycle: { type: 'boolean' },
          maxRounds: { type: 'number' },
          optional: { type: 'boolean' },
          parallel: { type: 'boolean' },
          stop: { type: 'boolean' },
          status: { type: 'string', enum: ['run', 'done', 'wait', 'skipped', 'ahead'] },
          text: { type: 'string' },
          from: { type: 'string' },
        },
        required: ['id', 'name'],
      },
    },
    drop: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, reason: { type: 'string' } },
        required: ['id', 'reason'],
      },
    },
    id: { type: 'string' },
    name: { type: 'string' },
    parent: { type: 'string' },
    status: { type: 'string', enum: ['run', 'done', 'wait', 'skipped', 'ahead'] },
    verdict: { type: 'string' },
    issues: { type: 'number' },
    kind: { type: 'string', enum: ['need', 'need_done', 'answer', 'decision', 'status'] },
    text: { type: 'string' },
    why: { type: 'string' },
    rejected: { type: 'string' },
    by: { type: 'string', enum: ['user', 'agent'] },
    ref: { type: 'string' },
    replaces: { type: 'string' },
    upheld: { type: 'boolean' },
    options: {
      type: 'array',
      items: {
        type: 'object',
        properties: { label: { type: 'string' }, description: { type: 'string' }, chosen: { type: 'boolean' } },
        required: ['label'],
      },
    },
    fixed: { type: 'string' },
    disputes: { type: 'array', items: { type: 'string' } },
    covers: { type: 'array', items: { type: 'string' } },
    url: { type: 'string', description: 'https only.' },
    summary: { type: 'string', description: 'At most 400 characters.' },
    risks: { type: 'string', description: 'At most 300 characters.' },
    research: { type: 'string', description: 'At most 600 characters.' },
    researchUrl: { type: 'string', description: 'https only.' },
    row: { type: 'string' },
  },
  required: ['op'],
}

/**
 * Every field of `ProgressInput` and of a plan's stage (`StageDef`), as SCHEMA must list them. The types check these
 * lists both ways when the code is type-checked (a field missing here, or one the type lacks, is an error); a test
 * checks SCHEMA against them.
 */
export const INPUT_FIELDS = [
  'op',
  'task',
  'title',
  'goal',
  'result',
  'next',
  'file',
  'stages',
  'drop',
  'id',
  'name',
  'parent',
  'status',
  'verdict',
  'issues',
  'kind',
  'text',
  'why',
  'rejected',
  'by',
  'ref',
  'replaces',
  'upheld',
  'options',
  'fixed',
  'disputes',
  'covers',
  'url',
  'summary',
  'risks',
  'research',
  'researchUrl',
  'row',
] as const satisfies readonly (keyof ProgressInput)[]

export const STAGE_FIELDS = [
  'id',
  'name',
  'parent',
  'cycle',
  'maxRounds',
  'optional',
  'parallel',
  'stop',
  'status',
  'text',
  'from',
] as const satisfies readonly (keyof StageDef)[]

/** Fields the map still reads (`reason`) or accepts and ignores (`checked`, `who`, `point`) from older callers: not in SCHEMA. */
export const LEGACY_FIELDS = ['reason', 'checked', 'who', 'point'] as const satisfies readonly (keyof ProgressInput)[]

/**
 * A field of the types left out of the lists above: none, or this does not compile. The check runs where the code is
 * type-checked, in `plugin validate` (look for `error TS` in its output); `plugin test` runs the code without it, and
 * its test sees only the value `true`.
 */
type Unlisted =
  | Exclude<keyof ProgressInput, (typeof INPUT_FIELDS)[number] | (typeof LEGACY_FIELDS)[number]>
  | Exclude<keyof StageDef, (typeof STAGE_FIELDS)[number]>
export const ALL_LISTED: [Unlisted] extends [never] ? true : Unlisted = true
