// The map's logic: no `$`, so tests run it directly. Pure but for the language: the log's lines (`feed`) are
// written from the locale tables in the interface's language of that moment and stored translated, so a log keeps
// the language it was written in.
import type {
  AgentRun,
  Board,
  CardItem,
  DecisionOption,
  FeedItem,
  FeedKind,
  HeadRow,
  ItemKind,
  Round,
  SkillStage,
  Stage,
  StageStatus,
  Task,
  TaskDoc,
} from '../types'
import * as i18n from './i18n'
import type { ProgressInput, StageDef } from './protocol'

export type Applied = {
  board: Board
  feed: FeedItem[]
  reply: string
  isError?: boolean
  /** The task the call changed, to mirror into its file. */
  task?: Task
}

/** How long a skill that just started waits for the plan it shapes. */
const SKILL_TTL = 3 * 60 * 60_000
const FEED_MAX = 200
/** How long the user is gone before the panel says what happened meanwhile; how long they stay before it goes. */
export const AWAY_MS = 10 * 60_000

export const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'task'

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

export const newStage = (d: StageDef): Stage => ({
  id: d.id,
  name: d.name,
  ...(d.parent ? { parent: d.parent } : {}),
  status: 'ahead',
  ...(d.optional ? { isOptional: true } : {}),
  ...(d.parallel ? { isParallel: true } : {}),
  ...(d.stop ? { isStop: true } : {}),
  ...(d.cycle || d.maxRounds
    ? { cycle: { ...(d.maxRounds ? { max: d.maxRounds } : {}), rounds: [] } }
    : {}),
  agents: [],
  items: [],
})

export const siblings = (t: Task, s: Stage): Stage[] =>
  t.stages.filter(x => (x.parent ?? '') === (s.parent ?? ''))

const isLive = (s: Stage) => s.status === 'run' || s.status === 'wait'

/** Agents still at work in a stage. */
export const agentsRunning = (s: Stage): AgentRun[] => s.agents.filter(a => a.status === 'run')

/** A stage where work goes on without the agent: its own agents or its substages' run. */
export const hasAgentsAtWork = (t: Task, s: Stage): boolean =>
  agentsRunning(s).length > 0 || t.stages.some(x => x.parent === s.id && agentsRunning(x).length > 0)

/** A stage with work still going on in it: its agents at work, or a substage that runs or waits. */
const hasWorkGoingOn = (t: Task, s: Stage): boolean =>
  hasAgentsAtWork(t, s) || t.stages.some(x => x.parent === s.id && isLive(x))

/** The stage the agent is on: the last running top-level one, else a running substage. */
export function currentStage(t: Task): Stage | undefined {
  const live = t.stages.filter(isLive)
  const top = live.filter(s => !s.parent)
  return top[top.length - 1] ?? live[live.length - 1]
}

/** The stage marked running most recently, substages included: where a new subagent or a note belongs. */
export function latestRunning(t: Task): Stage | undefined {
  const live = t.stages.filter(s => s.status === 'run')
  if (!live.length) return currentStage(t)
  return live.reduce((a, x) => ((x.at ?? 0) >= (a.at ?? 0) ? x : a))
}

/** Where a note with no stage goes: the stage marked running last, else the last one touched. */
function noteStage(t: Task): Stage | undefined {
  const cur = latestRunning(t)
  if (cur) return cur
  const touched = t.stages.filter(s => s.status !== 'ahead')
  return touched[touched.length - 1] ?? t.stages[0]
}

/**
 * A review loop in figures, as the pane and the replies tell it: how many rounds it has and its last one. Every round
 * counts alike: one an older agent sent as a spot check (`point`) is a round as any other.
 */
export type LoopFigures = { rounds: number; last?: Round }

export function loopOf(s: Stage): LoopFigures {
  const rs = s.cycle?.rounds ?? []
  const last = rs[rs.length - 1]
  return { rounds: rs.length, ...(last ? { last } : {}) }
}

/** A verdict that passes: it starts with PASS, APPROVED, LGTM or the word OK (or OKAY), whatever its case and what follows. */
const PASSING = /^[^\p{L}\p{N}]*(pass|approve|lgtm|ok(ay)?(?![\p{L}\p{N}]))/iu
/** A verdict that fails: it says REVISE, REVISION, FAIL, REJECT, BLOCKED, NO GO, CHANGES REQUESTED or NOT PASS anywhere. */
const FAILING = /revise|revision|fail|reject|blocked|\bno[\s_-]*go\b|changes[\s_-]+requested|not[\s_-]+pass/i

/** A verdict's words alone: `true` passes, `false` fails, `undefined` says neither (the words that pass come first). */
const wordsPass = (verdict: string): boolean | undefined =>
  PASSING.test(verdict) ? true : FAILING.test(verdict) ? false : undefined

/** A label of one or two words before a colon at a verdict's start: «Verdict: PASS», «Overall: approved». */
const LABEL = /^[^\p{L}\p{N}]*(\p{L}+(?:[ \t]+\p{L}+)?)[ \t]*:(.*)$/su

/**
 * A verdict's words, a label before them skipped: «Verdict: PASS» passes as «PASS» does. A label that is itself a
 * verdict («PASS: minor notes», «REVISE: 3 issues») is read as one.
 */
const verdictPasses = (verdict: string): boolean | undefined => {
  const m = LABEL.exec(verdict)
  const label = m?.[1] ?? ''
  return m && wordsPass(label) === undefined ? wordsPass(m[2] ?? '') : wordsPass(verdict)
}

/**
 * Whether a review round passed: the one rule every view of a loop and every reply follows. Major issues left fail it
 * (`issues` > 0), whatever its verdict says; else its verdict decides ({@link PASSING}, {@link FAILING}). `true`
 * passes, `false` fails, `undefined`: a verdict that says neither (shown as given, neither green nor «fixing now»).
 */
export const isRoundPassing = (r: Round): boolean | undefined => ((r.issues ?? 0) > 0 ? false : verdictPasses(r.verdict))

/** A review loop whose last round did not pass ({@link isRoundPassing}). */
export const isLoopFailing = (s: Stage): boolean => {
  const { last } = loopOf(s)
  return !!last && isRoundPassing(last) === false
}

export const isOverLimit = (s: Stage): boolean =>
  !!s.cycle?.max && loopOf(s).rounds > s.cycle.max

/**
 * The kinds of log entry that tell of a deviation of their stage: a stage missed (`missed`), gone back to (`return`),
 * closed by the map (`closed`), added off the plan (`offPlan`). By kind, not by colour: the panel no longer shows a
 * return or a stage off the plan in orange, and the agent still hears of both. A round past the loop's limit is told
 * to the agent in plain words apart.
 */
const DEVIATION_KINDS: readonly FeedKind[] = ['missed', 'return', 'closed', 'offPlan']

/** A log entry that tells of a deviation: of a kind that takes its stage off the plan. */
export const isDeviationEntry = (f: FeedItem): boolean => DEVIATION_KINDS.includes(f.kind as FeedKind)

/**
 * The map closed the stage itself (another began, its parent stage was marked done while it was still open, or the
 * agent's own list took up other work): true only while it stays so, not once it is marked again.
 */
export const isClosedByMap = (s: Stage): boolean => !!s.isAutoClosed && s.status === 'done'

/**
 * A task the agent left for other work: its list stayed a task of its own with items the map closed then (see
 * `retireList`). Finished, it is no task complete.
 */
export const isLeftForOtherWork = (t: Task): boolean => t.stages.some(s => isClosedByMap(s) && !!s.isClosedForOtherWork)

/**
 * A request a card shows: open, or closed with its stage while no answer to it was recorded (in orange). The one rule
 * of the card's list of requests, of a stage that may fold and of the substages that fold into one row.
 */
export const isNeedShown = (it: CardItem): boolean => it.kind === 'need' && (!it.isDone || !!it.isClosedUnanswered)

/** The requests of a stage closed with it while no answer to them was recorded, still so marked. */
export const closedUnanswered = (s: Stage): CardItem[] => s.items.filter(it => it.kind === 'need' && !!it.isClosedUnanswered)

export const openNeeds = (t: Task): { stage: Stage; item: CardItem; n: number }[] =>
  t.stages.flatMap(stage =>
    stage.items
      .map((item, n) => ({ stage, item, n }))
      .filter(x => x.item.kind === 'need' && !x.item.isDone),
  )

/** One thing that waits for the user in a task: an open request (`item`), or a stage that waits with none. */
export type Waiting = { stage: Stage; item?: CardItem; n?: number }

/**
 * What waits for the user in a task: the one rule the panel's «needed from you», the replies to the agent, the
 * reminder after a form and the compaction note all follow. Every open request, then each stage that waits, unless
 * one of its substages waits (that one says it) or a request of its own or of its substages is open (the request
 * says it).
 */
export function waitingFor(t: Task): Waiting[] {
  const own = openNeeds(t)
  return [
    ...own,
    ...t.stages
      .filter(
        s =>
          s.status === 'wait' &&
          !t.stages.some(c => c.parent === s.id && c.status === 'wait') &&
          !own.some(x => x.stage.id === s.id || x.stage.parent === s.id),
      )
      .map(stage => ({ stage })),
  ]
}

/**
 * What waits for the user, as the agent is told it: «stage «Format» waits for the user; request n2 «…»», the stages
 * that wait by name, the requests by their id (the one need_done takes) and the start of their text.
 */
export function openForAgent(t: Task): string {
  const open = waitingFor(t)
  const waits = open.filter(x => !x.item).map(x => `«${oneLine(x.stage.name)}»`)
  const requests = open.flatMap(x => (x.item ? [`${x.item.id ?? '?'} «${oneLine(x.item.text, 60)}»`] : []))
  const one = (n: number, a: string, many: string) => (n === 1 ? a : many)
  return [
    waits.length ? `${one(waits.length, 'stage', 'stages')} ${waits.join(', ')} ${one(waits.length, 'waits', 'wait')} for the user` : '',
    requests.length ? `${one(requests.length, 'request', 'requests')} ${requests.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('; ')
}

/** What waits for the user in the board's other tasks, one sentence each: «Also open in «A» (task a): …». */
export function openElsewhere(b: Board, t?: Task): string {
  return b.tasks
    .filter(x => x.id !== t?.id)
    .map(x => ({ x, open: openForAgent(x) }))
    .filter(y => y.open)
    .map(({ x, open }) => ` Also open in «${oneLine(x.title, 80)}» (task ${x.id}): ${open}.`)
    .join('')
}

/** What the agent is told is open: the task's own, then the other tasks', when the task has some. */
export function openText(b: Board, t: Task): string {
  const open = openForAgent(t)
  return open ? ` Open for the user: ${open}.${openElsewhere(b, t)}` : ''
}

/**
 * progress.json in the folder of the task's state file (a path whose last part has no dot is that folder).
 * Always that name: a file the agent names is never written over, whatever its extension.
 */
export function mirrorPath(file: string): string {
  const f = file.replace(/\\/g, '/').replace(/\/+$/, '')
  const last = f.split('/').pop() ?? ''
  const dir = last.includes('.') ? f.slice(0, f.length - last.length) : `${f}/`
  return `${dir}progress.json`
}

/** The mark a progress.json this mod writes carries. */
export const MAP_KIND = 'process-map'

/**
 * Whether a parsed file is a map this mod wrote: marked with `kind`, or, from before the mark, a task's
 * `id` and `stages`. Any other file is not the map's to change, move or write over.
 */
export function isMapFile(x: unknown): boolean {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false
  const o = x as { kind?: unknown; id?: unknown; stages?: unknown }
  return o.kind === MAP_KIND || (typeof o.id === 'string' && Array.isArray(o.stages))
}

/**
 * `text` in at most `max` characters, one cut short ending in «…»: never between the two halves of a character outside
 * the basic plane (an emoji, a rare ideograph), which would leave half of it.
 */
export function cutText(text: string, max: number): string {
  if (text.length <= max) return text
  const head = text.slice(0, Math.max(0, max - 1))
  return `${/[\uD800-\uDBFF]$/.test(head) ? head.slice(0, -1) : head}…`
}

/** One line, at most `max` characters: a name or a note put into a text for the agent. */
export function oneLine(text: string, max = 200): string {
  return cutText(text.replace(/\s+/g, ' ').trim(), max)
}

/**
 * Never part of a web address: the quotes and brackets of every language of the map, the ellipsis a cut text ends
 * with, the backticks of code, the em dash a sentence may glue to it, and what a Chinese, Japanese or Korean sentence
 * glues to an address with no space: its script (a particle such as «を» or «에서») and its punctuation (CJK symbols,
 * full-width forms).
 */
const NOT_IN_ADDRESS = '«»“”„‘’…`—\\u3000-\\u303F\\uFF00-\\uFFEF\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}'

/**
 * Never the last character of an address: what ends a sentence, closes a bracket, or marks a word up around it (an en
 * dash may stand inside one, as in a page's title, but not at its end).
 */
const NOT_LAST_IN_ADDRESS = `.,;:!?)\\]'*_~–${NOT_IN_ADDRESS}`

/**
 * A closing bracket that is the address's own, its last character after all: it closes a «(» opened in the address
 * after its scheme («…/Mercury_(planet)»), one pair of brackets inside allowed. One around the address is not.
 */
const OWN_CLOSE = `(?<=https?://[^\\s<>"${NOT_IN_ADDRESS}]*\\((?:[^\\s<>"()${NOT_IN_ADDRESS}]|\\([^\\s<>"()${NOT_IN_ADDRESS}]*\\))*)\\)`

/** A web address in a text the agent wrote, without the quotes around it or the punctuation that ends a sentence. */
export const WEB_ADDRESS = new RegExp(`(https?://[^\\s<>"${NOT_IN_ADDRESS}]+(?:[^\\s<>"${NOT_LAST_IN_ADDRESS}]|${OWN_CLOSE}))`, 'iu')

/** A web address's host, its short name: «github.com». */
export const hostOf = (url: string): string => url.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0] ?? url

/**
 * The address a link opens: the agent's as a browser reads it, its letters outside ASCII in %-codes and its host in
 * lower case, so a surface that opens ASCII addresses only opens it too; as written where it does not parse.
 */
export function hrefOf(url: string): string {
  try {
    return new URL(url).href
  } catch {
    return url
  }
}

/**
 * A web address by its host and the last segment of its path (or of its query, where the path has none):
 * «example.com/new», «github.com/…/12». How two addresses of one site read apart side by side.
 */
export function pageOf(url: string): string {
  const host = hostOf(url)
  const rest = url.replace(/^https?:\/\/[^/?#]*/i, '')
  let path = rest
  try {
    path = decodeURIComponent(rest)
  } catch {
    // A malformed escape: the segments as written.
  }
  const segments = path.split(/[/?#&=]/).filter(Boolean)
  const last = segments[segments.length - 1]
  return !last ? host : segments.length > 1 ? `${host}/…/${last}` : `${host}/${last}`
}

/**
 * The web addresses in `texts` that share their host with another, different address among them: where a decision and
 * the one it replaced stand side by side, these show by {@link pageOf}, else both sides could read the same.
 */
export function sameSiteAddresses(...texts: string[]): Set<string> {
  const all = new RegExp(WEB_ADDRESS.source, `g${WEB_ADDRESS.flags}`)
  const urls = [...new Set(texts.flatMap(x => x.match(all) ?? []))]
  return new Set(urls.filter(u => urls.some(v => v !== u && hostOf(v).toLowerCase() === hostOf(u).toLowerCase())))
}

/**
 * A text the agent wrote, in one line of at most `max` characters as the pane shows it, put into a line of the pane:
 * never cut inside a web address. An address counts as long as the pane draws it (its site and «↗») and goes whole or
 * not at all, so its link opens the address the agent wrote.
 */
export function shortLine(text: string, max: number): string {
  const parts = text.replace(/\s+/g, ' ').trim().split(WEB_ADDRESS)
  let out = ''
  let left = max
  for (const [i, part] of parts.entries()) {
    const isAddress = i % 2 === 1
    const size = isAddress ? hostOf(part).length + 2 : part.length
    if (size <= left) {
      out += part
      left -= size
      continue
    }
    return isAddress ? `${out.trimEnd()}…` : `${out}${part.slice(0, Math.max(0, left - 1))}…`
  }
  return out
}

/** Where an unreadable progress.json is put aside, so a fresh map does not write over it. */
export const brokenPath = (path: string, at: number): string => path.replace(/progress\.json$|\.json$/i, m => `${m.replace(/\.json$/i, '')}.broken-${at}.json`)

/**
 * A task with work left: a stage at work or waiting, a top-level stage still ahead (an optional one aside), a
 * request open, or no stages yet. Missed and skipped stages are behind it; so is a substage never begun under a
 * stage that is over.
 */
export const isOpenTask = (t: Task): boolean =>
  !t.stages.length ||
  t.stages.some(s => s.status === 'run' || s.status === 'wait' || (s.status === 'ahead' && !s.parent && !s.isOptional)) ||
  openNeeds(t).length > 0

/**
 * Which task a path goes to; every path asks here.
 * - `current`: the task the agent works on now: the active one while it has work left ({@link isOpenTask}), however
 *   long ago it was marked. The reminders to the agent, the compaction note, the line a turn ends with, a subagent
 *   that starts, and the hold on the map's own list (built only while no task of the agent's own is current).
 * - `call`: where the agent's call that names no task goes, and a form the user answered: the agent's own task (the
 *   active one, else the one marked last) while it has work left; once it is over, the map's own list if there is
 *   one (what the user gives there moves into the next plan), else that task still.
 * - `pane`: the task the panel shows as the agent's: the active one, else the last.
 */
export function taskFor(b: Board, use: 'current' | 'call' | 'pane'): Task | undefined {
  const active = b.tasks.find(t => t.id === b.activeId)
  if (use === 'pane') return active ?? b.tasks[b.tasks.length - 1]
  if (use === 'current') return active && isOpenTask(active) ? active : undefined
  const own = ownTask(b)
  if (own && isOpenTask(own)) return own
  return b.tasks.find(x => x.isAuto) ?? own ?? active ?? b.tasks[b.tasks.length - 1]
}

/** The agent's own task: the active one, else the one marked last; never the map's own list. */
function ownTask(b: Board): Task | undefined {
  const active = b.tasks.find(t => t.id === b.activeId)
  return active && !active.isAuto ? active : b.tasks.filter(x => !x.isAuto).sort((x, y) => y.lastMarkAt - x.lastMarkAt)[0]
}

/** A stage's name in quotes, for a text of the log. */
const label = (s: Stage) => i18n.t('common.quoted', { text: s.name })
/** A text quoted inside a sentence of the log, in the interface's language. */
const quote = (text: string) => i18n.t('common.quoted', { text })

/** A stage's name as a reply to the agent quotes it, whatever the interface speaks. */
const named = (s: Stage) => `«${oneLine(s.name)}»`

/**
 * What the agent hears of a log entry the call made: in English, names in «», whatever language the log is written
 * in. Kept beside the entry while the call is answered, never stored with it.
 */
const toAgent = new WeakMap<FeedItem, string>()

/** A log entry of `kind`, and its words for the agent when the reply may name it. */
const entry = (f: FeedItem & { kind: FeedKind }, forAgent?: string): FeedItem => {
  if (forAgent) toAgent.set(f, forAgent)
  return f
}

/** The rows of a task's head «?» can ask about besides its title, each with an answer of its own. */
export const HEAD_ROWS: readonly HeadRow[] = ['sum', 'docs', 'away', 'risks', 'research', 'goal', 'next', 'stop']

const STATUSES: StageStatus[] = ['run', 'done', 'wait', 'skipped', 'ahead', 'missed']
const KINDS: ItemKind[] = ['need', 'answer', 'decision', 'status']

/** The longest text the map keeps: a name, and a note or any other text. */
const NAME_MAX = 200
const TEXT_MAX = 2_000
/** A decision's ref is a short id. */
const REF_MAX = 40
/** A decision's options: how many, and how long a label and a description. */
const OPTIONS_MAX = 6
const OPTION_LABEL_MAX = 200
const OPTION_TEXT_MAX = 500
/** How many refs a round may challenge, and how many it may name as looked at. */
const DISPUTES_MAX = 20
const COVERS_MAX = 50
/** A task's summary; its line of risks; its known approaches (how others solve it, the practices known), a few sentences. */
const SUMMARY_MAX = 400
const LINE_MAX = 300
const RESEARCH_MAX = 600
/** How many documents a task lists. */
const DOCS_MAX = 20
const DOC_STATUSES: TaskDoc['status'][] = ['ahead', 'run', 'done']

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
const str = (x: unknown, max = TEXT_MAX): string | undefined => (typeof x === 'string' ? cutText(x, max) : undefined)
const num = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined)
const flag = (x: unknown): true | undefined => (x === true ? true : undefined)
const listOf = <T>(x: unknown, f: (v: unknown) => T | undefined): T[] =>
  Array.isArray(x) ? x.map(f).filter((v): v is T => v !== undefined) : []
/** Drops the keys left undefined, so a value read back looks like one the map wrote. */
const pick = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T

/** Refs, as a round's `disputes` holds them: short, none empty, none twice; one ref given alone is a list of one. */
const refsOf = (x: unknown, max = DISPUTES_MAX): string[] | undefined => {
  const list = [...new Set(listOf(typeof x === 'string' ? [x] : x, v => str(v, REF_MAX) || undefined))].slice(0, max)
  return list.length ? list : undefined
}

const normRound = (x: unknown): Round | undefined =>
  isObj(x)
    ? pick({
        verdict: str(x.verdict, NAME_MAX) ?? '?',
        issues: num(x.issues),
        note: str(x.note),
        at: num(x.at) ?? 0,
        fixed: str(x.fixed) || undefined,
        disputes: refsOf(x.disputes),
        covers: refsOf(x.covers, COVERS_MAX),
      })
    : undefined

/**
 * A decision's options, from a file or from the agent's call: each needs a label; `chosen` (the agent's word) or
 * `isChosen` (as stored) flags the one taken. At most six; none at all is no list.
 */
export function normOptions(x: unknown): DecisionOption[] | undefined {
  const list = listOf(x, v => {
    if (!isObj(v)) return undefined
    const label = str(v.label, OPTION_LABEL_MAX)
    if (!label) return undefined
    return pick({ label, description: str(v.description, OPTION_TEXT_MAX) || undefined, isChosen: flag(v.isChosen) ?? flag(v.chosen) })
  }).slice(0, OPTIONS_MAX)
  return list.length ? list : undefined
}

const normItem = (x: unknown): CardItem | undefined => {
  if (!isObj(x) || !KINDS.includes(x.kind as ItemKind)) return undefined
  const text = str(x.text)
  if (text === undefined) return undefined
  const by = x.by === 'user' || x.by === 'agent' || x.by === 'po' ? (x.by as CardItem['by']) : undefined
  const isDecision = x.kind === 'decision'
  return pick({
    kind: x.kind as ItemKind,
    id: isDecision ? undefined : str(x.id, REF_MAX) || undefined,
    text,
    why: str(x.why),
    rejected: str(x.rejected),
    userNote: isDecision ? str(x.userNote) || undefined : undefined,
    by,
    ref: str(x.ref, REF_MAX) || undefined,
    options: normOptions(x.options),
    replaces: str(x.replaces, REF_MAX) || undefined,
    replacedBy: str(x.replacedBy, REF_MAX) || undefined,
    replacedAt: num(x.replacedAt),
    disputedAt: num(x.disputedAt),
    upheldAt: num(x.upheldAt),
    upheldWhy: isDecision ? str(x.upheldWhy) || undefined : undefined,
    reviewedAt: num(x.reviewedAt),
    reviewVerdict: str(x.reviewVerdict, NAME_MAX) || undefined,
    isFormAnswer: flag(x.isFormAnswer),
    isClosedUnanswered: x.kind === 'need' ? flag(x.isClosedUnanswered) : undefined,
    isDone: flag(x.isDone),
    at: num(x.at) ?? 0,
    explain: str(x.explain),
  })
}

const normAgent = (x: unknown): AgentRun | undefined => {
  if (!isObj(x)) return undefined
  const key = str(x.key, NAME_MAX)
  if (!key) return undefined
  const status: AgentRun['status'] = x.status === 'run' || x.status === 'done' || x.status === 'failed' ? x.status : 'done'
  return pick({
    key,
    label: str(x.label, NAME_MAX) ?? key,
    status,
    startedAt: num(x.startedAt) ?? 0,
    endedAt: num(x.endedAt),
  })
}

const FEED_KINDS: FeedKind[] = ['start', 'done', 'wait', 'round', 'missed', 'return', 'closed', 'dropped', 'offPlan', 'need', 'needClosed', 'needAnswered', 'decision', 'answer', 'failed', 'turn']

/**
 * The kind of a log entry written before kinds were kept: from the flags such an entry carried (the only place they are
 * read), else from the sign the program put before its text (never translated). None where neither tells.
 */
function legacyKind(x: Obj, text: string): FeedKind | undefined {
  if (x.isTurn === true) return 'turn'
  if (x.isFailed === true) return 'failed'
  if (x.isAutoClose === true) return 'closed'
  if (x.isDecision === true) return 'decision'
  if (x.isNeed === true) return 'need'
  const sign = text.charAt(0)
  return sign === '▶' ? 'start' : sign === '✓' ? 'done' : sign === '↻' ? 'round' : undefined
}

/**
 * A log entry as kept: its kind (an older entry's read from its flags), never the flags themselves. A stage the map
 * closed by itself is in orange, as the map writes it now, whatever an older version wrote.
 */
const normFeed = (x: unknown): FeedItem | undefined => {
  if (!isObj(x)) return undefined
  const text = str(x.text)
  const at = num(x.at)
  if (text === undefined || at === undefined) return undefined
  const kind = FEED_KINDS.includes(x.kind as FeedKind) ? (x.kind as FeedKind) : legacyKind(x, text)
  // A subagent that failed is the agent's own business: an older log's entry of one is dropped; a round past the
  // loop's limit, a return and a stage off the plan are no longer in orange.
  if (kind === 'failed') return undefined
  return pick({
    at,
    text,
    kind,
    isWarn: kind === 'closed' ? true : kind === 'round' || kind === 'return' || kind === 'offPlan' ? undefined : flag(x.isWarn),
    stage: str(x.stage, NAME_MAX),
    need: kind === 'needClosed' || kind === 'needAnswered' ? str(x.need, REF_MAX) || undefined : undefined,
  })
}

/**
 * Entries a 0.7 build wrote with no kind, read by their stage's moves: «⏸» a wait; one in orange from a subagent of
 * its stage that failed (its name, from its start on), dropped; one in orange at a move of its stage (a start, a wait
 * or an end), off the plan when it is the stage's first entry, else a return. The rest stay as they were.
 */
function legacyFeed(stages: Stage[], feed: FeedItem[]): FeedItem[] {
  const isMove = (x: FeedItem) => x.kind === 'start' || x.kind === 'done' || (!x.kind && x.text.startsWith('⏸'))
  return feed.flatMap((f): FeedItem[] => {
    if (f.kind) return [f]
    if (f.text.startsWith('⏸')) return [{ ...f, kind: 'wait' }]
    const s = f.isWarn && f.stage ? stages.find(x => x.id === f.stage) : undefined
    if (!s) return [f]
    const isFailed = (a: Stage['agents'][number]) =>
      a.status === 'failed' && (a.endedAt === f.at || (!!a.label && f.text.includes(a.label) && f.at >= a.startedAt))
    if (s.agents.some(isFailed)) return []
    const own = feed.filter(x => x.stage === s.id)
    if (!own.some(x => x.at === f.at && isMove(x))) return [f]
    const kind = Math.min(...own.map(x => x.at)) === f.at ? ('offPlan' as const) : ('return' as const)
    return [pick({ ...f, kind, isWarn: undefined })]
  })
}

const normDoc = (x: unknown): TaskDoc | undefined => {
  if (!isObj(x)) return undefined
  const id = str(x.id, NAME_MAX)
  if (!id) return undefined
  return pick({
    id,
    name: str(x.name, NAME_MAX) ?? id,
    status: DOC_STATUSES.includes(x.status as TaskDoc['status']) ? (x.status as TaskDoc['status']) : 'ahead',
    verdict: str(x.verdict, NAME_MAX) || undefined,
    url: str(x.url) || undefined,
  })
}

const normSkillStage = (x: unknown): SkillStage | undefined => {
  if (!isObj(x)) return undefined
  const id = str(x.id, NAME_MAX)
  if (!id) return undefined
  return pick({
    id,
    name: str(x.name, NAME_MAX) ?? id,
    parent: str(x.parent, NAME_MAX),
    cycle: flag(x.cycle),
    maxRounds: num(x.maxRounds),
    optional: flag(x.optional),
    parallel: flag(x.parallel),
    stop: flag(x.stop),
  })
}

const normStage = (x: unknown): Stage | undefined => {
  if (!isObj(x)) return undefined
  const id = str(x.id, NAME_MAX)
  if (!id) return undefined
  const cycle = isObj(x.cycle) ? pick({ max: num(x.cycle.max), rounds: listOf(x.cycle.rounds, normRound) }) : undefined
  return pick({
    id,
    name: str(x.name, NAME_MAX) ?? id,
    parent: str(x.parent, NAME_MAX),
    status: STATUSES.includes(x.status as StageStatus) ? (x.status as StageStatus) : 'ahead',
    note: str(x.note),
    isOffPlan: flag(x.isOffPlan),
    isOptional: flag(x.isOptional),
    isReturn: flag(x.isReturn),
    returnedAt: flag(x.isReturn) ? num(x.returnedAt) : undefined,
    isAutoClosed: flag(x.isAutoClosed),
    isClosedWithParent: flag(x.isClosedWithParent),
    isClosedForOtherWork: flag(x.isClosedForOtherWork),
    isSkippedWithParent: flag(x.isSkippedWithParent),
    isDropped: flag(x.isDropped),
    isParallel: flag(x.isParallel),
    isBackfill: flag(x.isBackfill),
    isStop: flag(x.isStop),
    cycle,
    agents: listOf(x.agents, normAgent),
    items: listOf(x.items, normItem),
    at: num(x.at),
    startedAt: num(x.startedAt),
    endedAt: num(x.endedAt),
    explain: str(x.explain),
  })
}

/** The agent's answers to «?» on the rows of a task's head: only the rows there are, each a text. */
const normAnswers = (x: unknown): Task['explains'] => {
  if (!isObj(x)) return undefined
  const out = Object.fromEntries(HEAD_ROWS.map(k => [k, str(x[k]) || undefined]).filter(([, v]) => v !== undefined))
  return Object.keys(out).length ? out : undefined
}

/**
 * Every item of a task named once: an item but a decision with an id of its own (n1, n2…), a decision with a ref.
 * Those without, or with one another holds already, get the next free one, decisions in the order they were
 * recorded. Changes the stages in place.
 */
function nameItems(stages: Stage[]) {
  const t = { stages } as Task
  const ids = new Set<string>()
  const refs = new Set<string>()
  const noRef: CardItem[] = []
  for (const s of stages) {
    for (const it of s.items) {
      if (it.kind === 'decision') {
        if (it.ref && !refs.has(it.ref)) refs.add(it.ref)
        else noRef.push(it)
      } else if (it.id && !ids.has(it.id)) ids.add(it.id)
      else it.id = undefined
    }
  }
  for (const s of stages) {
    for (const it of s.items) {
      if (it.kind !== 'decision' && !it.id) {
        it.id = nextItemId(t)
        ids.add(it.id)
      }
    }
  }
  // A ref taken twice keeps its first holder; the rest, and those with none, are named by the time they were recorded.
  for (const it of noRef.sort((x, y) => x.at - y.at)) {
    it.ref = undefined
    it.ref = nextRef(t)
  }
}

/**
 * Whether a log line quotes `text` whole: in the quotes of any language of the map, as 0.8 pre-release builds wrote a
 * request into the log (cut as `oneLine` cuts it at 80), so «approve» is not found in “approve the budget”.
 */
function isQuotedIn(line: string, text: string): boolean {
  for (let i = line.indexOf(text); i >= 0 && text; i = line.indexOf(text, i + 1)) {
    if (/[“«„「‘\u202f]$/u.test(line.slice(0, i)) && /^[”»“」’\u202f]/u.test(line.slice(i + text.length))) return true
  }
  return false
}

/**
 * What a log entry of a 0.8 pre-release build names in place of a request it matched none of (its stage renamed since,
 * its words changed): read once, it is never matched again. No request has this id.
 */
export const NO_REQUEST = '-'

/**
 * A task's log as a 0.8 pre-release build stored it, with entries of a request closed with its stage, or of its answer
 * recorded later, that name no request (no `need`): each names, from now on, the latest request of its stage that it
 * quotes and that was asked by then, or {@link NO_REQUEST} when it quotes none; an answer loses the decision number it
 * ended with. Then each closed request takes the mark its latest entry gives it (see `CardItem.isClosedUnanswered`),
 * whatever that build stored: marked when that entry closed it with no answer, unless the same request was asked again
 * on its stage after it, which takes its place as it did then; not when it recorded its answer, nor with no entry at all
 * (one whose entries may have left the log, asked before its first entry, keeps its mark). A log whose entries all name
 * a request, or none, is left as it is: the first write stores each entry so, and this happens once. Changes the stages
 * and the log in place.
 */
function markFromOldEntries(stages: Stage[], feed: FeedItem[]) {
  const isNeedEntry = (f: FeedItem) => f.kind === 'needClosed' || f.kind === 'needAnswered'
  const old = feed.filter(f => isNeedEntry(f) && !f.need)
  if (!old.length) return
  for (const f of old) {
    const s = stages.find(x => x.id === f.stage)
    const quoted = (it: CardItem) => it.kind === 'need' && !!it.id && it.at <= f.at && isQuotedIn(f.text, oneLine(it.text, 80))
    const it = (s?.items ?? []).filter(quoted).reduce<CardItem | undefined>((acc, x) => (!acc || x.at >= acc.at ? x : acc), undefined)
    // Such an answer named its decision by number, which the pane no longer shows.
    if (f.kind === 'needAnswered') f.text = f.text.replace(/\s*[(（]D\d+[)）]$/u, '')
    f.need = it?.id ?? NO_REQUEST
  }
  const logFrom = Math.min(...feed.map(f => f.at))
  for (const s of stages) {
    for (const it of s.items) {
      if (it.kind !== 'need' || !it.isDone || !it.id) continue
      const last = feed.filter(f => isNeedEntry(f) && f.need === it.id).reduce<FeedItem | undefined>((acc, f) => (!acc || f.at >= acc.at ? f : acc), undefined)
      if (!last && it.at < logFrom) continue
      const isAskedAgain = !!last && s.items.some(x => x !== it && x.kind === 'need' && x.text.trim() === it.text.trim() && x.at > last.at)
      if (last?.kind === 'needClosed' && !isAskedAgain) it.isClosedUnanswered = true
      else delete it.isClosedUnanswered
    }
  }
}

/**
 * A task read from a file or an older value, checked all the way down: whatever is missing is filled, whatever
 * is broken is dropped, long texts are cut. A substage's parent must be a top-level stage of the task. Fields of
 * older versions (`turns`, the log's opening times) are left out.
 */
export function normalizeTask(x: unknown): Task | undefined {
  if (!isObj(x)) return undefined
  const id = str(x.id, NAME_MAX)
  if (!id || !Array.isArray(x.stages)) return undefined
  const seen = new Set<string>()
  const raw = listOf(x.stages, normStage).filter(s => (seen.has(s.id) ? false : (seen.add(s.id), true)))
  const byId = new Map(raw.map(s => [s.id, s] as const))
  const stages = raw.map(s => {
    const p = s.parent ? byId.get(s.parent) : undefined
    return s.parent && (!p || p.id === s.id || p.parent) ? { ...s, parent: undefined } : s
  }).map(s => pick(s))
  // A substage saved before the map marked those skipped with their stage: skipped, never begun, with its skipped
  // stage's reason, it was skipped with that stage.
  for (const c of stages) {
    const p = c.parent ? stages.find(x => x.id === c.parent) : undefined
    if (p?.status === 'skipped' && c.status === 'skipped' && !c.isSkippedWithParent && c.startedAt === undefined && c.note === p.note) {
      c.isSkippedWithParent = true
    }
  }
  nameItems(stages)
  const feed = Array.isArray(x.feed) ? legacyFeed(stages, listOf(x.feed, normFeed)) : undefined
  if (feed) markFromOldEntries(stages, feed)
  for (const s of stages) s.items = s.items.map(it => pick(it))
  const at = num(x.updatedAt) ?? 0
  return pick({
    id,
    title: str(x.title, NAME_MAX) ?? id,
    goal: str(x.goal),
    result: str(x.result),
    next: str(x.next),
    nextAt: num(x.nextAt),
    askedAt: num(x.askedAt),
    file: str(x.file),
    stages,
    updatedAt: at,
    lastMarkAt: num(x.lastMarkAt) ?? at,
    explains: normAnswers(x.explains),
    explainStop: str(x.explainStop, NAME_MAX) || undefined,
    seenAt: num(x.seenAt),
    backAt: num(x.backAt),
    feed,
    skill: str(x.skill, NAME_MAX),
    skillStages: Array.isArray(x.skillStages) ? listOf(x.skillStages, normSkillStage) : undefined,
    docs: Array.isArray(x.docs) ? listOf(x.docs, normDoc).slice(0, DOCS_MAX) : undefined,
    summary: str(x.summary, SUMMARY_MAX) || undefined,
    summaryAt: num(x.summaryAt),
    risks: str(x.risks, LINE_MAX) || undefined,
    research: str(x.research, RESEARCH_MAX) || undefined,
    researchUrl: str(x.researchUrl) || undefined,
    isAuto: flag(x.isAuto),
    retired: flag(x.isAuto) ? normRetired(x.retired) : undefined,
  })
}

/**
 * The items of lists left for other work that a list of the map's own leaves out: each a name and a status, and ids,
 * each a short text; none is no list. A 0.8 pre-release build kept names alone: each is read as an item done, as a list
 * that went on after every item was done sends them.
 */
function normRetired(x: unknown): Task['retired'] {
  if (!isObj(x)) return undefined
  const texts = (v: unknown) => listOf(v, y => str(y, NAME_MAX) || undefined)
  const statuses: readonly ListStatus[] = ['ahead', 'run', 'done']
  const items = listOf(x.items, y => {
    const name = isObj(y) ? str(y.name, NAME_MAX) : undefined
    if (!isObj(y) || !name) return undefined
    return { name, status: statuses.includes(y.status as ListStatus) ? (y.status as ListStatus) : 'done' }
  })
  const legacy = texts(x.names).map(name => ({ name, status: 'done' as const }))
  const ids = texts(x.ids)
  return items.length || legacy.length || ids.length ? { items: [...items, ...legacy], ids } : undefined
}

/**
 * The board as stored, read as a file is ({@link normalizeTask} for each task): a value an older version wrote
 * comes back in today's form, its items named, and reads the same every time until it is written.
 */
export function normalizeBoard(x: unknown): Board {
  if (!isObj(x)) return { tasks: [] }
  const seen = new Set<string>()
  const tasks = listOf(x.tasks, normalizeTask).filter(t => (seen.has(t.id) ? false : (seen.add(t.id), true)))
  const sk = isObj(x.skill) ? x.skill : undefined
  const skillName = sk ? str(sk.name, NAME_MAX) : undefined
  const archive = Array.isArray(x.archive)
    ? listOf(x.archive, a => {
        if (!isObj(a)) return undefined
        const id = str(a.id, NAME_MAX)
        return id ? pick({ id, title: str(a.title, NAME_MAX) ?? id, file: str(a.file) || undefined, at: num(a.at) ?? 0 }) : undefined
      })
    : undefined
  return pick({
    tasks,
    activeId: str(x.activeId, NAME_MAX) || undefined,
    skill: sk && skillName ? { name: skillName, stages: listOf(sk.stages, normSkillStage), at: num(sk.at) ?? 0 } : undefined,
    archive,
  })
}

/** An agent's call with its texts cut to what the map keeps. */
function capInput(i: ProgressInput): ProgressInput {
  const name = (v?: string) => (v === undefined ? v : str(v, NAME_MAX))
  const text = (v?: string) => (v === undefined ? v : str(v))
  return {
    ...i,
    title: name(i.title),
    name: name(i.name),
    goal: text(i.goal),
    result: text(i.result),
    next: text(i.next),
    file: text(i.file),
    text: text(i.text),
    why: text(i.why),
    rejected: text(i.rejected),
    reason: text(i.reason),
    verdict: name(i.verdict),
    ref: i.ref === undefined ? i.ref : str(i.ref, REF_MAX),
    replaces: i.replaces === undefined ? i.replaces : str(i.replaces, REF_MAX),
    fixed: text(i.fixed),
    url: text(i.url),
    summary: i.summary === undefined ? i.summary : str(i.summary, SUMMARY_MAX),
    risks: i.risks === undefined ? i.risks : str(i.risks, LINE_MAX),
    research: i.research === undefined ? i.research : str(i.research, RESEARCH_MAX),
    researchUrl: text(i.researchUrl),
    ...(Array.isArray(i.stages)
      ? { stages: i.stages.map(d => (d && typeof d === 'object' ? { ...d, name: name(d.name) ?? d.name, text: text(d.text) } : d)) }
      : {}),
    ...(Array.isArray(i.drop) ? { drop: i.drop.map(d => (d && typeof d === 'object' ? { ...d, reason: text(d.reason) ?? d.reason } : d)) } : {}),
  }
}

/** What is wrong with a plan's stages, if anything. */
function planProblem(defs: StageDef[]): string | undefined {
  const ids = new Set<string>()
  for (const d of defs) {
    if (!d?.id || !d.name) return 'every stage needs `id` and `name`.'
    if (ids.has(d.id)) return `stage id "${d.id}" is used twice.`
    ids.add(d.id)
  }
  for (const d of defs) {
    if (!d.parent) continue
    if (d.parent === d.id) return `stage "${d.id}" is its own parent.`
    const p = defs.find(x => x.id === d.parent)
    if (!p) return `stage "${d.id}" names parent "${d.parent}", which is not in the plan.`
    if (p.parent) return `stage "${d.id}" is a substage of a substage: the map has one level of substages.`
  }
  return undefined
}

/** The skill's stages the agent's plan left out, put in at their place in the skill's order. */
export function withSkillStages(defs: StageDef[], skill: SkillStage[]): { defs: StageDef[]; added: string[] } {
  const out = [...defs]
  const added: string[] = []
  let anchor = -1
  for (const k of skill) {
    const at = out.findIndex(d => d.id === k.id)
    if (at >= 0) {
      // The skill's stop holds unless the plan says otherwise.
      const d = out[at]
      if (k.stop && d && d.stop === undefined) out[at] = { ...d, stop: true }
      anchor = at
      continue
    }
    // A substage whose parent the plan does not have is not added: the plan shaped that part its own way.
    if (k.parent && !out.some(d => d.id === k.parent)) continue
    const d: StageDef = {
      id: k.id,
      name: k.name,
      ...(k.parent ? { parent: k.parent } : {}),
      ...(k.cycle ? { cycle: true } : {}),
      ...(k.maxRounds ? { maxRounds: k.maxRounds } : {}),
      ...(k.optional ? { optional: true } : {}),
      ...(k.parallel ? { parallel: true } : {}),
      ...(k.stop ? { stop: true } : {}),
    }
    // Right after the skill stage before it: a substage inside its parent, a top-level stage past the
    // substages of the stage before it.
    let pos = anchor + 1
    if (k.parent) pos = Math.max(pos, out.findIndex(x => x.id === k.parent) + 1)
    else while (out[pos]?.parent) pos++
    out.splice(pos, 0, d)
    anchor = pos
    added.push(k.id)
  }
  return { defs: out, added }
}

/**
 * When a stage began and ended, for the clock times on its card. Work starts at its first run or wait and keeps
 * that start through a return; a stage marked done without a run began, as far as the map can tell, at the mark
 * before it.
 */
function stamp(t: Task, s: Stage, now: number) {
  if (s.status === 'run' || s.status === 'wait') {
    s.startedAt = s.startedAt ?? now
    s.endedAt = undefined
  } else if (s.status === 'done') {
    s.startedAt = s.startedAt ?? Math.min(t.lastMarkAt, now)
    s.endedAt = now
  } else if (s.status === 'ahead') {
    s.startedAt = undefined
    s.endedAt = undefined
  }
}

/** The map's own closing of a stage, undone: the agent marked it, or took it up again. */
const unclose = (s: Stage) => {
  s.isAutoClosed = undefined
  s.isClosedWithParent = undefined
  s.isClosedForOtherWork = undefined
}

/**
 * What the agent is told besides the entries of a call: sentences of their own, kept beside the call's list of
 * entries while it is answered (see {@link replyOf}), never stored.
 */
const toldApart = new WeakMap<FeedItem[], string[]>()
const tellApart = (feed: FeedItem[], sentence: string) => toldApart.set(feed, [...(toldApart.get(feed) ?? []), sentence])

/** The requests of a task closed with their stage while no answer was recorded, still so marked. */
export const markedUnanswered = (t: Task): { stage: Stage; item: CardItem }[] =>
  t.stages.flatMap(stage => closedUnanswered(stage).map(item => ({ stage, item })))

/**
 * How a call the agent is told to make names the task: by its id while the board holds other tasks too (an id such as
 * n1 or D1 is the task's own, and a call with no task goes to the one at work), else not at all.
 */
export const taskArg = (b: Board, t: Task): string => (b.tasks.length > 1 ? ` task ${t.id}` : '')

/**
 * What the agent hears while requests of a task are still marked closed with no answer recorded: each by its id, and
 * the call that takes a mark off (`refs`: the decisions the call recorded, one of which may be the answer). It names a
 * request only when one is marked, and a decision only when the call recorded one: with several, the map does not
 * guess which answers which. Empty with none.
 */
export function marksText(b: Board, t: Task, refs: readonly string[] = []): string {
  const marked = markedUnanswered(t)
  const [first] = marked
  if (!first) return ''
  const list = marked.map(x => `${x.item.id ?? '?'} «${oneLine(x.item.text, 60)}»`).join(', ')
  const isOne = marked.length === 1
  const call = `need_done${taskArg(b, t)} id ${isOne ? (first.item.id ?? '?') : "<that request's id>"}`
  const them = isOne ? 'it' : 'one of them'
  const [ref] = refs
  const how = !ref
    ? `If ${isOne ? 'it is' : 'one of them is'} answered: ${call}, ref the decision that holds the answer if any.`
    : refs.length === 1
      ? `If ${ref} answers ${them}: ${call} ref ${ref}.`
      : `If one of ${refs.join(', ')} answers ${them}: ${call} ref <that decision>.`
  return `Still marked as closed with no answer: ${list}. ${how}`
}

/** A request as a reply to the agent names it: its id and the start of its text. */
const requestText = (it: CardItem): string => `${it.id ?? '?'} «${oneLine(it.text, 60)}»`

/** A decision as a reply to the agent names it: its ref and the start of its text («D3 «Launch — Yes»»). */
export const decisionText = (it: CardItem): string => `${it.ref ?? '?'} «${oneLine(it.text, 60)}»`

/**
 * What the agent hears of a request closed with its stage while no answer was recorded, and how to take the mark off:
 * by the form's decision, by a decision of the user's recorded from the chat, by one of its own; else ask again.
 */
function closedAdvice(b: Board, t: Task, it: CardItem): string {
  const call = `need_done${taskArg(b, t)} id ${it.id ?? '?'}`
  return `Request ${requestText(it)} closed with the stage, no answer recorded. If the user answered it in a form: ${call} ref the decision the form recorded; in the chat: record it as their decision (by: user), then ${call} ref it. If you settled it yourself: record a decision (by: agent), then ${call} ref it. Otherwise ask again in the same words.`
}

/**
 * The decision a `ref` names, followed through its replacements to the one in force (see `inForceEnd`), and the words
 * a reply names it with, its text too: «D2 «…»», or «D3 «…», which replaced D2».
 */
function answerOf(t: Task, ref: string): { item: CardItem; said: string } | undefined {
  const named = findDecision(t, ref)?.item
  if (!named) return undefined
  const item = inForceEnd(t, ref) ?? named
  return { item, said: item === named ? decisionText(named) : `${decisionText(item)}, which replaced ${ref}` }
}

/**
 * The log's line of a request's answer recorded with `need_done`: «answer to the question recorded: “…”», then the
 * decision `ref` named, by who made it («you decided: “…”», «the agent decided on its own: “…”»); with no decision
 * named, «question marked as answered: “…”», as the map holds no answer then. Never a ref: those are the
 * agent's words, not the user's.
 */
function answeredText(need: CardItem, d?: CardItem): string {
  const text = quote(shortLine(need.text, 80))
  const who = d ? authorOf(d) : 'none'
  if (!d || who === 'none') return i18n.t('feed.needAnswered', { text })
  const decision = quote(shortLine(d.text, 80))
  return i18n.t(who === 'user' ? 'feed.needAnsweredByUser' : 'feed.needAnsweredByAgent', { text, decision })
}

/**
 * The answer to a request closed with no answer recorded, recorded later with `need_done` and its id (`d`: the decision
 * its `ref` names, in force, and the words the reply names it with): its mark goes, and the log says so after the entry
 * that closed it, which stays, grey from then on. The words for the agent repeat the request, so it sees which one it
 * marked.
 */
function markAnswered(x: { stage: Stage; item: CardItem }, d: { item: CardItem; said: string } | undefined, now: number, feed: FeedItem[]): string {
  delete x.item.isClosedUnanswered
  feed.push(entry({ at: now, kind: 'needAnswered', text: answeredText(x.item, d?.item), stage: x.stage.id, need: x.item.id }))
  return `Request ${requestText(x.item)} now marked answered${d ? ` (${d.said})` : ''}.`
}

/**
 * A stage closes (done, skipped, dropped, or closed by the map) while a request on it is open: the request closes too,
 * never in silence and never as answered: the map does not guess what answered it. The log says in orange that it
 * closed with its stage and no answer was recorded (shown in «while you were away»), the request keeps that mark, and
 * the agent hears how to take it off (see `closedAdvice`): `need_done` with its id, and the decision that holds the
 * answer.
 */
function closeNeeds(s: Stage, now: number, feed: FeedItem[]) {
  for (const it of s.items) {
    if (it.kind !== 'need' || it.isDone) continue
    it.isDone = true
    it.isClosedUnanswered = true
    feed.push(
      entry({ at: now, kind: 'needClosed', text: i18n.t('feed.needClosed', { text: quote(shortLine(it.text, 80)) }), isWarn: true, stage: s.id, need: it.id }),
    )
  }
}

/**
 * A stage marked done while some of its substages still run or wait: the map closes each of them, as it closes a stage
 * left open when the next one starts («closed without a mark», orange), and their open requests close too. The same on
 * every path: a `stage` call or a `plan` that sets the stage done.
 */
function closeSubsWithParent(t: Task, s: Stage, now: number, feed: FeedItem[]) {
  for (const c of t.stages) {
    if (c.parent !== s.id || !isLive(c)) continue
    c.status = 'done'
    c.isAutoClosed = true
    c.isClosedWithParent = true
    c.endedAt = now
    c.startedAt = c.startedAt ?? now
    feed.push(
      entry(
        { at: now, kind: 'closed', text: i18n.t('feed.autoClosedWithParent', { stage: label(c), parent: label(s) }), isWarn: true, stage: c.id },
        `${named(c)} closed without a mark: ${named(s)} was marked done`,
      ),
    )
    closeNeeds(c, now, feed)
  }
}

/** What the agent hears when a skipped stage runs again because one of its substages was taken up. */
const takenUpText = (p: Stage, c: Stage): string =>
  `${named(p)} was skipped; it runs again since ${named(c)} was taken up: mark it done or skipped.`

/**
 * A stage leaves `skipped`: it is no longer dropped, and the substages skipped with it are ahead again (those skipped
 * or dropped on their own keep their state).
 */
function unskip(t: Task, s: Stage) {
  s.isDropped = undefined
  for (const c of t.stages) {
    if (c.parent !== s.id || !c.isSkippedWithParent) continue
    c.status = 'ahead'
    c.note = undefined
    c.isDropped = undefined
    c.isSkippedWithParent = undefined
    c.startedAt = undefined
    c.endedAt = undefined
  }
}

/**
 * A stage passed over: missed (in orange, a deviation), or, when optional, skipped as not needed: the map's skip, in
 * orange too (`isAutoClosed`), unlike a skip of the agent's with its reason.
 */
function passOver(x: Stage, now: number, feed: FeedItem[]) {
  if (x.isOptional) {
    x.status = 'skipped'
    x.note = i18n.t('note.notNeeded')
    x.isAutoClosed = true
  } else {
    x.status = 'missed'
    feed.push(
      entry({ at: now, kind: 'missed', text: i18n.t('feed.missed', { stage: label(x) }), isWarn: true, stage: x.id }, `${named(x)} not marked: you moved on`),
    )
  }
}

/** A stage that is over (done, closed, or passed over): its substages never begun are passed over with it. */
function abandonSubs(t: Task, x: Stage, now: number, feed: FeedItem[]) {
  for (const c of t.stages) if (c.parent === x.id && c.status === 'ahead') passOver(c, now, feed)
}

/**
 * A stage the task's first plan sets done, work done before the map: its substages the plan leaves unset were done
 * with it, as the plan sets work done then (no news, no missed stage); an optional one was not needed, as when a stage
 * passes it over.
 */
function doneBefore(t: Task, x: Stage, now: number, feed: FeedItem[]) {
  for (const c of t.stages) {
    if (c.parent !== x.id || c.status !== 'ahead') continue
    if (c.isOptional) {
      passOver(c, now, feed)
      continue
    }
    c.status = 'done'
    c.isBackfill = true
    c.at = c.at ?? now
  }
}

/** Marks a stage, and what that says about the stages before it. */
function mark(
  t: Task,
  s: Stage,
  status: StageStatus,
  now: number,
  feed: FeedItem[],
  reason?: string,
  isFromSubstage = false,
) {
  const sib = siblings(t, s)
  const idx = sib.indexOf(s)
  const parent = s.parent ? t.stages.find(x => x.id === s.parent) : undefined
  // A stage marked run while it runs (as before a subagent) moves nowhere: the log says no start again.
  const wasRunning = s.status === 'run'
  // Substages that run side by side are taken in any order: none is missed, none closes another. So are the items
  // of the agent's own list: the list says the state of each.
  const isSideBySide = !!parent?.isParallel || !!t.isAuto
  if (status !== 'ahead' && !isSideBySide) {
    for (const x of sib.slice(0, idx)) {
      if (x.status !== 'ahead') continue
      passOver(x, now, feed)
      abandonSubs(t, x, now, feed)
    }
  }
  // A substage skipped with its stage and taken up after all is no return: the stage's reason was never its own.
  const wasSkippedWithParent = !!s.isSkippedWithParent && s.status === 'skipped'
  if (s.isSkippedWithParent) {
    s.isSkippedWithParent = undefined
    s.isDropped = undefined
    if (status !== 'skipped') s.note = undefined
  }
  // A skipped stage that runs again because one of its substages was taken up: no return either.
  const isTakenUpBySub = isFromSubstage && s.status === 'skipped'
  // A stage that leaves `skipped`, however it is taken up: the reason it was skipped is no line of it any more.
  if (s.status === 'skipped' && status !== 'skipped') s.note = undefined
  if ((status === 'run' || status === 'wait') && (s.status === 'done' || s.status === 'skipped') && !wasSkippedWithParent && !isTakenUpBySub) {
    // A stage the map closed by itself was never finished: taking it up again is no return.
    if (s.isAutoClosed) unclose(s)
    else {
      s.isReturn = true
      s.returnedAt = now
      feed.push(
        entry({ at: now, kind: 'return', text: i18n.t('feed.return', { stage: label(s) }), stage: s.id }, `back to ${named(s)}`),
      )
    }
  }
  // A stage that leaves `skipped`, whatever it becomes: its substages skipped with it are ahead again.
  if (s.status === 'skipped' && status !== 'skipped' && !wasSkippedWithParent) unskip(t, s)
  // A parent that runs because a substage moved is not a new step: its running neighbours stay.
  // A neighbour whose agents still work, or whose substages still run or wait, is not done either.
  if (status === 'run' && !isFromSubstage && !isSideBySide) {
    for (const x of sib) {
      if (x !== s && x.status === 'run' && !hasWorkGoingOn(t, x)) {
        x.status = 'done'
        x.isAutoClosed = true
        x.endedAt = now
        feed.push(
          entry(
            { at: now, kind: 'closed', text: i18n.t('feed.autoClosed', { stage: label(x), next: label(s) }), isWarn: true, stage: x.id },
            `${named(x)} closed without a mark: ${named(s)} started`,
          ),
        )
        closeNeeds(x, now, feed)
        abandonSubs(t, x, now, feed)
      }
    }
  }
  if (status === 'skipped') s.note = reason
  if (s.status === 'missed' && status === 'done') s.note = i18n.t('note.markedLater')
  s.status = status
  // A mark of the agent's own replaces the map's closing.
  unclose(s)
  s.at = now
  // A stage closed leaves none of its substages waiting to begin, nor at work. One skipped on purpose takes them with
  // it, for its reason: nothing was missed. One marked done closes those still at work, as the map closes a stage left
  // open when the next one starts.
  if (status === 'skipped') skipSubs(t, s, now, feed, true)
  if (status === 'done') {
    closeSubsWithParent(t, s, now, feed)
    abandonSubs(t, s, now, feed)
  }
  stamp(t, s, now)
  // A finished stage asks nothing any more.
  if (status === 'done' || status === 'skipped') closeNeeds(s, now, feed)
  if (status === 'run' && !isFromSubstage && !wasRunning) feed.push(entry({ at: now, kind: 'start', text: `▶ ${label(s)}`, stage: s.id }))
  if (status === 'done') feed.push(entry({ at: now, kind: 'done', text: `✓ ${i18n.t('feed.done', { stage: label(s) })}`, stage: s.id }))
  if (status === 'wait') {
    feed.push(entry({ at: now, kind: 'wait', text: `⏸ ${i18n.t('feed.waiting', { stage: label(s) })}`, stage: s.id }))
  }
  if (s.parent && status !== 'ahead') {
    const p = parent
    // The parent runs once a substage moves; a parent left waiting, or closed by the map, runs again when the work goes
    // on; so does a parent skipped, once one of its substages is taken up after all (its other substages skipped with it
    // are ahead again: see `unskip`).
    if (
      p &&
      (p.status === 'ahead' ||
        p.status === 'missed' ||
        isClosedByMap(p) ||
        (p.status === 'wait' && status !== 'wait') ||
        (p.status === 'skipped' && status !== 'skipped'))
    ) {
      if (p.status === 'skipped') tellApart(feed, takenUpText(p, s))
      mark(t, p, 'run', now, feed, undefined, true)
    }
  }
}

/**
 * The substages of a stage skipped or dropped on purpose: skipped with it, for its reason (dropped too, where it was
 * dropped), with no entry in the log and no deviation; those never begun, and with `isLiveToo` (the agent skips or
 * drops the stage now) those still at work or waiting too, their open requests closed (see `closeNeeds`). Each is
 * marked as skipped with its stage: taken up later it is no return, and it is ahead again once the stage is. Those
 * skipped with it before take its reason, and its drop, again: a stage skipped once more, or dropped, says so for all.
 */
function skipSubs(t: Task, s: Stage, now: number, feed: FeedItem[], isLiveToo = false) {
  for (const c of t.stages) {
    const isWithIt = c.status === 'ahead' || (isLiveToo && isLive(c)) || (c.status === 'skipped' && !!c.isSkippedWithParent)
    if (c.parent !== s.id || !isWithIt) continue
    c.status = 'skipped'
    c.note = s.note
    c.isDropped = s.isDropped
    c.isSkippedWithParent = true
    c.at = s.at
    closeNeeds(c, now, feed)
  }
}

/**
 * What the agent is told besides «shown»: what the map did by itself, and what stays open, in this task and, then,
 * in the others. `quiet`: entries of this call the reply says in its own words.
 */
function replyOf(b: Board, t: Task, feed: FeedItem[], head: string, quiet: FeedItem[] = []): string {
  // Only this call's entries reach here, each told in English (see `toAgent`): the deviations among what the map marked
  // by itself, then a request closed with its stage, a sentence of its own that tells the agent what to do, and what
  // the call told apart (a request the user answered, a skipped stage that runs again).
  const told = (f: FeedItem) => toAgent.get(f) ?? f.text
  const said = feed.filter(f => !quiet.includes(f))
  const own = said.filter(isDeviationEntry).map(told)
  // Each request closed with its stage, and how to take its mark off (see `closedAdvice`).
  const closed = said
    .filter(f => f.kind === 'needClosed')
    .map(f => {
      const it = f.need ? t.stages.flatMap(s => s.items).find(x => x.kind === 'need' && x.id === f.need) : undefined
      return ` ${it ? closedAdvice(b, t, it) : told(f)}`
    })
  const apart = (toldApart.get(feed) ?? []).map(x => ` ${x}`)
  return `${head}${own.length ? ` The map also marked by itself: ${own.join('; ')}.` : ''}${closed.join('')}${apart.join('')}${openText(b, t)}`
}

/** «“new” · instead of: “old”»: a decision and the one it replaced, each by the start of its text. */
const changedText = (text: string, old: string): string =>
  i18n.t('away.changed', { new: quote(shortLine(text, 60)), old: quote(shortLine(old, 60)) })

/** «1 stage», «3 stages»: a count in a reply to the agent. */
const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

const pushFeed = (t: Task, feed: FeedItem[]) => {
  if (feed.length) t.feed = [...(t.feed ?? []), ...feed].slice(-FEED_MAX)
}

/**
 * Applies one call of the agent's `progress` tool. `lastAct`: the user's last act in the session (a chat message or
 * a form answered), as the panel counts it: a next step written before it no longer shows, and the reply asks for one.
 */
export function apply(b0: Board, i0: ProgressInput, now: number, lastAct = 0): Applied {
  const i = capInput(i0)
  const b = clone(b0)
  const feed: FeedItem[] = []
  const fail = (reply: string): Applied => ({ board: b0, feed: [], reply, isError: true })

  if (i.op === 'plan') {
    const id = i.task ?? (i.title ? slug(i.title) : ownTask(b)?.id)
    if (!id) return fail('op "plan" needs `task` or `title`.')
    if (i.stages) {
      const problem = planProblem(i.stages)
      if (problem) return fail(`op "plan": ${problem}`)
    }
    // The list the map built from the agent's own tools gives way to the agent's plan: it has no file to keep it.
    const list = b.tasks.find(x => x.isAuto)
    b.tasks = b.tasks.filter(x => !x.isAuto)
    let t = b.tasks.find(x => x.id === id)
    if (!t) {
      t = { id, title: i.title ?? id, stages: [], updatedAt: now, lastMarkAt: now }
      b.tasks.push(t)
    }
    if (i.title !== undefined) t.title = i.title
    if (i.goal !== undefined && i.goal !== t.goal) dropAnswer(t, 'goal')
    if (i.goal !== undefined) t.goal = i.goal
    if (i.result !== undefined) t.result = i.result
    setTaskTexts(t, i, now)
    if (i.file !== undefined) t.file = i.file
    // A skill that just started brings its stages into this plan, and into every later one of the task.
    if (b.skill && now - b.skill.at < SKILL_TTL && i.stages) {
      t.skill = b.skill.name
      t.skillStages = b.skill.stages
      b.skill = undefined
    }
    let added: string[] = []
    /** Stages with work this plan leaves out: they stay off the plan, and the agent hears which. */
    const leftOut: Stage[] = []
    /** Stages set over by a plan alone that this plan leaves out: they go, and the agent hears which. */
    const gone: Stage[] = []
    /** A rename `from` asked for and not made, as the stage under the new id has work of its own: [new id, old id]. */
    const notRenamed: [string, string][] = []
    if (i.stages) {
      let defs = i.stages
      if (t.skillStages?.length) {
        const merged = withSkillStages(defs, t.skillStages)
        defs = merged.defs
        added = merged.added
      }
      const old = new Map(t.stages.map(s => [s.id, s] as const))
      /** The task's first plan: the work it sets done was done before the map, and nothing of it was missed. */
      const isFirstPlan = !t.stages.length
      const renamed = new Map<string, string>()
      /** Stages the plan sets skipped now, and those it takes out of `skipped`. */
      const nowSkipped = new Set<string>()
      const unskipped = new Set<string>()
      /** Stages the plan sets done now: their substages still at work close with them, as on a `stage` call. */
      const nowDone = new Set<string>()
      /** Stages the plan sets at work, waiting or done now: a skipped stage runs again once one of its substages is. */
      const nowTaken = new Set<string>()
      const next = defs.map(d => {
        let o = old.get(d.id)
        // A stage under the new id that holds only what a plan set gives way to the stage `from` names, with its work;
        // one with work of its own stays, and the agent hears the rename was not made.
        if (d.from && d.from !== d.id && old.has(d.from)) {
          if (!o || isPlanOnly(t, o)) {
            o = old.get(d.from)
            old.delete(d.from)
            renamed.set(d.from, d.id)
          } else notRenamed.push([d.id, d.from])
        }
        const fresh = newStage(d)
        let s: Stage = fresh
        if (o) {
          old.delete(d.id)
          s = {
            ...o,
            id: d.id,
            name: d.name,
            parent: fresh.parent,
            isOptional: fresh.isOptional,
            isParallel: fresh.isParallel,
            isStop: fresh.isStop,
            // A stage the plan now names is in the plan, whatever it was before.
            isOffPlan: undefined,
            isDropped: undefined,
            cycle: fresh.cycle ? { ...fresh.cycle, rounds: o.cycle?.rounds ?? [] } : o.cycle,
          }
        }
        // Work done before the map: set as it stands, with no news and no missed stages.
        if (d.status && d.status !== s.status) {
          if (s.status === 'skipped') unskipped.add(d.id)
          if (d.status === 'skipped') nowSkipped.add(d.id)
          if (d.status === 'done') nowDone.add(d.id)
          if (d.status === 'run' || d.status === 'wait' || d.status === 'done') nowTaken.add(d.id)
          // The reason a stage was skipped is no line of it once it is taken out of `skipped`.
          if (s.status === 'skipped') s.note = undefined
          s.status = d.status
          s.isBackfill = true
          s.isSkippedWithParent = undefined
          unclose(s)
          s.at = s.at ?? now
          // A stage set over asks nothing any more: its open requests close, and say so.
          if (d.status === 'done' || d.status === 'skipped') closeNeeds(s, now, feed)
        }
        if (d.text) s.note = d.text
        return s
      })
      // Stages the new plan drops but that saw work stay, as off-plan; one that holds only what a plan set goes, unless
      // the same call drops it: it stays for its reason.
      const dropping = new Set((i.drop ?? []).map(x => x.id))
      for (const o of old.values()) {
        if (dropping.has(o.id) || ((o.status !== 'ahead' || o.items.length) && !isPlanOnly(t, o))) {
          if (!o.isOffPlan && !o.isDropped) leftOut.push(o)
          next.push({ ...o, isOffPlan: true })
        } else if (o.status !== 'ahead') gone.push(o)
      }
      for (const s of next) {
        if (s.parent && renamed.has(s.parent)) s.parent = renamed.get(s.parent)
      }
      // The flags the old one-at-a-time rule put on substages that run side by side are dropped. A substage never
      // begun under a stage that is over was passed over with it, and stays so.
      for (const p of next.filter(s => s.isParallel)) {
        const isOver = p.status !== 'ahead' && !isLive(p)
        for (const c of next.filter(s => s.parent === p.id)) {
          // The map's skip of an optional substage it passed over stays so.
          if (c.status !== 'skipped') c.isAutoClosed = undefined
          c.isReturn = undefined
          c.returnedAt = undefined
          if (c.status === 'missed' && !c.items.length && !isOver) c.status = 'ahead'
        }
      }
      t.stages = next
      // A substage set at work, waiting or done under a stage that stays skipped: that stage runs again, as on a `stage`
      // call (its reason gone, no return), and the agent is told to mark it.
      for (const c of next) {
        const p = c.parent && nowTaken.has(c.id) ? next.find(x => x.id === c.parent) : undefined
        if (!p || p.status !== 'skipped' || nowSkipped.has(p.id)) continue
        tellApart(feed, takenUpText(p, c))
        p.status = 'run'
        p.note = undefined
        unclose(p)
        p.at = now
        stamp(t, p, now)
        unskip(t, p)
      }
      // A stage taken out of `skipped` has its substages skipped with it ahead again; one set skipped takes its
      // substages never begun with it, and those at work too when the plan skips it now; one set done closes those
      // still at work and passes over those never begun, as a `stage` call does, but in the task's first plan: there
      // it fills in work done before the map, and a substage it leaves unset was done with it, not missed.
      for (const p of next) {
        if (p.parent) continue
        if (unskipped.has(p.id) && !nowSkipped.has(p.id)) unskip(t, p)
        if (p.status === 'skipped') skipSubs(t, p, now, feed, nowSkipped.has(p.id))
        if (nowDone.has(p.id)) {
          closeSubsWithParent(t, p, now, feed)
          if (isFirstPlan) doneBefore(t, p, now, feed)
          else abandonSubs(t, p, now, feed)
        }
      }
    }
    for (const d of i.drop ?? []) {
      let s = t.stages.find(x => x.id === d.id)
      if (!s) {
        const k = t.skillStages?.find(x => x.id === d.id)
        if (!k) continue
        s = newStage({ id: k.id, name: k.name, parent: k.parent })
        t.stages.push(s)
      }
      s.status = 'skipped'
      s.isDropped = true
      s.isOffPlan = undefined
      s.isSkippedWithParent = undefined
      unclose(s)
      s.note = d.reason
      s.at = now
      feed.push(entry({ at: now, kind: 'dropped', text: i18n.t('feed.dropped', { stage: label(s), reason: d.reason }), stage: s.id }))
      // A stage dropped takes its substages with it, those at work too, and closes the requests open on them.
      skipSubs(t, s, now, feed, true)
      closeNeeds(s, now, feed)
    }
    // What the user gave on the list moves into the plan; with no stage to take it, the list stays for now.
    let moved = ''
    if (list) {
      const m = moveFromList(list, t)
      if (m === undefined) b.tasks.push(list)
      else moved = m
    }
    b.activeId = id
    t.updatedAt = now
    t.lastMarkAt = now
    dropStale(t)
    pushFeed(t, feed)
    const fromSkill = added.length ? ` Added from the skill «${t.skill}»: ${added.join(', ')}; drop one with drop: [{id, reason}] if it does not apply.` : ''
    // A stage this plan leaves out stays on the map, at work if it was: a renamed one would show twice.
    // One the same call drops is gone from the plan by its own reason: not named.
    const stay = leftOut.filter(s => t.stages.some(x => x.id === s.id && !x.isDropped))
    const left = stay.length
      ? ` Left out of this plan, these stay on the map off the plan, as they saw work: ${stay
          .slice(0, 12)
          .map(s => `${oneLine(s.id, 80)} (${s.status})`)
          .join(', ')}${stay.length > 12 ? ', …' : ''}. To keep one, name it in the plan again (its name may change, its id stays), or give the new id with from: its old id; drop one that no longer applies with its reason.`
      : ''
    const went = gone.length
      ? ` Gone from the map, as they held only a status a plan gave them: ${gone
          .slice(0, 12)
          .map(s => `${oneLine(s.id, 80)} (${s.status})`)
          .join(', ')}${gone.length > 12 ? ', …' : ''}; to keep one, name it in the plan with its status.`
      : ''
    const kept = notRenamed
      .map(([id, from]) => ` ${oneLine(id, 80)} has work of its own, so from: ${oneLine(from, 80)} was not taken: both stay; drop the one that no longer applies with its reason.`)
      .join('')
    const reply = replyOf(b, t, feed, `Plan of «${oneLine(t.title)}»: ${count(t.stages.length, 'stage')}.${fromSkill}${moved}${left}${went}${kept}`)
    return { board: b, feed, reply: reply + (t.summary ? '' : SUMMARY_ASK), task: t }
  }

  if (i.op === 'explain') {
    if (!i.row || !i.text) return fail('op "explain" needs `row` (from the request) and `text`.')
    const [kind = '', taskId = '', stageId = '', ...rest] = i.row.split(':')
    // The row names its task: the answer goes there, and the task the agent works on stays the active one.
    const tt = b.tasks.find(x => x.id === taskId)
    if (!tt) return fail(`op "explain": row ${i.row} names no task on the map.`)
    setTaskTexts(tt, i, now)
    if (kind === 't') {
      // A row of the task's head under its title, each with an answer of its own. The title has no «?», and a goal
      // the task does not have, no row: an answer to either would show nowhere.
      const row = [stageId, ...rest].join(':')
      if (!HEAD_ROWS.includes(row as HeadRow)) {
        return fail(`op "explain": row ${i.row} is no row of the task's head; those are t:${tt.id}:${HEAD_ROWS.join('|')}.`)
      }
      if (row === 'goal' && !tt.goal) return fail(`op "explain": task ${tt.id} has no goal to explain.`)
      tt.explains = { ...tt.explains, [row]: i.text }
      // The answer on «your next decision» is about that stage: it goes once another one is next.
      if (row === 'stop') setOrDrop(tt, 'explainStop', nextStop(tt)?.id ?? '')
    } else {
      const s = tt.stages.find(x => x.id === stageId)
      const it = s && kind !== 's' ? rowItem(tt, s, kind, rest.join(':')) : undefined
      if (!s || (kind !== 's' && !it)) return fail(`op "explain": row ${i.row} not found.`)
      if (it) it.explain = i.text
      else s.explain = i.text
    }
    tt.updatedAt = now
    dropStale(tt)
    return { board: b, feed, reply: replyOf(b, tt, feed, 'Shown on the map.'), task: tt }
  }

  // Any other call with no task goes to the agent's own (see `taskFor`); one that names a stage or a decision of the
  // agent's own task, which the map's own list lacks, goes there.
  let t = i.task ? b.tasks.find(x => x.id === i.task) : taskFor(b, 'call')
  const own = ownTask(b)
  if (!i.task && t?.isAuto && own) {
    const isOwns = (x: Task) => (!!i.id && x.stages.some(s => s.id === i.id)) || (!!i.ref && !!findDecision(x, i.ref))
    if (!isOwns(t) && isOwns(own)) t = own
  }
  if (!t) return fail('No task yet: call op "plan" first, with the full list of stages.')
  setTaskTexts(t, i, now)
  b.activeId = t.id
  let head = 'Shown on the map.'
  let tail = ''
  /** Whether this reply asks for the next step already, as a stage starts or a round ends. */
  let isNextAsked = false
  /** Entries of this call the reply says in its own words, not among what the map marked by itself. */
  const quiet: FeedItem[] = []

  if (i.op === 'stage') {
    if (!i.id || !i.status) return fail('op "stage" needs `id` and `status`.')
    let s = t.stages.find(x => x.id === i.id)
    if (!s) {
      if (!i.name) {
        return fail(
          `op "stage": no stage "${i.id}" in the plan. Stages: ${t.stages.map(x => x.id).join(', ')}. For a stage that is not in the plan, pass \`name\` too.`,
        )
      }
      if (i.parent && !t.stages.some(x => x.id === i.parent && !x.parent)) {
        return fail(`op "stage": parent "${i.parent}" is not a top-level stage of the plan.`)
      }
      s = { ...newStage({ id: i.id, name: i.name, parent: i.parent }), isOffPlan: true }
      t.stages.splice(offPlanAt(t, i.parent), 0, s)
      feed.push(
        entry({ at: now, kind: 'offPlan', text: i18n.t('feed.offPlan', { stage: label(s) }), stage: s.id }, `${named(s)} added off the plan`),
      )
    }
    if (i.status === 'wait' && !i.text && !s.items.some(x => x.kind === 'need' && !x.isDone)) {
      return fail('op "stage" with status "wait" needs `text`: what you need from the user, in one short line.')
    }
    // A skipped stage's note is why it was skipped, no gist of the work.
    if (i.status === 'done' && !s.parent && !i.text && !(s.note && s.status !== 'skipped')) {
      return fail('op "stage" done for a top-level stage needs `text`: its gist in one line, shown on the card.')
    }
    if (i.status === 'skipped' && !i.reason && !i.text) {
      return fail('op "stage" with status "skipped" needs `text`: why the stage is skipped, in one short line.')
    }
    const wasRunning = s.status === 'run'
    // A stage skipped with a text and no reason: the text is its reason.
    // A stage skipped gives its substages the reason it keeps: the text, else the older `reason`.
    mark(t, s, i.status, now, feed, i.status === 'skipped' ? (i.text ?? i.reason) : i.reason)
    if (i.text) s.note = i.text
    if (i.status === 'done' && !s.parent && i.summary === undefined) tail = summaryNudge(t, s, now)
    if (i.status === 'done') tail += loopNudge(s)
    if (i.status === 'run' && !wasRunning && i.next === undefined) {
      const ask = nextNudge(t, now, 'stage')
      tail += ask
      isNextAsked ||= !!ask
    }
  } else if (i.op === 'round') {
    // With no id, the review loop at work: a round is never put on a stage that is no loop.
    const s = i.id ? t.stages.find(x => x.id === i.id) : t.stages.find(x => isLive(x) && x.cycle)
    if (!s) {
      const loops = t.stages.filter(x => x.cycle).map(x => x.id)
      return fail(
        i.id
          ? 'op "round": no such stage; pass `id` of the review stage.'
          : `op "round": no review loop is at work; pass \`id\` of the review stage${loops.length ? ` (${loops.join(', ')})` : ''}.`,
      )
    }
    // The decisions the review challenged and those it looked at: each must be one the task holds.
    const disputes = refsOf(i.disputes) ?? []
    const covers = refsOf(i.covers, COVERS_MAX) ?? []
    const unknown = [...new Set([...disputes, ...covers])].filter(r => !findDecision(t, r))
    if (unknown.length) return fail(`op "round": no decision ${unknown.join(', ')} in this task. ${refsText(t)}`)
    const verdict = i.verdict ?? '?'
    // A challenge this round settles: a decision it looked at and did not challenge again.
    const wasChallenged = (r: string) => {
      const d = findDecision(t, r)
      return !!d && isChallenged(d.item)
    }
    const settled = covers.filter(r => !disputes.includes(r) && wasChallenged(r))
    const still = disputes.filter(wasChallenged)
    s.cycle = s.cycle ?? { rounds: [] }
    s.cycle.rounds.push({
      verdict,
      ...(i.issues !== undefined ? { issues: i.issues } : {}),
      ...(i.text ? { note: i.text } : {}),
      at: now,
      ...(i.fixed ? { fixed: i.fixed } : {}),
      ...(disputes.length ? { disputes } : {}),
      ...(covers.length ? { covers } : {}),
    })
    for (const r of disputes) {
      const d = findDecision(t, r)
      if (d) d.item.disputedAt = now
    }
    // Looked at and not challenged: reviewed, with the round's verdict; a challenge from before is settled.
    for (const r of covers) {
      const d = disputes.includes(r) ? undefined : findDecision(t, r)
      if (d) {
        d.item.reviewedAt = now
        d.item.reviewVerdict = verdict
      }
    }
    const said = [
      settled.length ? `${settled.join(', ')} ${settled.length === 1 ? 'is' : 'are'} settled: this review looked at ${settled.length === 1 ? 'it' : 'them'} and did not challenge ${settled.length === 1 ? 'it' : 'them'} again.` : '',
      disputes.length ? disputeAdvice(t, disputes, still) : '',
    ].filter(Boolean)
    if (said.length) head = `Shown on the map. ${said.join(' ')}`
    const n = loopOf(s).rounds
    const what = i18n.t('feed.round', { n })
    const end =
      i.issues !== undefined
        ? i18n.t('feed.roundEndIssues', { stage: label(s), what, verdict, n: i.issues })
        : i18n.t('feed.roundEnd', { stage: label(s), what, verdict })
    const line = entry({ at: now, kind: 'round', text: `↻ ${end}`, stage: s.id }, `${named(s)}: round ${n}, ${verdict}`)
    feed.push(line)
    if (i.next === undefined) {
      const ask = nextNudge(t, now, 'round')
      tail += ask
      isNextAsked ||= !!ask
    }
    // Past its limit: the agent hears it in plain words (once, for the round that goes past it), not as the log's line.
    if (isOverLimit(s)) {
      quiet.push(line)
      tail = ` Round ${n} is over maxRounds ${s.cycle.max}.`
    }
  } else if (i.op === 'note') {
    if (i.kind === 'need_done') {
      // By the request's id; by the start of its text; with neither, the only one open. A stage's id, as older
      // callers pass it, narrows to that stage's requests. A request closed with its stage and no answer recorded is
      // named by its id alone: its answer is recorded now. `ref` names the decision that holds the answer.
      const open = openNeeds(t)
      const marks = marksText(b, t)
      // What is open, or, with nothing open, what is still marked closed with no answer: never «none» while one is.
      const list = (xs: typeof open) =>
        `${xs.length ? `Open: ${xs.map(x => `${x.item.id ?? '?'} «${oneLine(x.item.text, 60)}» (stage ${x.stage.id})`).join('; ')}.` : marks || 'Open: none.'}${openElsewhere(b, t)}${xs.length && marks ? ` ${marks}` : ''}`
      const byId = i.id ? open.filter(x => x.item.id === i.id) : []
      const isStageId = !!i.id && !byId.length && t.stages.some(s => s.id === i.id)
      // The decision that holds the answer: the one in force, where the one named was replaced since.
      const answer = i.ref ? answerOf(t, i.ref) : undefined
      if (i.ref && !answer) return fail(`op "note" need_done: no decision ${i.ref} in this task. ${refsText(t)}`)
      const marked = i.id && !byId.length ? markedUnanswered(t).find(x => x.item.id === i.id) : undefined
      if (marked) {
        head = markAnswered(marked, answer, now, feed)
      } else if (i.id && !byId.length && !isStageId) {
        const isClosed = t.stages.some(s => s.items.some(it => it.kind === 'need' && it.id === i.id))
        return fail(`op "note" need_done: ${isClosed ? `request ${i.id} is closed already` : `no request ${i.id} in this task`}. ${list(open)}`)
      } else {
        const pool = byId.length ? byId : isStageId ? open.filter(x => x.stage.id === i.id) : open
        const starts = i.text ? pool.filter(x => x.item.text.startsWith(i.text ?? '')) : pool
        // A text that is one request's whole text closes that one, whatever others start with it.
        const exact = i.text ? starts.filter(x => x.item.text === i.text) : []
        const hits = exact.length === 1 ? exact : starts
        if (!hits.length) return fail(`op "note" need_done: no open request matches. ${list(open)}`)
        if (!byId.length && hits.length > 1) {
          const which = i.text ? `open requests start with «${oneLine(i.text, 60)}»` : 'requests are open'
          return fail(`op "note" need_done: ${hits.length} ${which}; name the one to close with id. ${list(hits)}`)
        }
        for (const x of hits) {
          x.item.isDone = true
          // Closed with the decision that holds its answer: the log says so, as for one closed with its stage.
          if (answer) feed.push(entry({ at: now, kind: 'needAnswered', text: answeredText(x.item, answer.item), stage: x.stage.id, need: x.item.id }))
        }
        // Each by its text too: the agent sees which one it closed.
        head = `Closed ${count(hits.length, 'request')}: ${hits.map(x => requestText(x.item)).join(', ')}${answer ? ` (${answer.said})` : ''}.`
      }
      const still = marksText(b, t)
      if (still) tail += ` ${still}`
    } else {
      // A note that carries a decision's fields is a decision, whatever kind it left out.
      const isDecisionLike =
        i.ref !== undefined || i.by !== undefined || i.options !== undefined || i.replaces !== undefined || i.upheld !== undefined
      const kind = i.kind ?? (isDecisionLike ? 'decision' : 'status')
      const by = i.by === 'po' ? 'user' : i.by === 'user' || i.by === 'agent' ? i.by : undefined
      if (i.replaces && kind !== 'decision') return fail('op "note": replaces goes with kind decision.')
      if (i.upheld && kind !== 'decision') return fail('op "note": upheld goes with kind decision and the ref of a challenged decision.')
      const options = kind === 'decision' && i.options !== undefined ? normOptions(i.options) : undefined
      // A decision named by a ref it already has is refined where it stands: its time of record kept.
      const old = kind === 'decision' && i.ref ? findDecision(t, i.ref) : undefined
      if (old) {
        const it = old.item
        const r = it.ref ?? i.ref ?? ''
        if (i.upheld && ((i.text !== undefined && i.text !== it.text) || (by && by !== authorOf(it)))) {
          return fail(`op "note": upheld keeps ${r} as recorded: leave text and by out; why says why it stays.`)
        }
        // What was decided, and who decided it, stay as recorded: a ref refines a decision, a new one replaces it.
        if (i.text !== undefined && i.text !== it.text) {
          return fail(`op "note": ${r} stays as decided: a ref changes only why, rejected and options. To change what was decided, record a new decision with replaces: ${r}.`)
        }
        if (by && by !== authorOf(it)) {
          return fail(`op "note": who decided ${r} stays as recorded (${AUTHOR_WORD[authorOf(it)]}); leave by out to refine it.`)
        }
        if (i.upheld && !isChallenged(it)) {
          return fail(`op "note": no review challenges ${r} now; upheld settles a challenge.`)
        }
        if (i.upheld && !i.why?.trim()) {
          return fail(`op "note": upheld needs why: one line on why ${r} stays as decided (ref ${r}, upheld: true, why).`)
        }
        // A decision recorded on its own is linked to the one it replaced, after the fact.
        const gone = i.replaces && i.replaces !== it.replaces ? findDecision(t, i.replaces) : undefined
        if (i.replaces && i.replaces !== it.replaces) {
          if (it.replaces) return fail(`op "note": ${r} replaces ${it.replaces} already.`)
          if (!gone) return fail(`op "note": no decision ${i.replaces} to replace. ${refsText(t)}`)
          if (gone.item === it) return fail(`op "note": ${r} cannot replace itself.`)
          if (gone.item.replacedBy) {
            return fail(`op "note": ${i.replaces} is replaced already, by ${gone.item.replacedBy}; replace that one instead.`)
          }
          if (replacedLater(t, it).includes(gone.item)) return fail(`op "note": ${i.replaces} replaced ${r}, through the decisions between them.`)
        }
        const details = () => JSON.stringify([it.why, it.rejected, it.options])
        const was = details()
        // Kept after review: why it stays is kept apart from why it was decided, which it fills only when there was none.
        if (i.upheld) {
          const why = (i.why ?? '').trim()
          it.upheldWhy = why
          if (!it.why) it.why = why
        } else if (i.why !== undefined) setOrDrop(it, 'why', i.why)
        if (i.rejected !== undefined) setOrDrop(it, 'rejected', i.rejected)
        if (i.options !== undefined) {
          if (options) it.options = options
          else delete it.options
        }
        if (gone) {
          it.replaces = gone.item.ref
          gone.item.replacedBy = r
          gone.item.replacedAt = now
        }
        if (i.upheld) it.upheldAt = now
        // Kept after review; changed only when it now replaces another; else detailed, when why, rejected or options
        // changed: no entry for a call that changed nothing.
        const key = i.upheld ? 'feed.decisionUpheld' : gone ? 'feed.decisionChanged' : details() !== was ? 'feed.decisionDetailed' : undefined
        const text = gone ? changedText(it.text, gone.item.text) : it.text
        if (key) feed.push(entry({ at: now, kind: 'decision', text: i18n.t(key, { text }), stage: old.stage.id }))
        head = i.upheld
          ? `Decision ${r} kept after review.`
          : gone
            ? `Decision ${r} now replaces ${i.replaces}.`
            : key
              ? `Decision ${r} updated.`
              : `Decision ${r}: nothing to change.`
        const still = marksText(b, t, [r])
        if (still) tail += ` ${still}`
      } else {
        // A ref names a decision recorded before: the map gives a new one its own.
        if (kind === 'decision' && i.ref) return fail(`op "note": no ${i.ref} in this task: leave ref out to record a new decision. ${refsText(t)}`)
        if (i.upheld) return fail(`op "note": upheld needs the ref of a decision a review challenged. ${refsText(t)}`)
        if (kind === 'decision' && !by) return fail('A decision needs by: user or agent.')
        const s = i.id ? t.stages.find(x => x.id === i.id) : noteStage(t)
        if (!s) return fail(i.id ? `op "note": no stage "${i.id}".` : 'op "note": no stage to attach it to; pass `id`.')
        if (!i.text) return fail('op "note" needs `text`.')
        // The decision this one replaces: one in force in the task.
        const gone = i.replaces ? findDecision(t, i.replaces) : undefined
        if (i.replaces && !gone) return fail(`op "note": no decision ${i.replaces} to replace. ${refsText(t)}`)
        if (gone?.item.replacedBy) {
          return fail(`op "note": ${i.replaces} is replaced already, by ${gone.item.replacedBy}; replace that one instead.`)
        }
        const newRef = kind === 'decision' ? nextRef(t) : undefined
        const newId = kind === 'decision' ? undefined : nextItemId(t)
        // The same request asked again, in the same words, on any stage of the task, takes the place of the one closed
        // with no answer recorded (the latest so marked): that one's mark goes, and the new one waits.
        const again =
          kind === 'need'
            ? markedUnanswered(t)
                .map(x => x.item)
                .filter(x => x.text.trim() === i.text?.trim())
                .reduce<CardItem | undefined>((acc, x) => (!acc || x.at >= acc.at ? x : acc), undefined)
            : undefined
        if (again) delete again.isClosedUnanswered
        s.items.push({
          kind,
          ...(newId ? { id: newId } : {}),
          text: i.text,
          ...(i.why ? { why: i.why } : {}),
          ...(i.rejected ? { rejected: i.rejected } : {}),
          ...(kind === 'decision' && by ? { by } : {}),
          ...(newRef ? { ref: newRef } : {}),
          ...(options ? { options } : {}),
          ...(gone ? { replaces: i.replaces } : {}),
          at: now,
        })
        if (gone && newRef) {
          gone.item.replacedBy = newRef
          gone.item.replacedAt = now
        }
        if (kind === 'need') {
          feed.push(entry({ at: now, kind: 'need', text: `⏸ ${i18n.t('feed.need', { text: i.text })}`, stage: s.id }))
          head = `Request ${newId} recorded${again ? `; it replaces ${again.id ?? '?'}, closed with no answer recorded` : ''}; once it is answered, close it with need_done${taskArg(b, t)} and id ${newId}.`
        }
        if (kind === 'decision') {
          // One that replaces another says what it came instead of, as «while you were away» says it.
          const text = gone ? i18n.t('feed.decisionChanged', { text: changedText(i.text, gone.item.text) }) : i18n.t('feed.decision', { text: i.text })
          feed.push(entry({ at: now, kind: 'decision', text, stage: s.id }))
          head = gone ? `Decision ${newRef} recorded; it replaces ${i.replaces}.` : `Decision ${newRef} recorded.`
          // It answers no request by itself: the map never guesses which. The agent hears what is still marked.
          const still = marksText(b, t, newRef ? [newRef] : [])
          if (still) tail += ` ${still}`
        }
        if (kind === 'answer') feed.push(entry({ at: now, kind: 'answer', text: i18n.t('feed.answer', { text: i.text }), stage: s.id }))
      }
    }
  } else if (i.op === 'doc') {
    const id = i.id === undefined ? undefined : str(i.id, NAME_MAX)
    if (!id) return fail('op "doc" needs `id`: the document\'s key.')
    if (i.status !== undefined && !DOC_STATUSES.includes(i.status as TaskDoc['status'])) {
      return fail('op "doc": status is ahead (not yet), run (in progress) or done.')
    }
    const docs = t.docs ?? []
    let d = docs.find(x => x.id === id)
    if (!d) {
      if (!i.name) return fail(`op "doc": no document "${id}" yet; a new one needs \`name\`.`)
      if (docs.length >= DOCS_MAX) return fail(`op "doc": a task lists at most ${DOCS_MAX} documents.`)
      d = { id, name: i.name, status: 'ahead' }
      docs.push(d)
    }
    if (i.name) d.name = i.name
    if (i.status) d.status = i.status as TaskDoc['status']
    if (i.verdict !== undefined) setOrDrop(d, 'verdict', i.verdict)
    if (i.url !== undefined) setOrDrop(d, 'url', i.url)
    t.docs = docs
    // The documents' line changed: the agent's answer to «?» on it was about the old one.
    dropAnswer(t, 'docs')
  }

  // The user acted since the agent last wrote its step: the panel no longer shows it, and the reply asks for one, once
  // per act. Not on a call that names one, nor where no step would show: the task over, a stage or a request waiting
  // for the user.
  if (lastAct > (t.nextAt ?? 0) && t.askedAt !== lastAct) {
    const isWaiting = t.stages.some(s => s.status === 'wait') || (i.op === 'note' && i.kind === 'need')
    if (!isNextAsked && i.next === undefined && isOpenTask(t) && !isWaiting) tail += actNudge(t, now)
    if (isNextAsked || !isWaiting) t.askedAt = lastAct
  }
  t.updatedAt = now
  t.lastMarkAt = now
  dropStale(t)
  pushFeed(t, feed)
  return { board: b, feed, reply: replyOf(b, t, feed, head, quiet) + tail, task: t }
}

/** Who made a decision, in the words of a reply to the agent. */
const AUTHOR_WORD: Record<Author, string> = { user: 'the user', agent: 'you', none: 'no author' }

/** What a reply asks while the task has no summary. */
const SUMMARY_ASK =
  ' No summary yet: add summary (what the task is and the way you recommend, 1–2 sentences) for someone back after hours.'

/** What the reply to a finished top-level stage asks of the summary: one at all, or a look at one older than the stage. */
function summaryNudge(t: Task, s: Stage, now: number): string {
  if (!t.summary) return SUMMARY_ASK
  if (t.summaryAt !== undefined && s.startedAt !== undefined && t.summaryAt < s.startedAt) {
    return ` The summary is from ${agentClock(t.summaryAt, now)}: update summary and risks if they changed.`
  }
  return ''
}

/** How a reply asks for the next step. */
const NEXT_ASK = 'pass next, what you do now.'

/** The next step the agent wrote, as a reply names it: «Your next «…» (09:12)». */
const nextNamed = (t: Task, now: number): string =>
  `Your next «${oneLine(t.next ?? '')}»${t.nextAt !== undefined ? ` (${agentClock(t.nextAt, now)})` : ''}`

/**
 * A stage started, or a round ended, with the next step written before it: the panel no longer says that step, and
 * the reply asks for what the agent does now.
 */
function nextNudge(t: Task, now: number, what: 'stage' | 'round'): string {
  if (!t.next || (t.nextAt ?? 0) >= now) return ''
  return ` ${nextNamed(t, now)} was written before this ${what}, so the panel no longer shows it: ${NEXT_ASK}`
}

/**
 * The user acted (a chat message or a form answered) since the agent last wrote its next step: that step no longer
 * shows, as it may be done by now, and while the agent works the panel says only the stage at work. The reply asks
 * for what the agent does now.
 */
function actNudge(t: Task, now: number): string {
  const was = t.next
    ? `${nextNamed(t, now)} was written before the user's last message or answer, so the panel no longer shows it`
    : "The panel does not say what you do now (no next since the user's last message or answer)"
  return ` ${was}: ${NEXT_ASK}`
}

/**
 * A review loop marked done while its last round did not pass: the call stands, and the reply says how the loop
 * goes on while fixes are made.
 */
function loopNudge(s: Stage): string {
  // The last round ({@link isLoopFailing}): its verdict alone, where the words say it failed; else with the major
  // issues that failed it.
  const { last } = loopOf(s)
  if (!last || !isLoopFailing(s)) return ''
  const verdict = verdictPasses(last.verdict) === false ? last.verdict : `${last.verdict} with ${count(last.issues ?? 0, 'major issue')}`
  return ` The last round of ${named(s)} is ${verdict}, yet the stage is now marked done. If fixes and another round follow, mark it run again (the map shows "fixing now") and done after a PASS round.`
}

/** A time of day in a reply to the agent: «09:12», the date before it («2026-12-22 09:12») when not today. */
function agentClock(at: number, now: number): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const d = new Date(at)
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  return new Date(now).toDateString() === d.toDateString() ? hm : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm}`
}

/**
 * What the reply to a round that challenged decisions says to do, each ref once: the agent's own decisions challenged
 * now and those `still` challenged from before, then the user's, which are theirs to settle.
 */
function disputeAdvice(t: Task, refs: string[], still: string[]): string {
  const isUsers = (r: string) => {
    const d = findDecision(t, r)
    return !!d && authorOf(d.item) === 'user'
  }
  const own = refs.filter(r => !isUsers(r))
  const fresh = own.filter(r => !still.includes(r))
  const again = own.filter(r => still.includes(r))
  const [one] = own
  const out: string[] = []
  if (own.length === 1 && one) {
    out.push(
      again.length
        ? `${one} is still challenged: settle it with a new decision with replaces: ${one}, or keep it: ref ${one}, upheld: true, why.`
        : `Challenged: ${one}. Settle it with a new decision with replaces: ${one}, or keep it: ref ${one}, upheld: true, why.`,
    )
  } else if (own.length && !fresh.length) {
    out.push(`${again.join(', ')} are still challenged: settle each with a new decision with replaces, or keep it: ref, upheld: true, why.`)
  } else if (own.length) {
    const which = again.length ? `${fresh.join(', ')}; still challenged: ${again.join(', ')}` : fresh.join(', ')
    out.push(`Challenged: ${which}. Settle each with a new decision with replaces: its ref, or keep it: ref, upheld: true, why.`)
  }
  for (const r of refs.filter(isUsers)) {
    const was = still.includes(r) ? ', still challenged' : ''
    out.push(`${r} is the user's decision${was}: ask them with AskUserQuestion with metadata {source: "decision", replaces: "${r}"}, or keep it: ref ${r}, upheld: true, why.`)
  }
  return out.join(' ')
}

/** The decisions that replaced this one, one after another. */
function replacedLater(t: Task, it: CardItem): CardItem[] {
  const out: CardItem[] = []
  let cur = it
  while (cur.replacedBy) {
    const nx = findDecision(t, cur.replacedBy)?.item
    if (!nx || nx === it || out.includes(nx)) break
    out.push(nx)
    cur = nx
  }
  return out
}

/** The item a row of the panel names: a decision by its ref, any other by its id, or by its place in an older row. */
function rowItem(t: Task, s: Stage, kind: string, key: string): CardItem | undefined {
  if (kind === 'd') return findDecision(t, key)?.item
  if (kind !== 'i') return undefined
  const byId = s.items.find(it => it.kind !== 'decision' && it.id === key)
  if (byId || !/^\d+$/.test(key)) return byId
  // A number is a place in the card, which moves once older notes are trimmed: it names only an item without an id of
  // its own (as `itemKey` made it), never one that has an id and was keyed by it.
  const at = s.items[Number(key)]
  return at && !(at.kind === 'decision' ? at.ref : at.id) ? at : undefined
}

/**
 * The row of an item, for «?» and the panel's own keys: a decision by its ref (`d:task:stage:D3`), any other item by
 * its id (`i:task:stage:n4`). Neither moves when older notes are trimmed.
 */
export const itemKey = (taskId: string, stageId: string, it: CardItem, n: number): string =>
  it.kind === 'decision' && it.ref ? `d:${taskId}:${stageId}:${it.ref}` : `i:${taskId}:${stageId}:${it.id ?? n}`

/**
 * Where a stage not in the plan goes: right after the last stage of its level that has begun (past that one's
 * substages), so starting it finds no stage ahead of it unmarked; first of its level when none has begun.
 */
function offPlanAt(t: Task, parent?: string): number {
  const level = t.stages.filter(x => (x.parent ?? '') === (parent ?? ''))
  const last = level.filter(x => x.status !== 'ahead').at(-1)
  if (last) {
    let at = t.stages.indexOf(last) + 1
    if (!parent) while (t.stages[at]?.parent) at++
    return at
  }
  if (parent) return t.stages.findIndex(x => x.id === parent) + 1
  const first = level[0]
  return first ? t.stages.indexOf(first) : t.stages.length
}

/** What the user gave: their decisions and answers, and the requests to them. */
const isUsersItem = (it: CardItem): boolean => it.kind === 'decision' || it.kind === 'answer' || it.kind === 'need'

/**
 * What the user gave while the map's own list stood in for a plan moves into the plan, to the stage a note with no
 * stage goes to (a new plan's first): decisions under the plan's next refs, links between them kept. Says what
 * moved, for the reply; undefined when something is to move and the plan has no stage to take it.
 */
function moveFromList(list: Task, t: Task): string | undefined {
  const items = list.stages.flatMap(s => s.items).filter(isUsersItem).sort((x, y) => x.at - y.at)
  if (!items.length) return ''
  const s = noteStage(t)
  if (!s) return undefined
  const refs = new Map<string, string>()
  const moved: CardItem[] = []
  for (const it of items) {
    const x = clone(it)
    if (x.kind === 'decision') {
      const r = nextRef(t)
      if (x.ref) refs.set(x.ref, r)
      x.ref = r
    } else x.id = nextItemId(t)
    s.items.push(x)
    moved.push(x)
  }
  for (const x of moved) {
    const by = x.replacedBy ? refs.get(x.replacedBy) : undefined
    const was = x.replaces ? refs.get(x.replaces) : undefined
    if (by) x.replacedBy = by
    else {
      delete x.replacedBy
      delete x.replacedAt
    }
    if (was) x.replaces = was
    else delete x.replaces
  }
  const n = (k: ItemKind) => moved.filter(x => x.kind === k).length
  const parts = [
    refs.size ? `decisions ${[...refs].map(([a, z]) => `${a} → ${z}`).join(', ')}` : '',
    n('answer') ? `answers: ${n('answer')}` : '',
    n('need') ? `requests: ${n('need')}` : '',
  ].filter(Boolean)
  return ` Moved from the task list to «${s.name}»: ${parts.join('; ')}.`
}

/** Sets a text field, or drops it when the text is empty. */
function setOrDrop(o: Record<string, unknown>, k: string, v: string) {
  if (v) o[k] = v
  else delete o[k]
}

/** Drops the agent's answer to «?» on a row of the task's head. */
function dropAnswer(t: Task, row: HeadRow) {
  if (row === 'stop') delete t.explainStop
  if (!t.explains?.[row]) return
  const rest = { ...t.explains }
  delete rest[row]
  if (Object.keys(rest).length) t.explains = rest
  else delete t.explains
}

/** Drops the answer to «?» on «your next decision» once the next stop is another stage than the one it was about. */
function dropStale(t: Task) {
  if ((t.explains?.stop || t.explainStop) && t.explainStop !== nextStop(t)?.id) dropAnswer(t, 'stop')
}

/**
 * What any op sets on its task: the next step, the summary (with its time), risks and known approaches. A row whose
 * text changes loses the agent's answer to «?» on it: that answer was about the old text.
 */
function setTaskTexts(t: Task, i: ProgressInput, now: number) {
  const stale = (row: HeadRow, was: unknown, is: unknown) => {
    if (was !== is) dropAnswer(t, row)
  }
  const before = { next: t.next, summary: t.summary, risks: t.risks, research: t.research }
  if (i.next !== undefined) {
    t.next = i.next
    t.nextAt = now
  }
  if (i.summary !== undefined) {
    setOrDrop(t, 'summary', i.summary)
    if (i.summary) t.summaryAt = now
    else delete t.summaryAt
  }
  if (i.risks !== undefined) setOrDrop(t, 'risks', i.risks)
  if (i.research !== undefined) setOrDrop(t, 'research', i.research)
  if (i.researchUrl !== undefined) setOrDrop(t, 'researchUrl', i.researchUrl)
  stale('next', before.next, t.next)
  stale('sum', before.summary, t.summary)
  stale('risks', before.risks, t.risks)
  stale('research', before.research, t.research)
}

/** The user's next stop: the first stage ahead where they decide. One that waits is under «needed from you» already. */
export const nextStop = (t: Task): Stage | undefined => t.stages.find(s => s.isStop && s.status === 'ahead')

/** The refs a task holds, for a reply that names one it does not. */
function refsText(t: Task): string {
  const refs = t.stages.flatMap(s => s.items).filter(it => it.kind === 'decision' && it.ref).map(it => it.ref)
  return refs.length ? `Decisions: ${refs.join(', ')}.` : 'The task has no decisions yet.'
}

/** The task's decision with this ref, and its stage. */
function findDecision(t: Task, ref: string): { stage: Stage; item: CardItem } | undefined {
  for (const stage of t.stages) {
    const item = stage.items.find(it => it.kind === 'decision' && it.ref === ref)
    if (item) return { stage, item }
  }
  return undefined
}

/** The next free ref of the D1, D2… kind in a task: one past the highest. */
export function nextRef(t: Task): string {
  let max = 0
  for (const s of t.stages) {
    for (const it of s.items) {
      const m = it.ref ? /^D(\d+)$/.exec(it.ref) : null
      if (m) max = Math.max(max, Number(m[1]))
    }
  }
  return `D${max + 1}`
}

/** The next free id of an item that is no decision, n1, n2… in a task: one past the highest. */
export function nextItemId(t: Task): string {
  let max = 0
  for (const s of t.stages) {
    for (const it of s.items) {
      const m = it.id ? /^n(\d+)$/.exec(it.id) : null
      if (m) max = Math.max(max, Number(m[1]))
    }
  }
  return `n${max + 1}`
}

/** How many decisions a task holds, replaced ones included. */
export const decisionTotal = (t: Task): number => t.stages.reduce((n, s) => n + s.items.filter(it => it.kind === 'decision').length, 0)

/** A subagent started: it goes under the stage of the current task marked running last. */
export function attachAgent(b0: Board, run: AgentRun): Board {
  const b = clone(b0)
  const t = taskFor(b, 'current')
  const s = t && latestRunning(t)
  if (!s) return b0
  s.agents.push(run)
  return b
}

/** The stage an agent shows under, if any. */
export function agentStage(b: Board, key: string): { task: Task; stage: Stage } | undefined {
  for (const task of b.tasks) {
    for (const stage of task.stages) if (stage.agents.some(a => a.key === key)) return { task, stage }
  }
  return undefined
}

export function endAgent(
  b0: Board,
  key: string,
  now: number,
  status: 'done' | 'failed' = 'done',
): Board {
  let hit = false
  const b = clone(b0)
  for (const t of b.tasks) {
    for (const s of t.stages) {
      for (const a of s.agents) {
        if (a.key !== key) continue
        // The end of the agent's turn may come before its report: the report still tells a failure.
        const isEnd = a.status === 'run' || (status === 'failed' && a.status === 'done')
        if (isEnd) {
          a.status = status
          a.endedAt = a.endedAt ?? now
          hit = true
        }
      }
    }
  }
  return hit ? b : b0
}

/**
 * Agents the map still shows as working, checked against the session's own list: one the list says
 * ended is closed; one it does not know and this load did not see start (a map restored from its file,
 * a reload) is closed too, its end unknown.
 */
export function syncAgents(
  b0: Board,
  known: Map<string, string>,
  seenHere: Set<string>,
  now: number,
): Board {
  let hit = false
  const b = clone(b0)
  for (const t of b.tasks) {
    for (const s of t.stages) {
      for (const a of s.agents) {
        if (a.status !== 'run') continue
        const st = known.get(a.key)
        if (st === 'completed' || st === 'idle') {
          a.status = 'done'
        } else if (st === 'failed' || st === 'killed') {
          a.status = 'failed'
        } else if (st === undefined && !seenHere.has(a.key)) {
          a.status = 'done'
        } else continue
        a.endedAt = now
        hit = true
      }
    }
  }
  return hit ? b : b0
}

/** The answer's first line, plain: what a turn came to. */
export function firstLine(text: string, max = 160): string {
  const line =
    text
      .split('\n')
      .map(x => x.replace(/[*_`#>]+/g, '').trim())
      .find(x => x.length > 0) ?? ''
  return cutText(line, max)
}

/** A turn of the main loop ended: its first line goes to the current task's log. */
export function noteTurn(b0: Board, text: string, now: number): Board {
  const b = clone(b0)
  const t = taskFor(b, 'current')
  const line = firstLine(text)
  if (!t || !line) return b0
  t.feed = [...(t.feed ?? []), entry({ at: now, kind: 'turn', text: i18n.t('feed.turn', { text: line }) })].slice(-FEED_MAX)
  return b
}

/** How many tasks the board keeps whole; older ones stay in their files and in the archive list. */
const KEEP = 5

/**
 * What a stage keeps when the board is still too big: the requests its card shows (open, or still marked closed with
 * no answer recorded: see `isNeedShown`) and decisions always, then the latest. Its review rounds stay whole: the
 * loop's figures («N rounds», «Round N») count them all, and a round is small.
 */
const ITEMS_KEPT = 30
const AGENTS_KEPT = 10

/**
 * A stage done or skipped, when the board is too big even with its decisions cut short: its decisions, the requests
 * its card shows and its latest note; no subagents but those still at work. Its file keeps all of it (see `uncut`).
 */
export function quietStage(s: Stage): Stage {
  if (s.status !== 'done' && s.status !== 'skipped') return s
  const lastNote = s.items.findLastIndex(it => it.kind !== 'decision' && !isNeedShown(it))
  const items = s.items.filter((it, n) => it.kind === 'decision' || isNeedShown(it) || n === lastNote)
  return { ...s, items, agents: s.agents.filter(a => a.status === 'run') }
}

export function trimStage(s: Stage): Stage {
  // Decisions are the task's record: kept whole, as the requests the card shows are.
  const items =
    s.items.length > ITEMS_KEPT
      ? s.items.filter((it, n) => isNeedShown(it) || it.kind === 'decision' || n >= s.items.length - ITEMS_KEPT)
      : s.items
  const agents =
    s.agents.length > AGENTS_KEPT ? s.agents.filter((a, n) => a.status === 'run' || n >= s.agents.length - AGENTS_KEPT) : s.agents
  return { ...s, items, agents }
}

/** Keeps the board under what the session stores for it: older tasks go to the archive, long logs shrink. */
export function fit(b0: Board, limit = 90_000): Board {
  let b = b0
  const archive = (out: Task[]) => {
    const rest = b.tasks.filter(t => !out.includes(t))
    // A list the map built from the agent's tools has no file to come back from: it is not archived.
    const list = [
      ...out.filter(t => !t.isAuto).map(t => ({ id: t.id, title: t.title, ...(t.file ? { file: t.file } : {}), at: t.updatedAt })),
      ...(b.archive ?? []).filter(a => !out.some(t => t.id === a.id)),
    ].slice(0, 30)
    b = { ...b, tasks: rest, archive: list }
  }
  if (b.tasks.length > KEEP) {
    const order = [...b.tasks].sort((x, y) => y.updatedAt - x.updatedAt)
    const keep = new Set([b.activeId, ...order.slice(0, KEEP).map(t => t.id)])
    archive(b.tasks.filter(t => !keep.has(t.id)))
  }
  if (JSON.stringify(b).length <= limit) return b
  b = {
    ...b,
    tasks: b.tasks.map(t => ({ ...t, feed: (t.feed ?? []).slice(-50) })),
  }
  while (JSON.stringify(b).length > limit && b.tasks.length > 1) {
    const order = [...b.tasks].filter(t => t.id !== b.activeId).sort((x, y) => x.updatedAt - y.updatedAt)
    if (!order[0]) break
    archive([order[0]])
  }
  // One task alone can still be too big: its stages keep the requests their cards show, and their latest notes and
  // agents; their rounds whole.
  if (JSON.stringify(b).length > limit) {
    b = { ...b, tasks: b.tasks.map(t => ({ ...t, feed: (t.feed ?? []).slice(-20), stages: t.stages.map(trimStage) })) }
  }
  // Decisions are never dropped: when they alone keep it too big, their texts are cut short here. The task's
  // progress.json takes the whole texts back from the copy it holds (see `uncut`).
  if (JSON.stringify(b).length > limit) {
    b = { ...b, tasks: b.tasks.map(t => ({ ...t, stages: t.stages.map(s => shortenDecisions(s)) })) }
  }
  // Still too big: the stages done keep their decisions, the requests their cards show and their latest note; the log
  // its latest 10; the decisions are cut shorter still. A decision's text keeps more than its first 200 characters,
  // by which the file knows it (see `itemIdentity`).
  if (JSON.stringify(b).length > limit) {
    b = {
      ...b,
      tasks: b.tasks.map(cutHard),
    }
  }
  return b
}

/** A task cut as short as the board ever cuts it: the last step of `fit`. */
function cutHard(t: Task): Task {
  return { ...t, feed: (t.feed ?? []).slice(-10), stages: t.stages.map(s => shortenDecisions(quietStage(s), true)) }
}

/**
 * How big the task is on the board cut as short as `fit` ever cuts it: what no cut takes away. Past `FULL_SOON`, the
 * agent hears to go on with a new task before the session refuses this one.
 */
export function floorOf(t: Task): number {
  return JSON.stringify(cutHard({ ...t, stages: t.stages.map(s => shortenDecisions(trimStage(s))) })).length
}

/** The floor (`floorOf`) past which a task is close to what the session stores: well under `BOARD_MAX`. */
export const FULL_SOON = 80_000

/**
 * The most the session stores for the board: a board still bigger once cut to fit is not stored (see `updateBoard`).
 * The session refuses a value over 100,000 characters, its envelope included.
 */
export const BOARD_MAX = 99_000

/**
 * A stage's decisions cut to a short line each, their reasons and explanation to a few words; `isHard`, shorter
 * still. Each cut ends in «…», so that the file takes the whole back (see `uncut`).
 */
function shortenDecisions(s: Stage, isHard = false): Stage {
  const cut = (x: string | undefined, max: number) => (x === undefined ? x : cutText(x, max))
  const [text, word, label] = isHard ? [240, 60, 40] : [300, 120, 80]
  return {
    ...s,
    items: s.items.map(it =>
      it.kind === 'decision'
        ? pick({
            ...it,
            text: cut(it.text, text) ?? it.text,
            why: cut(it.why, word),
            rejected: cut(it.rejected, word),
            userNote: cut(it.userNote, word),
            upheldWhy: cut(it.upheldWhy, word),
            explain: cut(it.explain, word * 2),
            options: it.options?.map(o => pick({ ...o, label: cut(o.label, label) ?? o.label, description: cut(o.description, word) })),
          })
        : it,
    ),
  }
}

/** Parses a skill's «map-stages» block: `id: Name {cycle, max=3, optional, parallel, stop}`, indented for a substage. */
export function parseSkillStages(text: string): { stages: SkillStage[]; block?: string } {
  const m = /```map-stages[^\n]*\n([\s\S]*?)```/.exec(text)
  if (!m) return { stages: [] }
  const stages: SkillStage[] = []
  let top: string | undefined
  for (const raw of (m[1] ?? '').split('\n')) {
    const r = /^(\s*)[-*]?\s*([\w.-]+)\s*:\s*(.+?)\s*(?:\{([^}]*)\})?\s*$/.exec(raw)
    if (!r) continue
    const [, indent = '', id = '', name = '', flags = ''] = r
    const f = flags.split(',').map(x => x.trim())
    const max = f.map(x => /^max\s*=\s*(\d+)$/.exec(x)).find(Boolean)
    const isSub = indent.length > 0 && !!top
    const s: SkillStage = {
      id,
      name,
      ...(isSub ? { parent: top } : {}),
      ...(f.includes('cycle') || max ? { cycle: true } : {}),
      ...(max ? { maxRounds: Number(max[1]) } : {}),
      ...(f.includes('optional') ? { optional: true } : {}),
      ...(f.includes('parallel') ? { parallel: true } : {}),
      ...(f.includes('stop') ? { stop: true } : {}),
    }
    if (!isSub) top = id
    stages.push(s)
  }
  return { stages, block: m[0] }
}

/**
 * The clock times a card shows: ahead — none; at work or waiting — its start; done — start and end. Skipped and
 * missed stages show none, nor a stage set in the plan after the fact with no times of its own.
 */
export function stageTimes(s: Stage): { start?: number; end?: number } {
  // At work again after a return: from the return (a review loop's rounds are none: only a mark takes a stage back).
  if (s.status === 'run' || s.status === 'wait') return { start: (s.isReturn && s.returnedAt) || (s.startedAt ?? s.at) }
  if (s.status !== 'done') return {}
  if (s.isBackfill && !s.startedAt && !s.endedAt) return {}
  return { start: s.startedAt, end: s.endedAt ?? s.at }
}

/**
 * The earliest time the map shows on a decision: one before it is none the map recorded (0 from a file of 0.6 and
 * earlier, or the clock of a test), so no 1970 date shows.
 */
const TIME_FLOOR = Date.UTC(2020, 0, 1)

/** Whether a time is one to show: a real time of record. */
export const isShownTime = (at?: number): at is number => typeof at === 'number' && at >= TIME_FLOOR

/** Who made a decision: `none` for one stored without `by` (before 0.7), never read as the agent's. */
export type Author = 'user' | 'agent' | 'none'

export const authorOf = (it: CardItem): Author =>
  it.by === 'user' || it.by === 'po' ? 'user' : it.by === 'agent' ? 'agent' : 'none'

export type JournalEntry = { stage: Stage; item: CardItem; isNew: boolean }

/**
 * Whether a decision is «new» in the log: the agent's, recorded after the start of the user's current absence (the
 * `since` of «while you were away»). None is while that block does not show; the user's own never are.
 */
export const isNewDecision = (it: CardItem, awayFrom?: number): boolean =>
  awayFrom !== undefined && authorOf(it) === 'agent' && it.at > awayFrom

/**
 * A stage that holds only what a plan set: never begun, or its status set after the fact, with no mark, time, item,
 * round, subagent or log entry of its own. A plan that leaves it out takes it away; it gives way to the stage `from` names.
 */
export const isPlanOnly = (t: Task, s: Stage): boolean =>
  (s.status === 'ahead' || !!s.isBackfill) &&
  !s.startedAt &&
  !s.endedAt &&
  !s.items.length &&
  !s.cycle?.rounds.length &&
  !s.agents.length &&
  !(t.feed ?? []).some(f => f.stage === s.id)

/** A decision still in force: no later one replaced it. */
export const isInForce = (it: CardItem): boolean => it.kind === 'decision' && !it.replacedBy

/** A task's stages by id, each with its status: the ids a later plan keeps, so that no stage shows twice. */
export const stageIdsText = (t: Task): string => t.stages.map(s => `${oneLine(s.id, 80)} (${s.status})`).join(', ')

/** How many decisions in force the agent hears at most, the latest: in the compaction note and on a task brought back. */
const DECISIONS_TOLD = 30

/** The latest decisions in force, each by its ref, its author and the start of its text, on one line. */
export function inForceText(t: Task, max = DECISIONS_TOLD): string {
  const who = { user: 'user', agent: 'agent', none: 'no author' } as const
  return t.stages
    .flatMap(s => s.items)
    .filter(isInForce)
    .sort((x, y) => x.at - y.at)
    .slice(-max)
    .map(it => `${oneLine(it.ref ?? '', 40)} (${who[authorOf(it)]}) «${oneLine(it.text, 80)}»`)
    .join('; ')
}

/**
 * A decision a review challenged and nothing has settled since: a decision that replaces it does, so does the agent
 * keeping it (`upheld`) after the challenge, and so does a later round that looked at it (`covers`) and did not
 * challenge it again.
 */
export const isChallenged = (it: CardItem): boolean =>
  !!it.disputedAt &&
  !it.replacedBy &&
  !((it.upheldAt ?? 0) >= it.disputedAt) &&
  !((it.reviewedAt ?? 0) > it.disputedAt)

/** How many decisions in force a review challenged and nothing has settled yet; of one author's, given `a`. */
export const challengedCount = (t: Task, a?: Author): number =>
  t.stages.reduce((n, s) => n + s.items.filter(it => isInForce(it) && isChallenged(it) && (!a || authorOf(it) === a)).length, 0)

/**
 * A decision that says «kept after review», with why it was kept: one in force the agent kept after a challenge
 * (`upheld`) that no review challenges now. A review that looked at it later does not hide that: both are said.
 */
export const isUpheldShown = (it: CardItem): boolean => isInForce(it) && it.upheldAt !== undefined && !isChallenged(it)

/**
 * A decision that says «✓ checked in review»: one in force a review looked at without challenging it (`covers`), that
 * no review challenges now; one kept after review says it only when the review came after.
 */
export const isReviewShown = (it: CardItem): boolean =>
  isInForce(it) && it.reviewedAt !== undefined && !isChallenged(it) && (!isUpheldShown(it) || it.reviewedAt > (it.upheldAt ?? 0))

/**
 * A decision's why as shown: its own, or the why it was kept after review where it had none (filled from it): the
 * panel does not say «kept after review», so that why is the only reason it shows.
 */
export const whyShown = (it: CardItem): string | undefined => it.why || undefined

/**
 * A decision whose dot wears an orange ring: a review challenged it and nothing has settled that. Orange is kept for
 * what needs your eye: a decision that replaced another is drawn as any other.
 */
export const isRinged = (it: CardItem): boolean => isInForce(it) && isChallenged(it)

/**
 * Every decision of the task, newest first; those of one moment (a form's) in the order they were recorded in, by
 * their refs. `awayFrom`: the start of the absence «while you were away» counts from.
 */
function decisionsOf(t: Task, awayFrom?: number): JournalEntry[] {
  return t.stages
    .flatMap(stage => stage.items.map(item => ({ stage, item, isNew: isNewDecision(item, awayFrom) })))
    .filter(x => x.item.kind === 'decision')
    .sort((x, y) => y.item.at - x.item.at || refNumber(x.item) - refNumber(y.item))
}

/** The number of a decision's ref, D3 → 3: the order decisions were recorded in. 0 without one. */
const refNumber = (it: CardItem): number => Number(/\d+/.exec(it.ref ?? '')?.[0] ?? 0)

/** The task's decisions in force by author, newest first; the agent's since `awayFrom` are new. */
export function journal(t: Task, awayFrom?: number): Record<Author, JournalEntry[]> {
  const all = decisionsOf(t, awayFrom).filter(x => isInForce(x.item))
  return {
    user: all.filter(x => authorOf(x.item) === 'user'),
    agent: all.filter(x => authorOf(x.item) === 'agent'),
    none: all.filter(x => authorOf(x.item) === 'none'),
  }
}

/** The task's replaced decisions, the latest replaced first. */
export function replacedOf(t: Task): JournalEntry[] {
  return decisionsOf(t)
    .filter(x => !!x.item.replacedBy)
    .sort((x, y) => (y.item.replacedAt ?? 0) - (x.item.replacedAt ?? 0))
}

/** Decisions replaced after `since`, the latest first, each with the decision that replaced it. */
export function replacementsSince(t: Task, since: number): { old: CardItem; now?: CardItem; at: number }[] {
  return replacedOf(t)
    .filter(x => (x.item.replacedAt ?? 0) > since)
    .map(x => ({ old: x.item, now: findDecision(t, x.item.replacedBy ?? '')?.item, at: x.item.replacedAt ?? 0 }))
}

/**
 * How many decisions in force of each author, those recorded after `since` only when given. `userUntil`: the user's
 * own count only those recorded before it (their return: what they decided once back is no news to them).
 */
export function decisionCounts(t: Task, since?: number, userUntil?: number): Record<Author, number> {
  const out: Record<Author, number> = { user: 0, agent: 0, none: 0 }
  for (const s of t.stages) {
    for (const it of s.items) {
      if (!isInForce(it) || (since !== undefined && it.at <= since)) continue
      const a = authorOf(it)
      if (a === 'user' && userUntil !== undefined && it.at >= userUntil) continue
      out[a]++
    }
  }
  return out
}

/**
 * The decisions «while you were away» lists under its count, newest first: those in force recorded after `since` (the
 * user's own only before `userUntil`, as {@link decisionCounts} counts them), and those in force a review challenged
 * that nothing has settled, whenever recorded.
 */
export function awayDecisions(t: Task, since: number, userUntil?: number): JournalEntry[] {
  return decisionsOf(t).filter(
    ({ item: it }) =>
      isInForce(it) &&
      (isChallenged(it) || (it.at > since && !(authorOf(it) === 'user' && userUntil !== undefined && it.at >= userUntil))),
  )
}

// ── While the user was away ──────────────────────────────────────────────────

/**
 * Whether something came to the task after `at` that is news for «while you were away»: neither a request (what
 * waits for the user says it) nor the end of a turn of the agent's (the user reads it in the chat).
 */
const hasNewsSince = (t: Task, at: number): boolean =>
  (t.feed ?? []).some(f => f.at > at && f.kind !== 'need' && f.kind !== 'wait' && f.kind !== 'turn')

/**
 * Where «while you were away» counts from, while the panel shows it for the task: the user has been gone 10 minutes
 * or more since `seenAt` (else `lastSeen`, their last act anywhere) and something other than a request came since.
 * A block still showing from an earlier absence (`backAt`) gives way to a new one: once the user acted after it
 * appeared and has then been gone 10 minutes or more with news meanwhile, it counts from that last act, not from the
 * start of the earlier absence (the user was here then).
 */
export function awaySince(t: Task, now: number, lastSeen: number): number | undefined {
  const isAwayAgain =
    t.backAt !== undefined && lastSeen >= t.backAt && now - lastSeen >= AWAY_MS && hasNewsSince(t, lastSeen)
  const since = isAwayAgain ? lastSeen : (t.seenAt ?? lastSeen)
  if (!(since > 0) || now - since < AWAY_MS) return undefined
  return hasNewsSince(t, since) ? since : undefined
}

/**
 * The user acted on the tasks `ids`: a chat message (`isChat`) or a form answered; `lastSeen`, their act before this
 * one. With no «while you were away» showing, what changed counts from now. While it shows it stays: the first act
 * after an absence marks the return (`backAt`); one after another absence of 10 minutes or more that brought more
 * news marks a new return, the block counting from the act before it ({@link awaySince}); only a chat message 10
 * minutes or more after the return clears it: they have taken it in. The panel's «mark as read» clears it at once.
 * Every other task of the board with no «while you were away» to show counts from now too: the user is here, so
 * news there later is not news of an absence. One that has it to show keeps it until the user looks at it. The agent's
 * answer to «?» on the block goes with the absence it was about: whenever a return is marked or the block is cleared.
 */
export function userActs(b: Board, ids: string[], at: number, lastSeen: number, isChat: boolean): Board {
  let hit = false
  const tasks = b.tasks.map(t => {
    const since = awaySince(t, at, lastSeen)
    if (!ids.includes(t.id) && since !== undefined) return t
    let next = t
    if (since === undefined) {
      if ((t.seenAt ?? 0) < at || t.backAt !== undefined) next = pick({ ...t, seenAt: at, backAt: undefined })
    } else if (t.backAt === undefined || (at - lastSeen >= AWAY_MS && hasNewsSince(t, lastSeen))) {
      // Back, or back again after more came while they were gone: the block shows from where this absence began.
      next = { ...t, seenAt: since, backAt: at }
    } else if (isChat && at - t.backAt >= AWAY_MS) next = pick({ ...t, seenAt: at, backAt: undefined })
    if (next === t) return t
    hit = true
    dropAnswer(next, 'away')
    return next
  })
  return hit ? { ...b, tasks } : b
}

/** «Mark as read»: what changed counts from now; the agent's answer to «?» on the block goes with it. */
export const markRead = (b: Board, id: string, at: number): Board => ({
  ...b,
  tasks: b.tasks.map(t => {
    if (t.id !== id) return t
    const next = pick({ ...t, seenAt: at, backAt: undefined })
    dropAnswer(next, 'away')
    return next
  }),
})

/**
 * A task a session brings back from its file, as the user's latest act in that session (`at`, a chat message or not)
 * leaves it: as {@link userActs} would have, had the task been on the board then, its latest act on record standing for
 * the one before. One the file holds a later act for is left as it is.
 */
export function seenOnReturn(t: Task, at: number, isChat: boolean): Task {
  const last = Math.max(t.seenAt ?? 0, t.backAt ?? 0)
  if (!(at > last)) return t
  return userActs({ tasks: [t] }, [t.id], at, last, isChat).tasks[0] ?? t
}

// ── A task and its saved copy ────────────────────────────────────────────────

/**
 * An item's identity across two copies of a task: its kind, time of record and text (its start: a board too full
 * cuts a decision's text short), never its ref, which a join may have renamed.
 */
const itemIdentity = (it: CardItem): string => `${it.kind}|${it.at}|${it.text.slice(0, 200)}`

/**
 * What happened to a decision later in the saved copy than on the board: replaced there and not here, or challenged,
 * kept after review or looked at by a review after the board last heard of it. {@link mergeTasks} takes exactly these.
 */
const LATER = ['disputedAt', 'upheldAt', 'reviewedAt'] as const
const isLaterIn = (saved: CardItem, cur: CardItem): boolean =>
  (!!saved.replacedBy && !cur.replacedBy) || LATER.some(k => (saved[k] ?? 0) > (cur[k] ?? 0))

/** Whether the saved copy holds a decision the task on the board does not, or something later about one it has. */
export const savedHasMore = (cur: Task, saved: Task): boolean => {
  const have = new Map(cur.stages.flatMap(s => s.items).filter(it => it.kind === 'decision').map(it => [itemIdentity(it), it] as const))
  return saved.stages.some(s =>
    s.items.some(it => {
      if (it.kind !== 'decision') return false
      const twin = have.get(itemIdentity(it))
      return !twin || isLaterIn(it, twin)
    }),
  )
}

/**
 * A task on the board joined with its saved copy (progress.json) before the board writes over it: the board's
 * state stands, and what only the copy holds comes back. Stages by id (one only the copy has goes after the stage
 * before it there), items without twins, agents by key, rounds by time, the log, documents by id; a stage the board
 * has not begun takes the copy's state. The saved history keeps its refs, which the agent's own notes may name: a
 * decision the board holds too takes the saved ref, and one only the board holds whose ref the copy uses is renamed
 * after them, its links with it. A decision both hold takes from the copy what happened to it later there (see
 * `isLaterIn`): its replacement, a later challenge, keeping (with why it was kept) or review with its verdict; and the
 * user's note and the why the board lacks. `renamed`: each ref of the board that changed, old and new, for the reply.
 * `conflicts`: each decision replaced in both, by a different decision in each, whose two lines of replacements end in
 * two decisions in force that say different things (see {@link JoinConflict}).
 */
export function mergeTasks(cur: Task, saved: Task): { task: Task; renamed: [string, string][]; conflicts: JoinConflict[] } {
  const t = clone(cur)
  const old = clone(saved)
  const decisionsOf = (x: Task) => x.stages.flatMap(s => s.items).filter(it => it.kind === 'decision')
  const savedRefs = new Map(decisionsOf(old).map(it => [itemIdentity(it), it.ref] as const))
  const taken = new Set(decisionsOf(old).map(it => it.ref))
  const renamed = new Map<string, string>()
  let top = Number(/^D(\d+)$/.exec(nextRef({ stages: [...t.stages, ...old.stages] } as Task))?.[1] ?? 1) - 1
  const board = decisionsOf(t)
  // Twins first: each takes the saved ref; then those only the board holds, renamed where the copy uses their ref.
  for (const it of board) {
    const r = savedRefs.get(itemIdentity(it))
    if (r && it.ref && r !== it.ref) renamed.set(it.ref, r)
  }
  for (const it of board) {
    if (savedRefs.has(itemIdentity(it)) || !it.ref) continue
    if (taken.has(it.ref)) renamed.set(it.ref, `D${++top}`)
    else taken.add(it.ref)
  }
  const re = (r?: string) => (r && renamed.has(r) ? renamed.get(r) : r)
  if (renamed.size) {
    for (const s of t.stages) {
      for (const it of s.items) {
        if (it.kind !== 'decision') continue
        it.ref = re(it.ref)
        it.replaces = re(it.replaces)
        it.replacedBy = re(it.replacedBy)
      }
      for (const r of s.cycle?.rounds ?? []) {
        if (r.disputes) r.disputes = r.disputes.map(x => re(x) ?? x)
        if (r.covers) r.covers = r.covers.map(x => re(x) ?? x)
      }
    }
  }
  // A decision both hold: what the copy says happened to it later. The copy's refs stand, so its links hold as they are.
  const savedTwins = new Map(decisionsOf(old).map(it => [itemIdentity(it), it] as const))
  /** Decisions replaced in both, differently: the ref, the copy's replacement and the board's. */
  const forks: [string, string, string][] = []
  for (const it of decisionsOf(t)) {
    const was = savedTwins.get(itemIdentity(it))
    if (!was) continue
    if (was.replacedBy && !it.replacedBy) {
      it.replacedBy = was.replacedBy
      it.replacedAt = was.replacedAt
    } else if (was.replacedBy && it.replacedBy && was.replacedBy !== it.replacedBy && it.ref) {
      forks.push([it.ref, was.replacedBy, it.replacedBy])
    }
    if ((was.disputedAt ?? 0) > (it.disputedAt ?? 0)) it.disputedAt = was.disputedAt
    if ((was.upheldAt ?? 0) > (it.upheldAt ?? 0)) {
      it.upheldAt = was.upheldAt
      it.upheldWhy = was.upheldWhy
    }
    if (!it.upheldWhy && was.upheldWhy) it.upheldWhy = was.upheldWhy
    if ((was.reviewedAt ?? 0) > (it.reviewedAt ?? 0)) {
      it.reviewedAt = was.reviewedAt
      it.reviewVerdict = was.reviewVerdict
    }
    if (!it.userNote && was.userNote) it.userNote = was.userNote
    if (!it.why && was.why) it.why = was.why
  }
  const have = new Set(t.stages.flatMap(s => s.items).map(itemIdentity))
  /** The copy's requests by their id there, to the id each has in the joined task: the copy's log names them so. */
  const needIds = new Map<string, string>()
  const ids = new Set(t.stages.flatMap(s => s.items).flatMap(it => (it.kind !== 'decision' && it.id ? [it.id] : [])))
  let anchor = -1
  for (const os of old.stages) {
    const cs = t.stages.find(x => x.id === os.id)
    if (!cs) {
      // A stage only the copy holds comes whole: an item of it keeps its id, unless the board gave that id to another.
      for (const it of os.items) {
        if (it.kind === 'decision') continue
        const was = it.id
        if (!it.id || ids.has(it.id)) it.id = nextItemId({ stages: [...t.stages, ...old.stages] } as Task)
        if (it.id) ids.add(it.id)
        if (it.kind === 'need' && was && it.id) needIds.set(was, it.id)
      }
      t.stages.splice(anchor + 1, 0, os)
      anchor = anchor + 1
      continue
    }
    anchor = t.stages.indexOf(cs)
    if (cs.status === 'ahead' && !cs.items.length && os.status !== 'ahead') {
      Object.assign(cs, pick({
        status: os.status,
        note: cs.note ?? os.note,
        at: os.at,
        startedAt: os.startedAt,
        endedAt: os.endedAt,
        isReturn: os.isReturn,
        returnedAt: os.returnedAt,
        isAutoClosed: os.isAutoClosed,
        isBackfill: os.isBackfill,
        isDropped: os.isDropped,
      }))
    }
    for (const it of os.items) {
      const was = it.id
      if (have.has(itemIdentity(it))) {
        const twin = t.stages.flatMap(x => x.items).find(x => itemIdentity(x) === itemIdentity(it))
        if (it.kind === 'need' && was && twin?.id) needIds.set(was, twin.id)
        // A request both hold whose answer the copy recorded since: its mark goes here too.
        if (twin?.isClosedUnanswered && it.isDone && !it.isClosedUnanswered && (old.feed ?? []).some(f => f.kind === 'needAnswered' && f.need === was)) {
          delete twin.isClosedUnanswered
        }
        continue
      }
      // An item of the copy keeps its id, unless the board gave that id to another one.
      if (it.kind !== 'decision' && (!it.id || ids.has(it.id))) it.id = nextItemId({ stages: [...t.stages, ...old.stages] } as Task)
      if (it.kind !== 'decision' && it.id) ids.add(it.id)
      if (it.kind === 'need' && was && it.id) needIds.set(was, it.id)
      cs.items.push(it)
      have.add(itemIdentity(it))
    }
    cs.items.sort((x, y) => x.at - y.at)
    for (const a of os.agents) if (!cs.agents.some(x => x.key === a.key)) cs.agents.push(a)
    if (os.cycle?.rounds.length) {
      const rounds = cs.cycle?.rounds ?? []
      const more = os.cycle.rounds.filter(r => !rounds.some(x => x.at === r.at && x.verdict === r.verdict))
      if (more.length) cs.cycle = { ...(cs.cycle ?? os.cycle), rounds: [...rounds, ...more].sort((x, y) => x.at - y.at) }
    }
    cs.explain = cs.explain ?? os.explain
  }
  const feedKeys = new Set((t.feed ?? []).map(f => `${f.at}|${f.text}`))
  // The copy's entries name its requests by the ids they have in the joined task.
  const oldFeed = (old.feed ?? []).map(f => (f.need && needIds.has(f.need) ? { ...f, need: needIds.get(f.need) } : f))
  const feed = [...(t.feed ?? []), ...oldFeed.filter(f => !feedKeys.has(`${f.at}|${f.text}`))].sort((x, y) => x.at - y.at)
  if (feed.length) t.feed = feed.slice(-FEED_MAX)
  const docs = [...(t.docs ?? []), ...(old.docs ?? []).filter(d => !(t.docs ?? []).some(x => x.id === d.id))]
  if (docs.length) t.docs = docs.slice(0, DOCS_MAX)
  for (const k of ['goal', 'result', 'file', 'seenAt', 'askedAt', 'skill', 'skillStages', 'risks', 'research', 'researchUrl'] as const) {
    if (t[k] === undefined && old[k] !== undefined) (t as Record<string, unknown>)[k] = old[k]
  }
  // The next step keeps the time it was written: the head says only one that still holds.
  if (t.next === undefined && old.next !== undefined) {
    t.next = old.next
    if (old.nextAt !== undefined) t.nextAt = old.nextAt
  }
  if (t.summary === undefined && old.summary !== undefined) {
    t.summary = old.summary
    if (old.summaryAt !== undefined) t.summaryAt = old.summaryAt
  }
  // The copy's answers to «?» on rows the board has none for; never on «while you were away»: an absence is this
  // chat's own.
  if (old.explains) {
    if (!t.explains?.stop && old.explains.stop) t.explainStop = old.explainStop
    const rest = { ...old.explains }
    delete rest.away
    t.explains = { ...rest, ...t.explains }
  }
  t.updatedAt = Math.max(t.updatedAt, old.updatedAt)
  t.lastMarkAt = Math.max(t.lastMarkAt, old.lastMarkAt)
  dropStale(t)
  // Each line of replacements followed to the decision in force at its end: a conflict only where both ends are in
  // force and say different things (a line settled since, or two that came to the same, is none).
  const conflicts: JoinConflict[] = []
  for (const [ref, there, here] of forks) {
    const thereNow = inForceEnd(t, there)
    const hereNow = inForceEnd(t, here)
    if (!thereNow?.ref || !hereNow?.ref || thereNow === hereNow || thereNow.text.trim() === hereNow.text.trim()) continue
    conflicts.push({ ref, there, here, thereNow: thereNow.ref, hereNow: hereNow.ref })
  }
  return { task: normalizeTask(t) ?? t, renamed: [...renamed], conflicts }
}

/**
 * A decision replaced in both copies of a task, by a different decision in each: its ref, the copy's replacement
 * (`there`) and the board's (`here`), and the decision in force at the end of each one's line of replacements
 * (`thereNow`, `hereNow`): those two stay in force until the agent keeps one.
 */
export type JoinConflict = { ref: string; there: string; here: string; thereNow: string; hereNow: string }

/** The decision in force a line of replacements ends in, from `ref` on; none where the line breaks or turns back. */
function inForceEnd(t: Task, ref: string): CardItem | undefined {
  let cur = findDecision(t, ref)?.item
  const seen = new Set<CardItem>()
  while (cur?.replacedBy && !seen.has(cur)) {
    seen.add(cur)
    cur = findDecision(t, cur.replacedBy)?.item
  }
  return cur && isInForce(cur) ? cur : undefined
}

/**
 * The task as its file is to hold it, where the board cut it to fit the session (see `fit`): a decision's text, why,
 * rejected, the user's note, explanation and options cut short («…») take the saved whole ones back, and the
 * notes, agents, rounds and log lines the board let go of come back from the saved copy. Nothing cut reaches the file.
 */
export function uncut(task: Task, saved: Task): Task {
  const t = clone(task)
  const isCut = (cur: string | undefined, full: string | undefined): full is string =>
    !!cur && !!full && cur.endsWith('…') && full.length >= cur.length && full !== cur && full.startsWith(cur.slice(0, -1))
  const whole = new Map(saved.stages.flatMap(s => s.items).map(it => [itemIdentity(it), it] as const))
  for (const s of t.stages) {
    for (const it of s.items) {
      const was = it.kind === 'decision' ? whole.get(itemIdentity(it)) : undefined
      if (!was) continue
      for (const k of ['text', 'why', 'rejected', 'userNote', 'upheldWhy', 'explain'] as const) {
        const full = was[k]
        if (isCut(it[k], full)) it[k] = full
      }
      if (!it.explain && was.explain) it.explain = was.explain
      it.options = it.options?.map((o, n) => {
        const w = was.options?.[n]
        return w ? pick({ ...o, label: isCut(o.label, w.label) ? w.label : o.label, description: isCut(o.description, w.description) ? w.description : o.description }) : o
      })
    }
  }
  const ids = new Set(t.stages.flatMap(s => s.items).flatMap(it => (it.id ? [it.id] : [])))
  const have = new Set(t.stages.flatMap(s => s.items).map(itemIdentity))
  /** The copy's requests by their id there, to the id each has in the joined task: the copy's log names them so. */
  const needIds = new Map<string, string>()
  for (const os of saved.stages) {
    const cs = t.stages.find(x => x.id === os.id)
    if (!cs) continue
    const back = os.items.filter(it => it.kind !== 'decision' && !have.has(itemIdentity(it))).map(it => clone(it))
    for (const it of back) {
      const was = it.id
      if (!it.id || ids.has(it.id)) it.id = nextItemId({ stages: [...t.stages, ...saved.stages] } as Task)
      ids.add(it.id)
      if (it.kind === 'need' && was && was !== it.id) needIds.set(was, it.id)
    }
    if (back.length) cs.items = [...cs.items, ...back].sort((x, y) => x.at - y.at)
    const agents = os.agents.filter(a => !cs.agents.some(x => x.key === a.key))
    if (agents.length) cs.agents = [...agents, ...cs.agents]
    const rounds = (os.cycle?.rounds ?? []).filter(r => !(cs.cycle?.rounds ?? []).some(x => x.at === r.at && x.verdict === r.verdict))
    if (rounds.length && cs.cycle) cs.cycle = { ...cs.cycle, rounds: [...rounds, ...cs.cycle.rounds].sort((x, y) => x.at - y.at) }
  }
  const keys = new Set((t.feed ?? []).map(f => `${f.at}|${f.text}`))
  const older = (saved.feed ?? [])
    .filter(f => !keys.has(`${f.at}|${f.text}`) && f.at <= (t.feed?.[0]?.at ?? Infinity))
    .map(f => (f.need && needIds.has(f.need) ? { ...f, need: needIds.get(f.need) } : f))
  if (older.length) t.feed = [...older, ...(t.feed ?? [])].sort((x, y) => x.at - y.at).slice(-FEED_MAX)
  return t
}

// ── Forms the user answered ──────────────────────────────────────────────────

/**
 * The options an answer of a form chose: a label as it stands; for a multi-select, labels joined by commas, each
 * matched whole (a label may hold a comma itself). None when the answer is the person's own words.
 */
export function chosenLabels(answer: string, labels: string[], isMulti: boolean): string[] | undefined {
  const a = answer.trim()
  if (!a) return undefined
  if (labels.includes(a)) return [a]
  if (!isMulti) return undefined
  const byLength = [...new Set(labels.filter(Boolean))].sort((x, y) => y.length - x.length)
  const parse = (rest: string): string[] | undefined => {
    for (const l of byLength) {
      if (rest === l) return [l]
      if (!rest.startsWith(l)) continue
      const comma = /^\s*,\s*/.exec(rest.slice(l.length))
      const tail = comma ? parse(rest.slice(l.length + comma[0].length)) : undefined
      if (tail) return [l, ...tail]
    }
    return undefined
  }
  const out = parse(a)
  return out ? [...new Set(out)] : undefined
}

/** A question of a form, as the AskUserQuestion call gave it. */
type FormQuestion = { question: string; header?: string; options: { label: string; description?: string }[]; isMulti: boolean }

const formQuestions = (x: unknown): FormQuestion[] =>
  listOf(x, q => {
    if (!isObj(q) || typeof q.question !== 'string' || !q.question.trim()) return undefined
    return {
      question: q.question,
      ...(typeof q.header === 'string' && q.header.trim() ? { header: q.header } : {}),
      options: listOf(q.options, o =>
        isObj(o) && typeof o.label === 'string' && o.label
          ? { label: o.label, ...(typeof o.description === 'string' && o.description ? { description: o.description } : {}) }
          : undefined,
      ),
      isMulti: q.multiSelect === true,
    }
  })

export type FormRecord = {
  board: Board
  /** The task the form went to, to mirror into its file; none when nothing was recorded. */
  task?: Task
  /** The refs of the decisions recorded. */
  refs: string[]
  /** Of those, the ones the user wrote a note on: theirs, kept apart from the agent's why. */
  noted: string[]
  /** How many answers were recorded. */
  answers: number
  /** The name of the stage they went to. */
  stage?: string
  /** The ref the form's `metadata.replaces` named, once the first decision replaced it. */
  replaced?: string
  /** Why that decision could not replace it: it was recorded on its own. */
  replaceProblem?: string
}

/** The user's own note on a question of a form (`annotations`, by the question's text): a text, or one's `notes`. */
function annotationOf(x: unknown, question: string): string | undefined {
  const v = isObj(x) ? x[question] : undefined
  const text = typeof v === 'string' ? v : isObj(v) && typeof v.notes === 'string' ? v.notes : undefined
  const t = text?.trim()
  return t ? str(t) : undefined
}

/** The refs of a task's decisions, to tell the one a note recorded from those before it. */
const refsOfTask = (t?: Task): Set<string> =>
  new Set((t?.stages ?? []).flatMap(s => s.items.flatMap(it => (it.kind === 'decision' && it.ref ? [it.ref] : []))))

/**
 * The task a form the user answered goes to: where the agent's call would go ({@link taskFor} `call`), unless the
 * form replaces (`metadata.replaces`) a decision of the agent's own task, finished or not, that the other one lacks.
 */
export function formTask(b: Board, call: { metadata?: unknown }): Task | undefined {
  const to = taskFor(b, 'call')
  const meta = isObj(call.metadata) ? call.metadata : {}
  const ref = typeof meta.replaces === 'string' ? meta.replaces.trim() : ''
  const own = ownTask(b)
  if (!ref || !own || own === to || (to && findDecision(to, ref))) return to
  return findDecision(own, ref) ? own : to
}

/** A form where the user decides: the agent marked it so (`metadata.source` "decision"). */
export function isDecisionForm(call: { metadata?: unknown }): boolean {
  const meta = isObj(call.metadata) ? call.metadata : {}
  return typeof meta.source === 'string' && meta.source.trim().toLowerCase() === 'decision'
}

/**
 * A form the user answered goes on the task's map. On a form marked a decision (`metadata.source` "decision"), each
 * answer is the user's decision: «question — chosen», every option listed with the chosen ones flagged; an answer in
 * the user's own words is their decision too, with no option chosen (so are the words typed in place of the options
 * of a one-question form). The user's own note on a question stays theirs (`userNote`), apart from the agent's why.
 * The first decision replaces the one `metadata.replaces` names. On any other form each answer is an answer. They go
 * where a note with no stage goes.
 */
export function recordForm(
  b0: Board,
  call: { questions?: unknown; metadata?: unknown; annotations?: unknown },
  result: { answers?: unknown; response?: unknown; annotations?: unknown },
  now: number,
  taskId?: string,
): FormRecord {
  const meta = isObj(call.metadata) ? call.metadata : {}
  const isDecision = isDecisionForm(call)
  let replaces = typeof meta.replaces === 'string' && meta.replaces.trim() ? str(meta.replaces.trim(), REF_MAX) : undefined
  let replaced: string | undefined
  let replaceProblem: string | undefined
  const answers = isObj(result.answers) ? result.answers : {}
  const notes = result.annotations ?? call.annotations
  const qs = formQuestions(call.questions)
  // What the notes made so far: the board, its task, the stage they went to.
  const got: { board: Board; task?: Task; stage?: string } = { board: b0 }
  const refs: string[] = []
  const noted: string[] = []
  let n = 0
  const taskNow = () => (taskId ? got.board.tasks.find(x => x.id === taskId) : taskFor(got.board, 'call'))
  /** Records a note; gives the item it recorded, found as the one new in its task. */
  const note = (i: Omit<ProgressInput, 'op'>): CardItem | undefined => {
    const before = taskNow()
    const had = refsOfTask(before)
    const ids = new Set((before?.stages ?? []).flatMap(s => s.items.flatMap(it => (it.id ? [it.id] : []))))
    const r = apply(got.board, { ...i, op: 'note', ...(taskId ? { task: taskId } : {}) }, now)
    if (r.isError || !r.task) return undefined
    got.board = r.board
    got.task = r.task
    for (const s of r.task.stages) {
      const it = s.items.find(x => (x.kind === 'decision' ? !!x.ref && !had.has(x.ref) : !!x.id && !ids.has(x.id)))
      if (it) {
        got.stage = got.stage ?? s.id
        return it
      }
    }
    return undefined
  }
  // An answer of the user's own, apart from the agent's answers to their questions.
  const formAnswer = (text: string): boolean => {
    const it = note({ kind: 'answer', text })
    if (it) it.isFormAnswer = true
    return !!it
  }
  const decide = (q: FormQuestion, chosen: string[], text: string) => {
    const d: Omit<ProgressInput, 'op'> = {
      kind: 'decision',
      by: 'user',
      text: `${q.header ?? q.question} — ${text}`,
      ...(q.options.length ? { options: q.options.map(o => ({ ...o, chosen: chosen.includes(o.label) })) } : {}),
    }
    // The first decision replaces the one the form names; one that cannot is recorded on its own, and the agent hears why.
    let it = replaces ? note({ ...d, replaces }) : undefined
    if (replaces && !it) {
      const t = taskNow()
      replaceProblem = t && findDecision(t, replaces) ? `${replaces} is replaced already` : `no decision ${replaces} in the task`
    }
    if (replaces && it) replaced = replaces
    const unreplaced = replaces && !it ? replaces : undefined
    replaces = undefined
    it = it ?? note(d)
    if (!it?.ref) return
    // Given in a form. It answers no request by itself: the agent names it with need_done ref.
    it.isFormAnswer = true
    // Recorded on its own, it never takes the ref of the decision it could not replace: the reply names both.
    if (unreplaced && it.ref === unreplaced && got.task) it.ref = nextRef(got.task)
    refs.push(it.ref)
    const own = annotationOf(notes, q.question)
    if (own) {
      it.userNote = own
      noted.push(it.ref)
    }
  }
  const given = new Set<string>()
  for (const q of qs) {
    const raw = answers[q.question]
    const answer = typeof raw === 'string' ? raw.trim() : ''
    if (!answer) continue
    given.add(answer)
    const chosen = chosenLabels(answer, q.options.map(o => o.label), q.isMulti)
    // An answer reads «question — answer», as a decision does: «→» on the map takes you somewhere.
    if (isDecision) decide(q, chosen ?? [], chosen ? chosen.join(', ') : answer)
    else if (formAnswer(`${q.question} — ${chosen ? chosen.join(', ') : answer}`)) n++
  }
  // Words typed in place of the options, for the whole form.
  const response = typeof result.response === 'string' ? result.response.trim() : ''
  if (response && !given.has(response)) {
    const only = qs.length === 1 ? qs[0] : undefined
    if (only && isDecision) decide(only, [], response)
    else if (formAnswer(only ? `${only.question} — ${response}` : response)) n++
  }
  const name = got.task?.stages.find(s => s.id === got.stage)?.name
  return pick({ board: got.board, task: got.task, refs, noted, answers: n, stage: name, replaced, replaceProblem })
}

// ── The agent's own task list ────────────────────────────────────────────────

/** The id of the task the map builds from the agent's own list: no slug of a title comes out so. */
export const AUTO_TASK = '_todo'
/** The desktop app's task list tool: an MCP tool of the app, not in the platform's types. */
export const LIST_TOOL = 'mcp__ccd_turn__update_plan'
/** How many steps of an approved plan become stages, and how long a stage name made from a line is. */
const PLAN_STEPS_MAX = 12
const STEP_NAME_MAX = 120
/** How long the title of the task built from the list is, cut from the user's prompt. */
const AUTO_TITLE_MAX = 80
/** How many words a message has at least to name the list: «yes, go on» names nothing. */
const TITLE_WORDS = 4

/**
 * Whether a line the user wrote may name the list the map builds: four words or more, from a message that is no
 * question (`prompt`, the whole message, ends with no «?»: a question asks about the work, it does not name it). In a
 * script written without spaces (Chinese, Japanese) every two of its characters count as a word.
 */
export function isTitlePrompt(line: string, prompt = line): boolean {
  if (/[?？]\s*$/.test(prompt)) return false
  let n = 0
  for (const w of line.split(/\s+/)) {
    const wide = (w.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu) ?? []).length
    if (wide) n += Math.ceil(wide / 2)
    else if (/[\p{L}\p{N}]/u.test(w)) n++
  }
  return n >= TITLE_WORDS
}

type ListStatus = 'ahead' | 'run' | 'done'

/** A change to the agent's list, as one call of one of its tools makes it. */
export type ListChange = {
  /** The whole list, in order: it takes the place of what the map holds. */
  items?: { name: string; status: ListStatus }[]
  /** Items by their own id (TaskCreate, TaskUpdate): added, renamed, moved on or deleted. */
  set?: { id?: string; name?: string; status?: ListStatus; isDeleted?: boolean }[]
  /** By place in the list, from 1: completed, started; `advance` completes the item at work and starts the next one. */
  done?: number[]
  start?: number
  advance?: boolean
  /** The list's title. */
  intro?: string
  /** From a plan the user approved: taken only while there is no list yet. */
  isFromPlan?: boolean
}

/** An item's status in the words the tools use: pending, in_progress, completed (and a few the app may use). */
const listStatus = (x: unknown): ListStatus => {
  const v = typeof x === 'string' ? x.trim().toLowerCase().replace(/[\s-]+/g, '_') : ''
  if (v === 'completed' || v === 'done' || v === 'complete') return 'done'
  if (v === 'in_progress' || v === 'active' || v === 'running' || v === 'started') return 'run'
  return 'ahead'
}

/** An item's text, one line: a stage's name. */
const itemName = (x: unknown): string | undefined => {
  if (!isObj(x)) return undefined
  const raw = [x.content, x.text, x.title, x.subject].find(v => typeof v === 'string' && v.trim())
  return typeof raw === 'string' ? oneLine(raw, NAME_MAX) : undefined
}

/** 1-based places in a list: a number or a list of them. */
const places = (x: unknown): number[] =>
  (Array.isArray(x) ? x : [x]).filter((v): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0)

/**
 * The steps of a plan the user approved: its top-level numbered lines, else its top-level bullets (a plan's sections
 * often hold bullets of context beside the numbered steps), at most twelve; fewer than two are no list.
 */
export function planSteps(text: string): string[] {
  const numbered: string[] = []
  const bullets: string[] = []
  for (const raw of text.split(/\r?\n/)) {
    const m = /^(\d{1,3}[.)]|[-*+])\s+(.+)$/.exec(raw)
    if (!m) continue
    const line = oneLine((m[2] ?? '').replace(/^\[[ xX]\]\s+/, '').replace(/\*\*|__|`/g, ''), STEP_NAME_MAX)
    if (!/[\p{L}\p{N}]/u.test(line)) continue
    ;(/^\d/.test(m[1] ?? '') ? numbered : bullets).push(line)
  }
  const steps = numbered.length >= 2 ? numbered : bullets
  return steps.length >= 2 ? steps.slice(0, PLAN_STEPS_MAX) : []
}

/** What a call of one of the agent's list tools changes, read with care: none for a call that says nothing usable. */
export function listChangeOf(tool: string, input: unknown, result: unknown): ListChange | undefined {
  const i = isObj(input) ? input : {}
  const r = isObj(result) ? result : {}
  const itemsOf = (x: unknown) => listOf(x, v => {
    const name = itemName(v)
    return name ? { name, status: listStatus(isObj(v) ? v.status : undefined) } : undefined
  })
  if (tool === 'TodoWrite') {
    const items = itemsOf(Array.isArray(i.todos) ? i.todos : r.newTodos)
    return Array.isArray(i.todos) || Array.isArray(r.newTodos) ? { items } : undefined
  }
  if (tool === 'TaskCreate') {
    const name = itemName(i)
    const task = isObj(r.task) ? r.task : {}
    const id = typeof task.id === 'string' || typeof task.id === 'number' ? String(task.id) : undefined
    return name ? { set: [{ ...(id ? { id } : {}), name, status: 'ahead' }] } : undefined
  }
  if (tool === 'TaskUpdate') {
    const id = typeof i.taskId === 'string' || typeof i.taskId === 'number' ? String(i.taskId) : undefined
    if (!id) return undefined
    const name = typeof i.subject === 'string' && i.subject.trim() ? oneLine(i.subject, NAME_MAX) : undefined
    const isDeleted = i.status === 'deleted'
    const status = i.status === undefined || isDeleted ? undefined : listStatus(i.status)
    return name || status || isDeleted ? { set: [pick({ id, name, status, isDeleted: isDeleted || undefined })] } : undefined
  }
  if (tool === 'ExitPlanMode') {
    // The plan is in the result; an older Claude Code gave it in the call.
    if (r.isAgent === true) return undefined
    const plan = typeof r.plan === 'string' ? r.plan : typeof i.plan === 'string' ? i.plan : ''
    const steps = planSteps(plan)
    return steps.length ? { items: steps.map(name => ({ name, status: 'ahead' as const })), isFromPlan: true } : undefined
  }
  if (tool === LIST_TOOL) {
    const c: ListChange = pick({
      items: Array.isArray(i.items) ? itemsOf(i.items) : undefined,
      done: places(i.done).length ? places(i.done) : undefined,
      start: places(i.start)[0],
      advance: i.advance === true || undefined,
      intro: typeof i.intro === 'string' && i.intro.trim() ? oneLine(i.intro, NAME_MAX) : undefined,
    })
    return Object.keys(c).length ? c : undefined
  }
  return undefined
}

/**
 * The map's own list, finished and kept as a task of its own: items never begun with nothing on them go; any other item
 * still open (at work, or never begun but holding what the user gave) is closed by the map without a mark, in orange,
 * never as done, and its open requests close with it. The task takes an id of its own, no longer the list.
 */
function retireList(b0: Board, now: number): Board {
  const b = clone(b0)
  const t = b.tasks.find(x => x.isAuto)
  if (!t) return b0
  const feed: FeedItem[] = []
  t.stages = t.stages.filter(isKeptOnRetire)
  for (const s of t.stages) {
    if (s.status !== 'run' && s.status !== 'wait' && s.status !== 'ahead') continue
    // One never begun has no start: its card shows only when it was closed.
    if (s.status === 'ahead') s.startedAt = undefined
    s.status = 'done'
    s.isAutoClosed = true
    s.isClosedForOtherWork = true
    s.at = now
    s.endedAt = now
    feed.push(entry({ at: now, kind: 'closed', text: i18n.t('feed.autoClosedOtherWork', { stage: label(s) }), isWarn: true, stage: s.id }))
    closeNeeds(s, now, feed)
  }
  let k = 2
  const ids = new Set([...b.tasks.map(x => x.id), ...(b.archive ?? []).map(x => x.id)])
  while (ids.has(`${AUTO_TASK}-${k}`)) k++
  t.id = `${AUTO_TASK}-${k}`
  delete t.isAuto
  // What the list left out is the new list's to leave out (see `applyList`).
  delete t.retired
  t.updatedAt = now
  pushFeed(t, feed)
  if (b.activeId === AUTO_TASK) b.activeId = undefined
  return b
}

/** An item a list keeps when it stays a task of its own: one begun, or with something on it; the rest go. */
const isKeptOnRetire = (s: Stage): boolean => s.status !== 'ahead' || s.items.length > 0

/**
 * The items of a whole list that a list left for other work holds, each with the status this change gives it: an item
 * of the change takes an item of that list by its name, once, the first ones first. A change with no whole list, or
 * one with none of those items (a list replaced whole), gives none: the agent's tool no longer sends them.
 */
function retiredItems(c: ListChange, stages: Stage[]): NonNullable<Task['retired']>['items'] {
  const left = stages.map(s => s.name)
  return (c.items ?? []).flatMap(x => {
    const k = left.indexOf(x.name)
    if (k < 0) return []
    left.splice(k, 1)
    return [{ name: x.name, status: x.status }]
  })
}

/**
 * A change to the list without the items lists left for other work hold: those stay in their tasks as they were, and
 * the new list holds only what is new. An item of a whole list goes by its name and status as the tool sent it then,
 * once per such item, the first ones first: one with another status, or one more of the same name, is new work. One of
 * TaskCreate or TaskUpdate goes by the id the tool gave it alone, whatever its name. The places `done` and `start` name
 * move with the items that are left.
 */
function withoutRetired(c: ListChange, was: NonNullable<Task['retired']>): ListChange {
  const ids = new Set(was.ids)
  const out: ListChange = { ...c }
  if (c.items) {
    const left = [...was.items]
    const isRetired = (x: { name: string; status: ListStatus }) => {
      const k = left.findIndex(y => y.name === x.name && y.status === x.status)
      if (k >= 0) left.splice(k, 1)
      return k >= 0
    }
    const kept = c.items.map((x, k) => ({ x, place: k + 1 })).filter(({ x }) => !isRetired(x))
    const placeOf = new Map(kept.map(({ place }, n) => [place, n + 1] as const))
    out.items = kept.map(({ x }) => x)
    const done = (c.done ?? []).flatMap(n => placeOf.get(n) ?? [])
    out.done = done.length ? done : undefined
    out.start = c.start === undefined ? undefined : placeOf.get(c.start)
  }
  if (c.set) out.set = c.set.filter(x => !(x.id && ids.has(`todo-${x.id}`)))
  return pick(out)
}

/** A stage made from a step of an approved plan: a stand-in until the agent's own list comes. */
const isPlanStep = (s: Stage): boolean => s.id.startsWith('plan-')

/**
 * The agent's own list on the map, a fallback: while a task the agent planned itself is current (`taskFor`),
 * nothing changes. Else one task of the map's own (`isAuto`, no file) holds the list, one stage per item, moved
 * through the same marks as the agent's (times, the log), items taken in any order. A full list keeps the history of
 * the items it still has; what the user gave on an item the list drops (decisions, answers, requests) moves to the
 * item at work, and a list emptied while it holds some stays, its items done. An approved plan's steps become stages
 * (`plan-1`…) only while there is no list of the agent's own, and the first item of that list takes their place.
 * `prompt`: the first line of the user's latest message of four words or more ({@link isTitlePrompt}): it names a list
 * the map starts, and names it again when the list takes up other work: a whole new list with none of the old items,
 * or new items after every item was done. With no such message the title stays. A list that takes up other work while
 * it holds decisions of the user's is not named again: it stays, finished, a task of its own with those decisions under
 * its own title (see `retireList`), and the new list starts a task of the map's own with only the items the old one did
 * not hold.
 */
export function applyList(b0: Board, c0: ListChange, now: number, prompt?: string): Board {
  const cur = taskFor(b0, 'current')
  if (cur && !cur.isAuto) return b0
  // The items of lists that stayed tasks of their own are left out of every later change the agent's tool sends whole,
  // until a whole list comes with none of the items, this list's or those: then they are no longer in it.
  const own = b0.tasks.find(x => x.isAuto)
  const isWhollyNew =
    !!c0.items?.length &&
    !c0.items.some(x => !!own?.stages.some(s => s.name === x.name) || !!own?.retired?.items.some(y => y.name === x.name))
  const retired = isWhollyNew ? undefined : own?.retired
  const c = retired ? withoutRetired(c0, retired) : c0
  if (c.isFromPlan && b0.tasks.some(t => t.isAuto && t.stages.some(s => !isPlanStep(s)))) return b0
  const b = clone(b0)
  let t = b.tasks.find(x => x.isAuto)
  if (t && isWhollyNew) delete t.retired
  const isNew = !t
  // Named after what the user last asked for, the first line of it; else «the agent's task list».
  const title = prompt ? oneLine(prompt.split(/\r?\n/).find(x => x.trim()) ?? '', AUTO_TITLE_MAX) : ''
  if (!t) {
    if (!c.items?.length && !c.set?.some(x => x.name && !x.isDeleted)) return b0
    t = { id: AUTO_TASK, title: title || i18n.t('auto.title'), isAuto: true, stages: [], updatedAt: now, lastMarkAt: now }
    b.tasks.push(t)
  }
  const tk = t
  const before = [...tk.stages]
  const wasNames = new Set(before.map(s => s.name))
  const wasAllDone = before.length > 0 && before.every(s => s.status === 'done' || s.status === 'skipped')
  // A whole list with none of the old items is other work: no item takes an old one's stage by its place.
  const isReplaced = !isNew && before.length > 0 && !!c.items?.length && c.items.every(x => !wasNames.has(x.name))
  const idAt = (k: number) => `${c.isFromPlan ? 'plan' : 'todo'}-${k + 1}`
  const want = new Map<Stage, ListStatus>()
  const is = (s: Stage) => want.get(s) ?? s.status
  if (c.items) {
    // An item keeps its stage by its text, else by its place when that stage's text is no other item's.
    const names = new Set(c.items.map(x => x.name))
    const used = new Set<Stage>()
    const take = (f: (s: Stage) => boolean) => {
      const s = tk.stages.find(x => !used.has(x) && f(x))
      if (s) used.add(s)
      return s
    }
    tk.stages = c.items.map((it, k) => {
      const s =
        take(x => x.name === it.name) ??
        (isReplaced ? undefined : take(x => x.id === idAt(k) && !names.has(x.name))) ??
        newStage({ id: idAt(k), name: it.name })
      s.id = idAt(k)
      s.name = it.name
      want.set(s, it.status)
      return s
    })
  }
  /** The first `todo-N` no stage holds: for an item that came with no id of its own. */
  const freeId = () => {
    let k = tk.stages.length
    while (tk.stages.some(y => y.id === idAt(k))) k++
    return idAt(k)
  }
  // A new item of the agent's own takes the place of a plan's steps.
  if ((c.set ?? []).some(x => x.name && !x.isDeleted && !tk.stages.some(y => !!x.id && y.id === `todo-${x.id}`))) {
    tk.stages = tk.stages.filter(s => !isPlanStep(s))
  }
  for (const x of c.set ?? []) {
    const id = x.id ? `todo-${x.id}` : freeId()
    let s = tk.stages.find(y => y.id === id)
    if (x.isDeleted) {
      if (s) tk.stages = tk.stages.filter(y => y !== s)
      continue
    }
    if (!s) {
      if (!x.name) continue
      s = newStage({ id, name: x.name })
      tk.stages.push(s)
    }
    if (x.name) s.name = x.name
    if (x.status) want.set(s, x.status)
  }
  for (const n of c.done ?? []) {
    const s = tk.stages[n - 1]
    if (s) want.set(s, 'done')
  }
  if (c.advance) {
    const at = tk.stages.map(is).lastIndexOf('run')
    for (const s of tk.stages) if (is(s) === 'run') want.set(s, 'done')
    const nx = tk.stages.find((s, k) => k > at && is(s) === 'ahead') ?? tk.stages.find(s => is(s) === 'ahead')
    if (nx) want.set(nx, 'run')
  }
  const started = c.start !== undefined ? tk.stages[c.start - 1] : undefined
  if (started) want.set(started, 'run')
  // Other work: the list is named again after what the user last asked for; the list's own title comes first.
  const isOtherWork = isReplaced || (wasAllDone && tk.stages.some(s => !wasNames.has(s.name)))
  const retitle = c.intro ?? (isOtherWork && title ? title : undefined)
  if (retitle && retitle !== tk.title) {
    // The user's decisions belong to the work they were made on, under its name: that list stays as it was, and the new
    // one takes only the items it did not hold.
    if (isOtherWork && before.some(s => s.items.some(it => it.kind === 'decision' && authorOf(it) === 'user'))) {
      // The items that stay in it; one that goes is no item of it, and the new list may take it.
      const stages = (b0.tasks.find(x => x.isAuto)?.stages ?? []).filter(isKeptOnRetire)
      const was = { items: retiredItems(c, stages), ids: stages.map(s => s.id) }
      const next = applyList(retireList(b0, now), withoutRetired(c, was), now, prompt)
      // The new list keeps those items as the agent's tool sent them, with those the old list left out already: the
      // tool goes on sending them all.
      const all = { items: [...(retired?.items ?? []), ...was.items], ids: [...(retired?.ids ?? []), ...was.ids] }
      const list = next.tasks.find(x => x.isAuto)
      const keep = all.items.length || all.ids.length ? all : undefined
      return list && keep ? { ...next, tasks: next.tasks.map(x => (x === list ? { ...x, retired: keep } : x)) } : next
    }
    tk.title = retitle
  }
  // The user's own on an item the list dropped stays: on the item at work, else the first; on the old items, done, when none is left.
  const kept = before.filter(s => !tk.stages.includes(s) && s.items.some(isUsersItem))
  if (kept.length) {
    const to = tk.stages.find(s => is(s) === 'run') ?? tk.stages[0]
    if (to) to.items = [...to.items, ...kept.flatMap(s => s.items.filter(isUsersItem))].sort((x, y) => x.at - y.at)
    else {
      tk.stages = kept
      for (const s of kept) want.set(s, 'done')
    }
  }
  // Done first, so that what starts next never finds a neighbour still at work.
  const feed: FeedItem[] = []
  for (const st of ['done', 'run', 'ahead'] as const) {
    for (const [s, w] of want) if (w === st && s.status !== w && tk.stages.includes(s)) mark(tk, s, w, now, feed)
  }
  if (!tk.stages.length) {
    if (isNew) return b0
    b.tasks = b.tasks.filter(x => x !== tk)
    if (b.activeId === tk.id) b.activeId = undefined
    return b
  }
  b.activeId = tk.id
  tk.updatedAt = now
  tk.lastMarkAt = now
  pushFeed(tk, feed)
  return b
}
