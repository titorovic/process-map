import { expect, mock, test } from 'claude-code/testing'

import {
  apply,
  applyList,
  attachAgent,
  awaySince,
  chosenLabels,
  cutText,
  decisionCounts,
  isChallenged,
  isClosedByMap,
  isOverLimit,
  isInForce,
  isLeftForOtherWork,
  isOpenTask,
  isPlanOnly,
  isReviewShown,
  isRinged,
  isRoundPassing,
  isUpheldShown,
  firstLine,
  fit,
  formTask,
  hrefOf,
  isTitlePrompt,
  itemKey,
  journal,
  listChangeOf,
  markRead,
  marksText,
  mergeTasks,
  mirrorPath,
  nextStop,
  normalizeBoard,
  normalizeTask,
  NO_REQUEST,
  oneLine,
  parseSkillStages,
  planSteps,
  recordForm,
  replacedOf,
  replacementsSince,
  savedHasMore,
  seenOnReturn,
  shortLine,
  syncAgents,
  taskFor,
  userActs,
  waitingFor,
  trimStage,
  quietStage,
  uncut,
  BOARD_MAX,
  withSkillStages,
  WEB_ADDRESS,
  pageOf,
  sameSiteAddresses,
} from '../hooks/model'
import { LANGS, pluralCategory, resolveLang, setLang, t, tn, type Lang } from '../hooks/i18n'
import { ALL_LISTED, DESCRIPTION, INPUT_FIELDS, LEGACY_FIELDS, SCHEMA, STAGE_FIELDS } from '../hooks/protocol'
import { awayFacts, clockOf, cycleCaption, cycleSummary, duration, hasDetails, isWarnFeed, widthOf, needsOfAll, newestFirst, progressOf, roundsText, shownRounds, stateLine, taskStatus, timesText } from '../hooks/view'
import { BAR_COLOR, GREEN, LINE, ORANGE, progressSvg, roundsSvg, RUN_HEX, SLATE, verdictFill } from '../hooks/svg'
import { en } from '../hooks/locales/en'
import { ru } from '../hooks/locales/ru'
import { uk } from '../hooks/locales/uk'
import { cs } from '../hooks/locales/cs'
import { de } from '../hooks/locales/de'
import { fr } from '../hooks/locales/fr'
import { es } from '../hooks/locales/es'
import { pt } from '../hooks/locales/pt'
import { ja } from '../hooks/locales/ja'
import { zh } from '../hooks/locales/zh'
import { ko } from '../hooks/locales/ko'
import type { Board, CardItem, Stage, Task } from '../types'

/**
 * How many stages are off the plan: missed, off it, gone back to, closed by the map or past their rounds. The panel no
 * longer counts them; the tests use it to check those marks of the stages.
 */
const deviations = (tk: Task): number =>
  tk.stages.filter(s => s.status === 'missed' || !!s.isOffPlan || !!s.isReturn || isClosedByMap(s) || isOverLimit(s)).length

// ── Shared values and helpers ────────────────────────────────────────────────

const TOOL = 'mcp__process-map__progress'

/** The pane tests run with the interface in English; a test of another language says so. */
const EN = { options: { language: 'en' } } as const

/** A text taken from a locale table, as a pattern that matches it literally. */
const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Every language's table, in the order the mod lists its languages (checked against `LANGS`). */
const TABLES = { en, ru, uk, cs, de, fr, es, pt, ja, zh, ko } as const

/** The same tables, read by any key. */
const ANY_TABLES = TABLES as unknown as Record<string, Record<string, unknown>>

/** Runs `fn` with the interface in `lang`, then puts English back, even when `fn` fails. */
function withLang<T>(lang: Lang, fn: () => T): T {
  setLang(lang)
  try {
    return fn()
  } finally {
    setLang('en')
  }
}

/** One call to the model that must pass: a refusal fails the test with the map's own reply. */
const ok = (b: Board, i: Parameters<typeof apply>[1], at: number) => {
  const r = apply(b, i, at)
  expect(r.isError ? `refused: ${r.reply}` : 'passed').toBe('passed')
  return r
}

const PANE = {
  plugin: 'process-map',
  component: 'Pane',
  requestId: 'process-map',
  props: {
    title: 'Work progress',
    isFocused: false,
    bodyColumns: 56,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const PLAN = {
  op: 'plan',
  task: 'guide',
  title: 'User guide',
  goal: 'a short guide to the new feature',
  result: 'docs/guide/',
  stages: [
    { id: 'research', name: 'Research' },
    { id: 'draft', name: 'Draft v1' },
    { id: 'review', name: 'Draft review', cycle: true, maxRounds: 3 },
    { id: 'facts', name: 'Fact check' },
    { id: 'variants', name: 'Layout options' },
    { id: 'pick', name: 'Your pick' },
  ],
} as const

/** A text drawn in the mounted pane, named when it is missing. */
const drawn = async (ui: { find: (q: { type: string; text: RegExp }) => Promise<unknown> }, text: RegExp) =>
  expect((await ui.find({ type: 'Text', text })) ? 'drawn' : `missing ${text}`).toBe('drawn')

/** A pane test's clock: a real day, so times of record show. */
const DAY = (h: number, m: number, d = 24) => new Date(2026, 11, d, h, m).getTime()

/** What a pane test's body is handed: the engine and its `on`. */
type Body = NonNullable<Parameters<typeof test>[2]>

/**
 * A pane test's session. `slow`: how many milliseconds a file write and the end of a form's call take, as on a real
 * disk and in a real session; none, the clock stands still between them.
 */
const startPane = async ($: Parameters<Body>[0], on: Parameters<Body>[1], now: number, slow = 0) => {
  const clock = mock.clock(on, { now })
  const sent: string[] = []
  const files = new Map<string, string>()
  const norm = (x: string) => x.replace(/\\/g, '/')
  on('fs.exists', (_: unknown, e: { path: string }) => ({ value: files.has(norm(e.path)) }) as never)
  on('fs.read', (_: unknown, e: { path: string }) => ({ value: files.get(norm(e.path)) }) as never)
  on('fs.write', (_: unknown, e: { path: string; text: string }) => {
    files.set(norm(e.path), e.text)
    return { value: undefined } as never
  })
  on('fs.rename', async (_: unknown, e: { from: string; to: string }) => {
    if (slow) await clock.advance(slow)
    files.set(norm(e.to), files.get(norm(e.from)) ?? '')
    files.delete(norm(e.from))
    return { value: undefined } as never
  })
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', async (_, e) => {
    const r = await $.tool.run(e)
    if (slow && e.tool === 'AskUserQuestion') await clock.advance(slow)
    return r
  })
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const call = async (input: Record<string, unknown>, step = 60_000) => {
    await clock.advance(step)
    return $.tool.call({ tool: TOOL, tool_use_id: `t${Math.random()}`, ...input } as never)
  }
  return { clock, call, files, sent }
}

const ARROW_DOWN = 'M7 9.2l4 4 4-4'

const ARROW_UP = 'M7 12.8l4-4 4 4'

const ARROW_RIGHT = 'M9.2 7l4 4-4 4'

/** Whether the element of this key draws the arrow: a chevron is a picture inside it. */
const keyDraws = async (ui: { find: (q: { key: string }) => Promise<{ children: unknown[] } | undefined> }, key: string, path: string) =>
  JSON.stringify((await ui.find({ key }))?.children ?? []).includes(path)

/** A feature's plan: the scenarios below start from it. */
const FEATURE = {
  op: 'plan' as const,
  task: 'f',
  title: 'Feature',
  summary: 'A feature; the brief first',
  stages: [
    { id: 'research', name: 'Research' },
    { id: 'brief', name: 'Brief' },
    { id: 'proto', name: 'Prototype' },
    { id: 'spec', name: 'Spec' },
  ],
}

const BASE_Q = { question: 'Which base?', header: 'Base', multiSelect: false, options: [{ label: 'Wiki', description: 'a' }, { label: 'PDF', description: 'b' }] }

const HOUR = 60 * 60_000

/** Calls one after another, a minute apart; each must pass. */
const steps = (calls: Parameters<typeof apply>[1][], start: Board = { tasks: [] }, t0 = DAY(9, 0)) => {
  let b = start
  let last: ReturnType<typeof apply> | undefined
  calls.forEach((c, k) => {
    last = ok(b, c, t0 + k * 60_000)
    b = last.board
  })
  return { b, last: last! }
}

/**
 * A feature at work: you decide and step away; the agent decides twice, finishes the brief, a review challenges one
 * decision and another replaces one; a request waits; «Sign-off» is a stage where you decide.
 */
const stepAway = async ($: Parameters<Body>[0], on: Parameters<Body>[1]) => {
  const pane = await startPane($, on, DAY(9, 0))
  const { call, clock } = pane
  await call({
    op: 'plan',
    task: 'x',
    title: 'Export',
    summary: 'Export to CSV; the wiki page first.',
    stages: [
      { id: 'a', name: 'Brief' },
      { id: 'r', name: 'Brief review', cycle: true },
      { id: 'p', name: 'Prototype' },
      { id: 's', name: 'Sign-off', stop: true },
    ],
  })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'CSV first', by: 'user' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'note', kind: 'decision', text: 'one file per export', by: 'agent' })
  await call({ op: 'note', kind: 'decision', text: 'cache for an hour', by: 'agent' })
  await call({ op: 'stage', id: 'a', status: 'done', text: 'brief v1' })
  await call({ op: 'doc', id: 'brief', name: 'Brief', status: 'done', verdict: 'REVISE' })
  await call({ op: 'stage', id: 'r', status: 'run' })
  await call({ op: 'round', id: 'r', verdict: 'REVISE', issues: 2, disputes: ['D2'] })
  await call({ op: 'note', id: 'a', kind: 'decision', text: 'cache for a day', by: 'agent', replaces: 'D3' })
  await call({ op: 'note', id: 'r', kind: 'need', text: 'pick the file name' })
  return pane
}

/** Every text the pane draws, every button's label and every picture's alt. */
const everyText = async (ui: { findAll: (q: { type: string }) => Promise<{ text?: string; props: Record<string, unknown> }[]> }) => [
  ...(await ui.findAll({ type: 'Text' })).map(x => x.text ?? ''),
  ...(await ui.findAll({ type: 'Button' })).map(x => String(x.props.label ?? '')),
  ...(await ui.findAll({ type: 'Svg' })).map(x => String(x.props.alt ?? '')),
]

/** The map's own values as it writes them: the last one and the count of writes, by key. */
const watchState = (on: Parameters<Body>[1]) => {
  const last = new Map<string, unknown>()
  const count = new Map<string, number>()
  on('state.set', (_, e, next) => {
    const { key, value } = e as { key: string; value: unknown }
    // A value written with a shape is stored in an envelope: { shape, value }.
    last.set(key, value && typeof value === 'object' && 'shape' in value ? (value as unknown as { value: unknown }).value : value)
    count.set(key, (count.get(key) ?? 0) + 1)
    return next(e)
  })
  return { last, count: (key: string) => count.get(key) ?? 0 }
}

/** The texts the pane draws, in order, each line once: a row's own nested parts are left out. */
const linesOf = async (ui: { findAll: (q: { type: string }) => Promise<{ text?: string }[]> }) => {
  const all = (await ui.findAll({ type: 'Text' })).map(x => x.text ?? '').filter(Boolean)
  return all.filter((x, i) => !all.slice(Math.max(0, i - 6), i).some(y => y !== x && y.includes(x)))
}

/** The line drawn right after the one that matches `row` (the sign before an answer, «✎», and a row's «→» are no lines). */
const lineAfter = async (ui: { findAll: (q: { type: string }) => Promise<{ text?: string }[]> }, row: RegExp) => {
  const lines = (await linesOf(ui)).filter(x => x !== '✎' && x !== '→')
  const i = lines.findIndex(x => row.test(x))
  return i < 0 ? `missing ${row}` : lines[i + 1]
}

/**
 * `n` lines drawn from the last one that matches `from` on, as a card's headings come after the head's of the same
 * name: the sign before an answer, «✎», a row's «→» and the sign before a decision, «●» or «○», are no lines.
 */
/** A row only a stage's card draws in the `stepAway` task: the replaced decision with no stage name, as the log names it. */
const CARD_ROW = /^\d\d:\d\d cache for an hour · replaced at /

const linesFrom = async (ui: { findAll: (q: { type: string }) => Promise<{ text?: string }[]> }, from: RegExp, n: number) => {
  const lines = (await linesOf(ui)).filter(x => !['✎', '→', '●', '○'].includes(x))
  const i = lines.findLastIndex(x => from.test(x))
  return i < 0 ? [`missing ${from}`] : lines.slice(i, i + n)
}

/** A pane test's form: AskUserQuestion answered with `answer()`, as it stands at the call. */
const formsAnswer = (on: Parameters<Body>[1], answer: (questions: { question: string }[]) => Record<string, unknown>) =>
  on('tool.run', { tool: 'AskUserQuestion' }, (_, e) => {
    const questions = (e as { questions?: { question: string }[] }).questions ?? []
    return { result: { questions, ...answer(questions) } } as never
  })

/** The title of «while you were away», when the pane shows it. */
const awayTitle = async (ui: { find: (q: { type: string; text: RegExp }) => Promise<{ text?: string } | undefined> }) =>
  (await ui.find({ type: 'Text', text: /^While you were away/ }))?.text

type Drawn = { type?: string; props?: Record<string, unknown>; children?: unknown[] }

const textOf = (x: unknown): string => (typeof x === 'string' ? x : ((x as Drawn).children ?? []).map(textOf).join(''))

/** What an element draws, in order: each Text's text, each picture as «[alt]»; «?» buttons left out. */
const flatOf = (x: unknown, out: string[] = []): string[] => {
  const e = x as Drawn
  if (typeof x !== 'object' || x === null) return out
  if (e.type === 'Text') out.push(textOf(e))
  else if (e.type === 'Svg') out.push(`[${String(e.props?.alt ?? '')}]`)
  else if (!(e.type === 'Button' && String(e.props?.key ?? '').startsWith('q:'))) for (const c of e.children ?? []) flatOf(c, out)
  return out
}

const headOf = async (ui: { find: (q: { key: string }) => Promise<{ children: unknown[] } | undefined> }, id: string) =>
  flatOf({ children: (await ui.find({ key: `t:${id}` }))?.children ?? [] })

/** «While you were away» as drawn, in order: each Text's text and each button as «[its key]»; «?» buttons left out. */
const awayOrder = async (ui: { findAll: (q: { type: string }) => Promise<unknown[]> }) => {
  const boxes = ((await ui.findAll({ type: 'Box' })) as Drawn[]).filter(x => x.props?.borderStyle === 'round').map(x => [x, JSON.stringify(x)] as const)
  const block = boxes.filter(([, j]) => j.includes('While you were away')).sort((x, y) => x[1].length - y[1].length)[0]?.[0]
  const out: string[] = []
  const walk = (x: unknown) => {
    const e = x as Drawn
    if (typeof x !== 'object' || x === null) return
    if (e.type === 'Text') return void out.push(textOf(e))
    if (e.type === 'Button') {
      const k = String(e.props?.key ?? '')
      if (k.startsWith('q:')) return
      out.push(`[${k}]`)
    }
    for (const c of e.children ?? []) walk(c)
  }
  walk(block)
  return out
}

/** The rows drawn inside «while you were away», each as its JSON: none holds the block's title. */
const awayRows = async (ui: { findAll: (q: { type: string }) => Promise<unknown[]> }) =>
  ((await ui.findAll({ type: 'Box' })) as Drawn[])
    .filter(x => x.props?.flexDirection === 'row')
    .map(x => JSON.stringify(x))
    .filter(x => !x.includes('While you were away'))

// ── The model: plans, stages, review loops ───────────────────────────────────

test('the model: missed stages, cycles, off-plan (logged, not in orange), mirror path', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = ok(b, i, at)
    b = r.board
    return r
  }
  step({ ...PLAN, stages: [...PLAN.stages] }, 1)
  step({ op: 'stage', id: 'research', status: 'done', text: 'found 14 sources' }, 2)
  step({ op: 'stage', id: 'review', status: 'run' }, 3)
  // «Draft v1» was never marked: the start of the review shows it missed.
  expect(b.tasks[0]?.stages[1]?.status).toBe('missed')
  step({ op: 'round', id: 'review', verdict: 'REVISE', issues: 10 }, 4)
  step({ op: 'round', id: 'review', verdict: 'REVISE', issues: 7 }, 5)
  step({ op: 'round', id: 'review', verdict: 'PASS', point: true }, 6)
  expect(b.tasks[0]?.stages[2]?.cycle?.rounds.length).toBe(3)
  const off = step({ op: 'stage', id: 'templates', name: 'Template research', status: 'run' }, 7)
  // The stage off the plan is logged, no longer in orange; the review it closed without a mark still is.
  expect(off.feed.map(f => `${f.kind}${f.isWarn ? ' (orange)' : ''}`)).toEqual(['offPlan', 'closed (orange)', 'start'])
  // Missed «Draft v1», off-plan «Template research», and the review it closed without a mark.
  expect(deviations(b.tasks[0]!)).toBe(3)
  expect(apply(b, { op: 'stage', id: 'x' }, 8).isError).toBe(true)
  expect(mirrorPath('C:\\a\\b\\README.md')).toBe('C:/a/b/progress.json')
  expect(mirrorPath('C:/a/b')).toBe('C:/a/b/progress.json')
  // A .json the agent names is never the map's own file: the map goes beside it.
  expect(mirrorPath('C:/a/b/package.json')).toBe('C:/a/b/progress.json')
  expect(mirrorPath('C:/a/b/progress.json')).toBe('C:/a/b/progress.json')
})

test('the model: side-by-side substages run at once, with no false alarms; a return is a return', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = ok(b, i, at)
    expect(r.reply).not.toContain('needs')
    b = r.board
    return r
  }
  const t = () => b.tasks[0]!
  const st = (id: string) => t().stages.find(x => x.id === id)!
  const plan = {
    op: 'plan' as const,
    task: 'pages',
    title: 'Site pages',
    stages: [
      { id: 'pages', name: 'Site pages', parallel: true },
      { id: 'home', name: 'Home', parent: 'pages' },
      { id: 'catalog', name: 'Catalog', parent: 'pages' },
      { id: 'contacts', name: 'Contacts', parent: 'pages' },
      { id: 'texts', name: 'Texts' },
    ],
  }
  step(plan, 1)
  step({ op: 'stage', id: 'home', status: 'run' }, 2)
  b = attachAgent(b, { key: 'a1', label: 'Build Home', status: 'run', startedAt: 2 })
  step({ op: 'stage', id: 'contacts', status: 'run' }, 3)
  b = attachAgent(b, { key: 'a2', label: 'Build Contacts', status: 'run', startedAt: 3 })
  // Side by side: nothing closes, nothing is missed, each agent sits under its own substage.
  expect(st('home').status).toBe('run')
  expect(st('catalog').status).toBe('ahead')
  expect(st('home').agents[0]?.key).toBe('a1')
  expect(st('contacts').agents[0]?.key).toBe('a2')
  expect(deviations(t())).toBe(0)
  step({ op: 'stage', id: 'home', status: 'done' }, 4)
  step({ op: 'stage', id: 'home', status: 'run' }, 5)
  // A stage done by the agent and taken up again is a return, even side by side.
  expect(st('home').isReturn).toBe(true)
})

test('the model: plain stages, checks of a plan, need_done, renames, drops and backfill', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = ok(b, i, at)
    expect(r.reply).not.toContain('needs')
    b = r.board
    return r
  }
  const t = () => b.tasks[0]!
  const st = (id: string) => t().stages.find(x => x.id === id)!
  // Plain stages: a neighbour with an agent at work is not closed; one closed by the map comes back with no «return».
  step({ op: 'plan', task: 'seq', title: 'In sequence', stages: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }] }, 1)
  step({ op: 'stage', id: 'a', status: 'run' }, 2)
  b = attachAgent(b, { key: 'x', label: 'worker', status: 'run', startedAt: 2 })
  step({ op: 'stage', id: 'b', status: 'run' }, 3)
  expect(st('a').status).toBe('run')
  step({ op: 'stage', id: 'c', status: 'run' }, 4)
  expect(st('b').isAutoClosed).toBe(true)
  step({ op: 'stage', id: 'b', status: 'run' }, 5)
  expect(st('b').isAutoClosed).toBeUndefined()
  expect(st('b').isReturn).toBeUndefined()

  // Checks: an unknown id, a twice-used id, a missing parent, a substage of a substage, a top stage done with no gist.
  expect(apply(b, { op: 'stage', id: 'zzz', status: 'run' }, 6).reply).toContain('Stages: a, b, c')
  const bad = (stages: { id: string; name: string; parent?: string }[]) =>
    apply(b, { op: 'plan', task: 'seq', stages }, 6).isError
  expect(bad([{ id: 'a', name: 'A' }, { id: 'a', name: 'A2' }])).toBe(true)
  expect(bad([{ id: 'a', name: 'A', parent: 'q' }])).toBe(true)
  expect(bad([{ id: 'a', name: 'A' }, { id: 'b', name: 'B', parent: 'a' }, { id: 'c', name: 'C', parent: 'b' }])).toBe(true)
  expect(apply(b, { op: 'stage', id: 'c', status: 'done' }, 6).isError).toBe(true)

  // need_done with no id looks in every stage; one that matches nothing is refused.
  step({ op: 'note', id: 'a', kind: 'need', text: 'sign in to the account' }, 7)
  step({ op: 'note', kind: 'need_done', text: 'sign in' }, 8)
  expect(st('a').items[0]?.isDone).toBe(true)
  expect(apply(b, { op: 'note', kind: 'need_done', text: 'no such request' }, 9).isError).toBe(true)

  // A rename keeps the history; a drop shows as skipped and is no deviation; backfill sets a status as it stands.
  step(
    {
      op: 'plan',
      task: 'seq',
      stages: [
        { id: 'a2', name: 'A renamed', from: 'a' },
        { id: 'b', name: 'B' },
        { id: 'c', name: 'C' },
        { id: 'd', name: 'D', status: 'done', text: 'done before the map' },
      ],
      drop: [{ id: 'c', reason: 'not needed after the decision' }],
    },
    10,
  )
  expect(st('a2').items.length).toBe(1)
  expect(st('c').status).toBe('skipped')
  expect(st('c').isDropped).toBe(true)
  expect(st('d').status).toBe('done')
  expect(st('d').isBackfill).toBe(true)
})

test('the model: a skill’s stages come into the plan where the plan left them out', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = ok(b, i, at)
    expect(r.reply).not.toContain('needs')
    b = r.board
    return r
  }
  const t = () => b.tasks[0]!
  const st = (id: string) => t().stages.find(x => x.id === id)!
  // A skill's stages: the ones the plan left out come in at their place; the agent's own stay.
  const { stages: skill } = parseSkillStages(
    'text\n```map-stages\nintro: Intro\nresearch: Research {optional}\nreview: Review {cycle, max=3}\n  check: Check\nfinal: Summary\n```\n',
  )
  expect(skill.map(x => x.id).join(',')).toBe('intro,research,review,check,final')
  expect(skill[2]?.maxRounds).toBe(3)
  expect(skill[3]?.parent).toBe('review')
  const merged = withSkillStages(
    [
      { id: 'intro', name: 'Intro' },
      { id: 'mine', name: 'Our own' },
      { id: 'final', name: 'Summary' },
    ],
    skill,
  )
  expect(merged.defs.map(x => x.id).join(',')).toBe('intro,research,review,check,mine,final')
  b = { tasks: [], skill: { name: 'demo-skill', stages: skill, at: 0 } }
  const r = step({ op: 'plan', task: 'demo', title: 'Demo', stages: [{ id: 'intro', name: 'Intro' }, { id: 'final', name: 'Summary' }], drop: [{ id: 'research', reason: 'all of it is known' }] }, 1)
  expect(r.reply).toContain('Added from the skill')
  expect(st('research').status).toBe('skipped')
  expect(st('review').status).toBe('ahead')
  expect(b.skill).toBeUndefined()
})

test('the model: a stage the map closed and the agent takes up again loses its «closed without a mark»', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    b = ok(b, i, at).board
  }
  const stages = [
    { id: 'pages', name: 'Site pages' },
    { id: 'design', name: 'New design' },
  ]
  step({ op: 'plan', task: 'p', title: 'Site', stages }, 1)
  step({ op: 'stage', id: 'design', status: 'run' }, 2)
  step({ op: 'stage', id: 'pages', status: 'run' }, 3)
  const st = () => b.tasks[0]!.stages.find(x => x.id === 'design')!
  expect(isClosedByMap(st())).toBe(true)
  // Set waiting again through a new plan, as «/map sync» does: no stale flag, no deviation.
  step({ op: 'plan', task: 'p', title: 'Site', stages: [stages[0]!, { ...stages[1]!, status: 'wait', text: 'look at the layout' }] }, 4)
  expect(st().status).toBe('wait')
  expect(isClosedByMap(st())).toBe(false)
  expect(deviations(b.tasks[0]!)).toBe(0)
})

test('the model: a parent whose substages still work is not closed by the map, and runs again when one moves', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    b = ok(b, i, at).board
  }
  const st = (id: string) => b.tasks[0]!.stages.find(x => x.id === id)!
  const stages = [
    { id: 'a', name: 'Build' },
    { id: 'a1', name: 'Pages', parent: 'a' },
    { id: 'a2', name: 'Styles', parent: 'a' },
    { id: 'b', name: 'Review' },
  ]
  // A substage still runs when the next top-level stage starts: its parent stays at work, unflagged.
  step({ op: 'plan', task: 'p', title: 'Site', stages }, 1)
  step({ op: 'stage', id: 'a1', status: 'run' }, 2)
  step({ op: 'stage', id: 'b', status: 'run' }, 3)
  expect(st('a').status).toBe('run')
  expect(isClosedByMap(st('a'))).toBe(false)
  step({ op: 'stage', id: 'a2', status: 'run' }, 4)
  expect(st('a').status).toBe('run')
  expect(isClosedByMap(st('a'))).toBe(false)
  expect(st('a').isReturn).toBeUndefined()
  // a1 was left without a mark when a2 began: that one is the only deviation.
  expect(isClosedByMap(st('a1'))).toBe(true)
  expect(deviations(b.tasks[0]!)).toBe(1)

  // A substage that waits for the user keeps its parent at work too.
  b = { tasks: [] }
  step({ op: 'plan', task: 'p', title: 'Site', stages }, 1)
  step({ op: 'stage', id: 'a1', status: 'wait', text: 'pick a layout' }, 2)
  step({ op: 'stage', id: 'b', status: 'run' }, 3)
  expect(isClosedByMap(st('a'))).toBe(false)
  expect(deviations(b.tasks[0]!)).toBe(0)

  // A parent with nothing at work is closed by the map; a substage that moves later takes it up again,
  // with no «closed without a mark», no «reopened» and no deviation.
  b = { tasks: [] }
  step({ op: 'plan', task: 'p', title: 'Site', stages }, 1)
  step({ op: 'stage', id: 'a1', status: 'run' }, 2)
  step({ op: 'stage', id: 'a1', status: 'done', text: 'pages built' }, 3)
  step({ op: 'stage', id: 'b', status: 'run' }, 4)
  expect(isClosedByMap(st('a'))).toBe(true)
  step({ op: 'stage', id: 'a2', status: 'run' }, 5)
  expect(st('a').status).toBe('run')
  expect(isClosedByMap(st('a'))).toBe(false)
  expect(st('a').isAutoClosed).toBeUndefined()
  expect(st('a').isReturn).toBeUndefined()
  expect(deviations(b.tasks[0]!)).toBe(0)
})

test('the model: documents of the task, upserted by id in the order first named', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = ok(b, i, at)
    b = r.board
    return r
  }
  step({ op: 'plan', task: 'f', title: 'Feature', stages: [{ id: 's', name: 'S' }] }, 1)
  step({ op: 'doc', id: 'brief', name: 'Brief', status: 'run' }, 2)
  step({ op: 'doc', id: 'proto', name: 'Prototype', url: 'https://example.com/proto' }, 3)
  step({ op: 'doc', id: 'spec', name: 'Spec', status: 'ahead' }, 4)
  step({ op: 'doc', id: 'brief', status: 'done', verdict: 'PASS', url: 'C:/work/brief.md' }, 5)
  step({ op: 'doc', id: 'proto', status: 'run' }, 6)
  expect(b.tasks[0]!.docs).toEqual([
    { id: 'brief', name: 'Brief', status: 'done', verdict: 'PASS', url: 'C:/work/brief.md' },
    { id: 'proto', name: 'Prototype', status: 'run', url: 'https://example.com/proto' },
    { id: 'spec', name: 'Spec', status: 'ahead' },
  ])
  // An empty verdict drops it; a new document needs a name; a status of a stage's is not a document's.
  step({ op: 'doc', id: 'brief', verdict: '' }, 7)
  expect(b.tasks[0]!.docs![0]!.verdict).toBeUndefined()
  expect(apply(b, { op: 'doc', id: 'tz' }, 8).reply).toContain('needs `name`')
  expect(apply(b, { op: 'doc', id: 'spec', status: 'wait' }, 8).isError).toBe(true)
  expect(apply(b, { op: 'doc', name: 'No id' }, 8).isError).toBe(true)
  // Read back from a file as written; broken entries dropped.
  const back = normalizeTask({ ...JSON.parse(JSON.stringify(b.tasks[0])), docs: [...b.tasks[0]!.docs!, null, { name: 'no id' }, { id: 'x', status: 'nope' }] })
  expect(back?.docs?.map(d => `${d.id}:${d.status}`).join()).toBe('brief:done,proto:run,spec:ahead,x:ahead')
})

test('the model: a summary, risks and known approaches on any op; stops and the next stop; requests kept apart; old tasks load', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = ok(b, i, at)
    b = r.board
    return r
  }
  const stages = [
    { id: 'a', name: 'Research' },
    { id: 'b', name: 'Pick a base', stop: true },
    { id: 'c', name: 'Draft' },
    { id: 'd', name: 'Sign-off', stop: true },
  ]
  step({ op: 'plan', task: 'p', title: 'Guide', summary: 'A guide; the wiki first', risks: 'the old docs', stages }, 1)
  const t = () => b.tasks[0]!
  expect({ summary: t().summary, summaryAt: t().summaryAt, risks: t().risks }).toEqual({ summary: 'A guide; the wiki first', summaryAt: 1, risks: 'the old docs' })
  // On any op, cut to their length, the summary's time with it; an empty text drops the field.
  step({ op: 'stage', id: 'a', status: 'run', research: 'Rivals put the guide in the app', researchUrl: 'https://x.test/r', summary: 's'.repeat(500) }, 2)
  expect({
    research: t().research,
    researchUrl: t().researchUrl,
    summaryLength: t().summary?.length,
    isSummaryCut: t().summary?.endsWith('…'),
    summaryAt: t().summaryAt,
  }).toEqual({ research: 'Rivals put the guide in the app', researchUrl: 'https://x.test/r', summaryLength: 400, isSummaryCut: true, summaryAt: 2 })
  // Known approaches take up to 600 characters, as the schema tells the agent.
  step({ op: 'note', kind: 'status', text: 'reading', research: 'r'.repeat(700) }, 2)
  expect({ length: t().research?.length, isCut: t().research?.endsWith('…'), schema: SCHEMA.properties.research.description }).toEqual({
    length: 600,
    isCut: true,
    schema: 'At most 600 characters.',
  })
  step({ op: 'note', kind: 'status', text: 'on it', risks: '', summary: '' }, 3)
  expect(['risks', 'summary', 'summaryAt'].filter(k => k in t()).join()).toBe('')

  // The next stop: the first stop ahead. One that waits is «needed from you» already, one done is past.
  expect(t().stages.map(s => `${s.id}:${s.isStop ?? ''}`).join()).toBe('a:,b:true,c:,d:true')
  expect(nextStop(t())?.id).toBe('b')
  step({ op: 'stage', id: 'b', status: 'wait', text: 'pick a base' }, 4)
  expect(nextStop(t())?.id).toBe('d')
  step({ op: 'stage', id: 'b', status: 'done', text: 'the wiki' }, 5)
  expect(nextStop(t())?.id).toBe('d')
  // A later plan that leaves the flag out drops it.
  step({ op: 'plan', task: 'p', stages: stages.map(({ stop: _, ...d }) => d) }, 6)
  expect(nextStop(t())).toBeUndefined()

  // A request and a wait say their kind, so «while you were away» leaves them to «needed from you».
  step({ op: 'note', kind: 'need', text: 'the logo file' }, 7)
  expect(t().feed!.filter(f => f.kind === 'need' || f.kind === 'wait').map(f => f.text)).toEqual([
    '⏸ “Pick a base” is waiting for you',
    '⏸ needed from you: the logo file',
  ])

  // A skill's `{stop}`: parsed from its block, kept for a stage the plan names without the flag, set on one the map adds.
  const parsed = parseSkillStages('```map-stages\nbrief: Brief\npick: Your pick {stop}\nspec: Spec {cycle, stop}\n```')
  expect(parsed.stages.map(s => `${s.id}:${s.stop ?? ''}:${s.cycle ?? ''}`).join()).toBe('brief::,pick:true:,spec:true:true')
  const merged = withSkillStages([{ id: 'brief', name: 'Brief' }, { id: 'pick', name: 'Pick' }], parsed.stages).defs
  expect(merged.map(d => `${d.id}:${d.stop ?? ''}`).join()).toBe('brief:,pick:true,spec:true')
  expect(withSkillStages([{ id: 'pick', name: 'Pick', stop: false }], parsed.stages).defs.find(d => d.id === 'pick')?.stop).toBe(false)
  const sk = apply({ tasks: [], skill: { name: 'demo', stages: parsed.stages, at: 0 } }, { op: 'plan', task: 'k', title: 'K', stages: [{ id: 'brief', name: 'Brief' }] }, 1)
  expect(sk.board.tasks[0]!.stages.map(s => `${s.id}:${s.isStop ?? ''}`).join()).toBe('brief:,pick:true,spec:true')
  expect(nextStop(sk.board.tasks[0]!)?.id).toBe('pick')

  // A task stored by 0.7 loads with none of the new fields; one with them reads back as written.
  step({ op: 'note', kind: 'status', text: 'x', summary: 'back after hours', risks: 'r', research: 'q', researchUrl: 'https://x.test/q' }, 8)
  step({ op: 'plan', task: 'p', stages }, 9)
  expect(normalizeTask(JSON.parse(JSON.stringify(t())))).toEqual(t())
  const old = normalizeTask({
    id: 'o',
    title: 'Old',
    stages: [{ id: 's', name: 'S', status: 'wait', items: [{ kind: 'answer', text: 'yes', at: 1 }] }],
    feed: [{ at: 1, text: '⏸ needed from you: x' }],
    updatedAt: 1,
  })
  expect(old).toEqual({
    id: 'o',
    title: 'Old',
    stages: [{ id: 's', name: 'S', status: 'wait', agents: [], items: [{ kind: 'answer', id: 'n1', text: 'yes', at: 1 }] }],
    // A «⏸» line of 0.7, with no kind, is read as a wait: no news of an absence.
    feed: [{ at: 1, text: '⏸ needed from you: x', kind: 'wait' }],
    updatedAt: 1,
    lastMarkAt: 1,
  })
})

test('a stage not in the plan goes right after the last stage begun, not at the end', () => {
  const { b } = steps([FEATURE, { op: 'stage', id: 'research', status: 'done', text: 'done' }, { op: 'stage', id: 'check', name: 'Quick check', status: 'run' }])
  const t = b.tasks[0]!
  expect(t.stages.map(s => `${s.id}:${s.status}`)).toEqual(['research:done', 'check:run', 'brief:ahead', 'proto:ahead', 'spec:ahead'])
  expect(deviations(t)).toBe(1)
  // Nothing begun yet: first. A substage: after its last begun sibling, else first under its parent.
  const first = steps([FEATURE, { op: 'stage', id: 'pre', name: 'Before all', status: 'run' }]).b.tasks[0]!
  expect(first.stages.map(s => s.id)).toEqual(['pre', 'research', 'brief', 'proto', 'spec'])
  const subs = steps([
    { ...FEATURE, stages: [{ id: 'p', name: 'P' }, { id: 'p1', name: 'P1', parent: 'p' }, { id: 'p2', name: 'P2', parent: 'p' }, { id: 'q', name: 'Q' }] },
    { op: 'stage', id: 'p1', status: 'done', text: 'x' },
    { op: 'stage', id: 'px', name: 'Extra sub', parent: 'p', status: 'run' },
    { op: 'stage', id: 'top', name: 'Extra top', status: 'ahead' },
  ]).b.tasks[0]!
  expect(subs.stages.map(s => s.id)).toEqual(['p', 'p1', 'px', 'p2', 'top', 'q'])
})

test('skipped needs a text; a note with a decision’s fields; a round with no id', () => {
  const sk = steps([FEATURE, { op: 'stage', id: 'research', status: 'skipped', text: 'research done last week' }]).b.tasks[0]!.stages[0]!
  expect({ status: sk.status, note: sk.note }).toEqual({ status: 'skipped', note: 'research done last week' })
  // Skipped with neither text nor reason: refused with a hint, the stage as it was (never «not marked»).
  const bare = apply(steps([FEATURE]).b, { op: 'stage', id: 'research', status: 'skipped' }, DAY(10, 0))
  expect({ isError: bare.isError, reply: bare.reply }).toEqual({
    isError: true,
    reply: 'op "stage" with status "skipped" needs `text`: why the stage is skipped, in one short line.',
  })
  // A reason, as older callers pass it, is still read.
  const old = steps([FEATURE, { op: 'stage', id: 'research', status: 'skipped', reason: 'not needed here' }]).b.tasks[0]!.stages[0]!
  expect({ status: old.status, note: old.note }).toEqual({ status: 'skipped', note: 'not needed here' })
  // A note with ref, by, options, replaces or upheld and no kind is a decision.
  let { b } = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' }])
  const refine = apply(b, { op: 'note', ref: 'D1', why: 'fits one screen' } as never, DAY(10, 0))
  expect(refine.reply.startsWith('Decision D1 updated.')).toBe(true)
  expect(refine.board.tasks[0]!.stages[1]!.items.length).toBe(1)
  const rewrite = apply(b, { op: 'note', ref: 'D1', by: 'agent', text: 'Tiers in one table, max 5' } as never, DAY(10, 0))
  expect(rewrite.isError).toBe(true)
  const added = apply(b, { op: 'note', by: 'agent', text: 'Five tiers at most' } as never, DAY(10, 0))
  expect(added.reply.startsWith('Decision D2 recorded.')).toBe(true)
  // A round with no id and no review loop at work: refused, with the loops to name.
  b = steps([{ ...FEATURE, stages: [...FEATURE.stages, { id: 'rev', name: 'Review', cycle: true }] as never }, { op: 'stage', id: 'brief', status: 'run' }]).b
  expect(apply(b, { op: 'round', verdict: 'PASS' }, DAY(10, 0)).reply).toBe('op "round": no review loop is at work; pass `id` of the review stage (rev).')
  b = apply(b, { op: 'stage', id: 'rev', status: 'run' }, DAY(10, 1)).board
  const r = apply(b, { op: 'round', verdict: 'PASS' }, DAY(10, 2))
  expect(r.board.tasks[0]!.stages.find(s => s.id === 'rev')!.cycle!.rounds.length).toBe(1)
})

test('a stage that is over passes over its substages never begun, and a task with every top-level stage over is finished', () => {
  const { b } = steps([
    {
      op: 'plan',
      task: 'f',
      title: 'Feature',
      stages: [
        { id: 'p', name: 'Prototype' },
        { id: 'p1', name: 'Screens', parent: 'p' },
        { id: 'p2', name: 'States', parent: 'p' },
        { id: 'p3', name: 'Polish', parent: 'p', optional: true },
        { id: 'q', name: 'Spec' },
      ],
    },
    { op: 'stage', id: 'p1', status: 'run' },
    { op: 'stage', id: 'p1', status: 'done', text: 'screens' },
    { op: 'stage', id: 'q', status: 'run' },
    { op: 'stage', id: 'q', status: 'done', text: 'spec v1' },
  ])
  const t = b.tasks[0]!
  // «Prototype» closed when «Spec» began: «States» never begun is missed, the optional «Polish» not needed.
  expect(t.stages.map(s => ({ id: s.id, status: s.status }))).toEqual([
    { id: 'p', status: 'done' },
    { id: 'p1', status: 'done' },
    { id: 'p2', status: 'missed' },
    { id: 'p3', status: 'skipped' },
    { id: 'q', status: 'done' },
  ])
  expect({ isOpen: isOpenTask(t), status: taskStatus(t), current: taskFor(b, 'current')?.id }).toEqual({ isOpen: false, status: 'done', current: undefined })
  // A parent marked done itself passes over its own substages the same way.
  const closed = steps([
    { op: 'plan', task: 'g', title: 'G', stages: [{ id: 'p', name: 'P' }, { id: 'p1', name: 'P1', parent: 'p' }, { id: 'p2', name: 'P2', parent: 'p' }] },
    { op: 'stage', id: 'p', status: 'run' },
    { op: 'stage', id: 'p', status: 'done', text: 'done without its parts' },
  ]).b.tasks[0]!
  expect(closed.stages.map(s => s.status)).toEqual(['done', 'missed', 'missed'])
})

test('a stage the agent skipped for its reason is grey on its open card; an optional one the map passed over is orange', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({
    op: 'plan',
    task: 'k',
    title: 'Skips',
    summary: 'x',
    stages: [{ id: 'a', name: 'Draft' }, { id: 'b', name: 'Extra look', optional: true }, { id: 'c', name: 'Legal check' }, { id: 'd', name: 'Publish' }],
  })
  await call({ op: 'stage', id: 'a', status: 'done', text: 'v1' })
  await call({ op: 'stage', id: 'c', status: 'skipped', text: 'no legal text on the page, so nothing for legal to check' })
  await call({ op: 'stage', id: 'd', status: 'run' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  for (const id of ['b', 'c']) await ui.press({ key: `open:s:k:${id}` })
  const planned = await ui.find({ type: 'Text', text: 'skipped: no legal text on the page, so nothing for legal to check' })
  expect([planned?.props.color, planned?.props.dimColor]).toEqual([undefined, true])
  const passed = await ui.find({ type: 'Text', text: 'skipped: not needed' })
  expect(passed?.props.color).toBe(ORANGE)
  await ui.unmount()
  // Taken up after all, the one the map passed over is no return.
  const { b } = steps([
    { op: 'plan', task: 'k', title: 'Skips', stages: [{ id: 'a', name: 'Draft' }, { id: 'b', name: 'Extra look', optional: true }, { id: 'c', name: 'Legal check' }] },
    { op: 'stage', id: 'c', status: 'run' },
    { op: 'stage', id: 'b', status: 'run' },
  ])
  expect([b.tasks[0]!.stages[1]!.isReturn, b.tasks[0]!.stages[1]!.isAutoClosed]).toEqual([undefined, undefined])
})

test('a stage skipped or removed on purpose takes its substages not begun with it, with its reason: no deviation, nothing «not marked»; taken up again, they come back', () => {
  setLang('en')
  const plan = {
    op: 'plan' as const,
    task: 'f',
    title: 'Feature',
    stages: [
      { id: 'r', name: 'Research' },
      { id: 'p', name: 'Prototype' },
      { id: 'p1', name: 'Screens', parent: 'p' },
      { id: 'p2', name: 'States', parent: 'p' },
      { id: 'q', name: 'Spec' },
    ],
  }
  const why = 'You chose a text spec, no prototype'
  const subs = (t: { stages: Stage[] }) => t.stages.filter(s => s.parent).map(s => `${s.status}: ${s.note ?? ''}`)
  const { b, last } = steps([
    plan,
    { op: 'stage', id: 'r', status: 'run' },
    { op: 'stage', id: 'r', status: 'done', text: 'sources' },
    { op: 'stage', id: 'p', status: 'skipped', text: why },
  ])
  const t = b.tasks[0]!
  expect(subs(t)).toEqual([`skipped: ${why}`, `skipped: ${why}`])
  expect(deviations(t)).toBe(0)
  expect(last.feed.filter(f => f.isWarn)).toEqual([])
  expect(last.reply).toBe('Shown on the map.')
  // Removed from the plan: the same, each substage removed with the stage's reason.
  const dropped = steps([plan, { op: 'plan', task: 'f', drop: [{ id: 'p', reason: why }] }]).b.tasks[0]!
  expect(dropped.stages.map(s => `${s.id}:${s.status}${s.isDropped ? ' removed' : ''}`)).toEqual(['r:ahead', 'p:skipped removed', 'p1:skipped removed', 'p2:skipped removed', 'q:ahead'])
  expect(deviations(dropped)).toBe(0)
  // Set skipped in a plan, as it stands: its substages too.
  const set = steps([{ ...plan, stages: plan.stages.map(s => (s.id === 'p' ? { ...s, status: 'skipped', text: why } : s)) }]).b.tasks[0]!
  expect(subs(set)).toEqual([`skipped: ${why}`, `skipped: ${why}`])
  // Taken up after all: the substages skipped with it are ahead again.
  const back = apply(b, { op: 'stage', id: 'p', status: 'run' }, DAY(10, 0)).board.tasks[0]!
  expect(subs(back)).toEqual(['ahead: ', 'ahead: '])
  // A substage begun before keeps its own state.
  const begun = steps([plan, { op: 'stage', id: 'p1', status: 'run' }, { op: 'stage', id: 'p1', status: 'done', text: 'two screens' }, { op: 'stage', id: 'p', status: 'skipped', text: why }]).b.tasks[0]!
  expect(subs(begun)).toEqual(['done: two screens', `skipped: ${why}`])
  // The map passing over a stage is no choice: its substages never begun were not marked.
  const passed = steps([plan, { op: 'stage', id: 'r', status: 'run' }, { op: 'stage', id: 'q', status: 'run' }]).b.tasks[0]!
  expect(passed.stages.filter(s => s.id.startsWith('p')).map(s => s.status)).toEqual(['missed', 'missed', 'missed'])
})

/** A feature whose prototype has two substages: the scenarios of substages that follow their stage start from it. */
const PROTO = {
  op: 'plan' as const,
  task: 'f',
  title: 'Feature',
  stages: [
    { id: 'r', name: 'Research' },
    { id: 'p', name: 'Prototype' },
    { id: 'p1', name: 'Screens', parent: 'p' },
    { id: 'p2', name: 'States', parent: 'p' },
    { id: 'q', name: 'Spec' },
  ],
}

/** Each stage as «id:status (note)». */
const statesOf = (t: { stages: Stage[] }) => t.stages.map(s => `${s.id}:${s.status}${s.note ? ` (${s.note})` : ''}`)

test('substages at work follow their stage: skipped or dropped with it, closed by the map once it is done; the task then finishes', () => {
  setLang('en')
  // Skipped while a substage runs: the substage is skipped with it, for its reason, with no deviation and no orange.
  const skipped = steps([
    PROTO,
    { op: 'stage', id: 'r', status: 'run' },
    { op: 'stage', id: 'r', status: 'done', text: 'sources' },
    { op: 'stage', id: 'p1', status: 'run' },
    { op: 'stage', id: 'p', status: 'skipped', text: 'You chose a text spec' },
  ])
  expect(statesOf(skipped.b.tasks[0]!)).toEqual([
    'r:done (sources)',
    'p:skipped (You chose a text spec)',
    'p1:skipped (You chose a text spec)',
    'p2:skipped (You chose a text spec)',
    'q:ahead',
  ])
  expect(deviations(skipped.b.tasks[0]!)).toBe(0)
  expect(skipped.last.reply).toBe('Shown on the map.')
  // The next stage starts and ends: nothing is left open, the task is finished.
  const fin = steps([{ op: 'stage', id: 'q', status: 'run' }, { op: 'stage', id: 'q', status: 'done', text: 'spec' }], skipped.b, DAY(10, 0))
  expect(fin.last.reply).not.toContain('marked by itself')
  expect({ status: taskStatus(fin.b.tasks[0]!), open: isOpenTask(fin.b.tasks[0]!) }).toEqual({ status: 'done', open: false })
  // Dropped from the plan while a substage waits: the same, removed with it.
  const dropped = steps([PROTO, { op: 'stage', id: 'p1', status: 'wait', text: 'a look' }, { op: 'plan', task: 'f', drop: [{ id: 'p', reason: 'not needed' }] }]).b.tasks[0]!
  expect(dropped.stages.filter(s => s.parent).map(s => `${s.status}${s.isDropped ? ' removed' : ''} (${s.note})`)).toEqual(['skipped removed (not needed)', 'skipped removed (not needed)'])
  expect(taskStatus(dropped)).toBe('ahead')
  // Marked done while a substage runs: the map closes it as it closes a stage left open, in orange, and says so.
  const done = steps([PROTO, { op: 'stage', id: 'p1', status: 'run' }, { op: 'stage', id: 'p', status: 'done', text: 'proto ok' }])
  const p1 = done.b.tasks[0]!.stages.find(s => s.id === 'p1')!
  // Its card names the stage that closed it: no «its» to read as yours or the agent's.
  expect({ status: p1.status, closed: isClosedByMap(p1), state: stateLine(p1, done.b.tasks[0]!) }).toEqual({
    status: 'done',
    closed: true,
    state: 'closed without a mark: “Prototype”, the stage it belongs to, was marked done',
  })
  withLang('ru', () => expect(stateLine(p1, done.b.tasks[0]!)).toBe('закрыт без отметки: этап «Prototype», в который он входит, отмечен готовым'))
  expect(done.last.feed.filter(f => f.kind === 'closed').map(f => f.text)).toEqual(['“Screens” closed without a mark: “Prototype” was marked done'])
  expect(done.last.reply).toContain('The map also marked by itself: «Screens» closed without a mark: «Prototype» was marked done')
  const fin2 = steps([{ op: 'stage', id: 'q', status: 'run' }, { op: 'stage', id: 'q', status: 'done', text: 'spec' }], done.b, DAY(10, 0)).b.tasks[0]!
  expect(taskStatus(fin2)).toBe('done')
  // Taken up again, the substage the map closed is no return.
  const again = ok(done.b, { op: 'stage', id: 'p1', status: 'run' }, DAY(10, 0))
  expect(again.feed.some(f => f.kind === 'return')).toBe(false)
})

test('substages skipped with their stage: taken up later they are no return and lose its reason; ahead again once it leaves skipped', () => {
  setLang('en')
  // Taken up after the stage was skipped: no return, no orange, the stage's reason gone from it.
  const { b, last } = steps([
    PROTO,
    { op: 'stage', id: 'r', status: 'done', text: 'sources' },
    { op: 'stage', id: 'p', status: 'skipped', text: 'not needed' },
    { op: 'stage', id: 'p1', status: 'run' },
  ])
  const t = b.tasks[0]!
  const p1 = t.stages.find(s => s.id === 'p1')!
  expect({ status: p1.status, note: p1.note, isReturn: p1.isReturn, state: stateLine(p1, t) }).toEqual({ status: 'run', note: undefined, isReturn: undefined, state: undefined })
  expect(last.feed.filter(f => f.isWarn)).toEqual([])
  expect(deviations(t)).toBe(0)
  const p1done = ok(b, { op: 'stage', id: 'p1', status: 'done' }, DAY(10, 0)).board.tasks[0]!
  expect(deviations(p1done)).toBe(0)
  // Skipped with a reason and a text: the substages take the text the stage keeps, and come back when it is taken up.
  const both = steps([PROTO, { op: 'stage', id: 'p', status: 'skipped', reason: 'no time', text: 'skipped for now' } as never]).b
  expect(statesOf(both.tasks[0]!).slice(1, 4)).toEqual(['p:skipped (skipped for now)', 'p1:skipped (skipped for now)', 'p2:skipped (skipped for now)'])
  expect(statesOf(ok(both, { op: 'stage', id: 'p', status: 'run' }, DAY(10, 0)).board.tasks[0]!).slice(2, 4)).toEqual(['p1:ahead', 'p2:ahead'])
  // Set back to ahead, whatever it becomes after: its substages are ahead, and starting one later is no return.
  const back = steps([
    PROTO,
    { op: 'stage', id: 'r', status: 'run' },
    { op: 'stage', id: 'p', status: 'skipped', text: 'no proto' },
    { op: 'stage', id: 'p', status: 'ahead' },
    { op: 'stage', id: 'p', status: 'run' },
    { op: 'stage', id: 'p1', status: 'run' },
  ])
  const tb = back.b.tasks[0]!
  expect(statesOf(tb).slice(2, 4)).toEqual(['p1:run', 'p2:ahead'])
  expect(tb.stages.find(s => s.id === 'p1')!.isReturn).toBeUndefined()
  // A plan that sets the stage skipped, then one that takes it out of skipped: the substages are ahead again.
  const planned = steps([
    { ...PROTO, stages: PROTO.stages.map(s => (s.id === 'p' ? { ...s, status: 'skipped' as const, text: 'no UI' } : s)) },
    { ...PROTO, stages: PROTO.stages.map(s => (s.id === 'p' ? { ...s, status: 'run' as const } : s)) },
  ]).b.tasks[0]!
  expect(statesOf(planned).slice(2, 4)).toEqual(['p1:ahead', 'p2:ahead'])
  // A substage skipped on its own keeps its own state when the stage comes back.
  const own = steps([PROTO, { op: 'stage', id: 'p1', status: 'skipped', text: 'one screen only' }, { op: 'stage', id: 'p', status: 'skipped', text: 'no proto' }, { op: 'stage', id: 'p', status: 'run' }]).b.tasks[0]!
  expect(statesOf(own).slice(2, 4)).toEqual(['p1:skipped (one screen only)', 'p2:ahead'])
})

test('a plan that sets a stage done closes its substages still at work and passes over those never begun, as a stage call does', () => {
  setLang('en')
  const set = steps([
    PROTO,
    { op: 'stage', id: 'p1', status: 'run' },
    { op: 'note', kind: 'need', text: 'which screens?' },
    { ...PROTO, stages: PROTO.stages.map(s => (s.id === 'p' ? { ...s, status: 'done' as const } : s)) },
  ])
  const p1 = set.b.tasks[0]!.stages.find(s => s.id === 'p1')!
  expect({ status: p1.status, closed: isClosedByMap(p1), state: stateLine(p1, set.b.tasks[0]!) }).toEqual({
    status: 'done',
    closed: true,
    state: 'closed without a mark: “Prototype”, the stage it belongs to, was marked done',
  })
  // Its request closes with it, in orange; the sibling never begun is passed over, as a stage call passes it over.
  expect(set.last.feed.map(f => f.kind).filter(k => k === 'closed' || k === 'needClosed' || k === 'missed')).toEqual(['closed', 'needClosed', 'missed'])
  expect(statesOf(set.b.tasks[0]!).slice(1, 4)).toEqual(['p:done', 'p1:done', 'p2:missed'])
  expect(set.last.reply).toContain('«Screens» closed without a mark: «Prototype» was marked done')
  const byStage = steps([PROTO, { op: 'stage', id: 'p1', status: 'run' }, { op: 'stage', id: 'p', status: 'done', text: 'ok' }])
  expect(statesOf(byStage.b.tasks[0]!).slice(2, 4)).toEqual(statesOf(set.b.tasks[0]!).slice(2, 4))
  // A plan that sets a stage done from the start, its substages never set: work done before the map, so they were done
  // with it, none missed and none left ahead under it, on the bar too (no grey slice); an optional one is not needed.
  const backfill = ok(
    { tasks: [] },
    {
      ...PROTO,
      stages: [
        { id: 'r', name: 'Research', status: 'done' },
        { id: 'p', name: 'Prototype', status: 'done' },
        { id: 'p1', name: 'Screens', parent: 'p' },
        { id: 'p2', name: 'States', parent: 'p', optional: true },
        { id: 'q', name: 'Spec', status: 'run' },
      ],
    },
    DAY(9, 0),
  ).board.tasks[0]!
  expect(statesOf(backfill)).toEqual(['r:done', 'p:done', 'p1:done', 'p2:skipped (not needed)', 'q:run'])
  expect(progressSvg(backfill, 300)).not.toContain(`fill="${BAR_COLOR.ahead}"`)
  expect(deviations(backfill)).toBe(0)
  expect((backfill.feed ?? []).filter(f => f.kind === 'missed')).toEqual([])
  // A later plan that sets the stage done passes over a substage never begun, as a stage call does.
  const later = steps([PROTO, { op: 'stage', id: 'r', status: 'run' }, { ...PROTO, stages: PROTO.stages.map(s => (s.id === 'p' ? { ...s, status: 'done' as const } : s)) }])
  expect(statesOf(later.b.tasks[0]!).slice(2, 4)).toEqual(['p1:missed', 'p2:missed'])
})

test('a substage taken up after its stage was skipped starts the stage again: no return, its reason gone, the others ahead', () => {
  setLang('en')
  const { b, last } = steps([
    PROTO,
    { op: 'stage', id: 'r', status: 'done', text: 'sources' },
    { op: 'stage', id: 'p', status: 'skipped', text: 'not needed' },
    { op: 'stage', id: 'p1', status: 'run' },
  ])
  const t = b.tasks[0]!
  expect(statesOf(t).slice(1, 4)).toEqual(['p:run', 'p1:run', 'p2:ahead'])
  expect(t.stages.find(s => s.id === 'p')!.isReturn).toBeUndefined()
  expect(last.feed.filter(f => f.isWarn)).toEqual([])
  expect(deviations(t)).toBe(0)
  // A substage skipped on its own before stays skipped, with its own reason.
  const own = steps([
    PROTO,
    { op: 'stage', id: 'p2', status: 'skipped', text: 'one state only' },
    { op: 'stage', id: 'p', status: 'skipped', text: 'not needed' },
    { op: 'stage', id: 'p1', status: 'wait', text: 'a look' },
  ]).b.tasks[0]!
  expect(statesOf(own).slice(1, 4)).toEqual(['p:run', 'p1:wait (a look)', 'p2:skipped (one state only)'])
  // The agent hears that the stage runs again and what to do with it.
  expect(last.reply).toContain('«Prototype» was skipped; it runs again since «Screens» was taken up: mark it done or skipped.')
})

test('a stage skipped and then changed: a plan that takes up a substage, a new skip or a drop, the stage itself taken up, an older saved shape', () => {
  setLang('en')
  const skipped = [PROTO, { op: 'stage' as const, id: 'r', status: 'done' as const, text: 'sources' }, { op: 'stage' as const, id: 'p', status: 'skipped' as const, text: 'text spec instead' }]
  // A plan that sets a substage at work does what a stage call does: the stage runs again, its reason gone, the
  // substages skipped with it ahead again, and the agent hears it.
  const viaPlan = steps([...skipped, { ...PROTO, stages: PROTO.stages.map(s => (s.id === 'p1' ? { ...s, status: 'run' as const } : s)) }])
  expect(statesOf(viaPlan.b.tasks[0]!).slice(1, 4)).toEqual(['p:run', 'p1:run', 'p2:ahead'])
  expect(viaPlan.last.reply).toContain('«Prototype» was skipped; it runs again since «Screens» was taken up: mark it done or skipped.')
  expect(deviations(viaPlan.b.tasks[0]!)).toBe(0)
  // Skipped again, for another reason, or dropped: the substages skipped with it follow.
  expect(statesOf(steps([...skipped, { op: 'stage', id: 'p', status: 'skipped', text: 'no time at all' }]).b.tasks[0]!).slice(1, 4)).toEqual([
    'p:skipped (no time at all)',
    'p1:skipped (no time at all)',
    'p2:skipped (no time at all)',
  ])
  const dropped = steps([...skipped, { op: 'plan', task: 'f', drop: [{ id: 'p', reason: 'out of scope' }] }]).b.tasks[0]!
  expect(dropped.stages.filter(s => s.parent === 'p').map(s => `${s.id}:${s.status}${s.isDropped ? ' dropped' : ''} (${s.note})`)).toEqual([
    'p1:skipped dropped (out of scope)',
    'p2:skipped dropped (out of scope)',
  ])
  // Taken up itself: the reason it was skipped for goes.
  const taken = steps([...skipped, { op: 'stage', id: 'p', status: 'run' }]).b.tasks[0]!
  expect(statesOf(taken).slice(1, 4)).toEqual(['p:run', 'p1:ahead', 'p2:ahead'])
  // Saved before substages carried the mark of being skipped with their stage: those never begun with its reason are
  // read as skipped with it.
  const old = normalizeTask({
    id: 'f',
    title: 'F',
    updatedAt: DAY(9, 0),
    lastMarkAt: DAY(9, 0),
    stages: [
      { id: 'r', name: 'Research', status: 'done', agents: [], items: [], note: 'ok' },
      { id: 'p', name: 'Prototype', status: 'skipped', note: 'text spec', agents: [], items: [] },
      { id: 'p1', name: 'Screens', parent: 'p', status: 'skipped', note: 'text spec', agents: [], items: [] },
      { id: 'p2', name: 'States', parent: 'p', status: 'skipped', note: 'text spec', agents: [], items: [] },
      { id: 'p3', name: 'Copy', parent: 'p', status: 'skipped', note: 'one line only', agents: [], items: [] },
    ],
  })!
  const up = ok({ tasks: [old], activeId: 'f' }, { op: 'stage', id: 'p1', status: 'run' }, DAY(10, 0)).board.tasks[0]!
  expect(statesOf(up).slice(1)).toEqual(['p:run', 'p1:run', 'p2:ahead', 'p3:skipped (one line only)'])
  expect(up.stages.find(s => s.id === 'p1')!.isReturn).toBeUndefined()
})

test('a spot check an older agent sends (`point`) is a round as any other: alone or after the rounds, counted and drawn alike', () => {
  setLang('en')
  const loop = { op: 'plan' as const, task: 'l', title: 'L', stages: [{ id: 'c', name: 'Check', cycle: true }] }
  const spot = steps([loop, { op: 'stage', id: 'c', status: 'run' }, { op: 'round', id: 'c', verdict: 'PASS', point: true }, { op: 'stage', id: 'c', status: 'done', text: 'ok' }]).b.tasks[0]!
  expect(cycleSummary(spot.stages[0]!)).toBe('1 round · last: PASS')
  expect(spot.stages[0]!.cycle!.rounds[0]).not.toHaveProperty('isPoint')
  const mixed = steps([loop, { op: 'stage', id: 'c', status: 'run' }, { op: 'round', id: 'c', verdict: 'REVISE', issues: 2 }, { op: 'round', id: 'c', verdict: 'PASS' }, { op: 'round', id: 'c', verdict: 'PASS', point: true }]).b.tasks[0]!
  expect(cycleSummary(mixed.stages[0]!)).toBe('3 rounds · last: PASS')
  expect(roundsText(mixed.stages[0]!)).toBe('↻ 2 · PASS · PASS')
  // A circle a round, no other shape.
  const pic = roundsSvg(mixed.stages[0]!, false, false).source
  expect(pic.match(/<circle /g)?.length).toBe(3)
  expect(pic).not.toContain('<rect')
  // The log says «round N» for it, and the loop's limit counts it.
  const capped = { ...loop, stages: [{ id: 'c', name: 'Check', cycle: true, maxRounds: 2 }] }
  const over = steps([capped, { op: 'stage', id: 'c', status: 'run' }, { op: 'round', id: 'c', verdict: 'REVISE', issues: 1 }, { op: 'round', id: 'c', verdict: 'PASS' }, { op: 'round', id: 'c', verdict: 'PASS', point: true }])
  expect(over.last.reply).toContain('Round 3 is over maxRounds 2.')
  expect(over.last.feed.map(f => f.text)).toContain('↻ “Check”, round 3: PASS')
  // A round an older file kept as a spot check reads as a round, its mark dropped.
  const old = normalizeTask({ ...JSON.parse(JSON.stringify(mixed)), stages: [{ ...mixed.stages[0]!, cycle: { rounds: [{ verdict: 'REVISE', issues: 1, at: 1 }, { verdict: 'PASS', isPoint: true, at: 2 }] } }] })!
  expect(old.stages[0]!.cycle!.rounds[1]).not.toHaveProperty('isPoint')
  expect(cycleSummary(old.stages[0]!)).toBe('2 rounds · last: PASS')
})

test('a loop marked done while its last round did not pass: the call stands, the reply says to run it again', () => {
  setLang('en')
  const loop = { ...FEATURE, stages: [...FEATURE.stages, { id: 'rev', name: 'Review', cycle: true }] } as never
  const { b } = steps([loop, { op: 'stage', id: 'rev', status: 'run' }, { op: 'round', id: 'rev', verdict: 'REVISE', issues: 2 }])
  const done = ok(b, { op: 'stage', id: 'rev', status: 'done', text: 'fixed' }, DAY(10, 0))
  expect(done.board.tasks[0]!.stages.find(s => s.id === 'rev')!.status).toBe('done')
  expect(done.reply).toContain(
    'The last round of «Review» is REVISE, yet the stage is now marked done. If fixes and another round follow, mark it run again (the map shows "fixing now") and done after a PASS round.',
  )
  const nudged = (verdict: string, issues?: number) => {
    const r = apply(b, { op: 'round', id: 'rev', verdict, ...(issues === undefined ? {} : { issues }) }, DAY(10, 0)).board
    return apply(r, { op: 'stage', id: 'rev', status: 'done', text: 'ok' }, DAY(10, 1)).reply.includes('yet the stage is now marked done')
  }
  // A verdict that passes, however the reviewer words it, says nothing; one that does not, in any case, nudges.
  expect(['PASS', 'APPROVED', 'OK', 'LGTM', 'Ship it'].map(v => nudged(v))).toEqual([false, false, false, false, false])
  expect(['FAIL', 'failed', 'Reject', 'BLOCKED', 'NO GO', 'no-go', 'revise'].map(v => nudged(v))).toEqual([true, true, true, true, true, true, true])
  // A passing verdict with major issues left nudges too, and says how many.
  expect(nudged('PASS', 2)).toBe(true)
  const withIssues = apply(b, { op: 'round', id: 'rev', verdict: 'APPROVED', issues: 1 }, DAY(10, 0)).board
  expect(apply(withIssues, { op: 'stage', id: 'rev', status: 'done', text: 'ok' }, DAY(10, 1)).reply).toContain('The last round of «Review» is APPROVED with 1 major issue, yet')
  // A spot check an older agent sends is a round as any other: the last one decides.
  const spot = apply(b, { op: 'round', id: 'rev', verdict: 'PASS', point: true }, DAY(10, 0)).board
  expect(apply(spot, { op: 'stage', id: 'rev', status: 'done', text: 'ok' }, DAY(10, 1)).reply).not.toContain('yet the stage')
  const passed = apply(apply(b, { op: 'round', id: 'rev', verdict: 'PASS' }, DAY(10, 0)).board, { op: 'round', id: 'rev', verdict: 'FAIL', point: true }, DAY(10, 1)).board
  expect(apply(passed, { op: 'stage', id: 'rev', status: 'done', text: 'ok' }, DAY(10, 2)).reply).toContain('The last round of «Review» is FAIL, yet')
  // Words that pass first, failing words further on: as the rule reads them.
  expect(['PASS, 0 failed', 'PASS; nothing blocked'].map(v => nudged(v))).toEqual([false, false])
  expect(['NEEDS REVISION', 'CHANGES REQUESTED', 'not pass'].map(v => nudged(v))).toEqual([true, true, true])
})

test('one rule says whether a round passed: the nudge, the colour of its dot, the caption and the summary all read it; the caption never counts the rounds left', () => {
  setLang('en')
  const r = (verdict: string, issues?: number) => isRoundPassing({ verdict, at: 0, ...(issues === undefined ? {} : { issues }) })
  // Words that pass, at the start, in any case.
  expect(['PASS', 'pass', 'Passed', 'APPROVED', 'approve', 'LGTM', 'OK', '✓ PASS', 'PASS, 0 failed', 'PASS; nothing blocked'].map(v => r(v))).toEqual(Array(10).fill(true))
  // Words that fail, anywhere.
  expect(['REVISE', 'NEEDS REVISION', 'FAIL', 'Rejected', 'BLOCKED', 'NO GO', 'no-go', 'CHANGES REQUESTED', 'not pass'].map(v => r(v))).toEqual(Array(9).fill(false))
  // Major issues fail a verdict that passes; anything else says neither.
  expect([r('PASS', 2), r('PASS', 0), r('Ship it'), r('Looks fine'), r('Okay'), r('Oktoberfest notes')]).toEqual([false, true, undefined, undefined, true, undefined])
  // A label before the verdict is skipped («Verdict:», «Overall:», «Result:»…); a label that is a verdict itself is read.
  expect(['Verdict: PASS', 'Overall: approved', '**Verdict:** PASS', 'Final verdict: LGTM', 'PASS: minor notes'].map(v => r(v))).toEqual(Array(5).fill(true))
  expect(['Verdict: REVISE', 'Result: FAIL', 'REVISE: 3 issues', 'Overall: changes requested'].map(v => r(v))).toEqual(Array(4).fill(false))
  expect([r('Verdict: see the notes'), r('Note: looks fine')]).toEqual([undefined, undefined])
  expect([verdictFill({ verdict: 'APPROVED', at: 0 }), verdictFill({ verdict: 'PASS', at: 0, issues: 1 }), verdictFill({ verdict: 'Ship it', at: 0 })]).toEqual([GREEN, SLATE, SLATE])
  // «Fixing now» only while the loop fails and the agent is at work, «fixes pending» while it is not: after a round
  // that passed, or one that says neither, nothing.
  const loop = { op: 'plan' as const, task: 'l', title: 'L', stages: [{ id: 'c', name: 'Check', cycle: true, maxRounds: 3 }] }
  const stageOf = (...rounds: { verdict: string; issues?: number }[]) =>
    steps([loop, { op: 'stage', id: 'c', status: 'run' }, ...rounds.map(x => ({ op: 'round' as const, id: 'c', ...x }))]).b.tasks[0]!.stages[0]!
  const caption = (...rounds: { verdict: string; issues?: number }[]) => cycleCaption(stageOf(...rounds), true)
  // The loop's limit (3 rounds) is the agent's business: no caption says how many rounds are left.
  expect(caption({ verdict: 'REVISE', issues: 2 })).toBe('Round 1: REVISE, 2 major issues · fixing now')
  expect(cycleCaption(stageOf({ verdict: 'REVISE', issues: 2 }), false)).toBe('Round 1: REVISE, 2 major issues · fixes pending')
  expect(caption({ verdict: 'REVISE', issues: 2 }, { verdict: 'PASS' })).toBe('Round 2: PASS')
  expect(caption({ verdict: 'Ship it' })).toBe('Round 1: Ship it')
  expect(caption({ verdict: 'PASS', issues: 1 })).toBe('Round 1: PASS, 1 major issue · fixing now')
  expect(caption({ verdict: 'Verdict: REVISE' })).toBe('Round 1: Verdict: REVISE · fixing now')
  expect(caption({ verdict: 'Verdict: PASS' })).toBe('Round 1: Verdict: PASS')
  withLang('ru', () => expect(cycleCaption(stageOf({ verdict: 'REVISE', issues: 2 }), false)).toContain('ждут правок'))
})

test('a title row shows up to five rounds; past five, the first two and the last two with a dash between; no round in orange past the limit, no slots for rounds left', () => {
  setLang('en')
  const loop = { op: 'plan' as const, task: 'l', title: 'L', stages: [{ id: 'c', name: 'Check', cycle: true, maxRounds: 8 }] }
  const stageOf = (...issues: number[]) =>
    steps([loop, { op: 'stage', id: 'c', status: 'run' }, ...issues.map(n => ({ op: 'round' as const, id: 'c', verdict: 'REVISE', issues: n }))]).b.tasks[0]!.stages[0]!
  expect([0, 1, 5, 6, 10].map(shownRounds)).toEqual([[], [0], [0, 1, 2, 3, 4], [0, 1, -1, 4, 5], [0, 1, -1, 8, 9]])
  expect(roundsText(stageOf(3, 2, 1, 1, 4))).toBe('↻ 3 · 2 · 1 · 1 · 4')
  const ten = stageOf(16, 22, 8, 6, 3, 8, 1, 1, 2, 2)
  expect(roundsText(ten)).toBe('↻ 16 · 22 – 2 · 2')
  const pic = roundsSvg(ten, true, false)
  // Four chips, one dash, the empty slot of the next round; none for rounds left, the limit of 8 is passed.
  expect([...pic.source.matchAll(/<text /g)].length).toBe(4)
  expect([...pic.source.matchAll(/<rect /g)].length).toBe(1)
  expect(pic.source).toContain('>16<')
  expect(pic.source).toContain('>22<')
  expect(pic.source).not.toContain('>8<')
  // Rounds 9 and 10 are past the limit of 8: no chip is orange for it, each is coloured by how it went.
  expect(pic.source).not.toContain(ORANGE)
  expect([...pic.source.matchAll(new RegExp(`fill="${SLATE}"`, 'g'))].length).toBe(4)
  // Within its limit, a loop at work draws only the slot of the next round: none for the rounds left.
  const two = roundsSvg(stageOf(3, 2), true, false)
  expect([...two.source.matchAll(/<circle /g)].length).toBe(3)
  expect(two.width).toBe(Math.round(((3 * 24 - 2) * 20) / 22))
  // The width of 4 chips, a dash and a slot, not of eleven slots.
  expect(pic.width).toBe(Math.round(((5 * 24 + 14 - 2) * 20) / 22))
})

// ── The model: decisions, replacements, reviews ──────────────────────────────

test('the model: a decision needs its author, gets a ref, and a note with that ref changes it', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  b = apply(b, { op: 'plan', task: 'p', title: 'Plan', stages: [{ id: 'a', name: 'Research' }, { id: 'b', name: 'Draft' }] }, 1).board
  b = apply(b, { op: 'stage', id: 'a', status: 'run' }, 2).board
  // No `by`: refused, the board left as it was.
  const before = JSON.stringify(b)
  for (const by of [undefined, 'me']) {
    const no = apply(b, { op: 'note', kind: 'decision', text: 'a short guide', ...(by ? { by: by as never } : {}) }, 3)
    expect(no.isError).toBe(true)
    expect(no.reply).toBe('A decision needs by: user or agent.')
    expect(no.board).toBe(b)
  }
  expect(JSON.stringify(b)).toBe(before)
  // A ref is given and told: the next D, past the highest.
  const first = apply(b, { op: 'note', kind: 'decision', text: 'a short guide', by: 'user' }, 4)
  expect(first.reply.startsWith('Decision D1 recorded.')).toBe(true)
  b = first.board
  const second = apply(b, { op: 'note', kind: 'decision', text: 'three sections', why: 'fits a page', by: 'agent' }, 5)
  expect(second.reply.startsWith('Decision D2 recorded.')).toBe(true)
  b = second.board
  // A ref names a decision recorded before: one the task lacks is refused, and the reply says to leave it out.
  for (const ref of ['lang', 'D7']) {
    const no = apply(b, { op: 'note', kind: 'decision', text: 'English first', by: 'agent', ref }, 6)
    expect({ isError: no.isError, reply: no.reply }).toEqual({
      isError: true,
      reply: `op "note": no ${ref} in this task: leave ref out to record a new decision. Decisions: D1, D2.`,
    })
  }
  b = apply(b, { op: 'note', kind: 'decision', text: 'English first', by: 'agent' }, 6).board
  b = apply(b, { op: 'note', id: 'b', kind: 'decision', text: 'plain words', by: 'agent' }, 7).board
  expect(apply(b, { op: 'note', kind: 'decision', text: 'one more', by: 'agent' }, 8).reply.startsWith('Decision D5 recorded.')).toBe(true)
  const decisions = () => b.tasks[0]!.stages.flatMap(s => s.items).filter(it => it.kind === 'decision')
  expect(decisions().map(it => it.ref).join()).toBe('D1,D2,D3,D4')
  // The same ref changes that decision where it stands: no second one, its time of record kept, no `by` needed.
  const upd = ok(b, { op: 'note', id: 'b', kind: 'decision', ref: 'D2', why: 'fits one screen', rejected: 'five sections' }, 9)
  expect(upd.reply.startsWith('Decision D2 updated.')).toBe(true)
  b = upd.board
  expect(decisions().length).toBe(4)
  const d2 = decisions().find(it => it.ref === 'D2')
  expect(d2).toEqual({ kind: 'decision', text: 'three sections', why: 'fits one screen', rejected: 'five sections', by: 'agent', ref: 'D2', at: 5 })
  // It stays in its stage; an empty text drops a reason.
  expect(b.tasks[0]!.stages[0]!.items.some(it => it.ref === 'D2')).toBe(true)
  b = apply(b, { op: 'note', kind: 'decision', ref: 'D2', rejected: '' }, 10).board
  expect(decisions().find(it => it.ref === 'D2')?.rejected).toBeUndefined()
  // What was decided, and who decided it, stay as recorded: a ref refines, a new decision replaces.
  const kept = JSON.stringify(b)
  const re = apply(b, { op: 'note', kind: 'decision', ref: 'D2', text: 'five sections', why: 'more room' }, 11)
  expect(re.isError).toBe(true)
  expect(re.reply).toBe(
    'op "note": D2 stays as decided: a ref changes only why, rejected and options. To change what was decided, record a new decision with replaces: D2.',
  )
  const who = apply(b, { op: 'note', kind: 'decision', ref: 'D2', by: 'user', why: 'the user said so' }, 11)
  expect(who.isError).toBe(true)
  expect(who.reply).toBe('op "note": who decided D2 stays as recorded (you); leave by out to refine it.')
  expect(JSON.stringify(b)).toBe(kept)
  // The same text and the same author again are no change.
  ok(b, { op: 'note', kind: 'decision', ref: 'D2', text: 'three sections', by: 'agent', why: 'fits' }, 12)
  // A decision's log entries say they are decisions; a ref that adds why or rejected details it, no change.
  expect(upd.feed.map(f => `${f.text} ${f.kind}`).join()).toBe('decision detailed: three sections decision')
  expect(b.tasks[0]!.feed!.filter(f => f.kind === 'decision').length).toBe(6)
  // Counted by author.
  expect(decisionCounts(b.tasks[0]!)).toEqual({ user: 1, agent: 3, none: 0 })
  expect(decisionCounts(b.tasks[0]!, 5)).toEqual({ user: 0, agent: 2, none: 0 })
})

test('the model: the board never drops a decision, and a task stored by 0.6 loads as it was', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  b = apply(b, { op: 'plan', task: 'big', title: 'Big', stages: [{ id: 's', name: 'S' }] }, 1).board
  for (let k = 0; k < 300; k++) {
    b = apply(
      b,
      k % 10 === 0
        ? { op: 'note', id: 's', kind: 'decision', text: `decision ${k}`, by: 'agent' }
        : { op: 'note', id: 's', kind: 'status', text: `note ${k} ${'y'.repeat(400)}` },
      2 + k,
    ).board
  }
  const small = fit(b)
  expect(JSON.stringify(small).length <= 90_000).toBe(true)
  const items = small.tasks[0]!.stages[0]!.items
  expect(items.filter(it => it.kind === 'decision').length).toBe(30)
  expect(items[items.length - 1]?.text.startsWith('note 299')).toBe(true)
  // A stage trimmed alone: open requests and every decision stay, then the latest 30.
  const many: CardItem[] = Array.from({ length: 60 }, (_, k) => ({ kind: k === 0 ? 'decision' : k === 1 ? 'need' : 'status', text: `i${k}`, by: k === 0 ? 'user' : undefined, at: k }) as CardItem)
  const trimmed = trimStage({ id: 's', name: 'S', status: 'run', agents: [], items: many })
  expect(trimmed.items.slice(0, 2).map(it => it.text).join()).toBe('i0,i1')
  expect(trimmed.items.length).toBe(32)
  // A request closed with its stage and still marked with no answer recorded stays too: its card shows it. One closed
  // with its answer goes with the older notes.
  const closedToo = many.map((it, k) =>
    k === 2 ? ({ ...it, kind: 'need', isDone: true, isClosedUnanswered: true } as CardItem) : k === 3 ? ({ ...it, kind: 'need', isDone: true } as CardItem) : it,
  )
  const kept2 = trimStage({ id: 's', name: 'S', status: 'run', agents: [], items: closedToo })
  expect(kept2.items.slice(0, 3).map(it => it.text).join()).toBe('i0,i1,i2')
  expect(kept2.items.some(it => it.text === 'i3')).toBe(false)
  expect(kept2.items.length).toBe(33)
  // A task too big even with its decisions cut short: the stages done keep their decisions, the requests their cards
  // show and their latest note, no subagents; a stage at work keeps its own. Under the limit, and the file gets it all
  // back, a decision's explanation too.
  const word = (k: number, n: number) => `w${k} `.padEnd(n, 'z')
  const stageOf = (k: number, status: 'done' | 'run'): Stage =>
    ({
      id: `s${k}`,
      name: `Stage ${k}`,
      status,
      agents: Array.from({ length: 10 }, (_, a) => ({ key: `a${k}-${a}`, label: word(a, 120), status: 'done', startedAt: 1, endedAt: 2 })),
      items: [
        ...Array.from({ length: 3 }, (_, d) => ({ kind: 'decision', ref: `D${k * 3 + d + 1}`, text: word(d, 150), why: word(d, 300), rejected: word(d, 300), by: 'agent', at: k * 100 + d, ...(d === 0 ? { explain: word(d, 500) } : {}) })),
        ...Array.from({ length: 30 }, (_, n) => ({ kind: 'status', text: `note ${k}.${n} ${word(n, 400)}`, at: k * 100 + 10 + n })),
      ],
    }) as unknown as Stage
  const huge: Task = { id: 'h', title: 'Huge', stages: [...Array.from({ length: 40 }, (_, k) => stageOf(k, 'done')), stageOf(40, 'run')], updatedAt: 1, feed: [] } as unknown as Task
  const cutDown = fit({ tasks: [huge], activeId: 'h' })
  expect(JSON.stringify(cutDown).length).toBeLessThanOrEqual(90_000)
  const ht = cutDown.tasks[0]!
  expect(ht.stages.flatMap(x => x.items).filter(it => it.kind === 'decision').length).toBe(123)
  expect(ht.stages[0]!.items.filter(it => it.kind === 'status').map(it => it.text.slice(0, 9))).toEqual(['note 0.29'])
  expect(ht.stages[0]!.agents.length).toBe(0)
  expect(ht.stages[40]!.items.filter(it => it.kind === 'status').length).toBe(30)
  expect(ht.stages[0]!.items[0]!.explain?.endsWith('…')).toBe(true)
  const back = uncut(ht, huge)
  expect(back.stages[0]!.items.filter(it => it.kind === 'status').length).toBe(30)
  expect(back.stages[0]!.agents.length).toBe(10)
  expect(back.stages[0]!.items.find(it => it.kind === 'decision')?.explain).toBe(word(0, 500))
  expect(back.stages[0]!.items.find(it => it.kind === 'decision')?.why).toBe(word(0, 300))
  // A stage still at work, or ahead, is left as it is.
  expect(quietStage(huge.stages[40]!)).toBe(huge.stages[40])
  // A review loop keeps every round: its figures, «N rounds» and «Round N», count them all.
  const rounds = Array.from({ length: 25 }, (_, k) => ({ at: k, verdict: 'REVISE' }))
  const loop = trimStage({ id: 'r', name: 'R', status: 'run', agents: [], items: [], cycle: { rounds } } as Stage)
  expect(loop.cycle?.rounds.length).toBe(25)
  // Decisions that alone keep a task too big are cut short, never dropped.
  let wordy: Board = apply({ tasks: [] }, { op: 'plan', task: 'w', title: 'Wordy', stages: [{ id: 's', name: 'S' }] }, 1).board
  for (let k = 0; k < 100; k++) {
    wordy = apply(wordy, { op: 'note', id: 's', kind: 'decision', text: `decision ${k}`, why: 'w'.repeat(1_500), by: 'agent' }, 2 + k).board
  }
  const fitted = fit(wordy)
  expect(JSON.stringify(fitted).length <= 90_000).toBe(true)
  const kept = fitted.tasks[0]!.stages[0]!.items
  expect(kept.length).toBe(100)
  expect(kept[99]?.text).toBe('decision 99')
  expect(kept[99]?.ref).toBe('D100')
  expect((kept[0]?.why?.length ?? 0) <= 120).toBe(true)

  // A task 0.6 wrote: no ref, no author, a time of 0, no documents, no log markers. It loads as it was, its
  // decisions named D1, D2 in the order they were recorded.
  const old = {
    id: 'old',
    title: 'Old',
    updatedAt: 5,
    lastMarkAt: 5,
    seenAt: 4,
    stages: [
      {
        id: 'x',
        name: 'X',
        status: 'done',
        agents: [],
        items: [
          { kind: 'decision', text: 'we go', at: 0 },
          { kind: 'decision', text: 'keep it', by: 'po', at: 3 },
        ],
      },
    ],
    feed: [{ at: 3, text: 'decision: we go', stage: 'x' }],
  }
  const t = normalizeTask(JSON.parse(JSON.stringify(old)))!
  const named = JSON.parse(JSON.stringify(old))
  named.stages[0].items[0].ref = 'D1'
  named.stages[0].items[1].ref = 'D2'
  expect(t).toStrictEqual(named as never)
  const jr = journal(t)
  expect({ user: jr.user.length, agent: jr.agent.length, none: jr.none.length }).toEqual({ user: 1, agent: 0, none: 1 })
  // «New» is only the agent's, while you were away: the user's own and those with no author never are.
  expect(jr.none[0]?.isNew).toBe(false)
  expect(jr.user[0]?.isNew).toBe(false)
  expect(journal(t, -1).user[0]?.isNew).toBe(false)
})

test('the model: a decision replaces another, carries its options, and a review round challenges decisions', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = ok(b, i, at)
    b = r.board
    return r
  }
  step({ op: 'plan', task: 'p', title: 'Plan', stages: [{ id: 'a', name: 'Research' }, { id: 'r', name: 'Review', cycle: true }] }, 1)
  step({ op: 'stage', id: 'a', status: 'run' }, 2)
  step({ op: 'note', kind: 'decision', text: 'cache for an hour', by: 'agent', options: [{ label: 'an hour', chosen: true }, { label: 'a day', description: 'fewer calls' }, { label: '' }] }, 3)
  step({ op: 'note', kind: 'decision', text: 'retry twice', by: 'agent' }, 4)
  const items = () => b.tasks[0]!.stages[0]!.items
  // Options as the agent gives them: `chosen` is stored as `isChosen`; one with no label is dropped; at most six.
  expect(items()[0]!.options).toEqual([{ label: 'an hour', isChosen: true }, { label: 'a day', description: 'fewer calls' }])
  const many = apply(b, { op: 'note', kind: 'decision', text: 'm', by: 'agent', options: Array.from({ length: 9 }, (_, k) => ({ label: `o${k}` })) }, 4)
  expect(many.board.tasks[0]!.stages[0]!.items[2]!.options?.length).toBe(6)

  // Refused, the board left as it was: an unknown ref, `replaces` on a decision already recorded, on a status.
  const no = apply(b, { op: 'note', kind: 'decision', text: 'x', by: 'agent', replaces: 'D9' }, 5)
  expect({ isError: no.isError, reply: no.reply, isBoardKept: no.board === b }).toEqual({
    isError: true,
    reply: 'op "note": no decision D9 to replace. Decisions: D1, D2.',
    isBoardKept: true,
  })
  expect(apply(b, { op: 'note', kind: 'decision', ref: 'D2', text: 'x', by: 'agent', replaces: 'D1' }, 5).reply).toContain('D2 stays as decided')
  expect(apply(b, { op: 'note', kind: 'status', text: 'x', replaces: 'D1' }, 5).isError).toBe(true)

  // A round challenges decisions: an unknown ref refuses the round; a known one is marked; the rest of the review kept.
  expect(apply(b, { op: 'round', id: 'r', verdict: 'REVISE', disputes: ['D1', 'D7'] }, 6).reply).toBe('op "round": no decision D7 in this task. Decisions: D1, D2.')
  const round = step({ op: 'round', id: 'r', verdict: 'REVISE', issues: 2, text: 'two gaps', checked: 'brief v2', who: 'two reviewers', fixed: 'both gaps closed', disputes: ['D1', 'D2', 'D1'] }, 6)
  expect(round.reply).toContain('Challenged: D1, D2')
  // What was checked and who checked it are no longer kept: only what was fixed.
  expect(b.tasks[0]!.stages[1]!.cycle!.rounds[0]).toEqual({ verdict: 'REVISE', issues: 2, note: 'two gaps', at: 6, fixed: 'both gaps closed', disputes: ['D1', 'D2'] })
  expect({ disputedAt: items()[0]!.disputedAt, isChallenged: isChallenged(items()[0]!), isSecondRinged: isRinged(items()[1]!) }).toEqual({
    disputedAt: 6,
    isChallenged: true,
    isSecondRinged: true,
  })

  // D3 replaces D1: D1 is out of force with when and by which, its question settled; D3 wears no ring: orange is for a challenge.
  const rep = step({ op: 'note', kind: 'decision', text: 'cache for a day', by: 'user', replaces: 'D1' }, 7)
  expect(rep.reply.startsWith('Decision D3 recorded; it replaces D1.')).toBe(true)
  const d1 = items()[0]!
  expect({ replacedBy: d1.replacedBy, replacedAt: d1.replacedAt, isChallenged: isChallenged(d1), isInForce: isInForce(d1), isRinged: isRinged(d1) }).toEqual({
    replacedBy: 'D3',
    replacedAt: 7,
    isChallenged: false,
    isInForce: false,
    isRinged: false,
  })
  const d3 = items().find(it => it.ref === 'D3')!
  expect({ replaces: d3.replaces, isRinged: isRinged(d3) }).toEqual({ replaces: 'D1', isRinged: false })
  expect(apply(b, { op: 'note', kind: 'decision', text: 'y', by: 'agent', replaces: 'D1' }, 8).reply).toBe('op "note": D1 is replaced already, by D3; replace that one instead.')

  // Counts and the log hold the decisions in force; the replaced wait apart; replacements are counted from a time.
  const t = b.tasks[0]!
  expect(decisionCounts(t)).toEqual({ user: 1, agent: 1, none: 0 })
  expect(journal(t).agent.map(x => x.item.ref).join()).toBe('D2')
  expect(replacedOf(t).map(x => x.item.ref).join()).toBe('D1')
  expect(replacementsSince(t, 6).map(x => `${x.old.text} → ${x.now?.text}`).join()).toBe('cache for an hour → cache for a day')
  expect(replacementsSince(t, 7).length).toBe(0)

  // Options change with the decision's ref; an empty list drops them.
  step({ op: 'note', kind: 'decision', ref: 'D3', options: [{ label: 'a day', chosen: true }] }, 9)
  expect(items().find(it => it.ref === 'D3')!.options).toEqual([{ label: 'a day', isChosen: true }])
  step({ op: 'note', kind: 'decision', ref: 'D3', options: [] }, 10)
  expect(items().find(it => it.ref === 'D3')!.options).toBeUndefined()

  // Read back from a file as written: the stages with their new fields kept as they are.
  expect(normalizeTask(JSON.parse(JSON.stringify(b.tasks[0])))?.stages).toEqual(b.tasks[0]!.stages)

  // The labels a form's answer chose: one whole label; for a multi-select, labels joined by commas, a comma inside one too.
  expect(chosenLabels('Wiki', ['Wiki', 'PDF'], false)).toEqual(['Wiki'])
  expect(chosenLabels('Wiki, PDF', ['Wiki', 'PDF'], false)).toBeUndefined()
  expect(chosenLabels('Intro, Setup, step by step', ['Intro', 'Setup, step by step', 'FAQ'], true)).toEqual(['Intro', 'Setup, step by step'])
  expect(chosenLabels('Intro,FAQ', ['Intro', 'FAQ'], true)).toEqual(['Intro', 'FAQ'])
  expect(chosenLabels('Intro and more', ['Intro', 'FAQ'], true)).toBeUndefined()
})

test('a ref refines a decision; what was decided and who decided it never change in place', () => {
  const { b } = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'Base: Wiki', by: 'user' }])
  const r = apply(b, { op: 'note', kind: 'decision', ref: 'D1', text: 'Base: PDF', why: 'prints better', by: 'agent' }, DAY(12, 0))
  expect(r.isError).toBe(true)
  expect(r.reply).toContain('To change what was decided, record a new decision with replaces: D1.')
  expect(r.board).toBe(b)
  const it = b.tasks[0]!.stages[1]!.items[0]!
  expect({ text: it.text, by: it.by }).toEqual({ text: 'Base: Wiki', by: 'user' })
  // Changing it means a new decision that replaces it: counted, and «Changed» for whoever was away.
  const since = DAY(9, 30)
  const next = apply(b, { op: 'note', kind: 'decision', text: 'Base: PDF', why: 'prints better', by: 'agent', replaces: 'D1' }, DAY(12, 0)).board
  const c = decisionCounts(next.tasks[0]!, since)
  expect({ agent: c.agent, replaced: replacementsSince(next.tasks[0]!, since).length }).toEqual({ agent: 1, replaced: 1 })
  // An author for a decision that had none is no refinement either.
  const none = { ...b, tasks: [{ ...b.tasks[0]!, stages: b.tasks[0]!.stages.map(s => ({ ...s, items: s.items.map(x => ({ ...x, by: undefined })) })) }] }
  expect(apply(none, { op: 'note', kind: 'decision', ref: 'D1', by: 'agent' }, DAY(12, 0)).isError).toBe(true)
})

test('a challenge is settled by a replacing decision or by keeping it; a form can replace; a link after the fact', () => {
  // Kept after review: the agent's own, with why; the reply says so, the log too.
  let { b } = steps([
    FEATURE,
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'decision', text: 'Keep tiers in one table', by: 'agent' },
    { op: 'note', kind: 'decision', text: 'Base: Wiki', by: 'user' },
  ])
  const round = apply(b, { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D1', 'D2'] }, DAY(10, 0))
  expect(round.reply).toContain('Challenged: D1. Settle it with a new decision with replaces: D1, or keep it: ref D1, upheld: true, why.')
  expect(round.reply).toContain(
    'D2 is the user\'s decision: ask them with AskUserQuestion with metadata {source: "decision", replaces: "D2"}, or keep it: ref D2, upheld: true, why.',
  )
  b = round.board
  const no = ok(b, { op: 'note', kind: 'decision', ref: 'D1', upheld: true, why: 'x' } as never, DAY(10, 1))
  const kept = apply(b, { op: 'note', ref: 'D1', upheld: true, why: 'the reviewer misread the table' } as never, DAY(10, 1))
  expect(kept.reply.startsWith('Decision D1 kept after review.')).toBe(true)
  expect(kept.feed.map(f => f.text).join()).toBe('decision kept after review: Keep tiers in one table')
  b = kept.board
  const d1 = () => b.tasks[0]!.stages[1]!.items[0]!
  expect({ isChallenged: isChallenged(d1()), upheldAt: d1().upheldAt, why: d1().why }).toEqual({
    isChallenged: false,
    upheldAt: DAY(10, 1),
    why: 'the reviewer misread the table',
  })
  // A later round that challenges it again: challenged again.
  b = apply(b, { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D1'] }, DAY(10, 5)).board
  expect(isChallenged(d1())).toBe(true)
  // Upheld with no challenge, or on a ref that does not exist: refused.
  const fresh = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'x', by: 'agent' }]).b
  expect(apply(fresh, { op: 'note', ref: 'D1', upheld: true } as never, DAY(10, 0)).reply).toBe('op "note": no review challenges D1 now; upheld settles a challenge.')
  expect(apply(fresh, { op: 'note', ref: 'D9', upheld: true } as never, DAY(10, 0)).isError).toBe(true)

  // A form replaces the user's challenged decision: metadata.replaces.
  const q = { question: 'Which base?', header: 'Base', options: [{ label: 'Wiki' }, { label: 'PDF' }], multiSelect: false }
  const rec = recordForm(b, { questions: [q], metadata: { source: 'decision', replaces: 'D2' } }, { answers: { 'Which base?': 'PDF' } }, DAY(11, 0), 'f')
  expect({ refs: rec.refs, replaced: rec.replaced }).toEqual({ refs: ['D3'], replaced: 'D2' })
  const t = rec.board.tasks[0]!
  const all = t.stages.flatMap(s => s.items)
  const d2 = all.find(x => x.ref === 'D2')!
  expect({ replacedBy: d2.replacedBy, isChallenged: isChallenged(d2), d3Replaces: all.find(x => x.ref === 'D3')?.replaces }).toEqual({
    replacedBy: 'D3',
    isChallenged: false,
    d3Replaces: 'D2',
  })
  expect(journal(t).user.map(x => x.item.ref)).toEqual(['D3'])
  // A form that names a ref it cannot replace records the decision on its own, and says why.
  const bad = recordForm(rec.board, { questions: [q], metadata: { source: 'decision', replaces: 'D2' } }, { answers: { 'Which base?': 'Wiki' } }, DAY(11, 5), 'f')
  expect({ refs: bad.refs, replaced: bad.replaced, replaceProblem: bad.replaceProblem }).toEqual({
    refs: ['D4'],
    replaced: undefined,
    replaceProblem: 'D2 is replaced already',
  })

  // A decision recorded on its own is linked afterwards: ref + replaces, once.
  let c = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'Base: Wiki', by: 'user' }]).b
  c = recordForm(c, { questions: [q], metadata: { source: 'decision' } }, { answers: { 'Which base?': 'PDF' } }, DAY(10, 0), 'f').board
  const link = apply(c, { op: 'note', kind: 'decision', ref: 'D2', replaces: 'D1' }, DAY(10, 1))
  expect(link.reply.startsWith('Decision D2 now replaces D1.')).toBe(true)
  const ci = link.board.tasks[0]!.stages.flatMap(s => s.items)
  expect({ replacedBy: ci[0]!.replacedBy, replaces: ci[1]!.replaces, yours: journal(link.board.tasks[0]!).user.length }).toEqual({
    replacedBy: 'D2',
    replaces: 'D1',
    yours: 1,
  })
  ok(link.board, { op: 'note', ref: 'D2', replaces: 'D1' } as never, DAY(10, 2))
  expect(apply(link.board, { op: 'note', ref: 'D1', replaces: 'D2' } as never, DAY(10, 2)).isError).toBe(true)
})

test('a round’s covers marks the decisions it looked at; without covers nothing is marked; the card says only the challenge, in orange; a why given on keeping shows as the why', EN, async ($, on) => {
  let { b } = steps([
    { ...FEATURE, stages: [...FEATURE.stages, { id: 'rev', name: 'Review', cycle: true }] as never },
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'decision', text: 'one', by: 'agent' },
    { op: 'note', kind: 'decision', text: 'two', by: 'agent' },
    { op: 'note', kind: 'decision', text: 'three', by: 'agent' },
  ])
  b = apply(b, { op: 'round', id: 'rev', verdict: 'PASS' }, DAY(10, 0)).board
  expect(b.tasks[0]!.stages.flatMap(s => s.items).some(x => x.reviewedAt)).toBe(false)
  expect(apply(b, { op: 'round', id: 'rev', verdict: 'PASS', covers: ['D9'] }, DAY(10, 1)).reply).toContain('no decision D9 in this task')
  b = apply(b, { op: 'round', id: 'rev', verdict: 'REVISE', covers: ['D1', 'D2'], disputes: ['D2'] }, DAY(10, 2)).board
  const ds = b.tasks[0]!.stages[1]!.items
  expect(ds.map(x => ({ ref: x.ref, reviewVerdict: x.reviewVerdict, isChallenged: isChallenged(x) }))).toEqual([
    { ref: 'D1', reviewVerdict: 'REVISE', isChallenged: false },
    { ref: 'D2', reviewVerdict: undefined, isChallenged: true },
    { ref: 'D3', reviewVerdict: undefined, isChallenged: false },
  ])
  expect(b.tasks[0]!.stages.find(s => s.id === 'rev')!.cycle!.rounds.at(-1)?.covers).toEqual(['D1', 'D2'])

  // On the card: «challenged in review» in orange; neither «✓ checked in review» nor «kept after review», the review's
  // own business. The agent's decisions under their heading, newest first, the challenged one in its place.
  const { call, sent } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'g', title: 'G', stages: [{ id: 'a', name: 'A' }, { id: 'r', name: 'Review', cycle: true }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  for (const text of ['one', 'two', 'three']) await call({ op: 'note', kind: 'decision', text, by: 'agent' })
  await call({ op: 'round', id: 'r', verdict: 'PASS', covers: ['D1', 'D2', 'D3'], disputes: ['D2', 'D3'] })
  await call({ op: 'note', ref: 'D3', upheld: true, why: 'stays' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:g:a' })
  // «three» had no why of its own: the why it was kept with is its why now, and the card shows it.
  expect(await linesFrom(ui, /^THE AGENT DECIDED ON ITS OWN · 3$/, 4)).toEqual([
    'THE AGENT DECIDED ON ITS OWN · 3',
    '09:05 three · why: stays',
    '09:04 two · challenged in review',
    '09:03 one',
  ])
  expect((await ui.find({ type: 'Text', text: /^ · challenged in review$/ }))?.props.color).toBe(ORANGE)
  expect(await ui.find({ type: 'Text', text: /checked in review|kept after review|The agent decided/ })).toBeUndefined()
  // «?» tells the agent it was kept after review, without saying the same why twice.
  await ui.press({ key: 'q:d:g:a:D3' })
  await ui.input({ key: 'ex:d:g:a:D3', text: 'why?', submit: true } as never)
  expect(sent.at(-1)).toContain('“three · why: stays; kept after review (recorded on the map at 09:05)”')
  await ui.unmount()
})

test('a decision kept after review keeps its own why; why it was kept goes only to «?», not on the card or while you were away', EN, async ($, on) => {
  // The model: `why` stays as decided; why it was kept goes apart, and fills `why` only where there was none.
  let { b } = steps([
    FEATURE,
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'decision', text: 'No POS support', by: 'agent', why: 'too few shops use it' },
    { op: 'note', kind: 'decision', text: 'One table', by: 'agent' },
    { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D1', 'D2'] },
  ])
  b = ok(b, { op: 'note', ref: 'D1', upheld: true, why: 'nobody asked for POS' }, DAY(10, 0)).board
  b = ok(b, { op: 'note', ref: 'D2', upheld: true, why: 'reads at a glance' }, DAY(10, 1)).board
  const [d1, d2] = b.tasks[0]!.stages[1]!.items
  expect([d1!.why, d1!.upheldWhy, d2!.why, d2!.upheldWhy]).toEqual(['too few shops use it', 'nobody asked for POS', 'reads at a glance', 'reads at a glance'])
  expect(d1!.upheldAt).toBe(DAY(10, 0))

  // The pane: the card says the decision's own why, not that it was kept; while you were away counts none kept.
  const { call, clock, sent } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'k', title: 'Kept', stages: [{ id: 'a', name: 'Brief' }, { id: 'r', name: 'Review', cycle: true }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'No POS support', by: 'agent', why: 'too few shops use it' })
  await call({ op: 'stage', id: 'a', status: 'done', text: 'v1' })
  await call({ op: 'stage', id: 'r', status: 'run' })
  await call({ op: 'round', id: 'r', verdict: 'REVISE', issues: 1, disputes: ['D1'] })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'note', ref: 'D1', upheld: true, why: 'nobody asked for POS' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // A decision kept meanwhile is no news: no decisions line while you were away.
  expect(await awayTitle(ui)).toBeDefined()
  expect(await ui.find({ key: 'awaydec:k' })).toBeUndefined()
  await ui.press({ key: 'open:s:k:a' })
  await drawn(ui, /^09:03 No POS support · why: too few shops use it$/)
  await ui.unmount()

  // A later review looks at it and does not challenge it: the card still says neither, while «?» sends both, as the
  // agent needs them.
  await call({ op: 'round', id: 'r', verdict: 'PASS', covers: ['D1'] })
  const after = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await after.find({ key: 'awaydec:k' })).toBeUndefined()
  // The card stays open as you left it.
  await drawn(after, /^09:03 No POS support · why: too few shops use it$/)
  expect(await after.find({ type: 'Text', text: /checked in review|kept after review/ })).toBeUndefined()
  await after.press({ key: 'q:d:k:a:D1' })
  await after.input({ key: 'ex:d:k:a:D1', text: 'why both?', submit: true } as never)
  expect(sent.at(-1)).toContain('No POS support · why: too few shops use it; kept after review: nobody asked for POS; ✓ checked in review (recorded on the map at 09:03)')
  await after.unmount()
  // The model says the same; a review that came before the challenge is not said.
  const covered = ok(b, { op: 'round', id: 'brief', verdict: 'PASS', covers: ['D1'] }, DAY(11, 0)).board.tasks[0]!.stages[1]!.items[0]!
  expect([isUpheldShown(covered), isReviewShown(covered)]).toEqual([true, true])
  const early = { ...covered, reviewedAt: DAY(9, 30) }
  expect([isUpheldShown(early), isReviewShown(early)]).toEqual([true, false])
  withLang('ru', () => {
    expect(t('decision.upheldWhy', { why: 'x' })).toBe('оставлено после ревью: x')
  })
})

test('a later round that looks at a challenged decision and does not challenge it again settles it; the reply names both kinds; the card says nothing of the review', EN, async ($, on) => {
  let { b } = steps([
    FEATURE,
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' },
    { op: 'note', kind: 'decision', text: 'Five tiers at most', by: 'agent' },
  ])
  b = apply(b, { op: 'round', id: 'brief', verdict: 'REVISE', issues: 2, disputes: ['D1', 'D2'] }, DAY(10, 0)).board
  const r = apply(b, { op: 'round', id: 'brief', verdict: 'PASS', issues: 0, covers: ['D1', 'D2'], disputes: ['D2'] }, DAY(10, 30))
  const [d1, d2] = r.board.tasks[0]!.stages[1]!.items
  expect({ d1: isChallenged(d1!), d2: isChallenged(d2!), ringed: isRinged(d1!) }).toEqual({ d1: false, d2: true, ringed: false })
  expect(r.reply).toContain(
    'Shown on the map. D1 is settled: this review looked at it and did not challenge it again. D2 is still challenged: settle it with a new decision with replaces: D2, or keep it: ref D2, upheld: true, why.',
  )
  // Challenged again, all of them: one sentence names them once; challenged now and still, apart; yours, as yours.
  const both = apply(b, { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D1', 'D2'] }, DAY(10, 30)).reply
  expect(both).toContain('D1, D2 are still challenged: settle each with a new decision with replaces, or keep it: ref, upheld: true, why.')
  expect(both).not.toContain('Challenged:')
  const withNew = apply(ok(b, { op: 'note', kind: 'decision', text: 'Two columns', by: 'agent' }, DAY(10, 10)).board, { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D3', 'D1'] }, DAY(10, 30))
  expect(withNew.reply).toContain('Challenged: D3; still challenged: D1. Settle each with a new decision with replaces: its ref, or keep it: ref, upheld: true, why.')
  const yours = ok(b, { op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' }, DAY(10, 10)).board
  const twice = apply(apply(yours, { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D3'] }, DAY(10, 20)).board, { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D3'] }, DAY(10, 30))
  expect(twice.reply).toContain('D3 is the user\'s decision, still challenged: ask them with AskUserQuestion with metadata {source: "decision", replaces: "D3"}, or keep it: ref D3, upheld: true, why.')
  // A round from before the challenge settles nothing: the covers must come after it.
  const again = apply(r.board, { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D1'] }, DAY(11, 0)).board
  expect(isChallenged(again.tasks[0]!.stages[1]!.items[0]!)).toBe(true)

  // On the card: the decision alone, settled; no «✓ checked in review», no orange.
  const { call } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' })
  await call({ op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D1'] })
  await call({ op: 'round', id: 'brief', verdict: 'PASS', covers: ['D1'] })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:f:brief' })
  await drawn(ui, /^09:03 Tiers in one table$/)
  expect(await ui.find({ type: 'Text', text: /checked in review/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /challenged in review/ })).toBeUndefined()
  await ui.unmount()
})

test('the protocol refuses upheld without why and a ref the task lacks, and says what to do instead', () => {
  setLang('en')
  const { b } = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' }, { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D1'] }])
  const no = apply(b, { op: 'note', ref: 'D1', upheld: true }, DAY(10, 0))
  expect({ isError: no.isError, reply: no.reply }).toEqual({ isError: true, reply: 'op "note": upheld needs why: one line on why D1 stays as decided (ref D1, upheld: true, why).' })
  const blank = apply(b, { op: 'note', ref: 'D1', upheld: true, why: '  ' }, DAY(10, 0))
  expect(blank.isError).toBe(true)
  const unknown = apply(b, { op: 'note', ref: 'D7', why: 'it reads better' }, DAY(10, 0))
  expect({ isError: unknown.isError, reply: unknown.reply }).toEqual({ isError: true, reply: 'op "note": no D7 in this task: leave ref out to record a new decision. Decisions: D1.' })
  // The description says what id a request's close takes and what a round's text is.
  expect(DESCRIPTION).toContain('need_done (id: n1… or text: the start of an open one; with neither, the only one open; ref: the decision that answered it; before marking its stage done). For other kinds id: the stage')
  expect(DESCRIPTION).toContain('text (the main remarks, one line)')
})

test('a ref that adds why, rejected or options details a decision, a replacement changes it; a call that changes nothing writes nothing', () => {
  setLang('en')
  const { b } = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'Three sections', by: 'agent' }, { op: 'note', kind: 'decision', text: 'Two sections', by: 'agent' }])
  const detailed = apply(b, { op: 'note', ref: 'D1', why: 'fits a page' }, DAY(10, 0))
  expect(detailed.feed.map(f => f.text)).toEqual(['decision detailed: Three sections'])
  expect(detailed.reply.startsWith('Decision D1 updated.')).toBe(true)
  expect(apply(detailed.board, { op: 'note', ref: 'D1', why: 'fits a page' }, DAY(10, 1)).feed).toEqual([])
  expect(apply(b, { op: 'note', ref: 'D2', replaces: 'D1' }, DAY(10, 0)).feed.map(f => f.text)).toEqual(['decision changed: “Two sections” · instead of: “Three sections”'])
  // A new decision that replaces another says so in the same words, not as a decision of its own.
  expect(apply(b, { op: 'note', kind: 'decision', text: 'One section', by: 'agent', replaces: 'D2' }, DAY(10, 0)).feed.map(f => f.text)).toEqual([
    'decision changed: “One section” · instead of: “Two sections”',
  ])
  // A ref that changes nothing says so.
  expect(apply(detailed.board, { op: 'note', ref: 'D1', why: 'fits a page' }, DAY(10, 1)).reply.startsWith('Decision D1: nothing to change.')).toBe(true)
  withLang('ru', () => {
    expect(apply(b, { op: 'note', ref: 'D1', rejected: 'one long page' }, DAY(10, 0)).feed.map(f => f.text)).toEqual(['решение дополнено: Three sections'])
  })
})

// ── Requests and forms ───────────────────────────────────────────────────────

test('reminders: a form answered while a stage waits; a skill brings its stages into the plan', EN, async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (_, e) => $.tool.run(e))
  on('tool.run', { tool: 'AskUserQuestion' }, () => ({ result: 'answered' }) as never)
  on('skill.prompt', (_, e) => ({ text: e.text }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const call = (input: Record<string, unknown>) => $.tool.call({ tool: TOOL, tool_use_id: `t${Math.random()}`, ...input } as never)

  const sk = await $.skill.prompt({
    skill: 'demo-skill',
    text: 'Steps.\n```map-stages\nintro: Intro\nproto: Prototype\nfinal: Summary\n```\nMore text follows.',
    frontmatter: {},
    source: 'user',
  } as never)
  expect(sk.text).toContain('Process map stages of this skill')
  expect(sk.text).not.toContain('```map-stages')
  const plan = await call({ op: 'plan', task: 'demo', title: 'Demo', stages: [{ id: 'intro', name: 'Intro' }, { id: 'mine', name: 'Mine' }] })
  expect(JSON.stringify(plan)).toContain('Added from the skill')

  await call({ op: 'stage', id: 'intro', status: 'wait', text: 'pick a base' })
  // What the model reads after the result: a plugin's own `$.tool.call` drops it, so the run is asked directly.
  const r = (await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [{ question: 'Which base?', header: 'Base' }] } as never)) as { context?: string[] }
  // A stage waits and no request is open: the reminder says to move the stage on, not to close a request.
  expect(r.context).toEqual(['Process map: open for the user: stage «Intro» waits for the user. If this answer was what it waited for, mark the stage run or done.'])
  await call({ op: 'note', kind: 'need', id: 'intro', text: 'the base: Wiki or PDF' })
  const r2 = (await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: 'q2', questions: [{ question: 'Which base?', header: 'Base' }] } as never)) as { context?: string[] }
  expect(r2.context).toEqual([
    'Process map: open for the user: request n1 «the base: Wiki or PDF». If this form answered request n1: need_done id n1, then mark the stage run or done.',
  ])
})

test('a form you answer goes on the map: a decision form as your decision with its options, your own words too; any other answer as an answer', EN, async ($, on) => {
  let reply: Record<string, unknown> = {}
  on('tool.run', { tool: 'AskUserQuestion' }, (_, e) =>
    ('deny' in reply ? reply : { result: { questions: (e as { questions?: unknown }).questions, ...reply } }) as never,
  )
  const { call, files } = await startPane($, on, DAY(11, 0))
  const BASE = {
    question: 'Which base for the guide?',
    header: 'Base',
    multiSelect: false,
    options: [{ label: 'Wiki', description: 'easy to edit' }, { label: 'PDF', description: 'prints well' }, { label: 'Both' }],
  }
  const PARTS = { question: 'Which parts go in?', header: 'Parts', multiSelect: true, options: [{ label: 'Intro' }, { label: 'Setup, step by step' }, { label: 'FAQ' }] }
  const ask = async (input: Record<string, unknown>, answer: Record<string, unknown>) => {
    reply = answer
    return $.tool.run({ tool: 'AskUserQuestion', tool_use_id: `f${Math.random()}`, questions: [BASE], ...input } as never) as Promise<{ context?: readonly string[] }>
  }
  const DECIDE = { metadata: { source: 'decision' } }
  const items = () => (JSON.parse(files.get('C:/r/g/progress.json') ?? '{"stages":[]}').stages as Stage[]).flatMap(s => s.items)
  const shown = () => items().map(({ at: _, ...it }) => it)

  // No task on the map: nothing recorded, nothing told.
  const none = await ask(DECIDE, { answers: { [BASE.question]: 'Wiki' } })
  expect(JSON.stringify(none)).not.toContain('Process map')

  await call({ op: 'plan', task: 'g', title: 'Guide', file: 'C:/r/g/STATUS.md', stages: [{ id: 'a', name: 'Research' }, { id: 'b', name: 'Draft' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  // A decision form (the source in any case): your decision, every option with the chosen one flagged, a ref, a line for the agent.
  const told = await ask({ metadata: { source: 'Decision' } }, { answers: { [BASE.question]: 'Wiki' } })
  expect(told.context).toEqual([
    "Process map: recorded the user's decision D1 from the form (stage «Research»). Add why with op note kind decision ref D1. Do not record it again.",
  ])
  // A multi-select: every part matches a label, a label with a comma in it too.
  const multi = await ask({ ...DECIDE, questions: [PARTS] }, { answers: { [PARTS.question]: 'Intro, Setup, step by step' } })
  expect(multi.context?.[0]).toContain("recorded the user's decision D2 from the form")
  // A plain form: an answer, nothing told.
  const plain = await ask({}, { answers: { [BASE.question]: 'PDF' } })
  expect(JSON.stringify(plain)).not.toContain('recorded the user')
  // A decision form answered in your own words: your decision as you put it, no option chosen; the agent hears its ref.
  const own = await ask(DECIDE, { answers: { [BASE.question]: 'A wiki page plus a PDF' } })
  expect(own.context?.[0]).toContain("recorded the user's decision D3 from the form")
  const typed = await ask({}, { answers: {}, response: 'Let us talk first' })
  expect(JSON.stringify(typed)).not.toContain('recorded the user')
  // Each given in a form, decisions too: a request open before it closes as answered by it.
  expect(shown()).toEqual([
    {
      kind: 'decision',
      text: 'Base — Wiki',
      by: 'user',
      ref: 'D1',
      options: [{ label: 'Wiki', description: 'easy to edit', isChosen: true }, { label: 'PDF', description: 'prints well' }, { label: 'Both' }],
      isFormAnswer: true,
    },
    {
      kind: 'decision',
      text: 'Parts — Intro, Setup, step by step',
      by: 'user',
      ref: 'D2',
      options: [{ label: 'Intro', isChosen: true }, { label: 'Setup, step by step', isChosen: true }, { label: 'FAQ' }],
      isFormAnswer: true,
    },
    // Your answers, apart from the agent's answers to your questions.
    { kind: 'answer', id: 'n1', text: 'Which base for the guide? — PDF', isFormAnswer: true },
    {
      kind: 'decision',
      text: 'Base — A wiki page plus a PDF',
      by: 'user',
      ref: 'D3',
      options: [{ label: 'Wiki', description: 'easy to edit' }, { label: 'PDF', description: 'prints well' }, { label: 'Both' }],
      isFormAnswer: true,
    },
    { kind: 'answer', id: 'n2', text: 'Which base for the guide? — Let us talk first', isFormAnswer: true },
  ])

  // Left out: a subagent's form, a dismissed one, one the idle timeout answered, one turned into more questions.
  const answered = { answers: { [BASE.question]: 'PDF' } }
  const skipped = [
    await ask({ ...DECIDE, agentId: 'a1' }, answered),
    await ask(DECIDE, { deny: 'The user dismissed the form.' }),
    await ask(DECIDE, { ...answered, afkTimeoutMs: 60_000 }),
    await ask(DECIDE, { ...answered, followUp: true }),
  ]
  expect(JSON.stringify(skipped)).not.toContain('recorded the user')
  expect(items().length).toBe(5)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The head shows no decision until its list opens; there, yours, no options.
  expect(await ui.find({ type: 'Text', text: /Base — Wiki/ })).toBeUndefined()
  expect((await ui.find({ key: 'hs:g:decu' }))?.props.label).toBe('Your decisions · 3 ▸')
  await ui.press({ key: 'hs:g:decu' })
  await drawn(ui, /^11:02 Base — Wiki · Research/)
  expect(await ui.find({ key: 'opt:d:g:a:D1' })).toBeUndefined()
  // The card: your call under your heading, its options behind a toggle of its own, the chosen first, the rest dimmed.
  await ui.press({ key: 'open:s:g:a' })
  await drawn(ui, /^11:02 Base — Wiki$/)
  expect(await ui.find({ type: 'Text', text: /You decided: / })).toBeUndefined()
  // Your answers in forms under a heading of their own, not under the agent's answers to your questions.
  await drawn(ui, /^YOUR FORM ANSWERS$/)
  expect(await ui.find({ type: 'Text', text: /^ANSWERS TO YOUR QUESTIONS$/ })).toBeUndefined()
  await drawn(ui, /^Which base for the guide\? — PDF$/)
  expect((await ui.find({ key: 'opt:d:g:a:D1' }))?.props.label).toBe('Options · 3 ▸')
  expect(await ui.find({ type: 'Text', text: /^✓ Wiki/ })).toBeUndefined()
  await ui.press({ key: 'opt:d:g:a:D1' })
  await drawn(ui, /^✓ Wiki — easy to edit$/)
  await drawn(ui, /^· PDF — prints well$/)
  await drawn(ui, /^· Both$/)
  expect((await ui.find({ key: 'opt:d:g:a:D1~1' }))?.props.label).toBe('Options · 3 ▾')
  // Each decision's options open on their own.
  expect(await ui.find({ type: 'Text', text: /^✓ Intro$/ })).toBeUndefined()
  await ui.unmount()
})

test('what waits for the user, one rule: a stage that waits on its own request is named once, as the request', () => {
  setLang('en')
  const { b } = steps([
    { ...FEATURE, stages: [...FEATURE.stages, { id: 'sub', name: 'Spec draft', parent: 'spec' }] },
    { op: 'stage', id: 'brief', status: 'wait', text: 'the base to pick' },
    { op: 'note', id: 'brief', kind: 'need', text: 'pick the base in the form' },
    { op: 'stage', id: 'sub', status: 'wait', text: 'the tiers to confirm' },
    { op: 'stage', id: 'spec', status: 'wait', text: 'its draft' },
  ])
  const t = b.tasks[0]!
  // The brief's own request names it; the substage that waits names its parent's wait.
  expect(waitingFor(t).map(x => (x.item ? `request ${x.item.text}` : `stage ${x.stage.id}`))).toEqual(['request pick the base in the form', 'stage sub'])
  // The pane's «needed from you» lists the same.
  expect(needsOfAll(b, { needs: [], status: 'idle', seenAt: 0, asked: [] }).map(x => x.text)).toEqual(['pick the base in the form', 'the tiers to confirm'])
  // The reply to the agent says so too, a request by its id.
  expect(apply(b, { op: 'note', kind: 'status', text: 's' }, DAY(10, 0)).reply).toContain('Open for the user: stage «Spec draft» waits for the user; request n1 «pick the base in the form».')
})

test('a decision form answered in your own words is your decision, and the agent hears its ref', EN, async ($, on) => {
  formsAnswer(on, () => ({ answers: { [BASE_Q.question]: 'Neither: a shared drive' } }))
  const { call } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  const r = (await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: 'q2', questions: [BASE_Q], metadata: { source: 'decision' } } as never)) as { context?: string[] }
  expect(r.context).toEqual([
    "Process map: recorded the user's decision D1 from the form (stage «Brief»). Add why with op note kind decision ref D1. Do not record it again.",
  ])
  // In the model: your words as the decision, every option listed and none chosen.
  const { b } = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }])
  const rec = recordForm(b, { questions: [BASE_Q], metadata: { source: 'decision' } }, { answers: { [BASE_Q.question]: 'Neither: a shared drive' } }, DAY(10, 0), 'f')
  const it = rec.board.tasks[0]!.stages[1]!.items[0]!
  expect({ refs: rec.refs, answers: rec.answers, yours: journal(rec.board.tasks[0]!).user.length }).toEqual({ refs: ['D1'], answers: 0, yours: 1 })
  expect({ text: it.text, by: it.by, chosen: it.options?.filter(o => o.isChosen).length }).toEqual({ text: 'Base — Neither: a shared drive', by: 'user', chosen: 0 })
  // Words typed in place of the options of a one-question decision form: your decision too.
  const typed = recordForm(b, { questions: [BASE_Q], metadata: { source: 'decision' } }, { answers: {}, response: 'Ask the team first' }, DAY(10, 0), 'f')
  expect(typed.board.tasks[0]!.stages[1]!.items.map(x => ({ kind: x.kind, text: x.text }))).toEqual([{ kind: 'decision', text: 'Base — Ask the team first' }])
})

test('a decision form with your own note: the note is kept as yours, and the agent is asked for why only where there is none', EN, async ($, on) => {
  const TWO = [BASE_Q, { question: 'How many tiers?', header: 'Tiers', multiSelect: false, options: [{ label: 'Three' }, { label: 'Five' }] }]
  formsAnswer(on, () => ({
    answers: { [BASE_Q.question]: 'PDF', 'How many tiers?': 'Three' },
    annotations: { [BASE_Q.question]: { notes: 'Our sales team prints everything' } },
  }))
  const { call } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  const r = (await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: 'q3', questions: TWO, metadata: { source: 'decision' } } as never)) as { context?: string[] }
  expect(r.context).toEqual([
    "Process map: recorded the user's decisions D1 «Base — PDF», D2 «Tiers — Three» from the form (stage «Brief»). The user's own note is kept on D1. Add why with op note kind decision ref D2. Do not record them again.",
  ])
  // The agent's why goes beside your note; the card shows both.
  await call({ op: 'note', kind: 'decision', ref: 'D1', why: 'PDF is easier to share' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:f:brief' })
  await drawn(ui, /^09:02 Base — PDF · why: PDF is easier to share · your note: Our sales team prints everything$/)
  await ui.unmount()
})

test('a text cut short for the agent never keeps half of a character: an emoji at the cut is left out whole', () => {
  setLang('en')
  /** Half of a character outside the basic plane, with no other half beside it. */
  const half = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/
  const a = 'a'.repeat(58)
  // The emoji's two halves stand at 59 and 60: a cut to 60 (59 and «…») would split it.
  const text = `${a}🙂 and more`
  expect(cutText(text, 60)).toBe(`${a}…`)
  expect(cutText(text, 61)).toBe(`${a}🙂…`)
  expect(oneLine(text, 60)).toBe(`${a}…`)
  expect(firstLine(`# ${text}`, 60)).toBe(`${a}…`)
  // As the agent hears it: the request named in need_done's reply.
  const { b } = steps([FEATURE, { op: 'stage', id: 'research', status: 'run' }, { op: 'note', kind: 'need', text }])
  const r = apply(b, { op: 'note', kind: 'need_done', id: 'n1' }, DAY(10, 0)).reply
  expect([r, half.test(r)]).toEqual([`Closed 1 request: n1 «${a}…».`, false])
  // A text read back from a stored map, longer than the map keeps.
  const long = normalizeTask({ id: 'x', title: `${'b'.repeat(198)}🙂🙂`, stages: [{ id: 's', name: 'S', status: 'run', items: [{ kind: 'status', at: 1, text: `${'c'.repeat(1998)}🙂🙂` }] }] })!
  expect(half.test(long.stages[0]!.items[0]!.text)).toBe(false)
})

test('requests by id: the reply names it, need_done closes by id or text, the only one alone, refuses a guess among several', () => {
  const { b, last } = steps([
    FEATURE,
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'need', text: 'pick the base' },
  ])
  expect(last.reply).toBe('Request n1 recorded; once it is answered, close it with need_done and id n1. Open for the user: request n1 «pick the base».')
  // The only one open: closed with no id.
  const one = apply(b, { op: 'note', kind: 'need_done' }, DAY(10, 0))
  expect(one.reply).toBe('Closed 1 request: n1 «pick the base».')
  // Two open: no guess; the list says which.
  const two = apply(b, { op: 'note', kind: 'need', text: 'confirm the tiers' }, DAY(10, 0)).board
  const guess = apply(two, { op: 'note', kind: 'need_done' }, DAY(10, 1))
  expect({ isError: guess.isError, reply: guess.reply }).toEqual({
    isError: true,
    reply: 'op "note" need_done: 2 requests are open; name the one to close with id. Open: n1 «pick the base» (stage brief); n2 «confirm the tiers» (stage brief).',
  })
  expect(apply(two, { op: 'note', kind: 'need_done', id: 'n2' }, DAY(10, 1)).reply).toBe('Closed 1 request: n2 «confirm the tiers». Open for the user: request n1 «pick the base».')
  expect(apply(two, { op: 'note', kind: 'need_done', text: 'pick' }, DAY(10, 1)).reply).toBe('Closed 1 request: n1 «pick the base». Open for the user: request n2 «confirm the tiers».')
  // A text that starts more than one: none is closed, the reply lists them, as with neither id nor text.
  const three = apply(two, { op: 'note', kind: 'need', text: 'pick the format' }, DAY(10, 1)).board
  const both = apply(three, { op: 'note', kind: 'need_done', text: 'pick' }, DAY(10, 2))
  expect({ isError: both.isError, reply: both.reply }).toEqual({
    isError: true,
    reply: 'op "note" need_done: 2 open requests start with «pick»; name the one to close with id. Open: n1 «pick the base» (stage brief); n3 «pick the format» (stage brief).',
  })
  expect(waitingFor(three.tasks[0]!).map(x => x.item?.id)).toEqual(['n1', 'n2', 'n3'])
  // A text that is one request's whole text closes that one, though another starts with it.
  const longer = apply(three, { op: 'note', kind: 'need', text: 'pick the base of the guide' }, DAY(10, 2)).board
  expect(apply(longer, { op: 'note', kind: 'need_done', text: 'pick the base' }, DAY(10, 3)).reply).toBe(
    'Closed 1 request: n1 «pick the base». Open for the user: requests n2 «confirm the tiers», n3 «pick the format», n4 «pick the base of the guide».',
  )
  expect(apply(longer, { op: 'note', kind: 'need_done', text: 'pick the base of' }, DAY(10, 3)).reply).toBe(
    'Closed 1 request: n4 «pick the base of the guide». Open for the user: requests n1 «pick the base», n2 «confirm the tiers», n3 «pick the format».',
  )
  // A stage's id, as older callers pass it, closes that stage's requests.
  expect(apply(two, { op: 'note', kind: 'need_done', id: 'brief', text: 'confirm' }, DAY(10, 1)).reply).toBe('Closed 1 request: n2 «confirm the tiers». Open for the user: request n1 «pick the base».')
  // Closed already, or no such request: refused with what is open.
  const closed = apply(two, { op: 'note', kind: 'need_done', id: 'n2' }, DAY(10, 1)).board
  expect(apply(closed, { op: 'note', kind: 'need_done', id: 'n2' }, DAY(10, 2)).reply).toBe('op "note" need_done: request n2 is closed already. Open: n1 «pick the base» (stage brief).')
  // Another task's open requests are named too.
  const other = apply(two, { op: 'plan', task: 'g', title: 'Side task', stages: [{ id: 'a', name: 'Check' }] }, DAY(10, 3)).board
  const side = apply(other, { op: 'note', kind: 'need', text: 'the access' }, DAY(10, 4))
  expect(side.reply).toBe(
    'Request n1 recorded; once it is answered, close it with need_done task g and id n1. Open for the user: request n1 «the access». Also open in «Feature» (task f): requests n1 «pick the base», n2 «confirm the tiers».',
  )
})

test('a request never closes in silence: closed with its stage, it says so in orange, and the agent hears what to do', () => {
  setLang('en')
  const closedOf = (feed: { kind?: string; text: string; isWarn?: boolean }[]) => feed.filter(f => f.kind === 'needClosed').map(f => `${f.text}${f.isWarn ? ' (orange)' : ''}`)
  const told =
    'Request n1 «pick the screens» closed with the stage, no answer recorded. If the user answered it in a form: need_done id n1 ref the decision the form recorded; in the chat: record it as their decision (by: user), then need_done id n1 ref it. If you settled it yourself: record a decision (by: agent), then need_done id n1 ref it. Otherwise ask again in the same words.'
  // Marked done with the request open.
  const done = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'need', text: 'pick the screens' }, { op: 'stage', id: 'brief', status: 'done', text: 'v1' }])
  expect(closedOf(done.last.feed)).toEqual(['question closed with its stage, no answer recorded: “pick the screens” (orange)'])
  expect(done.last.reply).toContain(told)
  expect(done.last.reply).not.toContain('marked by itself')
  expect(waitingFor(done.b.tasks[0]!)).toEqual([])
  // A request closed so is no deviation: the stage did not leave the plan.
  expect(done.last.feed.filter(f => ['missed', 'return', 'closed', 'offPlan'].includes(f.kind ?? ''))).toEqual([])
  // Closed by the map when the next stage starts.
  const next = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'need', text: 'pick the screens' }, { op: 'stage', id: 'proto', status: 'run' }])
  expect(closedOf(next.last.feed)).toEqual(['question closed with its stage, no answer recorded: “pick the screens” (orange)'])
  expect(next.last.reply).toContain(`The map also marked by itself: «Brief» closed without a mark: «Prototype» started. ${told}`)
  // On a substage, when its stage is skipped, or marked done while the substage still runs.
  const sub = [PROTO, { op: 'stage' as const, id: 'r', status: 'done' as const, text: 'ok' }, { op: 'stage' as const, id: 'p1', status: 'run' as const }, { op: 'note' as const, id: 'p1', kind: 'need' as const, text: 'pick the screens' }]
  const skipped = steps([...sub, { op: 'stage', id: 'p', status: 'skipped', text: 'not needed after all' }])
  expect(closedOf(skipped.last.feed)).toEqual(['question closed with its stage, no answer recorded: “pick the screens” (orange)'])
  expect(skipped.last.reply).toContain(told)
  expect(closedOf(steps([...sub, { op: 'stage', id: 'p', status: 'done', text: 'ok' }]).last.feed)).toHaveLength(1)
  // Dropped from the plan, or set done by a plan as it stands.
  expect(closedOf(steps([...sub, { op: 'plan', task: 'f', drop: [{ id: 'p', reason: 'no UI' }] }]).last.feed)).toHaveLength(1)
  const set = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'need', text: 'pick the screens' }, { ...FEATURE, stages: FEATURE.stages.map(x => (x.id === 'brief' ? { ...x, status: 'done' as const } : x)) }])
  expect(closedOf(set.last.feed)).toHaveLength(1)
  // In the interface's language.
  withLang('ru', () => {
    expect(closedOf(steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'need', text: 'pick the screens' }, { op: 'stage', id: 'brief', status: 'done', text: 'v1' }]).last.feed)).toEqual([
      'вопрос закрыт вместе с этапом, ответ не отмечен: «pick the screens» (orange)',
    ])
  })
})

test('the map never guesses what answered a request: one open when its stage closes is marked so, whatever was answered meanwhile', () => {
  setLang('en')
  const marked = (t: { stages: Stage[] }) => t.stages.flatMap(s => s.items).filter(it => it.isClosedUnanswered).map(it => it.id)
  // Two requests, then a decision form about one of them: both stay marked when the next stage starts.
  const two = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'need', text: 'pick the base' }, { op: 'note', kind: 'need', text: 'confirm the tiers' }])
  const decided = recordForm(two.b, { questions: [BASE_Q], metadata: { source: 'decision' } }, { answers: { [BASE_Q.question]: 'Wiki' } }, DAY(9, 10))
  const next = ok(decided.board, { op: 'stage', id: 'proto', status: 'run' }, DAY(9, 11))
  expect(marked(next.board.tasks[0]!)).toEqual(['n1', 'n2'])
  expect(next.reply).not.toContain('marked answered')
  expect(next.reply).toContain('Request n1 «pick the base» closed with the stage, no answer recorded. If the user answered it in a form: need_done id n1 ref the decision the form recorded;')
  expect(next.reply).toContain('Request n2 «confirm the tiers» closed with the stage, no answer recorded. If the user answered it in a form: need_done id n2 ref the decision the form recorded;')
  // A plain form's answer, a request on another stage than the form, a decision of the user's about something else:
  // none closes a request as answered.
  const asked = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'need', text: 'pick the base' }])
  const plain = recordForm(asked.b, { questions: [BASE_Q] }, { answers: { [BASE_Q.question]: 'PDF' } }, DAY(9, 10))
  expect(marked(ok(plain.board, { op: 'stage', id: 'brief', status: 'done', text: 'v1' }, DAY(9, 11)).board.tasks[0]!)).toEqual(['n1'])
  const said = steps([{ op: 'note', kind: 'decision', text: 'Badge in red', by: 'user' }, { op: 'stage', id: 'brief', status: 'done', text: 'v1' }], asked.b, DAY(9, 10))
  expect(marked(said.b.tasks[0]!)).toEqual(['n1'])
  expect(waitingFor(said.b.tasks[0]!)).toEqual([])
  // Each closing is in the log in orange, naming its request by id.
  expect(said.b.tasks[0]!.feed?.filter(f => f.kind === 'needClosed').map(f => [f.need, f.isWarn])).toEqual([['n1', true]])
  // A decision recorded after the close takes no mark off either: the reply says what is still marked and how.
  const later = ok(said.b, { op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' }, DAY(9, 20))
  expect(marked(later.board.tasks[0]!)).toEqual(['n1'])
  expect(later.reply).toBe('Decision D2 recorded. Still marked as closed with no answer: n1 «pick the base». If D2 answers it: need_done id n1 ref D2.')
  // Nor a decision of the user's in another task.
  const other = ok(said.b, { op: 'plan', task: 'g', title: 'Side task', stages: [{ id: 'a', name: 'Check' }] }, DAY(9, 30)).board
  const there = ok(other, { op: 'note', task: 'g', kind: 'decision', text: 'Ship on Monday', by: 'user' }, DAY(9, 31))
  expect(marked(there.board.tasks.find(x => x.id === 'f')!)).toEqual(['n1'])
})

test('a request closed with its stage while you were away shows among the events and on the line, in orange', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'm', title: 'Money', summary: 'x', stages: [{ id: 'p4', name: 'Progress bar' }, { id: 'p5', name: 'Copy' }] })
  await call({ op: 'stage', id: 'p4', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'show the amount left or only the percent?' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'p4', status: 'done', text: 'the bar' })
  await call({ op: 'stage', id: 'p5', status: 'run' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^While you were away/)
  await ui.press({ key: 'awayev:m' })
  const row = await ui.find({ type: 'Text', text: /^• question closed with its stage, no answer recorded: “show the amount left or only the percent\?”$/ })
  expect(row?.props.color).toBe(ORANGE)
  // The line counts it too, in orange, apart from the stages: no stage left the plan.
  const part = await ui.find({ type: 'Text', text: '! 1 question closed with no answer recorded' })
  expect(part?.props.color).toBe(ORANGE)
  // It is not waiting for you any more: «needed from you» does not list it.
  expect(await ui.find({ type: 'Text', text: /^show the amount left or only the percent\?$/ })).toBeUndefined()
  await ui.unmount()
})

test('a request closed with its stage and no answer recorded keeps its mark on itself, never read again from the log’s words', () => {
  setLang('en')
  const { b } = steps([
    FEATURE,
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'need', text: 'pick the screens' },
    { op: 'note', kind: 'need', text: 'the logo file' },
    { op: 'note', kind: 'need_done', text: 'the logo' },
    { op: 'stage', id: 'brief', status: 'done', text: 'v1' },
  ])
  const items = (x: { stages: Stage[] }) => x.stages.flatMap(s => s.items.map(it => `${it.id} ${it.text}${it.isClosedUnanswered ? ' (closed, no answer)' : ''}`))
  // The one closed with the stage; the one you saw closed by the agent is not.
  expect(items(b.tasks[0]!)).toEqual(['n1 pick the screens (closed, no answer)', 'n2 the logo file'])
  const read = (t: unknown) => normalizeTask(JSON.parse(JSON.stringify(t)))!
  // Answered, then asked again in the same words and closed again: only the new one is marked, after a read too.
  const again = steps(
    [
      { op: 'note', kind: 'need_done', id: 'n1' },
      { op: 'stage', id: 'brief', status: 'run' },
      { op: 'note', kind: 'need', text: 'pick the screens' },
      { op: 'note', kind: 'need', text: 'pick the screens and the logo' },
      { op: 'stage', id: 'proto', status: 'run' },
    ],
    b,
    DAY(10, 0),
  ).b.tasks[0]!
  const marks = ['n1 pick the screens', 'n2 the logo file', 'n3 pick the screens (closed, no answer)', 'n4 pick the screens and the logo (closed, no answer)']
  expect(items(again)).toEqual(marks)
  expect(items(read(again))).toEqual(marks)
  expect(items(read(read(again)))).toEqual(marks)
})

test('a task saved before log entries named their request: each entry is matched once, to the latest request it quotes asked by then', () => {
  setLang('en')
  // As an older version wrote it: no marks on the requests, entries with no request id, an older wording.
  const old = {
    v: 1,
    kind: 'process-map',
    id: 'f',
    title: 'F',
    updatedAt: DAY(9, 0),
    lastMarkAt: DAY(9, 0),
    stages: [
      {
        id: 'a',
        name: 'A',
        status: 'done',
        isAutoClosed: true,
        agents: [],
        items: [
          { kind: 'need', id: 'n1', text: 'pick the base', at: DAY(8, 0), isDone: true },
          { kind: 'need', id: 'n2', text: 'approve', at: DAY(8, 1), isDone: true },
          { kind: 'need', id: 'n3', text: 'pick the base', at: DAY(8, 30), isDone: true },
          { kind: 'need', id: 'n4', text: 'confirm', at: DAY(8, 31), isDone: true },
        ],
      },
      { id: 'b', name: 'B', status: 'run', agents: [], items: [] },
    ],
    feed: [
      { at: DAY(8, 10), text: 'question closed without an answer: “pick the base”', kind: 'needClosed', isWarn: true, stage: 'a' },
      { at: DAY(8, 20), text: 'answer to the question recorded: “pick the base” (D1)', kind: 'needAnswered', stage: 'a' },
      { at: DAY(8, 40), text: 'question closed with its stage, no answer recorded: “confirm”', kind: 'needClosed', isWarn: true, stage: 'a' },
    ],
  }
  const t = normalizeTask(old)!
  const needs = t.stages[0]!.items.map(it => `${it.id}${it.isClosedUnanswered ? ' (closed, no answer)' : ''}`)
  // n1 was closed, then answered; n3, asked again later in the same words, has no entry of its own; n4 is marked.
  expect(needs).toEqual(['n1', 'n2', 'n3', 'n4 (closed, no answer)'])
  expect(t.feed?.map(f => f.need)).toEqual(['n1', 'n1', 'n4'])
  // The answer's old number goes: the pane names no decision by its number.
  expect(t.feed?.[1]?.text).toBe('answer to the question recorded: “pick the base”')
  // From then on the mark is the request's own: need_done takes it off, and it stays off after a read.
  const done = ok({ tasks: [t], activeId: 'f' }, { op: 'note', kind: 'need_done', id: 'n4' }, DAY(10, 0))
  expect(done.reply).toBe('Request n4 «confirm» now marked answered.')
  expect(normalizeTask(JSON.parse(JSON.stringify(done.board.tasks[0]!)))!.stages[0]!.items.some(it => it.isClosedUnanswered)).toBe(false)
  // In the pane's terms: one question still counted until then, the one answered not.
  expect(awayFacts(t, DAY(8, 0), (t.feed ?? []).filter(f => f.at > DAY(8, 0)), false).warns.map(w => w.text)).toEqual(['! 1 question closed with no answer recorded'])
})

test('the board read, written and read again keeps every request’s mark; one an older version stored is matched once by the words it quotes whole, then kept by id', () => {
  setLang('en')
  const marked = (b: Board) => b.tasks[0]!.stages.flatMap(s => s.items).filter(it => it.isClosedUnanswered).map(it => it.id)
  const read = (b: Board) => normalizeBoard(JSON.parse(JSON.stringify(b)))
  /** Read as stored, a call that writes, read again. */
  const cycle = (b: Board) => read(ok(read(b), { op: 'note', kind: 'status', text: 'still at it' }, DAY(12, 0)).board)
  // Asked, answered, asked again in the same words and closed with its stage: only the one asked again is marked.
  const once = steps([
    FEATURE,
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'need', text: 'approve the brief' },
    { op: 'note', kind: 'need_done', id: 'n1' },
    { op: 'note', kind: 'need', text: 'approve the brief' },
    { op: 'stage', id: 'brief', status: 'done', text: 'v1' },
    { op: 'stage', id: 'proto', status: 'run' },
  ]).b
  // Closed with its stage, asked again on it in the same words (which takes its place), then closed by the agent: none.
  const again = steps([
    FEATURE,
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'need', text: 'pick the base' },
    { op: 'stage', id: 'proto', status: 'run' },
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', id: 'brief', kind: 'need', text: 'pick the base' },
    { op: 'note', kind: 'need_done', id: 'n2' },
  ]).b
  expect([marked(once), marked(again)]).toEqual([['n2'], []])
  expect([marked(cycle(once)), marked(cycle(again)), marked(cycle(cycle(once)))]).toEqual([['n2'], [], ['n2']])
  // The same boards as an older version stored them: entries that name no request, every closed request marked.
  const older = (b: Board): Board => {
    const x = JSON.parse(JSON.stringify(b)) as Board
    for (const f of x.tasks[0]!.feed ?? []) delete f.need
    for (const it of x.tasks[0]!.stages.flatMap(s => s.items)) if (it.kind === 'need' && it.isDone) it.isClosedUnanswered = true
    return x
  }
  expect([marked(read(older(once))), marked(read(older(again)))]).toEqual([['n2'], []])
  // Written once, each entry names its request: read again, nothing is matched by words any more.
  const kept = cycle(older(once))
  expect(kept.tasks[0]!.feed?.filter(f => f.kind === 'needClosed').map(f => f.need)).toEqual(['n2'])
  expect([marked(kept), marked(cycle(older(again)))]).toEqual([['n2'], []])
  // A request is found by the words an entry quotes whole: «approve» is not “approve the budget”, asked before it.
  const words = steps([
    FEATURE,
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'need', text: 'approve the budget' },
    { op: 'note', kind: 'need', text: 'approve' },
    { op: 'note', kind: 'need_done', id: 'n2' },
    { op: 'stage', id: 'brief', status: 'done', text: 'v1' },
  ]).b
  expect([marked(words), marked(read(older(words)))]).toEqual([['n1'], ['n1']])
})

test('a request closed with no answer recorded loses its mark only by need_done with its id; the log names the decision by who made it, never by its ref', () => {
  setLang('en')
  const marked = (t: { stages: Stage[] }) => t.stages.flatMap(s => s.items).filter(it => it.isClosedUnanswered).map(it => it.id)
  // In orange as the pane draws it: the entry that closed a request, only while the request is still so marked.
  const logOf = (t: Board['tasks'][number]) =>
    (t.feed ?? []).filter(f => f.kind === 'needClosed' || f.kind === 'needAnswered').map(f => `${f.need}: ${f.text}${isWarnFeed(f, t) ? ' (orange)' : ''}`)
  const two = steps([
    FEATURE,
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'need', text: 'pick the screens' },
    { op: 'note', kind: 'need', text: 'the logo file' },
    { op: 'stage', id: 'brief', status: 'done', text: 'v1' },
    { op: 'note', kind: 'decision', text: 'Logo — the round one', by: 'user' },
  ])
  expect(marked(two.b.tasks[0]!)).toEqual(['n1', 'n2'])
  expect(two.last.reply).toBe(
    "Decision D1 recorded. Still marked as closed with no answer: n1 «pick the screens», n2 «the logo file». If D1 answers one of them: need_done id <that request's id> ref D1.",
  )
  // By id with ref: the mark goes; the log keeps the entry, grey from then on, and says whose decision answered it.
  const named = ok(two.b, { op: 'note', kind: 'need_done', id: 'n2', ref: 'D1' }, DAY(9, 20))
  expect(named.reply).toBe(
    'Request n2 «the logo file» now marked answered (D1 «Logo — the round one»). Still marked as closed with no answer: n1 «pick the screens». If it is answered: need_done id n1, ref the decision that holds the answer if any.',
  )
  expect(marked(named.board.tasks[0]!)).toEqual(['n1'])
  expect(logOf(named.board.tasks[0]!)).toEqual([
    'n1: question closed with its stage, no answer recorded: “pick the screens” (orange)',
    'n2: question closed with its stage, no answer recorded: “the logo file”',
    'n2: answer to the question recorded: “the logo file” — you decided: “Logo — the round one”',
  ])
  // Settled by the agent itself: its decision, then need_done with its ref.
  const own = steps([{ op: 'note', kind: 'decision', text: 'Screens — all three', by: 'agent' }, { op: 'note', kind: 'need_done', id: 'n1', ref: 'D2' }], named.board, DAY(9, 30))
  // In the words of the log's own heading for the agent's decisions: «the agent decided on its own».
  expect(logOf(own.b.tasks[0]!).slice(-1)).toEqual(['n1: answer to the question recorded: “pick the screens” — the agent decided on its own: “Screens — all three”'])
  expect(own.last.reply).toBe('Request n1 «pick the screens» now marked answered (D2 «Screens — all three»).')
  // With no ref, the log names no decision and claims no answer it does not hold: the question is marked answered.
  const bare = ok(named.board, { op: 'note', kind: 'need_done', id: 'n1' }, DAY(9, 21))
  expect(bare.reply).toBe('Request n1 «pick the screens» now marked answered.')
  expect(logOf(bare.board.tasks[0]!)).toEqual([
    'n1: question closed with its stage, no answer recorded: “pick the screens”',
    'n2: question closed with its stage, no answer recorded: “the logo file”',
    'n2: answer to the question recorded: “the logo file” — you decided: “Logo — the round one”',
    'n1: question marked as answered: “pick the screens”',
  ])
  // A ref the task lacks is refused; a request closed with an answer is closed already.
  expect(apply(named.board, { op: 'note', kind: 'need_done', id: 'n1', ref: 'D9' }, DAY(9, 21)).reply).toContain('no decision D9 in this task')
  expect(apply(bare.board, { op: 'note', kind: 'need_done', id: 'n1' }, DAY(9, 22)).reply).toContain('request n1 is closed already')
  // Saved and read again, the marks stay as they are.
  expect(marked(normalizeTask(JSON.parse(JSON.stringify(named.board.tasks[0]!)))!)).toEqual(['n1'])
  // need_done that finds no open request names those still marked, never «none».
  for (const call of [{ ref: 'D1' }, { id: 'brief' }, { text: 'pick' }, {}]) {
    const no = apply(two.b, { op: 'note', kind: 'need_done', ...call }, DAY(9, 22))
    expect({ isError: no.isError, reply: no.reply }).toEqual({
      isError: true,
      reply: "op \"note\" need_done: no open request matches. Still marked as closed with no answer: n1 «pick the screens», n2 «the logo file». If one of them is answered: need_done id <that request's id>, ref the decision that holds the answer if any.",
    })
  }
  // An open request closed with ref: the log says what answered it.
  const open = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'need', text: 'pick the base' }, { op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' }])
  const closed = ok(open.b, { op: 'note', kind: 'need_done', id: 'n1', ref: 'D1' }, DAY(10, 0))
  expect(closed.reply).toBe('Closed 1 request: n1 «pick the base» (D1 «Base — Wiki»).')
  expect(logOf(closed.board.tasks[0]!)).toEqual(['n1: answer to the question recorded: “pick the base” — you decided: “Base — Wiki”'])
  expect(apply(open.b, { op: 'note', kind: 'need_done', id: 'n1', ref: 'D4' }, DAY(10, 0)).isError).toBe(true)
  // The same request asked again on its stage takes the place of the marked one: one request, one mark.
  const re = ok(steps([{ op: 'stage', id: 'brief', status: 'run' }], two.b, DAY(10, 0)).b, { op: 'note', id: 'brief', kind: 'need', text: 'pick the screens' }, DAY(10, 5))
  expect(re.reply).toBe(
    'Request n3 recorded; it replaces n1, closed with no answer recorded; once it is answered, close it with need_done and id n3. Open for the user: request n3 «pick the screens».',
  )
  expect(marked(re.board.tasks[0]!)).toEqual(['n2'])
  withLang('ru', () => {
    const ru = ok(two.b, { op: 'note', kind: 'need_done', id: 'n2', ref: 'D1' }, DAY(9, 20))
    expect(logOf(ru.board.tasks[0]!).slice(-1)).toEqual(['n2: ответ на вопрос записан: «the logo file» — вы решили: «Logo — the round one»'])
    const ruBare = ok(ru.board, { op: 'note', kind: 'need_done', id: 'n1' }, DAY(9, 21))
    expect(logOf(ruBare.board.tasks[0]!).slice(-1)).toEqual(['n1: вопрос отмечен отвеченным: «pick the screens»'])
  })
})

test('a request closed with no answer recorded stays marked after a decision; once need_done names it, it leaves the card and the line’s count, and the events say it was answered', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'm', title: 'Money', summary: 'x', stages: [{ id: 'p4', name: 'Progress bar' }, { id: 'p5', name: 'Copy' }] })
  await call({ op: 'stage', id: 'p4', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'show the amount left or only the percent?' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'p4', status: 'done', text: 'the bar' })
  await call({ op: 'stage', id: 'p5', status: 'run' })
  // A decision of the user's alone answers nothing: the map does not guess, the agent hears what is still marked.
  const told = JSON.stringify(await call({ op: 'note', kind: 'decision', text: 'Bar — the percent only', by: 'user' }))
  expect(told).toContain('Still marked as closed with no answer: n1 «show the amount left or only the percent?». If D1 answers it: need_done id n1 ref D1.')
  const before = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(before, /^! 1 question closed with no answer recorded →$/)
  await before.unmount()
  await call({ op: 'note', kind: 'need_done', id: 'n1', ref: 'D1' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^While you were away/)
  expect(await ui.find({ type: 'Text', text: '! 1 question closed with no answer recorded' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^question closed with its stage, no answer recorded/ })).toBeUndefined()
  await ui.press({ key: 'awayev:m' })
  // The entry that closed it stays among the events, grey now: nothing about it needs your eye any more.
  const closed = await ui.find({ type: 'Text', text: /^• question closed with its stage, no answer recorded: “show the amount left or only the percent\?”$/ })
  expect(closed ? closed.props.color : 'missing').toBeUndefined()
  // Answered: whose decision it was and what, never its number.
  const answered = await ui.find({ type: 'Text', text: /^• answer to the question recorded: “show the amount left or only the percent\?” — you decided: “Bar — the percent only”$/ })
  expect(answered).toBeDefined()
  expect(answered?.props.color).not.toBe(ORANGE)
  expect(await ui.find({ type: 'Text', text: /\(D1\)/ })).toBeUndefined()
  await ui.unmount()
})

test('a form answers no request by itself: the agent hears which requests are still marked and how to name the one it answers', EN, async ($, on) => {
  formsAnswer(on, () => ({ answers: { [BASE_Q.question]: 'Wiki' } }))
  const { call } = await startPane($, on, DAY(9, 0))
  const ask = async (id: string, isDecision: boolean) =>
    ((await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: id, questions: [BASE_Q], ...(isDecision ? { metadata: { source: 'decision' } } : {}) } as never)) as { context?: string[] }).context ?? []
  await call({ op: 'plan', task: 'f', title: 'Feature', summary: 'x', stages: [{ id: 'brief', name: 'Brief' }, { id: 'proto', name: 'Prototype' }] })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'send me the API key' })
  // A form about something else while the request is open: the request stays open, and closes with its stage marked.
  expect(await ask('q1', false)).toEqual([
    'Process map: open for the user: request n1 «send me the API key». If this form answered request n1: need_done id n1, then mark the stage run or done.',
  ])
  const closed = JSON.stringify(await call({ op: 'stage', id: 'proto', status: 'run' }))
  expect(closed).toContain('Request n1 «send me the API key» closed with the stage, no answer recorded.')
  // A decision form now: the agent hears what is still marked, with the form's own decision to name if it answers one.
  const told = await ask('q2', true)
  expect(told.filter(x => x.includes('still marked'))).toEqual(['Process map: still marked as closed with no answer: n1 «send me the API key». If D1 answers it: need_done id n1 ref D1.'])
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:f:brief' })
  expect((await ui.find({ type: 'Text', text: /send me the API key/ }))?.props.color).toBe(ORANGE)
  await ui.unmount()
  // Named by the agent, it is answered: nothing more is said about it.
  await call({ op: 'note', kind: 'need_done', id: 'n1', ref: 'D1' })
  expect((await ask('q3', true)).filter(x => x.includes('still marked'))).toEqual([])
})

test('a request closed with no answer recorded stays on its card in orange, its address a link; the event’s «→» lands on its line', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({
    op: 'plan',
    task: 'g',
    title: 'Guide',
    summary: 'x',
    stages: [
      { id: 'a', name: 'Gather' },
      { id: 'p', name: 'Text edits' },
      { id: 'p1', name: 'Intro', parent: 'p' },
      { id: 'p2', name: 'FAQ', parent: 'p' },
      { id: 'q', name: 'Copy' },
    ],
  })
  await call({ op: 'stage', id: 'a', status: 'done', text: 'sources' })
  await call({ op: 'stage', id: 'p1', status: 'run' })
  await call({ op: 'stage', id: 'p1', status: 'done' })
  await call({ op: 'stage', id: 'p2', status: 'run' })
  await call({ op: 'note', id: 'p', kind: 'need', text: 'look at the mockup https://example.com/mock — does it fit?' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'p', status: 'done', text: 'texts edited' })
  await call({ op: 'stage', id: 'q', status: 'run' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The card, closed, says it in orange as the log does, without opening; its address is a link.
  const line = /^question closed with its stage, no answer recorded: “look at the mockup example.com ↗ — does it fit\?”$/
  expect((await ui.find({ type: 'Text', text: line }))?.props.color).toBe(ORANGE)
  expect((await ui.findAll({ type: 'Link' })).map(x => x.props.href)).toContain('https://example.com/mock')
  // The substage closed with it names the stage that closed it.
  await ui.press({ key: 'open:s:g:p' })
  await ui.press({ key: 'open:s:g:p2' })
  await drawn(ui, /^closed without a mark: “Text edits”, the stage it belongs to, was marked done$/)
  await ui.unmount()
  // From «while you were away», the event's «→» opens the card and lands on the request's own line there.
  const back = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await back.press({ key: 'awayev:g' })
  // Unfolded, the events' toggle says how to fold them back.
  expect((await back.find({ key: 'awayev:g~1' }))?.props.label).toBe('Collapse ▴')
  const event = (await back.findAll({ type: 'Button' })).find(x => String(x.props.label).startsWith('question closed with its stage'))
  expect(String(event?.props.label)).toBe('question closed with its stage, no answer recorded: “look at the mockup example.com — does it fit?”')
  await back.press({ key: String(event?.key) })
  const target = (await back.findAll({ type: 'Button' })).find(x => String(x.key).startsWith('at:i:g:p:'))
  // Under a heading of its own, which says the rest: the question alone, in quotes; nothing waits for you there.
  expect(flatOf(target)).toEqual(['●', '“look at the mockup example.com — does it fit?”'])
  await drawn(back, /^QUESTIONS WITH NO ANSWER RECORDED$/)
  expect(await back.find({ type: 'Text', text: /^NEEDED FROM YOU$/ })).toBeUndefined()
  await back.unmount()
})

test('the orange count of questions closed with no answer recorded takes you to them: one to its line on the card, several to the events', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'g', title: 'Guide', summary: 'x', stages: [{ id: 'a', name: 'Gather' }, { id: 'p', name: 'Text edits' }, { id: 'q', name: 'Copy' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'pick the base' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'a', status: 'done', text: 'sources' })
  await call({ op: 'stage', id: 'p', status: 'run' })
  const one = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // A part of the line that takes you elsewhere ends with «→», in orange.
  const part = await one.find({ key: 'away-closed' })
  expect(part?.props.label).toBe('! 1 question closed with no answer recorded →')
  expect(flatOf(part)).toEqual(['! 1 question closed with no answer recorded →'])
  expect((await one.find({ type: 'Text', text: /^! 1 question closed with no answer recorded →$/ }))?.props.color).toBe(ORANGE)
  // One question: the press opens its card and lands on its own line there; the events stay folded.
  await one.press({ key: 'away-closed' })
  const target = (await one.findAll({ type: 'Button' })).find(x => String(x.key).startsWith('at:i:g:a:'))
  expect(flatOf(target)).toEqual(['●', '“pick the base”'])
  expect((await one.find({ key: 'awayev:g' }))?.props.label).toBe('1 more event ▾')
  await one.unmount()
  // Two: the press unfolds the events, where each has its row; a second press leaves them open.
  await call({ op: 'note', kind: 'need', text: 'send the logo' })
  await call({ op: 'stage', id: 'p', status: 'done', text: 'edited' })
  await call({ op: 'stage', id: 'q', status: 'run' })
  const two = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // A pressed button is drawn again under a new key: found by the start of its key.
  const part2 = async () => (await two.findAll({ type: 'Button' })).find(x => String(x.key).startsWith('away-closed'))
  expect((await part2())?.props.label).toBe('! 2 questions closed with no answer recorded →')
  await two.press({ key: String((await part2())?.key) })
  await two.press({ key: String((await part2())?.key) })
  expect((await two.find({ key: 'awayev:g' }))?.props.label).toBe('Collapse ▴')
  const rows = (await two.findAll({ type: 'Button' })).map(x => String(x.props.label)).filter(x => x.startsWith('question closed'))
  expect(rows).toEqual(['question closed with its stage, no answer recorded: “send the logo”', 'question closed with its stage, no answer recorded: “pick the base”'])
  expect((await two.findAll({ type: 'Button' })).some(x => String(x.key).startsWith('at:'))).toBe(false)
  await two.unmount()
})

/** A long run while you are away: «Draft», then twelve steps, each started and done; requests asked on the way. */
const longRun = async ($: Parameters<Body>[0], on: Parameters<Body>[1], needs: Record<string, string[]>) => {
  const pane = await startPane($, on, DAY(9, 0))
  const { call, clock } = pane
  const ids = ['a', ...Array.from({ length: 12 }, (_, i) => `s${i}`)]
  await call({ op: 'plan', task: 'i', title: 'Long run', summary: 'x', stages: [...ids.map((id, i) => ({ id, name: i ? `Step ${i}` : 'Draft' })), { id: 'z', name: 'Your approval', stop: true }] })
  await $.prompt.submit({ text: 'away for the afternoon' } as never)
  await clock.advance(30 * 60_000)
  for (const id of ids) {
    await call({ op: 'stage', id, status: 'run' })
    for (const text of needs[id] ?? []) await call({ op: 'note', kind: 'need', text })
    await call({ op: 'stage', id, status: 'done', text: `${id} done` })
  }
  return pane
}

test('questions closed on one card: the orange count takes you to that card, to the first of their lines, however long ago they were closed', EN, async ($, on) => {
  await longRun($, on, { a: ['which plan gets it?', 'badge under 5%?'] })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ key: 'away-closed' }))?.props.label).toBe('! 2 questions closed with no answer recorded →')
  // Closed early in a long absence, both on the card of «Draft»: the press opens that card and lands on the first of
  // their lines, the other right under it; the events stay folded.
  await ui.press({ key: 'away-closed' })
  const target = (await ui.findAll({ type: 'Button' })).find(x => String(x.key).startsWith('at:i:i:a:'))
  expect(flatOf(target)).toEqual(['●', '“which plan gets it?”'])
  const lines = (await linesOf(ui)).filter(x => x !== '●' && x !== '→' && x !== '✎')
  const first = lines.indexOf('“which plan gets it?”')
  expect([first > 0, lines[first + 1]]).toEqual([true, '“badge under 5%?”'])
  expect(String((await ui.findAll({ type: 'Button' })).find(x => String(x.key).startsWith('awayev:i'))?.props.label)).toMatch(/ more events ▾$/)
  await ui.unmount()
})

test('questions closed on more cards: the orange count unfolds the events, theirs first and in sight however many came after; «and N more» counts the others', EN, async ($, on) => {
  await longRun($, on, { a: ['which plan gets it?'], s0: ['badge under 5%?'] })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'away-closed' })
  expect((await ui.find({ key: 'awayev:i' }))?.props.label).toBe('Collapse ▴')
  const rows = (await ui.findAll({ type: 'Button' })).filter(x => String(x.key).startsWith('chg:')).map(x => String(x.props.label))
  // The two first, the latest first; then the ten latest of the thirteen stages done.
  expect(rows.slice(0, 2)).toEqual([
    'question closed with its stage, no answer recorded: “badge under 5%?”',
    'question closed with its stage, no answer recorded: “which plan gets it?”',
  ])
  expect([rows.length, rows[2], rows[11]]).toEqual([12, '✓ “Step 12” done', '✓ “Step 3” done'])
  for (const re of [/^• question closed with its stage, no answer recorded: “badge under 5%\?”$/, /^• question closed with its stage, no answer recorded: “which plan gets it\?”$/]) {
    expect((await ui.find({ type: 'Text', text: re }))?.props.color).toBe(ORANGE)
  }
  expect((await ui.find({ key: 'away-more' }))?.props.label).toBe('and 3 more — in the event log below →')
  await ui.unmount()
})

test('a question closed with its stage is orange only while it stays so: once its answer is recorded its entry turns grey; the line after it says who answered, or that it was marked answered', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'e', title: 'Badges spec', summary: 'x', stages: [{ id: 'draft', name: 'Spec draft' }, { id: 'review', name: 'Spec review' }] })
  await call({ op: 'stage', id: 'draft', status: 'run' })
  await $.prompt.submit({ text: 'going out' } as never)
  for (const text of ['show the badge under 5% off?', 'which plan gets the feature?', 'send the logo']) await call({ op: 'note', kind: 'need', text })
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'draft', status: 'done', text: 'v1' })
  await call({ op: 'stage', id: 'review', status: 'run' })
  // The plan answered by you, the badge settled by the agent; the logo still marked.
  await call({ op: 'note', id: 'draft', kind: 'decision', text: 'Plan — Pro only', by: 'user' })
  await call({ op: 'note', kind: 'need_done', id: 'n2', ref: 'D1' })
  await call({ op: 'note', id: 'draft', kind: 'decision', text: 'badge from 5% off', by: 'agent' })
  await call({ op: 'note', kind: 'need_done', id: 'n1', ref: 'D2' })
  const colorOf = async (ui: { find: (q: { type: string; text: RegExp }) => Promise<{ props: Record<string, unknown> } | undefined> }, re: RegExp) => {
    const x = await ui.find({ type: 'Text', text: re })
    return x ? String(x.props.color ?? 'grey') : `missing ${re}`
  }
  const closedLine = (text: string, at: string) => new RegExp(`^${at}question closed with its stage, no answer recorded: “${literal(text)}”$`)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'feed:e' })
  await ui.press({ key: 'awayev:e' })
  // In the event log and in the events of «while you were away» alike.
  for (const at of ['.+ ago · ', '• ']) {
    expect([
      await colorOf(ui, closedLine('send the logo', at)),
      await colorOf(ui, closedLine('which plan gets the feature?', at)),
      await colorOf(ui, closedLine('show the badge under 5% off?', at)),
    ]).toEqual([ORANGE, 'grey', 'grey'])
  }
  // Whose decision answered it, in the words of the log's own heading for the agent's.
  await drawn(ui, / · answer to the question recorded: “which plan gets the feature\?” — you decided: “Plan — Pro only”$/)
  await drawn(ui, / · answer to the question recorded: “show the badge under 5% off\?” — the agent decided on its own: “badge from 5% off”$/)
  await ui.unmount()
  // Marked answered with no decision named: the map holds no answer, and says only that.
  await call({ op: 'note', kind: 'need_done', id: 'n3' })
  const after = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(after, / · question marked as answered: “send the logo”$/)
  expect(await colorOf(after, closedLine('send the logo', '.+ ago · '))).toBe('grey')
  expect(await after.find({ type: 'Text', text: /answer to the question recorded: “send the logo”/ })).toBeUndefined()
  await after.unmount()
  // One wording for the agent's own decision in every language: the log's heading's, there and after an answer.
  for (const lang of LANGS) {
    const table = ANY_TABLES[lang] as Record<string, string>
    const heading = (table['journal.agent'] ?? '').replace(/\s*·\s*\{n\}$/, '').toLocaleLowerCase(lang)
    expect(`${lang}: ${table['feed.needAnsweredByAgent']?.toLocaleLowerCase(lang).includes(heading)}`).toBe(`${lang}: true`)
  }
  withLang('ru', () => expect(t('feed.needAnswered', { text: '«x»' })).toBe('вопрос отмечен отвеченным: «x»'))
})

test('a stage or substage the map closed by itself looks the same everywhere: hollow, read as «closed without a mark», a grey tick in a terminal; the bar fills a stage the agent marked done', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({
    op: 'plan',
    task: 'h',
    title: 'Substages',
    summary: 'x',
    stages: [
      { id: 'a', name: 'Brief' },
      { id: 'p', name: 'Prototype' },
      { id: 'p1', name: 'Cart screen', parent: 'p' },
      { id: 'p2', name: 'Bar screen', parent: 'p' },
      { id: 'c', name: 'Spec' },
    ],
  })
  // «Brief» closed as «Prototype» started, «Cart screen» as «Bar screen» did, «Bar screen» with its stage marked done.
  for (const id of ['a', 'p', 'p1', 'p2']) await call({ op: 'stage', id, status: 'run' })
  await call({ op: 'stage', id: 'p', status: 'done', text: 'two screens' })
  const HOLLOW = `<circle cx="11" cy="11" r="7.6" fill="none" stroke="${GREEN}"`
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:h:p' })
  const signs = (await ui.findAll({ type: 'Svg' })).filter(x => x.props.width === 24 || x.props.width === 14).map(x => String(x.props.alt))
  // «Brief» on the line, «Cart screen» and «Bar screen» on the card of «Prototype»: hollow, never read as «done».
  expect(signs.filter(x => x !== '')).toEqual(['closed without a mark', 'done', 'closed without a mark', 'closed without a mark', 'ahead'])
  const hollow = (await ui.findAll({ type: 'Svg' })).filter(x => String(x.props.source).includes(HOLLOW)).map(x => String(x.props.alt))
  expect(hollow).toEqual(['closed without a mark', 'closed without a mark', 'closed without a mark'])
  // The bar as the head counts: «Prototype», marked done by the agent, filled whole, its substages too; «Brief» hollow.
  const bar = (await ui.findAll({ type: 'Svg' })).find(x => String(x.props.alt).startsWith('stages done'))
  expect(bar?.props.alt).toBe('stages done: 1 of 3, closed without a mark: 1')
  const slices = (String(bar?.props.source).match(/<rect [^>]*?(fill="none" stroke="[^"]+"|fill="[^"]+")/g) ?? []).map(x =>
    x.includes(`fill="none" stroke="${BAR_COLOR.done}"`) ? 'hollow' : x.includes(`fill="${BAR_COLOR.done}"`) ? 'done' : 'other',
  )
  expect(slices).toEqual(['hollow', 'done', 'done', 'other'])
  await ui.unmount()
  // In a terminal: the same in grey ticks, the green one for «Prototype» alone.
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const ticks = (await term.findAll({ type: 'Text' })).filter(x => x.text === '✓').map(x => String(x.props.color ?? 'grey'))
  expect(ticks).toEqual(['grey', 'success', 'grey', 'grey'])
  await term.unmount()
  // The other way round: a stage the map closed, its substages marked done by the agent: hollow whole, as it is counted.
  setLang('en')
  const { b } = steps([
    { op: 'plan', task: 't', title: 'T', stages: [{ id: 'x', name: 'X' }, { id: 'x1', name: 'X1', parent: 'x' }, { id: 'x2', name: 'X2', parent: 'x' }, { id: 'y', name: 'Y' }] },
    { op: 'stage', id: 'x', status: 'run' },
    { op: 'stage', id: 'x1', status: 'run' },
    { op: 'stage', id: 'x1', status: 'done', text: 'one' },
    { op: 'stage', id: 'x2', status: 'run' },
    { op: 'stage', id: 'x2', status: 'done', text: 'two' },
    { op: 'stage', id: 'y', status: 'run' },
  ])
  const tk = b.tasks[0]!
  expect([isClosedByMap(tk.stages[0]!), progressOf(tk).text]).toEqual([true, 'stages done: 0 of 2, closed without a mark: 1'])
  const svg = progressSvg(tk, 300)
  expect([svg.split(`fill="none" stroke="${BAR_COLOR.done}"`).length - 1, svg.includes(`fill="${BAR_COLOR.done}"`)]).toEqual([2, false])
})


test('a form where you decide, open while a stage of its task waits for your decision, is one request: its row names the stage and takes you there', EN, async ($, on) => {
  let release: () => void = () => undefined
  on('tool.run', { tool: 'AskUserQuestion' }, (_, e) => {
    const questions = (e as { questions?: unknown }).questions
    return new Promise(res => {
      release = () => res({ result: { questions, answers: { [BASE_Q.question]: 'Wiki' } } })
    }) as never
  })
  const { call, clock } = await startPane($, on, DAY(9, 0))
  const PLAN_STOP = {
    op: 'plan' as const,
    task: 'f',
    title: 'Feature',
    summary: 'x',
    stages: [{ id: 'brief', name: 'Brief' }, { id: 'base', name: 'Base sign-off', stop: true }, { id: 'proto', name: 'Prototype' }],
  }
  // The rule: the form names the stage and the stage's own row goes; a form that is no decision stays apart.
  const { b } = steps([PLAN_STOP, { op: 'stage', id: 'brief', status: 'done', text: 'v1' }, { op: 'stage', id: 'base', status: 'wait', text: 'pick the base' }])
  const live = (extra: object) => ({ needs: [{ key: 'q1', text: 'Which base?', since: 1, kind: 'form' as const, ...extra }], status: 'idle' as const, seenAt: 0, asked: [] })
  const rows = (extra: object) => needsOfAll(b, live(extra)).map(n => `${n.text}${n.stage ? ` · ${n.stage.name}` : ''}`)
  expect(rows({ isDecision: true, taskId: 'f' })).toEqual(['Which base? · Base sign-off'])
  expect(rows({})).toEqual(['Which base?', 'pick the base · Base sign-off'])
  // A stop stage with a request of its own, waiting or still at work (the protocol: a request, then a form to ask it):
  // one row too. On a stage that is no stop, the form and the request stay apart.
  const withNeed = (stage: 'wait' | 'run', id = 'base') =>
    steps([PLAN_STOP, { op: 'stage', id: 'brief', status: 'done', text: 'v1' }, { op: 'note', kind: 'need', id, text: 'pick the base' }, { op: 'stage', id, status: stage, text: 'the base' }]).b
  const rowsOf = (x: Board) => needsOfAll(x, live({ isDecision: true, taskId: 'f' })).map(n => `${n.text}${n.stage ? ` · ${n.stage.name}` : ''}`)
  expect(rowsOf(withNeed('wait'))).toEqual(['Which base? · Base sign-off'])
  expect(rowsOf(withNeed('run'))).toEqual(['Which base? · Base sign-off'])
  expect(rowsOf(withNeed('run', 'proto'))).toEqual(['Which base?', 'pick the base · Prototype'])
  // In the pane, with the form open.
  await call(PLAN_STOP)
  await call({ op: 'stage', id: 'brief', status: 'done', text: 'v1' })
  await call({ op: 'stage', id: 'base', status: 'wait', text: 'pick the base' })
  const pending = $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [BASE_Q], metadata: { source: 'decision' } } as never)
  await clock.advance(5 * 60_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^Needed from you · 1$/)
  await drawn(ui, /^answer in the form: Which base\? · Base sign-off$/)
  expect(await ui.find({ type: 'Text', text: /^pick the base · Base sign-off$/ })).toBeUndefined()
  // Its press takes you to the stage: its card opens there.
  await ui.press({ key: 'need:q1' })
  await drawn(ui, /^pick the base$/)
  await ui.unmount()
  const widget = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } } as never)
  await drawn(widget, /^needed from you: 1 · /)
  await widget.unmount()
  // Answered, the form goes; the stage still waits until the agent moves it on: its own row is back.
  release()
  await pending
  const after = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(after, /^pick the base · Base sign-off$/)
  await after.unmount()
})

test('a form that replaces a decision of your own task, finished, goes to that task while the agent works from its list; one that cannot replace takes a ref of its own', () => {
  setLang('en')
  let { b } = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' }])
  for (const s of FEATURE.stages) b = apply(b, { op: 'stage', task: 'f', id: s.id, status: 'done', text: 'ok' }, DAY(10, 0)).board
  const listed = applyList(b, { items: [{ name: 'Apply the follow-up', status: 'run' }] }, DAY(11, 0))
  const form = { questions: [BASE_Q], metadata: { source: 'decision', replaces: 'D1' } }
  expect(taskFor(listed, 'call')?.id).toBe('_todo')
  const to = formTask(listed, form)
  expect(to?.id).toBe('f')
  const rec = recordForm(listed, form, { answers: { [BASE_Q.question]: 'PDF' } }, DAY(11, 5), to?.id)
  const f = rec.board.tasks.find(t => t.id === 'f')!
  expect([rec.replaced, rec.refs.join()]).toEqual(['D1', 'D2'])
  expect(journal(f).user.map(x => x.item.text)).toEqual(['Base — PDF'])
  // A form that names no decision of the task goes where the agent works; one with no D1 there is recorded on its own,
  // never as a second D1.
  expect(formTask(listed, { metadata: { source: 'decision', replaces: 'D9' } })?.id).toBe('_todo')
  expect(formTask(listed, { metadata: { source: 'decision' } })?.id).toBe('_todo')
  const first = recordForm(listed, { questions: [BASE_Q], metadata: { source: 'decision' } }, { answers: { [BASE_Q.question]: 'Wiki' } }, DAY(11, 5), '_todo')
  const lone = recordForm(first.board, { questions: [BASE_Q], metadata: { source: 'decision', replaces: 'D7' } }, { answers: { [BASE_Q.question]: 'PDF' } }, DAY(11, 6), '_todo')
  expect([lone.replaceProblem, lone.refs.join()]).toEqual(['no decision D7 in the task', 'D2'])
  const listedOnly = recordForm(listed, form, { answers: { [BASE_Q.question]: 'PDF' } }, DAY(11, 5), '_todo')
  expect([listedOnly.replaceProblem, listedOnly.refs.join()]).toEqual(['no decision D1 in the task', 'D2'])
})

test('a form recorded in another task than the agent works on: the agent hears which task, and the replacement', EN, async ($, on) => {
  formsAnswer(on, qs => ({ answers: { [qs[0]!.question]: 'PDF' } }))
  on('tool.run', { tool: 'TodoWrite' }, (_, e) => ({ result: { oldTodos: [], newTodos: (e as { todos?: unknown }).todos } }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' })
  for (const s of FEATURE.stages) await call({ op: 'stage', task: 'f', id: s.id, status: 'done', text: 'ok' })
  await clock.advance(60_000)
  await $.tool.run({ tool: 'TodoWrite', tool_use_id: 'w1', todos: [{ content: 'Apply the follow-up', status: 'in_progress', activeForm: 'Applying' }] } as never)
  const r = (await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [BASE_Q], metadata: { source: 'decision', replaces: 'D1' } } as never)) as {
    context?: readonly string[]
  }
  expect(r.context?.[0]).toBe(
    "Process map: recorded the user's decision D2 from the form in task «Feature» (task f) (stage «Spec»). D2 replaces D1. Add why with op note kind decision ref D2. Do not record it again.",
  )
})

test('with several requests marked closed with no answer, no hint names one for the answer: the agent names the one it answered', () => {
  setLang('en')
  const { b } = steps([
    FEATURE,
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'need', text: 'send me the API key' },
    { op: 'note', kind: 'need', text: 'approve the budget' },
    { op: 'stage', id: 'proto', status: 'run' },
  ])
  // A decision may answer either of them, or neither: the reply leaves the id to the agent.
  const d = ok(b, { op: 'note', kind: 'decision', by: 'user', text: 'Budget — 2k approved' }, DAY(10, 0))
  expect(d.reply).toBe(
    "Decision D1 recorded. Still marked as closed with no answer: n1 «send me the API key», n2 «approve the budget». If D1 answers one of them: need_done id <that request's id> ref D1.",
  )
  // The agent names the one it answered; the other stays marked, now the only one, and is named.
  const named = ok(d.board, { op: 'note', kind: 'need_done', id: 'n2', ref: 'D1' }, DAY(10, 1))
  expect(named.reply).toBe(
    'Request n2 «approve the budget» now marked answered (D1 «Budget — 2k approved»). Still marked as closed with no answer: n1 «send me the API key». If it is answered: need_done id n1, ref the decision that holds the answer if any.',
  )
  // A decision form, the same: with several marked, none is named.
  const form = recordForm(b, { questions: [BASE_Q], metadata: { source: 'decision' } }, { answers: { [BASE_Q.question]: 'Wiki' } }, DAY(10, 0))
  expect(form.refs).toEqual(['D1'])
  expect(ok(form.board, { op: 'note', kind: 'decision', by: 'agent', text: 'Key — from the vault' }, DAY(10, 2)).reply).toContain(
    "If D2 answers one of them: need_done id <that request's id> ref D2.",
  )
  // A form of two decisions: neither a request nor a decision is named for the answer; both decisions are listed.
  const BUDGET_Q = { question: 'Which budget?', header: 'Budget', multiSelect: false, options: [{ label: '2k' }, { label: '5k' }] }
  const both = recordForm(b, { questions: [BASE_Q, BUDGET_Q], metadata: { source: 'decision' } }, { answers: { [BASE_Q.question]: 'Wiki', [BUDGET_Q.question]: '2k' } }, DAY(10, 0))
  expect(both.refs).toEqual(['D1', 'D2'])
  expect(marksText(both.board, both.board.tasks[0]!, both.refs)).toBe(
    "Still marked as closed with no answer: n1 «send me the API key», n2 «approve the budget». If one of D1, D2 answers one of them: need_done id <that request's id> ref <that decision>.",
  )
})

test('a form that answers an open request: the hint names it and puts need_done first; followed in that order, nothing stays in orange', EN, async ($, on) => {
  formsAnswer(on, () => ({ answers: { [BASE_Q.question]: 'Wiki' } }))
  const { call } = await startPane($, on, DAY(9, 0))
  const ask = async (id: string) =>
    (((await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: id, questions: [BASE_Q], metadata: { source: 'decision' } } as never)) as { context?: string[] }).context ?? []).filter(x =>
      x.startsWith('Process map: open for the user'),
    )
  await call({ op: 'plan', task: 'f', title: 'Feature', summary: 'x', stages: [{ id: 'brief', name: 'Brief' }, { id: 'pick', name: 'Your pick', stop: true }, { id: 'spec', name: 'Spec' }] })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'stage', id: 'brief', status: 'done', text: 'v1' })
  await call({ op: 'stage', id: 'pick', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'pick the base' })
  expect(await ask('q1')).toEqual(['Process map: open for the user: request n1 «pick the base». If this form answered request n1: need_done id n1 ref D1, then mark the stage run or done.'])
  // In that order: the request closes with its answer, then its stage; no line in orange, nothing marked.
  expect(JSON.stringify(await call({ op: 'note', kind: 'need_done', id: 'n1', ref: 'D1' }))).toContain('Closed 1 request: n1 «pick the base» (D1 «Base — Wiki»).')
  expect(JSON.stringify(await call({ op: 'stage', id: 'pick', status: 'done', text: 'Wiki' }))).not.toContain('no answer recorded')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'feed:f' })
  await drawn(ui, /answer to the question recorded: “pick the base” — you decided: “[^”]*Wiki”$/)
  expect(await ui.find({ type: 'Text', text: /no answer recorded/ })).toBeUndefined()
  await ui.unmount()
  // Two open: the hint names neither, puts need_done first for each it answered, and the stage once none is open.
  await call({ op: 'stage', id: 'spec', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'send the logo' })
  await call({ op: 'note', kind: 'need', text: 'confirm the tiers' })
  expect(await ask('q2')).toEqual([
    'Process map: open for the user: requests n2 «send the logo», n3 «confirm the tiers». Close each request this form answered: need_done id <its id> ref D2; once none it waits for is open, mark the stage run or done.',
  ])
})

test('a form of two decisions: no single decision is named for a request, both are listed, and the stage is marked only once none is open', EN, async ($, on) => {
  formsAnswer(on, qs => ({ answers: Object.fromEntries(qs.map((q, i) => [q.question, i ? 'No' : 'Yes'])) }))
  const { call } = await startPane($, on, DAY(9, 0))
  const yesNo = [{ label: 'Yes' }, { label: 'No' }]
  const LAUNCH = { question: 'Launch for everyone?', header: 'Launch', multiSelect: false, options: yesNo }
  const AB = { question: 'Do we need an A/B test?', header: 'A/B', multiSelect: false, options: yesNo }
  const ask = async (id: string) =>
    ((await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: id, questions: [LAUNCH, AB], metadata: { source: 'decision' } } as never)) as { context?: string[] }).context ?? []
  await call({ op: 'plan', task: 'w', title: 'Reviews widget', summary: 'x', stages: [{ id: 'brief', name: 'Brief' }, { id: 'sign', name: 'Sign-off', stop: true }, { id: 'build', name: 'Build' }] })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  // A request closed with its stage, still marked: one of the form's decisions may answer it.
  await call({ op: 'note', kind: 'need', text: 'how many reviews to show?' })
  await call({ op: 'stage', id: 'brief', status: 'done', text: 'v1' })
  await call({ op: 'stage', id: 'sign', status: 'wait', text: 'two questions' })
  await call({ op: 'note', kind: 'need', text: 'launch for everyone?' })
  await call({ op: 'note', kind: 'need', text: 'do we need an A/B test?' })
  // Two requests open: each is closed with its own decision, then the stage. The form's decisions are named with
  // their texts, so the agent tells which answer is which.
  const two = await ask('q1')
  expect(two[0]).toBe(
    "Process map: recorded the user's decisions D1 «Launch — Yes», D2 «A/B — No» from the form (stage «Sign-off»). Add why with op note kind decision and each ref: D1, D2. Do not record them again.",
  )
  const open = two.find(x => x.startsWith('Process map: open for the user')) ?? ''
  expect(open).toBe(
    'Process map: open for the user: requests n2 «launch for everyone?», n3 «do we need an A/B test?». Close each request this form answered: need_done id <its id> ref <its decision: D1, D2>; once none it waits for is open, mark the stage run or done.',
  )
  expect(open).not.toMatch(/ ref D\d/)
  expect(open).not.toContain('then mark the stage')
  expect(open.indexOf('once none')).toBeLessThan(open.indexOf('mark the stage'))
  expect(two).toContain('Process map: still marked as closed with no answer: n1 «how many reviews to show?». If one of D1, D2 answers it: need_done id n1 ref <that decision>.')
  // Followed so, each answer goes under its own question, and the stage closes with nothing in orange. Each reply
  // names the decision with its text.
  expect(JSON.stringify(await call({ op: 'note', kind: 'need_done', id: 'n2', ref: 'D1' }))).toContain('Closed 1 request: n2 «launch for everyone?» (D1 «Launch — Yes»).')
  expect(JSON.stringify(await call({ op: 'note', kind: 'need_done', id: 'n3', ref: 'D2' }))).toContain('Closed 1 request: n3 «do we need an A/B test?» (D2 «A/B — No»).')
  expect(JSON.stringify(await call({ op: 'stage', id: 'sign', status: 'done', text: 'approved' }))).not.toContain('no answer recorded')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'feed:w' })
  await drawn(ui, /answer to the question recorded: “launch for everyone\?” — you decided: “Launch — Yes”$/)
  await drawn(ui, /answer to the question recorded: “do we need an A\/B test\?” — you decided: “A\/B — No”$/)
  await ui.unmount()
  // One request open, a form of two decisions: the request is named, its decision is not; both are listed.
  await call({ op: 'stage', id: 'build', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'ship it this week?' })
  const one = (await ask('q2')).find(x => x.startsWith('Process map: open for the user')) ?? ''
  expect(one).toBe(
    'Process map: open for the user: request n4 «ship it this week?». If this form answered request n4: need_done id n4 ref <the decision of this form that holds its answer: D3 or D4>, then mark the stage run or done.',
  )
  expect(one).not.toMatch(/ ref D\d/)
})

test('the decisions of one form keep its order where the newest come first: under «You decided», in the decision log and in the event log', EN, async ($, on) => {
  formsAnswer(on, () => ({ answers: { 'Which base?': 'Wiki', 'Which bar?': 'In the footer', 'Which colour?': 'Blue' } }))
  const state = watchState(on)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  const q = (question: string, header: string, labels: string[]) => ({ question, header, multiSelect: false, options: labels.map(label => ({ label })) })
  await call({ op: 'plan', task: 'o', title: 'Bar', summary: 'x', stages: [{ id: 'pick', name: 'Your pick', stop: true }, { id: 'spec', name: 'Spec' }] })
  await call({ op: 'stage', id: 'pick', status: 'run' })
  await call({ op: 'note', kind: 'decision', by: 'user', text: 'Name — Free shipping bar' })
  await call({ op: 'note', kind: 'decision', by: 'agent', text: 'Bar above the fold' })
  const questions = [q('Which base?', 'Base', ['Wiki', 'PDF']), q('Which bar?', 'Bar', ['Over the cart', 'In the footer']), q('Which colour?', 'Colour', ['Blue', 'Green'])]
  await clock.advance(60_000)
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'f1', questions, metadata: { source: 'decision' } } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // In the head's list of your decisions: the form's in the order of its questions, the latest first otherwise.
  const rows = async () => (await ui.findAll({ type: 'Button' })).map(x => String(x.props.key ?? '')).filter(k => k.startsWith('dlog:'))
  await ui.press({ key: 'hs:o:decu' })
  expect(await rows()).toEqual(['dlog:d:o:pick:D3', 'dlog:d:o:pick:D4', 'dlog:d:o:pick:D5', 'dlog:d:o:pick:D1'])
  // The agent's in a list of their own.
  await ui.press({ key: 'hs:o:deca' })
  expect(await rows()).toEqual(['dlog:d:o:pick:D2'])
  // The event log, newest first: the form's three in its order, then the ones before it.
  await ui.press({ key: 'feed:o' })
  const decided = (await linesOf(ui)).filter(x => / · decision: /.test(x)).map(x => x.replace(/^.* · decision: /, ''))
  expect(decided).toEqual(['Base — Wiki', 'Bar — In the footer', 'Colour — Blue', 'Bar above the fold', 'Name — Free shipping bar'])
  await ui.unmount()
  // The decision log: the same order.
  const t = (state.last.get('board') as Board).tasks[0]!
  expect(journal(t).user.map(x => x.item.ref)).toEqual(['D3', 'D4', 'D5', 'D1'])
  // One moment of the log, not a form's decisions only: other entries of it stay newest first.
  const at = DAY(9, 0)
  const log = newestFirst([
    { at, text: 'start', kind: 'start' },
    { at: at + 1, text: 'A', kind: 'decision' },
    { at: at + 1, text: 'B', kind: 'decision' },
    { at: at + 1, text: 'done', kind: 'done' },
  ])
  expect(log.map(x => x.text)).toEqual(['done', 'A', 'B', 'start'])
  // A form's answers keep its order too; entries of another kind at the same moment stay newest first.
  const answers = newestFirst([
    { at: at + 1, text: 'P', kind: 'answer' },
    { at: at + 1, text: 'Q', kind: 'answer' },
    { at: at + 1, text: 'C', kind: 'decision' },
    { at: at + 1, text: 'D', kind: 'decision' },
    { at: at + 2, text: 'R', kind: 'answer' },
  ])
  expect(answers.map(x => x.text)).toEqual(['R', 'C', 'D', 'P', 'Q'])
})

test('a plain form of two questions: its answers in its order on the card and in the event log', EN, async ($, on) => {
  formsAnswer(on, () => ({ answers: { 'Which format?': 'PDF', 'Who reads it?': 'Merchants' } }))
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  await clock.advance(60_000)
  const q = (question: string, header: string, labels: string[]) => ({ question, header, multiSelect: false, options: labels.map(label => ({ label })) })
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'f1', questions: [q('Which format?', 'Format', ['Wiki', 'PDF']), q('Who reads it?', 'Readers', ['Merchants', 'Support'])] } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:f:research' })
  const lines = await linesOf(ui)
  const card = lines.slice(lines.indexOf('YOUR FORM ANSWERS')).filter(x => /^(Which format|Who reads it)\? — /.test(x))
  expect(card).toEqual(['Which format? — PDF', 'Who reads it? — Merchants'])
  await ui.press({ key: 'feed:f' })
  const log = (await linesOf(ui)).filter(x => / · answer: /.test(x)).map(x => x.replace(/^.* · answer: /, ''))
  expect(log).toEqual(card)
  await ui.unmount()
})

test('a request closed with no answer is replaced by the same words asked again on any stage; need_done names the decision in force', () => {
  setLang('en')
  const marked = (t: { stages: Stage[] }) => t.stages.flatMap(s => s.items).filter(it => it.isClosedUnanswered).map(it => it.id)
  const { b, last } = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'need', text: 'pick the base' }, { op: 'stage', id: 'proto', status: 'run' }])
  // How to take the mark off: the form's decision; an answer in the chat recorded as the user's decision; a decision of
  // the agent's own; else the same request asked again in the same words.
  expect(last.reply).toContain(
    'Request n1 «pick the base» closed with the stage, no answer recorded. If the user answered it in a form: need_done id n1 ref the decision the form recorded; in the chat: record it as their decision (by: user), then need_done id n1 ref it. If you settled it yourself: record a decision (by: agent), then need_done id n1 ref it. Otherwise ask again in the same words.',
  )
  // Asked again on the stage at work now, not the one it closed with: it takes the marked one's place.
  const again = ok(b, { op: 'note', kind: 'need', text: 'pick the base' }, DAY(10, 0))
  expect(again.reply).toBe(
    'Request n2 recorded; it replaces n1, closed with no answer recorded; once it is answered, close it with need_done and id n2. Open for the user: request n2 «pick the base».',
  )
  expect(marked(again.board.tasks[0]!)).toEqual([])
  expect(ok(again.board, { op: 'note', kind: 'need_done', id: 'n2' }, DAY(10, 5)).reply).toBe('Closed 1 request: n2 «pick the base».')
  // A ref to a decision replaced since: the decision in force holds the answer, and the log names that one.
  const r = steps([{ op: 'note', kind: 'decision', by: 'user', text: 'Base — Wiki' }, { op: 'note', kind: 'decision', by: 'user', text: 'Base — Notion', replaces: 'D1' }], b, DAY(10, 0))
  const named = ok(r.b, { op: 'note', kind: 'need_done', id: 'n1', ref: 'D1' }, DAY(10, 10))
  expect(named.reply).toBe('Request n1 «pick the base» now marked answered (D2 «Base — Notion», which replaced D1).')
  expect(named.board.tasks[0]!.feed?.slice(-1)[0]?.text).toBe('answer to the question recorded: “pick the base” — you decided: “Base — Notion”')
  // An open request closed so says the same.
  const open = steps([{ op: 'note', kind: 'need', text: 'confirm the tiers' }], r.b, DAY(10, 20))
  expect(ok(open.b, { op: 'note', kind: 'need_done', id: 'n2', ref: 'D1' }, DAY(10, 21)).reply).toContain('Closed 1 request: n2 «confirm the tiers» (D2 «Base — Notion», which replaced D1).')
})

test('with several tasks on the board, the hints name the task, and each reply names a request with its text', () => {
  setLang('en')
  const A = { op: 'plan' as const, task: 'A', title: 'Task A', summary: 'x', stages: [{ id: 'a1', name: 'A one' }, { id: 'a2', name: 'A two' }] }
  const B = { op: 'plan' as const, task: 'B', title: 'Task B', summary: 'x', stages: [{ id: 'b1', name: 'B one' }] }
  const { b, last } = steps([
    A,
    { op: 'stage', task: 'A', id: 'a1', status: 'run' },
    { op: 'note', task: 'A', kind: 'need', id: 'a1', text: 'pick the base' },
    B,
    { op: 'stage', task: 'B', id: 'b1', status: 'run' },
    { op: 'note', task: 'B', kind: 'need', id: 'b1', text: 'send the logo' },
    { op: 'stage', task: 'A', id: 'a2', status: 'run' },
  ])
  // Each task has its own n1: the hint says which task the call goes to.
  expect(last.reply).toContain('If the user answered it in a form: need_done task A id n1 ref the decision the form recorded;')
  const d = ok(b, { op: 'note', task: 'A', kind: 'decision', by: 'user', text: 'Base — Wiki' }, DAY(11, 0))
  expect(d.reply).toContain('Still marked as closed with no answer: n1 «pick the base». If D1 answers it: need_done task A id n1 ref D1.')
  expect(ok(d.board, { op: 'note', task: 'A', kind: 'need_done', id: 'n1', ref: 'D1' }, DAY(11, 1)).reply).toBe('Request n1 «pick the base» now marked answered (D1 «Base — Wiki»).')
  // Sent to the other task, the reply's text shows which request it closed.
  expect(ok(d.board, { op: 'note', task: 'B', kind: 'need_done', id: 'n1' }, DAY(11, 1)).reply).toContain('Closed 1 request: n1 «send the logo».')
  // A request recorded names its task too.
  expect(ok(b, { op: 'note', task: 'B', kind: 'need', id: 'b1', text: 'the colours' }, DAY(11, 2)).reply).toContain('close it with need_done task B and id n2.')
})

test('a log entry of a 0.8 pre-release build that matches no request is read once: the marks stay as the map sets them', () => {
  setLang('en')
  const marked = (t: { stages: Stage[] }) => t.stages.flatMap(s => s.items).filter(it => it.isClosedUnanswered).map(it => it.id)
  const read = (b: Board) => normalizeBoard(JSON.parse(JSON.stringify(b)))
  const old = {
    v: 1,
    kind: 'process-map',
    id: 'f',
    title: 'F',
    updatedAt: DAY(9, 0),
    lastMarkAt: DAY(9, 0),
    stages: [
      { id: 'a', name: 'A', status: 'done', isAutoClosed: true, agents: [], items: [{ kind: 'need', id: 'n1', text: 'pick the base', at: DAY(8, 0), isDone: true, isClosedUnanswered: true }] },
      { id: 'b', name: 'B', status: 'run', agents: [], items: [{ kind: 'need', id: 'n2', text: 'send the logo', at: DAY(8, 40) }] },
    ],
    feed: [
      // Its stage is gone from the plan: it quotes no request there.
      { at: DAY(8, 10), text: 'question closed with its stage, no answer recorded: “approve the old brief”', kind: 'needClosed', isWarn: true, stage: 'gone' },
      { at: DAY(8, 11), text: 'question closed with its stage, no answer recorded: “pick the base”', kind: 'needClosed', isWarn: true, stage: 'a' },
    ],
  }
  const t = normalizeTask(old)!
  expect(t.feed?.map(f => f.need)).toEqual([NO_REQUEST, 'n1'])
  // Two requests in the same words closed with their stage, one asked again: the latest gives way, the other stays
  // marked, after a read too.
  const { b } = steps(
    [
      { op: 'plan', task: 'f', title: 'F', summary: 'x', stages: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C', status: 'run' }] },
      { op: 'note', kind: 'need', id: 'c', text: 'approve the colours' },
      { op: 'note', kind: 'need', id: 'c', text: 'approve the colours' },
      { op: 'stage', id: 'c', status: 'done', text: 'ok' },
      { op: 'note', kind: 'need', id: 'c', text: 'approve the colours' },
    ],
    { tasks: [t], activeId: 'f' },
    DAY(9, 30),
  )
  expect(marked(b.tasks[0]!)).toEqual(['n1', 'n3'])
  expect(marked(read(b).tasks[0]!)).toEqual(['n1', 'n3'])
  expect(marked(read(read(b)).tasks[0]!)).toEqual(['n1', 'n3'])
})

// ── The agent’s own task list ────────────────────────────────────────────────

test('the model: the agent’s TodoWrite list is a task of the map’s own, each item a stage that keeps its place by its text', () => {
  setLang('en')
  const H = 60 * 60_000
  const M = 60_000
  const todo = (...xs: [string, string][]) =>
    listChangeOf('TodoWrite', { todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) }, undefined)!
  const empty: Board = { tasks: [] }
  // No board yet: the list is a task of the map's own, each item a stage, in the state the list gives it.
  let b = applyList(empty, todo(['Read the code', 'in_progress'], ['Write the fix', 'pending'], ['Run tests', 'pending']), 10 * H)
  const auto = () => b.tasks.find(t => t.isAuto)!
  expect({ id: auto().id, title: auto().title, activeId: b.activeId, file: auto().file }).toEqual({
    id: '_todo',
    title: 'The agent’s task list',
    activeId: '_todo',
    file: undefined,
  })
  expect(auto().stages.map(s => `${s.id}:${s.name}:${s.status}`).join()).toBe('todo-1:Read the code:run,todo-2:Write the fix:ahead,todo-3:Run tests:ahead')
  // Items in any order: one started past a pending one is no «missed»; a done one keeps its times; the log has each move.
  b = applyList(b, todo(['Read the code', 'completed'], ['Write the fix', 'pending'], ['Run tests', 'in_progress']), 10 * H + 5 * M)
  expect(auto().stages.map(s => s.status).join()).toBe('done,ahead,run')
  expect(deviations(auto())).toBe(0)
  expect({ startedAt: auto().stages[0]!.startedAt, endedAt: auto().stages[0]!.endedAt }).toEqual({ startedAt: 10 * H, endedAt: 10 * H + 5 * M })
  expect(auto().feed!.map(f => f.text)).toEqual(['▶ “Read the code”', '✓ “Read the code” done', '▶ “Run tests”'])
  // An item put in the middle: each item keeps its stage by its text.
  b = applyList(b, todo(['Read the code', 'completed'], ['Ask about the API', 'pending'], ['Write the fix', 'pending'], ['Run tests', 'in_progress']), 10 * H + 6 * M)
  expect(auto().stages.map(s => `${s.id}:${s.name}:${s.status}`).join()).toBe(
    'todo-1:Read the code:done,todo-2:Ask about the API:ahead,todo-3:Write the fix:ahead,todo-4:Run tests:run',
  )
  expect(auto().stages[3]!.startedAt).toBe(10 * H + 5 * M)
})

test('the model: the agent’s own plan takes over from its list while it has work left; the list comes back after', () => {
  setLang('en')
  const H = 60 * 60_000
  const M = 60_000
  const todo = (...xs: [string, string][]) =>
    listChangeOf('TodoWrite', { todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) }, undefined)!
  const empty: Board = { tasks: [] }
  const b = applyList(empty, todo(['Read the code', 'completed'], ['Write the fix', 'pending'], ['Run tests', 'in_progress']), 10 * H)
  // The agent's own plan drops the list (it has no file to come back from); while that plan has work left, a list
  // changes nothing, however long the plan sits untouched.
  const planned = apply(b, { op: 'plan', task: 'fix', title: 'Fix', stages: [{ id: 'a', name: 'Find it' }] }, 11 * H).board
  expect(planned.tasks.map(t => t.id).join()).toBe('fix')
  expect(applyList(planned, todo(['X', 'pending'], ['Y', 'pending']), 12 * H)).toBe(planned)
  expect(applyList(planned, todo(['X', 'pending'], ['Y', 'pending']), 40 * H)).toBe(planned)
  // Once the plan is done, the list is on the map again, beside it.
  const finished = apply(planned, { op: 'stage', id: 'a', status: 'done', text: 'found' }, 12 * H).board
  const later = applyList(finished, todo(['X', 'in_progress'], ['Y', 'pending']), 17 * H + 1)
  expect({ tasks: later.tasks.map(t => t.id), activeId: later.activeId }).toEqual({ tasks: ['fix', '_todo'], activeId: '_todo' })
  // The agent's own call with no task goes to its own task, not to the list; a plan with no task or title too.
  const marked = apply(later, { op: 'stage', id: 'a', status: 'run' }, 17 * H + 2)
  expect({ isError: marked.isError, activeId: marked.board.activeId }).toEqual({ isError: undefined, activeId: 'fix' })
  const replanned = apply(later, { op: 'plan', stages: [{ id: 'a', name: 'Find it' }, { id: 'b', name: 'Fix it' }] }, 17 * H + 2)
  expect({ tasks: replanned.board.tasks.map(t => ({ id: t.id, stages: t.stages.length })), activeId: replanned.board.activeId }).toEqual({
    tasks: [{ id: 'fix', stages: 2 }],
    activeId: 'fix',
  })
  expect(apply(b, { op: 'plan', stages: [{ id: 'a', name: 'A' }] }, 11 * H).reply).toBe('op "plan" needs `task` or `title`.')
  // An answer to «explain» goes to its row's task: the list stays the active one.
  const explained = apply(later, { op: 'explain', row: 's:_todo:todo-1', text: 'the first item' }, 17 * H + 2)
  expect({ explain: explained.board.tasks.find(t => t.isAuto)?.stages[0]?.explain, activeId: explained.board.activeId }).toEqual({
    explain: 'the first item',
    activeId: '_todo',
  })
  // An emptied list leaves the map; a full board never archives the list.
  expect(applyList(later, todo(), 17 * H + 3).tasks.map(t => t.id).join()).toBe('fix')
  const many: Board = {
    tasks: [
      { id: '_todo', title: 'L', isAuto: true, stages: [], updatedAt: 1, lastMarkAt: 1 },
      ...Array.from({ length: 5 }, (_, k) => ({ id: `t${k}`, title: `T${k}`, stages: [], updatedAt: 100 + k, lastMarkAt: 100 + k })),
    ],
    activeId: 't4',
  }
  expect({ tasks: fit(many).tasks.length, archived: fit(many).archive?.length }).toEqual({ tasks: 5, archived: 0 })
})

test('the model: the desktop app’s plan list, a whole list then steps by place', () => {
  setLang('en')
  const H = 60 * 60_000
  const M = 60_000
  const todo = (...xs: [string, string][]) =>
    listChangeOf('TodoWrite', { todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) }, undefined)!
  const empty: Board = { tasks: [] }
  // The desktop app's plan list: a whole list with its title, then steps by place (from 1).
  const steps = (input: Record<string, unknown>) => listChangeOf('mcp__ccd_turn__update_plan', input, 'Plan updated.')
  let p = applyList(
    empty,
    steps({ intro: 'Ship the export', items: ['Design', 'Build', 'Test', 'Docs'].map((content, k) => ({ content, status: k ? 'pending' : 'in_progress' })) })!,
    H,
  )
  const states = () => p.tasks[0]!.stages.map(s => s.status).join()
  expect({ title: p.tasks[0]!.title, states: states() }).toEqual({ title: 'Ship the export', states: 'run,ahead,ahead,ahead' })
  // advance: the item at work is done and the next one starts; done and start by place.
  p = applyList(p, steps({ advance: true })!, H + 1)
  expect(states()).toBe('done,run,ahead,ahead')
  p = applyList(p, steps({ done: [2, 3] })!, H + 2)
  expect(states()).toBe('done,done,done,ahead')
  p = applyList(p, steps({ start: 4 })!, H + 3)
  expect(states()).toBe('done,done,done,run')
  // A call that says nothing usable is none; a step with no list yet makes none.
  expect(steps({ other: 1 })).toBeUndefined()
  expect(applyList(empty, steps({ advance: true })!, H)).toBe(empty)
})

test('the model: TaskCreate and TaskUpdate items by their own id, renamed, moved on, deleted', () => {
  setLang('en')
  const H = 60 * 60_000
  const M = 60_000
  const todo = (...xs: [string, string][]) =>
    listChangeOf('TodoWrite', { todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) }, undefined)!
  const empty: Board = { tasks: [] }
  // TaskCreate and TaskUpdate: items by their own id, renamed, moved on, deleted.
  let k: Board = empty
  const run = (tool: string, input: Record<string, unknown>, result?: unknown) => {
    k = applyList(k, listChangeOf(tool, input, result)!, H)
  }
  run('TaskCreate', { subject: 'Map the API', description: 'endpoints' }, { task: { id: '1', subject: 'Map the API' } })
  run('TaskCreate', { subject: 'Write the client', description: 'a client' }, { task: { id: '2', subject: 'Write the client' } })
  run('TaskUpdate', { taskId: '1', status: 'in_progress' }, { success: true, taskId: '1', updatedFields: ['status'] })
  run('TaskUpdate', { taskId: '2', subject: 'Write the API client' })
  expect(k.tasks[0]!.stages.map(s => `${s.id}:${s.name}:${s.status}`).join()).toBe('todo-1:Map the API:run,todo-2:Write the API client:ahead')
  run('TaskUpdate', { taskId: '1', status: 'deleted' })
  expect(k.tasks[0]!.stages.map(s => s.id).join()).toBe('todo-2')
  expect(listChangeOf('TaskUpdate', { status: 'completed' }, undefined)).toBeUndefined()
})

test('the model: a plan the user approved gives its numbered steps, until the agent keeps a list of its own', () => {
  setLang('en')
  const H = 60 * 60_000
  const M = 60_000
  const todo = (...xs: [string, string][]) =>
    listChangeOf('TodoWrite', { todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) }, undefined)!
  const empty: Board = { tasks: [] }
  // A plan the user approved: its top-level numbered steps (bullets of context and nested lines left out), at most 12.
  const PLAN_TEXT = '# Export\n\n## Context\n- the page has no export\n- users ask for CSV\n\n## Steps\n1. **Add** the button\n2. Write the `csv` builder\n   - a nested detail\n3. Test it\n'
  expect(planSteps(PLAN_TEXT)).toEqual(['Add the button', 'Write the csv builder', 'Test it'])
  expect(planSteps('- only bullets\n- two of them')).toEqual(['only bullets', 'two of them'])
  expect(planSteps('1. one step\n- and a bullet')).toEqual([])
  expect(planSteps(Array.from({ length: 15 }, (_, n) => `${n + 1}. step ${n + 1}`).join('\n')).length).toBe(12)
  const exit = listChangeOf('ExitPlanMode', {}, { plan: PLAN_TEXT, isAgent: false })!
  expect(applyList(empty, exit, H).tasks[0]!.stages.map(s => `${s.name}:${s.status}`).join()).toBe('Add the button:ahead,Write the csv builder:ahead,Test it:ahead')
  // Only while there is no list of the agent's own: a plan approved again takes the place of the first one's steps.
  const fromPlan = applyList(empty, exit, H)
  expect(fromPlan.tasks[0]!.stages.map(s => s.id).join()).toBe('plan-1,plan-2,plan-3')
  const again = applyList(fromPlan, listChangeOf('ExitPlanMode', {}, { plan: '1. Only this\n2. And that', isAgent: false })!, H + 1)
  expect(again.tasks[0]!.stages.map(s => s.name).join()).toBe('Only this,And that')
  const withList = applyList(empty, todo(['X', 'in_progress'], ['Y', 'pending']), H)
  expect(applyList(withList, exit, H + 1)).toBe(withList)
  // The agent's first item, a whole list or one TaskCreate, takes the place of the plan's steps.
  expect(applyList(fromPlan, todo(['Add the button', 'in_progress'], ['Ship', 'pending']), H + 1).tasks[0]!.stages.map(s => `${s.id}:${s.name}`).join()).toBe(
    'todo-1:Add the button,todo-2:Ship',
  )
  const created = applyList(fromPlan, listChangeOf('TaskCreate', { subject: 'Add the button', description: '' }, { task: { id: '1', subject: 'Add the button' } })!, H + 1)
  expect(created.tasks[0]!.stages.map(s => `${s.id}:${s.name}`).join()).toBe('todo-1:Add the button')
  // A plan with fewer than two steps, or a subagent's, is none.
  expect(listChangeOf('ExitPlanMode', {}, { plan: 'Just do it.', isAgent: false })).toBeUndefined()
  expect(listChangeOf('ExitPlanMode', {}, { plan: PLAN_TEXT, isAgent: true })).toBeUndefined()
  // An older Claude Code gave the plan in the call.
  expect(listChangeOf('ExitPlanMode', { plan: PLAN_TEXT }, undefined)?.items?.length).toBe(3)
})

test('the agent’s task list fills the map while it keeps no plan: an approved plan, TodoWrite, the app’s list; not a subagent’s; no badge says where it came from', EN, async ($, on) => {
  on('tool.run', { tool: 'TodoWrite' }, (_, e) => ({ result: { oldTodos: [], newTodos: (e as { todos?: unknown }).todos } }) as never)
  on('tool.run', { tool: 'mcp__ccd_turn__update_plan' }, () => ({ result: 'Plan updated.' }) as never)
  on('tool.run', { tool: 'ExitPlanMode' }, () => ({ result: { plan: '## Steps\n1. Read the code\n2. Write the fix\n3. Run tests', isAgent: false } }) as never)
  const { call, clock } = await startPane($, on, DAY(10, 0))
  const todos = (...xs: [string, string][]) => ({ todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // A subagent's list is its own: the map stays empty.
  await $.tool.run({ tool: 'TodoWrite', tool_use_id: 'w0', agentId: 'a1', ...todos(['Sub step', 'in_progress'], ['Sub two', 'pending']) } as never)
  await drawn(ui, /^No map yet/)
  // The plan you approved: its steps ahead, the task named by the first line of what you asked for; no badge says the
  // map built it from the agent's list.
  await $.prompt.submit({ text: '\nFix the export bug\nIt drops the last row.' } as never)
  await $.prompt.submit({ text: 'Session context', isMeta: true } as never)
  const approved = await $.tool.run({ tool: 'ExitPlanMode', tool_use_id: 'x1' } as never)
  expect(JSON.stringify(approved)).toContain('Read the code')
  await drawn(ui, /^Fix the export bug$/)
  expect(await ui.find({ type: 'Text', text: /agent’s task list/ })).toBeUndefined()
  await drawn(ui, /^stages done: 0 of 3$/)
  // The list: its items keep the plan's stages; the result passes as the tool gave it.
  await clock.advance(60_000)
  const r = await $.tool.run({ tool: 'TodoWrite', tool_use_id: 'w1', ...todos(['Read the code', 'in_progress'], ['Write the fix', 'pending'], ['Run tests', 'pending']) } as never)
  expect(JSON.stringify(r)).toContain('newTodos')
  await drawn(ui, /^NOW$/)
  // The app's list moves it on: the item at work done, the next one started.
  await clock.advance(60_000)
  await $.tool.run({ tool: 'mcp__ccd_turn__update_plan', tool_use_id: 'u1', advance: true } as never)
  await drawn(ui, /^stages done: 1 of 3$/)
  await drawn(ui, /^10:01 – 10:02$/)
  // The agent's own plan takes the list's place; while that plan has work left, the list stays off the map.
  await call({ op: 'plan', task: 'fix', title: 'Fix the bug', stages: [{ id: 'a', name: 'Find it' }] })
  await drawn(ui, /^Fix the bug$/)
  expect(await ui.find({ type: 'Text', text: /agent’s task list/ })).toBeUndefined()
  expect(await ui.find({ key: 'others' })).toBeUndefined()
  await $.tool.run({ tool: 'TodoWrite', tool_use_id: 'w2', ...todos(['Other work', 'in_progress'], ['More', 'pending']) } as never)
  expect(await ui.find({ type: 'Text', text: /^Other work$/ })).toBeUndefined()
  await ui.unmount()
})

test('one rule for the task at hand; forms go to the agent’s own while it is open; the list never takes over a plan with work left', EN, async ($, on) => {
  // A plan that waits for you, untouched for 7 hours, stays the task; the list is not made.
  let b = steps([FEATURE, { op: 'stage', id: 'brief', status: 'wait', text: 'pick the base' }]).b
  expect(isOpenTask(b.tasks[0]!)).toBe(true)
  expect(applyList(b, { items: [{ name: 'Read answer', status: 'run' }] }, DAY(16, 0))).toBe(b)
  expect(taskFor(b, 'current')?.id).toBe('f')
  // Done, it is no longer the task at hand: the list may come.
  const done = steps(
    FEATURE.stages.map(s => ({ op: 'stage' as const, id: s.id, status: 'done' as const, text: 'ok' })),
    b,
    DAY(10, 0),
  ).b
  expect({ isOpen: isOpenTask(done.tasks[0]!), current: taskFor(done, 'current')?.id }).toEqual({ isOpen: false, current: undefined })
  const listed = applyList(done, { items: [{ name: 'Read answer', status: 'run' }] }, DAY(11, 0))
  expect(listed.activeId).toBe('_todo')
  // Its own task finished, the agent works from its list: a call with no task, and a form, go to the list, whose
  // items move into the next plan. A call that names a stage of the finished task still goes there.
  expect(taskFor(listed, 'call')?.id).toBe('_todo')
  const late = apply(listed, { op: 'note', id: 'spec', kind: 'status', text: 'one more check' }, DAY(11, 1))
  expect(late.task?.id).toBe('f')

  // A decision a form records on the list moves into the plan made next, renamed by the plan's refs.
  let l: Board = applyList({ tasks: [] }, { items: [{ name: 'Read code', status: 'run' }, { name: 'Ask base', status: 'ahead' }] }, DAY(9, 0))
  const q = { question: 'Which base?', header: 'Base', options: [{ label: 'Wiki' }, { label: 'PDF' }], multiSelect: false }
  l = recordForm(l, { questions: [q], metadata: { source: 'decision' } }, { answers: { 'Which base?': 'PDF' } }, DAY(9, 1), taskFor(l, 'call')!.id).board
  l = recordForm(l, { questions: [q] }, { answers: { 'Which base?': 'Wiki' } }, DAY(9, 2), '_todo').board
  const planned = apply(l, FEATURE, DAY(9, 3))
  expect(planned.reply).toContain('Moved from the task list to «Research»: decisions D1 → D1; answers: 1.')
  const t = planned.board.tasks
  expect(t.map(x => x.id)).toEqual(['f'])
  expect(t[0]!.stages[0]!.items.map(x => ({ kind: x.kind, key: x.ref ?? x.id }))).toEqual([
    { kind: 'decision', key: 'D1' },
    { kind: 'answer', key: 'n1' },
  ])
  // A plan that already holds D1: the list's D1 comes in as D2.
  let l2 = applyList(steps([FEATURE, { op: 'stage', id: 'research', status: 'run' }, { op: 'note', kind: 'decision', text: 'mine', by: 'agent' }]).b, { items: [] }, DAY(9, 5))
  l2 = { ...l2, tasks: [...l2.tasks, { id: '_todo', title: 'L', isAuto: true, updatedAt: 1, lastMarkAt: 1, stages: [{ id: 'todo-1', name: 'X', status: 'run', agents: [], items: [{ kind: 'decision', text: 'from the list', by: 'user', ref: 'D1', at: 5 }] }] }] }
  const re = apply(l2, { op: 'plan', task: 'f' }, DAY(10, 0))
  expect(re.reply).toContain('decisions D1 → D2')
  expect(re.board.tasks.map(x => x.id)).toEqual(['f'])

  // The pane: a decision form answered 7 hours after the last mark is recorded.
  on('tool.run', { tool: 'AskUserQuestion' }, (_, e) => ({ result: { questions: (e as { questions?: unknown }).questions, answers: { [BASE_Q.question]: 'PDF' } } }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'brief', status: 'wait', text: 'pick the base' })
  await clock.advance(7 * HOUR)
  const r = (await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: 'q2', questions: [BASE_Q], metadata: { source: 'decision' } } as never)) as { context?: string[] }
  expect(JSON.stringify(r.context ?? [])).toContain("recorded the user's decision D1 from the form")
})

test('your own task finished and the agent works from its list: a form goes to the list, and moves with it into the next plan', () => {
  const done = steps([FEATURE, ...FEATURE.stages.map(s => ({ op: 'stage' as const, id: s.id, status: 'done' as const, text: 'ok' }))]).b
  const listed = applyList(done, { items: [{ name: 'Look at the follow-up', status: 'run' }, { name: 'Ask the base', status: 'ahead' }] }, DAY(11, 0))
  const to = taskFor(listed, 'call')!.id
  const rec = recordForm(listed, { questions: [BASE_Q], metadata: { source: 'decision' } }, { answers: { [BASE_Q.question]: 'PDF' } }, DAY(11, 5), to)
  const g = apply(rec.board, { op: 'plan', task: 'g', title: 'Follow-up', stages: [{ id: 'a', name: 'A' }] }, DAY(11, 10))
  const n = (id: string) => g.board.tasks.find(t => t.id === id)?.stages.flatMap(s => s.items).filter(i => i.kind === 'decision').length
  expect({ to, pane: taskFor(rec.board, 'pane')?.id, inG: n('g'), inF: n('f') }).toEqual({ to: '_todo', pane: '_todo', inG: 1, inF: 0 })
  expect(g.reply).toContain('Moved from the task list to «A»: decisions D1 → D1.')
})

test('the map’s own list is named after the work: a new list for other work takes the latest request of four words or more; a short reply or a list that goes on keeps the name', EN, async ($, on) => {
  on('tool.run', { tool: 'TodoWrite' }, (_, e) => ({ result: { oldTodos: [], newTodos: (e as { todos?: unknown }).todos } }) as never)
  const { clock } = await startPane($, on, DAY(10, 0))
  const todos = (...xs: [string, string][]) => ({ todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) })
  const write = async (id: string, ...xs: [string, string][]) => {
    await clock.advance(5 * 60_000)
    await $.tool.run({ tool: 'TodoWrite', tool_use_id: id, ...todos(...xs) } as never)
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await $.prompt.submit({ text: 'Review the export pull request' } as never)
  await write('w1', ['Read the diff', 'in_progress'], ['Write comments', 'pending'])
  await drawn(ui, /^Review the export pull request$/)
  // A short reply is no name; the list that goes on keeps its own.
  await $.prompt.submit({ text: 'ok, go on' } as never)
  await write('w2', ['Read the diff', 'completed'], ['Write comments', 'in_progress'], ['Sum up', 'pending'])
  await write('w3', ['Read the diff', 'completed'], ['Write comments', 'completed'], ['Sum up', 'completed'])
  await drawn(ui, /^Review the export pull request$/)
  // The list done, the next one is for other work: it takes the request that asked for it.
  await $.prompt.submit({ text: 'Now fix the flaky login test' } as never)
  await write('w4', ['Find the race', 'in_progress'], ['Fix and rerun', 'pending'])
  await drawn(ui, /^Now fix the flaky login test$/)
  expect(await ui.find({ type: 'Text', text: /^Review the export pull request$/ })).toBeUndefined()
  // A list replaced whole while still open is other work too; a reply too short to be a name keeps the last one.
  await $.prompt.submit({ text: 'stop, do this' } as never)
  await write('w5', ['Check the logs', 'in_progress'])
  await drawn(ui, /^Now fix the flaky login test$/)
  await $.prompt.submit({ text: 'Drop that and update the changelog' } as never)
  await write('w6', ['Write the entry', 'in_progress'])
  await drawn(ui, /^Drop that and update the changelog$/)
  await ui.unmount()
  expect(['yes, do it', 'ok', 'Fix the login test', 'Update the changelog for the release'].map(x => isTitlePrompt(x))).toEqual([
    false,
    false,
    true,
    true,
  ])
})

test('a question names no list; a list that takes up other work while it holds your decisions stays a finished task of its own', EN, async ($, on) => {
  // A message that asks a question names nothing, however long.
  expect([isTitlePrompt('Why is the race only on CI?'), isTitlePrompt('Why is the race only on CI？'), isTitlePrompt('Fix the race on CI')]).toEqual([false, false, true])
  on('tool.run', { tool: 'TodoWrite' }, (_, e) => ({ result: { oldTodos: [], newTodos: (e as { todos?: unknown }).todos } }) as never)
  formsAnswer(on, () => ({ answers: { [BASE_Q.question]: 'PDF' } }))
  const state = watchState(on)
  const { clock } = await startPane($, on, DAY(10, 0))
  const write = async (id: string, ...xs: [string, string][]) => {
    await clock.advance(5 * 60_000)
    await $.tool.run({ tool: 'TodoWrite', tool_use_id: id, todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) } as never)
  }
  const tasks = () => (state.last.get('board') as Board).tasks.map(x => `${x.id}${x.isAuto ? ' (list)' : ''}: ${x.title} [${x.stages.map(s => `${s.name}:${s.status}`).join(', ')}]`)
  await $.prompt.submit({ text: 'Fix the flaky race test in the export job' } as never)
  await write('w1', ['Read the race test', 'in_progress'], ['Fix the race', 'pending'])
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [BASE_Q], metadata: { source: 'decision' } } as never)
  // A question, then the same work in other words: the list keeps its name and your decision.
  await $.prompt.submit({ text: 'Why is the race only on CI?' } as never)
  await write('w2', ['Look at the CI logs', 'in_progress'], ['Patch the lock', 'pending'])
  expect(tasks()).toEqual(['_todo (list): Fix the flaky race test in the export job [Look at the CI logs:run, Patch the lock:ahead]'])
  // Other work, asked for: the old list stays done under its name with your decision; a new list starts.
  await $.prompt.submit({ text: 'Update the changelog for the release' } as never)
  await write('w3', ['Draft the changelog', 'in_progress'])
  expect(tasks()).toEqual([
    '_todo-2: Fix the flaky race test in the export job [Look at the CI logs:done]',
    '_todo (list): Update the changelog for the release [Draft the changelog:run]',
  ])
  const b = state.last.get('board') as Board
  expect(b.tasks[0]!.stages.flatMap(s => s.items).filter(x => x.kind === 'decision').map(x => x.text)).toEqual(['Base — PDF'])
  expect({ active: b.activeId, open: isOpenTask(b.tasks[0]!) }).toEqual({ active: '_todo', open: false })
  // The item still at work was never marked done: the map closed it, in orange, and says why; the one never begun went.
  const logs = b.tasks[0]!.stages[0]!
  expect({ closed: isClosedByMap(logs), state: stateLine(logs, b.tasks[0]!) }).toEqual({ closed: true, state: 'closed without a mark: the agent took up other work' })
  expect(b.tasks[0]!.feed!.filter(f => f.kind === 'closed').map(f => `${f.text}${isWarnFeed(f, b.tasks[0]!) ? ' (orange)' : ''}`)).toEqual([
    '“Look at the CI logs” closed without a mark: the agent took up other work (orange)',
  ])
  // With none of your decisions on it, a list for other work is named again, as before.
  await $.prompt.submit({ text: 'Bump the version in the manifest' } as never)
  await write('w4', ['Draft the changelog', 'completed'])
  await write('w5', ['Edit the manifest', 'in_progress'])
  expect(tasks().slice(1)).toEqual(['_todo (list): Bump the version in the manifest [Edit the manifest:run]'])
})

test('a list done, then new items added to it for other work while it holds your decisions: the new list takes only the new items', EN, async ($, on) => {
  on('tool.run', { tool: 'TodoWrite' }, (_, e) => ({ result: { oldTodos: [], newTodos: (e as { todos?: unknown }).todos } }) as never)
  formsAnswer(on, () => ({ answers: { [BASE_Q.question]: 'Wiki' } }))
  const state = watchState(on)
  const { clock } = await startPane($, on, DAY(10, 0))
  const write = async (id: string, ...xs: [string, string][]) => {
    await clock.advance(5 * 60_000)
    await $.tool.run({ tool: 'TodoWrite', tool_use_id: id, todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) } as never)
  }
  const tasks = () => (state.last.get('board') as Board).tasks.map(x => `${x.id}: ${x.title} [${x.stages.map(s => `${s.name}:${s.status}${isClosedByMap(s) ? ' (closed by the map)' : ''}`).join(', ')}]`)
  await $.prompt.submit({ text: 'Review the export pull request' } as never)
  await write('w1', ['Read the diff', 'in_progress'], ['Write comments', 'pending'])
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [BASE_Q], metadata: { source: 'decision' } } as never)
  await write('w2', ['Read the diff', 'completed'], ['Write comments', 'completed'])
  await $.prompt.submit({ text: 'Now also fix the typo in the README' } as never)
  await write('w3', ['Read the diff', 'completed'], ['Write comments', 'completed'], ['Fix the typo', 'in_progress'])
  expect(tasks()).toEqual(['_todo-2: Review the export pull request [Read the diff:done, Write comments:done]', '_todo: Now also fix the typo in the README [Fix the typo:run]'])
  // The items done stay as they were done, in the task they were done in.
  const old = (state.last.get('board') as Board).tasks[0]!
  expect(old.stages.map(s => s.endedAt)).toEqual([DAY(10, 10), DAY(10, 10)])
  // The whole list again, as every later write sends it: the old items stay with the task they were done in, every time.
  await write('w4', ['Read the diff', 'completed'], ['Write comments', 'completed'], ['Fix the typo', 'completed'])
  await write('w5', ['Read the diff', 'completed'], ['Write comments', 'completed'], ['Fix the typo', 'completed'], ['Rerun the checks', 'in_progress'])
  expect(tasks()).toEqual([
    '_todo-2: Review the export pull request [Read the diff:done, Write comments:done]',
    '_todo: Now also fix the typo in the README [Fix the typo:done, Rerun the checks:run]',
  ])
  // Saved and read again, the list still knows what it left behind.
  expect(normalizeTask(JSON.parse(JSON.stringify((state.last.get('board') as Board).tasks[1]!)))!.retired?.items).toEqual([
    { name: 'Read the diff', status: 'done' },
    { name: 'Write comments', status: 'done' },
  ])
  // A list that drops the new items but still sends the old ones is no new list: those stay left out.
  await write('w6', ['Read the diff', 'completed'], ['Write comments', 'completed'], ['Ship the fix', 'in_progress'])
  expect(tasks().slice(-1)).toEqual(['_todo: Now also fix the typo in the README [Ship the fix:run]'])
  // A list made wholly of new items replaces it: what was left behind is forgotten, and a name of it may come back.
  await write('w7', ['Tag the release', 'in_progress'])
  await write('w8', ['Tag the release', 'completed'], ['Read the diff', 'in_progress'])
  expect(tasks().slice(-1)).toEqual(['_todo: Now also fix the typo in the README [Tag the release:done, Read the diff:run]'])
})

test('two lists left for other work in a row: each keeps its items, a list taken up again later gets only the new ones; a list left is not complete', EN, async ($, on) => {
  on('tool.run', { tool: 'TodoWrite' }, (_, e) => ({ result: { oldTodos: [], newTodos: (e as { todos?: unknown }).todos } }) as never)
  formsAnswer(on, () => ({ answers: { [BASE_Q.question]: 'Wiki' } }))
  const state = watchState(on)
  const { clock } = await startPane($, on, DAY(10, 0))
  const write = async (id: string, ...xs: [string, string][]) => {
    await clock.advance(5 * 60_000)
    await $.tool.run({ tool: 'TodoWrite', tool_use_id: id, todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) } as never)
  }
  const ask = async (id: string) => $.tool.call({ tool: 'AskUserQuestion', tool_use_id: id, questions: [BASE_Q], metadata: { source: 'decision' } } as never)
  const tasks = () => (state.last.get('board') as Board).tasks.map(x => `${x.id}: ${x.title} [${x.stages.map(s => `${s.name}:${s.status}${isClosedByMap(s) ? ' (closed by the map)' : ''}`).join(', ')}]`)
  await $.prompt.submit({ text: 'Review the export pull request' } as never)
  await write('w1', ['Read the diff', 'in_progress'], ['Write comments', 'pending'])
  await ask('q1')
  await $.prompt.submit({ text: 'Now fix the flaky login test' } as never)
  await write('w2', ['Find the race', 'in_progress'], ['Fix and rerun', 'pending'])
  await ask('q2')
  await $.prompt.submit({ text: 'Then go back and finish the review comments' } as never)
  await write('w3', ['Write comments', 'in_progress'], ['Post the review', 'pending'])
  // Each list remembers only the items it held: «Write comments», never begun, went with the first, so it comes in as
  // new work.
  expect(tasks()).toEqual([
    '_todo-2: Review the export pull request [Read the diff:done (closed by the map)]',
    '_todo-3: Now fix the flaky login test [Find the race:done (closed by the map)]',
    '_todo: Then go back and finish the review comments [Write comments:run, Post the review:ahead]',
  ])
  const b = state.last.get('board') as Board
  // A list left for other work is finished but not complete: its line says so in grey, its count has no stage done,
  // its bar no green.
  const left = b.tasks[0]!
  expect([taskStatus(left), isLeftForOtherWork(left), isLeftForOtherWork(b.tasks[2]!)]).toEqual(['done', true, false])
  expect(progressOf(left).text).toBe('stages done: 0 of 1, closed without a mark: 1')
  expect(progressSvg(left, 300)).not.toContain(`fill="${GREEN}"`)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // Among the other tasks, its node is no «done».
  await ui.press({ key: 'others' })
  const aside = (await ui.findAll({ type: 'Svg' })).filter(x => x.props.alt === 'Task set aside').map(x => String(x.props.source))
  expect(aside.length).toBe(2)
  // A grey disc with a pause, never a tick: not the outlined ring of a stage where you decide either.
  for (const source of aside) {
    expect([source.includes('M7 11.4l2.7 2.7'), source.includes(`<circle cx="11" cy="11" r="8.4" fill="${LINE}"/>`), (source.match(/<rect /g) ?? []).length]).toEqual([false, true, 2])
  }
  // The legend names it, and the hollow tick of a stage the map closed.
  await ui.press({ key: 'legend' })
  await drawn(ui, /^a task set aside for other work$/)
  await drawn(ui, /^closed without a mark$/)
  const button = (await ui.findAll({ type: 'Button' })).find(x => String(x.props.label).startsWith('Review the export'))
  await ui.press({ key: String(button?.key) })
  await drawn(ui, /^Task set aside: the agent took up other work$/)
  expect(await ui.find({ type: 'Text', text: /^Task complete/ })).toBeUndefined()
  await ui.unmount()
  // In a terminal, a dim «‖»: no tick, and not the «⏸» of a stage where you decide. The two among the other tasks come
  // first, before the task at hand; the legend, still open, has the third.
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await term.press({ key: 'back' })
  const signs = (await term.findAll({ type: 'Text' })).filter(x => x.text === '‖' || x.text === '✓').map(x => `${x.text}${x.props.dimColor ? ' dim' : ''}`)
  expect([signs.slice(0, 2), signs.filter(x => x.startsWith('‖'))]).toEqual([['‖ dim', '‖ dim'], ['‖ dim', '‖ dim', '‖ dim']])
  await term.unmount()
  withLang('ru', () => expect([t('head.taskLeft'), t('head.taskLeftWhy')]).toEqual(['Задача оставлена', 'агент взялся за другую работу']))
})

test('an item a list left for other work holds goes only with its name and its status then, as many times as it stood there; any other is new work', () => {
  setLang('en')
  const todo = (...xs: [string, string][]) =>
    listChangeOf('TodoWrite', { todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) }, undefined)!
  const decide = (b: Board, at: number) => recordForm(b, { questions: [BASE_Q], metadata: { source: 'decision' } }, { answers: { [BASE_Q.question]: 'Wiki' } }, at).board
  const lists = (b: Board) => b.tasks.map(x => `${x.id}: ${x.stages.map(s => `${s.name}:${s.status}`).join(', ')}`)
  const SPEC = 'Write the export spec please'
  const BUG = 'Now fix the login bug please'
  // A list replaced whole while it holds a decision: an item of the new work named as an old one is new work.
  let b: Board = { tasks: [] }
  b = applyList(b, todo(['Write the spec', 'in_progress'], ['Run tests', 'pending']), DAY(9, 0), SPEC)
  b = decide(b, DAY(9, 5))
  b = applyList(b, todo(['Write the spec', 'completed'], ['Run tests', 'in_progress']), DAY(9, 10), SPEC)
  b = applyList(b, todo(['Fix the login bug', 'in_progress'], ['Update the docs', 'pending']), DAY(9, 20), BUG)
  b = applyList(b, todo(['Fix the login bug', 'completed'], ['Update the docs', 'in_progress'], ['Run tests', 'pending']), DAY(9, 30), BUG)
  b = applyList(b, todo(['Fix the login bug', 'completed'], ['Update the docs', 'completed'], ['Run tests', 'in_progress']), DAY(9, 40), BUG)
  expect(lists(b)).toEqual(['_todo-2: Write the spec:done, Run tests:done', '_todo: Fix the login bug:done, Update the docs:done, Run tests:run'])
  // An old item the new list takes up again, at work now: new work too.
  let e: Board = { tasks: [] }
  e = applyList(e, todo(['Read the diff', 'in_progress'], ['Write comments', 'pending']), DAY(9, 0), 'Review the export pull request')
  e = decide(e, DAY(9, 5))
  e = applyList(e, todo(['Find the race', 'in_progress']), DAY(9, 10), 'Now fix the flaky login test')
  e = applyList(e, todo(['Find the race', 'completed'], ['Read the diff', 'in_progress']), DAY(9, 15), 'Now fix the flaky login test')
  expect(lists(e).slice(-1)).toEqual(['_todo: Find the race:done, Read the diff:run'])
  // With TaskCreate and TaskUpdate an item goes by its id alone: a new id of an old name is new work.
  let pr = SPEC
  const create = (b0: Board, id: string, subject: string, at: number) => applyList(b0, listChangeOf('TaskCreate', { subject, description: subject }, { task: { id, subject } })!, at, pr)
  const set = (b0: Board, id: string, status: string, at: number) => applyList(b0, listChangeOf('TaskUpdate', { taskId: id, status }, { success: true })!, at, pr)
  let c: Board = { tasks: [] }
  c = create(c, '1', 'Write the spec', DAY(9, 0))
  c = create(c, '2', 'Run tests', DAY(9, 0))
  c = set(c, '1', 'in_progress', DAY(9, 1))
  c = decide(c, DAY(9, 5))
  c = set(c, '1', 'completed', DAY(9, 6))
  c = set(c, '2', 'in_progress', DAY(9, 7))
  c = set(c, '2', 'completed', DAY(9, 8))
  pr = BUG
  c = create(c, '3', 'Fix the login bug', DAY(9, 20))
  c = set(c, '3', 'in_progress', DAY(9, 21))
  c = create(c, '4', 'Run tests', DAY(9, 30))
  c = set(c, '3', 'completed', DAY(9, 31))
  c = set(c, '4', 'in_progress', DAY(9, 32))
  expect(lists(c).slice(-1)).toEqual(['_todo: Fix the login bug:done, Run tests:run'])
  // The old ones by their ids stay with the task they were done in.
  expect(lists(set(c, '2', 'completed', DAY(9, 33))).slice(-1)).toEqual(['_todo: Fix the login bug:done, Run tests:run'])
})

test('a list left for other work twice: what each left out is still left out, so the first list’s items never come back', () => {
  setLang('en')
  const todo = (...xs: [string, string][]) =>
    listChangeOf('TodoWrite', { todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) }, undefined)!
  const decide = (b: Board, at: number) => recordForm(b, { questions: [BASE_Q], metadata: { source: 'decision' } }, { answers: { [BASE_Q.question]: 'Wiki' } }, at).board
  const lists = (b: Board) => b.tasks.map(x => `${x.id}: ${x.stages.map(s => `${s.name}:${s.status}`).join(', ')}`)
  const old: [string, string][] = [['Read the diff', 'completed'], ['Write comments', 'completed']]
  let b: Board = { tasks: [] }
  b = applyList(b, todo(['Read the diff', 'in_progress'], ['Write comments', 'pending']), DAY(9, 0), 'Review the export pull request')
  b = decide(b, DAY(9, 5))
  b = applyList(b, todo(...old), DAY(9, 10), 'Review the export pull request')
  b = applyList(b, todo(...old, ['Fix the typo', 'in_progress']), DAY(9, 20), 'Now also fix the typo in the README')
  b = decide(b, DAY(9, 22))
  b = applyList(b, todo(...old, ['Fix the typo', 'completed']), DAY(9, 25), 'Now also fix the typo in the README')
  b = applyList(b, todo(...old, ['Fix the typo', 'completed'], ['Bump the version', 'in_progress']), DAY(9, 30), 'Then bump the version for the release')
  b = applyList(b, todo(...old, ['Fix the typo', 'completed'], ['Bump the version', 'completed']), DAY(9, 35), 'Then bump the version for the release')
  expect(lists(b)).toEqual(['_todo-2: Read the diff:done, Write comments:done', '_todo-3: Fix the typo:done', '_todo: Bump the version:done'])
  expect(b.tasks[2]!.retired?.items.map(x => x.name)).toEqual(['Read the diff', 'Write comments', 'Fix the typo'])
  // A list a 0.8 pre-release build left kept names alone: each is read as an item done.
  const legacy = normalizeTask({ ...JSON.parse(JSON.stringify(b.tasks[2]!)), retired: { names: ['Read the diff'], ids: ['todo-1'] } })!
  expect(legacy.retired).toEqual({ items: [{ name: 'Read the diff', status: 'done' }], ids: ['todo-1'] })
})

test('a list left for other work, then the new list adds a step named as an old one and works on it: the panel shows it at work', EN, async ($, on) => {
  on('tool.run', { tool: 'TodoWrite' }, (_, e) => ({ result: { oldTodos: [], newTodos: (e as { todos?: unknown }).todos } }) as never)
  formsAnswer(on, () => ({ answers: { [BASE_Q.question]: 'Wiki' } }))
  const { clock } = await startPane($, on, DAY(10, 0))
  const write = async (id: string, ...xs: [string, string][]) => {
    await clock.advance(5 * 60_000)
    await $.tool.run({ tool: 'TodoWrite', tool_use_id: id, todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) } as never)
  }
  await $.prompt.submit({ text: 'Write the export spec please' } as never)
  await write('w1', ['Write the spec', 'in_progress'], ['Run tests', 'pending'])
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [BASE_Q], metadata: { source: 'decision' } } as never)
  await write('w2', ['Write the spec', 'completed'], ['Run tests', 'in_progress'])
  await write('w3', ['Write the spec', 'completed'], ['Run tests', 'completed'])
  await $.prompt.submit({ text: 'Now fix the login bug please' } as never)
  await write('w4', ['Write the spec', 'completed'], ['Run tests', 'completed'], ['Fix the login bug', 'in_progress'], ['Run tests', 'pending'])
  await write('w5', ['Write the spec', 'completed'], ['Run tests', 'completed'], ['Fix the login bug', 'completed'], ['Run tests', 'in_progress'])
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^Now fix the login bug please$/)
  await drawn(ui, /^stages done: 1 of 2$/)
  await drawn(ui, /^Run tests$/)
  expect(await ui.find({ type: 'Text', text: /^Task complete/ })).toBeUndefined()
  await ui.unmount()
})

// ── The board, its file, compaction ──────────────────────────────────────────

test('the model: the board keeps five tasks whole; an agent the session no longer knows is closed', () => {
  setLang('en')
  // The board keeps five tasks whole; the rest go to the archive.
  let big: Board = { tasks: [] }
  for (let k = 0; k < 8; k++) big = apply(big, { op: 'plan', task: `t${k}`, title: `T${k}`, stages: [{ id: 's', name: 'S' }] }, k).board
  big = fit(big)
  expect(big.tasks.length).toBe(5)
  expect(big.archive?.length).toBe(3)

  // An agent the session no longer knows, and this load did not see start, is closed.
  const withAgent = attachAgent(
    apply({ tasks: [] }, { op: 'stage', id: 's', status: 'run' }, 1).board.tasks.length
      ? { tasks: [] }
      : apply(apply({ tasks: [] }, { op: 'plan', task: 'q', stages: [{ id: 's', name: 'S' }] }, 1).board, { op: 'stage', id: 's', status: 'run' }, 2).board,
    { key: 'old', label: 'old', status: 'run', startedAt: 1 },
  )
  const synced = syncAgents(withAgent, new Map(), new Set(), 9)
  expect(synced.tasks[0]?.stages[0]?.agents[0]?.status).toBe('done')
  const failed = syncAgents(withAgent, new Map([['old', 'failed']]), new Set(['old']), 9)
  expect(failed.tasks[0]?.stages[0]?.agents[0]?.status).toBe('failed')
})

test('the map file: another task is not written over, a broken one is put aside, a subagent may not mark', EN, async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  const files = new Map<string, string>()
  const norm = (x: string) => x.replace(/\\/g, '/')
  on('fs.exists', (_: unknown, e: { path: string }) => ({ value: files.has(norm(e.path)) }) as never)
  on('fs.read', (_: unknown, e: { path: string }) => ({ value: files.get(norm(e.path)) }) as never)
  on('fs.write', (_: unknown, e: { path: string; text: string }) => {
    files.set(norm(e.path), e.text)
    return { value: undefined } as never
  })
  on('fs.rename', (_: unknown, e: { from: string; to: string }) => {
    files.set(norm(e.to), files.get(norm(e.from)) ?? '')
    files.delete(norm(e.from))
    return { value: undefined } as never
  })
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (_, e) => $.tool.run(e))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const call = (input: Record<string, unknown>) => $.tool.call({ tool: TOOL, tool_use_id: `t${Math.random()}`, ...input } as never)

  await call({ op: 'plan', task: 'one', title: 'First', file: 'C:/r/a/README.md', stages: [{ id: 's', name: 'S' }] })
  // Written in one step: the file holds the task, no temporary file is left.
  expect(JSON.parse(files.get('C:/r/a/progress.json') ?? '{}').id).toBe('one')
  expect(files.has('C:/r/a/progress.json.tmp')).toBe(false)
  // Another task on the same file is refused, with the id to pass.
  const other = await call({ op: 'plan', task: 'two', title: 'Second', file: 'C:/r/a/README.md', stages: [{ id: 's', name: 'S' }] })
  expect(JSON.stringify(other)).toContain('holds the map of task')
  expect(JSON.parse(files.get('C:/r/a/progress.json') ?? '{}').id).toBe('one')
  // A plan with no task id picks up the one in the file.
  files.set('C:/r/b/progress.json', JSON.stringify({ id: 'old', title: 'Old', stages: [{ id: 'x', name: 'X', status: 'done' }] }))
  await call({ op: 'plan', file: 'C:/r/b/README.md' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /^Old$/ })).toBeDefined()
  await ui.unmount()
  // A file the map did not write is never changed or moved: the call is refused.
  files.set('C:/r/c/progress.json', '{not json')
  const foreign = await call({ op: 'plan', task: 'new', title: 'New', file: 'C:/r/c/README.md', stages: [{ id: 's', name: 'S' }] })
  expect(JSON.stringify(foreign)).toContain('not a map this mod wrote')
  expect(files.get('C:/r/c/progress.json')).toBe('{not json')
  files.set('C:/r/e/progress.json', JSON.stringify({ name: 'someone-else', version: '1.0.0' }))
  await call({ op: 'plan', task: 'new', title: 'New', file: 'C:/r/e/STATUS.md', stages: [{ id: 's', name: 'S' }] })
  expect(JSON.parse(files.get('C:/r/e/progress.json') ?? '{}').name).toBe('someone-else')
  // A .json the agent names as the state file stays as it is: the map goes to progress.json beside it.
  files.set('C:/r/f/package.json', '{"name":"app"}')
  await call({ op: 'plan', task: 'pkg', title: 'Package', file: 'C:/r/f/package.json', stages: [{ id: 's', name: 'S' }] })
  expect(files.get('C:/r/f/package.json')).toBe('{"name":"app"}')
  expect(JSON.parse(files.get('C:/r/f/progress.json') ?? '{}').kind).toBe('process-map')
  // A map of the mod's own that cannot be read is put aside, and the task starts afresh.
  files.set('C:/r/g/progress.json', JSON.stringify({ kind: 'process-map', id: 7 }))
  const fresh = await call({ op: 'plan', task: 'newer', title: 'Newer', file: 'C:/r/g/README.md', stages: [{ id: 's', name: 'S' }] })
  expect(JSON.stringify(fresh)).toContain('broken')
  expect([...files.keys()].some(k => k.startsWith('C:/r/g/progress.broken-'))).toBe(true)
  expect(JSON.parse(files.get('C:/r/g/progress.json') ?? '{}').id).toBe('newer')
  // A subagent's call is refused.
  const sub = await $.tool.call({ tool: TOOL, tool_use_id: 'sub', agentId: 'a1', op: 'stage', id: 's', status: 'run' } as never)
  expect(JSON.stringify(sub)).toContain('main agent')
})

test('a map saved by 0.4 opens: a decision with the legacy author value is yours, its Russian log stays as written', EN, async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  const files = new Map<string, string>()
  const norm = (x: string) => x.replace(/\\/g, '/')
  on('fs.exists', (_: unknown, e: { path: string }) => ({ value: files.has(norm(e.path)) }) as never)
  on('fs.read', (_: unknown, e: { path: string }) => ({ value: files.get(norm(e.path)) }) as never)
  on('fs.write', (_: unknown, e: { path: string; text: string }) => {
    files.set(norm(e.path), e.text)
    return { value: undefined } as never
  })
  on('fs.rename', (_: unknown, e: { from: string; to: string }) => {
    files.set(norm(e.to), files.get(norm(e.from)) ?? '')
    files.delete(norm(e.from))
    return { value: undefined } as never
  })
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (_, e) => $.tool.run(e))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // The log entry as the map wrote it then, in Russian: from the Russian table, for a stage named X.
  const oldLog = `✓ ${ru['feed.done'].replace('{stage}', ru['common.quoted'].replace('{text}', 'X'))}`
  files.set(
    'C:/r/old/progress.json',
    JSON.stringify({
      v: 1,
      id: 'old',
      title: 'Old task',
      updatedAt: 1_000_000,
      lastMarkAt: 1_000_000,
      stages: [{ id: 'x', name: 'X', status: 'done', agents: [], items: [{ kind: 'decision', text: 'we go with this', by: 'po', at: 1 }] }],
      feed: [{ at: 1, text: oldLog, stage: 'x' }],
    }),
  )
  await $.tool.call({ tool: TOOL, tool_use_id: 'p', op: 'plan', file: 'C:/r/old/README.md' } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:old:x' })
  // Under your heading on the card; no time of record, the map never kept one.
  expect(await linesFrom(ui, /^YOU DECIDED · 1$/, 2)).toEqual(['YOU DECIDED · 1', 'we go with this'])
  await ui.press({ key: 'feed:old' })
  expect(await ui.find({ type: 'Text', text: new RegExp(`ago · ${literal(oldLog)}$`) })).toBeDefined()
  await ui.unmount()
})

test('the board 0.7 kept with the chat is read after the update, not dropped: the map shows it, and the first write stores it in today’s form', EN, async ($, on) => {
  // As 0.7 kept it: requests with no id, a decision with the legacy author value, log entries with the flags of then.
  const kept = {
    activeId: 'x',
    tasks: [
      {
        id: 'x',
        title: 'Export',
        updatedAt: DAY(8, 30),
        lastMarkAt: DAY(8, 30),
        stages: [
          { id: 'r', name: 'Research', status: 'done', isAutoClosed: true, at: DAY(8, 0), startedAt: DAY(7, 50), endedAt: DAY(8, 0), agents: [], items: [] },
          {
            id: 'a',
            name: 'Brief',
            status: 'done',
            note: 'brief v1',
            at: DAY(8, 20),
            startedAt: DAY(8, 0),
            endedAt: DAY(8, 20),
            agents: [],
            items: [
              { kind: 'decision', text: 'CSV first', by: 'po', ref: 'D1', at: DAY(8, 5) },
              { kind: 'need', text: 'pick the file name', at: DAY(8, 6), isDone: true },
            ],
          },
          { id: 'b', name: 'Prototype', status: 'run', at: DAY(8, 21), startedAt: DAY(8, 21), agents: [], items: [{ kind: 'need', text: 'send the logo', at: DAY(8, 25) }] },
        ],
        feed: [
          { at: DAY(7, 50), text: '▶ “Research”', stage: 'r' },
          { at: DAY(8, 0), text: '“Research” closed without a mark: “Brief” started', isWarn: true, isAutoClose: true, stage: 'r' },
          { at: DAY(8, 0), text: '▶ “Brief”', stage: 'a' },
          { at: DAY(8, 5), text: 'decision: CSV first', isDecision: true, stage: 'a' },
          { at: DAY(8, 20), text: '✓ “Brief” done', stage: 'a' },
          { at: DAY(8, 21), text: '▶ “Prototype”', stage: 'b' },
          { at: DAY(8, 22), text: 'agent replied: on it', isTurn: true },
        ],
      },
    ],
  }
  // The chat taken up again: the value comes back under the tag 0.7 wrote it with, until the map writes its own.
  on('state.get', async (_, e, next) => {
    const got = (await next(e)) as { value: { value?: unknown; version: number } }
    const isNever = (e as { key?: string }).key === 'board' && got.value.version === 0
    return (isNever ? { value: { ...got.value, value: { shape: 'board-1', value: kept } } } : got) as never
  })
  const state = watchState(on)
  const { call } = await startPane($, on, DAY(9, 0))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^Export$/)
  await drawn(ui, /^send the logo$/)
  await ui.unmount()
  // The agent goes on where it was: each request has its id now, the open one closed by it.
  expect(JSON.stringify(await call({ op: 'note', kind: 'need_done', id: 'n2' }))).toContain('Closed 1 request: n2 «send the logo».')
  const stored = state.last.get('board') as Board
  const items = stored.tasks[0]!.stages.flatMap(s => s.items).map(it => `${it.kind} ${it.id ?? it.ref}${it.isDone ? ' done' : ''}`)
  expect(items).toEqual(['decision D1', 'need n1 done', 'need n2 done'])
  expect(stored.tasks[0]!.feed?.map(f => `${f.kind}${f.isWarn ? ' (orange)' : ''}`)).toEqual(['start', 'closed (orange)', 'start', 'decision', 'done', 'start', 'turn'])
  expect(JSON.stringify(stored.tasks[0]!.feed)).not.toMatch(/"(isDecision|isTurn|isAutoClose)"/)
})

test('a task taken up again comes back whole when the chat already holds five', EN, async ($, on) => {
  mock.clock(on, { now: 2_000_000 })
  const files = new Map<string, string>()
  const norm = (x: string) => x.replace(/\\/g, '/')
  on('fs.exists', (_: unknown, e: { path: string }) => ({ value: files.has(norm(e.path)) }) as never)
  on('fs.read', (_: unknown, e: { path: string }) => ({ value: files.get(norm(e.path)) }) as never)
  on('fs.write', (_: unknown, e: { path: string; text: string }) => {
    files.set(norm(e.path), e.text)
    return { value: undefined } as never
  })
  on('fs.rename', (_: unknown, e: { from: string; to: string }) => {
    files.set(norm(e.to), files.get(norm(e.from)) ?? '')
    files.delete(norm(e.from))
    return { value: undefined } as never
  })
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (_, e) => $.tool.run(e))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const call = (input: Record<string, unknown>) => $.tool.call({ tool: TOOL, tool_use_id: `t${Math.random()}`, ...input } as never)
  for (let k = 0; k < 5; k++) await call({ op: 'plan', task: `t${k}`, title: `T${k}`, stages: [{ id: 's', name: 'S' }] })
  files.set(
    'C:/r/old/progress.json',
    JSON.stringify({
      v: 1,
      kind: 'process-map',
      id: 'old',
      title: 'Earlier task',
      updatedAt: 1,
      lastMarkAt: 1,
      stages: [
        { id: 'a', name: 'A', status: 'done', agents: [], items: [] },
        { id: 'b', name: 'B', status: 'run', agents: [], items: [] },
      ],
    }),
  )
  await call({ op: 'plan', file: 'C:/r/old/README.md' })
  const saved = JSON.parse(files.get('C:/r/old/progress.json') ?? '{}')
  expect(saved.id).toBe('old')
  expect(saved.stages.length).toBe(2)
  expect(saved.stages[0].status).toBe('done')
})

test('a map file is read with care: broken parts are dropped, a parent loop is cut, long texts are cut', () => {
  const t = normalizeTask({
    id: 'x',
    stages: [
      { id: 'a', name: 'A', status: 'run', cycle: {}, items: [null, { kind: 'note', text: 1 }, { kind: 'status', text: 'ok', at: 1 }], agents: [null] },
      { id: 'b', name: 'B', parent: 'c' },
      { id: 'c', name: 'C', parent: 'b' },
      { id: 'd', name: 'x'.repeat(5_000), parent: 'd' },
      null,
      { id: 'a', name: 'twice' },
    ],
    feed: [{ at: 1, text: 'f' }, { text: 'no time' }],
  })
  expect(t?.stages.map(s => s.id).join()).toBe('a,b,c,d')
  expect(t?.stages[0]?.cycle?.rounds.length).toBe(0)
  expect(t?.stages[0]?.items.length).toBe(1)
  expect(t?.stages[0]?.agents.length).toBe(0)
  expect(t?.stages.filter(s => s.parent).length).toBe(0)
  expect((t?.stages[3]?.name.length ?? 0) <= 200).toBe(true)
  expect(t?.feed?.length).toBe(1)
  expect(normalizeTask({ id: 'y' })).toBeUndefined()
})

test('one task alone too big for the board keeps its open requests and its latest notes', () => {
  let b: Board = { tasks: [] }
  b = apply(b, { op: 'plan', task: 'big', title: 'Big', stages: [{ id: 's', name: 'S' }] }, 1).board
  b = apply(b, { op: 'note', id: 's', kind: 'need', text: 'answer me' }, 2).board
  for (let k = 0; k < 300; k++) b = apply(b, { op: 'note', id: 's', kind: 'status', text: `note ${k} ${'y'.repeat(400)}` }, 3 + k).board
  const small = fit(b)
  expect(JSON.stringify(small).length <= 90_000).toBe(true)
  const items = small.tasks[0]?.stages[0]?.items ?? []
  expect(items.some(it => it.kind === 'need' && it.text === 'answer me')).toBe(true)
  expect(items[items.length - 1]?.text.startsWith('note 299')).toBe(true)
})

test('a task that first gets its file is joined with the saved copy, whose refs stand; the map never writes over a copy with decisions it lacks', EN, async ($, on) => {
  const { call, files } = await startPane($, on, DAY(9, 0) + 24 * HOUR)
  const saved = {
    v: 1,
    kind: 'process-map',
    id: 'f',
    title: 'Feature',
    updatedAt: DAY(9, 0),
    lastMarkAt: DAY(9, 0),
    file: 'C:/r/f/STATUS.md',
    stages: [{ id: 'brief', name: 'Brief', status: 'done', note: 'v1', agents: [], items: [{ kind: 'decision', text: 'Base: Wiki', by: 'user', ref: 'D1', at: DAY(9, 0) }] }],
  }
  files.set('C:/r/f/progress.json', JSON.stringify(saved))
  // A plan without its file after a restart, then with it: the saved history joins the board.
  await call({ op: 'plan', task: 'f', title: 'Feature', stages: [{ id: 'brief', name: 'Brief' }, { id: 'spec', name: 'Spec' }] })
  await call({ op: 'note', id: 'spec', kind: 'decision', text: 'Spec in English', by: 'agent' })
  const r = (await call({ op: 'plan', task: 'f', file: 'C:/r/f/STATUS.md' })) as { result?: string }
  // The saved D1 keeps its ref, which the agent's notes may name; the board's own D1 is renumbered, and the agent hears it.
  expect(r.result).toContain(
    'Joined with the history saved in C:/r/f/progress.json. The saved history keeps its refs; decisions recorded only on the map are renumbered after them: D1 → D2. Use the new refs.',
  )
  const after = JSON.parse(files.get('C:/r/f/progress.json') ?? '{}')
  const items = (after.stages as Stage[]).flatMap(s => s.items).filter(x => x.kind === 'decision')
  expect(items.map(x => ({ ref: x.ref, text: x.text }))).toEqual([
    { ref: 'D1', text: 'Base: Wiki' },
    { ref: 'D2', text: 'Spec in English' },
  ])
  expect((after.stages as Stage[]).map(s => ({ id: s.id, status: s.status }))).toEqual([
    { id: 'brief', status: 'done' },
    { id: 'spec', status: 'ahead' },
  ])
  // So «replaces: D1» from the agent's own notes hits the saved decision it means.
  await call({ op: 'note', id: 'spec', kind: 'decision', text: 'Base: a shared drive', by: 'user', replaces: 'D1' })
  const now = (JSON.parse(files.get('C:/r/f/progress.json') ?? '{}').stages as Stage[]).flatMap(s => s.items)
  expect(now.map(x => ({ ref: x.ref, text: x.text, replacedBy: x.replacedBy }))).toEqual([
    { ref: 'D1', text: 'Base: Wiki', replacedBy: 'D3' },
    { ref: 'D2', text: 'Spec in English', replacedBy: undefined },
    { ref: 'D3', text: 'Base: a shared drive', replacedBy: undefined },
  ])

  // Another session wrote more decisions to the file: the map refuses to write over them, and says how to join.
  const more = { ...after, stages: after.stages.map((s: Stage) => (s.id === 'spec' ? { ...s, items: [...s.items, { kind: 'decision', text: 'third', by: 'agent', ref: 'D4', at: DAY(9, 30) + 24 * HOUR }, { kind: 'decision', text: 'fourth', by: 'agent', ref: 'D5', at: DAY(9, 31) + 24 * HOUR }] } : s)) }
  files.set('C:/r/f/progress.json', JSON.stringify(more))
  const refused = await call({ op: 'stage', id: 'spec', status: 'run' })
  expect(JSON.stringify(refused)).toContain('C:/r/f/progress.json was not written: it holds decisions, or later changes to them, that the map')
  expect(JSON.parse(files.get('C:/r/f/progress.json') ?? '{}').stages[1].items.length).toBe(3)
  // Joined with op plan and file: everything is kept.
  await call({ op: 'plan', task: 'f', file: 'C:/r/f/STATUS.md' })
  const joined = JSON.parse(files.get('C:/r/f/progress.json') ?? '{}')
  expect((joined.stages as Stage[]).flatMap(s => s.items).filter(x => x.kind === 'decision').map(x => x.ref)).toEqual(['D1', 'D2', 'D3', 'D4', 'D5'])
  expect(joined.stages[1].status).toBe('run')
})

test('the log keeps each entry’s kind, never the old flags: an older entry’s kind is read from its flags and sign, and readers go by the kind; a failed subagent’s entry is dropped; a round, a return and a stage off the plan are never orange', () => {
  setLang('en')
  const stage = { id: 's', name: 'S', status: 'run', items: [], agents: [] }
  const t = normalizeTask({
    id: 'x',
    title: 'X',
    seenAt: 1,
    stages: [stage],
    feed: [
      { at: 2, text: 'agent replied: hi', isTurn: true },
      { at: 3, text: 'closed', isAutoClose: true },
      { at: 4, text: '⏸ needed from you: a', isNeed: true },
      { at: 5, text: 'decision: b', isDecision: true },
      { at: 6, text: 'subagent failed: c', isWarn: true, isFailed: true },
    ],
  })!
  // A failed subagent is the agent's own business: its entry, read from its flag, is dropped.
  expect(t.feed).toEqual([
    { at: 2, text: 'agent replied: hi', kind: 'turn' },
    // A stage the map closed is orange as every other entry in orange: by its flag.
    { at: 3, text: 'closed', kind: 'closed', isWarn: true },
    { at: 4, text: '⏸ needed from you: a', kind: 'need' },
    { at: 5, text: 'decision: b', kind: 'decision' },
  ])
  // One with no flag takes its kind from its sign; one with neither has none; a kind stored stays, but 'failed', which
  // goes; a round an older version put in orange for being past the loop's limit, a return and a stage off the plan
  // are orange no more.
  const old = normalizeTask({
    id: 'o',
    title: 'Old',
    stages: [{ id: 'a', name: 'A', status: 'done' }],
    feed: [
      { at: 1, text: '▶ “A”' },
      { at: 2, text: '✓ “A” done' },
      { at: 3, text: '↻ “A”: round 1 → PASS' },
      { at: 4, text: '↻ “A”: round 4 → REVISE', isWarn: true },
      { at: 6, text: 'a note', isWarn: true },
      { at: 7, text: 'kept as it is', kind: 'answer' },
      { at: 8, text: 'subagent failed: d', kind: 'failed', isWarn: true },
      { at: 9, text: 'back to “A”', kind: 'return', isWarn: true },
      { at: 10, text: '“B” added off the plan', kind: 'offPlan', isWarn: true },
    ],
  })!
  expect(old.feed?.map(f => f.kind ?? '-')).toEqual(['start', 'done', 'round', 'round', '-', 'answer', 'return', 'offPlan'])
  expect(old.feed?.map(f => !!f.isWarn)).toEqual([false, false, false, false, true, false, false, false])
  // New entries carry their kind alone, every kind of event its own.
  const { b } = steps([
    FEATURE,
    { op: 'stage', id: 'research', status: 'run' },
    { op: 'stage', id: 'research', status: 'done', text: 'sources' },
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'stage', id: 'brief', status: 'wait', text: 'your logo' },
    { op: 'note', kind: 'need', text: 'the logo file' },
    { op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' },
    { op: 'note', kind: 'answer', text: 'two weeks' },
    { op: 'stage', id: 'extra', name: 'Extra check', status: 'run' },
    { op: 'stage', id: 'research', status: 'run' },
  ])
  const kinds = [...new Set((b.tasks[0]!.feed ?? []).map(f => f.kind))]
  for (const k of ['start', 'done', 'wait', 'need', 'decision', 'answer', 'offPlan', 'return', 'closed'] as const) expect(kinds).toContain(k)
  // A return and a stage off the plan are written in grey too.
  expect(b.tasks[0]!.feed!.filter(f => (f.kind === 'return' || f.kind === 'offPlan') && f.isWarn)).toEqual([])
  expect(kinds).not.toContain(undefined)
  expect(b.tasks[0]!.feed!.flatMap(f => Object.keys(f)).filter(k => !['at', 'text', 'kind', 'isWarn', 'stage'].includes(k))).toEqual([])
  // «While you were away» goes by the kind: a request, a wait and a reply are no news; anything else is.
  const quiet = { ...t, feed: [{ at: 20 * 60_000, text: 'w', kind: 'wait' as const }, { at: 20 * 60_000, text: 'n', kind: 'need' as const }, { at: 20 * 60_000, text: 't', kind: 'turn' as const }] }
  expect(awaySince(quiet, HOUR, 1)).toBeUndefined()
  expect(awaySince({ ...quiet, feed: [...quiet.feed, { at: 20 * 60_000, text: 'd', kind: 'done' as const }] }, HOUR, 1)).toBe(1)
})

test('the model: merging a task with its saved copy keeps the saved refs and renumbers the board’s own after them', () => {
  const cur = steps([FEATURE, { op: 'stage', id: 'research', status: 'run' }, { op: 'note', kind: 'decision', text: 'board', by: 'agent' }]).b.tasks[0]!
  const old = steps(
    [
      { ...FEATURE, stages: [...FEATURE.stages.slice(0, 2), { id: 'extra', name: 'Extra' }, ...FEATURE.stages.slice(2)] },
      { op: 'stage', id: 'research', status: 'done', text: 'r' },
      { op: 'stage', id: 'brief', status: 'run' },
      { op: 'note', kind: 'decision', text: 'saved one', by: 'user' },
      { op: 'note', kind: 'decision', text: 'saved two', by: 'agent', replaces: 'D1' },
      { op: 'note', kind: 'status', text: 'a status' },
    ],
    { tasks: [] },
    DAY(8, 0),
  ).b.tasks[0]!
  const { task: m, renamed } = mergeTasks(cur, old)
  // The board's state stands; a stage only the copy has goes in after the one before it there.
  expect(m.stages.map(s => `${s.id}:${s.status}`)).toEqual(['research:run', 'brief:run', 'extra:ahead', 'proto:ahead', 'spec:ahead'])
  // The saved history keeps its refs and links; the decision only the board held is renumbered after them.
  const ds = m.stages.flatMap(s => s.items).filter(x => x.kind === 'decision')
  expect(ds.map(x => ({ ref: x.ref, text: x.text, replaces: x.replaces, replacedBy: x.replacedBy }))).toEqual([
    { ref: 'D3', text: 'board', replaces: undefined, replacedBy: undefined },
    { ref: 'D1', text: 'saved one', replaces: undefined, replacedBy: 'D2' },
    { ref: 'D2', text: 'saved two', replaces: 'D1', replacedBy: undefined },
  ])
  expect(renamed).toEqual([['D1', 'D3']])
  expect(m.stages[1]!.items.find(x => x.kind === 'status')?.id).toMatch(/^n\d+$/)
  // Joined twice: nothing doubles, nothing is renamed again.
  const again = mergeTasks(m, old)
  expect(JSON.stringify(again.task.stages)).toBe(JSON.stringify(m.stages))
  expect(again.renamed).toEqual([])
})

test('compaction keeps the summary and the decisions in force; a form’s note stays the user’s own, apart from the agent’s why', EN, async ($, on) => {
  let got = ''
  on('session.compact', (_, e) => {
    got = (e as { instructions?: string }).instructions ?? ''
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] } as never
  })
  const { call } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Base: Wiki', by: 'user' })
  await call({ op: 'note', kind: 'decision', text: `Tiers in one table ${'x'.repeat(200)}`, by: 'agent' })
  await call({ op: 'note', kind: 'decision', text: 'Base: PDF', by: 'user', replaces: 'D1' })
  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: 'hi', toolUses: [] }] } as never)
  expect(got).toContain('summary: «A feature; the brief first»')
  expect(got).toContain(`decisions in force: D2 (agent) «Tiers in one table ${'x'.repeat(60)}…»; D3 (user) «Base: PDF».`)
  expect(got).not.toContain('Base: Wiki')

  const q = { question: 'Which base?', header: 'Base', options: [{ label: 'Wiki' }, { label: 'PDF' }], multiSelect: false }
  const b = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }]).b
  const rec = recordForm(b, { questions: [q], metadata: { source: 'decision' } }, { answers: { 'Which base?': 'PDF' }, annotations: { 'Which base?': { notes: 'prints for the shop' } } }, DAY(10, 0), 'f')
  const d = () => rec.board.tasks[0]!.stages[1]!.items[0]!
  expect({ userNote: d().userNote, why: d().why, noted: rec.noted }).toEqual({ userNote: 'prints for the shop', why: undefined, noted: ['D1'] })
  // The agent's why goes beside it, never over it.
  const r = apply(rec.board, { op: 'note', kind: 'decision', ref: 'D1', why: 'PDF is easier to share' }, DAY(10, 1))
  const it = r.board.tasks[0]!.stages[1]!.items[0]!
  expect({ userNote: it.userNote, why: it.why }).toEqual({ userNote: 'prints for the shop', why: 'PDF is easier to share' })
})

test('rows keep naming their item when older notes are trimmed; old index rows still read', () => {
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = ok(b, i, at)
    b = r.board
    return r
  }
  step({ op: 'plan', task: 't', title: 'T', stages: [{ id: 's', name: 'S' }] }, 1)
  step({ op: 'stage', id: 's', status: 'run' }, 2)
  for (let k = 0; k < 10; k++) step({ op: 'note', kind: 'status', text: `status ${k} ${'x'.repeat(1900)}` }, 3 + k)
  step({ op: 'note', kind: 'decision', by: 'agent', text: 'THE DECISION', why: 'w' }, 20)
  for (let k = 10; k < 50; k++) step({ op: 'note', kind: 'status', text: `status ${k} ${'x'.repeat(1900)}` }, 30 + k)
  step({ op: 'note', kind: 'status', text: 'THE STATUS' }, 90)
  for (let k = 50; k < 53; k++) step({ op: 'note', kind: 'status', text: `status ${k}` }, 91 + k)
  const items = b.tasks[0]!.stages[0]!.items
  const dRow = itemKey('t', 's', items.find(x => x.kind === 'decision')!, 0)
  const sItem = items.find(x => x.text === 'THE STATUS')!
  const sRow = itemKey('t', 's', sItem, items.indexOf(sItem))
  expect({ decision: dRow, status: sRow }).toEqual({ decision: 'd:t:s:D1', status: 'i:t:s:n51' })
  // The board is fitted: earlier notes go, the rows still land on their items.
  const f = fit(b)
  const fi = f.tasks[0]!.stages[0]!.items
  expect(fi.findIndex(x => x.text === 'THE STATUS')).not.toBe(items.indexOf(sItem))
  const d = apply(f, { op: 'explain', row: dRow, text: 'for the decision' }, 999).board.tasks[0]!.stages[0]!.items
  expect(d.find(x => x.explain)?.text).toBe('THE DECISION')
  const s = apply(f, { op: 'explain', row: sRow, text: 'for the status' }, 999).board.tasks[0]!.stages[0]!.items
  expect(s.find(x => x.explain)?.text).toBe('THE STATUS')
  // A row by place names only an item with no id of its own: one that has an id moves once older notes go, so a place
  // would land on another item. Here the decision's old place names a status after the trim: not found.
  const at = items.findIndex(x => x.kind === 'decision')
  expect(fi[at]?.kind).toBe('status')
  const moved = apply(f, { op: 'explain', row: `i:t:s:${at}`, text: 'meant for the decision' }, 999)
  expect({ isError: moved.isError, reply: moved.reply }).toEqual({ isError: true, reply: `op "explain": row i:t:s:${at} not found.` })
  // An item an older version stored without an id is still named by its place.
  const bare: Board = { tasks: [{ id: 't', title: 'T', updatedAt: 1, lastMarkAt: 1, stages: [{ ...b.tasks[0]!.stages[0]!, items: [{ kind: 'status', text: 'a', at: 1 }, { kind: 'status', text: 'old row', at: 2 }] }] }] }
  const old = apply(bare, { op: 'explain', row: 'i:t:s:1', text: 'old row' }, 999).board.tasks[0]!.stages[0]!.items
  expect(old[1]!.explain).toBe('old row')
  // Ids are given on read to items that have none, never twice.
  const read = normalizeTask({ id: 'x', title: 'X', stages: [{ id: 's', name: 'S', status: 'run', items: [{ kind: 'status', text: 'a', at: 1 }, { kind: 'status', id: 'n1', text: 'b', at: 2 }, { kind: 'need', id: 'n1', text: 'c', at: 3 }] }] })!
  expect(read.stages[0]!.items.map(x => x.id).join()).toBe('n2,n1,n3')
})

test('the stored board read as a file is; refs by the order of record; old fields read and dropped', () => {
  const stored = normalizeBoard({
    tasks: [
      {
        id: 't',
        title: 'T',
        updatedAt: 5,
        lastMarkAt: 5,
        turns: [{ at: 1, text: 'x' }],
        stages: [
          {
            id: 's',
            name: 'S',
            status: 'run',
            isFromSkill: true,
            agents: [],
            items: [
              { kind: 'decision', text: 'later', by: 'agent', at: 9 },
              { kind: 'decision', text: 'first', by: 'po', at: 3 },
              { kind: 'decision', text: 'named', by: 'agent', ref: 'D1', at: 5 },
            ],
          },
        ],
      },
      null,
      { id: 't', title: 'twin', stages: [] },
      'junk',
    ],
    activeId: 't',
  })
  expect(stored.tasks.length).toBe(1)
  const t = stored.tasks[0]!
  expect(t.stages[0]!.items.map(x => `${x.ref}:${x.text}`).join()).toBe('D3:later,D2:first,D1:named')
  expect({ hasTurns: 'turns' in t, hasIsFromSkill: 'isFromSkill' in t.stages[0]! }).toEqual({ hasTurns: false, hasIsFromSkill: false })
  // A decision stored with the legacy author value is the user's: the log lists it among theirs.
  expect(journal(t).user.map(x => x.item.text)).toEqual(['first'])
  expect(normalizeBoard(undefined)).toEqual({ tasks: [] })
})

test('a task brought back from its file in a new session: the agent hears its stage ids and decisions; a plan with other ids hears what it left out, and from puts the work under the new id', EN, async ($, on) => {
  const { call, files } = await startPane($, on, DAY(9, 0) + 24 * HOUR)
  const saved = {
    v: 1,
    kind: 'process-map',
    id: 'f',
    title: 'Feature',
    updatedAt: DAY(9, 0),
    lastMarkAt: DAY(9, 0),
    file: 'C:/r/f/STATUS.md',
    research: `${'Known approaches. '.repeat(32)}end`,
    stages: [
      { id: 'research', name: 'Research', status: 'done', startedAt: DAY(8, 0), endedAt: DAY(9, 0), agents: [], items: [{ kind: 'decision', text: 'Three competitors', by: 'agent', ref: 'D1', at: DAY(9, 0) }] },
      { id: 'review', name: 'Review', status: 'run', startedAt: DAY(9, 0), agents: [], items: [{ kind: 'decision', text: 'Caps per month', by: 'user', ref: 'D2', at: DAY(9, 0) + 1 }] },
      { id: 'spec', name: 'Spec', status: 'ahead', agents: [], items: [] },
    ],
  }
  files.set('C:/r/f/progress.json', JSON.stringify(saved))
  // The plan of the same call names the same stages under ids of its own.
  const r = (await call({
    op: 'plan',
    task: 'f',
    title: 'Feature',
    file: 'C:/r/f/STATUS.md',
    stages: [
      { id: 'competitors', name: 'Competitors', status: 'done' },
      { id: 'brief-review', name: 'Brief review' },
      { id: 'spec', name: 'Spec' },
    ],
  })) as { result?: string }
  // What came back is read first, then what the plan made of it.
  expect(r.result?.startsWith(
    'Brought back from C:/r/f/progress.json: stages research (done), review (run), spec (ahead); decisions in force: D1 (agent) «Three competitors»; D2 (user) «Caps per month». Keep these stage ids in the plan (a stage\'s name may change, its id stays); to rename one, give the new id with from: its old id. Plan of «Feature»',
  )).toBe(true)
  expect(r.result).toContain(
    'Left out of this plan, these stay on the map off the plan, as they saw work: research (done), review (run). To keep one, name it in the plan again (its name may change, its id stays), or give the new id with from: its old id; drop one that no longer applies with its reason.',
  )
  const ids = () => (JSON.parse(files.get('C:/r/f/progress.json') ?? '{}').stages as Stage[]).map(s => `${s.id}:${s.status}${s.isOffPlan ? ':off' : ''}`)
  expect(ids()).toEqual(['competitors:done', 'brief-review:ahead', 'spec:ahead', 'research:done:off', 'review:run:off'])
  // Known approaches come back whole up to 600 characters, as the agent's call keeps them.
  expect(JSON.parse(files.get('C:/r/f/progress.json') ?? '{}').research).toBe(saved.research)
  expect(saved.research.length).toBeGreaterThan(560)
  // With from, the stages under the new ids, which hold only what the plan set (a status, or none), give way to the old
  // ones and their work.
  const r2 = (await call({
    op: 'plan',
    task: 'f',
    stages: [
      { id: 'competitors', name: 'Competitors', from: 'research' },
      { id: 'brief-review', name: 'Brief review', from: 'review' },
      { id: 'spec', name: 'Spec' },
    ],
  })) as { result?: string }
  expect(r2.result).not.toContain('Left out of this plan')
  expect(ids()).toEqual(['competitors:done', 'brief-review:run', 'spec:ahead'])
  const back = JSON.parse(files.get('C:/r/f/progress.json') ?? '{}').stages as Stage[]
  expect(back[0]?.items.map(x => x.ref)).toEqual(['D1'])
  expect(back[1]?.items.map(x => x.ref)).toEqual(['D2'])
  expect(back[1]?.startedAt).toBe(DAY(9, 0))
  // A stage left out that holds only a status a plan set goes, and the agent hears it; one with marks of its own stays,
  // and is named once.
  await call({ op: 'plan', task: 'f', stages: [{ id: 'extra', name: 'Extra', status: 'done' }, { id: 'competitors', name: 'Competitors' }, { id: 'brief-review', name: 'Brief review' }, { id: 'spec', name: 'Spec' }] })
  const r3 = (await call({ op: 'plan', task: 'f', stages: [{ id: 'competitors', name: 'Competitors' }, { id: 'spec', name: 'Spec' }] })) as { result?: string }
  expect(ids()).toEqual(['competitors:done', 'spec:ahead', 'brief-review:run:off'])
  expect(r3.result).toContain('as they saw work: brief-review (run).')
  expect(r3.result).toContain('Gone from the map, as they held only a status a plan gave them: extra (done); to keep one, name it in the plan with its status.')
  const r4 = (await call({ op: 'plan', task: 'f', stages: [{ id: 'competitors', name: 'Competitors' }, { id: 'spec', name: 'Spec' }] })) as { result?: string }
  expect(r4.result).not.toContain('Left out of this plan')
  expect(r4.result).not.toContain('Gone from the map')
  // A rename onto a stage with work of its own is not made, and the agent hears so.
  await call({ op: 'stage', id: 'qa', name: 'QA', status: 'run' })
  const r6 = (await call({ op: 'plan', task: 'f', stages: [{ id: 'competitors', name: 'Competitors' }, { id: 'qa', name: 'QA', from: 'brief-review' }, { id: 'spec', name: 'Spec' }] })) as { result?: string }
  expect(r6.result).toContain('qa has work of its own, so from: brief-review was not taken: both stay; drop the one that no longer applies with its reason.')
  // (qa started while brief-review ran: the map closed brief-review, and spec, before qa now, was passed over.)
  expect(ids()).toEqual(['competitors:done', 'qa:run', 'spec:missed', 'brief-review:done:off'])
  // A stage the same call drops is not named among those left out.
  const r5 = (await call({ op: 'plan', task: 'f', stages: [{ id: 'qa', name: 'QA' }, { id: 'spec', name: 'Spec' }], drop: [{ id: 'competitors', reason: 'merged into the spec' }] })) as { result?: string }
  expect(r5.result).not.toContain('Left out of this plan')
  expect(r5.result).not.toContain('Gone from the map')
  // One that holds only a status a plan gave it, left out and dropped in the same call, stays for its reason.
  await call({ op: 'plan', task: 'f', stages: [{ id: 'qa', name: 'QA' }, { id: 'spec', name: 'Spec' }, { id: 'late', name: 'Late', status: 'done' }] })
  const r7 = (await call({ op: 'plan', task: 'f', stages: [{ id: 'qa', name: 'QA' }, { id: 'spec', name: 'Spec' }], drop: [{ id: 'late', reason: 'not ours' }] })) as { result?: string }
  expect(r7.result).not.toContain('Gone from the map')
  const late = (JSON.parse(files.get('C:/r/f/progress.json') ?? '{}').stages as Stage[]).find(s => s.id === 'late')
  expect({ status: late?.status, note: late?.note, isDropped: late?.isDropped }).toEqual({ status: 'skipped', note: 'not ours', isDropped: true })
})

test('a stage holds only what a plan set until it has a time, an item, a round, a subagent or a log entry of its own', () => {
  const s: Stage = { id: 's', name: 'S', status: 'run', isBackfill: true, agents: [], items: [] }
  const t: Task = { id: 't', title: 'T', stages: [s], updatedAt: 0, lastMarkAt: 0 }
  expect(isPlanOnly(t, s)).toBe(true)
  expect(isPlanOnly(t, { ...s, status: 'ahead', isBackfill: undefined })).toBe(true)
  expect(isPlanOnly(t, { ...s, isBackfill: undefined })).toBe(false)
  expect(isPlanOnly(t, { ...s, startedAt: 1 })).toBe(false)
  expect(isPlanOnly(t, { ...s, endedAt: 1 })).toBe(false)
  expect(isPlanOnly(t, { ...s, items: [{ kind: 'decision', text: 'x', by: 'agent', ref: 'D1', at: 1 }] })).toBe(false)
  expect(isPlanOnly(t, { ...s, cycle: { rounds: [{ verdict: 'PASS', at: 1 }] } })).toBe(false)
  expect(isPlanOnly(t, { ...s, cycle: { rounds: [] } })).toBe(true)
  expect(isPlanOnly(t, { ...s, agents: [{ key: 'a', label: 'A', status: 'done', startedAt: 1 }] })).toBe(false)
  expect(isPlanOnly({ ...t, feed: [{ at: 1, text: 'x', kind: 'start', stage: 's' }] }, s)).toBe(false)
  expect(isPlanOnly({ ...t, feed: [{ at: 1, text: 'x', kind: 'start', stage: 'other' }] }, s)).toBe(true)
})

test('the compaction note: the task id, its file, the stages, what is open, the summary, the decisions in force', EN, async ($, on) => {
  let got = ''
  on('session.compact', (_, e) => {
    got = (e as { instructions?: string }).instructions ?? ''
    return { messages: [{ role: 'user', text: 'summary', toolUses: [] }] } as never
  })
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, file: '/w/feature/STATUS.md' })
  await call({ op: 'stage', id: 'research', status: 'done', text: '14 sources' })
  await call({ op: 'stage', id: 'brief', status: 'wait', text: 'the base to pick' })
  await call({ op: 'note', id: 'brief', kind: 'need', text: 'pick the base in the form' })
  await call({ op: 'stage', id: 'proto', status: 'wait', text: 'a look at the sketch' })
  await call({ op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' })
  await $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'hi', toolUses: [] }] } as never)
  expect(got).toBe(
    'Keep for the process map: task id "f", file /w/feature/STATUS.md; stages: research (done), brief (wait), proto (wait), spec (ahead)' +
      '; open: request n1 «pick the base in the form»; «Prototype» waits: a look at the sketch' +
      '; summary: «A feature; the brief first»; decisions in force: D1 (agent) «Tiers in one table».',
  )
  // The agent's own task list keeps no note: the list is the agent's to keep.
  got = 'untouched'
  await $.session.compact({ trigger: 'auto', agentId: 'a1', messages: [] } as never)
  expect(got).toBe('')
})

test('a board past its size cuts decisions short on the board only: progress.json keeps them whole', EN, async ($, on) => {
  const { call, files } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, file: 'C:/r/f/STATUS.md' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  const why = 'W'.repeat(1_900)
  const options = Array.from({ length: 6 }, (_, k) => ({ label: `Option ${k} ${'L'.repeat(150)}`, description: 'D'.repeat(480) }))
  for (let k = 0; k < 12; k++) {
    await call({ op: 'note', kind: 'decision', text: `Decision ${k} ${'T'.repeat(200)}`, why, rejected: 'R'.repeat(1_900), options, by: 'agent' })
  }
  await call({ op: 'stage', id: 'brief', status: 'done', text: 'brief v1' })
  const saved = (JSON.parse(files.get('C:/r/f/progress.json') ?? '{}').stages as Stage[]).flatMap(s => s.items).filter(x => x.kind === 'decision')
  expect(saved.length).toBe(12)
  // Every text whole in the file: why, rejected, the options' labels and descriptions.
  expect(saved.filter(x => x.why !== why || x.rejected !== 'R'.repeat(1_900)).map(x => x.ref)).toEqual([])
  expect(saved.flatMap(x => x.options ?? []).filter(o => o.description !== 'D'.repeat(480) || o.label.endsWith('…')).length).toBe(0)
})

test('the file guard looks at what the copy holds: one with as many decisions but another one is not written over', EN, async ($, on) => {
  const { call, files } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, file: 'C:/r/f/STATUS.md' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'A', by: 'user' })
  await call({ op: 'note', kind: 'decision', text: 'B', by: 'agent' })
  // Another chat on the same task recorded the user's decision X in the file.
  const f = JSON.parse(files.get('C:/r/f/progress.json')!)
  f.stages[1].items.push({ kind: 'decision', text: 'X: said in the other chat', by: 'user', ref: 'D3', at: DAY(9, 30) })
  files.set('C:/r/f/progress.json', JSON.stringify(f))
  // This chat records one more: three on the board, three in the file, and the file still holds one the board lacks.
  const r = (await call({ op: 'note', kind: 'decision', text: 'Y', by: 'agent' })) as { result?: string }
  expect(r.result).toContain(
    'C:/r/f/progress.json was not written: it holds decisions, or later changes to them, that the map\'s task lacks. Call op plan with task "f" and file to join them, then go on.',
  )
  const texts = (JSON.parse(files.get('C:/r/f/progress.json')!).stages as Stage[]).flatMap(s => s.items).map(x => x.text)
  expect(texts).toEqual(['A', 'B', 'X: said in the other chat'])
})

test('a task joined with its saved copy where another chat replaced a decision: the replacement stands, on the board and in the file', EN, async ($, on) => {
  const { call, files } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, file: 'C:/r/f/STATUS.md' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' })
  // Another chat on the same task: the user changed their mind there, D2 replaces D1, and that chat wrote the file.
  const f = JSON.parse(files.get('C:/r/f/progress.json')!)
  const d1 = f.stages[1].items.find((x: { ref?: string }) => x.ref === 'D1')
  d1.replacedBy = 'D2'
  d1.replacedAt = DAY(9, 40)
  f.stages[1].items.push({ kind: 'decision', text: 'Base — Notion', by: 'user', ref: 'D2', replaces: 'D1', at: DAY(9, 40) })
  files.set('C:/r/f/progress.json', JSON.stringify(f))
  // Here the file is not written over; the agent joins as told and goes on.
  const refused = JSON.stringify(await call({ op: 'note', kind: 'status', text: 'drafting' }))
  expect(refused).toContain('was not written: it holds decisions, or later changes to them')
  expect(JSON.stringify(await call({ op: 'plan', task: 'f', file: 'C:/r/f/STATUS.md' }))).toContain('Joined with the history saved in C:/r/f/progress.json.')
  await call({ op: 'note', kind: 'status', text: 'still drafting' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'hs:f:decu' })
  await drawn(ui, /^\d\d:\d\d Base — Notion · /)
  expect(await ui.find({ type: 'Text', text: /^\d\d:\d\d Base — Wiki · / })).toBeUndefined()
  await ui.unmount()
  const file = JSON.parse(files.get('C:/r/f/progress.json')!)
  const inFile = (file.stages as Stage[]).flatMap(s => s.items).filter(x => x.kind === 'decision')
  expect(inFile.map(x => `${x.ref}:${x.text}:${x.replacedBy ?? ''}:${x.replaces ?? ''}`)).toEqual(['D1:Base — Wiki:D2:', 'D2:Base — Notion::D1'])
})

test('a join that brings back a long history keeps the board within what the session stores; the file keeps it whole', EN, async ($, on) => {
  const state = watchState(on)
  const { call, files } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, file: 'C:/r/f/STATUS.md' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' })
  // Another chat wrote a long history to the file: a decision this board lacks, many notes and a full log.
  const f = JSON.parse(files.get('C:/r/f/progress.json')!)
  const long = (n: number) => `note ${n} `.padEnd(600, 'x')
  f.stages[1].items.push({ kind: 'decision', text: 'Base — Notion', by: 'user', ref: 'D2', at: DAY(9, 40) })
  for (let n = 0; n < 120; n++) f.stages[1].items.push({ kind: 'status', text: long(n), at: DAY(9, 1) + n })
  f.feed = Array.from({ length: 200 }, (_, n) => ({ at: DAY(9, 1) + n, kind: 'stage', text: long(n) }))
  files.set('C:/r/f/progress.json', JSON.stringify(f))
  expect(JSON.stringify(f).length).toBeGreaterThan(150_000)
  expect(JSON.stringify(await call({ op: 'plan', task: 'f', file: 'C:/r/f/STATUS.md' }))).toContain('Joined with the history saved in C:/r/f/progress.json.')
  expect(JSON.stringify(state.last.get('board')).length).toBeLessThanOrEqual(90_000)
  // The next write keeps the whole history in the file: the notes and the log the board let go of.
  await call({ op: 'note', kind: 'status', text: 'drafting' })
  const file = JSON.parse(files.get('C:/r/f/progress.json')!)
  expect((file.stages as Stage[]).flatMap(s => s.items).filter(x => x.kind === 'status').length).toBe(121)
  expect((file.stages as Stage[]).flatMap(s => s.items).filter(x => x.kind === 'decision').map(x => x.text)).toEqual(['Base — Wiki', 'Base — Notion'])
  expect((file.feed as unknown[]).length).toBe(200)
})

test('a join of a task the pane does not show: it becomes the one shown, whole, and the other may go to the archive', EN, async ($, on) => {
  const state = watchState(on)
  const { call, files } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, file: 'C:/r/f/STATUS.md' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' })
  await call({ op: 'plan', task: 'o', title: 'Other', stages: [{ id: 'x', name: 'X' }] })
  const f = JSON.parse(files.get('C:/r/f/progress.json')!)
  f.stages[1].items.push({ kind: 'decision', text: 'Base — Notion', by: 'user', ref: 'D2', at: DAY(9, 40) })
  for (let n = 0; n < 150; n++) f.stages[1].items.push({ kind: 'status', text: `note ${n} `.padEnd(600, 'x'), at: DAY(9, 1) + n })
  f.feed = Array.from({ length: 200 }, (_, n) => ({ at: DAY(9, 1) + n, kind: 'stage', text: `entry ${n} `.padEnd(600, 'x') }))
  files.set('C:/r/f/progress.json', JSON.stringify(f))
  expect(JSON.stringify(await call({ op: 'plan', task: 'f', file: 'C:/r/f/STATUS.md' }))).toContain('Joined with the history saved in C:/r/f/progress.json.')
  const b = state.last.get('board') as Board
  expect(b.activeId).toBe('f')
  expect(b.tasks.find(x => x.id === 'f')?.stages.map(x => x.id)).toEqual(['research', 'brief', 'proto', 'spec'])
  expect(JSON.stringify(b).length).toBeLessThanOrEqual(90_000)
})

test('a join too big for the session even cut short: refused in words, then every call for the task; the pane says so, the file stays', EN, async ($, on) => {
  const state = watchState(on)
  const { call, files } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, file: 'C:/r/f/STATUS.md' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' })
  const before = JSON.stringify(state.last.get('board'))
  // Another chat recorded 400 long decisions: more than the session stores, however short their reasons.
  const f = JSON.parse(files.get('C:/r/f/progress.json')!)
  for (let n = 0; n < 400; n++) f.stages[1].items.push({ kind: 'decision', text: `decision ${n} `.padEnd(400, 'x'), by: 'agent', ref: `D${n + 2}`, at: DAY(9, 2) + n })
  files.set('C:/r/f/progress.json', JSON.stringify(f))
  const saved = files.get('C:/r/f/progress.json')
  const r = JSON.stringify(await call({ op: 'plan', task: 'f', file: 'C:/r/f/STATUS.md' }))
  expect(r).toContain('is past what this session stores, even cut short: it is not joined, and no call for this task will be recorded in this session')
  expect(JSON.stringify(state.last.get('board'))).toBe(before)
  expect(before.length).toBeLessThan(BOARD_MAX)
  // A later call for the task, named or not, is refused the same way, and offers no join: the file stays as it was.
  for (const input of [{ op: 'stage', id: 'brief', status: 'done', text: 'written' }, { op: 'note', task: 'f', kind: 'status', text: 'drafting' }]) {
    expect(JSON.stringify(await call(input))).toContain('this call is not recorded, and no later call for this task will be in this session')
  }
  expect(JSON.stringify(state.last.get('board'))).toBe(before)
  expect(files.get('C:/r/f/progress.json')).toBe(saved)
  // The pane draws the task as it was, and says under its title that its map is full.
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^Feature$/)
  expect(await headOf(ui, 'f')).toContain('The map of this task is full: it no longer updates, and the agent goes on with a new task.')
  await ui.unmount()
})

test('a task that grows past what the session stores: warned once before; then nothing of it is recorded, on the pane or in its file, and a call, a form and «?» each hear so', EN, async ($, on) => {
  const state = watchState(on)
  formsAnswer(on, () => ({ answers: { [BASE_Q.question]: 'PDF' } }))
  const { call, files } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, file: 'C:/r/f/STATUS.md' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' })
  // Another chat recorded 280 long decisions: the board holds them cut short, close to the most it stores.
  const f = JSON.parse(files.get('C:/r/f/progress.json')!)
  for (let n = 0; n < 280; n++) f.stages[1].items.push({ kind: 'decision', text: `decision ${n} `.padEnd(400, 'x'), by: 'agent', ref: `D${n + 2}`, at: DAY(9, 2) + n })
  files.set('C:/r/f/progress.json', JSON.stringify(f))
  const replies = [JSON.stringify(await call({ op: 'plan', task: 'f', file: 'C:/r/f/STATUS.md' }))]
  expect(replies[0]).toContain('Joined with the history saved in C:/r/f/progress.json.')
  // The agent records more until the session refuses: what the file and the board held just before stays as it was.
  let [file, board] = ['', '']
  for (let n = 0; n < 80 && !replies.at(-1)!.includes('is past what this session stores'); n++) {
    ;[file, board] = [files.get('C:/r/f/progress.json')!, JSON.stringify(state.last.get('board'))]
    replies.push(JSON.stringify(await call({ op: 'note', kind: 'decision', by: 'agent', text: `more ${n} `.padEnd(400, 'y') })))
  }
  const soon = 'is close to the most this session stores: finish the stage at work, then go on with the next part as a new task, with a state file in a folder of its own.'
  expect(replies.filter(x => x.includes(soon)).length).toBe(1)
  expect(replies.at(-1)).toContain(
    'is past what this session stores, even cut short: this call is not recorded, and no later call for this task will be in this session. Tell the user in one line that this task',
  )
  expect(files.get('C:/r/f/progress.json')).toBe(file)
  expect(JSON.stringify(state.last.get('board'))).toBe(board)
  // A form on the task records nothing, and the agent hears where the answer goes, not what to mark in the task.
  const r = (await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: 'q9', questions: [BASE_Q], metadata: { source: 'decision' } } as never)) as { context?: string[] }
  expect(r.context).toEqual([
    `Process map: the user's answer is not recorded: the map of task "f" is past what this session stores, even cut short. Tell the user in one line that this task's map is full, go on with the next part of the work as a new task with a state file in a folder of its own, and record the answer there as their decision.`,
  ])
  // «?» on a row of the task: the agent's answer is refused, and «explaining…» goes all the same.
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'q:s:f:brief' })
  await ui.input({ key: 'ex:s:f:brief', text: 'why so long?', submit: true } as never)
  expect(await ui.find({ type: 'Text', text: /explaining…/ })).toBeDefined()
  expect(JSON.stringify(await call({ op: 'explain', row: 's:f:brief', text: 'many decisions' }))).toContain('this call is not recorded')
  expect(await ui.find({ type: 'Text', text: /explaining…/ })).toBeUndefined()
  expect(await headOf(ui, 'f')).toContain('The map of this task is full: it no longer updates, and the agent goes on with a new task.')
  await ui.unmount()
  expect(files.get('C:/r/f/progress.json')).toBe(file)
  expect(JSON.stringify(state.last.get('board'))).toBe(board)
  // A new task in a folder of its own is recorded: the full one leaves the board for the archive, its file as it was.
  expect(JSON.stringify(await call({ op: 'plan', task: 'g', title: 'Feature, part 2', file: 'C:/r/g/STATUS.md', stages: [{ id: 'a', name: 'A' }] }))).not.toContain('not recorded')
  const b = state.last.get('board') as Board
  expect({ active: b.activeId, archived: b.archive?.some(x => x.id === 'f') }).toEqual({ active: 'g', archived: true })
  expect(files.get('C:/r/f/progress.json')).toBe(file)
  expect(files.has('C:/r/g/progress.json')).toBe(true)
})

test('a decision replaced in the saved copy and here, each time by another: the join says so and how to settle it', EN, async ($, on) => {
  const { call, files } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, file: 'C:/r/f/STATUS.md' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' })
  // Another chat replaced D1 with D2 and wrote the file; this one replaces D1 too, with a decision of its own.
  const f = JSON.parse(files.get('C:/r/f/progress.json')!)
  Object.assign(f.stages[1].items.find((x: { ref?: string }) => x.ref === 'D1'), { replacedBy: 'D2', replacedAt: DAY(9, 40) })
  f.stages[1].items.push({ kind: 'decision', text: 'Base — Confluence', by: 'user', ref: 'D2', replaces: 'D1', at: DAY(9, 40) })
  files.set('C:/r/f/progress.json', JSON.stringify(f))
  await call({ op: 'note', kind: 'decision', text: 'Base — Notion', by: 'user', replaces: 'D1' })
  const r = JSON.stringify(await call({ op: 'plan', task: 'f', file: 'C:/r/f/STATUS.md' }))
  expect(r).toContain('decisions recorded only on the map are renumbered after them: D2 → D3.')
  expect(r).toContain('D1 was replaced twice (D2 in the copy, D3 here): keep one — record a new decision in the same words as the one you keep, with replaces: the other one (D2 or D3).')
  // The model says the same: both replacements stay in force until the agent settles it.
  const here = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' }]).b
  const a = ok(here, { op: 'note', kind: 'decision', text: 'Base — Notion', by: 'user', replaces: 'D1' }, DAY(10, 0)).board.tasks[0]!
  const c = ok(here, { op: 'note', kind: 'decision', text: 'Base — Confluence', by: 'user', replaces: 'D1' }, DAY(10, 5)).board.tasks[0]!
  const m = mergeTasks(a, c)
  const d1 = { ref: 'D1', there: 'D2', here: 'D3', thereNow: 'D2', hereNow: 'D3' }
  expect(m.conflicts).toEqual([d1])
  expect(m.task.stages.flatMap(x => x.items).filter(isInForce).map(x => `${x.ref}:${x.text}`)).toEqual(['D3:Base — Notion', 'D2:Base — Confluence'])
  expect(mergeTasks(m.task, c).conflicts).toEqual([d1])
  // The advice followed: the one kept in the same words ends both lines in one decision, and the next join finds no
  // conflict; in other words it would end in a new one, still a conflict.
  const settle = (text: string) => ok({ tasks: [m.task], activeId: 'f' }, { op: 'note', kind: 'decision', text, by: 'user', replaces: 'D2' }, DAY(11, 0)).board.tasks[0]!
  expect(mergeTasks(c, settle('Base — Notion')).conflicts).toEqual([])
  expect(mergeTasks(c, settle('Base: Notion, as decided here')).conflicts).not.toEqual([])
})

test('a join follows each line of replacements to the decision in force: a conflict only where the two ends differ, named by those ends', EN, async ($, on) => {
  setLang('en')
  const base = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' }]).b
  const line = (t: { stages: Stage[] }) => t.stages.flatMap(x => x.items).map(x => `${x.ref}:${x.text}${x.replacedBy ? ` → ${x.replacedBy}` : ''}`)
  // Here D1 → D2 → D3; in the copy D1 → D2. The copy keeps its refs, so here D2 becomes D4: the ends are D2 and D3.
  const here = steps(
    [
      { op: 'note', kind: 'decision', text: 'Base — Notion', by: 'user', replaces: 'D1' },
      { op: 'note', kind: 'decision', text: 'Base — Notion, EU region', by: 'user', replaces: 'D2' },
    ],
    base,
    DAY(10, 0),
  ).b.tasks[0]!
  const there = ok(base, { op: 'note', kind: 'decision', text: 'Base — Confluence', by: 'user', replaces: 'D1' }, DAY(10, 5)).board.tasks[0]!
  const m = mergeTasks(here, there)
  expect(line(m.task)).toEqual(['D1:Base — Wiki → D4', 'D4:Base — Notion → D3', 'D3:Base — Notion, EU region', 'D2:Base — Confluence'])
  expect(m.conflicts).toEqual([{ ref: 'D1', there: 'D2', here: 'D4', thereNow: 'D2', hereNow: 'D3' }])
  // The other way round: the copy's line goes on to D3, this one's D2 becomes D4.
  expect(mergeTasks(there, here).conflicts).toEqual([{ ref: 'D1', there: 'D2', here: 'D4', thereNow: 'D3', hereNow: 'D4' }])
  // The line settled since: the copy's replacement was itself replaced by what this chat holds; two chats that came
  // to the same decision.
  const settled = ok({ tasks: [there], activeId: 'f' }, { op: 'note', kind: 'decision', text: 'Base — Notion, EU region', by: 'user', replaces: 'D2' }, DAY(10, 30)).board.tasks[0]!
  expect(mergeTasks(here, settled).conflicts).toEqual([])
  const same = ok(base, { op: 'note', kind: 'decision', text: 'Base — Notion', by: 'user', replaces: 'D1' }, DAY(10, 40)).board.tasks[0]!
  const once = ok(base, { op: 'note', kind: 'decision', text: 'Base — Notion', by: 'user', replaces: 'D1' }, DAY(10, 10)).board.tasks[0]!
  expect(mergeTasks(once, same).conflicts).toEqual([])

  // The reply names the ends to keep one of, the replacements first where the lines went on.
  const { call, files } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, file: 'C:/r/f/STATUS.md' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' })
  const f = JSON.parse(files.get('C:/r/f/progress.json')!)
  Object.assign(f.stages[1].items.find((x: { ref?: string }) => x.ref === 'D1'), { replacedBy: 'D2', replacedAt: DAY(9, 40) })
  f.stages[1].items.push(
    { kind: 'decision', text: 'Base — Confluence', by: 'user', ref: 'D2', replaces: 'D1', replacedBy: 'D3', replacedAt: DAY(9, 45), at: DAY(9, 40) },
    { kind: 'decision', text: 'Base — Confluence Cloud', by: 'user', ref: 'D3', replaces: 'D2', at: DAY(9, 45) },
  )
  files.set('C:/r/f/progress.json', JSON.stringify(f))
  await call({ op: 'note', kind: 'decision', text: 'Base — Notion', by: 'user', replaces: 'D1' })
  const r = JSON.stringify(await call({ op: 'plan', task: 'f', file: 'C:/r/f/STATUS.md' }))
  expect(r).toContain('D1 was replaced twice (D2 in the copy, D4 here; in force now: D3 and D4): keep one — record a new decision in the same words as the one you keep, with replaces: the other one (D3 or D4).')
})

test('joining takes what happened to a decision later in the saved copy: a challenge, keeping it, a review with its verdict, the user’s note and the why the board lacks', () => {
  setLang('en')
  const { b } = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' }, { op: 'note', kind: 'decision', text: 'Base — Wiki', by: 'user' }])
  const cur = b.tasks[0]!
  const saved = normalizeTask(JSON.parse(JSON.stringify(cur)))!
  const [one, two] = saved.stages[1]!.items
  Object.assign(one!, { disputedAt: DAY(10, 0), upheldAt: DAY(10, 5), why: 'one table reads at a glance' })
  Object.assign(two!, { reviewedAt: DAY(10, 0), reviewVerdict: 'PASS', userNote: 'the team reads the wiki' })
  expect(savedHasMore(cur, saved)).toBe(true)
  const { task } = mergeTasks(cur, saved)
  const [a, c] = task.stages[1]!.items
  expect([a!.disputedAt, a!.upheldAt, a!.why]).toEqual([DAY(10, 0), DAY(10, 5), 'one table reads at a glance'])
  expect([c!.reviewedAt, c!.reviewVerdict, c!.userNote]).toEqual([DAY(10, 0), 'PASS', 'the team reads the wiki'])
  // Joined, the copy holds nothing more: the guard lets the board write.
  expect(savedHasMore(task, saved)).toBe(false)
  // Why it was kept comes with the later keeping.
  const kept = normalizeTask(JSON.parse(JSON.stringify(task)))!
  Object.assign(kept.stages[1]!.items[0]!, { upheldAt: DAY(11, 0), upheldWhy: 'still one table' })
  expect(mergeTasks(task, kept).task.stages[1]!.items[0]!.upheldWhy).toBe('still one table')
  // What the board has stands: its own why, an older state in the copy.
  const older = normalizeTask(JSON.parse(JSON.stringify(task)))!
  Object.assign(older.stages[1]!.items[0]!, { why: 'an older why', upheldAt: DAY(9, 0) })
  expect(savedHasMore(task, older)).toBe(false)
  expect(mergeTasks(task, older).task.stages[1]!.items[0]).toEqual(task.stages[1]!.items[0])
})

// ── The tool and its replies to the agent ────────────────────────────────────

test('the tool’s description and schema as registered: every op, kind and field named; decision forms; under 4,096 characters', EN, async ($, on) => {
  const got: { description?: string; inputSchema?: unknown }[] = []
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', (_, e) => {
    got.push(e as never)
    return { value: { tool: 'progress' } } as never
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  // The tool goes out as protocol.ts writes it.
  const desc = got[0]?.description ?? ''
  expect(desc).toBe(DESCRIPTION)
  expect(JSON.stringify(got[0]?.inputSchema)).toBe(JSON.stringify(SCHEMA))
  expect(desc.length).toBeLessThan(4096)
  // Every op and every kind of note has its part; every field of the input and of a stage is named in it.
  const props = SCHEMA.properties
  expect(props.op.enum.filter(op => !desc.includes(`op "${op}"`)).join()).toBe('')
  const words = new Set(desc.match(/[A-Za-z_]+/g) ?? [])
  expect(props.kind.enum.filter(k => !words.has(k)).join()).toBe('')
  expect([...INPUT_FIELDS, ...STAGE_FIELDS].filter(k => !words.has(k)).join()).toBe('')
  // The tokens an agent copies: a decision form's metadata, the flag that keeps a challenged decision, a stop.
  for (const token of [
    'AskUserQuestion with metadata {source: "decision"}',
    'AskUserQuestion with metadata {source: "decision", replaces: "D3"}',
    'upheld: true',
    'stop: true',
    'by: user | agent',
  ]) {
    expect(desc).toContain(token)
  }
  // Who decided: the user or the agent; an old file's legacy value still reads as the user's, but is offered no more.
  expect(props.by.enum).toEqual(['user', 'agent'])
  expect(Object.keys(props.options.items.properties)).toEqual(['label', 'description', 'chosen'])
  // Each field is described once, in the description: the schema adds only limits, a default and «https only».
  const notes = Object.entries(props).flatMap(([k, v]) => ('description' in v ? [[k, v.description]] : []))
  expect(Object.fromEntries(notes)).toEqual({
    task: 'Default: the task you work on.',
    url: 'https only.',
    summary: 'At most 400 characters.',
    risks: 'At most 300 characters.',
    research: 'At most 600 characters.',
    researchUrl: 'https only.',
  })
  // A stage skipped says why in its text: `reason`, still read from older callers, is offered no more; nor are the
  // fields older callers may send and the map ignores (a spot check, `point`, is a round as any other).
  expect(LEGACY_FIELDS.filter(k => k in props)).toEqual([])
  expect(DESCRIPTION).not.toMatch(/spot check|\bpoint\b/)
})

test('the schema lists every field of the input and of a stage, and no other', () => {
  // ALL_LISTED checks the lists against the types only where the code is type-checked: in `plugin validate`, whose
  // output must have no `error TS` line. Here it is just `true`; the lists are checked against SCHEMA.
  expect(ALL_LISTED).toBe(true)
  const sorted = (xs: readonly string[]) => [...xs].sort().join()
  expect(sorted(Object.keys(SCHEMA.properties))).toBe(sorted(INPUT_FIELDS))
  expect(sorted(Object.keys(SCHEMA.properties.stages.items.properties))).toBe(sorted(STAGE_FIELDS))
  expect(SCHEMA.required.join()).toBe('op')
})

test('replies ask for the summary when a plan has none, and for a look at it when a stage outlives it', () => {
  const noSum = apply({ tasks: [] }, { ...FEATURE, summary: undefined }, DAY(9, 0))
  expect(noSum.reply).toContain('No summary yet: add summary')
  expect(noSum.reply).not.toContain('needs')
  expect(apply({ tasks: [] }, FEATURE, DAY(9, 0)).reply).not.toContain('summary')
  // The summary from 09:00; the brief starts at 10:00 and ends: the reply asks to look at it again.
  let b = apply({ tasks: [] }, FEATURE, DAY(9, 0)).board
  b = apply(b, { op: 'stage', id: 'brief', status: 'run' }, DAY(10, 0)).board
  const done = apply(b, { op: 'stage', id: 'brief', status: 'done', text: 'v1' }, DAY(11, 0))
  expect(done.reply).toContain('The summary is from 09:00: update summary and risks if they changed.')
  // Given with the mark, or newer than the stage: nothing asked.
  expect(apply(b, { op: 'stage', id: 'brief', status: 'done', text: 'v1', summary: 'new' }, DAY(11, 0)).reply).not.toContain('summary')
  b = apply(b, { op: 'note', kind: 'status', text: 'x', summary: 'fresh' }, DAY(10, 30)).board
  expect(apply(b, { op: 'stage', id: 'brief', status: 'done', text: 'v1' }, DAY(11, 0)).reply).not.toContain('summary')
})

test('the agent hears about the subagent of its own call: where it shows when that changes, «not on the map» only when it is not', EN, async ($, on) => {
  let n = 0
  const box: { clock?: { advance: (ms: number) => Promise<void> } } = {}
  on('agent.spawn', () => ({ model: 'sonnet', agentId: `ag${++n}` }) as never)
  on('tool.run', { tool: 'Agent' }, async (_, e) => {
    const x = e as { tool_use_id: string; description?: string }
    await $.agent.spawn({ tool_use_id: x.tool_use_id, description: x.description ?? 'work', subagentType: 'general-purpose', prompt: 'x' } as never)
    await box.clock!.advance(3 * 60_000)
    return { result: 'report' } as never
  })
  const { call, clock } = await startPane($, on, DAY(9, 0))
  box.clock = clock
  const agent = async (id: string) =>
    JSON.stringify(((await $.tool.run({ tool: 'Agent', tool_use_id: id, description: 'Research', prompt: 'x' } as never)) as { context?: string[] }).context ?? [])
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  // A foreground subagent of three minutes: where it shows, not «not on the map».
  const first = await agent('a1')
  expect(first).toContain('this subagent counts as work of «Research»')
  expect(first).not.toContain('not on the map')
  // The same stage again: nothing to say.
  expect(await agent('a2')).toBe('[]')
  await call({ op: 'stage', id: 'research', status: 'done', text: 'r' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  expect(await agent('a3')).toContain('this subagent counts as work of «Brief»')
  // No stage runs while the task is at hand: not on the map.
  await call({ op: 'stage', id: 'brief', status: 'done', text: 'b' })
  expect(await agent('a4')).toContain("no stage runs, so this subagent's work counts for no stage")
})

test('replies to the agent: counts in the singular, a round over its limit, upheld that changes nothing', () => {
  expect(apply({ tasks: [] }, { op: 'plan', task: 'one', title: 'One', summary: 's', stages: [{ id: 'a', name: 'A' }] }, DAY(9, 0)).reply).toBe('Plan of «One»: 1 stage.')
  expect(apply({ tasks: [] }, FEATURE, DAY(9, 0)).reply).toBe('Plan of «Feature»: 4 stages.')
  // Past maxRounds: said in plain words, once, not as the log's line.
  let { b } = steps([{ ...FEATURE, stages: [{ id: 'rev', name: 'Review', cycle: true, maxRounds: 2 }] }, { op: 'stage', id: 'rev', status: 'run' }])
  b = apply(b, { op: 'round', id: 'rev', verdict: 'REVISE' }, DAY(10, 0)).board
  b = apply(b, { op: 'round', id: 'rev', verdict: 'REVISE' }, DAY(10, 1)).board
  expect(apply(b, { op: 'round', id: 'rev', verdict: 'REVISE' }, DAY(10, 2)).reply).toBe('Shown on the map. Round 3 is over maxRounds 2.')
  // Upheld keeps a decision as recorded: a new text or author with it is refused, and replaces is not the advice.
  const c = steps([FEATURE, { op: 'stage', id: 'brief', status: 'run' }, { op: 'note', kind: 'decision', text: 'Base: Wiki', by: 'agent' }, { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D1'] }]).b
  const up = apply(c, { op: 'note', kind: 'decision', ref: 'D1', upheld: true, text: 'Base: PDF', why: 'x' }, DAY(10, 0))
  expect({ isError: up.isError, reply: up.reply }).toEqual({
    isError: true,
    reply: 'op "note": upheld keeps D1 as recorded: leave text and by out; why says why it stays.',
  })
  expect(apply(c, { op: 'note', kind: 'decision', ref: 'D1', upheld: true, by: 'user', why: 'x' }, DAY(10, 0)).reply).not.toContain('replaces')
})

test('replies to the agent are in English with «» quotes whatever the interface language; a challenge says how to settle each', () => {
  const b = withLang('ru', () => {
    const start = steps([FEATURE, { op: 'stage', id: 'research', status: 'run' }]).b
    const r = apply(start, { op: 'stage', id: 'brief', status: 'run' }, DAY(10, 0))
    expect(r.reply).toBe('Shown on the map. The map also marked by itself: «Research» closed without a mark: «Brief» started.')
    const passed = apply(start, { op: 'stage', id: 'proto', status: 'run' }, DAY(10, 0))
    expect(passed.reply).toContain('«Brief» not marked: you moved on')
    const done = steps([{ op: 'stage', id: 'research', status: 'done', text: 'sources' }, { op: 'stage', id: 'brief', status: 'run' }], start).b
    const back = apply(done, { op: 'stage', id: 'research', status: 'run' }, DAY(10, 1))
    expect(back.reply).toContain('back to «Research»')
    const off = apply(start, { op: 'stage', id: 'extra', name: 'Extra check', status: 'run' }, DAY(10, 0))
    expect(off.reply).not.toMatch(/[\u0400-\u04FF]/)
    return start
  })
  const decided = steps(
    [
      { op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' },
      { op: 'note', kind: 'decision', text: 'Plain words', by: 'agent' },
    ],
    b,
  ).b
  const two = apply(decided, { op: 'round', id: 'brief', verdict: 'REVISE', disputes: ['D1', 'D2'] }, DAY(10, 0))
  expect(two.reply).toContain('Challenged: D1, D2. Settle each with a new decision with replaces: its ref, or keep it: ref, upheld: true, why.')
})

// ── The pane: stages, cards, review loops, clocks, the widget ────────────────

test('the agent marks its work and the pane draws it, on desktop and terminal; the head counts no deviations from the plan', EN, async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  // The engine's own path: an allowed call goes on to tool.run, where the mod answers.
  on('tool.call', (_, e) => $.tool.run(e))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const call = async (input: Record<string, unknown>) => {
    await clock.advance(60_000)
    return $.tool.call({ tool: TOOL, tool_use_id: `t${Math.random()}`, ...input } as never)
  }
  await call({ ...PLAN })
  await call({ op: 'stage', id: 'research', status: 'done', text: '3 agents read 14 sources on how others do it' })
  await call({ op: 'stage', id: 'draft', status: 'done', text: 'first version ready' })
  await call({ op: 'stage', id: 'review', status: 'run' })
  await call({ op: 'round', id: 'review', verdict: 'REVISE', issues: 6 })
  await call({ op: 'note', kind: 'decision', text: 'a spot check in place of round 4', why: '5 major left', rejected: 'a full round', by: 'agent' })
  await call({ op: 'stage', id: 'variants', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'pick a layout option' })

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /User guide/ })).toBeDefined()
    // A stage not marked keeps its pill; the head no longer counts deviations from the plan.
    expect(await ui.find({ type: 'Text', text: /deviations? from the plan/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /! not marked/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Needed from you · 1/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /pick a layout option/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^NOW$/ })).toBeDefined()
    // What the agent waits for is in «Needed from you»: the head does not say it again.
    expect(await ui.find({ type: 'Text', text: /The agent is waiting for you/ })).toBeUndefined()
    // A card with nothing inside does not open: no button, no arrow.
    expect(await ui.find({ key: 'open:s:guide:pick' })).toBeUndefined()
    expect(await ui.find({ key: 'open:s:guide:research' })).toBeDefined()
    // The missed stage says why when opened; the card stays open from the first surface.
    if (surface === 'desktop') await ui.press({ key: 'open:s:guide:facts' })
    expect(await ui.find({ type: 'Text', text: /the agent did not mark this stage and moved on to the next/ })).toBeDefined()
    await ui.unmount()
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The request block's sign breathes in a frame: drawn as a plain picture it pulls the window up.
  const sign = (await ui.find({ type: 'Svg' })) as { props?: { isInteractive?: boolean; alt?: string } } | undefined
  expect(sign?.props?.alt).toBe('waiting for you')
  expect(sign?.props?.isInteractive).toBe(true)
  await ui.press({ key: 'open:s:guide:review' })
  expect(await ui.find({ type: 'Text', text: /why: 5 major left/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Round 1 · REVISE/ })).toBeDefined()
  // A need row opens the card where the request lives, and the request's own line there gets a Button to be found by.
  await ui.press({ key: 'need:i:guide:variants:n1' })
  expect(await ui.find({ type: 'Text', text: /NEEDED FROM YOU/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /closed without a mark/ })).toBeDefined()
  expect(await ui.find({ key: 'at:i:guide:variants:n1' })).toBeDefined()
  // Pressed again, it keeps the card open: only the card's own arrow folds it.
  await ui.press({ key: 'need:i:guide:variants:n1~1' })
  expect(await ui.find({ type: 'Text', text: /^NEEDED FROM YOU/ })).toBeDefined()
  await ui.press({ key: 'open:s:guide:variants' })
  expect(await ui.find({ type: 'Text', text: /^NEEDED FROM YOU/ })).toBeUndefined()
  expect(await ui.find({ key: 'at:i:guide:variants:n1' })).toBeUndefined()
  await ui.unmount()
})

test('a card opens with its parts closed, and /map opens the map in its default view', EN, async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (_, e) => $.tool.run(e))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const call = (input: Record<string, unknown>) => $.tool.call({ tool: TOOL, tool_use_id: `t${Math.random()}`, ...input } as never)
  await call({
    op: 'plan',
    task: 'fold',
    title: 'Folding',
    stages: [
      { id: 'proto', name: 'Prototype' },
      { id: 'p1', name: 'Tests', parent: 'proto' },
      { id: 'p2', name: 'Overview', parent: 'proto' },
    ],
  })
  await call({ op: 'stage', id: 'p1', status: 'done', text: 'tests passed' })
  await call({ op: 'note', id: 'p1', kind: 'answer', text: 'answer-inside-p1' })
  await call({ op: 'stage', id: 'p2', status: 'run' })
  await call({ op: 'note', id: 'proto', kind: 'status', text: 'stage note' })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The live stage lists its substages, closed.
  expect(await ui.find({ type: 'Text', text: /^Tests$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /answer-inside-p1/ })).toBeUndefined()
  await ui.press({ key: 'open:s:fold:p1' })
  expect(await ui.find({ type: 'Text', text: /answer-inside-p1/ })).toBeDefined()
  // Opening the stage's own card folds what was open inside it.
  await ui.press({ key: 'open:s:fold:proto' })
  expect(await ui.find({ type: 'Text', text: /stage note/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /answer-inside-p1/ })).toBeUndefined()
  // /map starts from the default view.
  await ui.press({ key: 'open:s:fold:p1~1' })
  expect(await ui.find({ type: 'Text', text: /answer-inside-p1/ })).toBeDefined()
  await $.command.run({ command: 'map', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } } as never)
  expect(await ui.find({ type: 'Text', text: /answer-inside-p1/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /stage note/ })).toBeUndefined()
  await ui.unmount()
})

test('an empty map asks the agent to keep one, and /map sync does the same', EN, async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  const sent: string[] = []
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /No map yet/ })).toBeDefined()
  await ui.press({ key: 'refresh' })
  expect(sent[0]).toContain('Check the progress map')

  const r = await $.command.run({ command: 'map', args: 'sync', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } } as never)
  await clock.advance(10)
  expect(sent[1]).toContain('Check the progress map')
  expect(JSON.stringify(r)).toContain('asked the agent to build it or review it')
  await $.command.run({ command: 'map', args: '', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } } as never)
  await clock.advance(10)
  expect(sent.length).toBe(2)
  await ui.unmount()
})

test('side-by-side substages: each runs from its start, no word of their subagents, no false alarms, slim pills, a compact widget', EN, async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (_, e) => $.tool.run(e))
  let n = 0
  on('agent.spawn', () => ({ model: 'sonnet', agentId: `ag${++n}` }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const call = (input: Record<string, unknown>) => $.tool.call({ tool: TOOL, tool_use_id: `t${Math.random()}`, ...input } as never)
  await call({
    op: 'plan',
    task: 'pages',
    title: 'Site pages',
    stages: [
      { id: 'pages', name: 'Site pages', parallel: true },
      { id: 'home', name: 'Home', parent: 'pages' },
      { id: 'catalog', name: 'Catalog', parent: 'pages' },
      { id: 'texts', name: 'Texts' },
    ],
  })
  await call({ op: 'stage', id: 'home', status: 'run' })
  await $.agent.spawn({ tool_use_id: 'u1', description: 'Build the home page', subagentType: 'general-purpose', prompt: 'x' } as never)
  await call({ op: 'stage', id: 'catalog', status: 'run' })
  await $.agent.spawn({ tool_use_id: 'u2', description: 'Build the catalog page', subagentType: 'general-purpose', prompt: 'x' } as never)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // No «unmarked» pill and no «closed without a mark» / «missed: never marked» note.
  expect(await ui.find({ type: 'Text', text: /unmarked|without a mark|never marked/ })).toBeUndefined()
  // No «reopened» pill and no «went back to» / «back to» note.
  expect(await ui.find({ type: 'Text', text: /reopened|back to/ })).toBeUndefined()
  // The stage and each substage at work say only how long they have run; the head, that the agent works and, as it
  // named no step, the stage its substages run side by side in: no word of the subagents, how many there are or how
  // long the longest has run.
  expect((await ui.findAll({ type: 'Text', text: /^running / })).map(x => x.text)).toEqual(Array(3).fill('running under a minute'))
  await drawn(ui, /^The agent is working: stage “Site pages”$/)
  expect(await ui.find({ type: 'Text', text: /subagent|SUBAGENTS|longest|last mark/i })).toBeUndefined()
  // A substage that holds nothing but its subagent has no card to open: they are listed nowhere.
  expect(await ui.find({ key: 'open:s:pages:home' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /Build the home page|Build the catalog page/ })).toBeUndefined()
  // The signs are folded under «Legend».
  expect(await ui.find({ type: 'Text', text: /review loop/ })).toBeUndefined()
  await ui.unmount()

  const w = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } } as never)
  expect(await w.find({ type: 'Text', text: /^Site pages$/ })).toBeDefined()
  expect(await w.find({ type: 'Text', text: /^The agent is working: stage “Site pages”$/ })).toBeDefined()
  expect(await w.find({ type: 'Text', text: /subagent/ })).toBeUndefined()
  expect(await w.find({ type: 'Text', text: /^AHEAD$/ })).toBeUndefined()
  await w.unmount()
})

test('clock times: start of a stage at work, start and end of a done one, the day when not today', () => {
  setLang('en')
  const local = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).getTime()
  const now = local(23, 10, 0)
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    b = ok(b, i, at).board
  }
  step({ ...PLAN, stages: [...PLAN.stages] }, local(22, 23, 30))
  step({ op: 'stage', id: 'research', status: 'run' }, local(22, 23, 40))
  step({ op: 'stage', id: 'research', status: 'done', text: 'found 14 sources' }, local(23, 0, 15))
  // «Draft v1» was marked done with no run: it began at the mark before it.
  step({ op: 'stage', id: 'draft', status: 'done', text: 'v1 ready' }, local(23, 9, 5))
  step({ op: 'stage', id: 'review', status: 'run' }, local(23, 9, 12))
  const [research, draft, review, memory] = b.tasks[0]!.stages
  expect(timesText(research!, now)).toBe('23:40, Dec 22 – 00:15')
  expect(timesText(draft!, now)).toBe('00:15 – 09:05')
  expect(timesText(review!, now)).toBe('since 09:12')
  expect(timesText(memory!, now)).toBeUndefined()
  expect(clockOf(local(23, 7, 3), now)).toBe('07:03')
  // A return counts from itself and drops the end until the stage is done again.
  step({ op: 'stage', id: 'research', status: 'run' }, local(23, 9, 30))
  expect(timesText(b.tasks[0]!.stages[0]!, now)).toBe('since 09:30')
  // A stage set done in the plan after the fact shows no made-up times.
  step({ ...PLAN, stages: [...PLAN.stages.map(x => (x.id === 'pick' ? { ...x, status: 'done' as const } : x))] }, local(23, 9, 40))
  expect(timesText(b.tasks[0]!.stages.find(x => x.id === 'pick')!, now)).toBeUndefined()
})

test('a toggle’s arrow follows its label: what opens a section or a group points right, then down; what makes a list longer points down, then up', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(10, 0))
  const stages = Array.from({ length: 11 }, (_, k) => ({ id: `s${k}`, name: `Stage ${k}` }))
  await call({ op: 'plan', task: 'l', title: 'Long', stages })
  for (let k = 0; k < 4; k++) await call({ op: 'stage', id: `s${k}`, status: 'done', text: `the gist of stage ${k}, longer than its row shows` })
  await call({ op: 'stage', id: 's4', status: 'run' })
  await call({ op: 'note', kind: 'status', text: 'first' })
  await call({ op: 'note', kind: 'status', text: 'second' })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The folded done stages open in place, as a card: right while folded, down once open.
  await drawn(ui, /^4 stages done$/)
  expect(await keyDraws(ui, 'fold:l', ARROW_RIGHT)).toBe(true)
  expect(await keyDraws(ui, 'fold:l', ARROW_DOWN)).toBe(false)
  await ui.press({ key: 'fold:l' })
  expect(await keyDraws(ui, 'fold:l~1', ARROW_DOWN)).toBe(true)
  expect(await keyDraws(ui, 'fold:l~1', ARROW_RIGHT)).toBe(false)
  // Open, the row keeps its label: only the arrow turns.
  await drawn(ui, /^4 stages done$/)
  // The stages ahead make the list longer: down while short, up once long.
  await drawn(ui, /^3 more stages ahead$/)
  expect(await keyDraws(ui, 'ahead:l', ARROW_DOWN)).toBe(true)
  await ui.press({ key: 'ahead:l' })
  await drawn(ui, /^Hide the later stages$/)
  expect(await keyDraws(ui, 'ahead:l~1', ARROW_UP)).toBe(true)
  // Text toggles. A section: ▸ closed, ▾ open.
  expect((await ui.find({ key: 'feed:l' }))?.props.label).toMatch(/^Event log · \d+ ▸$/)
  await ui.press({ key: 'feed:l' })
  expect((await ui.find({ key: 'feed:l~1' }))?.props.label).toMatch(/^Event log · \d+ ▾$/)
  // A list: ▾ while short; once long, ▴ under «Collapse», as the event log's «N earlier» and the summary say it.
  await ui.press({ key: 'open:s:l:s4' })
  expect((await ui.find({ key: 'st:l:s4' }))?.props.label).toBe('1 earlier ▾')
  await ui.press({ key: 'st:l:s4' })
  expect((await ui.find({ key: 'st:l:s4~1' }))?.props.label).toBe('Collapse ▴')
  // Unfolded, the earlier status comes between the latest and the toggle: «Collapse» under what it folds.
  expect(await linesFrom(ui, /^second$/, 3)).toEqual(['second', 'first', 'Collapse ▴'])
  await ui.unmount()

  // In a terminal the arrows are text: ▸ for the folded done stages, ▾ for the short list ahead.
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await term.find({ type: 'Text', text: /^▸$/ })).toBeDefined()
  expect(await term.find({ type: 'Text', text: /^▾$/ })).toBeDefined()
  await term.unmount()
})

test('a stage where you decide: «your decision» on its card, a tick on the bar, your next decision under the next step', EN, async ($, on) => {
  await stepAway($, on)
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    // Grey: amber is for a stage that waits now.
    expect((await ui.find({ type: 'Text', text: /^your decision$/ }))?.props.dimColor).toBe(true)
    await drawn(ui, /^⏸ Your next decision — stage “Sign-off”$/)
    await ui.unmount()
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const bar = (await ui.findAll({ type: 'Svg' })).find(x => String(x.props.alt).startsWith('stages done:'))
  expect(String(bar?.props.source ?? '').match(/y="20.4"/g)?.length).toBe(1)
  await ui.unmount()
})

test('the legend opens ▸ then ▾ and names the new signs, decisions by author in the plural; a request that jumps shows →; times read with a word', EN, async ($, on) => {
  const { clock } = await stepAway($, on)
  await clock.advance(2 * 60 * 60_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // A whole hour reads «2 h», never «2 h 0 min».
  await drawn(ui, /^waiting 2 h$/)
  expect(await ui.find({ type: 'Text', text: /^→$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /The agent is waiting for you/ })).toBeUndefined()
  expect((await ui.find({ key: 'legend' }))?.props.label).toBe('Legend ▸')
  await ui.press({ key: 'legend' })
  expect((await ui.find({ key: 'legend~1' }))?.props.label).toBe('Legend ▾')
  // A stage's row shows one sign per author, so the legend names each sign for all of that author's decisions.
  for (const re of [
    /^your decisions$/,
    /^the agent’s decisions$/,
    /^decisions with no author$/,
    /^challenged in review, not settled yet$/,
    /^not marked$/,
    /^a stage where you decide$/,
    /^document done$/,
  ]) {
    await drawn(ui, re)
  }
  expect(await ui.find({ type: 'Text', text: /off-plan/ })).toBeUndefined()
  await ui.unmount()
})

test('an agent’s report and the end of a turn: the board keeps a failed subagent, the pane and the log say nothing of it; a turn’s answer in the log', EN, async ($, on) => {
  let n = 0
  on('agent.spawn', () => ({ model: 'sonnet', agentId: `ag${++n}` }) as never)
  on('agent.report', (_, e) => ({ text: (e as { text?: string }).text }) as never)
  on('turn.complete', (_, e) => ({ text: (e as { answer?: string }).answer ?? '' }) as never)
  const state = watchState(on)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'g', title: 'Guide', stages: [{ id: 'a', name: 'Research' }, { id: 'b', name: 'Draft' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await $.agent.spawn({ tool_use_id: 'u1', description: 'Read the sources', subagentType: 'general-purpose', prompt: 'x' } as never)
  await $.agent.spawn({ tool_use_id: 'u2', description: 'Check the links', subagentType: 'general-purpose', prompt: 'x' } as never)
  await clock.advance(5 * 60_000)
  await $.agent.report({ agentId: 'ag1', subagentType: 'general-purpose', provider: 'anthropic', status: 'failed', text: 'The wiki is offline\nand more' } as never)
  // A subagent's turn that ends closes it; the main loop's answer goes to the task's log, its first line.
  const end = { durationMs: 1, isAborted: false, turnId: 't' }
  await $.turn.complete({ ...end, reason: 'answer', answer: 'links ok', agentId: 'ag2' } as never)
  await $.turn.complete({ ...end, reason: 'answer', answer: 'Research is under way.\nDetails follow.' } as never)
  await $.turn.complete({ ...end, reason: 'aborted', answer: 'cut short' } as never)
  const b = state.last.get('board') as Board
  const agents = b.tasks[0]!.stages[0]!.agents
  expect(agents.map(a => `${a.key}:${a.status}`).join()).toBe('ag1:failed,ag2:done')
  expect(b.tasks[0]!.feed!.filter(f => f.kind === 'turn').map(f => f.text).join()).toBe('agent replied: Research is under way.')
  // A subagent that failed is the agent's own business: no entry in the log.
  expect(b.tasks[0]!.feed!.filter(f => f.kind === 'failed')).toEqual([])
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // A stage that holds only its subagents has no card to open; no subagent, nor its failure, shows anywhere.
  expect(await ui.find({ key: 'open:s:g:a' })).toBeUndefined()
  await ui.press({ key: 'feed:g' })
  await drawn(ui, /agent replied: Research is under way\./)
  expect(await ui.find({ type: 'Text', text: /Read the sources|Check the links|The wiki is offline|subagent/ })).toBeUndefined()
  await ui.unmount()
})

test('a stage at work counts from its start, with no clock time on its row; under a minute says so, a moment ago «just now»', { options: { language: 'ru' } }, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 't', title: 'Time', stages: [{ id: 'a', name: 'Draft' }, { id: 'b', name: 'Check' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^идёт меньше минуты$/)
  await drawn(ui, /^Агент остановился только что, этап не закрыт$/)
  // Marked again half an hour later: the stage still counts from its start at 09:02, which its row does not show as a
  // clock time («с 09:02»).
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'a', status: 'run', text: 'halfway' })
  await clock.advance(8 * 60_000)
  expect(await ui.find({ type: 'Text', text: /^с \d/ })).toBeUndefined()
  await drawn(ui, /^идёт 39 мин$/)
  await drawn(ui, /^Агент остановился 8 мин назад, этап не закрыт$/)
  await ui.unmount()
})

test('a review loop never folds: done, it keeps its rounds in sight and says how many and the last verdict', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({
    op: 'plan',
    task: 'l',
    title: 'Loops',
    stages: [
      ...['A', 'B', 'C', 'D'].map(name => ({ id: name.toLowerCase(), name })),
      { id: 'rev', name: 'Review', cycle: true },
      { id: 'w', name: 'Build' },
      ...[1, 2, 3].map(k => ({ id: `w${k}`, name: `Part ${k}`, parent: 'w' })),
      { id: 'wr', name: 'Part review', parent: 'w', cycle: true },
    ],
  })
  for (const id of ['a', 'b', 'c', 'd']) await call({ op: 'stage', id, status: 'done', text: `${id} is done` })
  await call({ op: 'stage', id: 'rev', status: 'run' })
  await call({ op: 'round', id: 'rev', verdict: 'REVISE', issues: 3 })
  await call({ op: 'round', id: 'rev', verdict: 'PASS' })
  await call({ op: 'stage', id: 'rev', status: 'done', text: 'passed' })
  for (const id of ['w1', 'w2', 'w3']) await call({ op: 'stage', id, status: 'done' })
  await call({ op: 'stage', id: 'wr', status: 'run' })
  await call({ op: 'round', id: 'wr', verdict: 'PASS' })
  await call({ op: 'stage', id: 'wr', status: 'done' })
  // Read: nothing is new, so what may fold does.
  const read = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await read.press({ key: 'away-hide' })
  await read.unmount()
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    // Four plain stages fold, the strip shows those four; the loop stays a row of its own, with its rounds and a line under it.
    await drawn(ui, /^4 stages done$/)
    if (surface === 'desktop') expect((await ui.findAll({ type: 'Svg' })).map(x => x.props.alt)).toContain('stages done: 4')
    expect(await ui.find({ key: 'open:s:l:rev' })).toBeDefined()
    await drawn(ui, /^2 rounds · last: PASS$/)
    if (surface === 'desktop') expect((await ui.findAll({ type: 'Svg' })).some(x => x.props.alt === '↻ 3 · PASS')).toBe(true)
    else await drawn(ui, /^↻ 3 · PASS$/)
    // Inside a stage at work, the done parts fold; the loop among them stays out of the fold.
    expect((await ui.find({ key: 'subs:s:l:w' }))?.props.label).toBe('Substages done: 3')
    await drawn(ui, /^Part review$/)
    await drawn(ui, /^1 round · last: PASS$/)
    await ui.unmount()
  }
  withLang('ru', () => {
    expect([1, 3, 5].map(n => tn('cycle.summary', n, { verdict: 'PASS' }))).toEqual([
      '1 круг · последний: PASS',
      '3 круга · последний: PASS',
      '5 кругов · последний: PASS',
    ])
  })
})

test('a closed card keeps its substages that are review loops in sight, with their rounds; a loop closed on a round that did not pass says so in orange', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({
    op: 'plan',
    task: 'u',
    title: 'Loops in stages',
    stages: [
      { id: 'b', name: 'Brief' },
      { id: 'bw', name: 'Wording', parent: 'b' },
      { id: 'bc', name: 'Brief check', parent: 'b', cycle: true },
      { id: 's', name: 'Spec' },
      { id: 'sr', name: 'Spec review', cycle: true },
    ],
  })
  await call({ op: 'stage', id: 'bw', status: 'done', text: 'plain words' })
  await call({ op: 'stage', id: 'bc', status: 'run' })
  await call({ op: 'round', id: 'bc', verdict: 'REVISE', issues: 4 })
  await call({ op: 'round', id: 'bc', verdict: 'REVISE', issues: 1 })
  await call({ op: 'round', id: 'bc', verdict: 'PASS' })
  await call({ op: 'stage', id: 'bc', status: 'done' })
  await call({ op: 'stage', id: 'b', status: 'done', text: 'brief v3' })
  await call({ op: 'stage', id: 's', status: 'done', text: 'spec v1' })
  await call({ op: 'stage', id: 'sr', status: 'run' })
  await call({ op: 'round', id: 'sr', verdict: 'REVISE', issues: 2 })
  await call({ op: 'stage', id: 'sr', status: 'done', text: 'shipped as is' })
  const read = await $.ui.mount({ ...PANE, surface: 'desktop' })
  if (await read.find({ key: 'away-hide' })) await read.press({ key: 'away-hide' })
  await read.unmount()
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    // The stage keeps its own sign and stays closed; its loop is a row of its own, its plain substage stays folded.
    expect(await ui.find({ key: 'open:s:u:bc' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Wording$/ })).toBeUndefined()
    await drawn(ui, /^brief v3$/)
    await drawn(ui, /^3 rounds · last: PASS$/)
    if (surface === 'desktop') expect((await ui.findAll({ type: 'Svg' })).some(x => x.props.alt === '↻ 4 · 1 · PASS')).toBe(true)
    else await drawn(ui, /^↻ 4 · 1 · PASS$/)
    // A loop marked done on a round that did not pass: its line in orange, the passed one grey.
    expect((await ui.find({ type: 'Text', text: /^1 round · last: REVISE$/ }))?.props.color).toBe(ORANGE)
    expect((await ui.find({ type: 'Text', text: /^3 rounds · last: PASS$/ }))?.props.color).not.toBe(ORANGE)
    await ui.unmount()
  }
})

test('a finished task with skipped stages counts them; a skipped stage shows its reason under its name, as a done one its gist', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'g', title: 'Guide', stages: [{ id: 'a', name: 'Sources' }, { id: 'b', name: 'Interviews' }, { id: 'c', name: 'Draft' }] })
  await call({ op: 'stage', id: 'a', status: 'done', text: '12 sources' })
  await call({ op: 'stage', id: 'b', status: 'skipped', text: 'no time for calls' })
  await call({ op: 'stage', id: 'c', status: 'done', text: 'draft ready' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^stages done: 2 of 3, skipped: 1$/)
  expect(await ui.find({ type: 'Text', text: /^stages done: 2 of 3$/ })).toBeUndefined()
  await drawn(ui, /^12 sources$/)
  expect((await ui.find({ type: 'Text', text: /^no time for calls$/ }))?.props.dimColor).toBe(true)
  await ui.unmount()
  withLang('ru', () => {
    expect(t('head.progressSkipped', { done: 7, total: 9, skipped: 2 })).toBe('этапов готово: 7 из 9, пропущено: 2')
  })
})

test('a card reads in one order: a finished one its gist first, by its own status, then its loops; a loop at work «↻» first, then its details framed in its colour', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({
    op: 'plan',
    task: 'u',
    title: 'Loops',
    stages: [
      { id: 'b', name: 'Brief' },
      { id: 'bw', name: 'Wording', parent: 'b' },
      { id: 'bx', name: 'Extra look', parent: 'b' },
      { id: 'bc', name: 'Brief check', parent: 'b', cycle: true },
      { id: 's', name: 'Spec' },
      { id: 'sc', name: 'Spec check', parent: 's', cycle: true },
      { id: 'v', name: 'Review', cycle: true },
    ],
  })
  await call({ op: 'stage', id: 'bw', status: 'done', text: 'plain words' })
  // «Extra look» is passed over: missed.
  await call({ op: 'stage', id: 'bc', status: 'run' })
  await call({ op: 'round', id: 'bc', verdict: 'REVISE', issues: 2 })
  await call({ op: 'stage', id: 'b', status: 'done', text: 'brief ready' })
  await call({ op: 'stage', id: 'sc', status: 'run' })
  await call({ op: 'round', id: 'sc', verdict: 'REVISE', issues: 1 })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The finished card, closed: its gist first, though a substage of it was missed; then that one and its loop.
  const card = flatOf({ children: (await ui.find({ key: 's:u:b' }))?.children ?? [] })
  expect(card.indexOf('brief ready')).toBeGreaterThan(0)
  expect(card.indexOf('brief ready')).toBeLessThan(Math.min(card.indexOf('Extra look'), card.indexOf('Brief check')))
  // A loop substage at work, opened: «↻» first, then its details, in a frame of its colour.
  await ui.press({ key: 'open:s:u:sc' })
  const sub = flatOf({ children: (await ui.find({ key: 's:u:sc' }))?.children ?? [] })
  expect(sub.findIndex(x => x.startsWith('↻ '))).toBeGreaterThan(-1)
  expect(sub.findIndex(x => x.startsWith('↻ '))).toBeLessThan(sub.indexOf('ROUNDS'))
  expect((await ui.findAll({ type: 'Box' })).some(x => x.props.borderColor === `${RUN_HEX}66`)).toBe(true)
  await ui.unmount()
  // A loop stage at work, opened: the same order.
  await call({ op: 'stage', id: 'sc', status: 'done' })
  await call({ op: 'stage', id: 's', status: 'done', text: 'spec v1' })
  await call({ op: 'stage', id: 'v', status: 'run' })
  await call({ op: 'round', id: 'v', verdict: 'REVISE', issues: 2 })
  const ui2 = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui2.press({ key: 'open:s:u:v' })
  const loop = flatOf({ children: (await ui2.find({ key: 's:u:v' }))?.children ?? [] })
  expect(loop.findIndex(x => x.startsWith('↻ '))).toBeGreaterThan(-1)
  expect(loop.findIndex(x => x.startsWith('↻ '))).toBeLessThan(loop.indexOf('ROUNDS'))
  await ui2.unmount()
})

test('a finished list the agent left for other work: its items the map closed count apart from those done, with the skipped ones too', EN, async ($, on) => {
  on('tool.run', { tool: 'TodoWrite' }, (_, e) => ({ result: { oldTodos: [], newTodos: (e as { todos?: unknown }).todos } }) as never)
  formsAnswer(on, () => ({ answers: { [BASE_Q.question]: 'PDF' } }))
  const { clock } = await startPane($, on, DAY(10, 0))
  const write = async (id: string, ...xs: [string, string][]) => {
    await clock.advance(5 * 60_000)
    await $.tool.run({ tool: 'TodoWrite', tool_use_id: id, todos: xs.map(([content, status]) => ({ content, status, activeForm: content })) } as never)
  }
  await $.prompt.submit({ text: 'Fix the flaky race test in the export job' } as never)
  await write('w1', ['Read the race test', 'completed'], ['Look at the CI logs', 'completed'], ['Patch the lock', 'in_progress'], ['Rerun CI', 'pending'])
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [BASE_Q], metadata: { source: 'decision' } } as never)
  await write('w2', ['Read the race test', 'completed'], ['Look at the CI logs', 'completed'], ['Patch the lock', 'in_progress'], ['Rerun CI', 'in_progress'])
  await $.prompt.submit({ text: 'Update the changelog for the release' } as never)
  await write('w3', ['Draft the changelog', 'in_progress'])
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'others' })
  const old = (await ui.findAll({ type: 'Button' })).find(x => String(x.props.label).startsWith('Fix the flaky race test'))
  await ui.press({ key: String(old?.key) })
  await drawn(ui, /^stages done: 2 of 4, closed without a mark: 2$/)
  expect(await ui.find({ type: 'Text', text: /^stages done: 4 of 4$/ })).toBeUndefined()
  // The bar agrees: two segments filled green, the two closed without a mark hollow.
  const bar = String((await ui.findAll({ type: 'Svg' })).find(x => String(x.props.alt).startsWith('stages done:'))?.props.source ?? '')
  expect(bar.match(new RegExp(`fill="${GREEN}"`, 'g'))?.length).toBe(2)
  expect(bar.match(new RegExp(`fill="none" stroke="${GREEN}"`, 'g'))?.length).toBe(2)
  await ui.unmount()
  // With stages skipped as well: both counts.
  expect(t('head.progressSkippedClosed', { done: 1, total: 4, skipped: 1, closed: 2 })).toBe('stages done: 1 of 4, skipped: 1, closed without a mark: 2')
  withLang('ru', () => {
    expect(t('head.progressClosed', { done: 2, total: 4, closed: 2 })).toBe('этапов готово: 2 из 4, закрыто без отметки: 2')
  })
})

test('a review loop at work: its card says the round in progress and lists no subagents, closed or open', EN, async ($, on) => {
  let n = 0
  on('agent.spawn', () => ({ model: 'sonnet', agentId: `ag${++n}` }) as never)
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'r', title: 'Review', stages: [{ id: 'd', name: 'Draft' }, { id: 'v', name: 'Review', cycle: true, maxRounds: 3 }] })
  await call({ op: 'stage', id: 'd', status: 'done', text: 'draft' })
  await call({ op: 'stage', id: 'v', status: 'run' })
  await call({ op: 'round', id: 'v', verdict: 'REVISE', issues: 2 })
  await $.agent.spawn({ tool_use_id: 'u1', description: 'Second look', subagentType: 'general-purpose', prompt: 'x' } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /round 2 in progress/)
  expect(await ui.find({ type: 'Text', text: /^SUBAGENTS AT WORK/ })).toBeUndefined()
  await ui.press({ key: 'open:s:r:v' })
  await drawn(ui, /Round 1 · REVISE/)
  await drawn(ui, /round 2 in progress/)
  expect(await ui.find({ type: 'Text', text: /Second look|^SUBAGENTS/ })).toBeUndefined()
  await ui.unmount()
})

test('the event log shows the latest 30 events; the older ones open behind «N earlier» at its end', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'e', title: 'Events', stages: [{ id: 'a', name: 'A', cycle: true }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  for (let k = 1; k <= 34; k++) await call({ op: 'round', id: 'a', verdict: 'PASS', point: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'feed:e' })
  const rows = async () => (await ui.findAll({ type: 'Text', text: / · (↻|▶) / })).length
  expect(await rows()).toBe(30)
  const total = (await ui.find({ key: 'feed:e~1' }))?.props.label as string
  const n = Number(/· (\d+)/.exec(total)?.[1]) - 30
  expect((await ui.find({ key: 'feedx:e' }))?.props.label).toBe(`${n} earlier ▾`)
  await ui.press({ key: 'feedx:e' })
  expect((await ui.find({ key: 'feedx:e~1' }))?.props.label).toBe('Collapse ▴')
  expect(await rows()).toBeGreaterThan(30)
  await ui.unmount()
  withLang('ru', () => {
    expect(tn('feed.earlier', 5)).toBe('Ещё 5 раньше')
  })
})

test('the widget follows the agent, whichever task the panel shows', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'one', title: 'First task', stages: [{ id: 'a', name: 'A' }] })
  await call({ op: 'stage', id: 'a', status: 'done', text: 'x' })
  await call({ op: 'plan', task: 'two', title: 'Second task', stages: [{ id: 'b', name: 'B' }] })
  await call({ op: 'stage', id: 'b', status: 'run' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'others' })
  await ui.press({ key: 'task:one' })
  await drawn(ui, /^First task$/)
  await ui.unmount()
  const w = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } } as never)
  await drawn(w, /^Second task$/)
  expect(await w.find({ type: 'Text', text: /^First task$/ })).toBeUndefined()
  await w.unmount()
})

// ── The head ─────────────────────────────────────────────────────────────────

test('documents on a line in the head; a result or a document with an https address is a link', EN, async ($, on) => {
  const { call, files } = await startPane($, on, DAY(10, 0))
  await call({ op: 'plan', task: 'f', title: 'Feature', result: 'https://example.com/spec', file: 'C:/r/f/STATUS.md', stages: [{ id: 's', name: 'S' }], next: 'the prototype' })
  await call({ op: 'doc', id: 'brief', name: 'Brief', status: 'done', verdict: 'PASS', url: 'https://example.com/brief' })
  await call({ op: 'doc', id: 'proto', name: 'Prototype', status: 'run', url: 'C:/r/f/proto.jsx' })
  await call({ op: 'doc', id: 'spec', name: 'Spec' })
  expect(JSON.parse(files.get('C:/r/f/progress.json') ?? '{}').docs.length).toBe(3)
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await drawn(ui, /^Brief ✓ review PASS · Prototype — in progress · Spec — not yet$/)
    const links = await ui.findAll({ type: 'Link' })
    // A local file is plain text: the desktop draws no link but https.
    expect(links.map(x => `${x.props.href}=${x.text}`).join()).toBe('https://example.com/brief=Brief')
    await ui.unmount()
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The head has no section for the result: the line of the finished task names it, as a link.
  expect(await ui.find({ key: 'hs:f:goal' })).toBeUndefined()
  await call({ op: 'stage', id: 's', status: 'done', text: 'x' })
  expect((await ui.findAll({ type: 'Link' })).map(x => String(x.props.href)).sort().join()).toBe('https://example.com/brief,https://example.com/spec')
  // A local result stays plain.
  await call({ op: 'plan', task: 'f', result: 'C:/r/f/spec.md' })
  await drawn(ui, /^Task complete: C:\/r\/f\/spec\.md$/)
  expect((await ui.findAll({ type: 'Link' })).length).toBe(1)
  await ui.unmount()
})

test('the head: the summary with its time, risks and known approaches when opened, your next stop; away leaves out what waits for you', EN, async ($, on) => {
  on('tool.run', { tool: 'AskUserQuestion' }, (_, e) =>
    ({ result: { questions: (e as { questions?: unknown }).questions, answers: { 'Which format?': 'Both' } } }) as never,
  )
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({
    op: 'plan',
    task: 'g',
    title: 'Guide',
    summary: 'A short guide to export; the wiki page first, a PDF later.',
    risks: 'the old docs contradict it',
    research: 'Rivals put the guide inside the app; we take the in-app link',
    researchUrl: 'https://example.com/research',
    stages: [
      { id: 'a', name: 'Research' },
      { id: 'b', name: 'Pick a base', stop: true },
      { id: 'c', name: 'Draft' },
      { id: 'd', name: 'Sign-off', stop: true },
    ],
  })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await $.prompt.submit({ text: 'I am here' } as never)
  await clock.advance(20 * 60_000)
  await call({ op: 'note', kind: 'need', text: 'the logo file' })
  await call({ op: 'stage', id: 'b', status: 'wait', text: 'pick a base' })
  await call({ op: 'note', id: 'a', kind: 'answer', text: 'the guide covers CSV only' })
  await $.tool.run({
    tool: 'AskUserQuestion',
    tool_use_id: 'f1',
    questions: [{ question: 'Which format?', header: 'Format', multiSelect: false, options: [{ label: 'CSV' }, { label: 'Both' }] }],
  } as never)

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    // The summary right under the title, with when the agent wrote it; the next stop under the next step.
    await drawn(ui, /^A short guide to export; the wiki page first, a PDF later\.$/)
    await drawn(ui, /^updated 09:01$/)
    await drawn(ui, /^⏸ Your next decision — stage “Sign-off”$/)
    // Away: what happened meanwhile, not the request nor the wait, which are under «needed from you».
    await drawn(ui, /^While you were away/)
    await drawn(ui, /^Needed from you · 2$/)
    // Risks and known approaches wait behind their toggles.
    expect(await ui.find({ type: 'Text', text: /the old docs contradict it/ })).toBeUndefined()
    await ui.unmount()
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'awayev:g' })
  await drawn(ui, /^• answer: the guide covers CSV only$/)
  expect(await ui.find({ type: 'Text', text: /^• ⏸/ })).toBeUndefined()
  // Each section's text under its toggle, the toggle's name not repeated; one section open at a time.
  await ui.press({ key: 'hs:g:risks' })
  await drawn(ui, /^the old docs contradict it$/)
  await ui.press({ key: 'hs:g:research' })
  await drawn(ui, /^Rivals put the guide inside the app; we take the in-app link · research$/)
  expect(await ui.find({ type: 'Text', text: /the old docs contradict it/ })).toBeUndefined()
  expect((await ui.findAll({ type: 'Link' })).map(x => `${x.props.href}=${x.text}`).join()).toBe('https://example.com/research=research')
  // The card: the agent's answers to your questions, then your answers in forms, each under its heading.
  await ui.press({ key: 'open:s:g:a' })
  const texts = (await ui.findAll({ type: 'Text' })).map(x => (x as { text?: string }).text ?? '')
  const order = ['ANSWERS TO YOUR QUESTIONS', 'the guide covers CSV only', 'YOUR FORM ANSWERS', 'Which format? — Both']
  expect(texts.filter(x => order.includes(x))).toEqual(order)
  await ui.unmount()
})

test('back from a break, the pane reads top down: needed from you, while you were away, the task, the stages', EN, async ($, on) => {
  await stepAway($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const texts = (await ui.findAll({ type: 'Text' })).map(x => (x as { text?: string }).text ?? '')
  const order = [/^Needed from you · 1$/, /^While you were away/, /^Export$/, /^NOW$/].map(re => texts.findIndex(x => re.test(x)))
  expect(order.every(k => k >= 0)).toBe(true)
  expect([...order].sort((p, q) => p - q)).toEqual(order)
  // One line sums it up: the review as given and what goes on in it, the stage done, the decisions. What replaced what
  // is among the decisions: no events are left to list.
  await drawn(ui, /^“Brief review”: REVISE after 1 round, fixes pending · “Brief” done$/)
  await drawn(ui, /^Decisions: agent — 2 · replaced — 1 · challenged — 1 ▸$/)
  // The toggle stands on a row of its own under the line, not to its right.
  const inBlock = await awayOrder(ui)
  const lineAt = inBlock.findIndex(x => /“Brief” done$/.test(x))
  expect(lineAt).toBeGreaterThanOrEqual(0)
  expect(inBlock.indexOf('[awaydec:x]')).toBeGreaterThan(lineAt)
  expect((await awayRows(ui)).some(x => x.includes('awaydec:x') && x.includes('“Brief” done'))).toBe(false)
  expect(await ui.find({ type: 'Text', text: /^• / })).toBeUndefined()
  expect(await ui.find({ key: 'awayev:x' })).toBeUndefined()
  // What the line says already is not listed again: the review's round, the stage done; no stage starts.
  expect(await ui.find({ type: 'Text', text: /^• (✓|↻|▶)/ })).toBeUndefined()
  // The decisions part unfolds them right under the line, newest first: the one that replaced another, with what it
  // came instead of; the one a review challenged, in orange. Each takes you to its row on the stage's card.
  await ui.press({ key: 'awaydec:x' })
  expect((await ui.find({ key: 'awaydec:x~1' }))?.props.label).toBe('Decisions: agent — 2 · replaced — 1 · challenged — 1 ▾')
  const rows = (await ui.findAll({ type: 'Button' })).filter(x => /^(awayd:|away-chg:)/.test(String(x.props.key)))
  expect(rows.map(x => x.text)).toEqual([expect.stringMatching(/^○\s*“cache for a day” · instead of: “cache for an hour”\s*→$/), expect.stringMatching(/^○\s*one file per export\s*→$/)])
  expect(JSON.stringify(await ui.find({ key: 'awayd:d:x:a:D2' }))).toContain(ORANGE)
  expect(JSON.stringify(await ui.find({ key: 'away-chg:D3' }))).not.toContain(ORANGE)
  await ui.press({ key: 'away-chg:D3' })
  expect(await ui.find({ key: 'at:d:x:a:D4' })).toBeDefined()
  // The head's lists stay as they were: the block opens nothing there.
  expect((await headOf(ui, 'x')).some(x => /^THE AGENT DECIDED ON ITS OWN/.test(x))).toBe(false)
  await ui.unmount()
})

test('«while you were away» folds under what it folds: the decisions’ toggle on a row of its own under the line, the events’ last; unfolded, the events come above their «Collapse»', EN, async ($, on) => {
  const { call } = await stepAway($, on)
  await call({ op: 'note', id: 'a', kind: 'answer', text: 'the guide covers CSV only' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const at = (xs: string[], re: RegExp) => xs.findIndex(x => re.test(x))
  // Folded: the line, then the decisions' toggle, then the events', each on a row of its own.
  let o = await awayOrder(ui)
  const folded = [at(o, /“Brief” done$/), at(o, /^\[awaydec:x\]$/), at(o, /^\[awayev:x\]$/)]
  expect(folded.every(k => k >= 0)).toBe(true)
  expect([...folded].sort((p, q) => p - q)).toEqual(folded)
  expect((await awayRows(ui)).some(x => x.includes('awaydec:x') && x.includes('awayev:x'))).toBe(false)
  expect((await ui.find({ key: 'awayev:x' }))?.props.label).toBe('1 more event ▾')
  // Unfolded, the events stand above their toggle, which reads «Collapse ▴» and ends the block.
  await ui.press({ key: 'awayev:x' })
  o = await awayOrder(ui)
  expect((await ui.find({ key: 'awayev:x~1' }))?.props.label).toBe('Collapse ▴')
  expect(at(o, /^• answer: the guide covers CSV only$/)).toBeGreaterThan(at(o, /^\[awaydec:x\]$/))
  expect(at(o, /^\[awayev:x~1\]$/)).toBe(o.length - 1)
  // The decisions open under their own toggle, above the events.
  await ui.press({ key: 'awaydec:x' })
  o = await awayOrder(ui)
  const open = [at(o, /^\[awaydec:x~1\]$/), at(o, /^\[away-chg:D3\]$/), at(o, /^• answer: the guide covers CSV only$/), at(o, /^\[awayev:x~1\]$/)]
  expect(open.every(k => k >= 0)).toBe(true)
  expect([...open].sort((p, q) => p - q)).toEqual(open)
  await ui.unmount()
})

test('«while you were away» with events alone: «N events ▾», and unfolded they stand above «Collapse ▴»', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'e', title: 'Export', summary: 'x', stages: [{ id: 'a', name: 'Brief' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'note', id: 'a', kind: 'answer', text: 'the guide covers CSV only' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ key: 'awayev:e' }))?.props.label).toBe('1 event ▾')
  expect(await ui.find({ key: 'awaydec:e' })).toBeUndefined()
  // Its «?» sits at the events' toggle, the block's only row.
  expect(await ui.find({ key: 'q:t:e:away' })).toBeDefined()
  await ui.press({ key: 'awayev:e' })
  const o = await awayOrder(ui)
  expect(o.findIndex(x => /^• answer: the guide covers CSV only$/.test(x))).toBeGreaterThanOrEqual(0)
  expect(o.indexOf('[awayev:e~1]')).toBe(o.length - 1)
  await ui.unmount()
})

test('a long summary shows three lines and «Show in full»; only its own toggle unfolds it; one a little past three lines shows whole, with no toggle', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  const summary = 'A guide to export, step by step. '.repeat(8).trim()
  await call({ op: 'plan', task: 's', title: 'Guide', summary, risks: 'old docs', stages: [{ id: 'a', name: 'A' }] })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const lines = async () => (await ui.find({ type: 'Text', text: new RegExp(`^${literal(summary)}$`) }))?.props.maxLines
  const hasToggle = async () => (await ui.findAll({ type: 'Button' })).some(x => String((x as { key?: string }).key).startsWith('sum:'))
  expect(await lines()).toBe(3)
  expect((await ui.find({ key: 'sum:s' }))?.props.label).toBe('Show in full ▾')
  await drawn(ui, /^updated 09:01$/)
  await ui.press({ key: 'sum:s' })
  expect(await lines()).toBeUndefined()
  expect((await ui.find({ key: 'sum:s~1' }))?.props.label).toBe('Collapse ▴')
  await ui.press({ key: 'sum:s~1' })
  // A section of the head opened below changes nothing above its toggle.
  await ui.press({ key: 'hs:s:risks' })
  expect({ lines: await lines(), hasToggle: await hasToggle() }).toEqual({ lines: 3, hasToggle: true })
  // A summary that fits has no toggle, and is not cut.
  await call({ op: 'plan', task: 's', summary: 'A short guide.' })
  await ui.press({ key: 'hs:s:risks~1' })
  expect(await hasToggle()).toBe(false)
  // Past three lines by the pane's width (48 letters a line here) but not past four: whole, no toggle. The panel only
  // guesses where a text wraps, and the desktop fits more letters to a line than it counts.
  const longer = 'A guide to export, step by step. '.repeat(5).trim()
  await call({ op: 'plan', task: 's', summary: longer })
  const whole = await ui.find({ type: 'Text', text: new RegExp(`^${literal(longer)}$`) })
  expect({ lines: whole?.props.maxLines, hasToggle: await hasToggle() }).toEqual({ lines: undefined, hasToggle: false })
  // The edge: four lines of 48 letters show whole; one letter more is cut, with its toggle.
  for (const [n, cut] of [[192, false], [193, true]] as const) {
    await call({ op: 'plan', task: 's', summary: 'x'.repeat(n) })
    const drawnSum = await ui.find({ type: 'Text', text: new RegExp(`^x{${n}}$`) })
    expect({ n, lines: drawnSum?.props.maxLines, hasToggle: await hasToggle() }).toEqual({ n, lines: cut ? 3 : undefined, hasToggle: cut })
  }
  await ui.unmount()
})

test('a toggle for each part of the head that has something in it, one open at a time under the toggles; the title is no toggle', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'h', title: 'Head', stages: [{ id: 'a', name: 'A' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const toggles = async () =>
    (await ui.findAll({ type: 'Button' })).map(x => String((x as { key?: string }).key).replace(/~\d+$/, '')).filter(k => /^(hs|open:t):/.test(k))
  expect(await toggles()).toEqual([])
  for (const text of ['u0', 'u1', 'u2', 'u3']) await call({ op: 'note', kind: 'decision', text, by: 'user' })
  await call({ op: 'note', kind: 'decision', text: 'a0', by: 'agent' })
  await call({ op: 'plan', task: 'h', risks: 'old docs' })
  expect(await toggles()).toEqual(['hs:h:decu', 'hs:h:deca', 'hs:h:risks'])
  expect((await ui.find({ key: 'hs:h:decu' }))?.props.label).toBe('Your decisions · 4 ▸')
  expect((await ui.find({ key: 'hs:h:deca' }))?.props.label).toBe('The agent’s decisions · 1 ▸')
  // Your decisions show only in their list: none of them in the head while it is closed.
  const yours = /^09:0\d u\d · A$/
  expect(await ui.find({ type: 'Text', text: yours })).toBeUndefined()
  // Each toggle opens its own part; opening another closes the one open.
  await ui.press({ key: 'hs:h:risks' })
  await drawn(ui, /^old docs$/)
  expect(await ui.find({ type: 'Text', text: yours })).toBeUndefined()
  await ui.press({ key: 'hs:h:decu' })
  // The list holds all of yours, and none of the agent's.
  await drawn(ui, /^09:0\d u3 · A$/)
  await drawn(ui, /^09:0\d u0 · A$/)
  expect(await ui.find({ type: 'Text', text: /^09:0\d a0 · A$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^old docs$/ })).toBeUndefined()
  expect((await ui.find({ key: 'hs:h:risks~1' }))?.props.label).toBe('Risks ▸')
  expect((await ui.find({ key: 'hs:h:decu~1' }))?.props.label).toBe('Your decisions · 4 ▾')
  // The agent's list opens in its place.
  await ui.press({ key: 'hs:h:deca' })
  await drawn(ui, /^09:0\d a0 · A$/)
  expect(await ui.find({ type: 'Text', text: yours })).toBeUndefined()
  expect((await ui.find({ key: 'hs:h:decu~1' }))?.props.label).toBe('Your decisions · 4 ▸')
  await ui.unmount()
})

test('the head, the picture first: the title, the bar and how far along, what is next right under it, the summary, your next decision, then the toggles; while the agent works, its own line says what is next', EN, async ($, on) => {
  on('session.state', (_, e) => ({ status: e.status }) as never)
  const { call, sent, clock } = await stepAway($, on)
  await call({ op: 'plan', task: 'x', next: 'Draft the prototype', risks: 'old reports break' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The head as drawn, line by line: a picture as «[alt]», then its text; a row's sign and «→» each a line. The agent
  // is not working: what is next is a line of its own, right under the bar, as the working line is.
  const head = (next: string) => [
    'Export',
    '[stages done: 1 of 4]',
    'stages done: 1 of 4',
    next,
    'Export to CSV; the wiki page first.',
    'updated 09:01',
    '⏸ Your next decision — stage “Sign-off”',
    'Brief ✓ review REVISE',
    'Your decisions · 1 ▸',
    'The agent’s decisions · 2 · 2 new · challenged — 1 ▸',
    'Risks ▸',
  ]
  expect(await headOf(ui, 'x')).toEqual(head('Next: Draft the prototype'))
  // As plain as the working line: its label in bold, nothing dim.
  const nextLine = (await ui.findAll({ type: 'Text' })).find(x => x.text === 'Next: Draft the prototype')
  expect(nextLine?.props.dimColor).toBeUndefined()
  expect(nextLine?.props.size).toBeUndefined()
  expect(JSON.stringify(nextLine)).toContain('"weight":"bold"')
  expect(JSON.stringify(nextLine)).not.toContain('"dimColor":true')
  // At work: «The agent is working: » and what is next, in that line's place, with its «?»; no «Next:» line then.
  await $.session.state({ status: 'busy' } as never)
  expect(await headOf(ui, 'x')).toEqual(head('The agent is working: Draft the prototype'))
  expect(await ui.find({ type: 'Text', text: /^Next: / })).toBeUndefined()
  await ui.press({ key: 'q:t:x:next' })
  await ui.input({ key: 'ex:t:x:next', text: 'what now?', submit: true } as never)
  expect(sent.at(-1)).toContain('“The agent is working: Draft the prototype”, question: “what now?”')
  await ui.unmount()
  // The widget says the same.
  const w = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } } as never)
  await drawn(w, /^The agent is working: Draft the prototype$/)
  await w.unmount()
  // Idle again: «Next:» is its own line once more.
  await $.session.state({ status: 'idle' } as never)
  const idle = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(idle, /^Next: Draft the prototype$/)
  expect(await idle.find({ type: 'Text', text: /^The agent is working/ })).toBeUndefined()
  await idle.unmount()
  // A step written before a stage moved, or before your last message, may be done by now: the panel says it nowhere,
  // at work or not, and the reply asks the agent for what it does now.
  await clock.advance(60_000)
  await $.session.state({ status: 'busy' } as never)
  const moved = JSON.stringify(await call({ op: 'stage', id: 'p', status: 'run' }))
  expect(moved).toContain('Your next «Draft the prototype»')
  expect(moved).toContain('was written before this stage, so the panel no longer shows it: pass next, what you do now.')
  const stale = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(stale, /^The agent is working: stage “Prototype”$/)
  expect(await stale.find({ type: 'Text', text: /Draft the prototype/ })).toBeUndefined()
  await stale.unmount()
  await $.session.state({ status: 'idle' } as never)
  const staleIdle = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await staleIdle.find({ type: 'Text', text: /Draft the prototype/ })).toBeUndefined()
  await staleIdle.unmount()
  await $.session.state({ status: 'busy' } as never)
  await clock.advance(60_000)
  expect(JSON.stringify(await call({ op: 'stage', id: 'p', status: 'run', next: 'Build the screens' }))).not.toContain('Your next')
  // The stage marked run again while it runs (as before a subagent) moves nowhere: the step holds, no reply asks
  // for one.
  await clock.advance(60_000)
  expect(JSON.stringify(await call({ op: 'stage', id: 'p', status: 'run' }))).not.toContain('Your next')
  const fresh = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(fresh, /^The agent is working: Build the screens$/)
  await fresh.unmount()
  await clock.advance(60_000)
  await $.prompt.submit({ text: 'how is it going?' } as never)
  await $.session.state({ status: 'busy' } as never)
  const asked = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(asked, /^The agent is working: stage “Prototype”$/)
  expect(await asked.find({ type: 'Text', text: /^Next: / })).toBeUndefined()
  // The «?» goes with a step the agent wrote, not with the stage the map names for it.
  expect(await asked.find({ key: 'q:t:x:next' })).toBeUndefined()
  await asked.unmount()
  // The agent's first mark after your message, with no step in it, asks for what it does now; the next one does not.
  await clock.advance(60_000)
  const first = JSON.stringify(await call({ op: 'stage', id: 'r', status: 'done', text: 'ok' }))
  expect(first).toContain('Your next «Build the screens»')
  expect(first).toContain("was written before the user's last message or answer, so the panel no longer shows it: pass next, what you do now.")
  expect(JSON.stringify(await call({ op: 'note', kind: 'status', text: 'still on it' }))).not.toContain('pass next')
  // A finished task has no next step to show.
  await $.session.state({ status: 'idle' } as never)
  for (const id of ['p', 's']) await call({ op: 'stage', id, status: 'done', text: 'ok' })
  const over = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(over, /^Task complete/)
  expect(await over.find({ type: 'Text', text: /^Next: / })).toBeUndefined()
  await over.unmount()
})

test('a toggle of the head changes nothing above its row; one section is open at a time, right under the toggles', EN, async ($, on) => {
  const { call } = await stepAway($, on)
  await call({ op: 'plan', task: 'x', risks: 'old reports break', research: 'Rivals put export in the menu', goal: 'One export for every report' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const toggles = /^(Your decisions · .*|The agent’s decisions · .*|Risks|Known approaches) [▸▾]$/
  const split = async () => {
    const lines = await headOf(ui, 'x')
    const first = lines.findIndex(x => toggles.test(x))
    const last = lines.length - 1 - [...lines].reverse().findIndex(x => toggles.test(x))
    return { above: lines.slice(0, first), open: lines.slice(last + 1) }
  }
  const before = (await split()).above
  // The goal right under the title, grey, with no toggle of its own; no decision above the toggles.
  expect(before.slice(0, 2)).toEqual(['Export', 'One export for every report'])
  expect((await ui.find({ type: 'Text', text: /^One export for every report$/ }))?.props.dimColor).toBe(true)
  expect(before.some(x => /CSV first/.test(x))).toBe(false)
  await ui.press({ key: 'hs:x:decu' })
  expect((await split()).above).toEqual(before)
  expect((await split()).open.slice(0, 2)).toEqual(['●', expect.stringMatching(/^\d\d:\d\d CSV first · Brief$/)])
  await ui.press({ key: 'hs:x:risks' })
  expect(await split()).toEqual({ above: before, open: ['old reports break'] })
  await ui.press({ key: 'hs:x:research' })
  expect(await split()).toEqual({ above: before, open: ['Rivals put export in the menu'] })
  // Closed again: nothing under the toggles, nothing above them moved.
  await ui.press({ key: 'hs:x:research~1' })
  expect(await split()).toEqual({ above: before, open: [] })
  // «while you were away» unfolds its decisions in its own block: the head keeps its open section.
  await ui.press({ key: 'hs:x:risks~1' })
  await ui.press({ key: 'awaydec:x' })
  expect(await split()).toEqual({ above: before, open: ['old reports break'] })
  await ui.unmount()
})

test('the agent is asked its next step once after each act of yours: a message, a form answered, a message while «while you were away» shows, a new chat; not for «mark as read», nor while it waits for you or once the task is over', EN, async ($, on) => {
  formsAnswer(on, () => ({ answers: { [BASE_Q.question]: 'Wiki' } }))
  const { call, clock } = await startPane($, on, DAY(9, 0))
  const reply = async (input: Record<string, unknown>, step?: number) => JSON.stringify(await call(input, step))
  const ASK = 'pass next, what you do now.'
  // You write a moment after the agent's last mark: one at the same instant would be no later than its step.
  const say = async (text: string) => {
    await clock.advance(10_000)
    await $.prompt.submit({ text } as never)
  }
  await call({ op: 'plan', task: 'k', title: 'Ask', stages: [{ id: 'a', name: 'Brief' }, { id: 'b', name: 'Spec' }, { id: 'c', name: 'Review' }] })
  // No step written since the session began: the first mark asks, saying why; the next one does not.
  const first = await reply({ op: 'stage', id: 'a', status: 'run' })
  expect(first).toContain("The panel does not say what you do now (no next since the user's last message or answer): pass next, what you do now.")
  expect(await reply({ op: 'note', kind: 'status', text: 'reading' })).not.toContain(ASK)
  // A form answered: the agent's next mark asks once, naming the step written before it.
  await call({ op: 'note', kind: 'status', text: 'sources', next: 'Read the old docs' })
  await clock.advance(60_000)
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [BASE_Q], metadata: { source: 'decision' } } as never)
  const afterForm = await reply({ op: 'note', kind: 'status', text: 'on it' })
  expect(afterForm).toContain("Your next «Read the old docs»")
  expect(afterForm).toContain("was written before the user's last message or answer, so the panel no longer shows it: pass next, what you do now.")
  expect(await reply({ op: 'note', kind: 'status', text: 'still on it' })).not.toContain(ASK)
  // A step named after it: nothing to ask.
  await call({ op: 'note', kind: 'status', text: 'drafting', next: 'Draft the brief' })
  expect(await reply({ op: 'note', kind: 'status', text: 'half done' })).not.toContain(ASK)
  // Away two hours, then back with a message: asked; a message two minutes later, while «while you were away» still
  // shows, is an act too.
  await clock.advance(2 * HOUR)
  await call({ op: 'stage', id: 'a', status: 'done', text: 'brief v1', next: 'Start the spec' })
  await call({ op: 'stage', id: 'b', status: 'run', next: 'Write the spec' })
  await say('back')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /^While you were away/ })).toBeDefined()
  expect(await reply({ op: 'note', kind: 'status', text: 'specs' }, 30_000)).toContain(ASK)
  await call({ op: 'note', kind: 'status', text: 'specs', next: 'Write the limits' }, 30_000)
  await say('and the limits?')
  expect(await ui.find({ type: 'Text', text: /^While you were away/ })).toBeDefined()
  expect(await reply({ op: 'note', kind: 'status', text: 'limits' }, 30_000)).toContain(ASK)
  await call({ op: 'note', kind: 'status', text: 'limits', next: 'Write the errors' }, 30_000)
  // «Mark as read» is no act: the step still shows, nothing is asked.
  await ui.press({ key: 'away-hide' })
  expect(await reply({ op: 'note', kind: 'status', text: 'errors' }, 30_000)).not.toContain(ASK)
  await ui.unmount()
  // Waiting for you: a request opened after your message is not asked about; once it is answered, the ask comes.
  await say('show me')
  expect(await reply({ op: 'stage', id: 'b', status: 'wait', text: 'the spec is ready to read' })).not.toContain(ASK)
  await say('looks good')
  expect(await reply({ op: 'stage', id: 'b', status: 'done', text: 'spec v1' })).toContain(ASK)
  // A new chat: the plan that brings the task back, then the first mark asks, once, as the stage it starts asks too;
  // the mark after it does not.
  await say('review it')
  await call({ op: 'plan', task: 'k' })
  const back = await reply({ op: 'stage', id: 'c', status: 'run' })
  expect(back).toContain('was written before this stage')
  expect(back.split(ASK).length - 1).toBe(1)
  expect(await reply({ op: 'note', kind: 'status', text: 'reviewing' })).not.toContain(ASK)
  // The task over: nothing to ask, as no step shows.
  await say('ship it')
  expect(await reply({ op: 'stage', id: 'c', status: 'done', text: 'approved' })).not.toContain(ASK)
})

test('an agent that stopped is told once: the orange block says it, when, what to do and where it left off; the head only what is next', EN, async ($, on) => {
  on('turn.complete', (_, e) => ({ text: (e as { answer?: string }).answer ?? '' }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'h', title: 'Halt', stages: [{ id: 'a', name: 'Draft' }, { id: 'b', name: 'Check' }] })
  await call({ op: 'stage', id: 'a', status: 'run', next: 'Add the logo' })
  await $.turn.complete({ durationMs: 1, isAborted: false, turnId: 't', reason: 'answer', answer: 'The draft needs your logo.\nMore below.' } as never)
  await clock.advance(5 * 60_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The block counts from the agent's last mark on the map, and says so.
  await drawn(ui, /^The agent stopped 5 min ago with a stage open$/)
  await drawn(ui, /^Write in the chat so the agent goes on with “Draft” or closes it\.$/)
  await drawn(ui, /^agent replied: The draft needs your logo\.$/)
  // The head does not say it again: under the bar, only what is next.
  expect(await ui.find({ type: 'Text', text: /^The agent stopped 5 min ago$/ })).toBeUndefined()
  const lines = await headOf(ui, 'h')
  expect(lines[lines.indexOf('stages done: 0 of 2') + 1]).toBe('Next: Add the logo')
  expect((await ui.findAll({ type: 'Text', text: /write in the chat|Write in the chat/ })).length).toBe(1)
  await ui.unmount()
  // The widget has no room for the block: its line says what to do.
  const w = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } } as never)
  await drawn(w, /^The agent stopped 5 min ago: “Draft” is not closed — write in the chat so the agent goes on$/)
  await w.unmount()
})

test('a stage skipped while its substage ran, then the next stage done: nothing is left open, no «not closed» block', EN, async ($, on) => {
  on('session.state', (_, e) => ({ status: e.status }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ ...PROTO, summary: 'a feature' })
  await call({ op: 'stage', id: 'r', status: 'run' })
  await call({ op: 'stage', id: 'r', status: 'done', text: 'sources' })
  await call({ op: 'stage', id: 'p1', status: 'run' })
  await call({ op: 'stage', id: 'p', status: 'skipped', text: 'You chose a text spec' })
  await call({ op: 'stage', id: 'q', status: 'run' })
  const reply = JSON.stringify(await call({ op: 'stage', id: 'q', status: 'done', text: 'spec written' }))
  expect(reply).not.toContain('marked by itself')
  await $.session.state({ status: 'idle' } as never)
  await clock.advance(3 * 60_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /is not closed/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /stopped with a stage open/ })).toBeUndefined()
  await ui.unmount()
  const w = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } } as never)
  expect(await w.find({ type: 'Text', text: /is not closed/ })).toBeUndefined()
  await w.unmount()
})

test('the agent stopped when its turn ended, not at its last mark: the orange block and the widget say «just now»', EN, async ($, on) => {
  on('turn.complete', (_, e) => ({ text: (e as { answer?: string }).answer ?? '' }) as never)
  on('session.state', (_, e) => ({ status: e.status }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'h', title: 'Halt', stages: [{ id: 'a', name: 'Draft' }, { id: 'b', name: 'Check' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await clock.advance(5 * 60_000)
  await $.turn.complete({ durationMs: 1, isAborted: false, turnId: 't', reason: 'answer', answer: 'The draft needs your logo.' } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^The agent stopped just now with a stage open$/)
  await ui.unmount()
  const w = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } } as never)
  await drawn(w, /^The agent stopped just now: “Draft” is not closed — write in the chat so the agent goes on$/)
  await w.unmount()
  // With no reply in the log, the moment the session went idle.
  await $.session.state({ status: 'busy' } as never)
  await clock.advance(20 * 60_000)
  await $.session.state({ status: 'idle' } as never)
  await clock.advance(2 * 60_000)
  const again = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(again, /^The agent stopped 2 min ago with a stage open$/)
  await again.unmount()
})

test('a web address the agent writes opens as a link: «link» alone or after a colon, its site with ↗ in a sentence', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'u', title: 'Links', goal: 'one page, as https://example.com/brief says', result: 'https://example.com/spec', stages: [{ id: 'a', name: 'A' }] })
  await call({ op: 'stage', id: 'a', status: 'done', text: 'x' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The task is done: the head's line names its result.
  await drawn(ui, /^Task complete: link$/)
  // The goal under the title, without a label: no result there.
  await drawn(ui, /^one page, as example.com ↗ says$/)
  const links = (await ui.findAll({ type: 'Link' })).map(x => `${x.props.href}=${x.props.label}`)
  expect(links).toEqual(['https://example.com/brief=example.com ↗', 'https://example.com/spec=link'])
  expect(await ui.find({ type: 'Text', text: /https:/ })).toBeUndefined()
  await ui.unmount()
})

test('every text the agent writes shows its web addresses as links: the summary, the next step, a stage’s gist, a decision, a request; inside a button, the site in plain text', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  const U = 'https://www.example.com/docs/brief.md?v=2'
  await call({ op: 'plan', task: 'k', title: 'Links', summary: `The brief is here: ${U}`, stages: [{ id: 'a', name: 'Brief' }, { id: 'b', name: 'Prototype' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: `the format as in ${U}`, by: 'user' })
  await call({ op: 'stage', id: 'a', status: 'done', text: `ready: ${U}` })
  await call({ op: 'stage', id: 'b', status: 'run' })
  await call({ op: 'note', kind: 'need', text: `have a look at ${U}`, next: `read ${U} to the end` })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The summary and the gist: after a colon, the word; the next step: inside a sentence, the site.
  await drawn(ui, /^The brief is here: link$/)
  await drawn(ui, /^Next: read example.com ↗ to the end$/)
  await drawn(ui, /^ready: link$/)
  // A row that is a button holds no link: your decision in the head's list and the request at the top name the site.
  await ui.press({ key: 'hs:k:decu' })
  const labels = (await ui.findAll({ type: 'Button' })).map(x => String(x.props.label))
  expect(labels).toContain('have a look at example.com')
  expect(labels).toContain('the format as in example.com')
  await drawn(ui, /^have a look at example.com$/)
  await drawn(ui, /^09:0\d the format as in example.com · Brief$/)
  // The decision on its card is no button: a link there.
  await ui.press({ key: 'open:s:k:a' })
  await drawn(ui, /^09:0\d the format as in example.com ↗$/)
  await drawn(ui, /^ready: link$/)
  const links = (await ui.findAll({ type: 'Link' })).map(x => x.props.label)
  expect(links.every(x => x === 'link' || x === 'example.com ↗')).toBe(true)
  expect(links.length).toBeGreaterThanOrEqual(4)
  expect(await ui.find({ type: 'Text', text: /https:/ })).toBeUndefined()
  for (const x of await ui.findAll({ type: 'Button' })) expect(String(x.props.label ?? '')).not.toContain('https:')
  await ui.unmount()
})

test('the rest of what the agent writes outside a button shows its addresses as links: why, the options and why they lost, a round and what was fixed, a state, the log', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  const U = 'https://example.com/brief'
  await call({ op: 'plan', task: 'k', title: 'Links', stages: [{ id: 'a', name: 'Brief' }, { id: 'r', name: 'Review', cycle: true }, { id: 'b', name: 'Prototype' }, { id: 'c', name: 'Copy' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({
    op: 'note',
    kind: 'decision',
    text: `a table as ${U}`,
    why: `as in ${U}`,
    rejected: `a list reads worse: ${U}`,
    by: 'agent',
    options: [{ label: 'table', description: `like ${U}`, chosen: true }, { label: 'list', description: `as in ${U}` }],
  })
  await call({ op: 'stage', id: 'a', status: 'done', text: 'ready' })
  await call({ op: 'stage', id: 'r', status: 'run' })
  await call({ op: 'round', id: 'r', verdict: 'REVISE', issues: 1, text: `see ${U}`, checked: `the brief at ${U}`, fixed: `as ${U} asks` })
  await call({ op: 'stage', id: 'r', status: 'done', text: 'reviewed' })
  await call({ op: 'stage', id: 'b', status: 'skipped', text: `not needed, see ${U}` })
  await call({ op: 'stage', id: 'c', status: 'done', text: `copy: ${U}` })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:k:a' })
  await ui.press({ key: 'opt:d:k:a:D1' })
  await ui.press({ key: 'open:s:k:r' })
  await ui.press({ key: 'open:s:k:b' })
  await ui.press({ key: 'feed:k' })
  await drawn(ui, /^09:0\d a table as example.com ↗ · why: as in example.com ↗$/)
  await drawn(ui, /^✓ table — like example.com ↗$/)
  await drawn(ui, /^· list — as in example.com ↗$/)
  await drawn(ui, /^rejected because: a list reads worse: link$/)
  await drawn(ui, /^Round 1 · REVISE · 1 major issue · see example.com ↗$/)
  // Under the round, only what was fixed: what was checked is the review's own business.
  await drawn(ui, /^fixed: as example.com ↗ asks$/)
  expect(await ui.find({ type: 'Text', text: /checked: / })).toBeUndefined()
  await drawn(ui, /^skipped: not needed, see example.com ↗$/)
  // The event log: each line's addresses too.
  await drawn(ui, /^\d+ min ago · decision: a table as example.com ↗$/)
  expect(await ui.find({ type: 'Text', text: /https:/ })).toBeUndefined()
  await ui.unmount()
})

test('a text cut short for the log is never cut inside a web address: the address goes whole or not at all, the quotes stay', EN, async ($, on) => {
  setLang('en')
  const U = 'https://editor.example.com/?file=spend%2Fprototype-with-tiers-and-cart-bar-v2.jsx'
  // An address counts as long as the pane draws it: its site and «↗».
  expect(shortLine(`check the mockup ${U}`, 80)).toBe(`check the mockup ${U}`)
  expect(shortLine(`see the notes of the last review, then open the mockup ${U} today`, 60)).toBe('see the notes of the last review, then open the mockup…')
  expect(shortLine(`a long line of words that runs past the end of the cut before the mockup ${U}`, 60)).toBe(
    'a long line of words that runs past the end of the cut befo…',
  )
  expect(shortLine('a short one', 60)).toBe('a short one')
  // Quotes, brackets and an ellipsis of any language end an address.
  for (const [before, after] of [['“', '”'], ['«', '»'], ['„', '“'], ['「', '」'], ['『', '』'], ['‘', '’'], ['（', '）'], ['', '…'], ['', '，then'], ['', '。']]) {
    expect(`${before}${U}${after}`.split(WEB_ADDRESS)[1]).toBe(U)
  }
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'g', title: 'Links in the log', stages: [{ id: 'a', name: 'Prototype' }, { id: 'b', name: 'Spec' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'note', kind: 'need', text: `check the mockup ${U}` })
  await call({ op: 'stage', id: 'a', status: 'done', text: 'mockup ready' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'feed:g' })
  // The log's entry, longer than its cut, keeps the address whole: the link opens it, the closing quote follows.
  await drawn(ui, /^just now · question closed with its stage, no answer recorded: “check the mockup editor\.example\.com ↗”$/)
  expect((await ui.findAll({ type: 'Link' })).map(x => x.props.href).every(x => x === U)).toBe(true)
  await ui.unmount()
})

// ── Decisions in the pane; rows that take you elsewhere ──────────────────────

test('decisions: the time of record, one dot per author on the card, the card grouped by who decided, the head a list for each', EN, async ($, on) => {
  const { call, clock, sent } = await startPane($, on, DAY(14, 0))
  await call({ op: 'plan', task: 'g', title: 'Guide', stages: [{ id: 'a', name: 'Research' }, { id: 'b', name: 'Draft' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  // Refused without an author: nothing is drawn for it.
  const refused = await call({ op: 'note', kind: 'decision', text: 'no author here' })
  expect(JSON.stringify(refused)).toContain('A decision needs by: user or agent.')
  const told = await call({ op: 'note', kind: 'decision', text: 'a short guide', why: 'people skim', by: 'user' })
  expect(JSON.stringify(told)).toContain('Decision D1 recorded.')
  await call({ op: 'note', kind: 'decision', text: 'three sections', by: 'agent' })
  await call({ op: 'note', kind: 'decision', text: 'English first', by: 'agent' })

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    // The head has a list for each author, named by who decided.
    expect((await ui.find({ key: 'hs:g:decu' }))?.props.label).toBe('Your decisions · 1 ▸')
    expect((await ui.find({ key: 'hs:g:deca' }))?.props.label).toBe('The agent’s decisions · 2 ▸')
    expect(await ui.find({ key: 'hs:g:decn' })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /no author here/ })).toBeUndefined()
    // One sign per author, whatever the count: yours, then the agent's for both of its decisions; the alt counts them.
    if (surface === 'terminal') {
      await drawn(ui, /^●○$/)
      expect(await ui.find({ type: 'Text', text: /^●○○$/ })).toBeUndefined()
    } else {
      const dots = (await ui.findAll({ type: 'Svg' })).find(x => x.props.alt === 'Decisions: you — 1 · agent — 2')
      expect(String(dots?.props.source ?? '').match(/<circle/g)?.length).toBe(2)
      expect(dots?.props.width).toBe(2 * 9)
      expect(dots?.props.isInteractive).toBeUndefined()
    }
    expect(await ui.find({ type: 'Text', text: /^\+\d/ })).toBeUndefined()
    await ui.unmount()
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The stage's card: the decisions grouped by author as the head's lists are, yours first, then the agent's newest
  // first; each row its time of record and its text, the heading says whose. No «DECISIONS» heading.
  await ui.press({ key: 'open:s:g:a' })
  expect(await linesFrom(ui, /^YOU DECIDED · 1$/, 5)).toEqual([
    'YOU DECIDED · 1',
    '14:04 a short guide · why: people skim',
    'THE AGENT DECIDED ON ITS OWN · 2',
    '14:06 English first',
    '14:05 three sections',
  ])
  expect(await ui.find({ type: 'Text', text: /^DECISIONS$|^NO AUTHOR|^REPLACED DECISIONS|You decided: |The agent decided: / })).toBeUndefined()
  // «?» on a decision tells the agent when it was recorded; the question is quoted.
  // A decision's row is named by its ref.
  await ui.press({ key: 'q:d:g:a:D1' })
  await ui.input({ key: 'ex:d:g:a:D1', text: 'who said so?', submit: true } as never)
  expect(sent[0]).toContain('“a short guide · why: people skim (recorded on the map at 14:04)”, question: “who said so?”.')
  expect(sent[0]).toContain('d:g:a:D1')

  // The head's lists: yours in one, the agent's own in the other, newest first, with no heading inside; nothing is
  // new while you have not been away.
  const inHead = async () => (await ui.findAll({ type: 'Text', text: /^14:\d\d .* · (Research|Draft)/ })).map(x => x.text).join(' | ')
  await ui.press({ key: 'hs:g:decu' })
  expect(await inHead()).toBe('14:04 a short guide · Research · why: people skim')
  await ui.press({ key: 'hs:g:deca' })
  expect(await inHead()).toBe('14:06 English first · Research | 14:05 three sections · Research')
  expect(await ui.find({ type: 'Text', text: /NEW|new|✦|NO AUTHOR|ALL DECISIONS/ })).toBeUndefined()

  // You write, then are away half an hour: the agent's decisions since then are new, its older ones fold; yours never are new.
  await ui.press({ key: 'hs:g:deca~1' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'b', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'plain words', by: 'agent' })
  // The toggle counts the new ones, and each new row has its ✦, as a changed stage has.
  expect((await ui.find({ key: 'hs:g:deca~2' }))?.props.label).toBe('The agent’s decisions · 3 · 1 new ▸')
  expect((await ui.find({ key: 'hs:g:decu~1' }))?.props.label).toBe('Your decisions · 1 ▸')
  await ui.press({ key: 'hs:g:deca~2' })
  await drawn(ui, /^14:38 plain words · Draft$/)
  expect((await ui.find({ key: 'dlog:d:g:b:D4' }))?.text).toContain('✦')
  expect(await ui.find({ type: 'Text', text: /^14:06 English first · Research$/ })).toBeUndefined()
  // «N earlier» lengthens the list: its arrow points down, then up under «Collapse»; the new one keeps its ✦, the older ones have none.
  expect((await ui.find({ key: 'jr:g' }))?.props.label).toBe('2 earlier ▾')
  await ui.press({ key: 'jr:g' })
  await drawn(ui, /^14:06 English first · Research$/)
  expect((await ui.find({ key: 'dlog:d:g:b:D4' }))?.text).toContain('✦')
  expect((await ui.find({ key: 'dlog:d:g:a:D3' }))?.text).not.toContain('✦')
  expect((await ui.find({ key: 'jr:g~1' }))?.props.label).toBe('Collapse ▴')
  // Yours: none new, none folded.
  await ui.press({ key: 'hs:g:decu~1' })
  expect(await inHead()).toBe('14:04 a short guide · Research · why: people skim')
  expect((await ui.find({ key: 'dlog:d:g:a:D1' }))?.text).not.toContain('✦')
  expect(await ui.find({ key: 'jr:g' })).toBeUndefined()
  await ui.unmount()
})

test('decisions stored with no author or time show as such; the log opens from «while you were away»', EN, async ($, on) => {
  const { call, files, clock } = await startPane($, on, DAY(9, 0))
  files.set(
    'C:/r/old/progress.json',
    JSON.stringify({
      v: 1,
      kind: 'process-map',
      id: 'old',
      title: 'Old task',
      updatedAt: DAY(8, 0),
      lastMarkAt: DAY(8, 0),
      stages: [
        { id: 'x', name: 'X', status: 'done', agents: [], items: [{ kind: 'decision', text: 'we go with this', at: 0 }] },
        { id: 'y', name: 'Y', status: 'run', agents: [], items: [] },
      ],
    }),
  )
  await call({ op: 'plan', file: 'C:/r/old/README.md' })
  await $.prompt.submit({ text: 'I am here' } as never)
  await clock.advance(20 * 60_000)
  await call({ op: 'note', id: 'y', kind: 'decision', text: 'keep the old layout', by: 'user' })
  await call({ op: 'note', id: 'y', kind: 'decision', text: 'cache for an hour', by: 'agent' })
  await call({ op: 'note', id: 'y', kind: 'decision', text: 'retry twice', by: 'agent' })
  await call({ op: 'stage', id: 'y', status: 'done', text: 'built' })

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ key: 'hs:old:decu' }))?.props.label).toBe('Your decisions · 1 ▸')
    expect((await ui.find({ key: 'hs:old:deca' }))?.props.label).toBe('The agent’s decisions · 2 · 2 new ▸')
    expect((await ui.find({ key: 'hs:old:decn' }))?.props.label).toBe('Decisions with no author · 1 ▸')
    // Away: a line that sums it up, the decisions in it; the events behind a toggle.
    await drawn(ui, /^“Y” done$/)
    await drawn(ui, /^Decisions: you — 1 · agent — 2 ▸$/)
    expect(await ui.find({ type: 'Text', text: /^• / })).toBeUndefined()
    // The line says all there is: «“Y” done» once, no toggle of events that would repeat it.
    expect(await ui.find({ key: 'awayev:old' })).toBeUndefined()
    await ui.unmount()
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // «while you were away» unfolds the decisions made meanwhile: not the old one with no author.
  await ui.press({ key: 'awaydec:old' })
  expect((await ui.findAll({ type: 'Button' })).filter(x => String(x.props.key).startsWith('awayd:')).map(x => x.text)).toEqual([
    expect.stringMatching(/^○\s*retry twice\s*→$/),
    expect.stringMatching(/^○\s*cache for an hour\s*→$/),
    expect.stringMatching(/^●\s*keep the old layout\s*→$/),
  ])
  // A list of its own, with no time of record.
  await ui.press({ key: 'hs:old:decn' })
  await drawn(ui, /^we go with this · X$/)
  expect(await ui.find({ type: 'Text', text: /keep the old layout · Y|retry twice · Y/ })).toBeUndefined()
  // On the card: under «NO AUTHOR · 1», no time of record and no label of its own.
  await ui.press({ key: 'open:s:old:x' })
  expect((await ui.findAll({ type: 'Text', text: /^NO AUTHOR · 1$/ })).length).toBe(1)
  await drawn(ui, /^we go with this$/)
  expect(await ui.find({ type: 'Text', text: /^No author: / })).toBeUndefined()
  // The refs go into progress.json with the rest of the task: the old decision with none is D1.
  await call({ op: 'note', id: 'y', kind: 'status', text: 'saved' })
  const saved = JSON.parse(files.get('C:/r/old/progress.json') ?? '{}')
  expect(saved.journalSeenAt).toBeUndefined()
  expect(saved.stages[0].items[0].ref).toBe('D1')
  expect(saved.stages[1].items.map((it: CardItem) => it.ref ?? it.id).join()).toBe('D2,D3,D4,n1')
  await ui.unmount()
})

test('the head’s lists of decisions: one author’s replaced ones stay in that author’s list; another section folds the agent’s list back', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'm', title: 'Mix', stages: [{ id: 'a', name: 'A' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'an hour', by: 'agent' })
  await call({ op: 'note', kind: 'decision', text: 'old one', by: 'agent' })
  await call({ op: 'note', kind: 'decision', text: 'older one', by: 'agent' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'note', kind: 'decision', text: 'a fresh one', by: 'agent' })
  // Your decision replaces the agent's first: it counts in your list, the replaced one in the agent's.
  await call({ op: 'note', kind: 'decision', text: 'a day', by: 'user', replaces: 'D1' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ key: 'hs:m:decu' }))?.props.label).toBe('Your decisions · 1 ▸')
  expect((await ui.find({ key: 'hs:m:deca' }))?.props.label).toBe('The agent’s decisions · 3 · 1 new ▸')
  await ui.press({ key: 'hs:m:decu' })
  expect(await ui.find({ key: 'jrx:m:user' })).toBeUndefined()
  await ui.press({ key: 'hs:m:deca' })
  expect((await ui.find({ key: 'jrx:m:agent' }))?.props.label).toBe('Replaced decisions · 1 ▸')
  // Unfolded inside the agent's list, then another section and back: the list is folded again.
  expect((await ui.find({ key: 'jr:m' }))?.props.label).toBe('2 earlier ▾')
  await ui.press({ key: 'jr:m' })
  await ui.press({ key: 'jrx:m:agent' })
  expect((await ui.find({ key: 'jr:m~1' }))?.props.label).toBe('Collapse ▴')
  await ui.press({ key: 'hs:m:decu~1' })
  await ui.press({ key: 'hs:m:deca~1' })
  expect((await ui.find({ key: 'jr:m~1' }))?.props.label).toBe('2 earlier ▾')
  expect((await ui.find({ key: 'jrx:m:agent~1' }))?.props.label).toBe('Replaced decisions · 1 ▸')
  // An author whose every decision was replaced keeps a toggle, counting the replaced ones.
  for (const ref of ['D2', 'D3', 'D4']) await call({ op: 'note', kind: 'decision', text: `yours for ${ref}`, by: 'user', replaces: ref })
  const agents = (await ui.findAll({ type: 'Button' })).find(x => String(x.props.key ?? '').startsWith('hs:m:deca'))
  expect(agents?.props.label).toMatch(/^The agent’s decisions · replaced — 4 [▸▾]$/)
  await ui.unmount()
})

test('replaced and challenged decisions: the log keeps those in force, the card keeps the old one in its place, dimmed, «while you were away» says what changed', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'c', title: 'Cache', stages: [{ id: 'a', name: 'Design' }, { id: 'r', name: 'Review', cycle: true }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'cache for an hour', by: 'agent' })
  await call({ op: 'note', kind: 'decision', text: 'retry twice', by: 'agent' })
  await call({ op: 'note', kind: 'decision', text: 'keep the old layout', by: 'user' })
  await $.prompt.submit({ text: 'I am here' } as never)
  await clock.advance(20 * 60_000)
  await call({ op: 'stage', id: 'r', status: 'run' })
  const told = await call({
    op: 'round',
    id: 'r',
    verdict: 'REVISE',
    issues: 2,
    text: 'two gaps',
    checked: 'the cache design',
    who: 'two reviewers',
    fixed: 'both gaps closed',
    disputes: ['D1', 'D2'],
  })
  expect(JSON.stringify(told)).toContain('Challenged: D1, D2')
  await call({
    op: 'note',
    id: 'a',
    kind: 'decision',
    text: 'cache for a day',
    why: 'the data changes daily',
    by: 'agent',
    replaces: 'D1',
    options: [{ label: 'an hour' }, { label: 'a day', description: 'the data changes daily', chosen: true }],
  })
  const refused = await call({ op: 'note', kind: 'decision', text: 'x', by: 'agent', replaces: 'D9' })
  expect(JSON.stringify(refused)).toContain('no decision D9 to replace')

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    // Each toggle counts the decisions in force, the agent's the new and the challenged ones too; away: the decisions,
    // the replaced one and the one still challenged, in the line that sums it up.
    expect((await ui.find({ key: 'hs:c:decu' }))?.props.label).toBe('Your decisions · 1 ▸')
    expect((await ui.find({ key: 'hs:c:deca' }))?.props.label).toBe('The agent’s decisions · 2 · 1 new · challenged — 1 ▸')
    await drawn(ui, /^Decisions: agent — 1 · replaced — 1 · challenged — 1 ▸$/)
    expect(await ui.find({ type: 'Text', text: /instead of: “cache for an hour”$/ })).toBeUndefined()
    // The card's signs, one per author, yours first though the agent decided first: the replaced one counts for none;
    // the agent's sign wears the orange ring, as one of its decisions is challenged and not settled.
    if (surface === 'terminal') {
      const signs = (await ui.find({ type: 'Text', text: /^●○$/ })) as Drawn | undefined
      expect(((signs?.children ?? []) as Drawn[]).flat().map(x => x.props?.color === ORANGE)).toEqual([false, true])
    } else {
      const dots = (await ui.findAll({ type: 'Svg' })).find(x => x.props.alt === 'Decisions: you — 1 · agent — 2')
      const source = String(dots?.props.source ?? '')
      // Two signs and the ring.
      expect(source.match(/<circle/g)?.length).toBe(3)
      expect(source.match(/#E8833A/g)?.length).toBe(1)
      expect(source.indexOf('cx="4.5" cy="5" r="3.6"')).toBeGreaterThan(-1)
    }
    await ui.unmount()
  }

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The decisions part unfolds what it counts: what replaced what, and the one still challenged though decided before
  // you left.
  await ui.press({ key: 'awaydec:c' })
  await drawn(ui, /^“cache for a day” · instead of: “cache for an hour”$/)
  expect((await ui.find({ key: 'awayd:d:c:a:D2' }))?.text).toMatch(/^○\s*retry twice\s*→$/)
  // The agent's list in the head: those in force, the replaced ones behind a toggle of their own.
  await ui.press({ key: 'hs:c:deca' })
  await ui.press({ key: 'jrx:c:agent' })
  await drawn(ui, /^09:28 cache for a day · Design · why: the data changes daily · instead of: “cache for an hour”$/)
  // Challenged before you left, not new, and still in sight: a challenge is never folded away; newest first.
  await drawn(ui, /^09:04 retry twice · Design · challenged in review$/)
  expect((await ui.findAll({ type: 'Text', text: /^09:\d\d .* · Design · / })).map(x => x.text.slice(0, 5))).toEqual(['09:28', '09:04', '09:03'])
  // Beside an older row, the new one has its ✦.
  expect((await ui.find({ key: 'dlog:d:c:a:D4' }))?.text).toContain('✦')
  await drawn(ui, /^09:03 cache for an hour · Design · replaced at 09:28 by “cache for a day”$/)
  expect((await ui.find({ key: 'jrx:c:agent~1' }))?.props.label).toBe('Replaced decisions · 1 ▾')
  await ui.press({ key: 'jrx:c:agent~1' })
  expect(await ui.find({ type: 'Text', text: /cache for an hour · Design/ })).toBeUndefined()
  expect((await ui.find({ key: 'jrx:c:agent~2' }))?.props.label).toBe('Replaced decisions · 1 ▸')
  // The stage's card: yours, then the agent's, newest first, the challenged and the replaced one in their place, the
  // replaced one dimmed with the same mark; the new one has its ✦ and the heading counts it; options of the new one.
  await ui.press({ key: 'open:s:c:a' })
  expect(await linesFrom(ui, /^YOU DECIDED · 1$/, 7)).toEqual([
    'YOU DECIDED · 1',
    '09:05 keep the old layout',
    'THE AGENT DECIDED ON ITS OWN · 3 · 1 NEW',
    '✦',
    '09:28 cache for a day · why: the data changes daily · instead of: “cache for an hour”',
    '09:04 retry twice · challenged in review',
    '09:03 cache for an hour · replaced at 09:28 by “cache for a day”',
  ])
  expect(await ui.find({ type: 'Text', text: /^REPLACED DECISIONS/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^09:03 cache for an hour · replaced at/ }))?.props.dimColor).toBe(true)
  expect(await ui.find({ type: 'Text', text: /^DECISIONS$/ })).toBeUndefined()
  expect((await ui.find({ key: 'opt:d:c:a:D4' }))?.props.label).toBe('Options · 2 ▸')
  await ui.press({ key: 'opt:d:c:a:D4' })
  await drawn(ui, /^✓ a day — the data changes daily$/)
  await drawn(ui, /^· an hour$/)
  // Under its round, what was fixed; not what was checked or who checked it.
  await ui.press({ key: 'open:s:c:r' })
  await drawn(ui, /^Round 1 · REVISE · 2 major issues · two gaps$/)
  await drawn(ui, /^fixed: both gaps closed$/)
  expect(await ui.find({ type: 'Text', text: /the cache design|two reviewers/ })).toBeUndefined()
  // A row of «while you were away» takes you to the new decision on its card and marks it there.
  await ui.press({ key: 'away-chg:D1' })
  expect(await ui.find({ key: 'at:d:c:a:D4' })).toBeDefined()
  await ui.unmount()
})

test('a card in order: the agent’s line, rounds, status, what is needed from you, decisions by author, answers last', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'o', title: 'Order', stages: [{ id: 'a', name: 'Draft', cycle: true }, { id: 'b', name: 'Next' }] })
  await call({ op: 'stage', id: 'a', status: 'run', text: 'drafting the brief' })
  await call({ op: 'note', kind: 'answer', text: 'the answer you asked for' })
  await call({ op: 'note', kind: 'decision', text: 'agent pick', by: 'agent' })
  await call({ op: 'round', id: 'a', verdict: 'REVISE', issues: 1 })
  await call({ op: 'note', kind: 'decision', text: 'your pick', by: 'user' })
  await call({ op: 'note', kind: 'status', text: 'waiting on the data' })
  await call({ op: 'note', kind: 'need', text: 'the sheet name' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:o:a' })
  const lines = await linesOf(ui)
  const order = ['drafting the brief', 'ROUNDS', 'STATUS AND PROBLEMS', 'NEEDED FROM YOU', 'YOU DECIDED · 1', 'THE AGENT DECIDED ON ITS OWN · 1', 'ANSWERS TO YOUR QUESTIONS']
  // The head may name a heading too: the card is the last to.
  const at = order.map(x => lines.lastIndexOf(x))
  expect(at.every(i => i >= 0)).toBe(true)
  expect([...at].sort((x, y) => x - y)).toEqual(at)
  await ui.unmount()
})

test('a log 0.7 wrote: a failed subagent’s entry goes, a return and a stage off the plan turn grey (by the stage’s moves, at a start, a wait or an end), a missed stage stays orange, «⏸» is a wait', () => {
  setLang('en')
  const old07 = normalizeTask({
    id: 'v',
    title: 'Old',
    updatedAt: 10,
    stages: [
      {
        id: 'research',
        name: 'Research',
        status: 'done',
        agents: [
          { key: 'ag1', label: 'Scan', status: 'failed', startedAt: 2, endedAt: 3, result: 'API error' },
          // Its turn ended before its report: the entry is later than its end.
          { key: 'ag2', label: 'Check links', status: 'failed', startedAt: 2, endedAt: 3.2 },
        ],
        at: 4,
        startedAt: 1,
        endedAt: 4,
        note: 'ok',
      },
      { id: 'brief', name: 'Brief', status: 'done', agents: [], at: 8, startedAt: 5, endedAt: 8, note: 'v2', isReturn: true },
      { id: 'proto', name: 'Prototype', status: 'done', agents: [], isOffPlan: true, at: 9, startedAt: 9, endedAt: 9, note: 'p' },
      { id: 'spec', name: 'Spec', status: 'missed', agents: [] },
      { id: 'signoff', name: 'Sign-off', status: 'wait', agents: [], at: 10, startedAt: 10, note: 'sign' },
      // Off the plan, set done at once, and taken into the plan since: no flag left.
      { id: 'hotfix', name: 'Hotfix', status: 'done', agents: [], at: 11, startedAt: 11, endedAt: 11, note: 'h' },
      // Gone back to, as a wait.
      { id: 'copy', name: 'Copy', status: 'wait', agents: [], at: 13, startedAt: 12, isReturn: true, note: 'c' },
    ],
    feed: [
      { at: 1, text: '▶ “Research”', stage: 'research' },
      { at: 3, text: 'agent failed: Scan', isWarn: true, stage: 'research' },
      { at: 3.5, text: 'agent failed: Check links', isWarn: true, stage: 'research' },
      { at: 4, text: '✓ “Research” done', stage: 'research' },
      { at: 5, text: '▶ “Brief”', stage: 'brief' },
      { at: 6, text: '✓ “Brief” done', stage: 'brief' },
      { at: 7, text: 'back to “Brief”', isWarn: true, stage: 'brief' },
      { at: 7, text: '▶ “Brief”', stage: 'brief' },
      { at: 8, text: '✓ “Brief” done', stage: 'brief' },
      { at: 9, text: '“Prototype” — off-plan', isWarn: true, stage: 'proto' },
      { at: 9, text: '“Spec” missed: never marked', isWarn: true, stage: 'spec' },
      { at: 9, text: '▶ “Prototype”', stage: 'proto' },
      { at: 10, text: '⏸ “Sign-off” is waiting for you', stage: 'signoff' },
      { at: 11, text: '“Hotfix” — off-plan', isWarn: true, stage: 'hotfix' },
      { at: 11, text: '✓ “Hotfix” done', stage: 'hotfix' },
      { at: 12, text: '▶ “Copy”', stage: 'copy' },
      { at: 12.5, text: '✓ “Copy” done', stage: 'copy' },
      { at: 13, text: 'back to “Copy”', isWarn: true, stage: 'copy' },
      { at: 13, text: '⏸ “Copy” is waiting for you', stage: 'copy' },
    ],
  })
  expect(old07!.feed!.map(f => `${f.kind ?? '-'}${f.isWarn ? '!' : ''} ${f.text}`)).toEqual([
    'start ▶ “Research”',
    'done ✓ “Research” done',
    'start ▶ “Brief”',
    'done ✓ “Brief” done',
    'return back to “Brief”',
    'start ▶ “Brief”',
    'done ✓ “Brief” done',
    'offPlan “Prototype” — off-plan',
    '-! “Spec” missed: never marked',
    'start ▶ “Prototype”',
    'wait ⏸ “Sign-off” is waiting for you',
    'offPlan “Hotfix” — off-plan',
    'done ✓ “Hotfix” done',
    'start ▶ “Copy”',
    'done ✓ “Copy” done',
    'return back to “Copy”',
    'wait ⏸ “Copy” is waiting for you',
  ])
  // Read back as written: nothing changes again.
  expect(normalizeTask(JSON.parse(JSON.stringify(old07)))).toEqual(old07)
})

test('a stage marked run while it runs moves nowhere; a stage that moves or a round asks for next; a round with what was fixed waits for no fixes; a loop gone back to counts from the return; a copy keeps when next was written; a short gist or reason opens no card', () => {
  setLang('en')
  // Marked run again while it runs (as before a subagent): one start in the log, and no ask for next.
  const { b, last } = steps([
    { op: 'plan', task: 'n', title: 'N', next: 'scan the competitors', stages: [{ id: 'a', name: 'Research' }, { id: 'r', name: 'Review', cycle: true }] },
    { op: 'stage', id: 'a', status: 'run' },
    { op: 'stage', id: 'a', status: 'run' },
  ])
  expect(b.tasks[0]!.feed!.filter(f => f.kind === 'start' && f.stage === 'a').length).toBe(1)
  expect(last.reply).not.toContain('Your next')
  // A round with no next, after a next written before it: the reply asks for the step the agent takes now.
  const r = ok(b, { op: 'stage', id: 'r', status: 'run', next: 'wait for the reviewers' }, DAY(9, 5))
  expect(r.reply).not.toContain('Your next')
  const round = ok(r.board, { op: 'round', id: 'r', verdict: 'REVISE', issues: 2 }, DAY(9, 6))
  expect(round.reply).toContain('Your next «wait for the reviewers» (09:05) was written before this round, so the panel no longer shows it')
  const loop = (x: Board) => x.tasks[0]!.stages.find(s => s.id === 'r')!
  expect(cycleCaption(loop(round.board), false)).toContain('fixes pending')
  // The round says what was fixed: no «fixes pending» beside it.
  const fixed = ok(round.board, { op: 'round', id: 'r', verdict: 'REVISE', issues: 1, fixed: 'both gaps closed', next: 'run round 3' }, DAY(9, 8))
  expect(fixed.reply).not.toContain('Your next')
  expect(cycleCaption(loop(fixed.board), false)).not.toContain('fixes pending')
  // A loop closed and gone back to counts from the return, as any stage does.
  const done = ok(fixed.board, { op: 'stage', id: 'r', status: 'done', text: 'two rounds' }, DAY(9, 10))
  const back = ok(done.board, { op: 'stage', id: 'r', status: 'run', next: 'round 3' }, DAY(10, 0))
  expect(timesText(loop(back.board), DAY(10, 4))).toBe('since 10:00')
  // A task joined with its saved copy takes the copy's next with the time it was written.
  const saved = back.board.tasks[0]!
  const cur = JSON.parse(JSON.stringify(saved)) as Task
  delete cur.next
  delete cur.nextAt
  const { task: m } = mergeTasks(cur, saved)
  expect([m.next, m.nextAt]).toEqual(['round 3', DAY(10, 0)])
  // A finished stage whose row shows its gist or reason whole opens no card; a longer gist does.
  const d = steps([
    { op: 'plan', task: 'd', title: 'D', stages: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }, { id: 'e', name: 'E' }] },
    { op: 'stage', id: 'a', status: 'done', text: 'links intact' },
    { op: 'stage', id: 'b', status: 'skipped', text: 'no screenshots needed' },
    { op: 'stage', id: 'c', status: 'done', text: 'a gist longer than one row of the pane can show' },
    { op: 'stage', id: 'e', status: 'run' },
  ]).b.tasks[0]!
  expect(d.stages.map(s => `${s.id}:${hasDetails(d, s)}`).join()).toBe('a:false,b:false,c:true,e:false')
})

test('the log folds only what is older than its oldest new or challenged decision; a card marks ✦ each new one, as the log does; a request answered opens no card', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'j', title: 'J', stages: [{ id: 'a', name: 'A' }, { id: 'r', name: 'R', cycle: true }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  for (const text of ['one', 'two', 'three']) await call({ op: 'note', kind: 'decision', text, by: 'agent' })
  await call({ op: 'round', id: 'r', verdict: 'REVISE', disputes: ['D2'] })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'b', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'five', by: 'agent' })
  await call({ op: 'note', kind: 'decision', text: 'six', by: 'agent', replaces: 'D4' })
  await call({ op: 'stage', id: 'c', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'the sheet name' })
  await call({ op: 'note', kind: 'need_done', id: 'n1' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The agent's list: «six» new, then «three» and «two», challenged, in their order; only «one», older than both, is folded.
  await ui.press({ key: 'hs:j:deca' })
  for (const ref of ['D5', 'D3', 'D2']) expect(await ui.find({ key: `dlog:d:j:a:${ref}` }) ?? (await ui.find({ key: `dlog:d:j:b:${ref}` }))).toBeDefined()
  expect(await ui.find({ key: 'dlog:d:j:a:D1' })).toBeUndefined()
  expect((await ui.find({ key: 'jr:j' }))?.props.label).toBe('1 earlier ▾')
  // A card whose rows are all from the absence: the heading counts the new one, which has its ✦ as in the log; the
  // one it replaced has none.
  expect((await ui.find({ key: 'dlog:d:j:b:D5' }))?.text).toContain('✦')
  await ui.press({ key: 'open:s:j:b' })
  const lines = await linesFrom(ui, /^THE AGENT DECIDED ON ITS OWN · 2 · 1 NEW$/, 4)
  expect(lines.slice(0, 2)).toEqual(['THE AGENT DECIDED ON ITS OWN · 2 · 1 NEW', '✦'])
  expect(lines[2]).toMatch(/ six · instead of: “five”$/)
  expect(lines[3]).not.toBe('✦')
  // A stage whose only request was answered has nothing to open.
  expect(await ui.find({ key: 'open:s:j:c' })).toBeUndefined()
  await ui.unmount()
})

test('no decision ref (D1, D2…) anywhere in the pane, whatever is open', EN, async ($, on) => {
  const { call } = await stepAway($, on)
  // Requests closed with their stage, then answered by the agent naming a decision: yours, its own; one with none.
  await call({ op: 'note', id: 'r', kind: 'need', text: 'the sheet name' })
  await call({ op: 'note', id: 'r', kind: 'need', text: 'the date format' })
  await call({ op: 'stage', id: 'p', status: 'run' })
  await call({ op: 'note', kind: 'need_done', id: 'n1', ref: 'D1' })
  await call({ op: 'note', kind: 'need_done', id: 'n2', ref: 'D2' })
  await call({ op: 'note', kind: 'need_done', id: 'n3' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  for (const key of ['awayev:x', 'hs:x:deca', 'jrx:x:agent', 'open:s:x:a', 'open:s:x:r', 'feed:x', 'legend']) await ui.press({ key })
  const texts = await everyText(ui as never)
  expect(texts.filter(x => /\bD\d+\b/.test(x))).toEqual([])
  expect(texts).toContain(' · instead of: “cache for an hour”')
  expect(texts).toContain(' · replaced at 09:40 by “cache for a day”')
  const answered = texts.filter(x => x.includes('answer to the question recorded') || x.includes('question marked as answered'))
  expect(answered.some(x => x.endsWith('answer to the question recorded: “pick the file name” — you decided: “CSV first”'))).toBe(true)
  expect(answered.some(x => x.endsWith('answer to the question recorded: “the sheet name” — the agent decided on its own: “one file per export”'))).toBe(true)
  expect(answered.some(x => x.endsWith('question marked as answered: “the date format”'))).toBe(true)
  await ui.unmount()
})

test('orange only on a challenge not settled, never on a decision that replaced another', EN, async ($, on) => {
  await stepAway($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The toggle of the agent's decisions says how many a review challenged, in orange, before the list is opened;
  // «while you were away» says it in the same words and color.
  expect((await ui.find({ key: 'hs:x:deca' }))?.props.label).toBe('The agent’s decisions · 2 · 2 new · challenged — 1 ▸')
  await ui.press({ key: 'hs:x:deca' })
  await ui.press({ key: 'open:s:x:a' })
  const orange = (await ui.findAll({ type: 'Text' })).filter(x => x.props.color === '#E8833A').map(x => (x as { text?: string }).text ?? '')
  expect([...new Set(orange)].sort()).toEqual([' · challenged in review', ' · challenged — 1', 'challenged — 1', '○'])
  const instead = await ui.find({ type: 'Text', text: /^ · instead of: “cache for an hour”$/ })
  expect({ dimColor: instead?.props.dimColor, color: instead?.props.color }).toEqual({ dimColor: true, color: undefined })
  // Among the dots: one orange ring, the challenged decision's.
  const dots = (await ui.findAll({ type: 'Svg' })).find(x => x.props.alt === 'Decisions: you — 1 · agent — 2')
  expect(String(dots?.props.source ?? '').match(/#E8833A/g)?.length).toBe(1)
  await ui.unmount()
})

test('a row of the decision log takes you to the decision on its stage’s card, and never folds the card', EN, async ($, on) => {
  await stepAway($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The card's replaced row, with no stage name, says it is open (the list's rows name their stage).
  await ui.press({ key: 'hs:x:deca' })
  expect(await ui.find({ type: 'Text', text: CARD_ROW })).toBeUndefined()
  await ui.press({ key: 'dlog:d:x:a:D2' })
  await drawn(ui, CARD_ROW)
  // The decision's own row is marked, with a Button of its own the pane can scroll to.
  const row = await ui.find({ key: 'at:d:x:a:D2' })
  expect(row?.text).toContain('one file per export')
  await ui.press({ key: 'dlog:d:x:a:D2~1' })
  await drawn(ui, CARD_ROW)
  // Only the card's own arrow folds it; any toggle lets the marked row go.
  await ui.press({ key: 'open:s:x:a' })
  expect(await ui.find({ type: 'Text', text: CARD_ROW })).toBeUndefined()
  expect(await ui.find({ key: 'at:d:x:a:D2' })).toBeUndefined()
  await ui.unmount()
})

test('a decision’s options and why the others lost are one block; your note shows beside the agent’s why', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({
    op: 'note',
    kind: 'decision',
    text: 'Base: Wiki',
    why: 'easy to edit',
    rejected: 'a PDF goes stale',
    options: [{ label: 'Wiki', chosen: true }, { label: 'PDF' }],
    by: 'agent',
  })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:f:brief' })
  await drawn(ui, /^09:03 Base: Wiki · why: easy to edit$/)
  expect(await ui.find({ type: 'Text', text: /rejected because/ })).toBeUndefined()
  await ui.press({ key: 'opt:d:f:brief:D1' })
  expect(await lineAfter(ui, /^✓ Wiki$/)).toBe('· PDF')
  expect(await lineAfter(ui, /^· PDF$/)).toBe('rejected because: a PDF goes stale')
  await ui.unmount()
})

test('a jump that unfolds something scrolls once more a moment later, onto the row drawn by then; one that unfolds nothing does not; a new press before then cancels it', EN, async ($, on) => {
  // The waits the pane asks for its second scroll (the clock's other waits are of other lengths), and those that ran
  // to their end: a wait cancelled never does.
  const rescrolls: number[] = []
  const ran: number[] = []
  on('clock.after', { ms: 150 }, async (_, e, next) => {
    rescrolls.push(e.ms)
    const r = await next(e)
    ran.push(e.ms)
    return r
  })
  const { clock } = await stepAway($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // Your decision in the head's list: its stage's card was closed, the jump opens it, and scrolls again once it is drawn.
  await ui.press({ key: 'hs:x:decu' })
  expect(rescrolls).toEqual([])
  await ui.press({ key: 'dlog:d:x:a:D1' })
  expect(rescrolls).toEqual([150])
  expect(await ui.find({ key: 'at:d:x:a:D1' })).toBeDefined()
  await clock.advance(1_000)
  expect(ran).toEqual([150])
  // Pressed again, the card is open already: one scroll is enough.
  await ui.press({ key: 'dlog:d:x:a:D1~1' })
  expect(rescrolls).toEqual([150])
  // The card folded, the jump unfolds it again; another press right after it cancels its second scroll, which would
  // take the window back to the old row.
  const keyOf = async (prefix: string) =>
    (await ui.findAll({ type: 'Button' })).map(x => String((x as { key?: string }).key ?? x.props.key ?? '')).find(k => k.startsWith(prefix))!
  await ui.press({ key: await keyOf('open:s:x:a') })
  await ui.press({ key: await keyOf('dlog:d:x:a:D1') })
  expect(rescrolls).toEqual([150, 150])
  await ui.press({ key: await keyOf('legend') })
  await clock.advance(1_000)
  expect(ran).toEqual([150])
  await ui.unmount()
})

test('a row that takes you elsewhere keeps its words off the edges of its hover background on the desktop, and its «?» stands in its middle', EN, async ($, on) => {
  await stepAway($, on)
  type Found = Drawn & { key?: string }
  const keyOf = (x: Found) => String(x.key ?? x.props?.key ?? '')
  const padOf = (x: Found | undefined) => ((x?.children ?? [])[0] as Drawn | undefined)?.props?.paddingX
  // The first look opens the list of your decisions and the events of «while you were away»; they stay open for the second.
  const look = async (surface: 'desktop' | 'terminal', isFirst: boolean) => {
    const ui = await $.ui.mount({ ...PANE, surface })
    if (isFirst) {
      await ui.press({ key: 'hs:x:decu' })
      await ui.press({ key: 'awaydec:x' })
    }
    const buttons = (await ui.findAll({ type: 'Button' })) as Found[]
    const pads = (prefix: string) => buttons.filter(x => keyOf(x).startsWith(prefix)).map(padOf)
    const out = {
      log: pads('dlog:'),
      changed: pads('away-chg:'),
      away: pads('awayd:'),
    }
    // The «?» of a decision row: the row centres its slot, as it does the sign and the arrow.
    const boxes = (await ui.findAll({ type: 'Box' })) as Found[]
    const holds = (box: Found, prefix: string) => {
      const inner = (box.children ?? [])[0] as Found | undefined
      const first = (inner?.children ?? [])[0] as Found | undefined
      return !!first && keyOf(first).startsWith(prefix)
    }
    const align = (prefix: string) => boxes.filter(x => holds(x, prefix)).map(x => x.props?.alignItems)
    const centred = align('dlog:')
    // The row the jump lands on, on its stage's card.
    if (isFirst) await ui.press({ key: 'dlog:d:x:a:D1' })
    const target = padOf((await ui.find({ key: 'at:d:x:a:D1' })) as Found | undefined)
    // The card's other rows, so the column does not shift at the target.
    // The card's other rows (no Button of their own): the smallest row of sign and words that holds each decision.
    const rows = ((await ui.findAll({ type: 'Box' })) as Found[]).filter(b => b.props?.flexDirection === 'row' && b.props?.gap === 0.8)
    const card = ['one file per export', 'cache for a day'].map(
      words =>
        rows
          .filter(b => JSON.stringify(b).includes(words))
          .sort((x, y) => JSON.stringify(x).length - JSON.stringify(y).length)[0]?.props?.paddingX,
    )
    await ui.unmount()
    return { ...out, centred, target, card }
  }
  const desk = await look('desktop', true)
  expect(desk.log.length).toBeGreaterThan(0)
  expect(desk.changed.length).toBeGreaterThan(0)
  expect(desk.away.length).toBeGreaterThan(0)
  for (const k of ['log', 'changed', 'away'] as const) expect(new Set(desk[k])).toEqual(new Set([0.6]))
  expect(desk.target).toBe(0.6)
  expect(desk.card).toEqual([0.6, 0.6])
  expect(new Set(desk.centred)).toEqual(new Set(['center']))
  const term = await look('terminal', false)
  for (const k of ['log', 'changed', 'away'] as const) expect(new Set(term[k])).toEqual(new Set([0]))
})

test('on a card, a decision’s options and «rejected because» stand under its words, and «N earlier ▾» of the statuses keeps the rows’ inset', EN, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'o', title: 'Options', stages: [{ id: 'a', name: 'Brief' }, { id: 'b', name: 'Spec' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Wiki', by: 'agent', why: 'easy to edit', options: [{ label: 'Wiki', chosen: true }, { label: 'PDF' }], rejected: 'a PDF goes stale' })
  await call({ op: 'note', kind: 'decision', text: 'One page', by: 'agent', rejected: 'two pages split the reader' })
  await call({ op: 'note', kind: 'status', text: 'reading the old docs' })
  await call({ op: 'note', kind: 'status', text: 'half the sources read' })
  type Found = Drawn & { key?: string }
  const keyOf = (x: Found | undefined) => String(x?.key ?? x?.props?.key ?? '')
  const look = async (surface: 'desktop' | 'terminal') => {
    const ui = await $.ui.mount({ ...PANE, surface })
    if (!(await ui.find({ key: 'opt:d:o:a:D1' }))) await ui.press({ key: 'open:s:o:a' })
    const boxes = (await ui.findAll({ type: 'Box' })) as Found[]
    const first = (b: Found) => (b.children ?? [])[0] as Found | undefined
    const options = boxes.find(b => keyOf(first(b)).startsWith('opt:'))?.props?.paddingLeft
    const rejected = boxes.find(b => first(b)?.type === 'Text' && JSON.stringify(first(b)).includes('rejected because: two pages'))?.props?.paddingLeft
    const earlier = ((await ui.findAll({ type: 'Button' })) as Found[]).find(x => keyOf(x).startsWith('st:o:a'))
    const pad = ((earlier?.children ?? [])[0] as Found | undefined)?.props?.paddingX
    await ui.unmount()
    return { options, rejected, earlier: pad }
  }
  // The decision's words start after its sign and the gap, inside the row's inset: 0.6 + 1.8.
  expect(await look('desktop')).toEqual({ options: 2.4, rejected: 2.4, earlier: 0.6 })
  expect(await look('terminal')).toEqual({ options: 2, rejected: 2, earlier: 0 })
})

test('rows that take you elsewhere end with «→» and never fold what they opened: your decisions in the head’s list, the decisions «while you were away» unfolds, a replaced one «instead of», another task with no count of deviations', EN, async ($, on) => {
  const { call } = await stepAway($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // Your decision in the head's list opens its stage's card at the decision; pressed again, it keeps the card open.
  await ui.press({ key: 'hs:x:decu' })
  const mine = await ui.find({ key: 'dlog:d:x:a:D1' })
  expect(mine?.text).toMatch(/^●\s*\d\d:\d\d CSV first · Brief\s*→$/)
  expect(await ui.find({ type: 'Text', text: CARD_ROW })).toBeUndefined()
  await ui.press({ key: 'dlog:d:x:a:D1' })
  await drawn(ui, CARD_ROW)
  expect(await ui.find({ key: 'at:d:x:a:D1' })).toBeDefined()
  await ui.press({ key: 'dlog:d:x:a:D1~1' })
  await drawn(ui, CARD_ROW)
  // The away line's decisions part unfolds them; a replaced one says the new one first, what it came instead of after
  // it. Pressed twice, a row keeps the card it opened.
  expect((await ui.find({ key: 'awaydec:x' }))?.props.label).toBe('Decisions: agent — 2 · replaced — 1 · challenged — 1 ▸')
  await ui.press({ key: 'awaydec:x' })
  expect((await ui.find({ key: 'awayd:d:x:a:D2' }))?.text).toMatch(/^○\s*one file per export\s*→$/)
  expect((await ui.find({ key: 'away-chg:D3' }))?.text).toMatch(/^○\s*“cache for a day” · instead of: “cache for an hour”\s*→$/)
  await ui.press({ key: 'awayd:d:x:a:D2' })
  await ui.press({ key: 'awayd:d:x:a:D2~1' })
  expect(await ui.find({ key: 'at:d:x:a:D2' })).toBeDefined()
  // Another task of the chat that left its plan: its title, then «→»; its deviations are not counted.
  await call({ op: 'plan', task: 'o', title: 'Other', stages: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'stage', id: 'c', status: 'run' })
  await call({ op: 'plan', task: 'x' })
  await ui.press({ key: 'others' })
  expect((await ui.find({ key: 'task:o' }))?.text).toMatch(/ Other →$/)
  expect((await ui.find({ key: 'task:o' }))?.text).not.toContain('deviation')
  await ui.unmount()
})

test('«→» rows open every fold on the way, mark the row they land on, and close nothing', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  const stages = [
    ...['A', 'B', 'C', 'D', 'E'].map(name => ({ id: name.toLowerCase(), name })),
    { id: 'w', name: 'Build' },
    ...[1, 2, 3, 4].map(k => ({ id: `w${k}`, name: `Part ${k}`, parent: 'w' })),
  ]
  await call({ op: 'plan', task: 'j', title: 'Jumps', stages })
  for (const id of ['a', 'b', 'c', 'd', 'e']) {
    await call({ op: 'stage', id, status: 'run' })
    if (id === 'b') await call({ op: 'note', kind: 'decision', text: 'keep it short', by: 'agent' })
    await call({ op: 'stage', id, status: 'done', text: `${id} is done` })
  }
  await call({ op: 'stage', id: 'w1', status: 'run' })
  await $.prompt.submit({ text: 'off for a while' } as never)
  await clock.advance(30 * 60_000)
  for (const id of ['w1', 'w2', 'w3']) await call({ op: 'stage', id, status: 'done' })
  await call({ op: 'stage', id: 'w4', status: 'run' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The done stages fold into one row, the done parts of «Build» into another.
  expect(await ui.find({ key: 'open:s:j:b' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^Part 1$/ })).toBeUndefined()

  // A decision of the agent's list on a stage inside the fold: the fold and the card open, the decision's own row is marked.
  await ui.press({ key: 'hs:j:deca' })
  await ui.press({ key: 'dlog:d:j:b:D1' })
  expect(await ui.find({ key: 'open:s:j:b' })).toBeDefined()
  // The card's own row, with its time and no stage after it as in the log.
  await drawn(ui, /^\d\d:\d\d keep it short$/)
  const row = await ui.find({ key: 'at:d:j:b:D1' })
  expect(row?.text).toContain('keep it short')
  expect(JSON.stringify(row)).toContain('#4C8DF624')
  // Pressed again: everything stays open.
  await ui.press({ key: 'dlog:d:j:b:D1~1' })
  expect(await ui.find({ key: 'at:d:j:b:D1' })).toBeDefined()
  await drawn(ui, /^\d\d:\d\d keep it short$/)

  // An event of «while you were away» on a part inside the fold of done parts, a row with nothing to open: the fold
  // opens and the row gets a Button of its own, for the pane to scroll to.
  await ui.press({ key: 'awayev:j' })
  const event = (await ui.findAll({ type: 'Button' })).find(x => /^chg:\d+:w1:/.test(String((x as { key?: string }).key)))
  expect(event?.text).toMatch(/^• ✓ “Part 1” done\s*→$/)
  await ui.press({ key: String((event as { key?: string }).key) })
  await drawn(ui, /^Part 1$/)
  expect(await ui.find({ key: 'at:s:j:w1' })).toBeDefined()
  expect(await ui.find({ key: 'open:s:j:w1' })).toBeUndefined()
  // The mark moved: one row is marked at a time.
  expect(await ui.find({ key: 'at:d:j:b:D1' })).toBeUndefined()
  // Any toggle lets the mark go; a press on the marked row too.
  await ui.press({ key: 'at:s:j:w1' })
  expect(await ui.find({ key: 'at:s:j:w1' })).toBeUndefined()
  await drawn(ui, /^Part 1$/)
  await ui.unmount()
})

// ── While you were away ──────────────────────────────────────────────────────

test('what «while you were away» says is worked out apart from drawing it: the facts, the parts in orange, the decisions, the events', () => {
  setLang('en')
  const { b } = steps([
    FEATURE,
    { op: 'stage', id: 'research', status: 'run' },
    { op: 'stage', id: 'research', status: 'done', text: 'sources' },
    { op: 'stage', id: 'brief', status: 'run' },
    { op: 'note', kind: 'need', text: 'pick the base' },
    { op: 'note', kind: 'decision', text: 'one table', by: 'agent' },
    { op: 'stage', id: 'brief', status: 'done', text: 'v1' },
    { op: 'stage', id: 'proto', status: 'run' },
  ])
  const tk = b.tasks[0]!
  const since = DAY(9, 1)
  const away = awayFacts(tk, since, (tk.feed ?? []).filter(f => f.at > since), false)
  expect(away.facts.map(f => f.text)).toEqual(['stages done: 2'])
  // A request closed with its stage and no answer recorded: in orange, apart from the stages, with the request it
  // takes you to.
  expect(away.warns.map(w => [w.text, w.needs?.map(x => `${x.stage.id}:${x.item.id}:${x.n}`)])).toEqual([['! 1 question closed with no answer recorded', ['brief:n1:0']]])
  expect(away.decisions).toEqual({ text: 'Decisions: agent — 1', plain: 'agent — 1', challenged: '' })
  expect(away.text).toBe('Stages done: 2 · ! 1 question closed with no answer recorded · Decisions: agent — 1')
  // The events, newest first: no request, no decision, no start while there is anything else. The entry of a request
  // still marked comes apart, first.
  expect(away.marked.map(f => f.text)).toEqual(['question closed with its stage, no answer recorded: “pick the base”'])
  expect(away.events.map(f => f.text)).toEqual(['✓ “Brief” done', '✓ “Research” done'])
  // Once its answer is recorded, it is one event among the others, in its place.
  const answered = ok(b, { op: 'note', kind: 'need_done', id: 'n1' }, DAY(9, 30)).board.tasks[0]!
  const after = awayFacts(answered, since, (answered.feed ?? []).filter(f => f.at > since), false)
  expect([after.marked.length, after.events.map(f => f.text)]).toEqual([
    0,
    ['question marked as answered: “pick the base”', '✓ “Brief” done', 'question closed with its stage, no answer recorded: “pick the base”', '✓ “Research” done'],
  ])
  withLang('ru', () => expect(tn('away.needsClosed', 5)).toBe('5 вопросов закрыто без отметки ответа'))
})

test('what changed while you were away, an agent that stopped, and another task of the chat', EN, async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (_, e) => $.tool.run(e))
  on('prompt.submit', (_, e) => ({ text: e.text }) as never)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const call = (input: Record<string, unknown>) => $.tool.call({ tool: TOOL, tool_use_id: `t${Math.random()}`, ...input } as never)
  await call({ op: 'plan', task: 'one', title: 'First task', stages: [{ id: 'a', name: 'Gathering' }, { id: 'b', name: 'Build' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await $.prompt.submit({ text: 'I am here' } as never)
  await clock.advance(20 * 60_000)
  await call({ op: 'stage', id: 'a', status: 'done', text: 'gathered everything' })
  await call({ op: 'stage', id: 'b', status: 'run' })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /While you were away/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /“Gathering” done/ })).toBeDefined()
  // The agent is idle with a stage open and nothing asked of you: the top says so instead of «nothing needed».
  expect(await ui.find({ type: 'Text', text: /The agent stopped just now with a stage open/ })).toBeDefined()
  // Its sign is in a frame too, as every sign at the top of the pane; read aloud, it says the agent stopped, not «not
  // marked».
  const halt = (await ui.find({ type: 'Svg' })) as { props?: { isInteractive?: boolean; alt?: string } } | undefined
  expect(halt?.props?.alt).toBe('The agent stopped just now')
  expect(halt?.props?.isInteractive).toBe(true)
  expect(await ui.find({ type: 'Text', text: /Nothing is needed from you now/ })).toBeUndefined()
  await ui.press({ key: 'away-hide' })
  expect(await ui.find({ type: 'Text', text: /While you were away/ })).toBeUndefined()

  // A second task: the first one waits under «other tasks», and opening it says where the agent is.
  await call({ op: 'plan', task: 'two', title: 'Second task', stages: [{ id: 'x', name: 'X' }] })
  await ui.press({ key: 'others' })
  await ui.press({ key: 'task:one' })
  expect(await ui.find({ type: 'Text', text: /The agent is now in “Second task”/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^First task$/ })).toBeDefined()
  await ui.press({ key: 'back' })
  expect(await ui.find({ type: 'Text', text: /^Second task$/ })).toBeDefined()
  await ui.unmount()
})

test('«while you were away» stays through a form and a quick message; a message 10 minutes after the return, or «mark as read», clears it; «new» is the agent’s since you left', EN, async ($, on) => {
  on('tool.run', { tool: 'AskUserQuestion' }, (_, e) => ({ result: { questions: (e as { questions?: unknown }).questions, answers: { [BASE_Q.question]: 'PDF' } } }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Before you left', by: 'agent' })
  await clock.advance(30_000)
  await $.prompt.submit({ text: 'go on, I am off' } as never)
  await call({ op: 'stage', id: 'research', status: 'done', text: '14 sources' }, 2 * HOUR)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^While you were away/)
  // You answer the form the panel asks for first: the block stays.
  await clock.advance(60_000)
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [BASE_Q], metadata: { source: 'decision' } } as never)
  await drawn(ui, /^While you were away/)
  // «New»: the agent's decision made while you were away; not the one before you left, never yours.
  expect((await ui.find({ key: 'hs:f:decu' }))?.props.label).toBe('Your decisions · 1 ▸')
  expect((await ui.find({ key: 'hs:f:deca' }))?.props.label).toBe('The agent’s decisions · 2 · 1 new ▸')
  await ui.press({ key: 'hs:f:deca' })
  await drawn(ui, /^11:05 Tiers in one table · Brief$/)
  expect((await ui.find({ key: 'jr:f' }))?.props.label).toBe('1 earlier ▾')
  await ui.press({ key: 'jr:f' })
  await drawn(ui, /^09:03 Before you left · Research$/)
  expect((await ui.find({ key: 'dlog:d:f:brief:D2' }))?.text).toContain('✦')
  expect((await ui.find({ key: 'dlog:d:f:research:D1' }))?.text).not.toContain('✦')
  // A message right away leaves it; one 10 minutes after you came back clears it, «new» with it.
  await clock.advance(2 * 60_000)
  await $.prompt.submit({ text: 'ok' } as never)
  await drawn(ui, /^While you were away/)
  await clock.advance(10 * 60_000)
  await $.prompt.submit({ text: 'next' } as never)
  expect(await ui.find({ type: 'Text', text: /^While you were away/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /NEW$/ })).toBeUndefined()
  expect((await ui.findAll({ type: 'Button' })).map(x => String(x.props.label ?? '')).filter(x => / new\b/.test(x))).toEqual([])
  // Away again: back, and «mark as read» clears it at once.
  await call({ op: 'stage', id: 'brief', status: 'done', text: 'brief v1' }, HOUR)
  await drawn(ui, /^While you were away/)
  await ui.press({ key: 'away-hide' })
  expect(await ui.find({ type: 'Text', text: /^While you were away/ })).toBeUndefined()
  await ui.unmount()
})

test('the model: the return, the message that reads it, a new absence; the stored log markers are gone', () => {
  const t0 = DAY(9, 0)
  let b = steps([FEATURE, { op: 'stage', id: 'research', status: 'run' }], { tasks: [] }, t0).b
  b = userActs(b, ['f'], t0 + 2 * 60_000, 0, true)
  expect(b.tasks[0]!.seenAt).toBe(t0 + 2 * 60_000)
  b = apply(b, { op: 'stage', id: 'research', status: 'done', text: 'x' }, t0 + HOUR).board
  const since = t0 + 2 * 60_000
  expect(awaySince(b.tasks[0]!, t0 + HOUR, since)).toBe(since)
  // A form answered: back, the block kept.
  b = userActs(b, ['f'], t0 + HOUR, since, false)
  expect({ seenAt: b.tasks[0]!.seenAt, backAt: b.tasks[0]!.backAt }).toEqual({ seenAt: since, backAt: t0 + HOUR })
  // A message 5 minutes later keeps it; 10 minutes after the return reads it.
  b = userActs(b, ['f'], t0 + HOUR + 5 * 60_000, t0 + HOUR, true)
  expect(awaySince(b.tasks[0]!, t0 + HOUR + 5 * 60_000, t0 + HOUR)).toBe(since)
  b = userActs(b, ['f'], t0 + HOUR + 10 * 60_000, t0 + HOUR + 5 * 60_000, true)
  expect({ seenAt: b.tasks[0]!.seenAt, backAt: b.tasks[0]!.backAt }).toEqual({ seenAt: t0 + HOUR + 10 * 60_000, backAt: undefined })
  // «Mark as read».
  const read = markRead(apply(b, { op: 'stage', id: 'brief', status: 'run' }, t0 + 3 * HOUR).board, 'f', t0 + 3 * HOUR)
  expect(awaySince(read.tasks[0]!, t0 + 3 * HOUR, 0)).toBeUndefined()
  // Old files' log markers are read and dropped.
  const old = normalizeTask({ ...JSON.parse(JSON.stringify(b.tasks[0])), journalSeenAt: 5, journalPrevAt: 4, turns: [{ at: 1, text: 'x' }] })!
  expect(['journalSeenAt', 'journalPrevAt', 'turns'].filter(k => k in old).join()).toBe('')
})

test('a background task’s notice, a schedule or another session’s message is no act of yours: «while you were away» keeps its time and news, and the next step holds', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  await $.prompt.submit({ text: 'ok, go on, I am off to calls' } as never)
  await clock.advance(60_000)
  await call({ op: 'stage', id: 'research', status: 'done', text: '14 sources' }, 30 * 60_000)
  await call({ op: 'stage', id: 'brief', status: 'run', next: 'Write the brief' })
  await call({ op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' }, 30 * 60_000)
  // While you are away, critics report back, a schedule fires, another session writes: none of them is you,
  // whether or not the engine marks the prompt as one you do not see typed.
  for (const kind of ['task-notification', 'scheduled-trigger', 'peer', 'unclassified'] as const) {
    await clock.advance(20 * 60_000)
    await $.prompt.submit({ text: `<${kind}>`, origin: { kind } } as never)
  }
  await $.prompt.submit({ text: '<notice>', isMeta: true, origin: { kind: 'task-notification' } } as never)
  await clock.advance(10 * 60_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The block counts from your message, 2 h 31 min ago, with what was done meanwhile; the next step still shows.
  expect(await awayTitle(ui)).toMatch(/^While you were away · 2 h 3\d min$/)
  await drawn(ui, /^Next: Write the brief$/)
  await ui.unmount()
  // Your own message from your phone is your act.
  await $.prompt.submit({ text: 'back, reading', origin: { kind: 'bridge' } } as never)
  const back = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await back.find({ type: 'Text', text: /^Next: Write the brief$/ })).toBeUndefined()
  await back.unmount()
  // Away again for three hours; a notice comes, then your message through the SDK, which is yours too.
  await call({ op: 'stage', id: 'brief', status: 'done', text: 'Brief written, two tables', next: 'Send the brief to review' }, 90 * 60_000)
  await clock.advance(90 * 60_000)
  await $.prompt.submit({ text: '<notice>', origin: { kind: 'task-notification' } } as never)
  const away = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await awayTitle(away)).toBe('While you were away · 3 h')
  await drawn(away, /^Next: Send the brief to review$/)
  await away.unmount()
  await $.prompt.submit({ text: 'what is left?', origin: { kind: 'sdk' } } as never)
  const sdk = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await sdk.find({ type: 'Text', text: /^Next: Send the brief to review$/ })).toBeUndefined()
  await sdk.unmount()
})

test('a short gist opens no card by its width: a wide sign (Japanese, Chinese, Korean) counts two columns, and a narrow pane shows fewer', () => {
  setLang('en')
  const d = steps([
    { op: 'plan', task: 'w', title: 'W', stages: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }, { id: 'e', name: 'E' }] },
    { op: 'stage', id: 'a', status: 'done', text: '競合三社を調査した' },
    { op: 'stage', id: 'b', status: 'done', text: '競合三社のエクスポート方式を調査しストリーミングを推奨' },
    { op: 'stage', id: 'c', status: 'done', text: 'three exports read, streaming first' },
    { op: 'stage', id: 'e', status: 'run' },
  ]).b.tasks[0]!
  const opens = (cols: number) => d.stages.map(s => `${s.id}:${hasDetails(d, s, cols)}`).join()
  expect(widthOf('競合三社を調査した')).toBe(18)
  expect(opens(0)).toBe('a:false,b:true,c:false,e:false')
  expect(opens(56)).toBe('a:false,b:true,c:false,e:false')
  // A pane of 44 columns shows 32 on the row: the 35 of the English gist no longer fit.
  expect(opens(44)).toBe('a:false,b:true,c:true,e:false')
})

test('«while you were away» after a second absence counts from the user’s last message, not from the start of the first', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  // No word from the user for 50 minutes; then a message, at 09:53, and they leave for three hours.
  await call({ op: 'stage', id: 'research', status: 'done', text: '14 sources' }, 48 * 60_000)
  await clock.advance(3 * 60_000)
  await $.prompt.submit({ text: 'ok, go on, I am off to calls' } as never)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' }, 2 * HOUR)
  await clock.advance(HOUR - 60_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The block counts from 09:53 (3 h ago), not from 09:00; the research done before the message is not news.
  await drawn(ui, /^While you were away · 3 h$/)
  expect(await ui.find({ type: 'Text', text: /“Research” done/ })).toBeUndefined()
  // Back: the block stays from where this absence began.
  await $.prompt.submit({ text: 'back' } as never)
  await drawn(ui, /^While you were away · 3 h$/)
  await ui.unmount()
})

test('awaySince in the model: a block still showing gives way to a new absence with news; with none it stays', () => {
  const t0 = DAY(9, 0)
  let b = steps([FEATURE, { op: 'stage', id: 'research', status: 'run' }], { tasks: [] }, t0).b
  b = apply(b, { op: 'stage', id: 'research', status: 'done', text: 'x' }, t0 + 50 * 60_000).board
  // The first act after 53 minutes of silence since the session began: back, the block from 09:00.
  const msg = t0 + 53 * 60_000
  b = userActs(b, ['f'], msg, t0, true)
  expect({ seenAt: b.tasks[0]!.seenAt, backAt: b.tasks[0]!.backAt }).toEqual({ seenAt: t0, backAt: msg })
  // Gone again with nothing new: the block stays as it was.
  expect(awaySince(b.tasks[0]!, msg + 3 * HOUR, msg)).toBe(t0)
  // Gone again with news: it counts from the message.
  b = apply(b, { op: 'stage', id: 'brief', status: 'run' }, msg + HOUR).board
  expect(awaySince(b.tasks[0]!, msg + 3 * HOUR, msg)).toBe(msg)
  // A minute after the message nothing is new yet: the block from 09:00 still shows.
  expect(awaySince(b.tasks[0]!, msg + 60_000, msg)).toBe(t0)
  // Back again: stored from the message.
  b = userActs(b, ['f'], msg + 3 * HOUR, msg, true)
  expect({ seenAt: b.tasks[0]!.seenAt, backAt: b.tasks[0]!.backAt }).toEqual({ seenAt: msg, backAt: msg + 3 * HOUR })
})

test('a form the dialog closed by itself, after idle time, is no return: your first message after the absence is', EN, async ($, on) => {
  on('tool.run', { tool: 'AskUserQuestion' }, (_, e) => ({ result: { questions: (e as { questions?: unknown }).questions, answers: {}, afkTimeoutMs: 300_000 } }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  await clock.advance(30_000)
  await $.prompt.submit({ text: 'go on, I am off' } as never)
  await call({ op: 'stage', id: 'research', status: 'done', text: '14 sources' }, HOUR)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' })
  // Nobody at the keyboard: the dialog resolves itself after 5 minutes.
  await clock.advance(5 * 60_000)
  const r = (await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [BASE_Q], metadata: { source: 'decision' } } as never)) as { context?: string[] }
  expect(JSON.stringify(r.context ?? [])).not.toContain('recorded the user')
  await call({ op: 'stage', id: 'brief', status: 'wait', text: 'pick the base' })
  await clock.advance(3 * HOUR)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await awayTitle(ui)).toBe('While you were away · 4 h 8 min')
  // You are really back now: your first message is the return, and the block stays for you to read.
  await $.prompt.submit({ text: 'back, what happened?' } as never)
  expect(await awayTitle(ui)).toBe('While you were away · 4 h 8 min')
  await ui.unmount()
})

test('back by a form: your own decisions from then on are no news to you, and the decisions line does not grow', EN, async ($, on) => {
  let pick = 'PDF'
  formsAnswer(on, qs => ({ answers: { [qs[0]!.question]: pick } }))
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  await clock.advance(30_000)
  await $.prompt.submit({ text: 'off for a while' } as never)
  await call({ op: 'stage', id: 'research', status: 'done', text: '14 sources' }, 3 * HOUR)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'Tiers in one table', by: 'agent' })
  // Back: you answer the form the panel shows first.
  await clock.advance(60_000)
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [BASE_Q], metadata: { source: 'decision' } } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^Decisions: agent — 1 ▸$/)
  // A minute later you decide once more: still only what the agent decided while you were away.
  await clock.advance(60_000)
  pick = 'Two'
  await $.tool.call({
    tool: 'AskUserQuestion',
    tool_use_id: 'q2',
    questions: [{ question: 'How many screens?', header: 'Screens', multiSelect: false, options: [{ label: 'One' }, { label: 'Two' }] }],
    metadata: { source: 'decision' },
  } as never)
  await drawn(ui, /^Decisions: agent — 1 ▸$/)
  expect((await ui.find({ key: 'awaydec:f' }))?.props.label).toBe('Decisions: agent — 1 ▸')
  await ui.unmount()
})

test('back by a form on a stop while the clock moves on, as a real one does: the form’s decisions are no news of the absence', EN, async ($, on) => {
  const state = watchState(on)
  const COLS = { question: 'Which columns?', header: 'Columns', multiSelect: false, options: [{ label: 'Basic' }, { label: 'Full' }] }
  const HEAD = { question: 'Header row?', header: 'Header row', multiSelect: false, options: [{ label: 'Yes' }, { label: 'No' }] }
  formsAnswer(on, () => ({ answers: { [COLS.question]: 'Full', [HEAD.question]: 'Yes' } }))
  // Each file write takes 25 ms, and so does the end of a form's call after its answer was recorded.
  const { call, clock } = await startPane($, on, DAY(9, 0), 25)
  await call({ op: 'plan', task: 'x', title: 'Export', file: 'C:/r/x/STATUS.md', stages: [{ id: 'a', name: 'Brief' }, { id: 's', name: 'Sign-off', stop: true }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await $.prompt.submit({ text: 'off for a while' } as never)
  await call({ op: 'note', kind: 'decision', by: 'agent', text: 'Zip only over 50 MB' }, HOUR)
  await call({ op: 'stage', id: 'a', status: 'done', text: 'brief v1' })
  await call({ op: 'note', kind: 'need', id: 's', text: 'Approve the columns and the header row' })
  await call({ op: 'stage', id: 's', status: 'wait', text: 'columns, header' })
  // Back: you answer the form at the stop.
  await clock.advance(60_000)
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [COLS, HEAD], metadata: { source: 'decision' } } as never)
  // The clock moved on after the answer was recorded; the return is marked at the moment of the answer.
  const t = (state.last.get('board') as Board).tasks[0]!
  const mine = t.stages.flatMap(x => x.items).filter(x => x.kind === 'decision' && x.by === 'user')
  expect(clock.now() - mine[0]!.at).toBeGreaterThan(25)
  expect([t.backAt, ...mine.map(x => x.at)]).toEqual([mine[0]!.at, mine[0]!.at, mine[0]!.at])
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^While you were away/)
  await drawn(ui, /^Decisions: agent — 1 ▸$/)
  expect((await ui.find({ key: 'awaydec:x' }))?.props.label).toBe('Decisions: agent — 1 ▸')
  await ui.unmount()
})

/** The progress.json the chat of the next test leaves in the evening, for the new chat of the one after it. */
const yesterday = new Map<string, string>()

const EXPORT = {
  op: 'plan',
  task: 'export',
  title: 'CSV export',
  file: 'C:/r/export/STATUS.md',
  stages: [
    { id: 'research', name: 'Research' },
    { id: 'brief', name: 'Brief' },
    { id: 'proto', name: 'Prototype' },
    { id: 'signoff', name: 'Sign-off', stop: true },
    { id: 'spec', name: 'Spec' },
  ],
}

test('your return, your messages and «mark as read» go into the task’s file, as when you last looked at it', EN, async ($, on) => {
  const { call, clock, files } = await startPane($, on, DAY(9, 0))
  const marks = () => {
    const f = JSON.parse(files.get('C:/r/export/progress.json') ?? '{}') as { seenAt?: number; backAt?: number }
    return { seenAt: f.seenAt, backAt: f.backAt }
  }
  await $.prompt.submit({ text: 'Design a CSV export' } as never)
  await call(EXPORT)
  await call({ op: 'stage', id: 'research', status: 'run' })
  await $.prompt.submit({ text: 'I am away for an hour' } as never)
  const left = clock.now()
  await call({ op: 'stage', id: 'research', status: 'done', text: '3 competitors' }, 30 * 60_000)
  await call({ op: 'note', kind: 'decision', by: 'agent', text: 'Stream rows' })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  // Back by a message: the file has the return.
  await clock.advance(30 * 60_000)
  await $.prompt.submit({ text: 'Back. Looks fine' } as never)
  expect(marks()).toEqual({ seenAt: left, backAt: clock.now() })
  // A message 12 minutes later reads the block: the file has that too.
  await clock.advance(12 * 60_000)
  await $.prompt.submit({ text: 'Go on, I am off till the evening' } as never)
  expect(marks()).toEqual({ seenAt: clock.now(), backAt: undefined })
  await call({ op: 'stage', id: 'brief', status: 'done', text: 'brief v1' }, 20 * 60_000)
  await call({ op: 'stage', id: 'proto', status: 'run' })
  await call({ op: 'stage', id: 'proto', status: 'done', text: 'proto' }, 30 * 60_000)
  // Back in the evening: a message, then «mark as read».
  await clock.advance(5 * HOUR)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^While you were away/)
  await $.prompt.submit({ text: 'Thanks, tomorrow then' } as never)
  await ui.press({ key: 'away-hide' })
  expect(await awayTitle(ui)).toBeUndefined()
  await ui.unmount()
  expect(marks()).toEqual({ seenAt: clock.now(), backAt: undefined })
  for (const [k, v] of files) if (k.endsWith('progress.json')) yesterday.set(k, v)
})

test('a new chat the next morning brings the task back with nothing new to you, and work after your first message there is no news of yesterday', EN, async ($, on) => {
  // The file the test above left.
  expect([...yesterday.keys()]).toEqual(['C:/r/export/progress.json'])
  const { call, clock, files } = await startPane($, on, DAY(9, 0, 25))
  for (const [k, v] of yesterday) files.set(k, v)
  await $.prompt.submit({ text: 'Go on with the CSV export' } as never)
  await call(EXPORT)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^CSV export$/)
  expect(await awayTitle(ui)).toBeUndefined()
  await call({ op: 'stage', id: 'signoff', status: 'run' })
  await clock.advance(5 * 60_000)
  expect(await awayTitle(ui)).toBeUndefined()
  // You stay silent for 20 minutes while the agent works: the absence counts from your message this morning.
  await call({ op: 'note', kind: 'decision', by: 'agent', text: 'One file per day' }, 15 * 60_000)
  expect(await awayTitle(ui)).toBe('While you were away · 22 min')
  await drawn(ui, /^Decisions: agent — 1 ▸$/)
  await $.prompt.submit({ text: 'How is it going?' } as never)
  expect(await awayTitle(ui)).toBe('While you were away · 22 min')
  await ui.unmount()
  // In the model: a task whose file holds news after your last look keeps it for you; your act is the return.
  const t0 = DAY(9, 0)
  const b = steps([FEATURE, { op: 'stage', id: 'research', status: 'run' }], { tasks: [] }, t0).b
  const gone = apply(userActs(b, ['f'], t0 + 5 * 60_000, t0, true), { op: 'stage', id: 'research', status: 'done', text: 'x' }, t0 + HOUR).board
  const back = seenOnReturn(gone.tasks[0]!, DAY(9, 0, 25), true)
  expect({ seenAt: back.seenAt, backAt: back.backAt }).toEqual({ seenAt: t0 + 5 * 60_000, backAt: DAY(9, 0, 25) })
  // A later act already on record stands: one from before it changes nothing.
  expect(seenOnReturn(back, DAY(8, 0, 25), true)).toBe(back)
})

test('two tasks in one chat: while you write about one, the other does not count you as away', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  await $.prompt.submit({ text: 'start' } as never)
  await call({ op: 'plan', task: 'g', title: 'Side task', stages: [{ id: 'a', name: 'Check' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  for (let k = 0; k < 12; k++) {
    await clock.advance(5 * 60_000)
    await $.prompt.submit({ text: `message ${k}` } as never)
  }
  await call({ op: 'stage', task: 'f', id: 'research', status: 'done', text: '14 sources' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^Feature$/)
  expect(await awayTitle(ui)).toBeUndefined()
  // In the model: a message counts as presence on every task with no away block showing.
  const t0 = DAY(9, 0)
  let b = steps([FEATURE, { op: 'plan', task: 'g', title: 'G', stages: [{ id: 'a', name: 'A' }] }], { tasks: [] }, t0).b
  b = userActs(b, ['g'], t0 + HOUR, t0, true)
  expect(b.tasks.map(t => ({ id: t.id, seenAt: t.seenAt }))).toEqual([
    { id: 'f', seenAt: t0 + HOUR },
    { id: 'g', seenAt: t0 + HOUR },
  ])
  await ui.unmount()
})

test('one ordinary exchange is no absence: the reply you just read is no news for «while you were away»', EN, async ($, on) => {
  on('turn.complete', (_, e) => ({ text: (e as { answer?: string }).answer ?? '' }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  await $.prompt.submit({ text: 'what sources do you use?' } as never)
  await clock.advance(60_000)
  await $.turn.complete({ durationMs: 1, isAborted: false, turnId: 't', reason: 'answer', answer: 'Three: the wiki, the help center, two competitors.' } as never)
  await clock.advance(10 * 60_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await awayTitle(ui)).toBeUndefined()
  // The reply stays in the log.
  await ui.press({ key: 'feed:f' })
  await drawn(ui, /Three: the wiki, the help center, two competitors\./)
  await ui.unmount()
})

test('stages that left the plan and a subagent that failed while you were away: no count of deviations or failures, in the head or the away line; each stage keeps its own pill', EN, async ($, on) => {
  let n = 0
  on('agent.spawn', () => ({ model: 'sonnet', agentId: `ag${++n}` }) as never)
  on('agent.report', (_, e) => ({ text: (e as { text?: string }).text }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  const stages = ['One', 'Two', 'Three', 'Four', 'Five'].map((name, k) => ({ id: `s${k}`, name }))
  await call({ op: 'plan', task: 'd', title: 'Deviations', stages })
  await call({ op: 'stage', id: 's0', status: 'run' })
  // Before you leave: «Three» begins while «One» runs: «One» closed by the map, «Two» passed over.
  await call({ op: 'stage', id: 's2', status: 'run' })
  await $.prompt.submit({ text: 'off for a while' } as never)
  await clock.advance(20 * 60_000)
  // Meanwhile the same again, and a subagent fails.
  await call({ op: 'stage', id: 's4', status: 'run' })
  await $.agent.spawn({ tool_use_id: 'u1', description: 'Check the links', subagentType: 'general-purpose', prompt: 'x' } as never)
  await $.agent.report({ agentId: 'ag1', subagentType: 'general-purpose', provider: 'anthropic', status: 'failed', text: 'offline' } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // Something happened meanwhile, but the away line counts neither the deviations nor the failed subagent, and the
  // head no longer counts the deviations at all.
  expect(await awayTitle(ui)).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /deviation|subagent/ })).toBeUndefined()
  // The stages say it themselves: «Two» and «Four» not marked, «One» and «Three» closed by the map.
  expect((await ui.findAll({ type: 'Text', text: /^! not marked$/ })).length).toBe(2)
  expect((await ui.findAll({ type: 'Text', text: /^! closed without a mark$/ })).length).toBe(2)
  await ui.unmount()
})

test('«while you were away» counts a spot check an older agent sends as a round', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 's', title: 'Spot', summary: 'x', stages: [{ id: 'a', name: 'Build' }, { id: 'c', name: 'Check', cycle: true }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'a', status: 'done', text: 'built' })
  await call({ op: 'stage', id: 'c', status: 'run' })
  await call({ op: 'round', id: 'c', verdict: 'PASS', point: true })
  await call({ op: 'stage', id: 'c', status: 'done', text: 'ok' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // As any loop: the name, how it went, after how many rounds; «spot check» nowhere.
  await drawn(ui, /“Check”: PASS after 1 round/)
  await drawn(ui, /^1 round · last: PASS$/)
  expect(await ui.find({ type: 'Text', text: /spot check/i })).toBeUndefined()
  await ui.unmount()
})

test('«while you were away» counts the absence up to the return: forms answered after it do not make it longer', EN, async ($, on) => {
  formsAnswer(on, qs => ({ answers: { [qs[0]!.question]: 'One' } }))
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  await clock.advance(30_000)
  await $.prompt.submit({ text: 'off for a while' } as never)
  await call({ op: 'stage', id: 'research', status: 'done', text: '14 sources' }, 3 * HOUR)
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await clock.advance(60_000)
  const ask = (k: number) =>
    $.tool.call({ tool: 'AskUserQuestion', tool_use_id: `q${k}`, questions: [{ question: `Question ${k}?`, header: `Q${k}`, multiSelect: false, options: [{ label: 'One' }, { label: 'Two' }] }] } as never)
  await ask(0)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await awayTitle(ui)).toBe('While you were away · 3 h 2 min')
  for (let k = 1; k <= 6; k++) {
    await clock.advance(5 * 60_000)
    await ask(k)
  }
  expect(await awayTitle(ui)).toBe('While you were away · 3 h 2 min')
  await ui.unmount()
})

test('«while you were away» counts up to now, as the log’s «new» and the stars do: a decision made once you are back joins its count and the log it opens', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'w', title: 'Reviews widget', summary: 'x', stages: [{ id: 'brief', name: 'Brief' }, { id: 'proto', name: 'Prototype' }, { id: 'spec', name: 'Spec' }] })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(40 * 60_000)
  await call({ op: 'note', kind: 'decision', by: 'agent', text: 'Five reviews per page', why: 'phones' })
  await call({ op: 'stage', id: 'brief', status: 'done', text: 'v1' })
  await call({ op: 'stage', id: 'proto', status: 'run' })
  await clock.advance(20 * 60_000)
  await $.prompt.submit({ text: 'back, go on' } as never)
  await clock.advance(60_000)
  await call({ op: 'note', kind: 'decision', by: 'agent', text: 'Stars as icons, not text', why: 'compact' })
  await call({ op: 'stage', id: 'proto', status: 'done', text: 'proto' })
  await call({ op: 'stage', id: 'spec', status: 'run' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The block's count, the decisions it unfolds, the stars and the log say the same: two decisions, two stages done.
  await drawn(ui, /^Stages done: 2$/)
  expect((await ui.find({ key: 'awaydec:w' }))?.props.label).toBe('Decisions: agent — 2 ▸')
  expect((await ui.findAll({ type: 'Button' })).filter(x => /^open:s:w:/.test(String(x.props.key)) && textOf(x).startsWith('✦')).length).toBe(2)
  await ui.press({ key: 'awaydec:w' })
  expect((await ui.findAll({ type: 'Button' })).filter(x => String(x.props.key).startsWith('awayd:')).length).toBe(2)
  expect((await ui.find({ key: 'hs:w:deca' }))?.props.label).toBe('The agent’s decisions · 2 · 2 new ▸')
  await ui.unmount()
})

test('«while you were away» whose only news was a decision you replaced once back still says so: the block is never left empty', EN, async ($, on) => {
  formsAnswer(on, qs => ({ answers: Object.fromEntries(qs.map(q => [q.question, 'No'])) }))
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'w', title: 'Reviews widget', summary: 'x', stages: [{ id: 'brief', name: 'Brief' }, { id: 'proto', name: 'Prototype' }] })
  await call({ op: 'stage', id: 'brief', status: 'run' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(40 * 60_000)
  await call({ op: 'note', kind: 'decision', by: 'agent', text: 'Show photos in reviews', why: 'buyers trust photos' })
  await clock.advance(20 * 60_000)
  await $.prompt.submit({ text: 'back; no photos please' } as never)
  await clock.advance(60_000)
  const PHOTOS = { question: 'Show photos in reviews?', header: 'Photos', multiSelect: false, options: [{ label: 'Yes' }, { label: 'No' }] }
  await $.tool.call({ tool: 'AskUserQuestion', tool_use_id: 'r1', questions: [PHOTOS], metadata: { source: 'decision', replaces: 'D1' } } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ key: 'awaydec:w' }))?.props.label).toBe('Decisions: replaced — 1 ▸')
  expect(await ui.find({ key: 'awayev:w' })).toBeUndefined()
  // Unfolded, it says what replaced what, and takes you to your decision that did.
  await ui.press({ key: 'awaydec:w' })
  expect((await ui.find({ key: 'away-chg:D1' }))?.text).toMatch(/· instead of: “Show photos in reviews”\s*→$/)
  await ui.press({ key: 'away-chg:D1' })
  expect((await ui.findAll({ type: 'Button' })).some(x => /^at:d:w:brief:D2/.test(String(x.props.key)))).toBe(true)
  await ui.unmount()
})

test('a question closed with no answer while you were away and answered once you are back: its answer is among the events, with the entry that closed it', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 's', title: 'Badges spec', summary: 'x', stages: [{ id: 'a', name: 'Draft' }, { id: 'b', name: 'Copy' }, { id: 'ok', name: 'Sign-off', stop: true }] })
  await $.prompt.submit({ text: 'going out' } as never)
  await call({ op: 'stage', id: 'a', status: 'run' }, 4 * 60_000)
  await call({ op: 'note', kind: 'need', text: 'which plan is it on?' }, 4 * 60_000)
  await call({ op: 'stage', id: 'a', status: 'done', text: 'draft' }, 4 * 60_000)
  await call({ op: 'stage', id: 'b', status: 'run' }, 4 * 60_000)
  await clock.advance(90 * 60_000)
  await $.prompt.submit({ text: 'on Pro' } as never)
  await call({ op: 'note', kind: 'decision', text: 'Plan — Pro', by: 'user' })
  await call({ op: 'note', kind: 'need_done', id: 'n1', ref: 'D1' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'awayev:s' })
  const events = (await linesOf(ui)).filter(x => x.startsWith('• '))
  expect(events).toEqual([
    '• answer to the question recorded: “which plan is it on?” — you decided: “Plan — Pro”',
    '• question closed with its stage, no answer recorded: “which plan is it on?”',
  ])
  await ui.unmount()
})

test('more events than the lines shown: «and N more →» opens the event log at the pane’s end', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'm', title: 'Many', stages: [{ id: 'a', name: 'A' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await $.prompt.submit({ text: 'off for a while' } as never)
  await clock.advance(30 * 60_000)
  for (let k = 1; k <= 12; k++) await call({ op: 'note', kind: 'answer', text: `answer ${k}` })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'awayev:m' })
  expect((await ui.find({ key: 'away-more' }))?.props.label).toBe('and 2 more — in the event log below →')
  // Its words keep the inset of the rows above it.
  expect((((await ui.find({ key: 'away-more' })) as Drawn | undefined)?.children?.[0] as Drawn | undefined)?.props?.paddingX).toBe(0.6)
  expect(await ui.find({ type: 'Text', text: /ago · answer: answer 1$/ })).toBeUndefined()
  await ui.press({ key: 'away-more' })
  await drawn(ui, /ago · answer: answer 1$/)
  // Pressed again, the log stays open.
  await ui.press({ key: 'away-more~1' })
  await drawn(ui, /ago · answer: answer 1$/)
  await ui.unmount()
})

test('the events of «while you were away» repeat nothing: a loop’s end is in the line, the agent’s replies stay in the log; a stage closed by the map is orange', EN, async ($, on) => {
  on('turn.complete', (_, e) => ({ text: (e as { answer?: string }).answer ?? '' }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({
    op: 'plan',
    task: 'e',
    title: 'Events',
    stages: [
      { id: 'a', name: 'Brief' },
      { id: 'r', name: 'Brief review', cycle: true },
      { id: 'b', name: 'Prototype' },
      { id: 'c', name: 'Spec' },
    ],
  })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await $.prompt.submit({ text: 'off for a while' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'a', status: 'done', text: 'brief v1' })
  await call({ op: 'stage', id: 'r', status: 'run' })
  await call({ op: 'round', id: 'r', verdict: 'PASS' })
  await call({ op: 'stage', id: 'r', status: 'done', text: 'passed' })
  await call({ op: 'stage', id: 'b', status: 'run' })
  // «Spec» begins while «Prototype» is open: the map closes «Prototype» itself.
  await call({ op: 'stage', id: 'c', status: 'run' })
  await $.turn.complete({ durationMs: 1, isAborted: false, turnId: 't', reason: 'answer', answer: 'The spec is under way.' } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^“Brief review”: PASS after 1 round · “Brief” done/)
  await ui.press({ key: 'awayev:e' })
  const events = (await ui.findAll({ type: 'Text', text: /^• / })).map(x => (x as { text?: string }).text)
  expect(events.some(x => /“Brief review” done|“Brief review”, round/.test(x ?? ''))).toBe(false)
  expect(events.some(x => /agent replied/.test(x ?? ''))).toBe(false)
  const closed = await ui.find({ type: 'Text', text: /^• “Prototype” closed without a mark/ })
  expect(closed?.props.color).toBe('#E8833A')
  // The log at the pane's end keeps the reply, and says the same closing in the same orange.
  await ui.press({ key: 'feed:e' })
  await drawn(ui, /· agent replied: The spec is under way\.$/)
  expect((await ui.find({ type: 'Text', text: / · “Prototype” closed without a mark/ }))?.props.color).toBe('#E8833A')
  await ui.unmount()
})

test('while you were away: the substages done of a stage at work, and a loop still at work says what goes on in it', EN, async ($, on) => {
  on('session.state', (_, e) => ({ status: e.status }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({
    op: 'plan',
    task: 'w',
    title: 'Texts',
    stages: [
      { id: 'e', name: 'Edits' },
      ...[1, 2, 3, 4].map(k => ({ id: `e${k}`, name: `Text ${k}`, parent: 'e' })),
      { id: 'er', name: 'Edits review', parent: 'e', cycle: true },
      { id: 'p', name: 'Publish' },
    ],
  })
  await call({ op: 'stage', id: 'e1', status: 'done' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  for (const id of ['e2', 'e3']) await call({ op: 'stage', id, status: 'done' })
  await call({ op: 'stage', id: 'er', status: 'run' })
  await call({ op: 'round', id: 'er', verdict: 'REVISE', issues: 2 })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The agent is not at work: the fixes wait for it. At work, they go on now: in the line and on the loop's card.
  await drawn(ui, /^“Edits review”: REVISE after 1 round, fixes pending · “Edits”: 3 of 5 substages done$/)
  await ui.press({ key: 'open:s:w:er' })
  await drawn(ui, /^↻ Round 1: REVISE, 2 major issues · fixes pending$/)
  await ui.unmount()
  await $.session.state({ status: 'busy' } as never)
  const busy = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(busy, /^“Edits review”: REVISE after 1 round, fixing now · “Edits”: 3 of 5 substages done$/)
  // The card stays open as it was left.
  await drawn(busy, /^↻ Round 1: REVISE, 2 major issues · fixing now$/)
  await busy.unmount()
})

test('while you were away: a spot check reads as a round; a loop marked done on a round that did not pass, in orange', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'c', title: 'Checks', stages: [{ id: 'c', name: 'Check', cycle: true }, { id: 'f', name: 'Final review', cycle: true }] })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'stage', id: 'c', status: 'run' })
  await call({ op: 'round', id: 'c', verdict: 'PASS', point: true })
  await call({ op: 'stage', id: 'c', status: 'done', text: 'ok' })
  await call({ op: 'stage', id: 'f', status: 'run' })
  await call({ op: 'round', id: 'f', verdict: 'REVISE', issues: 1 })
  await call({ op: 'stage', id: 'f', status: 'done', text: 'done anyway' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^“Check”: PASS after 1 round · “Final review”: REVISE after 1 round$/)
  expect((await ui.find({ type: 'Text', text: /^“Final review”: REVISE after 1 round$/ }))?.props.color).toBe(ORANGE)
  await ui.unmount()
})

test('«fixing now» only for a loop of the task the agent works on: busy with another task, its fixes are pending', EN, async ($, on) => {
  on('session.state', (_, e) => ({ status: e.status }) as never)
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'w', title: 'Texts', stages: [{ id: 'er', name: 'Edits review', cycle: true }, { id: 'p', name: 'Publish' }] })
  await call({ op: 'stage', id: 'er', status: 'run' })
  await call({ op: 'round', id: 'er', verdict: 'REVISE', issues: 2 })
  await call({ op: 'plan', task: 'z', title: 'Other work', stages: [{ id: 'a', name: 'Check' }] })
  await call({ op: 'stage', task: 'z', id: 'a', status: 'run' })
  await $.session.state({ status: 'busy' } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'others' })
  const button = (await ui.findAll({ type: 'Button' })).find(x => String(x.props.label).startsWith('Texts'))
  await ui.press({ key: String(button?.key) })
  await ui.press({ key: 'open:s:w:er' })
  await drawn(ui, /^↻ Round 1: REVISE, 2 major issues · fixes pending$/)
  expect(await ui.find({ type: 'Text', text: /fixing now/ })).toBeUndefined()
  await ui.unmount()
})

test('questions closed with no answer recorded: the away line and the card say so in orange; «nothing is needed» stands at the top, the widget has no line for them', EN, async ($, on) => {
  on('session.state', (_, e) => ({ status: e.status }) as never)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'e', title: 'Badges spec', stages: [{ id: 'draft', name: 'Draft' }, { id: 'review', name: 'Review', cycle: true, maxRounds: 3 }, { id: 'ok', name: 'Your sign-off', stop: true }] })
  await call({ op: 'stage', id: 'draft', status: 'run' })
  await $.prompt.submit({ text: 'going out, back tonight' } as never)
  await call({ op: 'note', kind: 'need', text: 'which plan is the feature on?' })
  await call({ op: 'note', kind: 'need', text: 'show the badge under 5%?' })
  await call({ op: 'stage', id: 'draft', status: 'done', text: 'four pages: the badge, its settings, the plan gate, the copy' })
  await call({ op: 'stage', id: 'review', status: 'run' })
  await $.session.state({ status: 'busy' } as never)
  await clock.advance(120 * 60_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // While you were away: the questions closed with no answer recorded, in orange.
  await drawn(ui, /^! 2 questions closed with no answer recorded →$/)
  await ui.press({ key: 'away-hide' })
  // Marked read, nothing waits for you: «nothing is needed», though two questions have no answer recorded; no line at
  // the top counts them.
  await drawn(ui, /^Nothing is needed from you now$/)
  expect(await ui.find({ type: 'Text', text: /questions? with no answer recorded/ })).toBeUndefined()
  expect((await ui.findAll({ type: 'Button' })).find(x => /with no answer recorded/.test(String(x.props.label ?? '')))).toBeUndefined()
  // The card says them in orange, under a heading of their own, apart from what is needed.
  await ui.press({ key: 'open:s:e:draft' })
  await drawn(ui, /^QUESTIONS WITH NO ANSWER RECORDED$/)
  expect(await ui.find({ type: 'Text', text: /^NEEDED FROM YOU$/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /which plan is the feature on\?/ }))?.props.color).toBe(ORANGE)
  await ui.unmount()
  // The widget says what the agent does, and no line for them.
  const w = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } } as never)
  await drawn(w, /^Badges spec$/)
  expect(await w.find({ type: 'Text', text: /no answer recorded/ })).toBeUndefined()
  await w.unmount()
  // Once both are answered, the card, still open, loses its orange heading; «nothing is needed» stays.
  await call({ op: 'note', kind: 'need_done', id: 'n1' })
  await call({ op: 'note', kind: 'need_done', id: 'n2' })
  const after = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(after, /^Nothing is needed from you now$/)
  expect(await keyDraws(after, 'open:s:e:draft~1', ARROW_DOWN)).toBe(true)
  expect(await after.find({ type: 'Text', text: /^QUESTIONS WITH NO ANSWER RECORDED$/ })).toBeUndefined()
  await after.unmount()
  withLang('ru', () => {
    expect([`! ${tn('away.needsClosed', 5)}`, t('section.unanswered')]).toEqual(['! 5 вопросов закрыто без отметки ответа', 'ВОПРОСЫ БЕЗ ОТМЕЧЕННОГО ОТВЕТА'])
  })
})

// ── «?»: what a row means ────────────────────────────────────────────────────

test('«Explain» sends the row to the agent, and its answer shows under the row', EN, async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  const sent: string[] = []
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (_, e) => $.tool.run(e))
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: TOOL, tool_use_id: 'p', ...PLAN } as never)
  await $.tool.call({ tool: TOOL, tool_use_id: 's', op: 'stage', id: 'research', status: 'run' } as never)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'q:s:guide:research' })
  await ui.input({ key: 'ex:s:guide:research', text: 'what does research mean here?', submit: true } as never)
  expect(sent[0]).toContain('row="s:guide:research"')
  expect(await ui.find({ type: 'Text', text: /explaining…/ })).toBeDefined()
  await $.tool.call({ tool: TOOL, tool_use_id: 'x', op: 'explain', row: 's:guide:research', text: 'gathering material for the guide' } as never)
  expect(await ui.find({ type: 'Text', text: /gathering material for the guide/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /explaining…/ })).toBeUndefined()
  await ui.unmount()
})

test('an answer to «explain» never changes the task at hand; a row of no task is refused', () => {
  let { b } = steps([FEATURE, { op: 'stage', id: 'research', status: 'run' }])
  b = apply(b, { op: 'plan', task: 'g', title: 'Second', stages: [{ id: 'x', name: 'X' }] }, DAY(10, 0)).board
  b = apply(b, { op: 'stage', id: 'x', status: 'run' }, DAY(10, 1)).board
  const lastMark = b.tasks.find(t => t.id === 'f')!.lastMarkAt
  const ex = apply(b, { op: 'explain', row: 's:f:research', text: 'collecting sources' }, DAY(10, 2))
  const exF = ex.board.tasks.find(t => t.id === 'f')!
  expect({ activeId: ex.board.activeId, explain: exF.stages[0]!.explain, lastMarkAt: exF.lastMarkAt }).toEqual({
    activeId: 'g',
    explain: 'collecting sources',
    lastMarkAt: lastMark,
  })
  // The agent's next call with no task goes on to its task.
  ok(ex.board, { op: 'stage', id: 'x', status: 'done', text: 'x' }, DAY(10, 3))
  expect(apply(b, { op: 'explain', row: 's:nope:research', text: 'x' }, DAY(10, 2)).reply).toBe('op "explain": row s:nope:research names no task on the map.')
})

test('«?» on a request, a decision of the log, the summary, the away line and the documents line', EN, async ($, on) => {
  const { call, sent } = await stepAway($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'hs:x:deca' })
  const keys = (await ui.findAll({ type: 'Button' })).map(x => String((x as { key?: string }).key))
  for (const key of ['q:need:i:x:r:n1', 'q:log:d:x:a:D2', 'q:t:x:sum', 'q:t:x:away', 'q:t:x:docs']) expect(keys).toContain(key)
  // A log row asks about its decision; the answer shows under the row. Its pressed «?» takes a new key too.
  await ui.press({ key: 'q:log:d:x:a:D2' })
  expect(await ui.find({ key: 'q:log:d:x:a:D2~1' })).toBeDefined()
  await ui.input({ key: 'ex:log:d:x:a:D2', text: 'why one?', submit: true } as never)
  expect(sent.at(-1)).toContain('row="d:x:a:D2"')
  await call({ op: 'explain', row: 'd:x:a:D2', text: 'one file is simpler to share' })
  await drawn(ui, /^one file is simpler to share$/)
  // The summary's «?» asks about the summary by a row of its own. A pressed «?» takes a new key, so the redraw
  // leaves no focused Button to pull the pane.
  await ui.press({ key: 'q:t:x:sum' })
  expect(await ui.find({ key: 'q:t:x:sum~1' })).toBeDefined()
  await ui.input({ key: 'ex:t:x:sum', text: 'why the wiki?', submit: true } as never)
  expect(sent.at(-1)).toContain('row="t:x:sum"')
  await ui.unmount()
})

test('«?» on the rows of the head: each answer is kept for its own row and drawn right under it', EN, async ($, on) => {
  const { call, sent } = await stepAway($, on)
  await call({ op: 'plan', task: 'x', goal: 'One export for every report', risks: 'The old reports break', research: 'Rivals put export in the menu', next: 'Draft the prototype' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The away line asks about itself; the answer goes under it, not under the title.
  await ui.press({ key: 'q:t:x:away' })
  await ui.input({ key: 'ex:t:x:away', text: 'what is the review about?', submit: true } as never)
  expect(sent.at(-1)).toContain('row="t:x:away"')
  // Right under the line that sums the block up, above the decisions' toggle.
  const awayLine = /^“Brief review”: REVISE after 1 round, fixes pending · “Brief” done$/
  expect(await lineAfter(ui, awayLine)).toBe('the agent is explaining…')
  await call({ op: 'explain', row: 't:x:away', text: 'The review found two gaps in the brief.' })
  expect(await lineAfter(ui, awayLine)).toBe('The review found two gaps in the brief.')
  // The title has no «?»: the goal stands right under it. A later answer to another row erases none.
  expect(await ui.find({ key: 'q:t:x' })).toBeUndefined()
  await call({ op: 'explain', row: 't:x:next', text: 'The prototype shows the export button.' })
  await call({ op: 'explain', row: 't:x:stop', text: 'You sign off the result.' })
  expect(await lineAfter(ui, /^Export$/)).toBe('One export for every report')
  expect(await lineAfter(ui, awayLine)).toBe('The review found two gaps in the brief.')
  expect(await lineAfter(ui, /^Next: Draft the prototype$/)).toBe('The prototype shows the export button.')
  expect(await lineAfter(ui, /^⏸ Your next decision/)).toBe('You sign off the result.')
  // Risks in its section, the goal under the title: «?» on each, the answer under it.
  await call({ op: 'explain', row: 't:x:risks', text: 'Reports built on the old format.' })
  await ui.press({ key: 'hs:x:risks' })
  expect(await lineAfter(ui, /^The old reports break$/)).toBe('Reports built on the old format.')
  await call({ op: 'explain', row: 't:x:goal', text: 'One button for all reports.' })
  expect(await lineAfter(ui, /^One export for every report$/)).toBe('One button for all reports.')
  await call({ op: 'explain', row: 't:x:research', text: 'Two of three rivals do it.' })
  await ui.press({ key: 'hs:x:research' })
  expect(await lineAfter(ui, /^Rivals put export in the menu$/)).toBe('Two of three rivals do it.')
  // One section open at a time: the «?» of the open one, and those of the rows above the toggles.
  const keys = (await ui.findAll({ type: 'Button' })).map(x => String((x as { key?: string }).key))
  for (const key of ['q:t:x:research', 'q:t:x:goal', 'q:t:x:next', 'q:t:x:stop']) expect(keys).toContain(key)
  expect(keys.filter(k => k === 'q:t:x:risks')).toEqual([])
  // A text that changes drops the answer about the old one.
  await call({ op: 'stage', id: 'p', status: 'run', next: 'Show the prototype' })
  expect(await ui.find({ type: 'Text', text: /^The prototype shows the export button\.$/ })).toBeUndefined()
  // A row of the head that does not exist: refused, with the rows there are.
  const bad = JSON.stringify(await call({ op: 'explain', row: 't:x:bogus', text: 'x' }))
  expect(bad).toContain(JSON.stringify('op "explain": row t:x:bogus is no row of the task\'s head; those are t:x:sum|docs|away|risks|research|goal|next|stop.').slice(1, -1))
  // The title has none, nor a goal the task does not have: an answer to either would show nowhere.
  expect(JSON.stringify(await call({ op: 'explain', row: 't:x', text: 'x' }))).toContain('row t:x is no row of the task')
  await call({ op: 'plan', task: 'x', goal: '' })
  expect(JSON.stringify(await call({ op: 'explain', row: 't:x:goal', text: 'x' }))).toContain('task x has no goal to explain.')
  await ui.unmount()
  // The terminal has no «?» on the title either.
  const term = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await term.find({ key: 'q:t:x' })).toBeUndefined()
  expect(await term.find({ key: 'q:t:x:sum' })).toBeDefined()
  await term.unmount()
})

test('«?» on a decision of the head’s list: the answer and «explaining…» only where you asked; on the card once that place is gone', EN, async ($, on) => {
  const { call, sent } = await stepAway($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const LOG_ROW = /^\d\d:\d\d CSV first · Brief$/
  await ui.press({ key: 'hs:x:decu' })
  await ui.press({ key: 'q:log:d:x:a:D1' })
  await ui.input({ key: 'ex:log:d:x:a:D1', text: 'why CSV?', submit: true } as never)
  expect(sent.at(-1)).toContain('row="d:x:a:D1"')
  expect(await lineAfter(ui, LOG_ROW)).toBe('the agent is explaining…')
  // The same decision on its card: no «explaining…» there, you did not ask there.
  await ui.press({ key: 'open:s:x:a' })
  expect(await lineAfter(ui, /^\d\d:\d\d CSV first$/)).not.toBe('the agent is explaining…')
  await call({ op: 'explain', row: 'd:x:a:D1', text: 'CSV opens in every spreadsheet.' })
  expect(await lineAfter(ui, LOG_ROW)).toBe('CSV opens in every spreadsheet.')
  // Shown once: not again on the card.
  expect(await lineAfter(ui, /^\d\d:\d\d CSV first$/)).not.toBe('CSV opens in every spreadsheet.')
  expect((await linesOf(ui)).filter(x => x === 'CSV opens in every spreadsheet.').length).toBe(1)
  expect(await ui.find({ type: 'Text', text: /^the agent is explaining…$/ })).toBeUndefined()
  // Once the list is closed, the answer shows on its card.
  await ui.press({ key: 'hs:x:decu~1' })
  expect(await ui.find({ key: 'dlog:d:x:a:D1' })).toBeUndefined()
  expect(await lineAfter(ui, /^\d\d:\d\d CSV first$/)).toBe('CSV opens in every spreadsheet.')
  await ui.unmount()
})

test('«?» answers go with what they were about: the away line’s with its absence, the next stop’s with that stop; the documents line’s and the goal’s with a change', EN, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'x', title: 'Export', summary: 'Export to CSV.', stages: [{ id: 'a', name: 'Brief' }, { id: 's1', name: 'Pick a format', stop: true }, { id: 'p', name: 'Prototype' }, { id: 's2', name: 'Sign-off', stop: true }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'note', kind: 'decision', text: 'one file per export', by: 'agent' })
  await call({ op: 'stage', id: 'a', status: 'done', text: 'brief v1' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await awayTitle(ui)).toBeDefined()
  await call({ op: 'explain', row: 't:x:away', text: 'While you were out the brief was finished.' })
  await call({ op: 'explain', row: 't:x:stop', text: 'You pick CSV or Excel.' })
  await drawn(ui, /^While you were out the brief was finished\.$/)
  await drawn(ui, /^You pick CSV or Excel\.$/)
  // Read, then away again while the agent moves on to the next stop: neither answer stays.
  await ui.press({ key: 'away-hide' })
  await $.prompt.submit({ text: 'ok, thanks' } as never)
  await clock.advance(60_000)
  await $.prompt.submit({ text: 'lunch' } as never)
  await call({ op: 'stage', id: 's1', status: 'done', text: 'CSV' }, HOUR)
  await call({ op: 'stage', id: 'p', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'export button in the menu', by: 'agent' })
  await clock.advance(60_000)
  expect(await awayTitle(ui)).toBeDefined()
  await drawn(ui, /^⏸ Your next decision — stage “Sign-off”$/)
  expect(await ui.find({ type: 'Text', text: /^While you were out the brief was finished\.$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^You pick CSV or Excel\.$/ })).toBeUndefined()
  await ui.unmount()
  // In the model: the away answer goes on «mark as read» and with a return; the documents line's with a document; the
  // goal's with a new goal, not with a new result; the stop's once another stop is next.
  const { b } = steps([{ op: 'plan', task: 'x', title: 'Export', goal: 'One export', stages: [{ id: 'a', name: 'Brief' }, { id: 's1', name: 'Pick a format', stop: true }, { id: 's2', name: 'Sign-off', stop: true }] }])
  const asked = steps(
    [
      { op: 'explain', row: 't:x:away', text: 'away' },
      { op: 'explain', row: 't:x:docs', text: 'docs' },
      { op: 'explain', row: 't:x:stop', text: 'stop' },
      { op: 'explain', row: 't:x:goal', text: 'goal' },
    ],
    b,
  ).b
  const x = (bb: Board) => bb.tasks[0]!
  expect(x(markRead(asked, 'x', DAY(11, 0))).explains?.away).toBeUndefined()
  const gone = { ...asked, tasks: [{ ...x(asked), seenAt: DAY(9, 0), feed: [{ at: DAY(10, 0), kind: 'done' as const, text: '✓ “Brief” done' }] }] }
  const back = x(userActs(gone, ['x'], DAY(11, 0), DAY(9, 0), true))
  expect([back.backAt, back.explains?.away]).toEqual([DAY(11, 0), undefined])
  expect(x(apply(asked, { op: 'doc', id: 'brief', name: 'Brief' }, DAY(11, 0)).board).explains?.docs).toBeUndefined()
  expect(x(apply(asked, { op: 'plan', task: 'x', goal: 'Every report exports' }, DAY(11, 0)).board).explains?.goal).toBeUndefined()
  expect(x(apply(asked, { op: 'plan', task: 'x', goal: 'One export', result: 'C:/r/x.md' }, DAY(11, 0)).board).explains?.goal).toBe('goal')
  expect(x(apply(asked, { op: 'stage', id: 'a', status: 'run' }, DAY(11, 0)).board).explains?.stop).toBe('stop')
  expect(x(apply(asked, { op: 'stage', id: 's1', status: 'done', text: 'CSV' }, DAY(11, 0)).board).explains?.stop).toBeUndefined()
})

// ── Drawing, timers and writes ───────────────────────────────────────────────

test('a drawing that fails keeps the last one under a line that says so', EN, async ($, on) => {
  // The panel's own state written broken: the drawing throws on it.
  let isBroken = false
  on('state.set', (_, e, next) => {
    const x = e as { key: string; value: { shape?: string; value?: object } }
    return next(isBroken && x.key === 'ui' ? ({ ...x, value: { ...x.value, value: { expanded: 7 } } } as never) : e)
  })
  const { call } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^Feature$/)
  expect(await ui.find({ type: 'Text', text: /did not update/ })).toBeUndefined()
  isBroken = true
  await ui.press({ key: 'legend' })
  await drawn(ui, /^The map did not update: a drawing error$/)
  await drawn(ui, /^Feature$/)
  // /map puts the panel's state back to its default view: drawn afresh.
  isBroken = false
  await $.command.run({ command: 'map', args: '' } as never)
  expect(await ui.find({ type: 'Text', text: /did not update/ })).toBeUndefined()
  await drawn(ui, /^Feature$/)
  await ui.unmount()
})

test('the first drawing that fails says the map could not be drawn', EN, async ($, on) => {
  on('state.set', (_, e, next) => {
    const x = e as { key: string; value: { shape?: string; value?: object } }
    return next(x.key === 'ui' ? ({ ...x, value: { ...x.value, value: { expanded: 7 } } } as never) : e)
  })
  const { call } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await $.command.run({ command: 'map', args: '' } as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, /^The map could not be drawn/)
  expect(await ui.find({ type: 'Text', text: /did not update/ })).toBeUndefined()
  await ui.unmount()
})

test('the minute timer moves the pane’s time only while a task is on the board, and stops when the session ends', EN, async ($, on) => {
  on('session.end', (_, e) => ({ sessionId: (e as { sessionId: string }).sessionId }) as never)
  const state = watchState(on)
  const { call, clock } = await startPane($, on, DAY(9, 0))
  const n0 = state.count('now')
  await clock.advance(3 * 60_000)
  expect(state.count('now')).toBe(n0)
  await call(FEATURE, 30_000)
  await clock.advance(2 * 60_000)
  expect({ writes: state.count('now') - n0, now: state.last.get('now') }).toEqual({ writes: 2, now: DAY(9, 5) })
  const n1 = state.count('now')
  await $.session.end({ reason: 'other', sessionId: 's', resume: false } as never)
  await clock.advance(3 * 60_000)
  expect(state.count('now')).toBe(n1)
})

test('opening a head section is one write', EN, async ($, on) => {
  const state = watchState(on)
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ ...FEATURE, risks: 'old docs' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const before = ['ui', 'board', 'live', 'now'].map(state.count)
  await ui.press({ key: 'hs:f:risks' })
  await drawn(ui, /^old docs$/)
  const writes = (k: string, i: number) => state.count(k) - before[i]!
  expect({ ui: writes('ui', 0), board: writes('board', 1), live: writes('live', 2), now: writes('now', 3) }).toEqual({ ui: 1, board: 0, live: 0, now: 0 })
  await ui.unmount()
})

test('the desktop pane’s leap to the end right after a press is put back; a later long move passes', EN, async ($, on) => {
  const moves: number[] = []
  on('ui.scroll', (_, e) => {
    moves.push(e.offset)
    return {} as never
  })
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call(FEATURE)
  await call({ op: 'stage', id: 'research', status: 'run' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const scroll = (offset: number, by: number, origin: { kind: 'person' } | { kind: 'plugin'; plugin: string }) =>
    $.ui.scroll({ component: 'Pane', requestId: PANE.requestId, offset, by, bodyRows: 20, contentRows: 80, origin } as never)
  // The person scrolls to row 12, then opens a card: the pane throws the window to the end (row 60).
  await scroll(12, 12, { kind: 'person' })
  await ui.press({ key: 'legend' })
  await scroll(60, 48, { kind: 'person' })
  expect(moves.slice(-1)[0]).toBe(12)
  // A second after the press, the same long move is the person's own.
  await clock.advance(1_000)
  await scroll(60, 48, { kind: 'person' })
  // A short move right after a press passes too.
  await ui.press({ key: 'legend~1' })
  await scroll(16, 4, { kind: 'person' })
  expect(moves.slice(-2).join()).toBe('60,16')
  await ui.unmount()
})

test('a row with «→» pressed below the top: each leap of the pane after the press is put back, and the jump asked again; a new press forgets it', EN, async ($, on) => {
  const moves: number[] = []
  on('ui.scroll', (_, e) => {
    moves.push(e.offset)
    return {} as never
  })
  // The jump asked again: the wait the pane asks for it (the clock's other waits are of other lengths). The test
  // harness moves no window for the mod's own scroll, so the count of these waits is what shows.
  const again: number[] = []
  on('clock.after', { ms: 1 }, (_, e, next) => {
    again.push(e.ms)
    return next(e)
  })
  const { call, clock } = await stepAway($, on)
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const scroll = (offset: number, by: number) =>
    $.ui.scroll({ component: 'Pane', requestId: PANE.requestId, offset, by, bodyRows: 20, contentRows: 80, origin: { kind: 'person' } } as never)
  await ui.press({ key: 'hs:x:decu' })
  await clock.advance(1_000)
  await scroll(12, 12)
  // Your decision in the head's list: the press takes the window to it on its stage’s card; then the pane throws the
  // window to the end, which is put back where the press found it, and the jump is asked again from there.
  await ui.press({ key: 'dlog:d:x:a:D1' })
  await scroll(60, 48)
  expect(moves.slice(-1)[0]).toBe(12)
  expect(again).toEqual([1])
  // Another leap of the same press: the same again.
  await scroll(60, 48)
  expect(moves.slice(-1)[0]).toBe(12)
  expect(again).toEqual([1, 1])
  // A press that moves nothing (the legend’s toggle): its leap is put back, and the jump before it is not asked again.
  await clock.advance(1_000)
  await ui.press({ key: 'legend' })
  await scroll(60, 48)
  expect(moves.slice(-1)[0]).toBe(12)
  expect(again).toEqual([1, 1])
  // A decision «while you were away» unfolds: its move is asked again after its leap too.
  await clock.advance(1_000)
  await ui.press({ key: 'awaydec:x' })
  await clock.advance(1_000)
  await ui.press({ key: 'away-chg:D3' })
  await scroll(60, 48)
  expect(again).toEqual([1, 1, 1])
  // The person's own scrolls a while after the press are theirs: nothing is asked again, a long one neither.
  await clock.advance(1_000)
  await scroll(20, 3)
  await scroll(60, 40)
  expect(again).toEqual([1, 1, 1])
  // A jump with no leap after it, then the legend a moment later: the legend’s leap asks for no old jump.
  await clock.advance(1_000)
  const mine = (await ui.findAll({ type: 'Button' })).map(x => String((x as { key?: string }).key ?? x.props.key ?? '')).find(k => k.startsWith('dlog:d:x:a:D1'))!
  await ui.press({ key: mine })
  await clock.advance(300)
  await ui.press({ key: (await ui.findAll({ type: 'Button' })).map(x => String((x as { key?: string }).key ?? x.props.key ?? '')).find(k => k.startsWith('legend'))! })
  await scroll(60, 48)
  expect(again).toEqual([1, 1, 1])
  // Another task's row, and «The agent is in “…” →» back: each takes the window to the top of the task it shows, and
  // asks it again after the pane's leap.
  await call({ op: 'plan', task: 'y', title: 'Import', stages: [{ id: 'i', name: 'Map columns' }] })
  await clock.advance(1_000)
  await ui.press({ key: (await ui.findAll({ type: 'Button' })).map(x => String((x as { key?: string }).key ?? x.props.key ?? '')).find(k => k.startsWith('others'))! })
  await clock.advance(1_000)
  await ui.press({ key: 'task:x' })
  await scroll(60, 48)
  expect(again).toEqual([1, 1, 1, 1])
  await clock.advance(1_000)
  await ui.press({ key: 'back' })
  await scroll(60, 48)
  expect(again).toEqual([1, 1, 1, 1, 1])
  await ui.unmount()
})

// ── Languages ────────────────────────────────────────────────────────────────

test('languages: plural forms, the language a setting names, every table complete', () => {
  // Russian and Ukrainian: 1, 21 one; 2–4, 22–24 few; the rest many.
  expect([1, 21, 101, 2, 4, 22, 24, 5, 11, 12, 14, 0, 111].map(n => pluralCategory('ru', n)).join()).toBe(
    'one,one,one,few,few,few,few,many,many,many,many,many,many',
  )
  expect(pluralCategory('uk', 3)).toBe('few')
  expect([1, 2, 4, 5, 0].map(n => pluralCategory('cs', n)).join()).toBe('one,few,few,other,other')
  expect([1, 0, 2].map(n => pluralCategory('en', n)).join()).toBe('one,other,other')
  expect([0, 1, 2].map(n => pluralCategory('fr', n)).join()).toBe('one,one,other')
  expect([1, 2].map(n => pluralCategory('ja', n)).join()).toBe('other,other')

  // The mod's own option wins; with `auto`, Claude Code's `language` setting, then the system's locale, then English.
  expect(resolveLang('ru', 'English', 'en-US')).toBe('ru')
  expect(resolveLang('auto', 'Russian', 'en-US')).toBe('ru')
  expect(resolveLang('auto', 'russian', undefined)).toBe('ru')
  expect(resolveLang('auto', 'pt-BR', 'en-US')).toBe('pt')
  expect(resolveLang('auto', 'Brazilian Portuguese', undefined)).toBe('pt')
  expect(resolveLang('auto', '简体中文', undefined)).toBe('zh')
  expect(resolveLang('auto', 'Klingon', 'de-DE')).toBe('de')
  expect(resolveLang('auto', undefined, 'uk-UA')).toBe('uk')
  expect(resolveLang('auto', 'Klingon', 'nl-NL')).toBe('en')
  expect(resolveLang(undefined, undefined, undefined)).toBe('en')
  expect(resolveLang('xx', undefined, 'fr-FR')).toBe('fr')

  // A table for each language the mod lists, in its order; each has every key of the English one, of the same kind
  // (the places to fill: see the test of every form).
  expect(Object.keys(TABLES)).toEqual([...LANGS])
  for (const [lang, table] of Object.entries(ANY_TABLES)) {
    for (const [key, value] of Object.entries(en)) {
      const own = table[key]
      expect(`${lang} ${key} ${typeof own}`).toBe(`${lang} ${key} ${typeof value}`)
      if (lang === 'ru' && typeof own === 'object') {
        expect(`${key} ${Object.keys(own as object).sort().join()}`).toBe(`${key} few,many,one,other`)
      }
    }
    expect(Object.keys(table).filter(k => !(k in en)).join()).toBe('')
  }
})

test('clock times in English: the time stays 24-hour, the date and the words come from the table', () => {
  const local = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).getTime()
  const now = local(23, 10, 0)
  const stage = (s: Partial<Stage>): Stage => ({ id: 's', name: 'S', status: 'done', agents: [], items: [], ...s })
  setLang('en')
  expect(clockOf(local(23, 9, 12), now)).toBe('09:12')
  expect(clockOf(local(22, 23, 40), now)).toBe('23:40, Dec 22')
  expect(timesText(stage({ status: 'run', startedAt: local(23, 9, 12) }), now)).toBe('since 09:12')
  expect(timesText(stage({ endedAt: local(23, 9, 40) }), now)).toBe('until 09:40')
  expect(timesText(stage({ startedAt: local(22, 23, 40), endedAt: local(23, 0, 15) }), now)).toBe('23:40, Dec 22 – 00:15')
  withLang('ru', () => {
    expect(timesText(stage({ endedAt: local(23, 9, 40) }), now)).toBe(ru['clock.until'].replace('{time}', '09:40'))
    expect(timesText(stage({ startedAt: local(22, 23, 40), endedAt: local(23, 0, 15) }), now)).toBe('23:40, 22.12 – 00:15')
  })
})

test('the model in English: the log speaks English, a decision with the legacy author value is the user’s, the map’s own closing is flagged', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = ok(b, i, at)
    b = r.board
    return r
  }
  step({ op: 'plan', task: 'p', title: 'Plan', stages: [{ id: 'a', name: 'Research' }, { id: 'b', name: 'Draft' }, { id: 'c', name: 'Review', cycle: true }] }, 1)
  step({ op: 'stage', id: 'a', status: 'run' }, 2)
  // Starting «Draft» closes «Research» for the agent: an entry of its own kind, told in the reply (in the reply's own words).
  const r = step({ op: 'stage', id: 'b', status: 'run' }, 3)
  const closing = r.feed.find(f => f.kind === 'closed')
  expect({ text: closing?.text, kind: closing?.kind, isWarn: closing?.isWarn }).toEqual({ text: '“Research” closed without a mark: “Draft” started', kind: 'closed', isWarn: true })
  expect(r.reply).toContain('The map also marked by itself: «Research» closed without a mark: «Draft» started.')
  step({ op: 'stage', id: 'b', status: 'done', text: 'first draft' }, 4)
  step({ op: 'round', id: 'c', verdict: 'REVISE', issues: 3 }, 5)
  step({ op: 'note', id: 'b', kind: 'decision', text: 'keep it short', by: 'po' }, 6)
  const feed = (b.tasks[0]?.feed ?? []).map(f => f.text)
  expect(feed).toContain('✓ “Draft” done')
  expect(feed).toContain('↻ “Review”, round 1: REVISE, major issues: 3')
  expect(feed).toContain('decision: keep it short')
  expect(b.tasks[0]?.stages[1]?.items[0]?.by).toBe('user')
  const wait = apply(b, { op: 'stage', id: 'c', status: 'wait' }, 7)
  expect(wait.reply).toContain('what you need from the user')
})

test('the pane in English: heads with no count of deviations, pills, sections, the request, the log, the legend', EN, async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  const sent: string[] = []
  const opened: string[] = []
  on('command.register', (_, e) => {
    opened.push(`command: ${(e as { description?: string }).description}`)
    return { value: { command: 'map' } } as never
  })
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', (_, e) => {
    opened.push(`pane: ${(e as { title?: string }).title}`)
    return { value: { isPlaced: true } } as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', (_, e) => $.tool.run(e))
  on('prompt.submit', (_, e) => {
    sent.push(e.text)
    return { text: e.text } as never
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  expect(opened).toContain('pane: Work progress')
  expect(opened.some(x => x.startsWith('command: Open the progress map'))).toBe(true)

  const empty = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(empty, /^No map yet: the agent draws one itself/)
  await empty.press({ key: 'refresh' })
  expect(sent[0]).toContain('Check the progress map against the work.')
  await empty.unmount()

  const call = async (input: Record<string, unknown>) => {
    await clock.advance(60_000)
    return $.tool.call({ tool: TOOL, tool_use_id: `t${Math.random()}`, ...input } as never)
  }
  await call({
    op: 'plan',
    task: 'guide',
    title: 'User guide',
    stages: [
      { id: 'research', name: 'Research' },
      { id: 'draft', name: 'Draft' },
      { id: 'review', name: 'Review', cycle: true, maxRounds: 3 },
      { id: 'facts', name: 'Fact check' },
      { id: 'variants', name: 'Variants' },
      { id: 'pick', name: 'Your pick' },
    ],
  })
  await call({ op: 'stage', id: 'research', status: 'done', text: '14 sources' })
  await call({ op: 'stage', id: 'draft', status: 'done', text: 'first version' })
  await call({ op: 'stage', id: 'review', status: 'run' })
  await call({ op: 'round', id: 'review', verdict: 'REVISE', issues: 6 })
  await call({ op: 'note', kind: 'decision', text: 'a spot check in place of round 4', why: '5 major left', rejected: 'a full round', by: 'agent' })
  await call({ op: 'stage', id: 'variants', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'pick a variant' })

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /deviations? from the plan/ })).toBeUndefined()
    await drawn(ui, /! not marked/)
    await drawn(ui, /Needed from you · 1/)
    await drawn(ui, /^NOW$/)
    await drawn(ui, /^DONE$/)
    // Done: «Research» and «Draft»; «Review», which the map closed when «Variants» began, is counted apart, and hollow
    // on the bar.
    await drawn(ui, /^stages done: 2 of 6, closed without a mark: 1$/)
    if (surface === 'desktop') {
      const bar = String((await ui.findAll({ type: 'Svg' })).find(x => String(x.props.alt).startsWith('stages done:'))?.props.source ?? '')
      expect([bar.match(new RegExp(`fill="${GREEN}"`, 'g'))?.length, bar.match(new RegExp(`fill="none" stroke="${GREEN}"`, 'g'))?.length]).toEqual([2, 1])
    }
    await ui.unmount()
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const sign = (await ui.find({ type: 'Svg' })) as { props?: { alt?: string } } | undefined
  expect(sign?.props?.alt).toBe('waiting for you')
  await ui.press({ key: 'open:s:guide:review' })
  await drawn(ui, /^ROUNDS$/)
  await drawn(ui, /Round 1 · REVISE · 6 major issues/)
  // Under the agent's heading, the decision alone: no author before it (a time this test's clock never shows).
  expect(await linesFrom(ui, /^THE AGENT DECIDED ON ITS OWN · 1$/, 2)).toEqual(['THE AGENT DECIDED ON ITS OWN · 1', 'a spot check in place of round 4 · why: 5 major left'])
  expect(await ui.find({ type: 'Text', text: /The agent decided: / })).toBeUndefined()
  // With no options, why the others lost is a line of its own under the decision.
  await drawn(ui, /^rejected because: a full round$/)
  await ui.press({ key: 'open:s:guide:facts' })
  await drawn(ui, /^the agent did not mark this stage and moved on to the next$/)
  await ui.press({ key: 'feed:guide' })
  await drawn(ui, /min ago · ✓ “Research” done/)
  await drawn(ui, /min ago · ↻ “Review”, round 1: REVISE, major issues: 6/)
  await ui.press({ key: 'legend' })
  await drawn(ui, /^review loop: /)
  // «?» asks in English, with the row's id the agent answers to.
  await ui.press({ key: 'q:s:guide:research' })
  await ui.input({ key: 'ex:s:guide:research', text: 'what is research here?', submit: true } as never)
  expect(sent[1]).toBe(
    'Explain the map row “Research”, question: “what is research here?”. Answer in the panel in one or two plain lines: progress op="explain", row="s:guide:research"; more fully in the chat.',
  )
  await drawn(ui, /^the agent is explaining…$/)
  await ui.unmount()

  // /map refresh, the other word for sync, answers in English.
  const r = await $.command.run({ command: 'map', args: 'refresh', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } } as never)
  await clock.advance(10)
  expect(JSON.stringify(r)).toContain('asked the agent to build it or review it')
  expect(sent[2]).toContain('Check the progress map')
})

test('auto: the language Claude Code’s own setting names', { options: { language: 'auto' } }, async ($, on) => {
  mock.clock(on, { now: 1_000_000 })
  on('settings.read', () => ({ value: { language: 'Russian' } }) as never)
  on('command.register', () => ({ value: { command: 'map' } }))
  on('tool.register', () => ({ value: { tool: 'progress' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: new RegExp(`^${literal(ru['empty.text'])}`) })).toBeDefined()
  await ui.unmount()
})

test('in Russian: the toggles of your decisions and the agent’s, the «N earlier» toggle, the documents line', { options: { language: 'ru' } }, async ($, on) => {
  // What the agent writes stays English here: the test checks the interface's own words.
  const { call, clock } = await startPane($, on, DAY(14, 0))
  await call({ op: 'plan', task: 'r', title: 'Feature', stages: [{ id: 'a', name: 'Brief' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  for (let k = 0; k < 3; k++) await call({ op: 'note', kind: 'decision', text: `yours ${k}`, by: 'user' })
  // You write and step away: what the agent decides meanwhile is new.
  await $.prompt.submit({ text: 'off for a while' } as never)
  await clock.advance(10 * 60_000)
  for (let k = 0; k < 7; k++) await call({ op: 'note', kind: 'decision', text: `agent's ${k}`, by: 'agent' })
  await call({ op: 'doc', id: 'brief', name: 'Brief', status: 'done', verdict: 'PASS' })
  await call({ op: 'doc', id: 'proto', name: 'Prototype', status: 'run' })
  await call({ op: 'doc', id: 'spec', name: 'Spec' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ key: 'hs:r:decu' }))?.props.label).toBe('Ваши решения · 3 ▸')
  expect((await ui.find({ key: 'hs:r:deca' }))?.props.label).toBe('Решения агента · 7 · 7 новых ▸')
  await drawn(ui, /^Brief ✓ ревью PASS · Prototype — в работе · Spec — ещё нет$/)
  await ui.press({ key: 'hs:r:decu' })
  await drawn(ui, /^14:0\d yours 2 · Brief$/)
  await ui.press({ key: 'hs:r:deca' })
  await drawn(ui, /^14:22 agent's 6 · Brief$/)
  await ui.press({ key: 'hs:r:deca~1' })
  // Back, and on in the chat 10 minutes later: read. Away again, the agent's next decision alone is new.
  await $.prompt.submit({ text: 'back' } as never)
  await clock.advance(10 * 60_000)
  await $.prompt.submit({ text: 'go on' } as never)
  await clock.advance(10 * 60_000)
  await call({ op: 'note', kind: 'decision', text: "agent's 7", by: 'agent' })
  expect((await ui.find({ key: 'hs:r:deca~2' }))?.props.label).toBe('Решения агента · 8 · 1 новое ▸')
  await ui.press({ key: 'hs:r:deca~2' })
  expect((await ui.find({ key: 'jr:r' }))?.props.label).toBe('Ещё 7 раньше ▾')
  await ui.press({ key: 'open:s:r:a' })
  await drawn(ui, /^14:03 yours 0$/)
  expect(await ui.find({ type: 'Text', text: /Вы решили: / })).toBeUndefined()
  await ui.unmount()
})

test('in Russian: replaced decisions, a challenge, options, what the review fixed, what changed while you were away', { options: { language: 'ru' } }, async ($, on) => {
  const { call, clock } = await startPane($, on, DAY(9, 0))
  // What the agent writes stays English here: the test checks the interface's own words.
  await call({ op: 'plan', task: 'r', title: 'Cache', stages: [{ id: 'a', name: 'Design' }, { id: 'v', name: 'Review', cycle: true }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: 'decision 1', by: 'agent', options: [{ label: 'an hour', chosen: true }, { label: 'a day' }] })
  for (let k = 2; k <= 5; k++) await call({ op: 'note', kind: 'decision', text: `decision ${k}`, by: 'agent' })
  await $.prompt.submit({ text: 'here' } as never)
  await clock.advance(20 * 60_000)
  await call({ op: 'stage', id: 'v', status: 'run' })
  await call({ op: 'round', id: 'v', verdict: 'REVISE', checked: 'the cache design', who: 'two reviewers', fixed: 'both gaps closed', disputes: ['D5'] })
  for (let k = 1; k <= 4; k++) await call({ op: 'note', id: 'a', kind: 'decision', text: `new ${k}`, by: 'agent', replaces: `D${k}` })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // The round says what was fixed: no «fixes pending» beside it.
  await drawn(ui, /^«Review»: REVISE после 1 круга$/)
  await drawn(ui, /^Решения: агент — 4 · заменено — 4 · оспорено — 1 ▸$/)
  // Unfolded: every one of them, what replaced what and the one still challenged.
  await ui.press({ key: 'awaydec:r' })
  expect((await ui.find({ key: 'awaydec:r~1' }))?.props.label).toBe('Решения: агент — 4 · заменено — 4 · оспорено — 1 ▾')
  for (let k = 1; k <= 4; k++) await drawn(ui, new RegExp(`^«new ${k}» · вместо: «decision ${k}»$`))
  await drawn(ui, /^decision 5$/)
  // The agent's list in the head: the challenged one in sight, the replaced ones behind their own toggle.
  expect((await ui.find({ key: 'hs:r:deca' }))?.props.label).toBe('Решения агента · 5 · 4 новых · оспорено — 1 ▸')
  await ui.press({ key: 'hs:r:deca' })
  await drawn(ui, /^09:07 decision 5 · Design · оспорено на ревью$/)
  expect((await ui.find({ key: 'jrx:r:agent' }))?.props.label).toBe('Заменённые решения · 4 ▸')
  await ui.press({ key: 'jrx:r:agent' })
  await drawn(ui, /^09:06 decision 4 · Design · заменено в 09:33 на «new 4»$/)
  // A row of «while you were away» opens the card and marks the new decision there.
  await ui.press({ key: 'away-chg:D4' })
  expect(await ui.find({ key: 'at:d:r:a:D9' })).toBeDefined()
  expect(await linesFrom(ui, /^АГЕНТ РЕШИЛ САМ · 9 · 4 НОВЫХ$/, 3)).toEqual(['АГЕНТ РЕШИЛ САМ · 9 · 4 НОВЫХ', '✦', '09:33 new 4 · вместо: «decision 4»'])
  await drawn(ui, /^09:06 decision 4 · заменено в 09:33 на «new 4»$/)
  await drawn(ui, /^09:03 decision 1 · заменено в 09:30 на «new 1»$/)
  expect((await ui.find({ key: 'opt:d:r:a:D1' }))?.props.label).toBe('Варианты · 2 ▸')
  // Under the round, only what was fixed: not what was checked or who checked it.
  await ui.press({ key: 'open:s:r:v' })
  await drawn(ui, /^исправлено: both gaps closed$/)
  expect(await ui.find({ type: 'Text', text: /проверяли|кто: / })).toBeUndefined()
  await ui.unmount()
})

test('in Russian: the summary, risks, known approaches, the next stop, the list’s badge and your form answers', { options: { language: 'ru' } }, async ($, on) => {
  on('tool.run', { tool: 'TodoWrite' }, () => ({ result: { oldTodos: [], newTodos: [] } }) as never)
  on('tool.run', { tool: 'AskUserQuestion' }, (_, e) =>
    ({ result: { questions: (e as { questions?: unknown }).questions, answers: { 'Which format?': 'Both' } } }) as never,
  )
  const { call } = await startPane($, on, DAY(9, 0))
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await $.tool.run({
    tool: 'TodoWrite',
    tool_use_id: 'w1',
    todos: [
      { content: 'Read the code', status: 'in_progress', activeForm: 'Reading the code' },
      { content: 'Fix it', status: 'pending', activeForm: 'Fixing it' },
    ],
  } as never)
  // Nothing typed yet: the list's own title, and no badge that would say it twice.
  await drawn(ui, /^Список дел агента$/)
  expect(await ui.find({ type: 'Text', text: /собрано из списка дел агента/ })).toBeUndefined()
  await call({
    op: 'plan',
    task: 'r',
    title: 'Guide',
    summary: 'A short guide; the wiki first.',
    risks: 'old docs',
    research: 'Others keep the guide in the app',
    researchUrl: 'https://example.com/r',
    stages: [
      { id: 'a', name: 'Research' },
      { id: 'b', name: 'Pick a base', stop: true },
    ],
  })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await $.tool.run({
    tool: 'AskUserQuestion',
    tool_use_id: 'f1',
    questions: [{ question: 'Which format?', header: 'Format', multiSelect: false, options: [{ label: 'CSV' }, { label: 'Both' }] }],
  } as never)
  await drawn(ui, /^обновлено 09:01$/)
  await drawn(ui, /^⏸ Ваше следующее решение — этап «Pick a base»$/)
  expect(await ui.find({ type: 'Text', text: /собрано из списка дел агента/ })).toBeUndefined()
  await ui.press({ key: 'hs:r:risks' })
  await drawn(ui, /^old docs$/)
  expect((await ui.find({ key: 'hs:r:risks~1' }))?.props.label).toBe('Риски ▾')
  await ui.press({ key: 'hs:r:research' })
  await drawn(ui, /^Others keep the guide in the app · ресерч$/)
  await ui.press({ key: 'open:s:r:a' })
  await drawn(ui, /^ВАШИ ОТВЕТЫ В ФОРМАХ$/)
  await drawn(ui, /^Which format\? — Both$/)
  await ui.unmount()
})

test('a few texts checked word for word', () => {
  expect({
    ukChallenged: uk['decision.challenged'],
    ukAhead: uk['doc.ahead'],
    enDecisions: en['head.decisions'],
    deDecisions: de['head.decisions'],
    // The question was marked as answered, not an answer recorded.
    ukAnswered: uk['feed.needAnswered'],
    frAnswered: fr['feed.needAnswered'],
  }).toEqual({
    ukChallenged: 'оскаржено на рев’ю',
    ukAhead: 'ще ні',
    enDecisions: 'Decisions: {list}',
    deDecisions: 'Entscheidungen: {list}',
    ukAnswered: 'позначено, що на питання відповіли: {text}',
    frAnswered: 'question marquée comme ayant reçu une réponse\u00a0: {text}',
  })
  // Buttons and toggles start with a capital in every language.
  const lower = Object.entries(TABLES).flatMap(([lang, table]) =>
    (['away.read', 'decision.options', 'journal.replaced', 'ahead.collapse', 'head.summaryMore', 'legend.title'] as const)
      .filter(k => /^\p{Ll}/u.test(table[k]))
      .map(k => `${lang}:${k}`),
  )
  expect(lower).toEqual([])
})

test('Cyrillic only where it belongs: the Russian and Ukrainian tables; none in the other nine, the tool’s description or its schema', () => {
  // What the modules hand out at run time: every table but the Russian and Ukrainian ones, the tool's description and
  // its schema.
  const CYRILLIC = /[\u0400-\u04FF]/
  const bad = Object.entries(TABLES)
    .filter(([lang]) => lang !== 'ru' && lang !== 'uk')
    .flatMap(([lang, d]) =>
      Object.entries(d)
        .filter(([, v]) => CYRILLIC.test(typeof v === 'string' ? v : JSON.stringify(v)))
        .map(([k]) => `${lang}:${k}`),
    )
  expect(bad.join()).toBe('')
  expect(CYRILLIC.test(DESCRIPTION) || CYRILLIC.test(JSON.stringify(SCHEMA))).toBe(false)
  // The Russian and Ukrainian tables are in their own script.
  expect([ru['away.read'], uk['away.read']].every(x => CYRILLIC.test(x))).toBe(true)
})

test('in Russian and Ukrainian a stage is named with the word for «stage» unless it heads a label; a task with the word for «task»', () => {
  const texts = (v: unknown): string[] => (typeof v === 'string' ? [v] : Object.values(v as object).map(String))
  for (const [table, word] of [
    [ru, /этап/i],
    [uk, /етап/i],
  ] as const) {
    const bare = Object.entries(table)
      .filter(([k]) => !k.startsWith('prompt.'))
      .flatMap(([k, v]) => texts(v).map(s => [k, s] as const))
      .filter(([, s]) => /\{(stage|next)\}/.test(s))
      .filter(([, s]) => [...s.matchAll(/\{(stage|next)\}/g)].some(m => !s.startsWith(`{${m[1]}}:`) && !word.test(s.slice(Math.max(0, m.index - 12), m.index))))
      .map(([k]) => k)
    expect([...new Set(bare)]).toEqual([])
  }
  expect(ru['top.agentIn']).toContain('задаче {task}')
  expect(uk['top.agentIn']).toContain('завданні {task}')
  withLang('ru', () => {
    expect(tn('away.review', 2, { stage: '«Brief review»', verdict: 'PASS' })).toBe('«Brief review»: PASS после 2 кругов')
  })
})

test('every form of every key has the places English has; every key counted has the forms its language needs, no others', () => {
  const placesOf = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join()
  const DATE_PARTS = ['{d}', '{dd}', '{m}', '{mm}', '{mon}']
  const issues: string[] = []
  for (const [lang, table] of Object.entries(ANY_TABLES)) {
    // The forms a language uses: what its rule gives for any count; «other» always.
    const used = new Set(['other', ...Array.from({ length: 201 }, (_, n) => pluralCategory(lang as never, n))])
    for (const [key, enValue] of Object.entries(en)) {
      const own = table[key]
      const enForms = typeof enValue === 'string' ? [enValue] : Object.values(enValue as object).map(String)
      const want = [...new Set(enForms.map(placesOf))].join('|')
      if (typeof own === 'string') {
        if (key === 'clock.date') {
          if (own.match(/\{\w+\}/g)?.some(x => !DATE_PARTS.includes(x))) issues.push(`${lang} ${key}`)
        } else if (placesOf(own) !== want) issues.push(`${lang} ${key}: ${placesOf(own)}`)
        continue
      }
      const forms = own as Record<string, string>
      for (const [form, s] of Object.entries(forms)) {
        if (placesOf(s) !== want) issues.push(`${lang} ${key}.${form}: ${placesOf(s)}`)
        if (!used.has(form)) issues.push(`${lang} ${key}.${form} unused`)
      }
      // A key English counts in one form only takes that form; any other, every form the language uses.
      const need = Object.keys(enValue as object).length === 1 ? ['other'] : [...used]
      for (const form of need) if (!(form in forms)) issues.push(`${lang} ${key}.${form} missing`)
    }
  }
  expect(issues).toEqual([])
})

test('lines of the head and the widget carry no colon of their own in any language: the program puts the one between head and text', () => {
  const HEAD_KEYS = [
    'head.taskDone',
    'head.taskLeft',
    'head.taskLeftWhy',
    'head.agentElsewhere',
    'head.agentWorking',
    'head.agentStopped',
    'head.agentIdle',
    'head.stageNotClosed',
    'time.ago',
    'time.justNow',
    'time.underMin',
    'time.min',
    'time.hour',
    'time.hourMin',
    'time.days',
  ]
  const bad = Object.entries(ANY_TABLES).flatMap(([lang, table]) =>
    HEAD_KEYS.filter(k => {
      const v = table[k]
      return (typeof v === 'string' ? [v] : Object.values(v as object).map(String)).some(s => /[:：]/.test(s))
    }).map(k => `${lang} ${k}`),
  )
  expect(bad).toEqual([])
  // The punctuation the program adds comes from the table: zh writes its own colon and semicolon.
  expect([zh['common.label'], zh['common.sep']]).toEqual(['{label}：', '；'])
})

test('texts in every language: the round line, the stopped agent, the question sent, a list inside a line, each language’s own marks', async () => {
  for (const [lang, d] of Object.entries(TABLES)) {
    // The round line has no arrow inside: an arrow ends a row that takes you elsewhere.
    expect(`${lang}: ${d['feed.roundEnd']} ${d['feed.roundEndIssues']}`).not.toContain('→')
    expect(d['halt.text']).toContain('{stage}')
    expect(d['prompt.explainQuestion']).toContain('{question}')
    // No full stop right after a time: «… 5 Min.. Schreiben …».
    withLang(lang as never, () => {
    })
  }
  expect([ja['common.comma'], zh['common.comma'], en['common.comma']]).toEqual(['、', '，', ', '])
  // Chinese: no space before a time or a moment, which may start with a word («刚刚», «不到1分钟»); none between a number
  // and its unit.
  expect([zh['head.agentStopped'], zh['decision.recordedAt']]).toEqual(['代理{ago}停止了', '于{time}记入进度图'])
  expect(Object.entries(zh).filter(([, v]) => typeof v === 'string' && /[^\s·}] \{(time|ago)\}/.test(v)).map(([k]) => k)).toEqual([])
  withLang('zh', () => {
    expect(t('head.agentStopped', { ago: t('time.justNow') })).toBe('代理刚刚停止了')
    expect([5 * 60_000, 2 * 3_600_000, 125 * 60_000, 3 * 86_400_000].map(duration)).toEqual(['5分钟', '2小时', '2小时5分钟', '3天'])
    expect(t('clock.since', { time: '09:12' })).toBe('09:12起')
  })
  // German: the stopped agent's line takes the dash the rest of the table uses.
  expect(de['halt.text']).toContain('Schreiben Sie in den Chat')
  expect(cs['journal.earlier']).toEqual({ one: 'Ještě {n} starší', few: 'Ještě {n} starší', other: 'Ještě {n} starších' })
  // French: one kind of space before a colon, a no-break space; none plain.
  const frTexts = Object.values(fr).flatMap(v => (typeof v === 'string' ? [v] : Object.values(v as object).map(String)))
  expect(frTexts.filter(x => / :|\u202f:/.test(x))).toEqual([])
  // The round line as the model writes it in Russian.
  const { last } = withLang('ru', () =>
    steps([
      { op: 'plan', task: 'p', title: 'Plan', stages: [{ id: 'rev', name: 'Review', cycle: true }] },
      { op: 'stage', id: 'rev', status: 'run' },
      { op: 'round', id: 'rev', verdict: 'REVISE', issues: 4 },
    ]),
  )
  expect(last.feed.map(f => f.text)).toEqual(['↻ этап «Review», круг 1: REVISE, крупных замечаний: 4'])
})

test('the documents line joins a document’s state and its review with the language’s own comma', { options: { language: 'ja' } }, async ($, on) => {
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'd', title: 'Docs', stages: [{ id: 'a', name: 'A' }] })
  await call({ op: 'doc', id: 'spec', name: 'Spec', status: 'run', verdict: 'REVISE' })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await drawn(ui, new RegExp(`^Spec — ${literal(ja['doc.run'])}、`))
  await ui.unmount()
})

for (const lang of LANGS) {
  test(`a web address in a request closed with its stage and answered later, and in a decision replaced: the quotes and the decision stay, each link opens the address as written, two pages of one site read apart (${lang})`, { options: { language: lang } }, async ($, on) => {
    const LOGO = 'https://example.com/logo.png'
    const OLD = 'https://example.com/old'
    const NEW = 'https://example.com/new'
    const table = ANY_TABLES[lang] as Record<string, string>
    const fill = (key: string, vars: Record<string, string>) => Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), table[key] ?? key)
    const q = (text: string) => fill('common.quoted', { text })
    /** A log line as the pane draws it: each address as its site, with «↗» outside a button. */
    const shown = (line: string, site: string) => [LOGO, OLD, NEW].reduce((s, u) => s.replaceAll(u, site), line)
    /** A decision and the one it replaced, pages of one site: each by its last segment, else both read «example.com». */
    const paged = (line: string, arrow: string) => line.replaceAll(NEW, `example.com/new${arrow}`).replaceAll(OLD, `example.com/old${arrow}`)
    const { call, clock } = await startPane($, on, DAY(9, 0))
    await call({ op: 'plan', task: 'r', title: 'Cache', summary: 'x', stages: [{ id: 'a', name: 'Design' }, { id: 'b', name: 'Spec' }] })
    await call({ op: 'stage', id: 'a', status: 'run' })
    await call({ op: 'note', kind: 'decision', text: `Use the layout at ${OLD}`, by: 'agent' })
    await call({ op: 'note', kind: 'need', text: `Send the logo ${LOGO}` })
    await $.prompt.submit({ text: 'going out' } as never)
    await clock.advance(30 * 60_000)
    await call({ op: 'stage', id: 'a', status: 'done', text: 'v1' })
    await call({ op: 'stage', id: 'b', status: 'run' })
    await call({ op: 'note', id: 'a', kind: 'decision', text: 'Logo — the round one', by: 'user' })
    await call({ op: 'note', kind: 'need_done', id: 'n1', ref: 'D2' })
    await call({ op: 'note', id: 'a', kind: 'decision', text: `Use the layout at ${NEW}`, by: 'agent', replaces: 'D1' })
    const closed = fill('feed.needClosed', { text: q(`Send the logo ${LOGO}`) })
    const answered = fill('feed.needAnsweredByUser', { text: q(`Send the logo ${LOGO}`), decision: q('Logo — the round one') })
    const instead = fill('away.changed', { new: q(`Use the layout at ${NEW}`), old: q(`Use the layout at ${OLD}`) })
    const changed = fill('feed.decisionChanged', { text: instead })
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    await ui.press({ key: 'feed:r' })
    await ui.press({ key: 'awayev:r' })
    await ui.press({ key: 'awaydec:r' })
    // The log: each line whole, its closing quotes and the decision after the address.
    for (const line of [closed, answered]) await drawn(ui, new RegExp(` · ${literal(shown(line, 'example.com ↗'))}$`))
    await drawn(ui, new RegExp(` · ${literal(paged(changed, ' ↗'))}$`))
    // Every link opens an address exactly as the agent wrote it.
    const hrefs = (await ui.findAll({ type: 'Link' })).map(x => String(x.props.href))
    expect([...new Set(hrefs)].sort()).toEqual([LOGO, NEW, OLD])
    // The events of «while you were away», buttons: the site in plain text, the quotes kept.
    const labels = (await ui.findAll({ type: 'Button' })).map(x => String(x.props.label))
    expect([...[closed, answered].map(x => shown(x, 'example.com')), paged(instead, '')].filter(x => !labels.includes(x))).toEqual([])
    await ui.unmount()
  })
}

test('two pages of one site in a decision and the one it replaced: each shows its last segment, on the card, in the log and while you were away; an address with no such pair stays its site', EN, async ($, on) => {
  expect([
    pageOf('https://example.com/new'),
    pageOf('https://github.com/org/repo/pull/12'),
    pageOf('https://editor.example.io/?file=spend%2Fprototype-tiers-v2.jsx'),
    pageOf('https://www.example.com/'),
  ]).toEqual(['example.com/new', 'github.com/…/12', 'editor.example.io/…/prototype-tiers-v2.jsx', 'example.com'])
  expect([...sameSiteAddresses('at https://example.com/old', 'at https://example.com/new', 'and https://other.org/x')]).toEqual([
    'https://example.com/old',
    'https://example.com/new',
  ])
  expect(sameSiteAddresses('at https://example.com/a', 'still https://example.com/a').size).toBe(0)
  const OLD = 'https://example.com/old'
  const NEW = 'https://example.com/new'
  const COPY = 'https://example.com/copy'
  const { call, clock } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'r', title: 'Cache', summary: 'x', stages: [{ id: 'a', name: 'Design' }, { id: 'b', name: 'Spec' }] })
  await call({ op: 'stage', id: 'a', status: 'run' })
  await call({ op: 'note', kind: 'decision', text: `Use the layout at ${OLD}`, by: 'agent' })
  await call({ op: 'note', kind: 'decision', text: `Keep the copy at ${COPY}`, by: 'agent' })
  await $.prompt.submit({ text: 'going out' } as never)
  await clock.advance(30 * 60_000)
  await call({ op: 'note', kind: 'decision', text: `Use the layout at ${NEW}`, by: 'agent', replaces: 'D1' })
  const links = async (ui: { findAll: (q: { type: string }) => Promise<{ text?: string; props: Record<string, unknown> }[]> }) =>
    [...new Set((await ui.findAll({ type: 'Link' })).map(x => `${x.text} → ${String(x.props.href)}`))].sort()
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'open:s:r:a' })
  await ui.press({ key: 'awaydec:r' })
  // The card: the old one and the one in force, each by its own page; the decision of no pair by its site.
  expect(await links(ui)).toEqual(['example.com ↗ → https://example.com/copy', 'example.com/new ↗ → https://example.com/new', 'example.com/old ↗ → https://example.com/old'])
  await drawn(ui, /^ · instead of: “Use the layout at example\.com\/old ↗”$/)
  await drawn(ui, /^ · replaced at \d\d:\d\d by “Use the layout at example\.com\/new ↗”$/)
  // While you were away, a button: the pages in plain text.
  expect((await ui.findAll({ type: 'Button' })).map(x => String(x.props.label))).toContain('“Use the layout at example.com/new” · instead of: “Use the layout at example.com/old”')
  await ui.press({ key: 'feed:r' })
  await drawn(ui, / · decision changed: “Use the layout at example\.com\/new ↗” · instead of: “Use the layout at example\.com\/old ↗”$/)
  await drawn(ui, / · decision: Keep the copy at example\.com ↗$/)
  await ui.unmount()
})

test('an address glued to the words after it ends where the address does: Chinese, Japanese and Korean words, backticks, quotes, marks around a word', () => {
  for (const [text, url, rest] of [
    ['ロゴ https://example.com/logo.pngを送ってください', 'https://example.com/logo.png', 'を送ってください'],
    ['请查看https://example.com/a的设计', 'https://example.com/a', '的设计'],
    ['로고 파일 https://example.com/logo.png을 보내 주세요', 'https://example.com/logo.png', '을 보내 주세요'],
    ['https://github.com/org/repo/pull/12에서 확인해 주세요', 'https://github.com/org/repo/pull/12', '에서 확인해 주세요'],
    ['Check `https://example.com/api` first', 'https://example.com/api', '` first'],
    ["See 'https://example.com/a' now", 'https://example.com/a', "' now"],
    ['Open **https://example.com/a** now', 'https://example.com/a', '** now'],
    ['Open _https://example.com/a_ or ~https://example.com/b~', 'https://example.com/a', '_ or ~'],
    ['Send the logo https://example.com/logo.png—and that is all', 'https://example.com/logo.png', '—and that is all'],
    ['Pages https://example.com/a– and more', 'https://example.com/a', '– and more'],
    ['see [docs](https://example.com/a)', 'https://example.com/a', ')'],
  ] as const) {
    const parts = text.split(WEB_ADDRESS)
    expect([parts[1], parts[2]]).toEqual([url, rest])
  }
  // An en dash may stand inside an address, as in a page's title.
  expect('see https://en.wikipedia.org/wiki/Michelson–Morley_experiment.'.split(WEB_ADDRESS)[1]).toBe('https://en.wikipedia.org/wiki/Michelson–Morley_experiment')
  // So may a closing bracket, where it closes one opened in the address; one around the address stays outside it.
  expect('see https://en.wikipedia.org/wiki/Mercury_(planet).'.split(WEB_ADDRESS)).toEqual(['see ', 'https://en.wikipedia.org/wiki/Mercury_(planet)', '.'])
  expect('https://en.wikipedia.org/wiki/Mercury_(planet)'.split(WEB_ADDRESS)[1]).toBe('https://en.wikipedia.org/wiki/Mercury_(planet)')
  expect('(https://example.com/a)'.split(WEB_ADDRESS)).toEqual(['(', 'https://example.com/a', ')'])
  expect('(see https://en.wikipedia.org/wiki/Mercury_(planet))'.split(WEB_ADDRESS)).toEqual(['(see ', 'https://en.wikipedia.org/wiki/Mercury_(planet)', ')'])
})

test('an address with letters outside ASCII opens as a link on the desktop: the link sends them as %-codes, its label stays', EN, async ($, on) => {
  const RU = 'https://ru.wikipedia.org/wiki/Меркурий_(планета)'
  const DE = 'https://de.wikipedia.org/wiki/Müller'
  const { call } = await startPane($, on, DAY(9, 0))
  await call({ op: 'plan', task: 'u', title: 'Links', summary: `see ${RU} and ${DE} first`, stages: [{ id: 'a', name: 'A' }] })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.findAll({ type: 'Link' })).map(x => `${String(x.props.href)} = ${String(x.props.label)}`)).toEqual([
    'https://ru.wikipedia.org/wiki/%D0%9C%D0%B5%D1%80%D0%BA%D1%83%D1%80%D0%B8%D0%B9_(%D0%BF%D0%BB%D0%B0%D0%BD%D0%B5%D1%82%D0%B0) = ru.wikipedia.org ↗',
    'https://de.wikipedia.org/wiki/M%C3%BCller = de.wikipedia.org ↗',
  ])
  await ui.unmount()
  // An address that does not parse opens as written; one in ASCII stays as it was.
  expect([hrefOf('https://exa mple.com/a'), hrefOf('https://example.com/a?b=1')]).toEqual(['https://exa mple.com/a', 'https://example.com/a?b=1'])
})

for (const [lang, text, url] of [
  ['ja', 'ロゴ https://example.com/logo.pngを送ってください', 'https://example.com/logo.png'],
  ['zh', '请查看https://example.com/a的设计', 'https://example.com/a'],
  ['ko', '로고 파일 https://example.com/logo.png을 보내 주세요', 'https://example.com/logo.png'],
] as const) {
  test(`a request in ${lang} with an address glued to its words: the card and the log keep the words after it, the link opens the address as written`, { options: { language: lang } }, async ($, on) => {
    const { call } = await startPane($, on, DAY(9, 0))
    await call({ op: 'plan', task: 'r', title: 'Logo', stages: [{ id: 'a', name: 'Design' }, { id: 'b', name: 'Spec' }] })
    await call({ op: 'stage', id: 'a', status: 'run' })
    await call({ op: 'note', kind: 'need', text })
    await call({ op: 'stage', id: 'a', status: 'done', text: 'v1' })
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    await ui.press({ key: 'feed:r' })
    await ui.press({ key: 'open:s:r:a' })
    const shown = text.replace(url, 'example.com ↗')
    const lines = (await ui.findAll({ type: 'Text' })).map(x => x.text ?? '')
    expect(lines.filter(x => x.includes(shown)).length >= 2 ? 'kept' : `missing ${shown}`).toBe('kept')
    expect([...new Set((await ui.findAll({ type: 'Link' })).map(x => String(x.props.href)))]).toEqual([url])
    await ui.unmount()
  })
}
