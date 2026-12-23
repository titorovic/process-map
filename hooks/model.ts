// Pure logic of the map: no `$`, so tests run it directly.
import type {
  AgentRun,
  Board,
  CardItem,
  FeedItem,
  ItemKind,
  Round,
  SkillStage,
  Stage,
  StageStatus,
  Task,
} from '../types'
import * as i18n from './i18n'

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
}

export type ProgressInput = {
  op: 'plan' | 'stage' | 'round' | 'note' | 'explain'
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
  reason?: string
  verdict?: string
  issues?: number
  point?: boolean
  kind?: 'need' | 'need_done' | 'answer' | 'decision' | 'status'
  text?: string
  why?: string
  rejected?: string
  /** `po`: the word 0.4 and earlier took for the user; read as `user`. */
  by?: 'user' | 'agent' | 'po'
  row?: string
}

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
const TURNS_MAX = 20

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

export const roundsCounted = (s: Stage): number =>
  s.cycle ? s.cycle.rounds.filter(r => !r.isPoint).length : 0

export const isOverLimit = (s: Stage): boolean =>
  !!s.cycle?.max && roundsCounted(s) > s.cycle.max

/** Deviations the header counts: missed, off-plan, returns, closed without a mark, rounds past the limit. */
export const deviations = (t: Task): number =>
  t.stages.filter(s => s.status === 'missed' || s.isOffPlan || s.isReturn || isClosedByMap(s) || isOverLimit(s))
    .length

/** The map closed the stage itself (another began): true only while it stays so, not once it is marked again. */
export const isClosedByMap = (s: Stage): boolean => !!s.isAutoClosed && s.status === 'done'

export const openNeeds = (t: Task): { stage: Stage; item: CardItem; n: number }[] =>
  t.stages.flatMap(stage =>
    stage.items
      .map((item, n) => ({ stage, item, n }))
      .filter(x => x.item.kind === 'need' && !x.item.isDone),
  )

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

/** One line, at most `max` characters: a name or a note put into a text for the agent. */
export function oneLine(text: string, max = 200): string {
  const x = text.replace(/\s+/g, ' ').trim()
  return x.length > max ? `${x.slice(0, max - 1)}…` : x
}

/** Where an unreadable progress.json is put aside, so a fresh map does not write over it. */
export const brokenPath = (path: string, at: number): string => path.replace(/progress\.json$|\.json$/i, m => `${m.replace(/\.json$/i, '')}.broken-${at}.json`)

function findTask(b: Board, id?: string): Task | undefined {
  const want = id ?? b.activeId
  return b.tasks.find(t => t.id === want) ?? (id ? undefined : b.tasks[b.tasks.length - 1])
}

/** A stage's name in quotes, for a text of the log. */
const label = (s: Stage) => i18n.t('common.quoted', { text: s.name })

const STATUSES: StageStatus[] = ['run', 'done', 'wait', 'skipped', 'ahead', 'missed']
const KINDS: ItemKind[] = ['need', 'answer', 'decision', 'status']

/** The longest text the map keeps: a name, and a note or any other text. */
const NAME_MAX = 200
const TEXT_MAX = 2_000

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
const str = (x: unknown, max = TEXT_MAX): string | undefined =>
  typeof x === 'string' ? (x.length > max ? `${x.slice(0, max - 1)}…` : x) : undefined
const num = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined)
const flag = (x: unknown): true | undefined => (x === true ? true : undefined)
const listOf = <T>(x: unknown, f: (v: unknown) => T | undefined): T[] =>
  Array.isArray(x) ? x.map(f).filter((v): v is T => v !== undefined) : []
/** Drops the keys left undefined, so a value read back looks like one the map wrote. */
const pick = <T extends object>(o: T): T =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T

const normRound = (x: unknown): Round | undefined =>
  isObj(x)
    ? pick({ verdict: str(x.verdict, NAME_MAX) ?? '?', issues: num(x.issues), note: str(x.note), isPoint: flag(x.isPoint), at: num(x.at) ?? 0 })
    : undefined

const normItem = (x: unknown): CardItem | undefined => {
  if (!isObj(x) || !KINDS.includes(x.kind as ItemKind)) return undefined
  const text = str(x.text)
  if (text === undefined) return undefined
  const by = x.by === 'user' || x.by === 'agent' || x.by === 'po' ? (x.by as CardItem['by']) : undefined
  return pick({
    kind: x.kind as ItemKind,
    text,
    why: str(x.why),
    rejected: str(x.rejected),
    by,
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
    result: str(x.result),
  })
}

const normFeed = (x: unknown): FeedItem | undefined => {
  if (!isObj(x)) return undefined
  const text = str(x.text)
  const at = num(x.at)
  if (text === undefined || at === undefined) return undefined
  return pick({ at, text, isWarn: flag(x.isWarn), stage: str(x.stage, NAME_MAX), isTurn: flag(x.isTurn), isAutoClose: flag(x.isAutoClose) })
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
    isAutoClosed: flag(x.isAutoClosed),
    isDropped: flag(x.isDropped),
    isParallel: flag(x.isParallel),
    isBackfill: flag(x.isBackfill),
    isFromSkill: flag(x.isFromSkill),
    cycle,
    agents: listOf(x.agents, normAgent),
    items: listOf(x.items, normItem),
    at: num(x.at),
    startedAt: num(x.startedAt),
    endedAt: num(x.endedAt),
    explain: str(x.explain),
  })
}

/**
 * A task read from a file or an older value, checked all the way down: whatever is missing is filled, whatever
 * is broken is dropped, long texts are cut. A substage's parent must be a top-level stage of the task.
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
  const at = num(x.updatedAt) ?? 0
  return pick({
    id,
    title: str(x.title, NAME_MAX) ?? id,
    goal: str(x.goal),
    result: str(x.result),
    next: str(x.next),
    file: str(x.file),
    stages,
    updatedAt: at,
    lastMarkAt: num(x.lastMarkAt) ?? at,
    explain: str(x.explain),
    seenAt: num(x.seenAt),
    feed: Array.isArray(x.feed) ? listOf(x.feed, normFeed) : undefined,
    turns: Array.isArray(x.turns)
      ? listOf(x.turns, v => (isObj(v) && typeof v.text === 'string' && num(v.at) !== undefined ? { at: num(v.at) ?? 0, text: str(v.text) ?? '' } : undefined))
      : undefined,
    skill: str(x.skill, NAME_MAX),
    skillStages: Array.isArray(x.skillStages) ? listOf(x.skillStages, normSkillStage) : undefined,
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
  // Substages that run side by side are taken in any order: none is missed, none closes another.
  const isSideBySide = !!parent?.isParallel
  if (status !== 'ahead' && !isSideBySide) {
    for (const x of sib.slice(0, idx)) {
      if (x.status !== 'ahead') continue
      if (x.isOptional) {
        x.status = 'skipped'
        x.note = i18n.t('note.notNeeded')
      } else {
        x.status = 'missed'
        feed.push({ at: now, text: i18n.t('feed.missed', { stage: label(x) }), isWarn: true, stage: x.id })
      }
    }
  }
  if ((status === 'run' || status === 'wait') && (s.status === 'done' || s.status === 'skipped')) {
    // A stage the map closed by itself was never finished: taking it up again is no return.
    if (s.isAutoClosed) s.isAutoClosed = undefined
    else {
      s.isReturn = true
      feed.push({ at: now, text: i18n.t('feed.return', { stage: label(s) }), isWarn: true, stage: s.id })
    }
  }
  // A parent that runs because a substage moved is not a new step: its running neighbours stay.
  // A neighbour whose agents still work, or whose substages still run or wait, is not done either.
  if (status === 'run' && !isFromSubstage && !isSideBySide) {
    for (const x of sib) {
      if (x !== s && x.status === 'run' && !hasWorkGoingOn(t, x)) {
        x.status = 'done'
        x.isAutoClosed = true
        x.endedAt = now
        feed.push({ at: now, text: i18n.t('feed.autoClosed', { stage: label(x), next: label(s) }), isAutoClose: true, stage: x.id })
      }
    }
  }
  if (status === 'skipped' && !reason) {
    s.status = 'missed'
    s.note = i18n.t('note.skippedNoReason')
    feed.push({ at: now, text: i18n.t('feed.skippedNoReason', { stage: label(s) }), isWarn: true, stage: s.id })
  } else {
    if (status === 'skipped') s.note = reason
    if (s.status === 'missed' && status === 'done') s.note = i18n.t('note.markedLater')
    s.status = status
    // A mark of the agent's own replaces the map's closing.
    s.isAutoClosed = undefined
  }
  s.at = now
  stamp(t, s, now)
  // A finished stage asks nothing any more.
  if (status === 'done' || status === 'skipped') {
    for (const it of s.items) if (it.kind === 'need' && !it.isDone) it.isDone = true
  }
  if (status === 'run' && !isFromSubstage) feed.push({ at: now, text: `▶ ${label(s)}`, stage: s.id })
  if (status === 'done') feed.push({ at: now, text: `✓ ${i18n.t('feed.done', { stage: label(s) })}`, stage: s.id })
  if (status === 'wait') feed.push({ at: now, text: `⏸ ${i18n.t('feed.waiting', { stage: label(s) })}`, stage: s.id })
  if (s.parent && status !== 'ahead') {
    const p = parent
    // The parent runs once a substage moves; a parent left waiting, or closed by the map, runs again when the work goes on.
    if (
      p &&
      (p.status === 'ahead' || p.status === 'missed' || isClosedByMap(p) || (p.status === 'wait' && status !== 'wait'))
    ) {
      mark(t, p, 'run', now, feed, undefined, true)
    }
  }
}

/** What the agent is told besides «shown»: what the map did by itself, and what stays open. */
function replyOf(t: Task, feed: FeedItem[], head: string): string {
  // Only this call's entries reach here, each flagged as it was made.
  const own = feed.filter(f => f.isWarn || f.isAutoClose).map(f => f.text)
  const waits = t.stages.filter(s => s.status === 'wait').map(s => `«${s.name}»`)
  const needs = openNeeds(t).length
  const parts = [head]
  if (own.length) parts.push(`The map also marked by itself: ${own.join('; ')}.`)
  if (waits.length || needs) {
    parts.push(
      `Open for the user: ${[waits.length ? `waits ${waits.join(', ')}` : '', needs ? `requests ${needs}` : ''].filter(Boolean).join('; ')}.`,
    )
  }
  return parts.join(' ')
}

const pushFeed = (t: Task, feed: FeedItem[]) => {
  if (feed.length) t.feed = [...(t.feed ?? []), ...feed].slice(-FEED_MAX)
}

/** Applies one call of the agent's `progress` tool. */
export function apply(b0: Board, i0: ProgressInput, now: number): Applied {
  const i = capInput(i0)
  const b = clone(b0)
  const feed: FeedItem[] = []
  const fail = (reply: string): Applied => ({ board: b0, feed: [], reply, isError: true })

  if (i.op === 'plan') {
    const id = i.task ?? (i.title ? slug(i.title) : b.activeId)
    if (!id) return fail('op "plan" needs `task` or `title`.')
    if (i.stages) {
      const problem = planProblem(i.stages)
      if (problem) return fail(`op "plan": ${problem}`)
    }
    let t = b.tasks.find(x => x.id === id)
    if (!t) {
      t = { id, title: i.title ?? id, stages: [], updatedAt: now, lastMarkAt: now }
      b.tasks.push(t)
    }
    if (i.title !== undefined) t.title = i.title
    if (i.goal !== undefined) t.goal = i.goal
    if (i.result !== undefined) t.result = i.result
    if (i.next !== undefined) t.next = i.next
    if (i.file !== undefined) t.file = i.file
    // A skill that just started brings its stages into this plan, and into every later one of the task.
    if (b.skill && now - b.skill.at < SKILL_TTL && i.stages) {
      t.skill = b.skill.name
      t.skillStages = b.skill.stages
      b.skill = undefined
    }
    let added: string[] = []
    if (i.stages) {
      let defs = i.stages
      if (t.skillStages?.length) {
        const merged = withSkillStages(defs, t.skillStages)
        defs = merged.defs
        added = merged.added
      }
      const old = new Map(t.stages.map(s => [s.id, s] as const))
      const renamed = new Map<string, string>()
      const next = defs.map(d => {
        let o = old.get(d.id)
        if (!o && d.from && old.has(d.from)) {
          o = old.get(d.from)
          old.delete(d.from)
          renamed.set(d.from, d.id)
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
            // A stage the plan now names is in the plan, whatever it was before.
            isOffPlan: undefined,
            isDropped: undefined,
            cycle: fresh.cycle ? { ...fresh.cycle, rounds: o.cycle?.rounds ?? [] } : o.cycle,
          }
        }
        if (added.includes(d.id)) s.isFromSkill = true
        // Work done before the map: set as it stands, with no news and no missed stages.
        if (d.status && d.status !== s.status) {
          s.status = d.status === 'skipped' && !d.text ? 'skipped' : d.status
          s.isBackfill = true
          s.isAutoClosed = undefined
          s.at = s.at ?? now
        }
        if (d.text) s.note = d.text
        return s
      })
      // Stages the new plan drops but that saw work stay, as off-plan.
      for (const o of old.values()) {
        if (o.status !== 'ahead' || o.items.length) next.push({ ...o, isOffPlan: true })
      }
      for (const s of next) {
        if (s.parent && renamed.has(s.parent)) s.parent = renamed.get(s.parent)
      }
      // The flags the old one-at-a-time rule put on substages that run side by side are dropped.
      for (const p of next.filter(s => s.isParallel)) {
        for (const c of next.filter(s => s.parent === p.id)) {
          c.isAutoClosed = undefined
          c.isReturn = undefined
          if (c.status === 'missed' && !c.items.length) c.status = 'ahead'
        }
      }
      t.stages = next
    }
    for (const d of i.drop ?? []) {
      let s = t.stages.find(x => x.id === d.id)
      if (!s) {
        const k = t.skillStages?.find(x => x.id === d.id)
        if (!k) continue
        s = newStage({ id: k.id, name: k.name, parent: k.parent })
        s.isFromSkill = true
        t.stages.push(s)
      }
      s.status = 'skipped'
      s.isDropped = true
      s.isOffPlan = undefined
      s.note = d.reason
      s.at = now
      feed.push({ at: now, text: i18n.t('feed.dropped', { stage: label(s), reason: d.reason }), stage: s.id })
    }
    b.activeId = id
    t.updatedAt = now
    t.lastMarkAt = now
    pushFeed(t, feed)
    const fromSkill = added.length ? ` Added from the skill «${t.skill}»: ${added.join(', ')}; drop one with drop: [{id, reason}] if it does not apply.` : ''
    return { board: b, feed, reply: replyOf(t, feed, `Plan of "${t.title}": ${t.stages.length} stages.${fromSkill}`), task: t }
  }

  const t = findTask(b, i.task)
  if (!t) return fail('No task yet: call op "plan" first, with the full list of stages.')
  if (i.next !== undefined) t.next = i.next
  b.activeId = t.id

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
      const cur = currentStage(t)
      const at = cur ? t.stages.indexOf(cur) + 1 : t.stages.length
      t.stages.splice(at, 0, s)
      feed.push({ at: now, text: i18n.t('feed.offPlan', { stage: label(s) }), isWarn: true, stage: s.id })
    }
    if (i.status === 'wait' && !i.text && !s.items.some(x => x.kind === 'need' && !x.isDone)) {
      return fail('op "stage" with status "wait" needs `text`: what you need from the user, in one short line.')
    }
    if (i.status === 'done' && !s.parent && !i.text && !s.note) {
      return fail('op "stage" done for a top-level stage needs `text`: its gist in one line, shown on the card.')
    }
    mark(t, s, i.status, now, feed, i.reason)
    if (i.text) s.note = i.text
  } else if (i.op === 'round') {
    const s = i.id
      ? t.stages.find(x => x.id === i.id)
      : t.stages.find(x => isLive(x) && x.cycle) ?? latestRunning(t)
    if (!s) return fail('op "round": no such stage; pass `id` of the review stage.')
    s.cycle = s.cycle ?? { rounds: [] }
    s.cycle.rounds.push({
      verdict: i.verdict ?? '?',
      ...(i.issues !== undefined ? { issues: i.issues } : {}),
      ...(i.text ? { note: i.text } : {}),
      ...(i.point ? { isPoint: true } : {}),
      at: now,
    })
    const n = roundsCounted(s)
    const what = i.point ? i18n.t('feed.spotCheck') : i18n.t('feed.round', { n })
    const verdict = i.verdict ?? '?'
    const end =
      i.issues !== undefined
        ? i18n.t('feed.roundEndIssues', { stage: label(s), what, verdict, n: i.issues })
        : i18n.t('feed.roundEnd', { stage: label(s), what, verdict })
    feed.push({
      at: now,
      text: `↻ ${end}`,
      isWarn: isOverLimit(s),
      stage: s.id,
    })
  } else if (i.op === 'note') {
    if (i.kind === 'need_done') {
      const pool = i.id ? t.stages.filter(x => x.id === i.id) : t.stages
      if (i.id && !pool.length) return fail(`op "note": no stage "${i.id}".`)
      let closed = 0
      for (const s of pool) {
        for (const it of s.items) {
          if (it.kind === 'need' && !it.isDone && (!i.text || it.text.startsWith(i.text))) {
            it.isDone = true
            closed++
          }
        }
      }
      if (!closed) {
        const open = openNeeds(t).map(x => `«${x.item.text}» (${x.stage.id})`)
        return fail(`op "note" need_done: no open request matches. Open: ${open.length ? open.join('; ') : 'none'}.`)
      }
    } else {
      const s = i.id ? t.stages.find(x => x.id === i.id) : noteStage(t)
      if (!s) return fail(i.id ? `op "note": no stage "${i.id}".` : 'op "note": no stage to attach it to; pass `id`.')
      if (!i.text) return fail('op "note" needs `text`.')
      const kind = i.kind ?? 'status'
      s.items.push({
        kind,
        text: i.text,
        ...(i.why ? { why: i.why } : {}),
        ...(i.rejected ? { rejected: i.rejected } : {}),
        ...(i.by ? { by: i.by === 'po' ? 'user' : i.by } : {}),
        at: now,
      })
      if (kind === 'need') feed.push({ at: now, text: `⏸ ${i18n.t('feed.need', { text: i.text })}`, stage: s.id })
      if (kind === 'decision') feed.push({ at: now, text: i18n.t('feed.decision', { text: i.text }), stage: s.id })
      if (kind === 'answer') feed.push({ at: now, text: i18n.t('feed.answer', { text: i.text }), stage: s.id })
    }
  } else if (i.op === 'explain') {
    if (!i.row || !i.text) return fail('op "explain" needs `row` (from the request) and `text`.')
    const [kind, taskId, stageId, n] = i.row.split(':')
    const tt = b.tasks.find(x => x.id === taskId) ?? t
    if (kind === 't') tt.explain = i.text
    else {
      const s = tt.stages.find(x => x.id === stageId)
      if (!s) return fail(`op "explain": row ${i.row} not found.`)
      if (kind === 's') s.explain = i.text
      else {
        const it = s.items[Number(n)]
        if (!it) return fail(`op "explain": row ${i.row} not found.`)
        it.explain = i.text
      }
    }
  }

  t.updatedAt = now
  t.lastMarkAt = now
  pushFeed(t, feed)
  return { board: b, feed, reply: replyOf(t, feed, 'Shown on the map.'), task: t }
}

/** A subagent started: it goes under the stage marked running last. */
export function attachAgent(b0: Board, run: AgentRun): Board {
  const b = clone(b0)
  const t = findTask(b)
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
  result?: string,
): Board {
  let hit = false
  const b = clone(b0)
  for (const t of b.tasks) {
    for (const s of t.stages) {
      for (const a of s.agents) {
        if (a.key !== key) continue
        // The end of the agent's turn may come before its report: the report still tells a failure and a result.
        const isEnd = a.status === 'run' || (status === 'failed' && a.status === 'done')
        if (isEnd) {
          a.status = status
          a.endedAt = a.endedAt ?? now
          hit = true
          if (status === 'failed') {
            t.feed = [...(t.feed ?? []), { at: now, text: i18n.t('feed.agentFailed', { label: a.label }), isWarn: true, stage: s.id }].slice(-FEED_MAX)
          }
        }
        if (result && !a.result) {
          a.result = result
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
          a.result = a.result ?? i18n.t('note.agentEndUnknown')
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
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

/** A turn of the main loop ended: its first line goes to the task's log. */
export function noteTurn(b0: Board, text: string, now: number): Board {
  const b = clone(b0)
  const t = findTask(b)
  const line = firstLine(text)
  if (!t || !line) return b0
  t.turns = [...(t.turns ?? []), { at: now, text: line }].slice(-TURNS_MAX)
  t.feed = [...(t.feed ?? []), { at: now, text: i18n.t('feed.turn', { text: line }), isTurn: true }].slice(-FEED_MAX)
  return b
}

/** How many tasks the board keeps whole; older ones stay in their files and in the archive list. */
const KEEP = 5

/** What a stage keeps when the board is still too big: open requests always, then the latest. */
const ITEMS_KEPT = 30
const AGENTS_KEPT = 10
const ROUNDS_KEPT = 20

function trimStage(s: Stage): Stage {
  const items =
    s.items.length > ITEMS_KEPT
      ? s.items.filter((it, n) => (it.kind === 'need' && !it.isDone) || n >= s.items.length - ITEMS_KEPT)
      : s.items
  const agents =
    s.agents.length > AGENTS_KEPT ? s.agents.filter((a, n) => a.status === 'run' || n >= s.agents.length - AGENTS_KEPT) : s.agents
  const cycle = s.cycle && s.cycle.rounds.length > ROUNDS_KEPT ? { ...s.cycle, rounds: s.cycle.rounds.slice(-ROUNDS_KEPT) } : s.cycle
  return { ...s, items, agents, ...(cycle ? { cycle } : {}) }
}

/** Keeps the board under what the session stores for it: older tasks go to the archive, long logs shrink. */
export function fit(b0: Board, limit = 90_000): Board {
  let b = b0
  const archive = (out: Task[]) => {
    const rest = b.tasks.filter(t => !out.includes(t))
    const list = [
      ...out.map(t => ({ id: t.id, title: t.title, ...(t.file ? { file: t.file } : {}), at: t.updatedAt })),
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
    tasks: b.tasks.map(t => ({ ...t, feed: (t.feed ?? []).slice(-50), turns: (t.turns ?? []).slice(-5) })),
  }
  while (JSON.stringify(b).length > limit && b.tasks.length > 1) {
    const order = [...b.tasks].filter(t => t.id !== b.activeId).sort((x, y) => x.updatedAt - y.updatedAt)
    if (!order[0]) break
    archive([order[0]])
  }
  // One task alone can still be too big: its stages keep their open requests and their latest notes, agents and rounds.
  if (JSON.stringify(b).length > limit) {
    b = { ...b, tasks: b.tasks.map(t => ({ ...t, feed: (t.feed ?? []).slice(-20), stages: t.stages.map(trimStage) })) }
  }
  return b
}

/** Parses a skill's «map-stages» block: `id: Name {cycle, max=3, optional, parallel}`, indented for a substage. */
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
  if (s.status === 'run' || s.status === 'wait') return { start: s.startedAt ?? s.at }
  if (s.status !== 'done') return {}
  if (s.isBackfill && !s.startedAt && !s.endedAt) return {}
  return { start: s.startedAt, end: s.endedAt ?? s.at }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** «09:12» in every language, with the day beside it when not today: «23:40, 22.12», "23:40, Dec 22". */
export function clockOf(at: number, now: number): string {
  const d = new Date(at)
  const today = new Date(now)
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const isToday = d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate()
  if (isToday) return hm
  const day = d.getDate()
  const month = d.getMonth() + 1
  const mon = i18n.t('clock.months').split(',')[month - 1]?.trim() ?? String(month)
  const date = i18n.t('clock.date', { d: day, dd: pad(day), m: month, mm: pad(month), mon })
  return i18n.t('clock.withDate', { time: hm, date })
}

/** «09:12 – 09:40» for a done stage, «с 09:12» ("from 09:12") for one at work, nothing for one ahead. */
export function timesText(s: Stage, now: number): string | undefined {
  const { start, end } = stageTimes(s)
  if (end !== undefined) {
    return start !== undefined
      ? i18n.t('clock.range', { start: clockOf(start, now), end: clockOf(end, now) })
      : i18n.t('clock.until', { time: clockOf(end, now) })
  }
  if (start !== undefined) return i18n.t('clock.since', { time: clockOf(start, now) })
  return undefined
}
