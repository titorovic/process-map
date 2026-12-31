// The mod's hooks and its pane. The hooks hear the agent's `progress` calls, forms, lists, subagents, turns and the
// user's messages, and keep the board (board.ts) and the task files (files.ts) up to date; the pane draws the board
// beside the chat. The logic lives in model.ts, the tool's description and schema in protocol.ts, the pure helpers the
// pane draws from (what waits for you, times and counts in words, a stage's status as shown) in view.ts, the words in
// the locale tables (i18n.ts), the pictures in svg.ts.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, PromptOrigin, Register, RenderChildren } from 'claude-code'

import type { AgentRun, CardItem, FeedItem, HeadRow, Live, PanelUi, Stage, StageStatus, Task } from '../types'
import { mirror, restore } from './files'
import * as i18n from './i18n'
import {
  agentStage,
  agentsRunning,
  apply,
  applyList,
  attachAgent,
  authorOf,
  awaySince,
  challengedCount,
  closedUnanswered,
  awayDecisions,
  decisionCounts,
  decisionText,
  decisionTotal,
  endAgent,
  firstLine,
  fit,
  floorOf,
  formTask,
  FULL_SOON,
  hostOf,
  hrefOf,
  inForceText,
  isChallenged,
  isClosedByMap,
  isDecisionForm,
  isInForce,
  isLeftForOtherWork,
  isNewDecision,
  isNeedShown,
  isReviewShown,
  isRinged,
  isShownTime,
  isUpheldShown,
  isTitlePrompt,
  itemKey,
  journal,
  latestRunning,
  listChangeOf,
  markRead,
  marksText,
  nextStop,
  noteTurn,
  oneLine,
  openForAgent,
  pageOf,
  parseSkillStages,
  recordForm,
  replacedOf,
  sameSiteAddresses,
  shortLine,
  stageIdsText,
  stageTimes,
  syncAgents,
  taskArg,
  taskFor,
  userActs,
  waitingFor,
  whyShown,
  WEB_ADDRESS,
  type Applied,
  type Author,
  type FormRecord,
  type JournalEntry,
} from './model'
import { DESCRIPTION, SCHEMA, type ProgressInput } from './protocol'
import { readBoard, updateBoard } from './board'
import {
  asideSvg,
  askSvg,
  BAR_H,
  chevronSvg,
  DOT_STEP,
  dotsSvg,
  GREEN,
  LINE,
  LINE_SOFT,
  nodeSvg,
  ORANGE,
  progressSvg,
  ringSvg,
  roundsSvg,
  RUN_HEX,
  stopSvg,
  stripSvg,
  stripWidth,
  svg,
  verdictFill,
  VIOLET,
  WAIT_HEX,
} from './svg'
import {
  ago,
  awayFacts,
  capital,
  clockOf,
  closedNeedOf,
  countsOf,
  countsText,
  cycleCaption,
  cycleSummary,
  doneSubsOf,
  duration,
  hasDetails,
  widthOf,
  isClosedOnFail,
  isQuiet,
  isStateWarn,
  isWarnFeed,
  needsOfAll,
  newestFirst,
  progressOf,
  quoted,
  roundsText,
  shownOf,
  stateLine,
  taskStatus,
  timesText,
  word,
} from './view'

const PLUGIN = 'process-map'
const PANE = 'process-map'
/** The pane's title, in the language of the moment. */
const title = (): string => i18n.t('pane.title')
const TOOL = 'progress'
const TOOL_NAME = `mcp__${PLUGIN}__${TOOL}`

const STALE_MS = 10 * 60_000
/** What changed while you were away, before a stage's name and in the legend. */
const NEW_SIGN = '✦'
/** After a jump that unfolds something, how long until it scrolls once more, onto the target drawn by then. */
const RESCROLL_MS = 150
/** The wait before a press's move is made again after the window was put back (see `pressMove`). */
const AGAIN_MS = 1
/** How soon after a press a long move of the person's onto the end is the pane's leap, not theirs. */
const LEAP_MS = 900
/** How many of the latest entries the event log shows before its «N earlier» toggle. */
const FEED_SHOWN = 30
/** How many finished stages with nothing to tell fold into one row of done stages, at least. */
const FOLD_MIN = 4
/** How many finished substages of a stage at work fold into one row, at least. */
const SUBS_FOLD_MIN = 3
/** How many stages ahead show before «N more stages ahead»; one more than that shows whole. */
const AHEAD_SHOWN = 3
/** How many stages the strip of a folded row draws at most. */
const STRIP_MAX = 20
/** How many events of «while you were away» show before the toggle that shows them all. */
const EVENTS_SHOWN = 10

/** Every web address in a text the agent wrote ({@link WEB_ADDRESS}). */
const WEB_ADDRESSES = new RegExp(WEB_ADDRESS.source, `g${WEB_ADDRESS.flags}`)

const live = atom(
  { plugin: 'process-map', key: 'live' } as const,
  { needs: [], status: 'idle', seenAt: 0, asked: [] } as Live,
  { shape: 'live-1' },
)
const ui = atom(
  { plugin: 'process-map', key: 'ui' } as const,
  { expanded: [], showOther: false } as PanelUi,
  { shape: 'ui-1' },
)
const now = atom({ plugin: 'process-map', key: 'now' } as const, 0)

const RAIL_W = 3.4
/** The room kept at a row's right edge for its «?» chip (18 px) with air on both sides. */
const ASK_W = 3.6
const LINE_W = 0.22
const NODE_TOP = 0.45

/** Terminal glyphs, and the colors a terminal can show. */
const GLYPH: Record<StageStatus, [string, string | undefined]> = {
  run: ['●', 'suggestion'],
  wait: ['⏸', 'warning'],
  done: ['✓', 'success'],
  ahead: ['○', 'inactive'],
  skipped: ['–', undefined],
  missed: ['!', ORANGE],
}

const LOOK: Record<StageStatus, { border: string; bg?: string; isDim?: boolean }> = {
  run: { border: RUN_HEX, bg: `${RUN_HEX}1F` },
  wait: { border: WAIT_HEX, bg: `${WAIT_HEX}24` },
  missed: { border: ORANGE, bg: `${ORANGE}1A` },
  done: { border: `${GREEN}80`, bg: `${GREEN}0F` },
  skipped: { border: 'promptBorder', isDim: true },
  ahead: { border: 'promptBorder', isDim: true },
}

/**
 * The arrow of a toggle follows its label. A label that names a section opens that section: `sectionSign`, right
 * while closed and down once open, as a card's chevron. A label that makes a list longer or shorter («N more»,
 * «Show in full»): `listSign`, down while folded and up once unfolded.
 */
const listSign = (isOpen: boolean): string => (isOpen ? '▴' : '▾')
const sectionSign = (isOpen: boolean): string => (isOpen ? '▾' : '▸')

/** The order of a stage's decision signs on its title row: yours, the agent's, none. */
const AUTHORS = ['user', 'agent', 'none'] as const

/** Decisions newest first, as the head's lists show them; of one moment, in the order of their refs. */
const newestDecision = (x: { it: CardItem }, y: { it: CardItem }): number =>
  y.it.at - x.it.at || Number(/\d+/.exec(x.it.ref ?? '')?.[0] ?? 0) - Number(/\d+/.exec(y.it.ref ?? '')?.[0] ?? 0)

/** The legend's decisions: yours, the agent's, one with no author, one a review challenged. */
const LEGEND_DECISIONS: [CardItem, 'legend.decisionYours' | 'legend.decisionAgent' | 'legend.decisionNone' | 'legend.challenged'][] = [
  [{ kind: 'decision', text: '', at: 0, by: 'user' }, 'legend.decisionYours'],
  [{ kind: 'decision', text: '', at: 0, by: 'agent' }, 'legend.decisionAgent'],
  [{ kind: 'decision', text: '', at: 0 }, 'legend.decisionNone'],
  [{ kind: 'decision', text: '', at: 0, by: 'agent', disputedAt: 1 }, 'legend.challenged'],
]

/**
 * How many times each of the pane's Buttons was pressed. A pressed Button is drawn again under a new key,
 * so the click leaves no focus on it. While a Button the person clicked holds the focus, the desktop pane
 * throws its window to the map's end on every redraw (a click on empty space, which takes the focus off,
 * put it right); with the Button gone, only the one redraw that removes it does, and `ui.scroll` below
 * puts the window back.
 */
const presses = new Map<string, number>()
/** Where the pane's window stood when last drawn or moved, and the last press with the window then. */
let paneOffset = 0
const pressMemo = { at: 0, offset: 0 }
/**
 * The move of the window the last press asked for (a row with «→»). The window put back after the pane's leap is
 * where the press found it, which undoes the move (the desktop pane, seen live, tells the mod nothing of its own
 * moves): the `ui.scroll` hook makes the move again after each leap of that press. A new press forgets it.
 */
let pressMove: (() => Promise<void>) | undefined
/** The second scroll of a jump that unfolds something (see `jumpTo`): a new press cancels it. */
let rescroll: { cancel: () => void } | undefined


/** The last full drawing of the pane: shown again if a drawing fails, so the window keeps its rows. */
let lastTree: unknown

/** What «/map sync» and the empty map's button send the agent, as the user would: in the interface's language. */
const refreshText = (): string => i18n.t('prompt.sync')

const kb = (base: string): string => {
  const n = presses.get(base) ?? 0
  return n ? `${base}~${n}` : base
}


/**
 * What the agent hears for a task past what the session stores even cut short: from then on nothing of it is recorded
 * in this session (see `Live.fullTasks`).
 */
const tooBigText = (id: string): string =>
  `The map of task "${id}" is past what this session stores, even cut short: this call is not recorded, and no later call for this task will be in this session. Tell the user in one line that this task's map is full. Go on with the next part of the work as a new task, with a state file in a folder of its own, and record there what this call held.`

/** What the agent hears of a form whose task is past what the session stores: the answer goes to the new task. */
const formFullText = (id: string): string =>
  `Process map: the user's answer is not recorded: the map of task "${id}" is past what this session stores, even cut short. Tell the user in one line that this task's map is full, go on with the next part of the work as a new task with a state file in a folder of its own, and record the answer there as their decision.`

/** What the agent hears once a task's map comes close to what the session stores (see `floorOf`). */
const fullSoonText = (id: string): string =>
  ` The map of task "${id}" is close to the most this session stores: finish the stage at work, then go on with the next part as a new task, with a state file in a folder of its own.`

/** The tasks the agent heard `fullSoonText` for in this load of the mod: it hears it once. */
const warnedFull = new Set<string>()

/** Marks a task as past what the session stores: every later call for it is refused, and the panel says so. */
async function markFull($: EngineInterface, id: string): Promise<void> {
  if (!id) return
  await update($, live, l => (l.fullTasks?.includes(id) ? l : { ...l, fullTasks: [...(l.fullTasks ?? []), id].slice(-10) }))
}

/** One call of the agent's `progress` tool. */
async function runProgress($: EngineInterface, given: ProgressInput): Promise<{ deny: string } | { result: string }> {
  let input = given
  const at = await $.clock.now()
  let note = ''
  const l = await read($, live)
  const full = l.fullTasks ?? []
  // A task past what the session stores: refused before anything, in the same words each time.
  if (input.task && full.includes(input.task)) return { deny: tooBigText(input.task) }
  if (input.op === 'plan') {
    // A task the file brings back takes the user's latest act in this session: a message, or a form answered.
    const r = await restore($, input, { at: l.seenAt, isChat: l.prompts?.[l.prompts.length - 1] === l.seenAt })
    if (r.full) await markFull($, r.full)
    if (r.deny) return { deny: r.deny }
    if (r.task && !input.task) input = { ...input, task: r.task }
    note = r.note ?? ''
  }
  let res: Applied | undefined
  let isFull = false
  const isStored = await updateBoard($, b => {
    res = apply(b, input, at, l.seenAt)
    if (res.isError) return b
    // The task the board sent the call to (the active one, for a call that names none) is past what the session stores.
    if (res.task && full.includes(res.task.id)) {
      isFull = true
      return b
    }
    return fit(res.board)
  })
  const r = res as Applied
  if (r.isError) return { deny: r.reply }
  if (input.op === 'explain' && input.row) {
    // The row's «explaining…» goes, wherever it was asked from: the row itself, or the same row in another place.
    const places = [input.row, ...['log', 'need'].map(p => `${p}:${input.row}`)]
    await update($, live, l => (l.asked.some(k => places.includes(k)) ? { ...l, asked: l.asked.filter(k => !places.includes(k)) } : l))
  }
  // A task past what the session stores even cut short: nothing of the call is kept, on the panel or in the file, so
  // the two never part; every later call for the task is refused in the same words.
  if (isFull || !isStored) {
    const id = r.task?.id ?? input.task ?? ''
    await markFull($, id)
    return { deny: tooBigText(id) }
  }
  // Close to it: the agent hears once to go on with a new task before the session refuses this one.
  const soon = !!r.task && !warnedFull.has(r.task.id) && JSON.stringify(r.task).length > FULL_SOON && floorOf(r.task) > FULL_SOON
  if (soon && r.task) warnedFull.add(r.task.id)
  // What the file brought back comes first: the agent reads it before what the plan made of it.
  const reply = (note ? `${note.trim()} ` : '') + r.reply + (r.task ? await mirror($, r.task) : '') + (soon && r.task ? fullSoonText(r.task.id) : '')

  return { result: reply }
}

/**
 * The user acted (a chat message, a form answered) on the task the agent works on and the one they look at: see
 * `userActs` for what that does to «while you were away». `lastSeen`: their act before this one. A task it changed
 * that has a file gets it written: a later session restores when the user last looked at it.
 */
async function seeTask($: EngineInterface, at: number, lastSeen: number, isChat: boolean): Promise<void> {
  const u = await read($, ui)
  let changed: Task[] = []
  const isStored = await updateBoard($, b => {
    const x = userActs(b, [b.activeId, u.viewId].filter((y): y is string => !!y), at, lastSeen, isChat)
    changed = x.tasks.filter(t => !!t.file && !b.tasks.includes(t))
    return x
  })
  if (isStored) for (const t of changed) await mirror($, t)
}

/** Agents this load of the mod saw start: the rest, still «at work» on the map, are checked against the session. */
const spawnedHere = new Set<string>()
/** The subagent each Agent call started, by the call's `tool_use_id`: what the agent hears after it is about that one. */
const spawnOf = new Map<string, string>()
/**
 * When the user's answer to each form was recorded, by the call's `tool_use_id`: the form's `tool.call` hook marks the
 * user's act at that same moment, so what the form recorded is never news of an absence the answer ended.
 */
const answeredAt = new Map<string, number>()
/** The stage the last subagent counted as work of: the agent hears which one only when that changes. */
let lastAgentAt = ''
/** The last reminder of each kind, so none repeats within a few minutes. */
const reminded = new Map<string, number>()
const remindOk = (kind: string, at: number, gap = 5 * 60_000): boolean => {
  if (at - (reminded.get(kind) ?? 0) < gap) return false
  reminded.set(kind, at)
  return true
}

/** The mod's `language` option, as `register` got it. */
let langOption: unknown
/** The one read of Claude Code's `language` setting this load of the mod makes. */
let langRead: Promise<void> | undefined

/**
 * With the option at `auto`, the interface speaks the language Claude Code's own `language` setting names (free
 * text: "Russian", "pt-BR"), else the system's: read once, as soon as `$` is at hand, before the first
 * drawing. An option set to a language needs no read.
 */
function readLang($: EngineInterface): Promise<void> {
  const isSet = typeof langOption === 'string' && langOption !== 'auto' && (i18n.LANGS as readonly string[]).includes(langOption)
  langRead ??= isSet
    ? Promise.resolve()
    : $.settings
        .read({ key: 'language' })
        .then(setting => i18n.setLang(i18n.resolveLang(langOption, setting, i18n.systemLocale())))
        .catch(() => undefined)
  return langRead
}

const sameNeeds = (a: Live['needs'], b: Live['needs']): boolean =>
  a.length === b.length && a.every((x, i) => x.key === b[i]?.key && x.text === b[i]?.text)

export const register: Register = (on, options) => {
  let timer: { cancel: () => void } | undefined

  // The interface speaks the mod's `language` option; with `auto`, see `readLang`. Until that read, the system's
  // locale or English.
  langOption = options.language
  langRead = undefined
  i18n.setLang(i18n.resolveLang(langOption, undefined, i18n.systemLocale()))

  on('session.start', async ($, e, next) => {
    await readLang($)
    // The tool first: the map lives on it. A refused command costs only `/map`.
    await $.tool.register({
      name: TOOL,
      title: i18n.t('tool.title'),
      description: DESCRIPTION,
      inputSchema: SCHEMA,
      isDeferred: false,
    })
    await $.command
      .register({
        name: 'map',
        argumentHint: '[sync]',
        description: i18n.t('command.description'),
      })
      .catch(() => undefined)
    void $.ui.open({ id: PANE, title: title() }).catch(() => undefined)
    const at = await $.clock.now()
    await update($, now, () => at)
    await update($, live, l => ({ ...l, seenAt: l.seenAt || at }))
    timer?.cancel()
    // Each minute the pane's times move on (every write redraws it): only while a task is on the board.
    timer = $.clock.every(60_000, () => {
      void (async () => {
        const nowMs = await $.clock.now()
        const b = await readBoard($)
        if (!b.tasks.length) return
        await update($, now, () => nowMs)
        // An agent the map still shows at work is checked against the session's own list.
        if (!b.tasks.some(x => x.stages.some(s => agentsRunning(s).length))) return
        const list = await $.agent.list().catch(() => undefined)
        if (!list) return
        const known = new Map(list.map(a => [a.id, a.status as string] as const))
        await updateBoard($, x => syncAgents(x, known, spawnedHere, nowMs))
      })().catch(() => undefined)
    })

    return next(e)
  })

  // The minute timer ends with the session.
  on('session.end', async ($, e, next) => {
    timer?.cancel()
    timer = undefined
    return next(e)
  })

  on('command.run', { command: 'map' }, async ($, e) => {
    await readLang($)
    // The map opens in its default view: the path to the current stage, nothing else open.
    await update($, ui, x => ({ ...x, expanded: [], explain: undefined }))
    await $.ui.open({ id: PANE, title: title() })
    // /map sync (or /map refresh) asks the agent to draw the map or review it.
    if (/^(sync|refresh)$/i.test(e.args.trim())) {
      // A command's own hook may not submit a prompt (it would wait on the turn the command holds): a moment later.
      $.clock.after(0, () => void $.prompt.submit({ text: refreshText(), wait: false }).catch(() => undefined))
      return { text: i18n.t('command.syncReply') }
    }

    return { text: i18n.t('command.openReply') }
  })

  // The map is the main agent's: a subagent neither sees the tool nor may call it.
  on('tool.offer', { tool: TOOL_NAME }, ($, e) => ({ isOffered: !e.agentId }))

  on('tool.run', { tool: TOOL_NAME }, async ($, e) => {
    if ((e as { agentId?: string }).agentId) {
      return { deny: 'The process map is the main agent\'s: report your progress to the agent that started you.' }
    }
    try {
      return await runProgress($, e as unknown as ProgressInput)
    } catch (err) {
      return { deny: `The process map could not take this call: ${String(err)}` }
    }
  })

  // A form is the plainest «needs you»: it shows while the form is open.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    let at = 0
    try {
      at = await $.clock.now()
    } catch {
      return next(e)
    }
    const raw = e as unknown as {
      tool_use_id?: string
      agentId?: string
      questions?: { header?: string; question?: string }[]
      metadata?: unknown
    }
    const key = raw.tool_use_id ?? `form-${at}`
    const qs = raw.questions ?? []
    const text =
      qs.length === 1
        ? qs[0]?.question ?? qs[0]?.header ?? i18n.t('form.question')
        : i18n.tn('form.questions', qs.length, { headers: qs.map(q => q.header ?? '').filter(Boolean).join(' · ') })
    // The agent's form where you decide, and the task its answer goes to: a stage of that task waiting for you to
    // decide is one request with it (see `needsOfAll`).
    let decision: { isDecision?: true; taskId?: string } = {}
    if (!raw.agentId && isDecisionForm(raw)) {
      const to = await readBoard($)
        .then(b => formTask(b, raw))
        .catch(() => undefined)
      if (to) decision = { isDecision: true, taskId: to.id }
    }
    await update($, live, l => ({
      ...l,
      needs: [...l.needs.filter(n => n.key !== key), { key, text, since: at, kind: 'form' as const, ...decision }],
    })).catch(() => undefined)
    // Only a form the user answered is their act: one the dialog closed by itself after idle time (`afkTimeoutMs`),
    // one refused, or one that failed leaves their presence as it was.
    let isUsers = false
    try {
      const r = await next(e)
      const res = r.result as { afkTimeoutMs?: unknown } | undefined
      isUsers = !r.deny && !r.isError && !(res && typeof res === 'object' && res.afkTimeoutMs !== undefined)
      return r
    } finally {
      // The moment the answer was recorded, where the form's `tool.run` hook recorded it; else now.
      const answered = raw.tool_use_id ? answeredAt.get(raw.tool_use_id) : undefined
      if (raw.tool_use_id) answeredAt.delete(raw.tool_use_id)
      const done = answered ?? (await $.clock.now().catch(() => at))
      let lastSeen = 0
      await update($, live, l => {
        lastSeen = l.seenAt
        return { ...l, needs: l.needs.filter(n => n.key !== key), seenAt: isUsers ? Math.max(l.seenAt, done) : l.seenAt }
      }).catch(() => undefined)
      // A form answered is no reading of «while you were away»: see `userActs`.
      if (isUsers) await seeTask($, done, lastSeen, false).catch(() => undefined)
    }
  })

  // The user answered a form: their choice goes on the map (a decision where the form asked for one, else an
  // answer) where the agent's own note would go, and while the map still shows a stage waiting, the agent is reminded
  // to move it on. A subagent's form, a refused or failed one and another plugin's question (`$.ui.ask` comes through
  // here too) are left alone.
  on('tool.run', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    const r = await next(e)
    if ((e as { agentId?: string }).agentId || r.deny || r.isError || next.origin.plugin !== 'engine') return r
    try {
      const at = await $.clock.now()
      const callId = (e as { tool_use_id?: string }).tool_use_id
      if (callId) {
        answeredAt.set(callId, at)
        if (answeredAt.size > 50) answeredAt.delete(answeredAt.keys().next().value as string)
      }
      const context: string[] = []
      // Where the agent's call would go, unless the form replaces a decision of the agent's own task (see `formTask`).
      const before = await readBoard($)
      const to = formTask(before, e as unknown as { metadata?: unknown })
      // A form that went to another task than the agent's call would: the agent hears which one.
      const where = to && to.id !== taskFor(before, 'call')?.id ? ` in task «${oneLine(to.title, 80)}» (task ${to.id})` : ''
      const res = r.result as
        | { answers?: unknown; response?: unknown; annotations?: unknown; afkTimeoutMs?: unknown; followUp?: unknown }
        | undefined
      /** The decisions the form recorded: the one to name with need_done ref is the one that holds the answer. */
      let formRefs: string[] = []
      // An answer the dialog gave by itself after idle time, or a request for more questions, is no choice of the user's.
      if (to && res && typeof res === 'object' && res.afkTimeoutMs === undefined && !res.followUp) {
        let rec: FormRecord | undefined
        // A task past what the session stores even cut short records nothing: the agent hears where the answer goes.
        const isStored =
          !(await read($, live)).fullTasks?.includes(to.id) &&
          (await updateBoard($, b => {
            rec = recordForm(b, e as unknown as { questions?: unknown; metadata?: unknown; annotations?: unknown }, res, at, to.id)
            return rec.task ? fit(rec.board) : b
          }))
        if (!isStored) {
          await markFull($, to.id)
          context.push(formFullText(to.id))
        }
        const got = isStored ? (rec as FormRecord | undefined) : undefined
        if (got?.task) await mirror($, got.task)
        formRefs = got?.refs ?? []
        if (got?.refs.length) {
          // Several are each named with their text, so the agent tells which answer is which.
          const items = got.task?.stages.flatMap(s => s.items) ?? []
          const named = (ref: string) => {
            const it = items.find(x => x.kind === 'decision' && x.ref === ref)
            return it ? decisionText(it) : ref
          }
          const refs = got.refs.length === 1 ? got.refs.join(', ') : got.refs.map(named).join(', ')
          const stage = got.stage ? ` (stage «${oneLine(got.stage)}»)` : ''
          const replaced = got.replaced ? ` ${got.refs[0]} replaces ${got.replaced}.` : ''
          // The user's own note on a decision is theirs: why is asked only where they wrote none.
          const bare = got.refs.filter(x => !got.noted.includes(x))
          const noted = got.noted.length ? ` The user's own note is kept on ${got.noted.join(', ')}.` : ''
          const ask = !bare.length
            ? ''
            : bare.length === 1
              ? ` Add why with op note kind decision ref ${bare[0]}.`
              : ` Add why with op note kind decision and each ref: ${bare.join(', ')}.`
          context.push(
            `Process map: recorded the user's ${got.refs.length === 1 ? 'decision' : 'decisions'} ${refs} from the form${where}${stage}.${replaced}${noted}${ask} Do not record ${got.refs.length === 1 ? 'it' : 'them'} again.`,
          )
          if (got.replaceProblem) {
            context.push(`Process map: the form's replaces was not applied (${got.replaceProblem}); ${got.refs[0]} stands on its own.`)
          }
        }
      }
      const after = await readBoard($)
      // A task past what the session stores takes no call: the agent hears nothing of what to mark in it.
      const fullNow = (await read($, live)).fullTasks ?? []
      const t = [taskFor(after, 'call')].find(x => x && !fullNow.includes(x.id))
      // What waits for the user, as the agent hears it everywhere: a stage that waits, requests by their ids. A request
      // the form answered is closed first, then its stage marked: a stage closed first closes it with no answer recorded.
      // The map names a request only when one is open, and a decision only when the form recorded one: with several, it
      // does not guess which answers which; with several requests, the stage is marked once none it waits for is open.
      const open = t ? openForAgent(t) : ''
      if (t && open) {
        const requests = waitingFor(t).flatMap(x => (x.item ? [x.item] : []))
        const [one] = requests
        const [lastRef] = formRefs.slice(-1)
        const earlier = formRefs.slice(0, -1).join(', ')
        /** The call's ref: the form's one decision; of several, what to name and which they are («<its decision: D4, D5>»). */
        const ref = (what: string, refs: string) => (!lastRef ? '' : earlier ? ` ref <${what}: ${refs}>` : ` ref ${lastRef}`)
        const call = (id: string, withRef: string) => `need_done${taskArg(after, t)} id ${id}${withRef}`
        const callOne = call(one?.id ?? '?', ref('the decision of this form that holds its answer', `${earlier} or ${lastRef}`))
        const callEach = call('<its id>', ref('its decision', formRefs.join(', ')))
        const how = !one
          ? 'If this answer was what it waited for, mark the stage run or done.'
          : requests.length === 1
            ? `If this form answered request ${one.id ?? '?'}: ${callOne}, then mark the stage run or done.`
            : `Close each request this form answered: ${callEach}; once none it waits for is open, mark the stage run or done.`
        context.push(`Process map: open for the user: ${open}. ${how}`)
      }
      // Requests closed with their stage and no answer recorded, in the task the form went to: the form answers none of
      // them by itself; the agent names the one it answers, if any.
      const recorded = [(to && after.tasks.find(x => x.id === to.id)) ?? t].find(x => x && !fullNow.includes(x.id))
      const marks = recorded ? marksText(after, recorded, formRefs) : ''
      if (marks) context.push(`Process map: ${marks.charAt(0).toLowerCase()}${marks.slice(1)}`)
      return context.length ? ({ ...r, context: [...(r.context ?? []), ...context] } as typeof r) : r
    } catch {
      return r
    }
  })

  // The agent's own task list, while it keeps no plan of its own on the map: TodoWrite, TaskCreate and TaskUpdate,
  // the desktop app's plan list (LIST_TOOL), a plan the user approved. Read after the tool ran, a subagent's never;
  // the call and its result pass as they are, and a hook that fails replays the tool's own result.
  on('tool.run', { tool: ['TodoWrite', 'TaskCreate', 'TaskUpdate', 'ExitPlanMode', 'mcp__ccd_turn__update_plan'] }, async ($, e, next) => {
    const r = await next(e)
    if ((e as { agentId?: string }).agentId || r.deny || r.isError) return r
    try {
      const change = listChangeOf(e.tool, e, r.result)
      if (!change) return r
      const at = await $.clock.now()
      // A list the map starts takes its title from what the user last asked for.
      const prompt = (await read($, live)).lastPrompt
      await updateBoard($, b => {
        const x = applyList(b, change, at, prompt)
        return x === b ? b : fit(x)
      })
    } catch {
      // The map never holds up the agent's list.
    }
    return r
  }).catch(($, e, next) => next(e))

  on('session.state', async ($, e, next) => {
    const at = await $.clock.now()
    await update($, live, l => {
      const kept = l.needs.filter(n => n.kind !== 'permission')
      const old = l.needs.find(n => n.kind === 'permission')
      const needs =
        e.status === 'waiting' && e.waitingFor === 'permission prompt'
          ? [...kept, old ?? { key: 'permission', text: i18n.t('need.permission'), since: at, kind: 'permission' as const }]
          : kept
      // An unchanged value is not written: every write redraws the panel. The moment the session goes idle is when the
      // agent stopped (see `stoppedAt`).
      if (l.status === e.status && sameNeeds(l.needs, needs)) return l
      return { ...l, status: e.status, needs, ...(e.status === 'idle' && l.status !== 'idle' ? { idleAt: at } : {}) }
    })

    return next(e)
  })

  // A prompt that is your own act: typed here or on your phone, a ping from Slack, the follow-up to your click, the
  // host app's turn, or one with no origin (an older engine). A background task's notice, a schedule, another
  // session, a channel, a plugin, or anything you do not see as typed is not: you may still be away.
  const USER_ORIGINS: ReadonlySet<PromptOrigin['kind']> = new Set<PromptOrigin['kind']>(['composer', 'bridge', 'sdk', 'slack-ping', 'auto-continuation'])
  on('prompt.submit', async ($, e, next) => {
    if (!e.isMeta && (!e.origin || USER_ORIGINS.has(e.origin.kind))) {
      try {
        const at = await $.clock.now()
        let lastSeen = 0
        // A message typed, not a command: its first line, of four words or more, can name a task built from a list,
        // unless the message is a question (see `isTitlePrompt`).
        const first = e.command ? '' : firstLine(e.text, 120)
        const line = isTitlePrompt(first, e.text ?? '') ? first : ''
        await update($, live, l => {
          lastSeen = l.seenAt
          return { ...l, seenAt: at, prompts: [...(l.prompts ?? []), at].slice(-50), ...(line ? { lastPrompt: line } : {}) }
        })
        await seeTask($, at, lastSeen, true)
      } catch {
        // The map never holds up a prompt.
      }
    }

    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    const r = await next(e)
    if (!r.deny) {
      try {
        const run: AgentRun = {
          key: r.agentId ?? e.tool_use_id,
          label: e.description || e.subagentType,
          status: 'run',
          startedAt: await $.clock.now(),
        }
        spawnedHere.add(run.key)
        // Only the main loop's: a subagent's own Agent calls are no business of the reminder.
        if (e.tool_use_id && !(e as { agentId?: string }).agentId) {
          spawnOf.set(e.tool_use_id, run.key)
          if (spawnOf.size > 50) spawnOf.delete(spawnOf.keys().next().value as string)
        }
        await updateBoard($, b => attachAgent(b, run))
      } catch {
        // The map never holds up a spawn.
      }
    }

    return r
  })

  on('turn.complete', async ($, e, next) => {
    try {
      const at = await $.clock.now()
      if (e.agentId) {
        const id = e.agentId
        await updateBoard($, b => endAgent(b, id, at))
      } else if (e.reason === 'answer' && e.answer && taskFor(await readBoard($), 'current')) {
        // What the turn came to, in the agent's own first line: the log of the task.
        const text = e.answer
        await updateBoard($, b => noteTurn(b, text, at))
      }
    } catch {
      // The map never holds up the end of a turn.
    }

    return next(e)
  })

  // An agent's report says how it ended: it no longer works.
  on('agent.report', async ($, e, next) => {
    const r = await next(e)
    try {
      const at = await $.clock.now()
      const status = e.status === 'completed' ? 'done' : 'failed'
      await updateBoard($, b => endAgent(b, e.agentId, at, status))
    } catch {
      // The map never holds up a report.
    }
    return r
  })

  // The agent hears which stage the subagent of this very call counts as work of when that stage is another than the
  // last one's, or that it counts for none while a task is current; nothing for a call whose start the map did not hear.
  on('tool.run', { tool: 'Agent' }, async ($, e, next) => {
    const r = await next(e)
    if ((e as { agentId?: string }).agentId || r.deny) return r
    try {
      const callId = String((e as { tool_use_id?: string }).tool_use_id ?? '')
      const key = spawnOf.get(callId)
      spawnOf.delete(callId)
      if (!key) return r
      const at = await $.clock.now()
      const b = await readBoard($)
      const where = agentStage(b, key)
      const here = where ? `${where.task.id}:${where.stage.id}` : ''
      let text = ''
      if (where && here !== lastAgentAt) {
        text = `Process map: this subagent counts as work of «${oneLine(where.stage.name)}». If it works on another stage, mark that stage run before you start the next subagent.`
      } else if (!where && taskFor(b, 'current') && remindOk('agent-nowhere', at)) {
        text = "Process map: no stage runs, so this subagent's work counts for no stage. Mark the stage it works on run before you start the next one."
      }
      if (where) lastAgentAt = here
      return text ? ({ ...r, context: [...(r.context ?? []), text] } as typeof r) : r
    } catch {
      return r
    }
  })

  // The task's state file changed while the map has heard nothing for a while: the agent is reminded once.
  on('tool.run', { tool: ['Write', 'Edit'] }, async ($, e, next) => {
    const r = await next(e)
    if ((e as { agentId?: string }).agentId || r.deny) return r
    try {
      const path = String((e as { file_path?: string }).file_path ?? '').replace(/\\/g, '/').toLowerCase()
      const at = await $.clock.now()
      const t = taskFor(await readBoard($), 'current')
      const file = t?.file?.replace(/\\/g, '/').toLowerCase()
      if (!t || !file || path !== file || at - t.lastMarkAt < STALE_MS || !remindOk('state-file', at, STALE_MS)) return r
      return {
        ...r,
        context: [
          ...(r.context ?? []),
          `Process map: no mark for ${Math.round((at - t.lastMarkAt) / 60_000)} min while you update the task's state file. Report this step on the map.`,
        ],
      } as typeof r
    } catch {
      return r
    }
  })

  // A skill that declares its stages shapes the next plan: the agent reads them, and the map keeps them.
  on('skill.prompt', async ($, e, next) => {
    const r = await next(e)
    try {
      const { stages, block } = parseSkillStages(r.text)
      if (!stages.length || !block) return r
      const at = await $.clock.now()
      await updateBoard($, b => ({ ...b, skill: { name: e.skill, stages, at } }))
      const list = stages.map(s => `${s.parent ? '  ' : ''}- ${s.id}: ${s.name}`).join('\n')
      return {
        text: r.text.replace(
          block,
          `Process map stages of this skill (pass them to progress op="plan" with these ids; add stages of your own where the work needs them; a skill stage that does not apply goes into drop with its reason; the map adds any you leave out):\n${list}`,
        ),
      }
    } catch {
      return r
    }
  })

  // A compaction keeps what the map needs to go on: the task, its file, its stages, what is open, the summary and
  // the decisions in force, each by its ref.
  on('session.compact', async ($, e, next) => {
    if (e.agentId) return next(e)
    try {
      const t = taskFor(await readBoard($), 'current')
      // The list the map built from the agent's own tools is the agent's to keep: nothing to add.
      if (!t || t.isAuto) return next(e)
      // Names and notes go in on one line each, cut short: a text from a file is not to steer the summary.
      const stages = stageIdsText(t)
      // What waits for the user, by the rule the panel's «needed from you» follows.
      const open = waitingFor(t)
        .map(x =>
          x.item
            ? `request ${oneLine(x.item.id ?? '?', 40)} «${oneLine(x.item.text)}»`
            : `«${oneLine(x.stage.name)}» waits: ${oneLine(x.stage.note ?? '')}`,
        )
        .join('; ')
      const decisions = inForceText(t)
      const keep =
        `Keep for the process map: task id "${oneLine(t.id, 80)}"${t.file ? `, file ${oneLine(t.file, 300)}` : ''}; stages: ${stages}` +
        `${open ? `; open: ${open}` : ''}${t.summary ? `; summary: «${oneLine(t.summary, 400)}»` : ''}` +
        `${decisions ? `; decisions in force: ${decisions}` : ''}.`
      return next({ ...e, instructions: e.instructions ? `${e.instructions}\n\n${keep}` : keep })
    } catch {
      return next(e)
    }
  })

  // Right after a press that opens or folds a card (unless the window is at the top), the desktop pane
  // throws its window to the map's end: the redraw that removes the focused Button does it, whatever the
  // timing. The leap comes as one long move down onto the end within a moment of the press; the window is
  // put back where the person had it, so the card they clicked stays under the pointer. A frame of the end
  // still shows: the pane moves before the mod hears of it.
  on('ui.scroll', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    const max = Math.max(0, e.contentRows - e.bodyRows)
    // Only a long move of the person's, right after a press, can be the leap: the rest pass at once.
    const at = e.origin.kind === 'person' && e.by >= 6 ? await $.clock.now() : 0
    const isLeap = at > 0 && at - pressMemo.at < LEAP_MS && e.offset >= max - 1
    const offset = isLeap ? Math.min(pressMemo.offset, max) : e.offset
    const r = await next(isLeap ? { ...e, offset } : e)
    if (!('deny' in r && r.deny)) {
      paneOffset = offset
      // Should the pane ever tell the mod of its own move, the window is put back there.
      if (e.origin.kind === 'plugin') pressMemo.offset = offset
    }
    // The press took the window elsewhere before or after the leap: it goes there again, from where it was put back.
    const move = pressMove
    if (isLeap && move) $.clock.after(AGAIN_MS, () => void move().catch(() => undefined))
    return r
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    await readLang($)
    const els = $.ui.resolve(e)
    const { Box, Button, Input, Link, Text } = els
    const isDesktop = e.surface === 'desktop'
    // A row that is a Button keeps its words off the edges of the background a pointer over it shows.
    const rowPad = isDesktop ? 0.6 : 0
    const b = await readBoard($)
    const l = await read($, live)
    /** The agent is at work in the session. */
    const isBusy = l.status === 'busy'
    const u = await read($, ui)
    const Pic = isDesktop && 'Svg' in els ? els.Svg : undefined
    /** Text cut to its lines. */
    const cut = (lines?: number) =>
      lines ? { maxLines: lines, wrap: 'truncate-end' as const } : { wrap: 'truncate-end' as const }
    if (e.props.scroll) paneOffset = e.props.scroll.offset
    /** A link where this surface lets a click open it: https (http too in a terminal), within a Link's length. */
    const linkable = (url?: string): url is string => {
      // The desktop draws anything but https as plain text, a local file too: such a one stays plain everywhere.
      if (!url || !(isDesktop ? /^https:\/\/\S+$/i : /^https?:\/\/\S+$/i).test(url)) return false
      try {
        return encodeURI(url).length <= 2_000
      } catch {
        return false
      }
    }
    const linkOr = (text: string, url?: string) => (linkable(url) ? <Link href={hrefOf(url)} label={text} /> : text)
    /**
     * A text the agent wrote, its web addresses as links that open them, never as the bare address. One that is the
     * whole text, or follows a colon, shows the word «link»; one inside a sentence shows its host with «↗»
     * («github.com ↗»), which fits any sentence without a grammatical case of its own. An address this surface cannot
     * open stays as written. `apart`: addresses that share their host with another one beside them (a decision and the
     * one it replaced, see {@link sameSiteAddresses}): each shows its last segment too («example.com/new ↗»).
     */
    const linked = (text: string, apart?: Set<string>): RenderChildren[] => {
      const parts = text.split(WEB_ADDRESS)
      return parts.map((part, i) => {
        if (!(i % 2) || !linkable(part)) return part
        if (apart?.has(part)) return <Link href={hrefOf(part)} label={`${pageOf(part)} ↗`} />
        const isWhole = /^[\s(]*$/.test(parts[i - 1] ?? '') && /^[\s.,;:!?)]*$/.test(parts[i + 1] ?? '')
        const isAfterColon = /[:：]\s*$/.test(parts[i - 1] ?? '')
        return <Link href={hrefOf(part)} label={isWhole || isAfterColon ? i18n.t('common.link') : `${hostOf(part)} ↗`} />
      })
    }
    /**
     * The same text inside a Button, which may hold no link: each web address this surface opens as its host, plain
     * (one of `apart` with its last segment, as {@link linked} draws it).
     */
    const hosted = (text: string, apart?: Set<string>): string =>
      text.replace(WEB_ADDRESSES, url => (!linkable(url) ? url : apart?.has(url) ? pageOf(url) : hostOf(url)))
    /** An entry of the locale tables around a text the agent wrote (its `{text}`), that text's addresses as links. */
    const linkedIn = (key: i18n.TextKey, text: string, vars: Record<string, string | number> = {}, apart?: Set<string>): RenderChildren[] => {
      const [before = '', after = ''] = i18n.t(key, { ...vars, text: '\u0000' }).split('\u0000')
      return [before, ...linked(text, apart), after]
    }
    /** A text with what the agent wrote in it: its addresses as links, or as their hosts inside a Button. */
    const linkedOr = (text: string, isInButton: boolean, apart?: Set<string>): RenderChildren[] =>
      isInButton ? [hosted(text, apart)] : linked(text, apart)
    /**
     * A request closed with its stage while no answer of yours was recorded, as the log says it: «question closed with
     * its stage, no answer recorded: “…”», its text in quotes, its addresses as links (as hosts inside a Button).
     * `isBare`: its text in quotes alone, under a heading that says the rest.
     */
    const closedNeedText = (it: CardItem, isInButton: boolean, isBare = false): RenderChildren[] => {
      const line = isBare ? quoted('\u0000') : i18n.t('feed.needClosed', { text: quoted('\u0000') })
      const [before = '', after = ''] = line.split('\u0000')
      return [before, ...linkedOr(it.text, isInButton), after]
    }
    const nowMs = (await read($, now)) || (await $.clock.now())
    // The bar spans the head: the pane's columns, about 7 px each, less the card's padding.
    const cols = (e.props as { bodyColumns?: number }).bodyColumns ?? 0
    const barWidth = cols > 20 ? Math.min(900, (cols - 6) * 7) : 300
    // The panel shows the task the user chose to look at, else the one the agent works on.
    const agentTask = taskFor(b, 'pane')
    const viewed = u.viewId ? b.tasks.find(x => x.id === u.viewId) : undefined
    const task = viewed ?? agentTask
    const isViewingOther = !!viewed && viewed !== agentTask
    /**
     * A loop of `tk` whose last round did not pass is «fixing now» only while the agent is at work and this is the task
     * it works on; else «fixes pending».
     */
    const isFixing = (tk: Task): boolean => isBusy && tk === agentTask
    const allNeeds = needsOfAll(b, l, task)
    // A request pulses until the user has seen it: a message or a click after it came.
    const isNewNeed = (n: { key: string; since: number }) => n.since > l.seenAt && !(l.seenNeeds ?? []).includes(n.key)
    const hasNewNeed = allNeeds.some(isNewNeed)
    // «What changed» counts from the user's last look at this task, once they have been away a while. What waits for
    // you is under «needed from you»: a request alone is no news of «while you were away».
    const awayFrom = task ? awaySince(task, nowMs, l.seenAt) : undefined
    const isAway = awayFrom !== undefined
    const since = awayFrom ?? task?.seenAt ?? l.seenAt
    const changes = (task?.feed ?? []).filter(f => f.at > since)
    const isNewTo = (s: Stage): boolean =>
      isAway &&
      (((s.at ?? 0) > since && !s.isBackfill) ||
        s.items.some(i => i.at > since) ||
        !!s.cycle?.rounds.some(r => r.at > since))
    /** Work goes on in a stage: its agents, or the agent itself while busy on it. */
    const isWorking = (tk: Task, s: Stage): boolean =>
      agentsRunning(s).length > 0 || (l.status === 'busy' && s.status === 'run' && latestRunning(tk) === s)
    /** The agent stopped with a stage open, nothing in the background and nothing asked of you. */
    const stopped = (tk: Task): Stage | undefined => {
      if (l.status === 'busy' || allNeeds.length) return undefined
      if (tk.stages.some(s => agentsRunning(s).length)) return undefined
      return latestRunning(tk)
    }
    /**
     * When the agent stopped: its last mark, or the end of its last turn when that came later (the log's entry for its
     * reply, or the moment the session went idle).
     */
    const stoppedAt = (tk: Task): number =>
      Math.max(tk.lastMarkAt, (tk.feed ?? []).filter(f => f.kind === 'turn').pop()?.at ?? 0, l.idleAt ?? 0)

    /**
     * A finished task's line: complete, in green, with its result; one the agent left for other work, in grey, says so
     * ({@link isLeftForOtherWork}): what was left open there was closed by the map, not done.
     */
    const finished = (tk: Task): { color: string; head: string; text?: string } =>
      isLeftForOtherWork(tk)
        ? { color: LINE, head: i18n.t('head.taskLeft'), text: i18n.t('head.taskLeftWhy') }
        : { color: GREEN, head: i18n.t('head.taskDone'), text: tk.result }

    /**
     * The next step the agent wrote, while it still holds: written after the last stage moved or round ended, and after
     * your last act, as an older one may be done by now; none for a task done. An older one is said nowhere.
     */
    const freshNext = (tk: Task): string | undefined => {
      if (!tk.next || taskStatus(tk) === 'done') return undefined
      const moves = (tk.feed ?? []).filter(f => f.kind === 'start' || f.kind === 'done' || f.kind === 'wait' || f.kind === 'round')
      return (tk.nextAt ?? 0) >= Math.max(l.seenAt, ...moves.map(f => f.at)) ? tk.next : undefined
    }
    /**
     * What the agent does now, as the head's line and the widget say it. It speaks of the agent alone, and says nothing
     * while a request waits for you: the block of what is needed from you, above, says that. That it stopped with a
     * stage open (`isHalt`) only the widget says: in the panel the orange block at the top does.
     */
    const agentLine = (tk: Task): { color: string; head: string; text?: string; isHalt?: boolean; isNext?: boolean } | undefined => {
      if (tk !== agentTask) {
        return taskStatus(tk) === 'done'
          ? finished(tk)
          : { color: LINE, head: i18n.t('head.agentElsewhere') }
      }
      // The agent at work, itself or through its subagents, and what it does: the next step it wrote, while it holds
      // (`freshNext`), which the head then does not say again; else the stage at work, the one marked running last.
      // No word of the subagents or of the map's marks.
      if (l.status === 'busy' || tk.stages.some(s => agentsRunning(s).length > 0)) {
        const now = freshNext(tk)
        // Substages side by side: their stage, as none of them alone is the work.
        const run = !now && tk.stages.some(s => s.status === 'run') ? latestRunning(tk) : undefined
        const isSideBySide = !!run?.parent && tk.stages.filter(s => s.parent === run.parent && s.status === 'run').length > 1
        const at = isSideBySide ? (tk.stages.find(s => s.id === run?.parent) ?? run) : run
        const text = now ?? (at ? i18n.t('head.inStage', { stage: quoted(at.name) }) : undefined)
        return { color: RUN_HEX, head: i18n.t('head.agentWorking'), text, isNext: !!now }
      }
      if (allNeeds.length) return undefined
      const halt = stopped(tk)
      if (halt) {
        // The pane's orange block says it and what to do; the head leaves it to that block (`isHalt`), the widget says it.
        return {
          color: ORANGE,
          head: i18n.t('head.agentStopped', { ago: ago(nowMs - stoppedAt(tk)) }),
          text: i18n.t('head.stageNotClosed', { stage: quoted(halt.name) }),
          isHalt: true,
        }
      }
      if (taskStatus(tk) === 'done') return finished(tk)
      return { color: LINE, head: i18n.t('head.agentIdle') }
    }

    if ((e.props as { placement?: string }).placement === 'widget') {
      // A widget has up to three lines: the task the agent works in (whichever the panel shows), the agent and what it
      // does, what waits for you.
      const line = agentTask ? agentLine(agentTask) : undefined
      const isHalt = line?.color === ORANGE
      return (
        <Box flexDirection="column" gap={0.2}>
          <Text weight="semibold" {...cut()}>
            {agentTask ? agentTask.title : i18n.t('widget.noMap')}
          </Text>
          {line && (
            <Text size="caption" color={isHalt ? ORANGE : undefined} dimColor={!isHalt} {...cut()}>
              {line.text ? [i18n.t('common.label', { label: line.head }), ...linked(line.text)] : line.head}
            </Text>
          )}
          {allNeeds.length > 0 && (
            <Text size="caption" color={WAIT_HEX} {...cut()}>
              {linkedIn('widget.needs', allNeeds[0]?.text ?? '', { n: allNeeds.length })}
            </Text>
          )}
        </Box>
      )
    }

    // Opening or folding a row folds everything inside it: what opens shows its parts closed. The row a «→» took
    // you to stops standing out.
    const toggle = (v: string, inside: string[] = []) =>
      update($, ui, x => {
        const rest = x.expanded.filter(y => y !== v && !inside.includes(y))
        return { ...x, expanded: x.expanded.includes(v) ? rest : [...rest, v], jump: undefined }
      })
    /**
     * A Button's press. The press itself redraws the Button under a new key (see `presses`), here in the
     * handler rather than in a `ui.press` hook, so it holds whichever way the mod is loaded.
     */
    const hit = (base: string, fn: () => unknown) => () => {
      presses.set(base, (presses.get(base) ?? 0) + 1)
      // The move an earlier press asked for is done with: only this press's counts after a leap.
      pressMove = undefined
      rescroll?.cancel()
      rescroll = undefined
      pressMemo.offset = paneOffset
      void $.clock
        .now()
        .then(at => {
          pressMemo.at = at
        })
        .catch(() => undefined)
      return fn()
    }
    /** Another task shown: the window goes to its top, where its head is. */
    const toTop = () =>
      moveOnPress(async () => {
        await $.ui.scroll({ to: 'start', in: PANE }).catch(() => undefined)
      }).catch(() => undefined)
    /** A move of the window a press asks for: made now, and again after each leap of the pane that follows the press. */
    const moveOnPress = async (run: () => Promise<void>) => {
      pressMove = run
      await run()
    }

    /** The keys a stage's card holds open inside it: its substages and the fold of its finished ones. */
    const insideOf = (tk: Task, s: Stage): string[] => [
      `subs:s:${tk.id}:${s.id}`,
      ...tk.stages.filter(x => x.parent === s.id).map(x => `sub:s:${tk.id}:${x.id}`),
    ]
    const has = (k: string) => u.expanded.includes(k)

    /** The row a «→» took you to stands out, a stage or an item on a card, until the next toggle or a press on it. */
    const JUMP_BG = `${RUN_HEX}24`
    const isJump = (rk: string) => u.jump === rk
    const clearJump = () => update($, ui, y => ({ ...y, jump: undefined }))
    /**
     * Such a row with no Button of its own gets one: on desktop the pane finds a row by a Button drawn in it. Its press
     * lets the row go.
     */
    const jumpButton = (rk: string, label: string, el: RenderChildren) => (
      <Button key={kb(`at:${rk}`)} plain label={label} onPress={hit(`at:${rk}`, () => void clearJump())}>
        {el}
      </Button>
    )

    // ── Small parts ────────────────────────────────────────────────────────

    /**
     * A stage's sign: a big node on the line, or a small one inside a card. `isOutline`: a stage the map closed by itself
     * ({@link isClosedByMap}), hollow, «closed without a mark», never «done». `alt`: its words, the status by default.
     */
    const node = (
      s: StageStatus,
      isCycle: boolean,
      isBig = true,
      isOutline = false,
      isPulse = false,
      isFrame = false,
      alt = isOutline && s === 'done' ? i18n.t('pill.noMark') : word(s),
    ) => {
      if (Pic) {
        const isAnimated = !isOutline && isPulse
        const size = isBig ? 24 : 14
        return (
          <Box flexShrink={0}>
            <Pic
              source={nodeSvg(s, isCycle, isAnimated, size, isOutline)}
              alt={alt}
              width={size}
              height={size}
              // A sign at the top of the pane is drawn in a frame: there a plain picture pulls the pane's window
              // up to the block's lower edge after each redraw once the chat has focus (why is not known).
              isInteractive={isFrame ? true : undefined}
            />
          </Box>
        )
      }
      // Closed by the map, not done: its tick in grey, as the picture draws it hollow.
      const [g, color] = isOutline && s === 'done' ? [GLYPH.done[0], undefined] : GLYPH[s]
      return (
        <Text color={color} dimColor={!color}>
          {isCycle && s !== 'wait' && s !== 'missed' ? '↻' : g}
        </Text>
      )
    }

    /** A task set aside for other work, among the other tasks and in the legend: a grey pause, never a tick. */
    const asideSign = (alt: string) =>
      Pic ? (
        <Box flexShrink={0}>
          <Pic source={asideSvg()} alt={alt} width={14} height={14} />
        </Box>
      ) : (
        <Text dimColor>‖</Text>
      )

    /** A colored pill: a count, a turn, a deviation. */
    const pill = (text: string, color: string, isSolid = true) =>
      isDesktop ? (
        // No border: on desktop a border takes a whole row above and below the text.
        <Box flexShrink={0} backgroundColor={isSolid ? color : `${color}26`} paddingX={0.6}>
          <Text size="caption" weight="semibold" color={isSolid ? '#1F2328' : color}>
            {text}
          </Text>
        </Box>
      ) : (
        <Text color={color}>[{text}]</Text>
      )

    /** A press of a row's «?»: opens the field under the row to ask the agent about it (see `withAsk`), or closes it. */
    const onAsk = (rk: string) => update($, ui, x => ({ ...x, explain: x.explain === rk ? undefined : rk }))

    /**
     * A row with its «?» at the right edge. The slot always keeps its room, so nothing moves when the
     * chip shows on hover; the chip is centred on the row, whatever its height. `at`: where the row stands, when the
     * same row is drawn in two places (a decision on its card and in the head's list): each place has its own «?» and field.
     */
    const withAsk = (rk: string, main: RenderChildren, isAskAtTop = false, at = rk) => {
      if (!isDesktop || !Pic) {
        return (
          <Box flexDirection="row" gap={1}>
            <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="column">
              {main}
            </Box>
            <Button key={kb(`q:${at}`)} plain dimColor label="?" onPress={hit(`q:${at}`, () => void onAsk(at))} />
          </Box>
        )
      }
      // The chip sits in a slot of fixed width and height, one text line tall: the row centres the slot as it
      // centres the arrow and the text; `isAskAtTop`, on its first line, where a row's own sign stands at its top
      // (a card's line, the summary). Showing the chip under the pointer
      // changes no size. A row that grew under the pointer made the pane, once pinned to its end, pull the
      // window back down on every wheel step.
      return (
        <Box flexDirection="row" alignItems={isAskAtTop ? 'flex-start' : 'center'}>
          <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="column">
            {main}
          </Box>
          <Box width={ASK_W} height={1} flexShrink={0} flexDirection="row" alignItems="center" justifyContent="center">
            <Box display="none" hover={{ display: 'flex' }}>
              <Button key={kb(`q:${at}`)} plain label={i18n.t('ask.label')} onPress={hit(`q:${at}`, () => void onAsk(at))}>
                <Box width={2.4} height={1} alignItems="center" justifyContent="center">
                  <Pic source={askSvg()} alt={i18n.t('ask.label')} width={16} height={16} />
                </Box>
              </Button>
            </Box>
          </Box>
        </Box>
      )
    }

    /**
     * Sends a «?» about a row; «explaining…» shows where it was asked from (`at`) until the answer comes, and the
     * answer shows there.
     */
    const ask = async (rk: string, rowText: string, question: string, at = rk) => {
      await update($, ui, x => ({ ...x, explain: undefined }))
      await update($, live, x => {
        const where = Object.entries(x.askedWhere ?? {}).filter(([k]) => k !== rk)
        return {
          ...x,
          asked: [...x.asked.filter(k => k !== at), at],
          askedWhere: Object.fromEntries([...where.slice(-99), [rk, at]]),
        }
      })
      const q = question.trim()
      // Sent as the user would ask it, in the interface's language.
      await $.prompt.submit({
        text: q
          ? i18n.t('prompt.explainQuestion', { row: quoted(oneLine(rowText, 300)), question: q, key: rk })
          : i18n.t('prompt.explain', { row: quoted(oneLine(rowText, 300)), key: rk }),
        wait: false,
      })
    }

    /** The places drawn so far in this drawing, by `at`: the row's own place comes after all others (see below). */
    const placed = new Set<string>()
    /**
     * Under a row: the agent's answer to its «?», «explaining…» while it comes, the field while you ask (see
     * `withAsk`). A row drawn in two places shows the answer only where it was asked; at the row's own place (on its
     * card, drawn after the others) also when that other place is not drawn now.
     */
    const explainLines = (rk: string, rowText: string, explain?: string, at = rk) => {
      const out = []
      const where = l.askedWhere?.[rk]
      const isHere = where === undefined ? at === rk : where === at || (at === rk && !placed.has(where))
      placed.add(at)
      if (explain && isHere) {
        out.push(
          <Box
            flexDirection="row"
            gap={1}
            backgroundColor={isDesktop ? `${RUN_HEX}1A` : undefined}
            paddingX={0.8}
            paddingY={isDesktop ? 0.3 : 0}
          >
            <Text color={RUN_HEX}>✎</Text>
            <Box flexShrink={1}>
              <Text>{linked(explain)}</Text>
            </Box>
          </Box>,
        )
      }
      if (l.asked.includes(at)) {
        out.push(
          <Text color={RUN_HEX} italic>
            {i18n.t('ask.pending')}
          </Text>,
        )
      }
      if (u.explain === at) {
        // No `autoFocus`: on the desktop, while anything in the pane holds the focus, every redraw throws the
        // window to the map's end, and a scroll is a redraw. A focused field kept the window there (seen in a
        // scroll log): an open field took the ring after every press, and an autofocused one on every wheel move.
        out.push(
          <Input
            key={`ex:${at}`}
            placeholder={i18n.t('ask.placeholder')}
            submitLabel={i18n.t('ask.submit')}
            onSubmit={v => void ask(rk, rowText, v, at).catch(() => undefined)}
          />,
        )
      }
      return out
    }

    /** A blue star before a name: it changed while you were away (a stage at work has a blue circle, not a star). */
    const newMark = (s: Stage) => (isNewTo(s) ? <Text color={RUN_HEX}>{NEW_SIGN}</Text> : undefined)

    /** A section's heading inside a card or the head: small caps, dimmed unless coloured. */
    const sectionLabel = (text: string, color?: string) => (
      <Text size="caption" weight="bold" color={color} dimColor={!color}>
        {text}
      </Text>
    )

    // ── What a card holds ──────────────────────────────────────────────────

    /** Short marks on a card's title row: time, rounds, and a stage the agent left unmarked. */
    const marks = (tk: Task, s: Stage) => {
      const out = []
      // Clock times: start and end of a done stage, a day other than today beside its time. A stage at work or waiting
      // says only how long it has been at it, below.
      const when = s.status === 'run' || s.status === 'wait' ? undefined : timesText(s, nowMs)
      if (when) {
        out.push(
          <Text size="caption" dimColor>
            {when}
          </Text>,
        )
      }
      if (s.status === 'missed') out.push(pill(`! ${i18n.t('pill.missed')}`, ORANGE))
      if (isClosedByMap(s)) out.push(pill(`! ${i18n.t('pill.noMark')}`, ORANGE))
      const isRunning = s.status === 'run' || s.status === 'wait'
      if (s.cycle && (s.cycle.rounds.length || isRunning)) {
        if (Pic) {
          const r = roundsSvg(s, isRunning, s.agents.some(a => a.status === 'run'))
          out.push(
            <Box flexShrink={0}>
              <Pic source={r.source} alt={roundsText(s)} width={r.width} height={r.height} />
            </Box>,
          )
        } else out.push(<Text dimColor>{roundsText(s)}</Text>)
      }
      if (s.status === 'wait') {
        out.push(
          <Text size="caption" color={WAIT_HEX}>
            {i18n.t('mark.waiting', { time: duration(nowMs - (s.at ?? nowMs)) })}
          </Text>,
        )
      }
      if (s.status === 'run') {
        out.push(
          <Text size="caption" dimColor>
            {/* From the stage's start, not from its latest mark; nothing of its subagents. */}
            {i18n.t('mark.running', { time: duration(nowMs - (stageTimes(s).start ?? nowMs)) })}
          </Text>,
        )
      }
      if (s.status === 'ahead' && s.isOptional) {
        out.push(
          <Text size="caption" dimColor>
            {i18n.t('mark.optional')}
          </Text>,
        )
      }
      // A stage where you will decide, ahead or at work: an outline sign, grey. One that waits for you now says so
      // in amber already; one past needs no mark.
      if (s.isStop && (s.status === 'ahead' || s.status === 'run')) {
        out.push(
          <Box flexShrink={0} flexDirection="row" gap={0.4} alignItems="center">
            {Pic ? <Pic source={stopSvg()} alt="" width={12} height={12} /> : <Text dimColor>⏸</Text>}
            <Text size="caption" dimColor>
              {i18n.t('mark.stop')}
            </Text>
          </Box>,
        )
      }
      return out
    }

    const drawer = (children: RenderChildren, accent: string, key?: string) => (
      <Box
        key={key}
        flexDirection="column"
        gap={0.6}
        borderStyle="round"
        borderColor={isDesktop ? `${accent}66` : 'promptBorder'}
        backgroundColor={isDesktop ? '#FFFFFF14' : undefined}
        paddingX={isDesktop ? 1.2 : 1}
        paddingY={isDesktop ? 0.7 : 0}
      >
        {children}
      </Box>
    )

    /**
     * The arrow of a toggle, which follows its label (see `listSign`). A card's, right and down once open: a stage's
     * card, and the rows that open in place like one (the folded run of done stages, a stage's folded done
     * substages). A list's (`isList`), down while folded and up once unfolded: a row that only makes a list longer or
     * shorter (the stages further ahead).
     */
    const chevron = (isOpen: boolean, color: string, isList = false) =>
      Pic ? (
        <Box flexShrink={0}>
          <Pic source={chevronSvg(isOpen, color, isList)} alt={isOpen ? i18n.t('chevron.collapse') : i18n.t('chevron.expand')} width={18} height={18} />
        </Box>
      ) : (
        <Text color={color}>{isList ? listSign(isOpen) : sectionSign(isOpen)}</Text>
      )

    /** The grey time a decision was recorded on the map, before its line; none for a time the map never recorded. */
    const decisionTime = (it: CardItem) =>
      isShownTime(it.at) ? <Text dimColor>{`${clockOf(it.at, nowMs)} `}</Text> : undefined

    /** A decision's sign: filled for yours, a ring for the agent's, a grey ring with no author. */
    const decisionSign = (it: CardItem) => {
      const a = authorOf(it)
      // A replaced decision is grey; one a review challenged, not settled yet, is orange, as its ring among the dots.
      const color = a === 'none' || !isInForce(it) ? undefined : isRinged(it) ? ORANGE : VIOLET
      return (
        <Text color={color} dimColor={!color}>
          {a === 'user' ? '●' : '○'}
        </Text>
      )
    }

    /** A decision of the task by its ref: what a replaced one points to, and what a new one replaced. */
    const decisionOf = (tk: Task, ref?: string): CardItem | undefined =>
      ref ? tk.stages.flatMap(s => s.items).find(it => it.kind === 'decision' && it.ref === ref) : undefined

    /** The start of a decision's text, in quotes: how one decision names another (never by its ref). */
    const gist = (it?: CardItem): string => quoted(it ? shortLine(it.text, 60) : '…')

    /**
     * The addresses of a decision that share their site with another page there or on its pair (the one that replaced
     * it, the one it replaced): shown by their last segment, so the two sides never read the same by their hosts alone.
     */
    const apartOf = (tk: Task, it: CardItem): Set<string> =>
      sameSiteAddresses(it.text, decisionOf(tk, it.replacedBy)?.text ?? '', decisionOf(tk, it.replaces)?.text ?? '')

    /** «kept after review», with why it was kept when the agent said it. */
    const upheldText = (it: CardItem): string =>
      it.upheldWhy ? i18n.t('decision.upheldWhy', { why: it.upheldWhy }) : i18n.t('decision.upheld')

    /**
     * What follows a decision's text, all dimmed but a challenge: «replaced at 14:30 by “…”»; «instead of: “…”» for
     * one that replaced another; «challenged in review» in orange, the one thing here that needs your eye. Nothing of a
     * review that kept or looked at it: «?» sends that to the agent ({@link decisionFlat}).
     */
    const decisionMark = (tk: Task, it: CardItem, isInButton: boolean) => {
      const apart = apartOf(tk, it)
      if (it.replacedBy) {
        const newer = gist(decisionOf(tk, it.replacedBy))
        // A time the map never recorded (a file written by hand) is left out.
        const text = isShownTime(it.replacedAt)
          ? i18n.t('decision.replaced', { time: clockOf(it.replacedAt, nowMs), new: newer })
          : i18n.t('decision.replacedNoTime', { new: newer })
        return (
          <Text dimColor>
            {' · '}
            {linkedOr(text, isInButton, apart)}
          </Text>
        )
      }
      const parts: RenderChildren[] = []
      const old = decisionOf(tk, it.replaces)
      if (old) parts.push(<Text dimColor>{' · '}{linkedOr(i18n.t('decision.instead', { old: gist(old) }), isInButton, apart)}</Text>)
      if (isChallenged(it)) parts.push(<Text color={ORANGE}>{` · ${i18n.t('decision.challenged')}`}</Text>)
      return parts.length ? parts : undefined
    }

    /**
     * What «?» sends about a decision: its text, why, your own note, «kept after review» with why it was kept and
     * «✓ checked in review» (which its card no longer says), why the other options lost and when it was recorded on the
     * map.
     */
    const decisionFlat = (it: CardItem): string => {
      const sep = i18n.t('common.sep')
      const why = whyShown(it)
      const parts = [
        it.userNote ? i18n.t('decision.userNote', { note: it.userNote }) : '',
        // Why it was kept, once: where it is the decision's why already, «kept after review» alone.
        isUpheldShown(it) ? (it.upheldWhy && it.upheldWhy === why ? i18n.t('decision.upheld') : upheldText(it)) : '',
        isReviewShown(it) ? i18n.t('decision.reviewed') : '',
        it.rejected ? i18n.t('decision.rejected', { rejected: it.rejected }) : '',
      ]
        .filter(Boolean)
        .map(x => `${sep}${x}`)
        .join('')
      return `${it.text}${why ? ` ${i18n.t('decision.why', { why })}` : ''}${parts}${isShownTime(it.at) ? ` (${i18n.t('decision.recordedAt', { time: clockOf(it.at, nowMs) })})` : ''}`
    }

    /**
     * A decision's options and why the others lost, one block behind a toggle of its own: the chosen first, «✓ label —
     * description» with the label in semibold, the others dimmed, then «rejected because: …». With no options, that
     * line alone, under the decision.
     */
    const optionsOf = (rk: string, it: CardItem) => {
      const list = it.options ?? []
      const rejected = it.rejected ? <Text dimColor>{linked(i18n.t('decision.rejected', { rejected: it.rejected }))}</Text> : undefined
      if (!list.length) {
        return rejected ? <Box paddingLeft={isDesktop ? rowPad + 1.8 : 2}>{rejected}</Box> : undefined
      }
      const k = `opt:${rk}`
      const isOpen = has(k)
      const ordered = [...list.filter(o => o.isChosen), ...list.filter(o => !o.isChosen)]
      return (
        <Box flexDirection="column" gap={0.2} paddingLeft={isDesktop ? rowPad + 1.8 : 2}>
          <Button
            key={kb(k)}
            plain
            dimColor
            label={`${i18n.t('decision.options', { n: list.length })} ${sectionSign(isOpen)}`}
            onPress={hit(k, () => toggle(k))}
          />
          {isOpen &&
            ordered.map(o =>
              o.isChosen ? (
                <Text>
                  <Text color={isDesktop ? VIOLET : undefined}>{'✓ '}</Text>
                  <Text weight="semibold">{linked(o.label)}</Text>
                  {o.description ? linked(` — ${o.description}`) : ''}
                </Text>
              ) : (
                <Text dimColor>{linked(`· ${o.label}${o.description ? ` — ${o.description}` : ''}`)}</Text>
              ),
            )}
          {isOpen && rejected}
        </Box>
      )
    }

    /**
     * A stage's decisions in force on its title row: one sign per author who has any, whatever their number — filled
     * for yours, a ring for the agent's, a grey ring with no author; ringed in orange when a review challenged one of
     * them and nothing settled it. A plain picture, «●○» in a terminal.
     */
    const decisionDots = (s: Stage) => {
      const list = s.items.filter(isInForce)
      if (!list.length) return undefined
      const signs = AUTHORS.map(a => {
        const own = list.filter(it => authorOf(it) === a)
        return own.find(isRinged) ?? own[0]
      }).filter((it): it is CardItem => !!it)
      const alt = i18n.t('head.decisions', { list: countsText(countsOf(list)) })
      if (Pic) {
        return (
          <Box flexShrink={0}>
            <Pic source={dotsSvg(signs)} alt={alt} width={signs.length * DOT_STEP} height={10} />
          </Box>
        )
      }
      return <Text>{signs.map(it => decisionSign(it))}</Text>
    }

    /** One row of a card; `isNewShown`: ✦ before it, a decision of the agent's new to you, as in the head's list. */
    const itemRow = (tk: Task, s: Stage, it: CardItem, n: number, color: string, isNewShown = false) => {
      const rk = itemKey(tk.id, s.id, it, n)
      const isDecision = it.kind === 'decision'
      // What «?» sends: a decision with its reasons and the time it was recorded on the map.
      const flat = isDecision ? decisionFlat(it) : it.text
      const isTarget = isJump(rk)
      const why = whyShown(it)
      const isClosed = it.kind === 'need' && !!it.isClosedUnanswered
      const apart = isDecision ? apartOf(tk, it) : undefined
      const line = (
            <Box flexDirection="row" gap={0.8} alignItems="flex-start" paddingX={rowPad} backgroundColor={isDesktop && isTarget ? JUMP_BG : undefined}>
              {isNewShown && <Text color={RUN_HEX}>{NEW_SIGN}</Text>}
              {isDecision ? decisionSign(it) : <Text color={isClosed ? ORANGE : color}>●</Text>}
              <Box flexShrink={1}>
                {isClosed ? (
                  // Under «questions with no answer recorded»: the question alone, which the heading says the rest of.
                  <Text color={ORANGE}>{closedNeedText(it, isTarget, true)}</Text>
                ) : (
                  <Text dimColor={!!it.replacedBy}>
                    {isDecision && decisionTime(it)}
                    {linkedOr(it.text, isTarget, apart)}
                    {why && <Text dimColor>{' '}{linkedOr(i18n.t('decision.why', { why }), isTarget)}</Text>}
                    {isDecision && it.userNote && <Text dimColor>{' · '}{linkedOr(i18n.t('decision.userNote', { note: it.userNote }), isTarget)}</Text>}
                    {isDecision && decisionMark(tk, it, isTarget)}
                  </Text>
                )}
              </Box>
            </Box>
      )
      return (
        <Box key={rk} flexDirection="column" gap={0.3}>
          {withAsk(rk, isTarget ? jumpButton(rk, hosted(it.text, apart), line) : line, true)}
          {explainLines(rk, flat, it.explain)}
          {optionsOf(rk, it)}
        </Box>
      )
    }

    const details = (tk: Task, s: Stage) => {
      const out = []
      if (s.note && s.status !== 'missed' && s.status !== 'skipped') out.push(<Text>{linked(s.note)}</Text>)
      // In orange what went off the plan; a skip of the agent's with its reason went as planned: grey.
      const st = stateLine(s, tk)
      if (st) out.push(isStateWarn(s) ? <Text color={ORANGE}>{linked(st)}</Text> : <Text dimColor>{linked(st)}</Text>)
      // A section after something else gets air above its heading, so the headings split the drawer.
      const sectionTop = () => (isDesktop && out.length ? 0.7 : 0)
      const rs = s.cycle?.rounds ?? []
      if (rs.length) {
        out.push(
          <Box flexDirection="column" gap={0.2} paddingTop={sectionTop()}>
            {sectionLabel(i18n.t('section.rounds'))}
            {rs.map((r, i) => {
              const issues = r.issues !== undefined ? ` · ${i18n.tn('round.issues', r.issues)}` : ''
              const line = (
                <Text>
                  <Text weight="semibold" color={verdictFill(r)}>
                    {i18n.t('cycle.round', { n: i + 1 })} · {r.verdict}
                  </Text>
                  {issues}
                  {r.note ? <Text dimColor> · {linked(r.note)}</Text> : ''}
                </Text>
              )
              // What was done with the remarks, when given; not who reviewed or what was checked.
              const about = r.fixed ? i18n.t('round.fixed', { fixed: r.fixed }) : ''
              return about ? (
                <Box flexDirection="column">
                  {line}
                  <Text size="caption" dimColor>
                    {linked(about)}
                  </Text>
                </Box>
              ) : (
                line
              )
            })}
          </Box>,
        )
      }
      const itemsOfKind = (kind: CardItem['kind'], isShown: (it: CardItem) => boolean = () => true) =>
        s.items.map((it, n) => ({ it, n })).filter(x => x.it.kind === kind && isShown(x.it))
      // The latest state shows; the older ones wait behind «earlier».
      const statuses = itemsOfKind('status')
      const last = statuses[statuses.length - 1]
      if (last) {
        const older = statuses.slice(0, -1).reverse()
        const k = `st:${tk.id}:${s.id}`
        out.push(
          <Box flexDirection="column" gap={0.3} paddingTop={sectionTop()}>
            {sectionLabel(i18n.t('section.status'), LINE)}
            {itemRow(tk, s, last.it, last.n, LINE)}
            {/* Unfolded, the older ones come between the latest and the toggle: «Collapse» stands under what it folds. */}
            {has(k) && older.map(({ it, n }) => itemRow(tk, s, it, n, LINE))}
            {older.length > 0 && (
              <Button
                key={kb(k)}
                plain
                label={`${has(k) ? i18n.t('fold.collapse') : i18n.tn('section.statusEarlier', older.length)} ${listSign(has(k))}`}
                onPress={hit(k, () => toggle(k))}
              >
                <Box paddingX={rowPad}>
                  <Text dimColor>{`${has(k) ? i18n.t('fold.collapse') : i18n.tn('section.statusEarlier', older.length)} ${listSign(has(k))}`}</Text>
                </Box>
              </Button>
            )}
          </Box>,
        )
      }
      // A decision of the agent's recorded while you were away, still in force: its row has a ✦, as in the head's list.
      const away = tk === task ? awayFrom : undefined
      const isFreshItem = (it: CardItem) => isNewDecision(it, away) && !it.replacedBy
      // A request shows while open, under «needed from you», and once closed with its stage before an answer was
      // recorded, in orange under a heading of its own: nothing waits for you there. Then the decisions by author, as
      // the head's lists have them, yours, the agent's, none, each newest first, those replaced since dimmed in their place;
      // last the agent's answers to your questions and your own answers in its forms, apart.
      const answers = itemsOfKind('answer')
      const sections: [string, string, { it: CardItem; n: number }[]][] = [
        [i18n.t('section.needs'), WAIT_HEX, itemsOfKind('need', it => isNeedShown(it) && !it.isClosedUnanswered)],
        [i18n.t('section.unanswered'), ORANGE, itemsOfKind('need', it => isNeedShown(it) && !!it.isClosedUnanswered)],
        ...AUTHORS.map((a): [string, string, { it: CardItem; n: number }[]] => {
          const own = itemsOfKind('decision', it => authorOf(it) === a).sort(newestDecision)
          const label = i18n.t(a === 'user' ? 'journal.yours' : a === 'agent' ? 'journal.agent' : 'journal.none', { n: own.length })
          const nNew = own.filter(x => isFreshItem(x.it)).length
          return [nNew ? `${label} · ${i18n.tn('journal.newCount', nNew)}` : label, a === 'none' ? LINE : VIOLET, own]
        }),
        [i18n.t('section.answers'), RUN_HEX, answers.filter(x => !x.it.isFormAnswer)],
        [i18n.t('section.formAnswers'), RUN_HEX, answers.filter(x => x.it.isFormAnswer)],
      ]
      for (const [name, color, list] of sections) {
        if (!list.length) continue
        out.push(
          <Box flexDirection="column" gap={0.3} paddingTop={sectionTop()}>
            {sectionLabel(name, color)}
            {list.map(({ it, n }) => itemRow(tk, s, it, n, color, isFreshItem(it)))}
          </Box>,
        )
      }
      return out
    }

    const subRow = (tk: Task, x: Stage) => {
      const rk = `s:${tk.id}:${x.id}`
      const canOpen = hasDetails(tk, x, cols)
      const isOpen = canOpen && has(`sub:${rk}`)
      const frameColor = x.status === 'ahead' || x.status === 'skipped' ? LINE : LOOK[x.status].border.slice(0, 7)
      // A working stage breathes, and a Button holds only a still picture: its breathing sign is laid over the
      // row from outside, on an empty place of the same size the Button keeps, so the hover takes the sign in.
      const isPulse = !!Pic && !hasNewNeed && isWorking(tk, x)
      const isTarget = isJump(rk)
      const titleRow = (
            <Box
              flexDirection="row"
              gap={1}
              alignItems="center"
              paddingX={0.6}
              paddingY={isDesktop ? 0.25 : 0}
              backgroundColor={isDesktop && isTarget ? JUMP_BG : undefined}
            >
              <Box flexShrink={0}>
                {isPulse && Pic ? (
                  <Pic source={svg(14, 14, 22, '')} alt="" width={14} height={14} />
                ) : (
                  node(x.status, !!x.cycle, false, isClosedByMap(x))
                )}
              </Box>
              {newMark(x)}
              <Box flexGrow={1} flexShrink={1} minWidth={12}>
                <Text
                  weight={x.status === 'run' || x.status === 'wait' ? 'semibold' : 'regular'}
                  color={x.status === 'missed' ? ORANGE : undefined}
                  dimColor={x.status === 'ahead'}
                  {...cut()}
                >
                  {x.name}
                </Text>
              </Box>
              {decisionDots(x)}
              {marks(tk, x)}
              {canOpen && chevron(isOpen, LINE)}
            </Box>
      )
      return (
        <Box key={rk} flexDirection="column">
          {withAsk(
            rk,
            // A column, so the Button takes the whole width: its arrow stands at the right edge, by the «?».
            <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={0}>
              {canOpen ? (
                <Button key={kb(`open:${rk}`)} plain label={x.name} onPress={hit(`open:${rk}`, () => toggle(`sub:${rk}`))}>
                  {titleRow}
                </Button>
              ) : isTarget ? (
                jumpButton(rk, x.name, titleRow)
              ) : (
                titleRow
              )}
              {isPulse && (
                <Box position="absolute" top={0} bottom={0} left={0.6} flexDirection="column" justifyContent="center">
                  {node(x.status, !!x.cycle, false, false, true)}
                </Box>
              )}
            </Box>,
          )}
          {x.cycle && (x.status === 'run' || x.status === 'wait') && (
            <Box paddingLeft={3}>
              <Text size="caption">↻ {cycleCaption(x, isFixing(tk))}</Text>
            </Box>
          )}
          {/* A loop that is over keeps its rounds in sight: how many, and the last verdict. */}
          {x.cycle && x.status !== 'run' && x.status !== 'wait' && !isOpen && cycleSummary(x) && (
            <Box paddingLeft={3}>{loopSummary(x, cycleSummary(x) ?? '')}</Box>
          )}
          {!isOpen && closedUnanswered(x).length > 0 && (
            <Box flexDirection="column" paddingLeft={3}>
              {closedLines(x)}
            </Box>
          )}
          {isOpen && (
            <Box paddingLeft={isDesktop ? 2.6 : 2} paddingRight={isDesktop ? ASK_W : 0} paddingTop={0.2} paddingBottom={0.5}>
              {drawer(details(tk, x), frameColor)}
            </Box>
          )}
          {explainLines(rk, x.name, x.explain)}
        </Box>
      )
    }

    /**
     * On a card not open: its requests closed with it while no answer of yours was recorded, each in orange as the log
     * says it, so the warning stays in sight; an open card lists them under «questions with no answer recorded».
     */
    const closedLines = (s: Stage) =>
      closedUnanswered(s).map(it => (
        <Text size="caption" color={ORANGE} {...cut(2)}>
          {closedNeedText(it, false)}
        </Text>
      ))

    /** A loop that is over in a line, «3 rounds · last: PASS»: grey, orange when it was closed on a round that did not pass. */
    const loopSummary = (s: Stage, text: string) =>
      isClosedOnFail(s) ? (
        <Text size="caption" color={ORANGE}>
          {text}
        </Text>
      ) : (
        <Text size="caption" dimColor>
          {text}
        </Text>
      )

    const stageCard = (tk: Task, s: Stage) => {
      const rk = `s:${tk.id}:${s.id}`
      const shown = shownOf(tk, s)
      // A stage at work or waiting, itself or through a substage: shown under «now».
      const isCurrent = shown === 'run' || shown === 'wait'
      const canOpen = hasDetails(tk, s, cols)
      const isOpen = canOpen && has(`card:${rk}`)
      const subs = tk.stages.filter(x => x.parent === s.id)
      const look = LOOK[shown]
      const arrowColor = shown === 'ahead' || shown === 'skipped' ? LINE : look.border.slice(0, 7)
      const body = []
      // Inside a live stage, three or more finished substages fold into one row of small signs; a review loop never does.
      const doneSubs = doneSubsOf(tk, s)
      const subsKey = `subs:${rk}`
      const isSubsFolded = isCurrent && doneSubs.length >= SUBS_FOLD_MIN && !has(subsKey)
      const subsBox = (
        <Box flexDirection="column" gap={0.1}>
          {isCurrent && doneSubs.length >= SUBS_FOLD_MIN && (
            <Button
              key={kb(`subs:${rk}`)}
              plain
              label={i18n.t('subs.doneLabel', { n: doneSubs.length })}
              onPress={hit(`subs:${rk}`, () => toggle(subsKey, doneSubs.map(x => `sub:s:${tk.id}:${x.id}`)))}
            >
              <Box
                flexDirection="row"
                gap={1}
                alignItems="center"
                paddingLeft={0.6}
                paddingRight={isDesktop ? ASK_W + 0.6 : 0.6}
                paddingY={isDesktop ? 0.25 : 0}
              >
                {node('done', false, false)}
                <Text>{i18n.tn('subs.done', doneSubs.length)}</Text>
                {Pic && (
                  <Box flexGrow={1} flexShrink={1} minWidth={0}>
                    <Pic source={stripSvg(doneSubs)} alt="" width={stripWidth(doneSubs)} height={13} />
                  </Box>
                )}
                {chevron(!isSubsFolded, LINE)}
              </Box>
            </Button>
          )}
          {isCurrent && doneSubs.length >= SUBS_FOLD_MIN
            ? [
                ...(isSubsFolded
                  ? []
                  : [
                      <Box paddingLeft={isDesktop ? 2.6 : 2} paddingRight={isDesktop ? ASK_W : 0} paddingBottom={0.3}>
                        {drawer(
                          doneSubs.map(x => subRow(tk, x)),
                          GREEN,
                        )}
                      </Box>,
                    ]),
                ...subs.filter(x => !doneSubs.includes(x)).map(x => subRow(tk, x)),
              ]
            : subs.map(x => subRow(tk, x))}
        </Box>
      )
      // A loop at work says how it goes first, then its details: as a loop substage does.
      if (isCurrent && s.cycle) {
        body.push(<Text size="caption">↻ {cycleCaption(s, isFixing(tk))}</Text>)
      }
      if (!isOpen && !isCurrent) {
        // A finished stage shows its gist without opening, first, as the open card does; a skipped one, its reason. By
        // its own status: a substage skipped or missed does not hide it.
        if ((s.status === 'done' || s.status === 'skipped') && s.note) {
          body.push(
            <Text size="caption" dimColor {...cut(1)}>
              {linked(s.note)}
            </Text>,
          )
        }
        // A loop that is over keeps its rounds in sight: how many, and the last verdict, in orange when it did not pass.
        const summary = s.cycle ? cycleSummary(s) : undefined
        if (summary) body.push(loopSummary(s, summary))
      }
      if (!isOpen) body.push(...closedLines(s))
      if (isOpen) {
        body.push(drawer([...details(tk, s), ...(subs.length && !isCurrent ? [subsBox] : [])], arrowColor))
      }
      if (subs.length && isCurrent) body.push(subsBox)
      // A closed past card still shows a substage that was missed or holds a request closed with no answer recorded
      // (the warning stays in sight), and a substage that is a review loop with its rounds (a loop never folds); the
      // rest stays folded.
      if (!isCurrent && !isOpen) {
        body.push(
          ...subs
            .filter(x => x.status === 'missed' || (x.cycle?.rounds.length ?? 0) > 0 || closedUnanswered(x).length > 0)
            .map(x => subRow(tk, x)),
        )
      }
      body.push(...explainLines(rk, s.name, s.explain))
      const isTarget = isJump(rk)
      const titleRow = (
        <Box
          flexDirection="row"
          gap={1}
          alignItems="center"
          paddingX={1}
          paddingY={isDesktop ? 0.45 : 0}
          paddingRight={isDesktop ? 0.4 : 1}
          backgroundColor={isDesktop && isTarget ? JUMP_BG : undefined}
        >
          {newMark(s)}
          <Box flexGrow={1} flexShrink={1} minWidth={12}>
            <Text
              weight={isCurrent ? 'bold' : 'semibold'}
              color={s.status === 'missed' ? ORANGE : undefined}
              dimColor={!!look.isDim}
              {...cut()}
            >
              {s.name}
            </Text>
          </Box>
          {decisionDots(s)}
          {marks(tk, s)}
          {canOpen && chevron(isOpen, arrowColor)}
        </Box>
      )
      return (
        <Box
          key={rk}
          flexDirection="column"
          borderStyle="round"
          borderColor={look.border}
          backgroundColor={isDesktop ? look.bg : undefined}
          hover={canOpen ? { borderColor: arrowColor } : undefined}
        >
          {withAsk(
            rk,
            canOpen ? (
              <Button key={kb(`open:${rk}`)} plain label={s.name} onPress={hit(`open:${rk}`, () => toggle(`card:${rk}`, insideOf(tk, s)))}>
                {titleRow}
              </Button>
            ) : isTarget ? (
              jumpButton(rk, s.name, titleRow)
            ) : (
              titleRow
            ),
          )}
          {body.length > 0 && (
            <Box flexDirection="column" gap={0.6} paddingX={1} paddingBottom={isDesktop ? 0.6 : 0}>
              {body}
            </Box>
          )}
        </Box>
      )
    }

    // ── The line of stages ─────────────────────────────────────────────────

    type RailRow = {
      key: string
      status?: StageStatus
      isCycle?: boolean
      isOutline?: boolean
      isPulse?: boolean
      el: RenderChildren
      gap?: number
    }

    const railRows = (tk: Task): RailRow[] => {
      const top = tk.stages.filter(s => !s.parent)
      const st = (s: Stage) => shownOf(tk, s)
      const past = top.filter(s => st(s) === 'done' || st(s) === 'skipped' || st(s) === 'missed')
      const current = top.filter(s => st(s) === 'run' || st(s) === 'wait')
      const ahead = top.filter(s => st(s) === 'ahead')
      // A stage breathes while work goes on in it or in its substages, unless a new request wants your eye.
      const pulse = (s: Stage) =>
        !hasNewNeed && (isWorking(tk, s) || tk.stages.some(c => c.parent === s.id && isWorking(tk, c)))
      const row = (s: Stage): RailRow => ({
        key: s.id,
        status: st(s),
        isCycle: !!s.cycle,
        isOutline: isClosedByMap(s),
        isPulse: pulse(s),
        el: stageCard(tk, s),
      })
      const rows: RailRow[] = []
      const section = (key: string, text: string, color: string, n: number, extra?: RenderChildren) =>
        rows.push({
          key,
          gap: 0.35,
          el: (
            <Box flexDirection="row" gap={1} alignItems="center" paddingTop={isDesktop ? (rows.length ? 1.1 : 0.2) : 0}>
              {sectionLabel(text, color)}
              {extra}
            </Box>
          ),
        })
      if (past.length) {
        const doneKey = `done:${tk.id}`
        const quiet = past.filter(x => isQuiet(tk, x, isNewTo))
        const canFold = quiet.length >= FOLD_MIN
        const isFolded = canFold && !has(doneKey)
        section('sec-done', i18n.t('section.done'), GREEN, past.length)
        if (canFold) {
          // The strip shows the folded stages only: a loop or a stage with something to tell is drawn below it.
          const strip = quiet.slice(-STRIP_MAX)
          const hidden = quiet.length - strip.length
          rows.push({
            key: 'fold',
            status: 'done',
            el: (
              <Box
                key={`fold-card:${tk.id}`}
                flexDirection="column"
                borderStyle="round"
                borderColor="promptBorder"
                hover={{ borderColor: GREEN }}
              >
                <Button
                  key={kb(`fold:${tk.id}`)}
                  plain
                  label={i18n.t('fold.label')}
                  onPress={hit(`fold:${tk.id}`, () =>
                    toggle(
                      doneKey,
                      quiet.flatMap(x => [`card:s:${tk.id}:${x.id}`, ...insideOf(tk, x)]),
                    ),
                  )}
                >
                  <Box flexDirection="row" gap={1} alignItems="center" paddingX={1} paddingY={isDesktop ? 0.45 : 0}>
                    {/* The label names the group open or folded, as the row of done substages: only the arrow turns. */}
                    <Text weight="semibold">{i18n.tn('fold.stagesDone', quiet.length)}</Text>
                    {Pic ? (
                      <Box flexDirection="row" gap={0.6} alignItems="center" flexGrow={1} flexShrink={1} minWidth={0}>
                        {hidden > 0 && (
                          <Text size="caption" dimColor>
                            +{hidden}
                          </Text>
                        )}
                        <Pic
                          source={stripSvg(strip)}
                          alt={i18n.t('fold.alt', { n: quiet.length })}
                          width={stripWidth(strip)}
                          height={13}
                        />
                      </Box>
                    ) : (
                      <Box flexGrow={1} />
                    )}
                    {chevron(!isFolded, LINE)}
                  </Box>
                </Button>
              </Box>
            ),
          })
        }
        for (const s of past) {
          if (isFolded && isQuiet(tk, s, isNewTo)) continue
          rows.push(row(s))
        }
      }
      if (current.length) {
        section('sec-now', i18n.t('section.now'), RUN_HEX, current.length)
        for (const s of current) rows.push(row(s))
      }
      if (ahead.length) {
        section('sec-ahead', i18n.t('section.ahead'), LINE, ahead.length)
        const aheadKey = `ahead:${tk.id}`
        const isCut = ahead.length > AHEAD_SHOWN + 1 && !has(aheadKey)
        for (const s of isCut ? ahead.slice(0, AHEAD_SHOWN) : ahead) rows.push(row(s))
        if (ahead.length > AHEAD_SHOWN + 1) {
          const more = ahead.length - AHEAD_SHOWN
          rows.push({
            key: 'ahead-more',
            gap: 0.3,
            el: (
              <Button
                key={kb(aheadKey)}
                plain
                dimColor
                label={isCut ? i18n.tn('ahead.more', more) : i18n.t('ahead.collapse')}
                onPress={hit(aheadKey, () => toggle(aheadKey))}
              >
                <Box flexDirection="row" gap={1} alignItems="center" paddingX={1}>
                  <Text dimColor>
                    {isCut ? i18n.tn('ahead.more', more) : i18n.t('ahead.collapse')}
                  </Text>
                  {chevron(!isCut, LINE, true)}
                </Box>
              </Button>
            ),
          })
        }
      }
      return rows
    }

    const incoming = (s: StageStatus): string => (s === 'ahead' ? LINE_SOFT : s === 'missed' ? ORANGE : LINE)

    const rail = (rows: RailRow[]) => {
      const nodeAt = rows.map(r => !!r.status)
      const firstNode = nodeAt.indexOf(true)
      const lastNode = nodeAt.lastIndexOf(true)
      const nextColor = (i: number): string => {
        const nx = rows.slice(i).find(r => r.status)
        return nx?.status ? incoming(nx.status) : LINE_SOFT
      }
      return rows.map((r, i) => {
        const isBetween = i > firstNode && i < lastNode
        const up = r.status && i > firstNode ? incoming(r.status) : undefined
        const down = r.status && i < lastNode ? (r.status === 'missed' ? ORANGE : nextColor(i + 1)) : undefined
        return (
          <Box key={`row:${r.key}`} flexDirection="row" alignItems="stretch">
            {isDesktop ? (
              <Box width={RAIL_W} flexShrink={0} flexDirection="column" alignItems="center">
                {r.status ? (
                  [
                    <Box width={LINE_W} height={NODE_TOP} backgroundColor={up ?? 'transparent'} />,
                    node(r.status, !!r.isCycle, true, !!r.isOutline, !!r.isPulse),
                    <Box width={LINE_W} flexGrow={1} backgroundColor={down ?? 'transparent'} />,
                  ]
                ) : (
                  <Box width={LINE_W} flexGrow={1} backgroundColor={isBetween ? nextColor(i) : 'transparent'} />
                )}
              </Box>
            ) : (
              <Box width={2} flexShrink={0}>
                {r.status ? node(r.status, !!r.isCycle, true, !!r.isOutline) : <Text> </Text>}
              </Box>
            )}
            <Box
              flexDirection="column"
              flexGrow={1}
              flexShrink={1}
              minWidth={0}
              paddingBottom={isDesktop ? (r.gap ?? 0.7) : 0}
            >
              {r.el}
            </Box>
          </Box>
        )
      })
    }

    // ── What waits for the user, in every task ─────────────────────────────

    type NeedRow = {
      key: string
      text: string
      since: number
      /** The stage, grey after the action; another task's title before it. */
      where?: string
      taskId?: string
      /** The stage a press takes you to, and the row there: the request's own line on its card, or the stage. */
      stage?: Stage
      target?: string
      isForm?: boolean
      /** The row «?» names for the agent, and its answer: a form or a permission in the chat has none. */
      row?: string
      explain?: string
    }

    const needRows: NeedRow[] = allNeeds.map(n => {
      const tk = n.taskId ? b.tasks.find(x => x.id === n.taskId) : undefined
      return {
        key: n.key,
        text: n.kind === 'form' ? i18n.t('need.form', { text: n.text }) : n.text,
        since: n.since,
        where: n.stage ? (tk && tk !== task ? `${tk.title} · ${n.stage.name}` : n.stage.name) : undefined,
        taskId: n.taskId,
        stage: tk ? n.stage : undefined,
        target: n.row && !n.row.startsWith('s:') ? n.row : undefined,
        isForm: n.kind === 'form',
        row: n.row,
        explain: n.explain,
      }
    })

    /** Shows a task in the panel; the one the agent works on is the default view. */
    const viewTask = (id?: string) => update($, ui, y => ({ ...y, viewId: id && id !== agentTask?.id ? id : undefined }))

    /**
     * What opens a stage's card and the way to it: the fold of done stages or of done substages it sits in, the stage
     * beyond the first ones ahead, the parent's card where a finished parent holds its substages.
     */
    const pathTo = (tk: Task, s: Stage): string[] => {
      const keys: string[] = []
      const parent = s.parent ? tk.stages.find(x => x.id === s.parent) : undefined
      const top = parent ?? s
      const st = (x: Stage) => shownOf(tk, x)
      const tops = tk.stages.filter(x => !x.parent)
      const past = tops.filter(x => ['done', 'skipped', 'missed'].includes(st(x)))
      // Another task is drawn after the switch, «new» counted for it: the fold opens whenever its stage may be in it.
      const isNew = tk === task ? isNewTo : () => false
      if (past.includes(top) && (tk !== task || (past.filter(x => isQuiet(tk, x, isNew)).length >= FOLD_MIN && isQuiet(tk, top, isNew)))) {
        keys.push(`done:${tk.id}`)
      }
      const ahead = tops.filter(x => st(x) === 'ahead')
      if (ahead.length > AHEAD_SHOWN + 1 && ahead.indexOf(top) >= AHEAD_SHOWN) keys.push(`ahead:${tk.id}`)
      if (parent) {
        const isLiveParent = st(parent) === 'run' || st(parent) === 'wait'
        const done = doneSubsOf(tk, parent)
        if (!isLiveParent) keys.push(`card:s:${tk.id}:${parent.id}`)
        else if (done.length >= SUBS_FOLD_MIN && done.includes(s)) keys.push(`subs:s:${tk.id}:${parent.id}`)
        if (hasDetails(tk, s, cols)) keys.push(`sub:s:${tk.id}:${s.id}`)
      } else if (hasDetails(tk, s, cols)) {
        keys.push(`card:s:${tk.id}:${s.id}`)
      }
      return keys
    }

    // A row with «→» takes you to a stage, or to a line on its card (`item`): it opens the way there, never closes
    // anything, marks the row, and brings it into the window. The pane jumps there (it cannot be slowed down: the
    // desktop pane tells the mod nothing of its own moves), and on desktop it finds a row by a Button drawn in it, not
    // by its Box: the row's own, else the nearest one around it.
    const jumpTo = async (tk: Task, s: Stage, item?: string) => {
      const keys = pathTo(tk, s)
      const rk = `s:${tk.id}:${s.id}`
      let isUnfolding = false
      await update($, ui, y => {
        isUnfolding = keys.some(k => !y.expanded.includes(k))
        return { ...y, expanded: [...y.expanded.filter(k => !keys.includes(k)), ...keys], jump: item ?? rk }
      })
      const parent = s.parent ? tk.stages.find(x => x.id === s.parent) : undefined
      const chain = [
        ...(item ? [`at:${item}`] : []),
        hasDetails(tk, s, cols) ? `open:${rk}` : `at:${rk}`,
        ...(parent ? [`open:s:${tk.id}:${parent.id}`, `subs:s:${tk.id}:${parent.id}`] : []),
        `fold:${tk.id}`,
      ]
      const scrollChain = async () => {
        for (const key of chain) {
          const r = await $.ui
            .scroll({ to: { key: kb(key) }, in: PANE, block: item ? 'center' : 'start' })
            .catch((err: unknown) => ({ deny: String(err) }))
          if (!r.deny) break
        }
      }
      await moveOnPress(scrollChain)
      // What the jump unfolds is drawn on the redraw after this press, which may come after the scroll above: that one
      // then lands on a row further out (the group or the card still closed) or finds no row at all. Once more, a
      // moment later, the target is drawn and the scroll lands on it.
      if (isUnfolding) rescroll = $.clock.after(RESCROLL_MS, () => void scrollChain().catch(() => undefined))
    }

    const goTo = async (x: NeedRow) => {
      // A request you opened is seen: it stops pulsing.
      await update($, live, y =>
        (y.seenNeeds ?? []).includes(x.key) ? y : { ...y, seenNeeds: [...(y.seenNeeds ?? []), x.key].slice(-100) },
      )
      if (x.taskId && x.taskId !== task?.id) await viewTask(x.taskId)
      const tk = b.tasks.find(y => y.id === x.taskId)
      if (!tk || !x.stage) return
      await jumpTo(tk, x.stage, x.target)
    }


    // ── The task's head ────────────────────────────────────────────────────

    /**
     * The key of one of the head's sections, each opened by its own toggle: your decisions (`decu`), the agent's
     * (`deca`), those an older map stored with no author (`decn`), risks, research.
     */
    const secKey = (tk: Task, sec: string) => `hs:${tk.id}:${sec}`
    /** The decision lists' sections, by whose decisions each lists. */
    const DEC_SECTIONS: Record<string, Author> = { decu: 'user', deca: 'agent', decn: 'none' }
    /** The toggles inside a decision list: the agent's older decisions, and each list's replaced ones. */
    const decInside = (tk: Task, sec: string): string[] => {
      const a = DEC_SECTIONS[sec]
      return !a ? [] : [...(a === 'agent' ? [`jr:${tk.id}`] : []), `jrx:${tk.id}:${a}`]
    }
    /** What another section of the head holds open: one closes as another opens. */
    const isOtherSection = (tk: Task, k: string, sec: string): boolean =>
      k !== secKey(tk, sec) &&
      (k.startsWith(secKey(tk, '')) || Object.keys(DEC_SECTIONS).some(x => x !== sec && decInside(tk, x).includes(k)))
    /** A section's toggle: open, it closes; closed, it opens and the one open before closes, like an accordion. */
    const toggleSection = (tk: Task, sec: string) =>
      update($, ui, y => {
        const k = secKey(tk, sec)
        const inside = decInside(tk, sec)
        if (y.expanded.includes(k)) return { ...y, expanded: y.expanded.filter(x => x !== k && !inside.includes(x)), jump: undefined }
        return { ...y, expanded: [...y.expanded.filter(x => !isOtherSection(tk, x, sec)), k], jump: undefined }
      })

    /**
     * One line of a list of decisions in the head: ✦ for one of the agent's new since you left, the time it was recorded, the
     * decision, its stage in grey, why; a replaced one dimmed with when and by what, a challenged one marked. A press takes you to the decision on its stage's card (→), where its options and what was turned
     * down are.
     */
    const journalRow = (tk: Task) => (x: JournalEntry) => {
      const rk = itemKey(tk.id, x.stage.id, x.item, x.stage.items.indexOf(x.item))
      const at = `log:${rk}`
      const row = (
        <Box flexDirection="row" gap={0.8} paddingX={rowPad}>
          {isFresh(x) && <Text color={RUN_HEX}>{NEW_SIGN}</Text>}
          {decisionSign(x.item)}
          <Box flexGrow={1} flexShrink={1} minWidth={0}>
            <Text dimColor={!!x.item.replacedBy}>
              {decisionTime(x.item)}
              {hosted(x.item.text, apartOf(tk, x.item))}
              <Text dimColor>{` · ${x.stage.name}`}</Text>
              {whyShown(x.item) && <Text dimColor>{` ${hosted(i18n.t('decision.why', { why: whyShown(x.item) ?? '' }))}`}</Text>}
              {x.item.userNote && <Text dimColor>{` · ${hosted(i18n.t('decision.userNote', { note: x.item.userNote }))}`}</Text>}
              {decisionMark(tk, x.item, true)}
            </Text>
          </Box>
          <Text dimColor>→</Text>
        </Box>
      )
      return (
        <Box key={at} flexDirection="column" gap={0.3}>
          {withAsk(
            rk,
            <Button key={kb(`dlog:${rk}`)} plain label={hosted(x.item.text, apartOf(tk, x.item))} onPress={hit(`dlog:${rk}`, () => void jumpTo(tk, x.stage, rk))}>
              {row}
            </Button>,
            false,
            at,
          )}
          {explainLines(rk, decisionFlat(x.item), x.item.explain, at)}
        </Box>
      )
    }

    /** A decision in force recorded while you were away. */
    const isFresh = (x: JournalEntry): boolean => x.isNew && !x.item.replacedBy

    /**
     * One author's decisions in the head, newest first, as a stage's card has them: yours, all of them; the agent's own
     * down to the oldest one new while you were away or challenged by a review, the older ones behind «N earlier» (all
     * of them when none is), all of them in their order once unfolded; those with no author. The toggle above names
     * whose they are: the list has no label of its own.
     */
    const journalView = (tk: Task, a: Author) => {
      const list = journal(tk, tk === task ? awayFrom : undefined)[a]
      // Folded, the newest down to the oldest one new or challenged: only what is older waits behind «N earlier».
      const cut = a === 'agent' ? list.reduce((n, x, at) => (x.isNew || isChallenged(x.item) ? at : n), -1) : -1
      const older = list.slice(cut + 1)
      const canFold = cut >= 0 && older.length > 0
      const k = `jr:${tk.id}`
      const gone = replacedOf(tk).filter(x => authorOf(x.item) === a)
      const kx = `jrx:${tk.id}:${a}`
      // Each new row has its ✦, as a changed stage has: what to look at after a return stands out.
      const shown = canFold && !has(k) ? list.slice(0, cut + 1) : list
      const row = journalRow(tk)
      const out = []
      const top = () => (isDesktop && out.length ? 0.7 : 0)
      if (list.length) {
        // New ones, and those a review challenged: never folded away.
        out.push(
          <Box flexDirection="column" gap={0.3}>
            {shown.map(row)}
            {canFold && (
              <Button
                key={kb(k)}
                plain
                label={`${has(k) ? i18n.t('fold.collapse') : i18n.tn('journal.earlier', older.length)} ${listSign(has(k))}`}
                onPress={hit(k, () => toggle(k))}
              >
                <Box paddingX={rowPad}>
                  <Text dimColor>{`${has(k) ? i18n.t('fold.collapse') : i18n.tn('journal.earlier', older.length)} ${listSign(has(k))}`}</Text>
                </Box>
              </Button>
            )}
          </Box>,
        )
      }
      // This author's decisions no longer in force wait at the end, behind a toggle of their own.
      if (gone.length) {
        out.push(
          <Box flexDirection="column" gap={0.3} paddingTop={top()}>
            <Button
              key={kb(kx)}
              plain
              dimColor
              label={`${i18n.t('journal.replaced', { n: gone.length })} ${sectionSign(has(kx))}`}
              onPress={hit(kx, () => toggle(kx))}
            />
            {has(kx) && gone.map(row)}
          </Box>,
        )
      }
      return out
    }

    /** The task's documents on one line: «Brief ✓ review PASS · Prototype — in progress · Spec — not yet». */
    const docsLine = (tk: Task) => {
      const parts: RenderChildren[] = []
      for (const d of tk.docs ?? []) {
        if (parts.length) parts.push(<Text dimColor>{' · '}</Text>)
        parts.push(linkOr(d.name, d.url))
        parts.push(
          d.status === 'done' ? (
            <Text color={GREEN}>{' ✓'}</Text>
          ) : (
            <Text dimColor>{` — ${i18n.t(d.status === 'run' ? 'doc.run' : 'doc.ahead')}`}</Text>
          ),
        )
        if (d.verdict) parts.push(<Text dimColor>{`${d.status === 'done' ? ' ' : i18n.t('common.comma')}${i18n.t('doc.review', { verdict: d.verdict })}`}</Text>)
      }
      return <Text size="caption">{parts}</Text>
    }

    /** The same line as «?» sends it: plain words. */
    const docsText = (tk: Task): string =>
      (tk.docs ?? [])
        .map(
          d =>
            `${d.name}${d.status === 'done' ? ' ✓' : ` — ${i18n.t(d.status === 'run' ? 'doc.run' : 'doc.ahead')}`}${d.verdict ? `${d.status === 'done' ? ' ' : i18n.t('common.comma')}${i18n.t('doc.review', { verdict: d.verdict })}` : ''}`,
        )
        .join(' · ')

    /** An open section of the head: a thin line in its color at its left, no frame (a frame costs rows on desktop). */
    const sectionBody = (children: RenderChildren, accent: string) =>
      isDesktop ? (
        <Box flexDirection="row" gap={1}>
          <Box width={LINE_W} flexShrink={0} backgroundColor={`${accent}80`} />
          <Box flexDirection="column" gap={0.5} flexGrow={1} flexShrink={1} minWidth={0}>
            {children}
          </Box>
        </Box>
      ) : (
        <Box flexDirection="column" paddingLeft={2}>
          {children}
        </Box>
      )

    /**
     * The task's head: the title and its goal under it in grey, the progress bar and how far along, what the agent does
     * or does next, what the task is (the summary), your next decision and the documents, then a toggle for each
     * section that has something in it (decisions, risks, known approaches). One section opens at a time, under the
     * toggles; the decisions, yours too, show only there.
     */
    const head = (tk: Task) => {
      const rk = `t:${tk.id}`
      /** The task is past what the session stores even cut short: the panel shows it as it was when that happened. */
      const isFullTask = !!l.fullTasks?.includes(tk.id)
      // How far along, the stages the map closed by itself apart from those done: as the bar draws them.
      const progress = progressOf(tk).text
      const byAuthor = decisionCounts(tk)
      const hasResearch = !!tk.research || linkable(tk.researchUrl)
      // An agent that stopped: the orange block above says so, when and what to do; the head says only what is next.
      const turn = ((x = agentLine(tk)) => (x?.isHalt ? undefined : x))()
      const nextNow = freshNext(tk)
      const stop = nextStop(tk)
      const sections: { id: string; label: string; color?: string; alarm?: string; body: () => RenderChildren }[] = []
      // Your decisions and the agent's, each a list of its own behind its toggle; those an older map stored with no
      // author a third. One whose every decision was replaced still lists them: the count says how many. Decisions a
      // review challenged and nothing has settled add an orange part: what needs your eye shows before the list opens.
      const gone = replacedOf(tk)
      const fresh = journal(tk, tk === task ? awayFrom : undefined).agent.filter(isFresh).length
      for (const [id, a] of Object.entries(DEC_SECTIONS)) {
        const n = byAuthor[a]
        const replaced = gone.filter(x => authorOf(x.item) === a).length
        if (!n && !replaced) continue
        const count = n ? String(n) : i18n.t('decisions.replaced', { n: replaced })
        const label = i18n.t(a === 'user' ? 'head.decisionsYours' : a === 'agent' ? 'head.decisionsAgent' : 'head.decisionsNone', { n: count })
        const challenged = challengedCount(tk, a)
        sections.push({
          id,
          label: a === 'agent' && fresh ? `${label} · ${i18n.tn('head.decisionsNew', fresh)}` : label,
          color: a === 'none' ? LINE : VIOLET,
          alarm: challenged ? i18n.t('decisions.challengedShort', { n: challenged }) : undefined,
          body: () => journalView(tk, a),
        })
      }
      /**
       * A row of the head with its «?», and the agent's answer to it right under it: on «your next decision», only an
       * answer about the stop shown now.
       */
      const askRow = (row: HeadRow, main: RenderChildren, rowText: string, isAskAtTop = true) => (
        <Box key={`${rk}:${row}`} flexDirection="column" gap={0.2}>
          {withAsk(`${rk}:${row}`, main, isAskAtTop)}
          {explainLines(`${rk}:${row}`, rowText, row !== 'stop' || tk.explainStop === stop?.id ? tk.explains?.[row] : undefined)}
        </Box>
      )
      if (tk.risks) {
        const risks = tk.risks
        sections.push({
          id: 'risks',
          label: i18n.t('head.risks'),
          body: () =>
            // The toggle above names the section: its text alone here.
            askRow('risks', <Text>{linked(risks)}</Text>, risks),
        })
      }
      if (hasResearch) {
        sections.push({
          id: 'research',
          label: i18n.t('head.research'),
          body: () =>
            askRow(
              'research',
              <Text>
                {linked(tk.research ?? '')}
                {linkable(tk.researchUrl) && tk.research ? ' · ' : ''}
                {linkable(tk.researchUrl) ? <Link href={hrefOf(tk.researchUrl)} label={i18n.t('head.researchLink')} /> : ''}
              </Text>,
              tk.research ?? tk.researchUrl ?? '',
            ),
        })
      }
      // The summary shows whole unless it surely runs past three lines: then three lines and a toggle of its own, and
      // nothing else unfolds it. The panel cannot see where the text wraps; it guesses from the length against the
      // pane's width, and the desktop's letters, narrower than the columns it counts, fit more. So it cuts only a text a
      // line longer than three by that guess: a cut text always has its toggle, and one that would unfold nothing is
      // left only for a font that fits over a third more letters to a line than the columns counted.
      const sumKey = `sum:${tk.id}`
      const perLine = cols > 20 ? cols - 8 : 48
      const isLong = !!tk.summary && widthOf(tk.summary) > perLine * 4
      const isSummaryWhole = has(sumKey)
      const chips = [
        <Text size="caption" dimColor>
          {progress}
        </Text>,
      ]
      const titleLine = (
        <Box
          flexDirection="row"
          gap={1}
          alignItems="center"
          paddingLeft={1.2}
          paddingRight={isDesktop ? 0.4 : 1}
          paddingY={isDesktop ? 0.4 : 0}
        >
          <Box flexGrow={1} flexShrink={1} minWidth={0}>
            <Text size="heading" weight="bold">
              {tk.title}
            </Text>
          </Box>
        </Box>
      )
      // The head, the picture first: the bar and how far along, what the agent does or does next, what the task is, your
      // next decision and the documents, then a toggle for each section. A toggle changes nothing above its row; the one
      // section open shows under it.
      const headRow = (
        <Box flexDirection="column" gap={0.6} paddingX={1.2} paddingBottom={isDesktop ? 0.7 : 0}>
          {Pic && (
            <Box overflow="hidden">
              <Pic source={progressSvg(tk, barWidth)} alt={progress} width={barWidth} height={BAR_H} />
            </Box>
          )}
          <Box flexDirection="row" gap={0.8} alignItems="center" flexWrap="wrap">
            {chips}
          </Box>
          {/* The work itself, right under the bar: what the agent does now («Agent working: …»), or what comes next. */}
          {(turn || nextNow) && (
            <Box flexDirection="column" gap={0.2}>
              {turn &&
                (() => {
                  const line = (
                    <Text {...cut(2)}>
                      <Text weight="bold" color={isDesktop ? turn.color : undefined}>
                        {turn.text ? i18n.t('common.label', { label: turn.head }) : turn.head}
                      </Text>
                      {turn.text ? linked(turn.text) : ''}
                    </Text>
                  )
                  // The next step said after «Agent working:» keeps its «?», as its own line has it.
                  return turn.isNext && nextNow
                    ? askRow('next', line, `${i18n.t('common.label', { label: turn.head })}${nextNow}`, false)
                    : line
                })()}
              {/* While the agent works its next step is said after «Agent working:», or nowhere when it no longer holds;
                  else it has its own line, as plain as that one: the work goes on there. */}
              {nextNow &&
                !turn?.isNext &&
                (() => {
                  const [label = '', rest = ''] = i18n.t('head.next', { text: '\u0000' }).split('\u0000')
                  return askRow(
                    'next',
                    <Text {...cut(2)}>
                      <Text weight="bold">{label}</Text>
                      {linked(nextNow)}
                      {rest}
                    </Text>,
                    i18n.t('head.next', { text: nextNow }),
                    false,
                  )
                })()}
            </Box>
          )}
          {/* What the task is and the way recommended, for someone back after hours, and when the agent wrote it. */}
          {tk.summary && (
            <Box key={`${rk}:sum`} flexDirection="column" gap={0.2}>
              {withAsk(`${rk}:sum`, <Text {...(isLong && !isSummaryWhole ? cut(3) : {})}>{linked(tk.summary)}</Text>, true)}
              {(isLong || isShownTime(tk.summaryAt)) && (
                <Box flexDirection="row" gap={1.2} alignItems="center" flexWrap="wrap">
                  {isLong && (
                    <Button
                      key={kb(sumKey)}
                      plain
                      dimColor
                      label={`${has(sumKey) ? i18n.t('fold.collapse') : i18n.t('head.summaryMore')} ${listSign(has(sumKey))}`}
                      onPress={hit(sumKey, () => toggle(sumKey))}
                    />
                  )}
                  {isShownTime(tk.summaryAt) && (
                    <Text size="caption" dimColor>
                      {i18n.t('head.summaryAt', { time: clockOf(tk.summaryAt, nowMs) })}
                    </Text>
                  )}
                </Box>
              )}
              {explainLines(`${rk}:sum`, tk.summary, tk.explains?.sum)}
            </Box>
          )}
          {(stop || (tk.docs?.length ?? 0) > 0) && (
            <Box flexDirection="column" gap={0.2}>
              {/* Your next decision: grey, as the stop signs on the cards; amber is for a stage that waits now. */}
              {stop &&
                askRow(
                  'stop',
                  <Text size="caption" {...cut(1)}>
                    <Text color={LINE}>{'⏸ '}</Text>
                    <Text dimColor>{i18n.t('head.nextStop', { stage: quoted(stop.name) })}</Text>
                  </Text>,
                  i18n.t('head.nextStop', { stage: quoted(stop.name) }),
                  false,
                )}
              {(tk.docs?.length ?? 0) > 0 && askRow('docs', docsLine(tk), docsText(tk), false)}
            </Box>
          )}
          {sections.length > 0 && (
            <Box flexDirection="row" columnGap={2} rowGap={0.3} alignItems="center" flexWrap="wrap">
              {sections.map(x => {
                const k = secKey(tk, x.id)
                const sign = sectionSign(has(k))
                const text = `${x.label}${x.alarm ? ` · ${x.alarm}` : ''} ${sign}`
                return (
                  <Button key={kb(k)} plain label={text} onPress={hit(k, () => toggleSection(tk, x.id))}>
                    <Text weight="semibold">
                      <Text color={isDesktop ? x.color : undefined}>{x.label}</Text>
                      {x.alarm && <Text color={ORANGE}>{` · ${x.alarm}`}</Text>}
                      <Text color={isDesktop ? x.color : undefined}>{` ${sign}`}</Text>
                    </Text>
                  </Button>
                )
              })}
            </Box>
          )}
          {sections
            .filter(x => has(secKey(tk, x.id)))
            .slice(0, 1)
            .map(x => (
              <Box key={`sec:${secKey(tk, x.id)}`}>{sectionBody(x.body(), x.color ?? LINE)}</Box>
            ))}
        </Box>
      )
      return (
        <Box key={rk} flexDirection="column" borderStyle="round" borderColor="promptBorder">
          {/* The title has no «?»: an answer under it read as one about the goal below. */}
          <Box paddingTop={isDesktop ? 0.3 : 0}>{titleLine}</Box>
          {/* The goal, grey, right under the title: what the task is for, at a glance; where the result lies is the
              agent's, and the line of a finished task names it. */}
          {/* A task past what the session stores: orange, under the goal, while the panel shows it unchanged. */}
          {(tk.goal || isFullTask) && (
            <Box flexDirection="column" paddingX={1.2} paddingBottom={isDesktop ? 0.5 : 0} gap={0.3}>
              {tk.goal && askRow('goal', <Text dimColor>{linked(tk.goal)}</Text>, tk.goal)}
              {isFullTask && <Text color={ORANGE}>{i18n.t('head.full')}</Text>}
            </Box>
          )}
          {headRow}
        </Box>
      )
    }

    // ── While you were away ────────────────────────────────────────────────

    /**
     * The decisions «while you were away» counts, newest first, as rows that take you to each on its stage's card and mark
     * it there, as the decisions in the head's lists do: one that replaced another meanwhile says what it came instead of
     * (the new one, or the old one where none is on record, is where it takes you).
     */
    const decisionRows = (tk: Task, replaced: { old: CardItem; now?: CardItem; at: number }[]) => {
      const stageOf = (it: CardItem) => tk.stages.find(s => s.items.includes(it))
      const instead = new Set(replaced.flatMap(x => (x.now ? [x.now] : [])))
      const rows = [
        ...awayDecisions(tk, since, tk.backAt)
          .filter(x => !instead.has(x.item))
          .map(x => ({ at: x.item.at, item: x.item, stage: x.stage, text: hosted(x.item.text, apartOf(tk, x.item)), key: '' })),
        ...replaced.flatMap(x => {
          const item = x.now ?? x.old
          const stage = stageOf(item)
          // Each address as its site, in plain text; one of a site the other side links to at another page, with its
          // last segment.
          const text = hosted(i18n.t('away.changed', { new: x.now ? gist(x.now) : quoted('…'), old: gist(x.old) }), sameSiteAddresses(x.now?.text ?? '', x.old.text))
          return stage ? [{ at: x.at, item, stage, text, key: `away-chg:${x.old.ref ?? x.at}` }] : []
        }),
      ].sort((x, y) => y.at - x.at)
      return (
        <Box flexDirection="column" gap={0.2}>
          {rows.map(x => {
            const drk = itemKey(tk.id, x.stage.id, x.item, x.stage.items.indexOf(x.item))
            const k = x.key || `awayd:${drk}`
            return (
              <Button key={kb(k)} plain label={x.text} onPress={hit(k, () => void jumpTo(tk, x.stage, drk))}>
                <Box flexDirection="row" gap={0.8} paddingX={rowPad}>
                  {decisionSign(x.item)}
                  <Box flexGrow={1} flexShrink={1} minWidth={0}>
                    <Text {...cut(2)}>{x.text}</Text>
                  </Box>
                  <Text dimColor>→</Text>
                </Box>
              </Button>
            )
          })}
        </Box>
      )
    }

    /**
     * What happened while you were away, above the task's head: a title with «Mark as read», then one line that sums it
     * up, under it on a row of its own the toggle that unfolds the decisions made meanwhile, and last the toggle for the
     * events themselves, which unfold above it, so that its «Collapse» stands under what it folds; as {@link awayFacts}
     * tells them. Requests and waits are under «needed from you».
     */
    const awayBlock = (tk: Task) => {
      const rk = `t:${tk.id}:away`
      // How long you were away: up to your return once you are back (`backAt`), so the span stays as it was then and
      // two tasks you came back to with one message show the same one; up to now while you are still away.
      const awayTitle = i18n.t('away.title', { time: duration((tk.backAt !== undefined && tk.backAt > since ? tk.backAt : nowMs) - since) })
      const { facts, warns, decisions, replaced, marked, events, text: flat } = awayFacts(tk, since, changes, isFixing(tk))
      const nEvents = marked.length + events.length
      const evKey = `awayev:${tk.id}`
      const isEvOpen = has(evKey)
      const decKey = `awaydec:${tk.id}`
      const isDecOpen = has(decKey)
      // The words of `away.decisions` around its list, so the list's parts take their own colors.
      const [listBefore = '', listAfter = ''] = i18n.t('away.decisions', { list: '\u0000' }).split('\u0000')
      // The line that sums it up; under it, the toggles that unfold what it counts, each on a row of its own.
      const parts: RenderChildren[] = []
      const sep = () => parts.length > 0 && parts.push(<Text dimColor>·</Text>)
      if (facts.length) {
        parts.push(
          <Text>
            {facts.flatMap((f, i) => {
              const text = i ? f.text : capital(f.text)
              return [i ? ' · ' : '', f.isWarn ? <Text color={ORANGE}>{text}</Text> : text]
            })}
          </Text>,
        )
      }
      for (const w of warns) {
        sep()
        const [one, ...more] = w.needs ?? []
        if (!one) {
          parts.push(<Text color={ORANGE}>{w.text}</Text>)
          continue
        }
        // Requests closed with no answer recorded: a part that takes you to them, with «→». One, or several on one card,
        // goes to that card, to the first of their lines there; several on more cards, to the events below, where each
        // has its row, first of all.
        const k = 'away-closed'
        const isOneCard = more.every(x => x.stage.id === one.stage.id)
        const first = isOneCard ? [one, ...more].reduce((a, x) => (x.n < a.n ? x : a)) : one
        const go = () =>
          isOneCard
            ? jumpTo(tk, first.stage, itemKey(tk.id, first.stage.id, first.item, first.n))
            : update($, ui, y => ({ ...y, expanded: [...y.expanded.filter(x => x !== evKey), evKey], jump: undefined }))
        parts.push(
          <Button key={kb(k)} plain label={`${w.text} →`} onPress={hit(k, () => void go())}>
            <Text color={ORANGE}>{`${w.text} →`}</Text>
          </Button>,
        )
      }
      // A toggle under the line that unfolds the decisions it counts, each a row that takes you to it; a row of its own,
      // as the events' toggle has: its list opens under it, theirs above theirs.
      let decToggle: RenderChildren = false
      if (decisions) {
        const violet = isDesktop ? VIOLET : undefined
        const { plain, challenged } = decisions
        const sign = sectionSign(isDecOpen)
        decToggle = (
          <Button key={kb(decKey)} plain label={`${decisions.text} ${sign}`} onPress={hit(decKey, () => toggle(decKey))}>
            <Text weight="semibold">
              <Text color={violet}>{`${listBefore}${plain}${plain && challenged ? ' · ' : ''}`}</Text>
              {challenged && <Text color={ORANGE}>{challenged}</Text>}
              <Text color={violet}>{`${listAfter} ${sign}`}</Text>
            </Text>
          </Button>
        )
      }
      // The events' toggle ends the block: unfolded, the events come above it and it reads «Collapse». «N events» when
      // nothing else is told; else «N more events».
      let evToggle: RenderChildren = false
      if (nEvents) {
        const isAlone = !parts.length && !decisions
        evToggle = (
          <Button
            key={kb(evKey)}
            plain
            dimColor
            label={`${isEvOpen ? i18n.t('fold.collapse') : i18n.tn(isAlone ? 'away.eventsAll' : 'away.events', nEvents)} ${listSign(isEvOpen)}`}
            onPress={hit(evKey, () => toggle(evKey))}
          />
        )
      }
      const lineRow = parts.length > 0 && (
        <Box flexDirection="row" columnGap={0.8} rowGap={0.2} alignItems="center" flexWrap="wrap">
          {parts}
        </Box>
      )
      /** A toggle on its row, as wide as its label. */
      const toggleRow = (el: RenderChildren) => el && <Box flexDirection="row">{el}</Box>
      // The block's «?» sits at its first row, the line, else the decisions' toggle, else the events'; its answer right under it.
      const askAt = lineRow ? 'line' : decToggle ? 'dec' : evToggle ? 'ev' : undefined
      const asked = (el: RenderChildren) => (
        <Box key={rk} flexDirection="column" gap={0.3}>
          {withAsk(rk, el, true)}
          {explainLines(rk, flat || awayTitle, tk.explains?.away)}
        </Box>
      )
      return (
        <Box
          flexDirection="column"
          gap={0.4}
          borderStyle="round"
          borderColor={RUN_HEX}
          backgroundColor={isDesktop ? `${RUN_HEX}14` : undefined}
          paddingX={1.2}
          paddingY={isDesktop ? 0.6 : 0}
        >
          <Box flexDirection="row" gap={1} alignItems="center">
            <Box flexGrow={1} flexShrink={1} minWidth={0}>
              <Text weight="bold">{awayTitle}</Text>
            </Box>
            <Button key={kb('away-hide')} plain dimColor label={i18n.t('away.read')} onPress={hit('away-hide', () => void seeAll())} />
          </Box>
          <Box flexDirection="column" gap={0.3}>
            {askAt === 'line' ? asked(lineRow) : lineRow}
            {askAt === 'dec' ? asked(toggleRow(decToggle)) : toggleRow(decToggle)}
            {isDecOpen && decisionRows(tk, replaced)}
            {isEvOpen && (
              <Box flexDirection="column" gap={0.2}>
                {/* The requests still marked closed with no answer recorded first, whatever the limit: the part that counts them leads here. */}
                {[...marked, ...events.slice(0, EVENTS_SHOWN)].map((f, i) => {
                  const s = f.stage ? tk.stages.find(y => y.id === f.stage) : undefined
                  const k = `chg:${f.at}:${f.stage ?? ''}:${i}`
                  // A request closed with no answer recorded: the press lands on its own line on the card, while it is there.
                  const closed = closedNeedOf(tk, f)
                  const item = closed?.item.isClosedUnanswered ? itemKey(tk.id, closed.stage.id, closed.item, closed.n) : undefined
                  const line = (
                    <Box flexDirection="row" gap={0.8} paddingX={rowPad}>
                      <Box flexShrink={1} minWidth={0}>
                        <Text color={isWarnFeed(f, tk) ? ORANGE : undefined}>
                          {'• '}
                          {linkedOr(f.text, !!s)}
                        </Text>
                      </Box>
                      {s && <Text dimColor>→</Text>}
                    </Box>
                  )
                  return s ? (
                    <Button key={kb(k)} plain label={hosted(f.text)} onPress={hit(k, () => void jumpTo(tk, s, item))}>
                      {line}
                    </Button>
                  ) : (
                    line
                  )
                })}
                {events.length > EVENTS_SHOWN && (
                  // The rest are in the event log at the pane's end: a press opens it and goes there.
                  <Button
                    key={kb('away-more')}
                    plain
                    label={`${i18n.tn('away.more', events.length - EVENTS_SHOWN)} →`}
                    onPress={hit('away-more', () => void openFeed())}
                  >
                    <Box paddingX={rowPad}>
                      <Text dimColor>{`${i18n.tn('away.more', events.length - EVENTS_SHOWN)} →`}</Text>
                    </Box>
                  </Button>
                )}
              </Box>
            )}
            {askAt === 'ev' ? asked(toggleRow(evToggle)) : toggleRow(evToggle)}
            {!askAt && <Box key={rk}>{explainLines(rk, flat || awayTitle, tk.explains?.away)}</Box>}
          </Box>
        </Box>
      )
    }

    // ── The pane ───────────────────────────────────────────────────────────

    /**
     * A decision's entry in the log, which may hold a decision and the one it replaced: the addresses that share their site
     * with another page there, shown by their last segment (as {@link apartOf} shows them on the card).
     */
    const feedApart = (f: FeedItem): Set<string> | undefined => (f.kind === 'decision' ? sameSiteAddresses(f.text) : undefined)
    const others = b.tasks.filter(x => x !== task)
    const halt = task && task === agentTask ? stopped(task) : undefined
    const lastTurn = halt ? (task?.feed ?? []).filter(f => f.kind === 'turn').pop() : undefined
    const feedKey = `feed:${task?.id ?? ''}`
    /** The event log's older entries, behind «N earlier» at its end. */
    const feedMoreKey = `feedx:${task?.id ?? ''}`
    /** «Mark as read»: the task's file keeps it for a later session. */
    const seeAll = async () => {
      if (!task) return
      let readNow: Task | undefined
      // The clock at the press, not the pane's minute timer: a read marked a minute early would bring the block back.
      const at = await $.clock.now()
      const isStored = await updateBoard($, x => {
        const y = markRead(x, task.id, at)
        readNow = y.tasks.find(z => z.id === task.id)
        return y
      })
      if (isStored && readNow?.file) await mirror($, readNow)
    }
    /** Opens the event log at the pane's end and goes there; never closes it. */
    const openFeed = async () => {
      await update($, ui, y => ({ ...y, expanded: [...y.expanded.filter(k => k !== feedKey), feedKey] }))
      await moveOnPress(async () => {
        await $.ui.scroll({ to: { key: kb(feedKey) }, in: PANE, block: 'start' }).catch(() => undefined)
      })
    }

    /**
     * A request: its text, where it lives, how long it has waited. A press opens the card where it lives (→); «?» asks
     * the agent about it, but for a form or a permission in the chat.
     */
    const needRowEl = (x: NeedRow) => {
      const tk = x.taskId ? b.tasks.find(y => y.id === x.taskId) : undefined
      const row = (
        <Box flexDirection="row" gap={1.2} alignItems="center" paddingX={isDesktop ? 1 : 0} paddingY={isDesktop ? 0.45 : 0}>
          <Box flexDirection="column" flexShrink={1} flexGrow={1} minWidth={0}>
            <Text>
              <Text weight="medium">{x.stage ? hosted(x.text) : linked(x.text)}</Text>
              {x.where && <Text dimColor> · {x.where}</Text>}
            </Text>
          </Box>
          <Box flexShrink={0}>
            <Text size="caption" color={WAIT_HEX} {...cut()}>
              {i18n.t('mark.waiting', { time: duration(nowMs - x.since) })}
            </Text>
          </Box>
          {x.stage ? <Text color={WAIT_HEX}>→</Text> : undefined}
        </Box>
      )
      const el = x.stage ? (
        <Button key={kb(`need:${x.key}`)} plain label={hosted(x.text)} onPress={hit(`need:${x.key}`, () => void goTo(x))}>
          {row}
        </Button>
      ) : (
        row
      )
      if (!x.row) return el
      const at = `need:${x.row}`
      return (
        <Box key={at} flexDirection="column" gap={0.2}>
          {withAsk(x.row, el, false, at)}
          {explainLines(x.row, x.text, x.explain, at)}
        </Box>
      )
    }

    const tree = (
      <Box flexDirection="column" gap={1}>
        {isViewingOther && agentTask && (
          <Button
            key={kb('back')}
            plain
            label={i18n.t('top.agentIn', { task: quoted(agentTask.title) })}
            onPress={hit('back', () => void viewTask(undefined).then(toTop))}
          >
            <Text color={RUN_HEX} weight="semibold">
              {i18n.t('top.agentIn', { task: quoted(agentTask.title) })} →
            </Text>
          </Button>
        )}
        {needRows.length > 0 ? (
          <Box
            flexDirection="row"
            gap={1.2}
            borderStyle="round"
            borderColor={WAIT_HEX}
            backgroundColor={isDesktop ? `${WAIT_HEX}2E` : undefined}
            paddingX={1.2}
            paddingY={isDesktop ? 0.7 : 0}
          >
            {/* A sign that breathes until you have seen the request: see `node` for the frame. */}
            {node('wait', false, true, false, hasNewNeed, true)}
            <Box flexDirection="column" gap={0.3} flexGrow={1} flexShrink={1} minWidth={0}>
              <Text size="heading" weight="bold" color={isDesktop ? undefined : 'warning'}>
                {i18n.t('needs.title', { n: needRows.length })}
              </Text>
              {needRows.map(needRowEl)}
            </Box>
          </Box>
        ) : halt && task ? (
          <Box
            flexDirection="row"
            gap={1.2}
            borderStyle="round"
            borderColor={ORANGE}
            backgroundColor={isDesktop ? `${ORANGE}1F` : undefined}
            paddingX={1.2}
            paddingY={isDesktop ? 0.6 : 0}
          >
            {/* The agent stopped: its sign says so, not «not marked». */}
            {node('missed', false, true, false, false, true, i18n.t('head.agentStopped', { ago: ago(nowMs - stoppedAt(task)) }))}
            <Box flexDirection="column" gap={0.2} flexGrow={1} flexShrink={1} minWidth={0}>
              <Text weight="bold">{i18n.t('halt.title', { ago: ago(nowMs - stoppedAt(task)) })}</Text>
              <Text size="caption">{i18n.t('halt.text', { stage: quoted(halt.name) })}</Text>
              {/* Where the agent left off: the first line of its last reply, as the event log keeps it. */}
              {lastTurn && (
                <Text size="caption" dimColor {...cut(2)}>
                  {linked(lastTurn.text)}
                </Text>
              )}
            </Box>
          </Box>
        ) : task ? (
          <Box flexDirection="row" gap={0.8} alignItems="center">
            {Pic ? <Pic source={ringSvg()} alt="" width={14} height={14} isInteractive={true} /> : <Text color="success">○</Text>}
            <Text size="caption" color={isDesktop ? GREEN : 'success'} weight="semibold">
              {i18n.t('top.nothingNeeded')}
            </Text>
          </Box>
        ) : undefined}
        {/* On return: what is needed from you, what happened meanwhile, then the task and its stages. */}
        {task ? (
          <Box flexDirection="column" gap={1}>
            {isAway && awayBlock(task)}
            {head(task)}
            <Box flexDirection="column">{rail(railRows(task))}</Box>
          </Box>
        ) : (
          <Box flexDirection="column" gap={0.6} alignItems="flex-start">
            <Text dimColor>{i18n.t('empty.text')}</Text>
            <Button
              key={kb('refresh')}
              label={i18n.t('empty.button')}
              onPress={hit('refresh', () => void $.prompt.submit({ text: refreshText(), wait: false }).catch(() => undefined))}
            />
          </Box>
        )}
        {task && (task.feed?.length ?? 0) > 0 && (
          <Box flexDirection="column" gap={0.3}>
            <Button
              key={kb(feedKey)}
              plain
              dimColor
              label={`${i18n.t('feed.title', { n: task.feed?.length ?? 0 })} ${sectionSign(has(feedKey))}`}
              onPress={hit(feedKey, () => toggle(feedKey, [feedMoreKey]))}
            />
            {has(feedKey) &&
              newestFirst((task.feed ?? []).slice(has(feedMoreKey) ? 0 : -FEED_SHOWN)).map((f: FeedItem) => (
                <Text size="caption" color={isWarnFeed(f, task) ? ORANGE : undefined} dimColor={!isWarnFeed(f, task)}>
                  {f.at > 0 ? linkedIn('feed.ago', f.text, { ago: ago(nowMs - f.at) }, feedApart(f)) : linked(f.text, feedApart(f))}
                </Text>
              ))}
            {/* The latest entries show; the older ones wait behind «N earlier» at the end of the list. */}
            {has(feedKey) && (task.feed?.length ?? 0) > FEED_SHOWN && (
              <Button
                key={kb(feedMoreKey)}
                plain
                dimColor
                label={`${has(feedMoreKey) ? i18n.t('fold.collapse') : i18n.tn('feed.earlier', (task.feed?.length ?? 0) - FEED_SHOWN)} ${listSign(has(feedMoreKey))}`}
                onPress={hit(feedMoreKey, () => toggle(feedMoreKey))}
              />
            )}
          </Box>
        )}
        {others.length > 0 && (
          <Box flexDirection="column" gap={0.4}>
            <Button
              key={kb('others')}
              plain
              dimColor
              label={`${i18n.t('others.title', { n: others.length })} ${sectionSign(u.showOther)}`}
              onPress={hit('others', () => update($, ui, x => ({ ...x, showOther: !x.showOther })))}
            />
            {u.showOther &&
              others.map(o => (
                <Box key={`other:${o.id}`} borderStyle="round" borderColor="promptBorder">
                  <Button key={kb(`task:${o.id}`)} plain label={o.title} onPress={hit(`task:${o.id}`, () => void viewTask(o.id).then(toTop))}>
                    <Box flexDirection="row" gap={1} alignItems="center" paddingX={1} paddingY={isDesktop ? 0.35 : 0}>
                      {isLeftForOtherWork(o) && taskStatus(o) === 'done' ? asideSign(i18n.t('head.taskLeft')) : node(taskStatus(o), false, false)}
                      <Box flexGrow={1} flexShrink={1} minWidth={0}>
                        <Text weight="semibold" {...cut()}>
                          {o.title}
                        </Text>
                      </Box>
                      {o === agentTask && (
                        <Text size="caption" color={RUN_HEX}>
                          {i18n.t('others.agentHere')}
                        </Text>
                      )}
                      <Text dimColor>→</Text>
                    </Box>
                  </Button>
                </Box>
              ))}
          </Box>
        )}
        {task && (
          <Box flexDirection="column" gap={0.4}>
            {/* The legend is a section of its own: its toggle points right, then down. */}
            <Button
              key={kb('legend')}
              plain
              dimColor
              label={`${i18n.t('legend.title')} ${sectionSign(has('legend'))}`}
              onPress={hit('legend', () => toggle('legend'))}
            />
            {has('legend') && (
              <Box flexDirection="row" gap={1.4} alignItems="center" flexWrap="wrap">
                {(['done', 'run', 'wait', 'missed', 'skipped', 'ahead'] as const).map(s => (
                  <Box flexDirection="row" gap={0.5} alignItems="center">
                    {node(s, false, false)}
                    <Text size="caption" dimColor>
                      {word(s)}
                    </Text>
                  </Box>
                ))}
                {/* The words beside a sign name it: no second name in its picture. */}
                <Box flexDirection="row" gap={0.5} alignItems="center">
                  {node('done', false, false, true, false, false, '')}
                  <Text size="caption" dimColor>
                    {i18n.t('pill.noMark')}
                  </Text>
                </Box>
                <Box flexDirection="row" gap={0.5} alignItems="center">
                  {node('done', true, false, false, false, false, '')}
                  <Text size="caption" dimColor>
                    {i18n.t('legend.cycle')}
                  </Text>
                </Box>
                <Box flexDirection="row" gap={0.5} alignItems="center">
                  <Text color={RUN_HEX}>{NEW_SIGN}</Text>
                  <Text size="caption" dimColor>
                    {i18n.t('legend.new')}
                  </Text>
                </Box>
                {/* Decisions: yours filled, the agent's a ring, no author grey; an orange ring for a challenge not settled. */}
                {LEGEND_DECISIONS.map(([it, key]) => (
                  <Box flexDirection="row" gap={0.5} alignItems="center">
                    {Pic ? <Pic source={dotsSvg([it])} alt="" width={DOT_STEP} height={10} /> : decisionSign(it)}
                    <Text size="caption" dimColor>
                      {i18n.t(key)}
                    </Text>
                  </Box>
                ))}
                <Box flexDirection="row" gap={0.5} alignItems="center">
                  {Pic ? <Pic source={stopSvg()} alt="" width={12} height={12} /> : <Text dimColor>⏸</Text>}
                  <Text size="caption" dimColor>
                    {i18n.t('legend.stop')}
                  </Text>
                </Box>
                <Box flexDirection="row" gap={0.5} alignItems="center">
                  <Text color={GREEN}>✓</Text>
                  <Text size="caption" dimColor>
                    {i18n.t('legend.docDone')}
                  </Text>
                </Box>
                <Box flexDirection="row" gap={0.5} alignItems="center">
                  {asideSign('')}
                  <Text size="caption" dimColor>
                    {i18n.t('legend.taskLeft')}
                  </Text>
                </Box>
                <Text size="caption" dimColor>
                  {isDesktop ? i18n.t('legend.footDesktop') : i18n.t('legend.footTerminal')}
                </Text>
              </Box>
            )}
          </Box>
        )}
      </Box>
    )
    lastTree = tree
    return tree
  }).catch(($, e, next) => {
    const { Box, Text } = $.ui.resolve(e)
    // A drawing that fails keeps the last one, under one line that says the panel did not update: a short tree in its
    // place would throw the window to the top, and the last one alone would pass for today's.
    if (lastTree && (e.props as { placement?: string }).placement !== 'widget') {
      return (
        <Box flexDirection="column" gap={0.5}>
          <Text color="warning" wrap="truncate-end">
            {i18n.t('error.stale')}
          </Text>
          {lastTree as RenderChildren}
        </Box>
      )
    }
    // A map that cannot be drawn still says so, and how to get it back.
    return (
      <Box flexDirection="column" gap={0.5}>
        <Text color="warning">{i18n.t('error.title')}</Text>
        <Text dimColor>{i18n.t('error.hint')}</Text>
      </Box>
    )
  })
}
