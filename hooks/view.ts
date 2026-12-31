// Pure helpers the pane and the hooks share: what waits for the user, times and counts in words, a task's and a
// stage's status as shown. No `$` and no drawing.
import type { Board, CardItem, FeedItem, Live, Stage, StageStatus, Task } from '../types'
import {
  authorOf,
  challengedCount,
  decisionCounts,
  isClosedByMap,
  isLoopFailing,
  isNeedShown,
  isRoundPassing,
  itemKey,
  loopOf,
  replacementsSince,
  stageTimes,
  taskFor,
  waitingFor,
  type Author,
  type Waiting,
} from './model'
import * as i18n from './i18n'

/** One thing the user is asked for, wherever it lives: a form, a permission, a request or a waiting stage. */
export type NeedOf = {
  key: string
  text: string
  since: number
  kind?: 'form' | 'permission'
  taskId?: string
  taskTitle?: string
  stage?: Stage
  /** The row «?» names for the agent (a request's item, or the stage that waits), and the agent's answer to it. */
  row?: string
  explain?: string
}

/**
 * Every request to the user: the session's (forms, permissions), then each task's by {@link waitingFor}. A form where
 * you decide, open while a stage of its task where you decide waits for you (the stage itself, or its own request), is
 * one request with that stage: the form's row names the stage and takes you to it, and the stage's own row goes.
 */
export const needsOfAll = (b: Board, l: Live, first?: Task): NeedOf[] => {
  /** What a form stands for: the stage's own row (its request, or the stage that waits), by task. */
  const merged = new Map<string, Waiting[]>()
  const forms = l.needs.map((n): NeedOf => {
    const need: NeedOf = { key: n.key, text: n.text, since: n.since, kind: n.kind }
    const tk = n.isDecision && n.taskId ? b.tasks.find(x => x.id === n.taskId) : undefined
    const taken = (tk && merged.get(tk.id)) ?? []
    const stop = tk && waitingFor(tk).find(w => w.stage.isStop && (w.stage.status === 'wait' || !!w.item) && !taken.some(x => x.stage === w.stage))
    if (!tk || !stop) return need
    merged.set(tk.id, [...taken, stop])
    return { ...need, taskId: tk.id, taskTitle: tk.title, stage: stop.stage }
  })
  const ofTask = (tk: Task): NeedOf[] =>
    waitingFor(tk).flatMap((w): NeedOf[] => {
      const { stage, item, n } = w
      // The row a form stands for: that form says it.
      if ((merged.get(tk.id) ?? []).some(x => x.stage === stage && x.item === item)) return []
      const base = { taskId: tk.id, taskTitle: tk.title, stage }
      if (item) {
        const key = itemKey(tk.id, stage.id, item, n ?? 0)
        return [{ ...base, key, row: key, explain: item.explain, text: item.text, since: item.at }]
      }
      // A stage that waits without a request of its own: its text says what it waits for.
      const s = stage
      return [{ ...base, key: `w:${tk.id}:${s.id}`, row: `s:${tk.id}:${s.id}`, explain: s.explain, text: s.note ?? i18n.t('need.stageWaits'), since: s.at ?? 0 }]
    })
  const head = first ?? taskFor(b, 'pane')
  return [...forms, ...(head ? ofTask(head) : []), ...b.tasks.filter(x => x !== head).flatMap(ofTask)]
}

/** A duration in words: «under a minute», «4 min», «2 h», «2 h 5 min», «3 d». */
export const duration = (ms: number): string => {
  if (ms < 60_000) return i18n.t('time.underMin')
  const m = Math.round(ms / 60_000)
  if (m >= 24 * 60) return i18n.t('time.days', { n: Math.floor(m / (24 * 60)) })
  if (m < 60) return i18n.t('time.min', { n: m })
  // Whole hours read «2 h», never «2 h 0 min».
  return m % 60 ? i18n.t('time.hourMin', { h: Math.floor(m / 60), m: m % 60 }) : i18n.t('time.hour', { n: m / 60 })
}

/** A moment that long ago, in words: «4 min ago», and «just now» for one under a minute ago. */
export const ago = (ms: number): string => (ms < 60_000 ? i18n.t('time.justNow') : i18n.t('time.ago', { time: duration(ms) }))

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

/** «09:12 – 09:40» for a done stage, «from 09:12» for one at work, nothing for one ahead. */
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

/** A name in the quotes of the language of the moment. */
export const quoted = (text: string): string => i18n.t('common.quoted', { text })

/** Decisions counted by author, in words: «you — 3 · agent — 7», a side with none left out. */
export const countsText = (c: Record<Author, number>): string =>
  [
    c.user ? i18n.t('decisions.yours', { n: c.user }) : '',
    c.agent ? i18n.t('decisions.agent', { n: c.agent }) : '',
    c.none ? i18n.t('decisions.none', { n: c.none }) : '',
  ]
    .filter(Boolean)
    .join(' · ')

export const countsOf = (list: CardItem[]): Record<Author, number> => {
  const c: Record<Author, number> = { user: 0, agent: 0, none: 0 }
  for (const it of list) c[authorOf(it)]++
  return c
}

/** A status in words: what a stage's sign says aloud and the legend lists. */
export const word = (s: StageStatus): string => i18n.t(`status.${s}` as const)

/**
 * What goes on in a loop whose last round did not pass ({@link isLoopFailing}) while no round runs: «fixing now» while
 * the agent is at work on its task (`isBusy`: the session is busy and the loop is in the task the agent works on), else
 * «fixes pending»: no fix is under way while it is idle or busy with another task.
 */
export const fixingText = (isBusy: boolean): string => i18n.t(isBusy ? 'cycle.fixing' : 'cycle.fixPending')

/** A loop whose last round did not pass and whose fixes are not yet told: that round says no `fixed`. */
const isFixDue = (s: Stage): boolean => isLoopFailing(s) && !loopOf(s).last?.fixed

/**
 * A running cycle in words: how the last round went (its verdict as the reviewer gave it), what happens now, what is
 * left. «Fixing now» or «fixes pending» ({@link fixingText}) only while the loop is failing and its fixes are not told;
 * after a round that passed, or one with what was fixed, nothing.
 */
export const cycleCaption = (s: Stage, isBusy: boolean): string => {
  const rs = s.cycle?.rounds ?? []
  const last = rs[rs.length - 1]
  const n = loopOf(s).rounds
  const isRoundRunning = s.agents.some(a => a.status === 'run')
  const parts: string[] = []
  if (last) {
    const what = i18n.t('cycle.round', { n })
    const verdict = last.verdict
    parts.push(
      last.issues !== undefined && isRoundPassing(last) !== true
        ? i18n.t('cycle.lastWithIssues', { what, verdict, issues: i18n.tn('cycle.majorIssues', last.issues) })
        : i18n.t('cycle.last', { what, verdict }),
    )
  }
  const going =
    s.status === 'wait'
      ? i18n.t('status.wait')
      : isRoundRunning
        ? i18n.t('cycle.roundRunning', { n: n + 1 })
        : isFixDue(s)
          ? fixingText(isBusy)
          : n
            ? ''
            : i18n.t('cycle.notStarted')
  if (going) parts.push(going)
  return parts.join(' · ')
}

/** A review loop that is over, in words: how many rounds it took and the last verdict as the reviewer gave it. */
export const cycleSummary = (s: Stage): string | undefined => {
  const { rounds, last } = loopOf(s)
  if (!last) return undefined
  return i18n.tn('cycle.summary', rounds, { verdict: last.verdict })
}

/**
 * A loop's rounds in a line, as the terminal shows them and the picture's caption says them: «↻ 4 · 0». No arrow: an
 * arrow ends a row that takes you elsewhere.
 */
export const roundsText = (s: Stage): string => {
  const rs = s.cycle?.rounds ?? []
  if (!rs.length) return '↻'
  const one = (i: number): string => {
    const r = rs[i]
    if (!r) return ''
    return r.issues !== undefined ? String(r.issues) : r.verdict
  }
  return `↻ ${shownRounds(rs.length)
    .map(i => (i < 0 ? '–' : one(i)))
    .join(' · ')
    .replace(' · – · ', ' – ')}`
}

/** At most this many rounds on a card's title row; past it, the first two and the last two. */
export const ROUNDS_MAX = 5

/**
 * The rounds a card's title row shows, by index: all of them up to {@link ROUNDS_MAX}, else the first two and the last
 * two, `-1` for the dash that stands for those between. The open card lists every round.
 */
export const shownRounds = (n: number): number[] =>
  n <= ROUNDS_MAX ? Array.from({ length: n }, (_, i) => i) : [0, 1, -1, n - 2, n - 1]

/** A review loop marked done while its last round did not pass: its summary says so in orange. */
export const isClosedOnFail = (s: Stage): boolean => !!s.cycle && s.status === 'done' && isLoopFailing(s)

/**
 * How far a task is along, as the head says it and the bar's picture is named: its top-level stages done, those the map
 * closed by itself counted apart ({@link isClosedByMap}: not done, hollow on the bar as their nodes are), and those
 * skipped, so «7 of 9» on a finished task does not read as two still to do.
 */
export const progressOf = (tk: Task): { done: number; total: number; skipped: number; closed: number; text: string } => {
  const top = tk.stages.filter(s => !s.parent)
  const closed = top.filter(isClosedByMap).length
  const counts = {
    done: top.filter(s => s.status === 'done').length - closed,
    total: top.length,
    skipped: top.filter(s => s.status === 'skipped').length,
    closed,
  }
  const key =
    counts.skipped && closed ? 'head.progressSkippedClosed' : closed ? 'head.progressClosed' : counts.skipped ? 'head.progressSkipped' : 'head.progress'
  return { ...counts, text: i18n.t(key, counts) }
}

export const taskStatus = (t: Task): StageStatus => {
  if (t.stages.some(s => s.status === 'wait')) return 'wait'
  if (t.stages.some(s => s.status === 'run')) return 'run'
  // Finished once no top-level stage is left to do (an optional one never begun is not): a substage never begun is
  // passed over with its stage.
  const top = t.stages.filter(s => !s.parent)
  if (top.some(s => s.status !== 'ahead') && top.every(s => s.status !== 'ahead' || s.isOptional)) return 'done'
  return 'ahead'
}

/** The status a stage shows: the hottest of its own and its substages'. */
export const HEAT: Record<StageStatus, number> = { wait: 5, missed: 4, run: 3, done: 2, skipped: 1, ahead: 0 }
export const shownOf = (tk: Task, s: Stage): StageStatus =>
  tk.stages
    .filter(x => x.parent === s.id)
    .reduce<StageStatus>((acc, x) => (HEAT[x.status] > HEAT[acc] ? x.status : acc), s.status)

/**
 * What a card says about how its stage went off the plan: missed, skipped, dropped, closed by the map (a substage
 * closed with its stage names that stage). In orange ({@link isStateWarn}) but for a skip or a drop of the agent's with
 * its reason.
 */
export const stateLine = (s: Stage, tk: Task): string | undefined => {
  if (s.status === 'missed') return s.note ?? i18n.t('state.missed')
  if (s.status === 'skipped' && !s.isDropped) return i18n.t('state.skipped', { reason: s.note ?? i18n.t('state.noReason') })
  if (s.isDropped) return i18n.t('state.dropped', { reason: s.note ?? i18n.t('state.noReason') })
  if (isClosedByMap(s)) {
    if (s.isClosedWithParent) return i18n.t('state.autoClosedWithParent', { parent: quoted(tk.stages.find(x => x.id === s.parent)?.name ?? s.parent ?? '') })
    return i18n.t(s.isClosedForOtherWork ? 'state.autoClosedOtherWork' : 'state.autoClosed')
  }
  // A return, a stage off the plan and rounds past the loop's limit are the agent's own business: the card says none.
  return undefined
}

/**
 * Whether a card's state line ({@link stateLine}) is in orange: what the map marked by itself (missed, closed, an
 * optional stage passed over). A stage the agent skipped or dropped with its reason went as planned: its line is grey.
 */
export const isStateWarn = (s: Stage): boolean => !(s.status === 'skipped' && !s.isAutoClosed)

/** A wide sign: Han, Hiragana, Katakana, Hangul, CJK punctuation, full-width forms. */
const WIDE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uffef]/u

/** How many columns a text takes: a wide sign ({@link WIDE}) two, any other sign one. */
export const widthOf = (text: string): number => {
  let n = 0
  for (const ch of text) n += WIDE.test(ch) ? 2 : 1
  return n
}

/** The most columns a finished stage's row is taken to show whole on its one line, at most. */
const NOTE_ON_ROW = 40

/**
 * A finished stage's note its row already shows whole (a top-level stage's row says its gist, or its reason, on one
 * line while no substage of it is at work): the card says it again, so it alone opens nothing. By its width in columns
 * (a wide sign two), within the pane's (`cols`, from `bodyColumns`; 0 when unknown) less the row's indent.
 */
const isNoteOnRow = (tk: Task, s: Stage, cols: number): boolean =>
  !s.parent &&
  (s.status === 'done' || s.status === 'skipped') &&
  shownOf(tk, s) !== 'run' &&
  shownOf(tk, s) !== 'wait' &&
  !!s.note &&
  !s.note.includes('\n') &&
  widthOf(s.note) <= (cols > 20 ? Math.min(NOTE_ON_ROW, cols - 12) : NOTE_ON_ROW)

/**
 * A card opens only when it holds something: no arrow, no hover, no opening for an empty one. `cols`: the pane's
 * columns, as {@link isNoteOnRow} reads them.
 */
export const hasDetails = (tk: Task, s: Stage, cols = 0): boolean =>
  !!(s.note && s.status !== 'missed' && s.status !== 'skipped' && !isNoteOnRow(tk, s, cols)) ||
  // A skip of the agent's says only its reason, which a row may show whole.
  (!!stateLine(s, tk) && !(s.status === 'skipped' && !s.isDropped && !s.isAutoClosed && isNoteOnRow(tk, s, cols))) ||
  !!s.cycle?.rounds.length ||
  // A request closed and answered shows nowhere on the card: it alone opens nothing.
  s.items.some(it => it.kind !== 'need' || isNeedShown(it)) ||
  (tk.stages.some(x => x.parent === s.id) && s.status !== 'run' && s.status !== 'wait')

/**
 * A finished stage with nothing to tell: it may fold into the row of done stages. `isNew`: it changed while you were
 * away. A review loop never folds: its rounds stay in sight.
 */
export const isQuiet = (tk: Task, s: Stage, isNew: (s: Stage) => boolean): boolean =>
  s.status === 'done' &&
  !s.cycle &&
  shownOf(tk, s) === 'done' &&
  !tk.stages.some(x => x.parent === s.id && !isQuiet(tk, x, isNew)) &&
  !isClosedByMap(s) &&
  !isNew(s) &&
  !s.items.some(isNeedShown)

/**
 * The request a log entry of a request closed with its stage is about, by the id the entry names (never by its text);
 * with its stage and its place among the stage's items.
 */
export const closedNeedOf = (tk: Task, f: FeedItem): { stage: Stage; item: CardItem; n: number } | undefined => {
  if (f.kind !== 'needClosed' || !f.need) return undefined
  for (const stage of tk.stages) {
    const n = stage.items.findIndex(it => it.kind === 'need' && it.id === f.need)
    const item = stage.items[n]
    if (item) return { stage, item, n }
  }
  return undefined
}

/**
 * A stage's finished substages that fold into one row while it is at work: those with nothing open and nothing
 * flagged (a request closed with no answer recorded is flagged), never a review loop.
 */
export const doneSubsOf = (tk: Task, s: Stage): Stage[] =>
  tk.stages.filter(
    x =>
      x.parent === s.id &&
      x.status === 'done' &&
      !x.cycle &&
      !isClosedByMap(x) &&
      !x.items.some(isNeedShown),
  )

/**
 * An event that needs your eye, in orange: a stage missed or closed by the map, a request closed with its stage before an
 * answer was recorded (the kinds `FeedItem.isWarn` lists; an older entry of a stage the map closed is read so).
 * The entry of a request closed with its stage is orange only while the request is still so marked ({@link
 * closedNeedOf}): once its answer is recorded, or it is asked again, the entry is grey, as the line after it says why.
 * One that names no request the task holds keeps its own colour.
 */
export const isWarnFeed = (f: FeedItem, tk: Task): boolean => {
  if (f.kind !== 'needClosed') return !!f.isWarn
  const closed = closedNeedOf(tk, f)
  return closed ? !!closed.item.isClosedUnanswered : !!f.isWarn
}

/**
 * The log's entries newest first, as it shows them; the decisions of one moment, or its answers (a form's), in the
 * order they were recorded in, as the card shows them.
 */
export function newestFirst(feed: readonly FeedItem[]): FeedItem[] {
  const out: FeedItem[] = []
  for (let i = feed.length - 1; i >= 0; ) {
    const f = feed[i]
    const isForm = f?.kind === 'decision' || f?.kind === 'answer'
    let j = i
    while (isForm && j > 0 && feed[j - 1]?.kind === f?.kind && feed[j - 1]?.at === f?.at) j--
    out.push(...feed.slice(j, i + 1))
    i = j - 1
  }
  return out
}

// ── While you were away ──────────────────────────────────────────────────────

/** A line's first letter in capitals: a line of the away block starts with the first of its facts. */
export const capital = (s: string): string => s.charAt(0).toLocaleUpperCase() + s.slice(1)

/** What «while you were away» says, in words and counts; the pane only draws it. */
export type AwayFacts = {
  /** The line's facts in order; one in orange went off the way it should (a loop closed on a round that did not pass). */
  facts: { text: string; isWarn?: boolean }[]
  /**
   * The part in orange, with its «!»: requests closed with no answer recorded (with those requests, still so marked, each once, the latest first: the part takes you to them).
   */
  warns: { text: string; needs?: { stage: Stage; item: CardItem; n: number }[] }[]
  /**
   * The decisions recorded meanwhile, in the words of `away.decisions`: the plain part (by author, replaced) and the
   * challenged one apart, in orange; none when there were none.
   */
  decisions?: { text: string; plain: string; challenged: string }
  /** Decisions replaced meanwhile, the latest first. */
  replaced: { old: CardItem; now?: CardItem; at: number }[]
  /**
   * The entries of the requests closed with no answer recorded that are still so marked, the latest first: shown before
   * the other events and apart from their limit, so the part that counts them always finds them.
   */
  marked: FeedItem[]
  /** The other events the line does not say already, the latest first, no repeat. */
  events: FeedItem[]
  /** The block's summary in words, the line and the decisions, as «?» sends it. */
  text: string
}

/**
 * What happened in a task while you were away, from `since` on (`changes`: its log entries since): each review loop that
 * ended a round (its last verdict as the reviewer gave it, after how many rounds, and what goes on in a loop still at
 * work), the stages done, the substages done of a stage not
 * finished, requests closed with their stage before an answer was recorded, and the decisions; then the events the line does not say already (a review's last round, the
 * one stage done), no requests, waits or replies of the agent's, no stage starts when there is anything else, no repeat.
 */
export function awayFacts(tk: Task, since: number, changes: FeedItem[], isBusy: boolean): AwayFacts {
  const facts: AwayFacts['facts'] = []
  const reviews = tk.stages.filter(s => (s.cycle?.rounds ?? []).some(r => r.at > since))
  for (const s of reviews) {
    const { rounds, last } = loopOf(s)
    const verdict = last?.verdict ?? '?'
    const ended = i18n.tn('away.review', rounds, { stage: quoted(s.name), verdict })
    const goingOn =
      s.status !== 'run'
        ? ''
        : s.agents.some(a => a.status === 'run')
          ? i18n.t('cycle.roundRunning', { n: rounds + 1 })
          : isFixDue(s)
            ? fixingText(isBusy)
            : ''
    facts.push({ text: goingOn ? `${ended}${i18n.t('common.comma')}${goingOn}` : ended, isWarn: isClosedOnFail(s) })
  }
  const done = tk.stages.filter(
    s => !s.parent && s.status === 'done' && !s.isBackfill && !isClosedByMap(s) && !reviews.includes(s) && (s.endedAt ?? s.at ?? 0) > since,
  )
  const [one] = done
  if (done.length === 1 && one) facts.push({ text: i18n.t('feed.done', { stage: quoted(one.name) }) })
  else if (done.length > 1) facts.push({ text: i18n.t('away.stagesDone', { n: done.length }) })
  // A stage not finished whose substages were done meanwhile: how many of them are done now, so a long run of
  // substages is not left out of the line.
  const isSubDoneSince = (x: Stage) =>
    x.status === 'done' && !x.isBackfill && !isClosedByMap(x) && !reviews.includes(x) && (x.endedAt ?? x.at ?? 0) > since
  for (const p of tk.stages) {
    if (p.parent || done.includes(p) || reviews.includes(p)) continue
    const subs = tk.stages.filter(x => x.parent === p.id)
    if (!subs.some(isSubDoneSince)) continue
    facts.push({ text: i18n.t('away.subsDone', { stage: quoted(p.name), done: subs.filter(x => x.status === 'done').length, total: subs.length }) })
  }
  // A request whose answer was recorded since is no longer counted: its entry in orange stays among the events.
  const needs = changes
    .map(f => closedNeedOf(tk, f))
    .filter((x): x is NonNullable<typeof x> => !!x?.item.isClosedUnanswered)
    .reverse()
    .filter((x, i, all) => all.findIndex(y => y.item === x.item) === i)
  const warns: AwayFacts['warns'] = [
    ...(needs.length ? [{ text: `! ${i18n.tn('away.needsClosed', needs.length)}`, needs }] : []),
  ]
  // Your own decisions count up to your return: what you decided once back is no news to you. Those challenged, as on
  // the head's toggle, in orange, after the rest.
  const replaced = replacementsSince(tk, since)
  const challenged = challengedCount(tk)
  const plain = [
    countsText(decisionCounts(tk, since, tk.backAt)),
    replaced.length ? i18n.t('decisions.replaced', { n: replaced.length }) : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const challengedText = challenged ? i18n.t('decisions.challengedShort', { n: challenged }) : ''
  const list = [plain, challengedText].filter(Boolean).join(' · ')
  const decisions = list ? { text: i18n.t('away.decisions', { list }), plain, challenged: challengedText } : undefined
  // The events: what the line does not say already (a review's last round, a review stage done, the one stage done).
  const said = new Set<FeedItem>()
  for (const s of reviews) {
    const last = changes.filter(f => f.stage === s.id && f.kind === 'round').pop()
    if (last) said.add(last)
  }
  for (const f of changes) if (f.kind === 'done' && reviews.some(s => s.id === f.stage)) said.add(f)
  if (done.length === 1 && one) for (const f of changes) if (f.stage === one.id && f.kind === 'done') said.add(f)
  const seen = new Set<string>()
  const all = changes
    .filter(f => f.kind !== 'decision' && f.kind !== 'need' && f.kind !== 'wait' && f.kind !== 'turn' && !said.has(f))
    .reverse()
    .filter(f => !seen.has(f.text) && !!seen.add(f.text))
  const starts = all.filter(f => f.kind === 'start')
  const shown = facts.length || warns.length || decisions || all.length > starts.length ? all.filter(f => !starts.includes(f)) : all
  const marked = shown.filter(f => needs.some(x => x.item === closedNeedOf(tk, f)?.item))
  const events = shown.filter(f => !marked.includes(f))
  const text = [capital(facts.map(f => f.text).join(' · ')), ...warns.map(w => w.text), decisions?.text ?? ''].filter(Boolean).join(' · ')
  return { facts, warns, ...(decisions ? { decisions } : {}), replaced, marked, events, text }
}
