import { expect, mock, test } from 'claude-code/testing'

import {
  apply,
  attachAgent,
  deviations,
  isClosedByMap,
  fit,
  mirrorPath,
  normalizeTask,
  parseSkillStages,
  syncAgents,
  clockOf,
  timesText,
  withSkillStages,
} from '../hooks/model'
import { pluralCategory, resolveLang, setLang } from '../hooks/i18n'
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
import type { Board, Stage } from '../types'

const TOOL = 'mcp__process-map__progress'

/** The pane tests run with the interface in English; a test of another language says so. */
const EN = { options: { language: 'en' } } as const

/** A text taken from a locale table, as a pattern that matches it literally. */
const literal = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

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

test('the model: missed stages, cycles, off-plan, mirror path', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = apply(b, i, at)
    expect(r.isError).toBeUndefined()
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
  expect(off.feed[0]?.isWarn).toBe(true)
  // Missed «Draft v1», off-plan «Template research», and the review it closed without a mark.
  expect(deviations(b.tasks[0]!)).toBe(3)
  expect(apply(b, { op: 'stage', id: 'x' }, 8).isError).toBe(true)
  expect(mirrorPath('C:\\a\\b\\README.md')).toBe('C:/a/b/progress.json')
  expect(mirrorPath('C:/a/b')).toBe('C:/a/b/progress.json')
  // A .json the agent names is never the map's own file: the map goes beside it.
  expect(mirrorPath('C:/a/b/package.json')).toBe('C:/a/b/progress.json')
  expect(mirrorPath('C:/a/b/progress.json')).toBe('C:/a/b/progress.json')
})

test('the agent marks its work and the pane draws it, on desktop and terminal', EN, async ($, on) => {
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
  await call({ op: 'stage', id: 'research', status: 'done', text: '3 agents, 14 sources' })
  await call({ op: 'stage', id: 'draft', status: 'done', text: 'first version ready' })
  await call({ op: 'stage', id: 'review', status: 'run' })
  await call({ op: 'round', id: 'review', verdict: 'REVISE', issues: 6 })
  await call({ op: 'note', kind: 'decision', text: 'a spot check in place of round 4', why: '5 major left', rejected: 'a full round', by: 'agent' })
  await call({ op: 'stage', id: 'variants', status: 'run' })
  await call({ op: 'note', kind: 'need', text: 'pick a layout option' })

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ type: 'Text', text: /User guide/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /! 2 deviations/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /! missed/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Needed from you · 1/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /pick a layout option/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^NOW$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /The agent is waiting for you/ })).toBeDefined()
    // A card with nothing inside does not open: no button, no arrow.
    expect(await ui.find({ key: 'open:s:guide:pick' })).toBeUndefined()
    expect(await ui.find({ key: 'open:s:guide:research' })).toBeDefined()
    // The missed stage says why when opened; the card stays open from the first surface.
    if (surface === 'desktop') await ui.press({ key: 'open:s:guide:facts' })
    expect(await ui.find({ type: 'Text', text: /missed: never marked/ })).toBeDefined()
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
  // A need row opens the card where the request lives.
  await ui.press({ key: 'need:i:guide:variants:0' })
  expect(await ui.find({ type: 'Text', text: /NEEDED FROM YOU/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /closed without a mark/ })).toBeDefined()
  // Pressed again, it folds what it opened.
  await ui.press({ key: 'need:i:guide:variants:0~1' })
  expect(await ui.find({ type: 'Text', text: /^NEEDED FROM YOU/ })).toBeUndefined()
  await ui.unmount()
})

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

test('the model: side-by-side substages, checks of a plan, drops, backfill, renames, skills, the board fit', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const ok = (i: Parameters<typeof apply>[1], at: number) => {
    const r = apply(b, i, at)
    expect(r.reply).not.toContain('needs')
    expect(r.isError).toBeUndefined()
    b = r.board
    return r
  }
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
  ok(plan, 1)
  ok({ op: 'stage', id: 'home', status: 'run' }, 2)
  b = attachAgent(b, { key: 'a1', label: 'Build Home', status: 'run', startedAt: 2 })
  ok({ op: 'stage', id: 'contacts', status: 'run' }, 3)
  b = attachAgent(b, { key: 'a2', label: 'Build Contacts', status: 'run', startedAt: 3 })
  const t = () => b.tasks[0]!
  const st = (id: string) => t().stages.find(x => x.id === id)!
  // Side by side: nothing closes, nothing is missed, each agent sits under its own substage.
  expect(st('home').status).toBe('run')
  expect(st('catalog').status).toBe('ahead')
  expect(st('home').agents[0]?.key).toBe('a1')
  expect(st('contacts').agents[0]?.key).toBe('a2')
  expect(deviations(t())).toBe(0)
  ok({ op: 'stage', id: 'home', status: 'done' }, 4)
  ok({ op: 'stage', id: 'home', status: 'run' }, 5)
  // A stage done by the agent and taken up again is a return, even side by side.
  expect(st('home').isReturn).toBe(true)

  // Plain stages: a neighbour with an agent at work is not closed; one closed by the map comes back with no «return».
  b = { tasks: [] }
  ok({ op: 'plan', task: 'seq', title: 'In sequence', stages: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }] }, 1)
  ok({ op: 'stage', id: 'a', status: 'run' }, 2)
  b = attachAgent(b, { key: 'x', label: 'worker', status: 'run', startedAt: 2 })
  ok({ op: 'stage', id: 'b', status: 'run' }, 3)
  expect(st('a').status).toBe('run')
  ok({ op: 'stage', id: 'c', status: 'run' }, 4)
  expect(st('b').isAutoClosed).toBe(true)
  ok({ op: 'stage', id: 'b', status: 'run' }, 5)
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
  ok({ op: 'note', id: 'a', kind: 'need', text: 'sign in to the account' }, 7)
  ok({ op: 'note', kind: 'need_done', text: 'sign in' }, 8)
  expect(st('a').items[0]?.isDone).toBe(true)
  expect(apply(b, { op: 'note', kind: 'need_done', text: 'no such request' }, 9).isError).toBe(true)

  // A rename keeps the history; a drop shows as skipped and is no deviation; backfill sets a status as it stands.
  ok(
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
  const r = ok({ op: 'plan', task: 'demo', title: 'Demo', stages: [{ id: 'intro', name: 'Intro' }, { id: 'final', name: 'Summary' }], drop: [{ id: 'research', reason: 'all of it is known' }] }, 1)
  expect(r.reply).toContain('Added from the skill')
  expect(st('research').status).toBe('skipped')
  expect(st('review').isFromSkill).toBe(true)
  expect(b.skill).toBeUndefined()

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

test('side-by-side substages: agents under their own stage, no false alarms, slim pills, a compact widget', EN, async ($, on) => {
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
  expect(await ui.find({ type: 'Text', text: /agent working/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /2 agents working/ })).toBeDefined()
  // The list of agents is in the substage's card, not under the parent.
  expect(await ui.find({ type: 'Text', text: /AGENTS AT WORK/ })).toBeUndefined()
  await ui.press({ key: 'open:s:pages:home' })
  expect(await ui.find({ type: 'Text', text: /Build the home page/ })).toBeDefined()
  // The signs are folded under «Legend».
  expect(await ui.find({ type: 'Text', text: /review loop/ })).toBeUndefined()
  await ui.unmount()

  const w = await $.ui.mount({ ...PANE, surface: 'desktop', props: { ...PANE.props, placement: 'widget' } } as never)
  expect(await w.find({ type: 'Text', text: /^Site pages$/ })).toBeDefined()
  expect(await w.find({ type: 'Text', text: /^AHEAD$/ })).toBeUndefined()
  await w.unmount()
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
  expect(await ui.find({ type: 'Text', text: /The agent stopped with a stage open/ })).toBeDefined()
  // Its sign is in a frame too, as every sign at the top of the pane.
  const halt = (await ui.find({ type: 'Svg' })) as { props?: { isInteractive?: boolean; alt?: string } } | undefined
  expect(halt?.props?.alt).toBe('missed')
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
  const r = await $.tool.run({ tool: 'AskUserQuestion', tool_use_id: 'q1', questions: [{ question: 'Which base?', header: 'Base' }] } as never)
  expect(JSON.stringify(r)).toContain('waits for the user')
})

test('the model: a stage the map closed and the agent takes up again loses its «closed without a mark»', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const ok = (i: Parameters<typeof apply>[1], at: number) => {
    const r = apply(b, i, at)
    expect(r.isError).toBeUndefined()
    b = r.board
  }
  const stages = [
    { id: 'pages', name: 'Site pages' },
    { id: 'design', name: 'New design' },
  ]
  ok({ op: 'plan', task: 'p', title: 'Site', stages }, 1)
  ok({ op: 'stage', id: 'design', status: 'run' }, 2)
  ok({ op: 'stage', id: 'pages', status: 'run' }, 3)
  const st = () => b.tasks[0]!.stages.find(x => x.id === 'design')!
  expect(isClosedByMap(st())).toBe(true)
  // Set waiting again through a new plan, as «/map sync» does: no stale flag, no deviation.
  ok({ op: 'plan', task: 'p', title: 'Site', stages: [stages[0]!, { ...stages[1]!, status: 'wait', text: 'look at the layout' }] }, 4)
  expect(st().status).toBe('wait')
  expect(isClosedByMap(st())).toBe(false)
  expect(deviations(b.tasks[0]!)).toBe(0)
})

test('the model: a parent whose substages still work is not closed by the map, and runs again when one moves', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const ok = (i: Parameters<typeof apply>[1], at: number) => {
    const r = apply(b, i, at)
    expect(r.isError).toBeUndefined()
    b = r.board
  }
  const st = (id: string) => b.tasks[0]!.stages.find(x => x.id === id)!
  const stages = [
    { id: 'a', name: 'Build' },
    { id: 'a1', name: 'Pages', parent: 'a' },
    { id: 'a2', name: 'Styles', parent: 'a' },
    { id: 'b', name: 'Review' },
  ]
  // A substage still runs when the next top-level stage starts: its parent stays at work, unflagged.
  ok({ op: 'plan', task: 'p', title: 'Site', stages }, 1)
  ok({ op: 'stage', id: 'a1', status: 'run' }, 2)
  ok({ op: 'stage', id: 'b', status: 'run' }, 3)
  expect(st('a').status).toBe('run')
  expect(isClosedByMap(st('a'))).toBe(false)
  ok({ op: 'stage', id: 'a2', status: 'run' }, 4)
  expect(st('a').status).toBe('run')
  expect(isClosedByMap(st('a'))).toBe(false)
  expect(st('a').isReturn).toBeUndefined()
  // a1 was left without a mark when a2 began: that one is the only deviation.
  expect(isClosedByMap(st('a1'))).toBe(true)
  expect(deviations(b.tasks[0]!)).toBe(1)

  // A substage that waits for the user keeps its parent at work too.
  b = { tasks: [] }
  ok({ op: 'plan', task: 'p', title: 'Site', stages }, 1)
  ok({ op: 'stage', id: 'a1', status: 'wait', text: 'pick a layout' }, 2)
  ok({ op: 'stage', id: 'b', status: 'run' }, 3)
  expect(isClosedByMap(st('a'))).toBe(false)
  expect(deviations(b.tasks[0]!)).toBe(0)

  // A parent with nothing at work is closed by the map; a substage that moves later takes it up again,
  // with no «closed without a mark», no «reopened» and no deviation.
  b = { tasks: [] }
  ok({ op: 'plan', task: 'p', title: 'Site', stages }, 1)
  ok({ op: 'stage', id: 'a1', status: 'run' }, 2)
  ok({ op: 'stage', id: 'a1', status: 'done', text: 'pages built' }, 3)
  ok({ op: 'stage', id: 'b', status: 'run' }, 4)
  expect(isClosedByMap(st('a'))).toBe(true)
  ok({ op: 'stage', id: 'a2', status: 'run' }, 5)
  expect(st('a').status).toBe('run')
  expect(isClosedByMap(st('a'))).toBe(false)
  expect(st('a').isAutoClosed).toBeUndefined()
  expect(st('a').isReturn).toBeUndefined()
  expect(deviations(b.tasks[0]!)).toBe(0)
})

test('clock times: start of a stage at work, start and end of a done one, the day when not today', () => {
  setLang('en')
  const local = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).getTime()
  const now = local(23, 10, 0)
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = apply(b, i, at)
    expect(r.isError).toBeUndefined()
    b = r.board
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
  expect(timesText(review!, now)).toBe('from 09:12')
  expect(timesText(memory!, now)).toBeUndefined()
  expect(clockOf(local(23, 7, 3), now)).toBe('07:03')
  // A return keeps the start and drops the end until it is done again.
  step({ op: 'stage', id: 'research', status: 'run' }, local(23, 9, 30))
  expect(timesText(b.tasks[0]!.stages[0]!, now)).toBe('from 23:40, Dec 22')
  // A stage set done in the plan after the fact shows no made-up times.
  step({ ...PLAN, stages: [...PLAN.stages.map(x => (x.id === 'pick' ? { ...x, status: 'done' as const } : x))] }, local(23, 9, 40))
  expect(timesText(b.tasks[0]!.stages.find(x => x.id === 'pick')!, now)).toBeUndefined()
})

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

  // Every table has every key of the English one, of the same kind, with the same places to fill.
  const places = (v: unknown): string =>
    [...new Set(JSON.stringify(v).match(/\{\w+\}/g) ?? [])].sort().join()
  // A date pattern takes whichever parts its language writes.
  const DATE_PARTS = ['{d}', '{dd}', '{m}', '{mm}', '{mon}']
  const tables = { ru, uk, cs, de, fr, es, pt, ja, zh, ko } as Record<string, Record<string, unknown>>
  for (const [lang, table] of Object.entries(tables)) {
    for (const [key, value] of Object.entries(en)) {
      const own = table[key]
      expect(`${lang} ${key} ${typeof own}`).toBe(`${lang} ${key} ${typeof value}`)
      if (key === 'clock.date') expect(places(own).split(',').filter(x => !DATE_PARTS.includes(x)).join()).toBe('')
      else expect(`${lang} ${key} ${places(own)}`).toBe(`${lang} ${key} ${places(value)}`)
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
  expect(timesText(stage({ status: 'run', startedAt: local(23, 9, 12) }), now)).toBe('from 09:12')
  expect(timesText(stage({ endedAt: local(23, 9, 40) }), now)).toBe('until 09:40')
  expect(timesText(stage({ startedAt: local(22, 23, 40), endedAt: local(23, 0, 15) }), now)).toBe('23:40, Dec 22 – 00:15')
  setLang('ru')
  expect(timesText(stage({ endedAt: local(23, 9, 40) }), now)).toBe(ru['clock.until'].replace('{time}', '09:40'))
  expect(timesText(stage({ startedAt: local(22, 23, 40), endedAt: local(23, 0, 15) }), now)).toBe('23:40, 22.12 – 00:15')
})

test('the model in English: the log speaks English, a decision by «po» is the user’s, the map’s own closing is flagged', () => {
  setLang('en')
  let b: Board = { tasks: [] }
  const step = (i: Parameters<typeof apply>[1], at: number) => {
    const r = apply(b, i, at)
    expect(r.isError).toBeUndefined()
    b = r.board
    return r
  }
  step({ op: 'plan', task: 'p', title: 'Plan', stages: [{ id: 'a', name: 'Research' }, { id: 'b', name: 'Draft' }, { id: 'c', name: 'Review', cycle: true }] }, 1)
  step({ op: 'stage', id: 'a', status: 'run' }, 2)
  // Starting «Draft» closes «Research» for the agent: flagged on the entry, told in the reply.
  const r = step({ op: 'stage', id: 'b', status: 'run' }, 3)
  const closing = r.feed.find(f => f.isAutoClose)
  expect(closing?.text).toBe('“Research” closed without a mark: “Draft” started')
  expect(r.reply).toContain('The map also marked by itself: “Research” closed without a mark')
  step({ op: 'stage', id: 'b', status: 'done', text: 'first draft' }, 4)
  step({ op: 'round', id: 'c', verdict: 'REVISE', issues: 3 }, 5)
  step({ op: 'note', id: 'b', kind: 'decision', text: 'keep it short', by: 'po' }, 6)
  const feed = (b.tasks[0]?.feed ?? []).map(f => f.text)
  expect(feed).toContain('✓ “Draft” done')
  expect(feed).toContain('↻ “Review”: round 1 → REVISE, issues: 3')
  expect(feed).toContain('decision: keep it short')
  expect(b.tasks[0]?.stages[1]?.items[0]?.by).toBe('user')
  const wait = apply(b, { op: 'stage', id: 'c', status: 'wait' }, 7)
  expect(wait.reply).toContain('what you need from the user')
})

/** A text drawn in the mounted pane, named when it is missing. */
const drawn = async (ui: { find: (q: { type: string; text: RegExp }) => Promise<unknown> }, text: RegExp) =>
  expect((await ui.find({ type: 'Text', text })) ? 'drawn' : `missing ${text}`).toBe('drawn')

test('the pane in English: heads, pills, sections, the request, the log, the legend', EN, async ($, on) => {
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
    await drawn(ui, /! 2 deviations/)
    await drawn(ui, /! missed/)
    await drawn(ui, /Needed from you · 1/)
    await drawn(ui, /^NOW$/)
    await drawn(ui, /^DONE$/)
    await drawn(ui, /The agent is waiting for you/)
    // Done: «Research», «Draft», and «Review», which the map closed when «Variants» began.
    await drawn(ui, /3 of 6 done/)
    await ui.unmount()
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  const sign = (await ui.find({ type: 'Svg' })) as { props?: { alt?: string } } | undefined
  expect(sign?.props?.alt).toBe('waiting for you')
  await ui.press({ key: 'open:s:guide:review' })
  await drawn(ui, /^ROUNDS$/)
  await drawn(ui, /Round 1 · REVISE · 6 issues/)
  await drawn(ui, /Agent’s call: a spot check in place of round 4 — why: 5 major left; rejected: a full round/)
  await ui.press({ key: 'open:s:guide:facts' })
  await drawn(ui, /missed: never marked, and the next stage started/)
  await ui.press({ key: 'feed:guide' })
  await drawn(ui, /min ago · ✓ “Research” done/)
  await drawn(ui, /min ago · ↻ “Review”: round 1 → REVISE, issues: 6/)
  await ui.press({ key: 'legend' })
  await drawn(ui, /^review loop: /)
  // «?» asks in English, with the row's id the agent answers to.
  await ui.press({ key: 'q:s:guide:research' })
  await ui.input({ key: 'ex:s:guide:research', text: 'what is research here?', submit: true } as never)
  expect(sent[1]).toBe(
    'Explain the map row “Research”: what is research here?. Answer in the panel in one or two plain lines: progress op="explain", row="s:guide:research"; more fully in the chat.',
  )
  await drawn(ui, /explaining…/)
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

test('a map saved by 0.4 opens: a decision by «po» is yours, its Russian log stays as written', EN, async ($, on) => {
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
  expect(await ui.find({ type: 'Text', text: /^Your call: we go with this$/ })).toBeDefined()
  await ui.press({ key: 'feed:old' })
  expect(await ui.find({ type: 'Text', text: new RegExp(`ago · ${literal(oldLog)}$`) })).toBeDefined()
  await ui.unmount()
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
