import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren } from 'claude-code'

import type { AgentRun, Board, CardItem, FeedItem, Live, PanelUi, Round, Stage, StageStatus, Task } from '../types'
import {
  agentStage,
  agentsRunning,
  apply,
  attachAgent,
  brokenPath,
  deviations,
  endAgent,
  firstLine,
  fit,
  isClosedByMap,
  isMapFile,
  isOverLimit,
  latestRunning,
  MAP_KIND,
  mirrorPath,
  normalizeTask,
  noteTurn,
  oneLine,
  openNeeds,
  parseSkillStages,
  slug,
  syncAgents,
  timesText,
  type Applied,
  type ProgressInput,
} from './model'
import * as i18n from './i18n'

const PLUGIN = 'process-map'
const PANE = 'process-map'
/** The pane's title, in the language of the moment. */
const title = (): string => i18n.t('pane.title')
const TOOL = 'progress'
const TOOL_NAME = `mcp__${PLUGIN}__${TOOL}`

const ORANGE = '#E8833A'
const RUN_HEX = '#4C8DF6'
const WAIT_HEX = '#E0A100'
const AWAY_MS = 10 * 60_000
const STALE_MS = 10 * 60_000
/** A task touched this long ago is no longer the work at hand: no reminders, no turn notes. */
const FRESH_MS = 6 * 60 * 60_000

const board = atom({ plugin: 'process-map', key: 'board' } as const, { tasks: [] } as Board, {
  shape: 'board-1',
})
const live = atom(
  { plugin: 'process-map', key: 'live' } as const,
  { needs: [], status: 'idle', seenAt: 0, feed: [], asked: [] } as Live,
  { shape: 'live-1' },
)
const ui = atom(
  { plugin: 'process-map', key: 'ui' } as const,
  { expanded: [], cycles: [], showOther: false } as PanelUi,
  { shape: 'ui-1' },
)
const now = atom({ plugin: 'process-map', key: 'now' } as const, 0)

const DESCRIPTION = [
  "Shows your progress on the user's process map: the panel beside the chat where the user sees which stage you are on without reading the chat. It shows only what you report, so report each step when it happens, not in a batch at the end.",
  'op "plan": at the start of a task or a skill run, and whenever the plan changes. task (short id), title, goal, result (where the result is), next, file (absolute path of the task\'s own state file, in a folder of the task\'s own: STATUS.md, checklist.md, the task\'s README.md, never a repository\'s README; the map is mirrored to progress.json in that folder and restored from there in a later session: a task taken up again keeps the task id written there), stages: every stage of the skill or plan in order, future ones included: {id, name, parent (for a substage; one level), cycle: true for a review loop, maxRounds, optional, parallel: true for a stage whose substages run side by side (several agents at once), status + text: work already done before the map, set as it stands, from: the old id of a stage you rename}. drop: [{id, reason}] for a stage you take out on purpose: shown as skipped with its reason. A skill that declares its stages adds the ones your plan leaves out; drop those that do not apply.',
  'op "stage": id, status run | done (a top-level stage needs text: its gist in one line) | wait (waits for the user; text is then required: what you need from the user, one short line) | skipped (needs reason) | ahead; text: one line on what was done. For a stage that is not in the plan pass name too: it is shown as off-plan. Starting a stage while an earlier one was never marked shows that one as missed, except among the substages of a parallel stage.',
  'Before you start a subagent for a stage, mark that stage run: the agent is shown under the stage marked run last.',
  'op "round": a finished round of a review loop: id (the cycle stage), verdict (PASS, REVISE, ...), issues (number of major remarks), point: true for a spot check, which is not counted as a round.',
  'op "note": kind decision (text, why, rejected: the alternatives turned down, by: user | agent) | answer (an answer to a question of the user) | status (a problem or a state) | need (what you need from the user; ask it with a form) | need_done (text: the start of the request; without id it is looked for in every stage); id: the stage, default the stage marked run last.',
  'op "explain": answers an «explain» request sent from the panel: row (as the request names it), text: one or two plain lines that replace the unclear wording. Give the fuller answer in the chat too.',
  'Every op also takes next (the next step, one line). Write in the language the user writes in.',
  'The map speaks to the user directly, as "you" (the polite form where the language has one), never about "the user" in the third person. The user reads the map at a glance, so: a stage name is 1–4 plain words that say what the stage is; a text is one short line with the gist; no ids, file names or jargon in either. Reasons, alternatives and figures go into notes, which the user opens when needed; a stage with no text and no notes shows as a plain card that does not open.',
].join('\n')

const SCHEMA = {
  type: 'object',
  properties: {
    op: { type: 'string', enum: ['plan', 'stage', 'round', 'note', 'explain'] },
    task: { type: 'string', description: 'Task id; default: the active task.' },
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
    id: { type: 'string', description: 'Stage id.' },
    name: { type: 'string', description: 'Stage name, for a stage not in the plan.' },
    parent: { type: 'string' },
    status: { type: 'string', enum: ['run', 'done', 'wait', 'skipped', 'ahead'] },
    reason: { type: 'string' },
    verdict: { type: 'string' },
    issues: { type: 'number' },
    point: { type: 'boolean' },
    kind: { type: 'string', enum: ['need', 'need_done', 'answer', 'decision', 'status'] },
    text: { type: 'string' },
    why: { type: 'string' },
    rejected: { type: 'string' },
    by: { type: 'string', enum: ['user', 'agent', 'po'] },
    row: { type: 'string' },
  },
  required: ['op'],
}

const activeTask = (b: Board): Task | undefined =>
  b.tasks.find(t => t.id === b.activeId) ?? b.tasks[b.tasks.length - 1]

/** A task the agent works on now: touched lately. */
const freshTask = (b: Board, at: number): Task | undefined => {
  const t = activeTask(b)
  return t && at - t.lastMarkAt < FRESH_MS ? t : undefined
}

/** One thing the user is asked for, wherever it lives: a form, a permission, a request or a waiting stage. */
export type NeedOf = {
  key: string
  text: string
  since: number
  kind?: 'form' | 'permission'
  taskId?: string
  taskTitle?: string
  stage?: Stage
}

/** Every request to the user, the panel's and the band's alike: the session's, then each task's. */
const needsOfAll = (b: Board, l: Live, first?: Task): NeedOf[] => {
  const ofTask = (tk: Task): NeedOf[] => {
    const own = openNeeds(tk)
    const base = { taskId: tk.id, taskTitle: tk.title }
    return [
      ...own.map(x => ({ ...base, key: `i:${tk.id}:${x.stage.id}:${x.n}`, text: x.item.text, since: x.item.at, stage: x.stage })),
      // A stage that waits without a request of its own: its text says what it waits for.
      ...tk.stages
        .filter(
          s =>
            s.status === 'wait' &&
            !tk.stages.some(c => c.parent === s.id && c.status === 'wait') &&
            !own.some(x => x.stage.id === s.id || x.stage.parent === s.id),
        )
        .map(s => ({ ...base, key: `w:${tk.id}:${s.id}`, text: s.note ?? i18n.t('need.stageWaits'), since: s.at ?? 0, stage: s })),
    ]
  }
  const head = first ?? activeTask(b)
  return [
    ...l.needs.map(n => ({ key: n.key, text: n.text, since: n.since, kind: n.kind })),
    ...(head ? ofTask(head) : []),
    ...b.tasks.filter(x => x !== head).flatMap(ofTask),
  ]
}

const mins = (ms: number): string => {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m >= 24 * 60) return i18n.t('time.days', { n: Math.floor(m / (24 * 60)) })
  return m < 60 ? i18n.t('time.min', { n: m }) : i18n.t('time.hourMin', { h: Math.floor(m / 60), m: m % 60 })
}

/** A name in the quotes of the language of the moment. */
const quoted = (text: string): string => i18n.t('common.quoted', { text })

/** A decision of the user's: `po` is how 0.4 and earlier stored it. */
const isUsers = (it: CardItem): boolean => it.by === 'user' || it.by === 'po'

const GREEN = '#2EA043'
const SLATE = '#6E7781'
const LINE = '#8A94A6'
const LINE_SOFT = '#8A94A659'
const RAIL_W = 3.4
/** The room kept at a row's right edge for its «?» chip (18 px) with air on both sides. */
const ASK_W = 3.6
const LINE_W = 0.22
const NODE_TOP = 0.45

const FILL: Record<StageStatus, string | undefined> = {
  done: GREEN,
  run: RUN_HEX,
  wait: WAIT_HEX,
  missed: ORANGE,
  skipped: undefined,
  ahead: undefined,
}

/** A status in words: what a stage's sign says aloud and the legend lists. */
const word = (s: StageStatus): string => i18n.t(`status.${s}` as const)

/** Terminal glyphs, and the colors a terminal can show. */
const GLYPH: Record<StageStatus, [string, string | undefined]> = {
  run: ['●', 'suggestion'],
  wait: ['⏸', 'warning'],
  done: ['✓', 'success'],
  ahead: ['○', 'inactive'],
  skipped: ['–', undefined],
  missed: ['!', ORANGE],
}

const svg = (w: number, h: number, vw: number, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${vw} 22">${body}</svg>`

const MARK = {
  check: '<path d="M7 11.4l2.7 2.7 5.3-5.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
  dot: '<circle cx="11" cy="11" r="3.2" fill="#fff"/>',
  pause:
    '<rect x="7.9" y="7" width="2.3" height="8" rx="0.9" fill="#fff"/><rect x="11.8" y="7" width="2.3" height="8" rx="0.9" fill="#fff"/>',
  bang: '<rect x="9.95" y="5.9" width="2.1" height="6.6" rx="1.05" fill="#fff"/><circle cx="11" cy="15.4" r="1.25" fill="#fff"/>',
  dash: `<path d="M7.6 11h6.8" stroke="${LINE}" stroke-width="2" stroke-linecap="round"/>`,
  loop: (c: string) =>
    `<path d="M15.2 13.1a4.6 4.6 0 1 1-.3-4.6" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round"/><path d="M15.4 5.6v3.3h-3.3" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
}

/** A stage's node: a filled circle with its sign; a ring for what has not started. */
const nodeBody = (s: StageStatus, isCycle: boolean, isAnimated: boolean, isOutline = false): string => {
  if (isOutline && s === 'done' && FILL[s]) {
    const c = FILL[s]
    return `<circle cx="11" cy="11" r="7.6" fill="none" stroke="${c}" stroke-width="1.8"/><path d="M7 11.4l2.7 2.7 5.3-5.5" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
  }
  const fill = FILL[s]
  const base = fill
    ? `<circle cx="11" cy="11" r="8.4" fill="${fill}"/>`
    : `<circle cx="11" cy="11" r="7.6" fill="none" stroke="${LINE}" stroke-width="1.6"/>`
  const mark =
    s === 'wait'
      ? MARK.pause
      : s === 'missed'
        ? MARK.bang
        : s === 'done'
          ? MARK.check
          : s === 'run'
            ? MARK.dot
            : s === 'skipped'
              ? MARK.dash
              : ''
  const badge = isCycle
    ? `<circle cx="17.4" cy="17.4" r="4.5" fill="#fff" stroke="${fill ?? LINE}" stroke-width="1.1"/><g transform="translate(13.1 13.1) scale(0.39)">${MARK.loop(fill ?? LINE)}</g>`
    : ''
  const dur = s === 'wait' ? '1.6s' : '2.6s'
  const halo =
    isAnimated && fill
      ? `<circle cx="11" cy="11" r="8.4" fill="none" stroke="${fill}" stroke-width="1.8"><animate attributeName="r" values="8.4;10.8" dur="${dur}" repeatCount="indefinite"/><animate attributeName="opacity" values="0.85;0" dur="${dur}" repeatCount="indefinite"/></circle>`
      : ''
  return halo + base + mark + badge
}

const nodeSvg = (s: StageStatus, isCycle: boolean, isAnimated: boolean, size: number, isOutline = false): string =>
  svg(size, size, 22, nodeBody(s, isCycle, isAnimated, isOutline))

/** A row of small nodes, one per stage: the folded «done» stages at a glance. */
const stripSvg = (list: Stage[]): string => {
  const step = 26
  const body = list
    .map((s, i) => `<g transform="translate(${i * step} 0)">${nodeBody(s.status, !!s.cycle, false, isClosedByMap(s))}</g>`)
    .join('')
  return svg(stripWidth(list), 13, Math.max(22, list.length * step - 4), body)
}

/** A strip's own width in CSS pixels: drawn at it, so the picture never waits on its markup to know its size. */
const stripWidth = (list: Stage[]): number => Math.round(Math.max(22, list.length * 26 - 4) * 0.6)

const verdictFill = (r: Round, isOver: boolean): string =>
  isOver ? ORANGE : /^pass/i.test(r.verdict) ? GREEN : SLATE

/** A cycle's rounds as chips: the number of major remarks in each, a diamond for a spot check. */
const roundsSvg = (
  s: Stage,
  isLive: boolean,
  isRoundRunning: boolean,
): { source: string; width: number; height: number } => {
  const rs = s.cycle?.rounds ?? []
  const max = s.cycle?.max
  const step = 24
  const parts: string[] = []
  let counted = 0
  rs.forEach((r, i) => {
    if (!r.isPoint) counted++
    const cx = i * step + 11
    const fill = verdictFill(r, !r.isPoint && !!max && counted > max)
    const isPass = /^pass/i.test(r.verdict) && fill === GREEN
    const mark =
      r.issues !== undefined && !/^pass/i.test(r.verdict)
        ? `<text x="${cx}" y="14.9" text-anchor="middle" font-family="Segoe UI,-apple-system,sans-serif" font-size="11" font-weight="700" fill="#fff">${r.issues}</text>`
        : `<g transform="translate(${i * step} 0)">${isPass ? MARK.check.replace('#fff', GREEN) : MARK.check}</g>`
    const shapeFill = isPass ? 'none' : fill
    const stroke = isPass ? ` stroke="${GREEN}" stroke-width="2"` : ''
    parts.push(
      r.isPoint
        ? `<rect x="${cx - 6.4}" y="4.6" width="12.8" height="12.8" rx="2.4" transform="rotate(45 ${cx} 11)" fill="${shapeFill}"${stroke}/>${mark}`
        : `<circle cx="${cx}" cy="11" r="${isPass ? 8 : 9}" fill="${shapeFill}"${stroke}/>${mark}`,
    )
  })
  let slots = rs.length
  if (isLive) {
    const cx = slots * step + 11
    parts.push(
      isRoundRunning
        ? `<circle cx="${cx}" cy="11" r="7.8" fill="none" stroke="${RUN_HEX}" stroke-width="1.8" stroke-dasharray="3 2.4"/>`
        : `<circle cx="${cx}" cy="11" r="7.8" fill="none" stroke="${LINE}" stroke-width="1.6"/>`,
    )
    slots++
    const left = max ? Math.max(0, max - counted - 1) : 0
    for (let k = 0; k < left; k++) {
      parts.push(`<circle cx="${slots * step + 11}" cy="11" r="7.8" fill="none" stroke="${LINE_SOFT}" stroke-width="1.6"/>`)
      slots++
    }
  }
  const vw = Math.max(22, slots * step - 2)
  const h = 20
  return { source: svg(Math.round((vw * h) / 22), h, vw, parts.join('')), width: Math.round((vw * h) / 22), height: h }
}

const verdictWord = (v: string): string =>
  /^pass/i.test(v) ? i18n.t('verdict.pass') : /^revise/i.test(v) ? i18n.t('verdict.revise') : v

/** A running cycle in words: how the last round went, what happens now, what is left. */
const cycleCaption = (s: Stage): string => {
  const rs = s.cycle?.rounds ?? []
  const full = rs.filter(r => !r.isPoint)
  const last = rs[rs.length - 1]
  const n = full.length
  const isRoundRunning = s.agents.some(a => a.status === 'run')
  const parts: string[] = []
  if (last) {
    const what = last.isPoint ? i18n.t('cycle.spotCheck') : i18n.t('cycle.round', { n })
    const verdict = verdictWord(last.verdict)
    parts.push(
      last.issues !== undefined && !/^pass/i.test(last.verdict)
        ? i18n.t('cycle.lastWithIssues', { what, verdict, issues: i18n.tn('cycle.majorIssues', last.issues) })
        : i18n.t('cycle.last', { what, verdict }),
    )
  }
  parts.push(
    s.status === 'wait'
      ? i18n.t('status.wait')
      : isRoundRunning
        ? i18n.t('cycle.roundRunning', { n: n + 1 })
        : n
          ? i18n.t('cycle.fixing')
          : i18n.t('cycle.notStarted'),
  )
  if (s.cycle?.max) parts.push(i18n.t('cycle.roundsLeft', { left: Math.max(0, s.cycle.max - n), max: s.cycle.max }))
  return parts.join(' · ')
}

const roundsText = (s: Stage): string => {
  const rs = s.cycle?.rounds ?? []
  if (!rs.length) return '↻'
  return `↻ ${rs.map(r => (r.isPoint ? `◆${r.verdict}` : r.issues !== undefined ? String(r.issues) : r.verdict)).join(' → ')}`
}

const taskStatus = (t: Task): StageStatus => {
  if (t.stages.some(s => s.status === 'wait')) return 'wait'
  if (t.stages.some(s => s.status === 'run')) return 'run'
  if (t.stages.length && t.stages.every(s => s.status !== 'ahead' && s.status !== 'run')) return 'done'
  return 'ahead'
}

const VIOLET = '#8957E5'

const LOOK: Record<StageStatus, { border: string; bg?: string; isDim?: boolean }> = {
  run: { border: RUN_HEX, bg: `${RUN_HEX}1F` },
  wait: { border: WAIT_HEX, bg: `${WAIT_HEX}24` },
  missed: { border: ORANGE, bg: `${ORANGE}1A` },
  done: { border: `${GREEN}80`, bg: `${GREEN}0F` },
  skipped: { border: 'promptBorder', isDim: true },
  ahead: { border: 'promptBorder', isDim: true },
}

/** «Opens»: an arrow in a circle, shown only where a card holds something. */
const chevronSvg = (isOpen: boolean, color: string): string =>
  svg(
    18,
    18,
    22,
    `<circle cx="11" cy="11" r="10" fill="${color}2E"/><path d="${isOpen ? 'M7 9.2l4 4 4-4' : 'M9.2 7l4 4-4 4'}" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`,
  )

const askSvg = (): string =>
  svg(
    18,
    18,
    22,
    `<circle cx="11" cy="11" r="9.6" fill="${RUN_HEX}1F" stroke="${RUN_HEX}" stroke-width="1.4"/><text x="11" y="15.6" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" font-size="13" font-weight="700" fill="${RUN_HEX}">?</text>`,
  )

/** The status a stage shows: the hottest of its own and its substages'. */
const HEAT: Record<StageStatus, number> = { wait: 5, missed: 4, run: 3, done: 2, skipped: 1, ahead: 0 }
const shownOf = (tk: Task, s: Stage): StageStatus =>
  tk.stages
    .filter(x => x.parent === s.id)
    .reduce<StageStatus>((acc, x) => (HEAT[x.status] > HEAT[acc] ? x.status : acc), s.status)

const BAR_COLOR: Record<StageStatus, string> = {
  done: GREEN,
  run: RUN_HEX,
  wait: WAIT_HEX,
  missed: ORANGE,
  skipped: SLATE,
  ahead: `${LINE}55`,
}

/** Every stage of the plan as a segment, substages as slices of it: where the work is, at a glance. */
const progressSvg = (tk: Task, width: number): string => {
  const top = tk.stages.filter(s => !s.parent)
  const n = Math.max(1, top.length)
  const w = Math.round(width)
  const gap = 3
  const seg = (w - gap * (n - 1)) / n
  const H = 21
  const parts: string[] = []
  const shape = (st: StageStatus, x: number, sw: number, y: number, h: number): string => {
    if (sw < 9) return ''
    const cx = x + sw / 2
    const cy = y + h / 2
    if (st === 'wait')
      return `<rect x="${(cx - 2.6).toFixed(1)}" y="${(cy - 3).toFixed(1)}" width="1.7" height="6" rx="0.6" fill="#fff"/><rect x="${(cx + 0.9).toFixed(1)}" y="${(cy - 3).toFixed(1)}" width="1.7" height="6" rx="0.6" fill="#fff"/>`
    if (st === 'missed')
      return `<rect x="${(cx - 0.9).toFixed(1)}" y="${(cy - 4).toFixed(1)}" width="1.8" height="5" rx="0.9" fill="#fff"/><circle cx="${cx.toFixed(1)}" cy="${(cy + 3).toFixed(1)}" r="1" fill="#fff"/>`
    if (st === 'run') return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2" fill="#fff"/>`
    return ''
  }
  top.forEach((s, i) => {
    const x0 = i * (seg + gap)
    const subs = tk.stages.filter(x => x.parent === s.id)
    const shown = shownOf(tk, s)
    const isHot = shown === 'run' || shown === 'wait' || shown === 'missed'
    const y = isHot ? 7 : 9
    const h = isHot ? 12 : 8
    const pieces = subs.length ? subs.map(x => x.status) : [s.status]
    const k = pieces.length
    const pg = k > 1 ? 1 : 0
    const pw = (seg - pg * (k - 1)) / k
    pieces.forEach((st, j) => {
      const x = x0 + j * (pw + pg)
      parts.push(
        `<rect x="${x.toFixed(1)}" y="${y}" width="${Math.max(1, pw).toFixed(1)}" height="${h}" rx="${k > 1 ? 1.5 : 3}" fill="${BAR_COLOR[st]}"/>`,
      )
      parts.push(shape(st, x, pw, y, h))
    })
    // A stage with substages shows their statuses in its slices; when the stage itself waits for you or was
    // missed, a frame in its own color says so, or the slices alone would hide it.
    if (subs.length && (s.status === 'wait' || s.status === 'missed')) {
      parts.push(
        `<rect x="${(x0 - 0.9).toFixed(1)}" y="${y - 1.4}" width="${(seg + 1.8).toFixed(1)}" height="${h + 2.8}" rx="3.5" fill="none" stroke="${BAR_COLOR[s.status]}" stroke-width="1.3"/>`,
      )
    }
    if (shown === 'run' || shown === 'wait') {
      const cx = x0 + seg / 2
      parts.push(`<path d="M${(cx - 4).toFixed(1)} 0h8l-4 5z" fill="${BAR_COLOR[shown]}"/>`)
    }
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}">${parts.join('')}</svg>`
}

/** A green ring: nothing waits for you. */
const ringSvg = (): string => svg(14, 14, 22, `<circle cx="11" cy="11" r="7.4" fill="none" stroke="${GREEN}" stroke-width="2.2"/>`)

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


/** The last full drawing of the pane: shown again if a drawing fails, so the window keeps its rows. */
let lastTree: unknown

/** What «/map sync» and the empty map's button send the agent, as the user would: in the interface's language. */
const refreshText = (): string => i18n.t('prompt.sync')

const kb = (base: string): string => {
  const n = presses.get(base) ?? 0
  return n ? `${base}~${n}` : base
}

/**
 * A task the panel has not seen in this session comes back from its progress.json. A file that holds
 * another task is never written over: the call is refused with the id to pass. A file this mod did not write
 * is never changed or moved: the call is refused. A map of the mod's own that cannot be read is put aside under
 * another name, and the task starts afresh.
 */
async function restore($: EngineInterface, input: ProgressInput): Promise<{ deny?: string; task?: string; note?: string }> {
  if (!input.file) return {}
  const id = input.task ?? (input.title ? slug(input.title) : undefined)
  const path = mirrorPath(input.file)
  let raw: string
  try {
    if (!(await $.fs.exists(path))) return {}
    raw = String(await $.fs.read(path))
  } catch {
    return {}
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    parsed = undefined
  }
  if (!isMapFile(parsed)) {
    return {
      deny: `${path} is not a map this mod wrote, and the map never changes or moves such a file. Give the task a state file in another folder (the map keeps its copy as progress.json in that folder), or have that file moved away, then call plan again.`,
    }
  }
  const saved = normalizeTask(parsed)
  if (!saved) {
    const aside = brokenPath(path, await $.clock.now())
    try {
      await $.fs.rename(path, aside)
    } catch {
      return { deny: `${path} cannot be read and cannot be moved aside: fix or remove it, then call plan again.` }
    }
    return { note: ` The old ${path} could not be read: kept as ${aside}.` }
  }
  if (id && saved.id !== id) {
    return {
      deny: `${path} holds the map of task "${saved.id}" («${saved.title}»), not "${id}". To go on with it, call plan with task="${saved.id}"; for another task, give it a state file of its own.`,
    }
  }
  const b = await read($, board)
  if (!b.tasks.some(t => t.id === saved.id)) {
    const task = saved
    await update(
      $,
      board,
      // Made the active one as it comes back: else the board, full, would put it straight into the archive.
      x => (x.tasks.some(t => t.id === task.id) ? x : fit({ ...x, activeId: task.id, tasks: [...x.tasks, task] })),
      { lasts: 'transcript' },
    )
  }
  return { task: saved.id }
}

/**
 * Writes the task's progress.json in one step: a half-written file is never left behind. A file there that this
 * mod did not write, or that holds another task's map, is left as it is.
 */
async function mirror($: EngineInterface, task: Task): Promise<string> {
  if (!task.file) return ''
  const path = mirrorPath(task.file)
  const tmp = `${path}.tmp`
  try {
    if (await $.fs.exists(path)) {
      let old: unknown
      try {
        old = JSON.parse(String(await $.fs.read(path)))
      } catch {
        old = undefined
      }
      if (!isMapFile(old)) return ` ${path} was not written: the file there is not a map this mod wrote.`
      const other = (old as { id?: unknown }).id
      if (typeof other === 'string' && other !== task.id) {
        return ` ${path} was not written: it holds the map of task "${other}". Give this task a state file in a folder of its own.`
      }
    }
    await $.fs.write(tmp, JSON.stringify({ v: 1, kind: MAP_KIND, ...task }, null, 1))
    await $.fs.rename(tmp, path)
    return ''
  } catch (err) {
    return ` progress.json was not written: ${String(err)}`
  }
}

/** One call of the agent's `progress` tool. */
async function runProgress($: EngineInterface, given: ProgressInput): Promise<{ deny: string } | { result: string }> {
  let input = given
  const at = await $.clock.now()
  let note = ''
  if (input.op === 'plan') {
    const r = await restore($, input)
    if (r.deny) return { deny: r.deny }
    if (r.task && !input.task) input = { ...input, task: r.task }
    note = r.note ?? ''
  }
  let res: Applied | undefined
  await update(
    $,
    board,
    b => {
      res = apply(b, input, at)
      return res.isError ? b : fit(res.board)
    },
    { lasts: 'transcript' },
  )
  const r = res as Applied
  if (r.isError) return { deny: r.reply }
  if (input.op === 'explain') {
    const row = input.row
    await update($, live, l => (l.asked.includes(row ?? '') ? { ...l, asked: l.asked.filter(k => k !== row) } : l))
  }
  const reply = r.reply + note + (r.task ? await mirror($, r.task) : '')

  return { result: reply }
}

/** Marks the task the user looks at as seen: «what changed» counts from here. */
async function seeTask($: EngineInterface, at: number): Promise<void> {
  const u = await read($, ui)
  await update(
    $,
    board,
    b => {
      const ids = new Set([b.activeId, u.viewId].filter(Boolean))
      if (!b.tasks.some(t => ids.has(t.id) && (t.seenAt ?? 0) < at)) return b
      return { ...b, tasks: b.tasks.map(t => (ids.has(t.id) ? { ...t, seenAt: at } : t)) }
    },
    { lasts: 'transcript' },
  )
}

/** Agents this load of the mod saw start: the rest, still «at work» on the map, are checked against the session. */
const spawnedHere = new Set<string>()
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
 * text: "Russian", "русский", "pt-BR"), else the system's: read once, as soon as `$` is at hand, before the first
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
    timer = $.clock.every(60_000, () => {
      void (async () => {
        const t = await $.clock.now()
        await update($, now, () => t)
        // An agent the map still shows at work is checked against the session's own list.
        const b = await read($, board)
        if (!b.tasks.some(x => x.stages.some(s => agentsRunning(s).length))) return
        const list = await $.agent.list().catch(() => undefined)
        if (!list) return
        const known = new Map(list.map(a => [a.id, a.status as string] as const))
        await update($, board, x => syncAgents(x, known, spawnedHere, t), { lasts: 'transcript' })
      })().catch(() => undefined)
    })

    return next(e)
  })

  on('command.run', { command: 'map' }, async ($, e) => {
    await readLang($)
    // The map opens in its default view: the path to the current stage, nothing else open.
    await update($, ui, x => ({ ...x, expanded: [], cycles: [], explain: undefined }))
    await $.ui.open({ id: PANE, title: title() })
    // The words earlier versions took stay accepted in every language.
    if (/^(sync|refresh|сверь|обнови(ть)?)$/i.test(e.args.trim())) {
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
      questions?: { header?: string; question?: string }[]
    }
    const key = raw.tool_use_id ?? `form-${at}`
    const qs = raw.questions ?? []
    const text =
      qs.length === 1
        ? qs[0]?.question ?? qs[0]?.header ?? i18n.t('form.question')
        : i18n.tn('form.questions', qs.length, { headers: qs.map(q => q.header ?? '').filter(Boolean).join(' · ') })
    await update($, live, l => ({
      ...l,
      needs: [...l.needs.filter(n => n.key !== key), { key, text, since: at, kind: 'form' as const }],
    })).catch(() => undefined)
    try {
      return await next(e)
    } finally {
      const done = await $.clock.now().catch(() => at)
      await update($, live, l => ({
        ...l,
        needs: l.needs.filter(n => n.key !== key),
        seenAt: Math.max(l.seenAt, done),
      })).catch(() => undefined)
      await seeTask($, done).catch(() => undefined)
    }
  })

  // The user answered a form while the map still shows a stage waiting: the agent is reminded to move it on.
  on('tool.run', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    const r = await next(e)
    if ((e as { agentId?: string }).agentId || r.deny) return r
    try {
      const at = await $.clock.now()
      const t = freshTask(await read($, board), at)
      const waits = t?.stages.filter(s => s.status === 'wait').map(s => `«${s.name}»`) ?? []
      const needs = t ? openNeeds(t).length : 0
      if (!t || (!waits.length && !needs)) return r
      const what = [waits.length ? `${waits.join(', ')} waits for the user` : '', needs ? `${needs} request(s) open` : '']
        .filter(Boolean)
        .join('; ')
      return {
        ...r,
        context: [
          ...(r.context ?? []),
          `Process map: ${what}. If this answer was what it waited for, mark the stage run or done and close the request with need_done.`,
        ],
      } as typeof r
    } catch {
      return r
    }
  })

  on('session.state', async ($, e, next) => {
    const at = await $.clock.now()
    await update($, live, l => {
      const kept = l.needs.filter(n => n.kind !== 'permission')
      const old = l.needs.find(n => n.kind === 'permission')
      const needs =
        e.status === 'waiting' && e.waitingFor === 'permission prompt'
          ? [...kept, old ?? { key: 'permission', text: i18n.t('need.permission'), since: at, kind: 'permission' as const }]
          : kept
      // An unchanged value is not written: every write redraws the panel.
      return l.status === e.status && sameNeeds(l.needs, needs) ? l : { ...l, status: e.status, needs }
    })

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.origin?.kind !== 'plugin') {
      try {
        const at = await $.clock.now()
        await update($, live, l => ({ ...l, seenAt: at, prompts: [...(l.prompts ?? []), at].slice(-50) }))
        await seeTask($, at)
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
        await update($, board, b => attachAgent(b, run), { lasts: 'transcript' })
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
        await update($, board, b => endAgent(b, id, at), { lasts: 'transcript' })
      } else if (e.reason === 'answer' && e.answer && freshTask(await read($, board), at)) {
        // What the turn came to, in the agent's own first line: the log of the task.
        const text = e.answer
        await update($, board, b => noteTurn(b, text, at), { lasts: 'transcript' })
      }
    } catch {
      // The map never holds up the end of a turn.
    }

    return next(e)
  })

  // An agent's report says how it ended: a failed or stopped one shows in orange.
  on('agent.report', async ($, e, next) => {
    const r = await next(e)
    try {
      const at = await $.clock.now()
      const status = e.status === 'completed' ? 'done' : 'failed'
      const result = firstLine(e.text ?? '', 120)
      await update($, board, b => endAgent(b, e.agentId, at, status, result), { lasts: 'transcript' })
    } catch {
      // The map never holds up a report.
    }
    return r
  })

  // The agent hears where its subagent shows on the map, or that it shows nowhere.
  on('tool.run', { tool: 'Agent' }, async ($, e, next) => {
    const r = await next(e)
    if ((e as { agentId?: string }).agentId || r.deny) return r
    try {
      const at = await $.clock.now()
      const b = await read($, board)
      const t = freshTask(b, at)
      if (!t) return r
      const mine = t.stages
        .flatMap(s => s.agents.map(a => ({ s, a })))
        .filter(x => x.a.startedAt >= at - 60_000)
        .sort((x, y) => y.a.startedAt - x.a.startedAt)[0]
      const where = mine ? agentStage(b, mine.a.key) : undefined
      const text = where
        ? `Process map: this agent shows under «${where.stage.name}». If it works on another stage, mark that stage run before you start the next agent.`
        : remindOk('agent-nowhere', at)
          ? 'Process map: no stage runs, so this agent is not on the map. Mark the stage it works on run before you start the next one.'
          : ''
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
      const t = freshTask(await read($, board), at)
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
      await update($, board, b => ({ ...b, skill: { name: e.skill, stages, at } }), { lasts: 'transcript' })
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

  // A compaction keeps what the map needs to go on: the task, its file, its stages and what is open.
  on('session.compact', async ($, e, next) => {
    if (e.agentId) return next(e)
    try {
      const at = await $.clock.now()
      const t = freshTask(await read($, board), at)
      if (!t) return next(e)
      // Names and notes go in on one line each, cut short: a text from a file is not to steer the summary.
      const stages = t.stages.map(s => `${oneLine(s.id, 80)} (${s.status})`).join(', ')
      const open = [
        ...t.stages.filter(s => s.status === 'wait').map(s => `«${oneLine(s.name)}» waits: ${oneLine(s.note ?? '')}`),
        ...openNeeds(t).map(x => `request «${oneLine(x.item.text)}»`),
      ].join('; ')
      const keep = `Keep for the process map: task id "${oneLine(t.id, 80)}"${t.file ? `, file ${oneLine(t.file, 300)}` : ''}; stages: ${stages}${open ? `; open: ${open}` : ''}.`
      return next({ ...e, instructions: e.instructions ? `${e.instructions}\n\n${keep}` : keep })
    } catch {
      return next(e)
    }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    await readLang($)
    const l = await read($, live)
    // The form shows itself; everything else the panel lists is here too.
    const needs = needsOfAll(await read($, board), l)
      .filter(n => n.kind !== 'form')
      .map(n => n.text)
    if (!needs.length) return next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const first = needs[0] ?? ''

    return (
      <Box gap="sm">
        <Text color="warning">
          ⏸{' '}
          {needs.length > 1
            ? i18n.t('band.needsMore', { text: first, n: needs.length - 1 })
            : i18n.t('band.needs', { text: first })}
        </Text>
        <Button key="open-map" label={i18n.t('band.open')} onPress={() => void $.ui.open({ id: PANE, title: title() }).catch(() => undefined)} />
      </Box>
    )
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
    const isLeap = at > 0 && at - pressMemo.at < 900 && e.offset >= max - 1
    const offset = isLeap ? Math.min(pressMemo.offset, max) : e.offset
    const r = await next(isLeap ? { ...e, offset } : e)
    if (!('deny' in r && r.deny)) {
      paneOffset = offset
      if (e.origin.kind === 'plugin') pressMemo.offset = offset
    }
    return r
  })

  on('ui.press', async ($, e, next) => {
    if (e.requestId !== PANE) return next(e)
    pressMemo.at = await $.clock.now()
    pressMemo.offset = paneOffset
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    await readLang($)
    const els = $.ui.resolve(e)
    const { Box, Button, Input, Text } = els
    const isDesktop = e.surface === 'desktop'
    const b = await read($, board)
    const l = await read($, live)
    const u = await read($, ui)
    const Pic = isDesktop && 'Svg' in els ? els.Svg : undefined
    /** Text cut to its lines. */
    const cut = (lines?: number) =>
      lines ? { maxLines: lines, wrap: 'truncate-end' as const } : { wrap: 'truncate-end' as const }
    if (e.props.scroll) paneOffset = e.props.scroll.offset
    const t = (await read($, now)) || (await $.clock.now())
    // The bar spans the head: the pane's columns, about 7 px each, less the card's padding.
    const cols = (e.props as { bodyColumns?: number }).bodyColumns ?? 0
    const barWidth = cols > 20 ? Math.min(900, (cols - 6) * 7) : 300
    // The panel shows the task the user chose to look at, else the one the agent works on.
    const agentTask = activeTask(b)
    const viewed = u.viewId ? b.tasks.find(x => x.id === u.viewId) : undefined
    const task = viewed ?? agentTask
    const isViewingOther = !!viewed && viewed !== agentTask
    const allNeeds = needsOfAll(b, l, task)
    // A request pulses until the user has seen it: a message or a click after it came.
    const isNewNeed = (n: { key: string; since: number }) => n.since > l.seenAt && !(l.seenNeeds ?? []).includes(n.key)
    const hasNewNeed = allNeeds.some(isNewNeed)
    // «What changed» counts from the user's last look at this task, once they have been away a while.
    const since = task?.seenAt ?? l.seenAt
    const changes = (task?.feed ?? []).filter(f => f.at > since)
    const isAway = since > 0 && t - since >= AWAY_MS && changes.length > 0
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

    if ((e.props as { placement?: string }).placement === 'widget') {
      // A widget has two or three lines: the task, the agent, what waits for you.
      const halt = task && stopped(task)
      return (
        <Box flexDirection="column" gap={0.2}>
          <Text weight="semibold" {...cut()}>
            {task ? task.title : i18n.t('widget.noMap')}
          </Text>
          {task && (
            <Text size="caption" color={halt ? ORANGE : undefined} dimColor={!halt} {...cut()}>
              {halt
                ? i18n.t('widget.agentStopped', { stage: quoted(halt.name) })
                : l.status === 'busy'
                  ? i18n.t('widget.agentWorking', { name: latestRunning(task)?.name ?? '' })
                  : i18n.t('widget.agentWaiting')}
            </Text>
          )}
          {allNeeds.length > 0 && (
            <Text size="caption" color={WAIT_HEX} {...cut()}>
              {i18n.t('widget.needs', { n: allNeeds.length, text: allNeeds[0]?.text ?? '' })}
            </Text>
          )}
        </Box>
      )
    }

    // Opening or folding a row folds everything inside it: what opens shows its parts closed.
    const toggle = (field: 'expanded' | 'cycles', v: string, inside: string[] = []) =>
      update($, ui, x => {
        const rest = x[field].filter(y => y !== v && !inside.includes(y))
        return { ...x, [field]: x[field].includes(v) ? rest : [...rest, v] }
      })
    /**
     * A Button's press. The press itself redraws the Button under a new key (see `presses`), here in the
     * handler rather than in a `ui.press` hook, so it holds whichever way the mod is loaded.
     */
    const hit = (base: string, fn: () => unknown) => () => {
      presses.set(base, (presses.get(base) ?? 0) + 1)
      pressMemo.offset = paneOffset
      void $.clock
        .now()
        .then(at => {
          pressMemo.at = at
        })
        .catch(() => undefined)
      return fn()
    }

    /** The keys a stage's card holds open inside it: its substages and the fold of its finished ones. */
    const insideOf = (tk: Task, s: Stage): string[] => [
      `subs:s:${tk.id}:${s.id}`,
      ...tk.stages.filter(x => x.parent === s.id).map(x => `sub:s:${tk.id}:${x.id}`),
    ]
    const has = (k: string) => u.expanded.includes(k)

    // ── Small parts ────────────────────────────────────────────────────────

    /** A stage's sign: a big node on the line, or a small one inside a card. */
    const node = (s: StageStatus, isCycle: boolean, isBig = true, isOutline = false, isPulse = false, isFrame = false) => {
      if (Pic) {
        const isAnimated = !isOutline && isPulse
        const size = isBig ? 24 : 14
        return (
          <Box flexShrink={0}>
            <Pic
              source={nodeSvg(s, isCycle, isAnimated, size, isOutline)}
              alt={word(s)}
              width={size}
              height={size}
              // A sign at the top of the pane is drawn in a frame: there a plain picture pulls the pane's window
              // up to the block's lower edge after each redraw once the chat has focus (why is not known).
              isInteractive={isFrame ? true : undefined}
            />
          </Box>
        )
      }
      const [g, color] = GLYPH[s]
      return (
        <Text color={color} dimColor={!color}>
          {isCycle && s !== 'wait' && s !== 'missed' ? '↻' : g}
        </Text>
      )
    }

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

    /** «?» over the card's corner on hover: it takes no room, so nothing moves. */
    const onAsk = (rk: string) => update($, ui, x => ({ ...x, explain: x.explain === rk ? undefined : rk }))

    /**
     * A row with its «?» at the right edge. The slot always keeps its room, so nothing moves when the
     * chip shows on hover; the chip is centred on the row, whatever its height.
     */
    const withAsk = (rk: string, main: RenderChildren, isMultiLine = false) => {
      if (!isDesktop || !Pic) {
        return (
          <Box flexDirection="row" gap={1}>
            <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="column">
              {main}
            </Box>
            <Button key={kb(`q:${rk}`)} plain dimColor label="?" onPress={hit(`q:${rk}`, () => void onAsk(rk))} />
          </Box>
        )
      }
      // The chip sits in a slot of fixed width and height, one text line tall: the row centres the slot as it
      // centres the arrow and the text (a long row: on its first line), and showing the chip under the pointer
      // changes no size. A row that grew under the pointer made the pane, once pinned to its end, pull the
      // window back down on every wheel step.
      return (
        <Box flexDirection="row" alignItems={isMultiLine ? 'flex-start' : 'center'}>
          <Box flexGrow={1} flexShrink={1} minWidth={0} flexDirection="column">
            {main}
          </Box>
          <Box width={ASK_W} height={1} flexShrink={0} flexDirection="row" alignItems="center" justifyContent="center">
            <Box display="none" hover={{ display: 'flex' }}>
              <Button key={kb(`q:${rk}`)} plain label={i18n.t('ask.label')} onPress={hit(`q:${rk}`, () => void onAsk(rk))}>
                <Box width={2.4} height={1} alignItems="center" justifyContent="center">
                  <Pic source={askSvg()} alt={i18n.t('ask.label')} width={16} height={16} />
                </Box>
              </Button>
            </Box>
          </Box>
        </Box>
      )
    }

    const ask = async (rk: string, rowText: string, question: string) => {
      await update($, ui, x => ({ ...x, explain: undefined }))
      await update($, live, x => ({ ...x, asked: [...x.asked.filter(k => k !== rk), rk] }))
      const q = question.trim()
      // Sent as the user would ask it, in the interface's language.
      await $.prompt.submit({
        text: q
          ? i18n.t('prompt.explainQuestion', { row: quoted(oneLine(rowText, 300)), question: q, key: rk })
          : i18n.t('prompt.explain', { row: quoted(oneLine(rowText, 300)), key: rk }),
        wait: false,
      })
    }

    const explainLines = (rk: string, rowText: string, explain?: string) => {
      const out = []
      if (explain) {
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
              <Text>{explain}</Text>
            </Box>
          </Box>,
        )
      }
      if (l.asked.includes(rk)) {
        out.push(
          <Text color={RUN_HEX} italic>
            {i18n.t('ask.pending')}
          </Text>,
        )
      }
      if (u.explain === rk) {
        // No `autoFocus`: on the desktop, while anything in the pane holds the focus, every redraw throws the
        // window to the map's end, and a scroll is a redraw. A focused field kept the window there (seen in a
        // scroll log): an open field took the ring after every press, and an autofocused one on every wheel move.
        out.push(
          <Input
            key={`ex:${rk}`}
            placeholder={i18n.t('ask.placeholder')}
            submitLabel={i18n.t('ask.submit')}
            onSubmit={v => void ask(rk, rowText, v).catch(() => undefined)}
          />,
        )
      }
      return out
    }

    /** A blue dot before a name: it changed while you were away. */
    const newDot = (s: Stage) => (isNewTo(s) ? <Text color={RUN_HEX}>●</Text> : undefined)

    const label = (text: string, color?: string) => (
      <Text size="caption" weight="bold" color={color} dimColor={!color}>
        {text}
      </Text>
    )

    // ── What a card holds ──────────────────────────────────────────────────

    /** Short marks on a card's title row: only time, rounds and deviations. */
    const marks = (tk: Task, s: Stage) => {
      const out = []
      // Clock times: the start of a stage at work, start and end of a done one, a day other than today beside its time.
      const when = timesText(s, t)
      if (when) {
        out.push(
          <Text size="caption" dimColor>
            {when}
          </Text>,
        )
      }
      if (s.status === 'missed') out.push(pill(`! ${i18n.t('pill.missed')}`, ORANGE))
      if (s.isOffPlan) out.push(pill(`! ${i18n.t('pill.offPlan')}`, ORANGE))
      if (s.isReturn) out.push(pill(`! ${i18n.t('pill.return')}`, ORANGE))
      if (isClosedByMap(s)) out.push(pill(`! ${i18n.t('pill.noMark')}`, ORANGE))
      if (isOverLimit(s)) out.push(pill(`! ${i18n.t('pill.overLimit')}`, ORANGE))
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
            {i18n.t('mark.waiting', { time: mins(t - (s.at ?? t)) })}
          </Text>,
        )
      }
      if (s.status === 'run') {
        const idle = t - tk.lastMarkAt
        const own = agentsRunning(s)
        const kids = tk.stages.filter(x => x.parent === s.id).flatMap(agentsRunning)
        const oldest = (list: AgentRun[]) => Math.min(...list.map(a => a.startedAt))
        out.push(
          own.length ? (
            <Text size="caption" color={RUN_HEX}>
              {own.length === 1
                ? i18n.t('mark.agentWorking', { time: mins(t - oldest(own)) })
                : i18n.tn('mark.agentsWorking', own.length, { time: mins(t - oldest(own)) })}
            </Text>
          ) : kids.length ? (
            <Text size="caption" color={RUN_HEX}>
              {i18n.t('mark.waitingAgents', { n: kids.length, time: mins(t - oldest(kids)) })}
            </Text>
          ) : l.status === 'busy' && idle >= STALE_MS ? (
            <Text size="caption" color={ORANGE}>
              {i18n.t('mark.noMarks', { time: mins(idle) })}
            </Text>
          ) : (
            <Text size="caption" dimColor>
              {i18n.t('mark.running', { time: mins(t - (s.at ?? t)) })}
            </Text>
          ),
        )
      }
      if (s.status === 'ahead' && s.isOptional) {
        out.push(
          <Text size="caption" dimColor>
            {i18n.t('mark.optional')}
          </Text>,
        )
      }
      return out
    }

    const stateLine = (s: Stage): string | undefined => {
      if (s.status === 'missed') return s.note ?? i18n.t('state.missed')
      if (s.status === 'skipped' && !s.isDropped) return i18n.t('state.skipped', { reason: s.note ?? i18n.t('state.noReason') })
      if (s.isDropped) return i18n.t('state.dropped', { reason: s.note ?? i18n.t('state.noReason') })
      if (isClosedByMap(s)) return i18n.t('state.autoClosed')
      if (s.isReturn) return i18n.t('state.return')
      if (s.isOffPlan) return i18n.t('state.offPlan')
      if (isOverLimit(s)) return i18n.t('state.overLimit', { max: s.cycle?.max ?? '' })
      return undefined
    }

    /** A card opens only when it holds something: no arrow, no hover, no opening for an empty one. */
    const hasDetails = (tk: Task, s: Stage): boolean =>
      !!(s.note && s.status !== 'missed' && s.status !== 'skipped') ||
      !!stateLine(s) ||
      !!s.cycle?.rounds.length ||
      s.items.length > 0 ||
      s.agents.length > 0 ||
      (tk.stages.some(x => x.parent === s.id) && s.status !== 'run' && s.status !== 'wait')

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

    const chevron = (isOpen: boolean, color: string) =>
      Pic ? (
        <Box flexShrink={0}>
          <Pic source={chevronSvg(isOpen, color)} alt={isOpen ? i18n.t('chevron.collapse') : i18n.t('chevron.expand')} width={18} height={18} />
        </Box>
      ) : (
        <Text color={color}>{isOpen ? '▾' : '▸'}</Text>
      )

    const itemRow = (tk: Task, s: Stage, it: CardItem, n: number, color: string) => {
      const rk = `i:${tk.id}:${s.id}:${n}`
      const flat =
        it.kind === 'decision'
          ? `${it.text}${it.why ? ` ${i18n.t('decision.why', { why: it.why })}` : ''}${it.rejected ? `; ${i18n.t('decision.rejected', { rejected: it.rejected })}` : ''}`
          : it.text
      return (
        <Box key={rk} flexDirection="column" gap={0.3}>
          {withAsk(
            rk,
            <Box flexDirection="row" gap={0.8} alignItems="flex-start">
              <Text color={color}>●</Text>
              <Box flexShrink={1}>
                <Text>
                  {it.kind === 'decision' && (
                    <Text weight="semibold">{i18n.t('common.label', { label: isUsers(it) ? i18n.t('decision.byYou') : i18n.t('decision.byAgent') })}</Text>
                  )}
                  {it.text}
                  {it.why && <Text dimColor>{` ${i18n.t('decision.why', { why: it.why })}`}</Text>}
                  {it.rejected && <Text dimColor>{`; ${i18n.t('decision.rejected', { rejected: it.rejected })}`}</Text>}
                </Text>
              </Box>
            </Box>,
            true,
          )}
          {explainLines(rk, flat, it.explain)}
        </Box>
      )
    }

    const details = (tk: Task, s: Stage) => {
      const out = []
      if (s.note && s.status !== 'missed' && s.status !== 'skipped') out.push(<Text>{s.note}</Text>)
      const st = stateLine(s)
      if (st) out.push(<Text color={ORANGE}>{st}</Text>)
      // A section after something else gets air above its heading, so the headings split the drawer.
      const sectionTop = () => (isDesktop && out.length ? 0.7 : 0)
      const rs = s.cycle?.rounds ?? []
      if (rs.length) {
        let counted = 0
        out.push(
          <Box flexDirection="column" gap={0.2} paddingTop={sectionTop()}>
            {label(i18n.t('section.rounds'))}
            {rs.map(r => {
              if (!r.isPoint) counted++
              const issues = r.issues !== undefined ? ` · ${i18n.tn('round.issues', r.issues)}` : ''
              return (
                <Text>
                  <Text weight="semibold" color={verdictFill(r, false)}>
                    {r.isPoint ? i18n.t('cycle.spotCheck') : i18n.t('cycle.round', { n: counted })} · {r.verdict}
                  </Text>
                  {issues}
                  {r.note ? <Text dimColor> · {r.note}</Text> : ''}
                </Text>
              )
            })}
          </Box>,
        )
      }
      const pick = (kind: CardItem['kind'], isOpenOnly = false) =>
        s.items.map((it, n) => ({ it, n })).filter(x => x.it.kind === kind && (!isOpenOnly || !x.it.isDone))
      const sections: [string, string, { it: CardItem; n: number }[]][] = [
        [i18n.t('section.needs'), WAIT_HEX, pick('need', true)],
        [i18n.t('section.answers'), RUN_HEX, pick('answer')],
        [i18n.t('section.decisions'), VIOLET, pick('decision')],
      ]
      for (const [name, color, list] of sections) {
        if (!list.length) continue
        out.push(
          <Box flexDirection="column" gap={0.3} paddingTop={sectionTop()}>
            {label(name, color)}
            {list.map(({ it, n }) => itemRow(tk, s, it, n, color))}
          </Box>,
        )
      }
      // The latest state shows; the older ones wait behind «earlier».
      const statuses = pick('status')
      const last = statuses[statuses.length - 1]
      if (last) {
        const older = statuses.slice(0, -1).reverse()
        const k = `st:${tk.id}:${s.id}`
        out.push(
          <Box flexDirection="column" gap={0.3} paddingTop={sectionTop()}>
            {label(i18n.t('section.status'), LINE)}
            {itemRow(tk, s, last.it, last.n, LINE)}
            {older.length > 0 && (
              <Button
                key={kb(k)}
                plain
                dimColor
                label={`${i18n.t('section.statusEarlier', { n: older.length })} ${has(k) ? '▾' : '▸'}`}
                onPress={hit(k, () => toggle('expanded', k))}
              />
            )}
            {has(k) && older.map(({ it, n }) => itemRow(tk, s, it, n, LINE))}
          </Box>,
        )
      }
      if (s.agents.length) {
        out.push(
          <Box flexDirection="column" gap={0.2} paddingTop={sectionTop()}>
            {label(i18n.t('section.agents', { n: s.agents.length }))}
            {s.agents.map(a => (
              <Text color={a.status === 'failed' ? ORANGE : undefined} dimColor={a.status === 'done'}>
                {a.status === 'run' ? '● ' : a.status === 'failed' ? '! ' : '✓ '}
                {a.label}
                <Text size="caption" dimColor>
                  {' · '}
                  {a.status === 'run'
                    ? i18n.t('agent.working', { time: mins(t - a.startedAt) })
                    : a.status === 'failed'
                      ? i18n.t('agent.failed')
                      : i18n.t('agent.doneIn', { time: mins((a.endedAt ?? t) - a.startedAt) })}
                  {a.result ? ` — ${a.result}` : ''}
                </Text>
              </Text>
            ))}
          </Box>,
        )
      }
      return out
    }

    const subRow = (tk: Task, x: Stage) => {
      const rk = `s:${tk.id}:${x.id}`
      const canOpen = hasDetails(tk, x)
      const isOpen = canOpen && has(`sub:${rk}`)
      // A working stage breathes, and a Button holds only a still picture: its breathing sign is laid over the
      // row from outside, on an empty place of the same size the Button keeps, so the hover takes the sign in.
      const isPulse = !!Pic && !hasNewNeed && isWorking(tk, x)
      const titleRow = (
            <Box flexDirection="row" gap={1} alignItems="center" paddingX={0.6} paddingY={isDesktop ? 0.25 : 0}>
              <Box flexShrink={0}>
                {isPulse && Pic ? (
                  <Pic source={svg(14, 14, 22, '')} alt="" width={14} height={14} />
                ) : (
                  node(x.status, !!x.cycle, false)
                )}
              </Box>
              {newDot(x)}
              <Box flexGrow={1} flexShrink={1} minWidth={0}>
                <Text
                  weight={x.status === 'run' || x.status === 'wait' ? 'semibold' : 'regular'}
                  color={x.status === 'missed' ? ORANGE : undefined}
                  dimColor={x.status === 'ahead'}
                  {...cut()}
                >
                  {x.name}
                </Text>
              </Box>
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
                <Button key={kb(`open:${rk}`)} plain label={x.name} onPress={hit(`open:${rk}`, () => toggle('expanded', `sub:${rk}`))}>
                  {titleRow}
                </Button>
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
              <Text size="caption">↻ {cycleCaption(x)}</Text>
            </Box>
          )}
          {isOpen && (
            <Box paddingLeft={isDesktop ? 2.6 : 2} paddingRight={isDesktop ? ASK_W : 0} paddingTop={0.2} paddingBottom={0.5}>
              {drawer(details(tk, x), LINE)}
            </Box>
          )}
          {explainLines(rk, x.name, x.explain)}
        </Box>
      )
    }

    const agentsAtWork = (s: Stage, indent: number) => {
      const running = s.agents.filter(a => a.status === 'run')
      if (!running.length) return undefined
      return (
        <Box flexDirection="column" gap={0.2} paddingLeft={indent} paddingTop={isDesktop ? 0.4 : 0}>
          {label(i18n.t('section.agentsAtWork', { n: running.length }), RUN_HEX)}
          {running.map(a => (
            <Text>
              {a.label}
              <Text dimColor size="caption">
                {' '}
                {mins(t - a.startedAt)}
              </Text>
            </Text>
          ))}
        </Box>
      )
    }

    const stageCard = (tk: Task, s: Stage) => {
      const rk = `s:${tk.id}:${s.id}`
      const shown = shownOf(tk, s)
      const isLive = shown === 'run' || shown === 'wait'
      const canOpen = hasDetails(tk, s)
      const isOpen = canOpen && has(`card:${rk}`)
      const subs = tk.stages.filter(x => x.parent === s.id)
      const look = LOOK[shown]
      const arrowColor = shown === 'ahead' || shown === 'skipped' ? LINE : look.border.slice(0, 7)
      const body = []
      // Inside a live stage, three or more finished substages fold into one row of small signs.
      const doneSubs = subs.filter(x => x.status === 'done' && !isClosedByMap(x) && !x.items.some(i => i.kind === 'need' && !i.isDone))
      const subsKey = `subs:${rk}`
      const isSubsFolded = isLive && doneSubs.length >= 3 && !has(subsKey)
      const subsBox = (
        <Box flexDirection="column" gap={0.1}>
          {isLive && doneSubs.length >= 3 && (
            <Button
              key={kb(`subs:${rk}`)}
              plain
              label={i18n.t('subs.doneLabel', { n: doneSubs.length })}
              onPress={hit(`subs:${rk}`, () => toggle('expanded', subsKey, doneSubs.map(x => `sub:s:${tk.id}:${x.id}`)))}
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
          {isLive && doneSubs.length >= 3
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
      if (isOpen) {
        body.push(drawer([...details(tk, s), ...(subs.length && !isLive ? [subsBox] : [])], arrowColor))
      }
      if (subs.length && isLive) body.push(subsBox)
      // A closed past card still shows a substage that was missed: the warning stays in sight, the rest stays folded.
      if (!isLive && !isOpen) body.push(...subs.filter(x => x.status === 'missed').map(x => subRow(tk, x)))
      if (isLive) {
        const at = agentsAtWork(s, 0)
        if (at) body.push(at)
      }
      if (isLive && s.cycle) {
        body.push(<Text size="caption">↻ {cycleCaption(s)}</Text>)
      }
      // A finished stage shows its gist without opening.
      if (!isOpen && !isLive && shown === 'done' && s.note) {
        body.push(
          <Text size="caption" dimColor {...cut(1)}>
            {s.note}
          </Text>,
        )
      }
      body.push(...explainLines(rk, s.name, s.explain))
      const titleRow = (
        <Box
          flexDirection="row"
          gap={1}
          alignItems="center"
          paddingX={1}
          paddingY={isDesktop ? 0.45 : 0}
          paddingRight={isDesktop ? 0.4 : 1}
        >
          {newDot(s)}
          <Box flexGrow={1} flexShrink={1} minWidth={12}>
            <Text
              weight={isLive ? 'bold' : 'semibold'}
              color={s.status === 'missed' ? ORANGE : undefined}
              dimColor={!!look.isDim}
              {...cut()}
            >
              {s.name}
            </Text>
          </Box>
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
              <Button key={kb(`open:${rk}`)} plain label={s.name} onPress={hit(`open:${rk}`, () => toggle('expanded', `card:${rk}`, insideOf(tk, s)))}>
                {titleRow}
              </Button>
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

    const isQuiet = (tk: Task, s: Stage): boolean =>
      s.status === 'done' &&
      shownOf(tk, s) === 'done' &&
      !tk.stages.some(x => x.parent === s.id && !isQuiet(tk, x)) &&
      !isClosedByMap(s) &&
      !s.isOffPlan &&
      !s.isReturn &&
      !isOverLimit(s) &&
      !isNewTo(s) &&
      !s.items.some(i => i.kind === 'need' && !i.isDone)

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
              {label(text, color)}
              {extra}
            </Box>
          ),
        })
      if (past.length) {
        const doneKey = `done:${tk.id}`
        const quiet = past.filter(x => isQuiet(tk, x))
        const canFold = quiet.length >= 4
        const isFolded = canFold && !has(doneKey)
        section('sec-done', i18n.t('section.done'), GREEN, past.length)
        if (canFold) {
          const STRIP_MAX = 20
          const strip = past.slice(-STRIP_MAX)
          const hidden = past.length - strip.length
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
                      'expanded',
                      doneKey,
                      quiet.flatMap(x => [`card:s:${tk.id}:${x.id}`, ...insideOf(tk, x)]),
                    ),
                  )}
                >
                  <Box flexDirection="row" gap={1} alignItems="center" paddingX={1} paddingY={isDesktop ? 0.45 : 0}>
                    <Text weight="semibold">
                      {isFolded ? i18n.tn('fold.stagesDone', quiet.length) : i18n.t('fold.collapse')}
                    </Text>
                    {Pic ? (
                      <Box flexDirection="row" gap={0.6} alignItems="center" flexGrow={1} flexShrink={1} minWidth={0}>
                        {hidden > 0 && (
                          <Text size="caption" dimColor>
                            +{hidden}
                          </Text>
                        )}
                        <Pic
                          source={stripSvg(strip)}
                          alt={i18n.t('fold.alt', { n: past.length })}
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
          if (isFolded && isQuiet(tk, s)) continue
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
        const isCut = ahead.length > 4 && !has(aheadKey)
        for (const s of isCut ? ahead.slice(0, 3) : ahead) rows.push(row(s))
        if (ahead.length > 4) {
          const more = ahead.length - 3
          rows.push({
            key: 'ahead-more',
            gap: 0.3,
            el: (
              <Button
                key={kb(aheadKey)}
                plain
                dimColor
                label={isCut ? i18n.tn('ahead.more', more) : i18n.t('ahead.collapseLabel')}
                onPress={hit(aheadKey, () => toggle('expanded', aheadKey))}
              >
                <Box flexDirection="row" gap={1} alignItems="center" paddingX={1}>
                  <Text dimColor>
                    {isCut ? i18n.tn('ahead.more', more) : i18n.t('ahead.collapse')}
                  </Text>
                  {chevron(!isCut, LINE)}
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
                {r.status ? node(r.status, !!r.isCycle) : <Text> </Text>}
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
      opens?: string[]
      isForm?: boolean
    }

    /** The keys that open a stage's card where the request lives. */
    // Only the path to the request opens: a live stage already lists its substages, so its own card stays closed.
    const opensFor = (tk: Task, s: Stage): string[] => {
      const parent = tk.stages.find(x => x.id === s.parent)
      if (!parent) return [`card:s:${tk.id}:${s.id}`]
      const isLiveParent = ['run', 'wait'].includes(shownOf(tk, parent))
      return [...(isLiveParent ? [] : [`card:s:${tk.id}:${parent.id}`]), `sub:s:${tk.id}:${s.id}`]
    }

    const needRows: NeedRow[] = allNeeds.map(n => {
      const tk = n.taskId ? b.tasks.find(x => x.id === n.taskId) : undefined
      return {
        key: n.key,
        text: n.kind === 'form' ? i18n.t('need.form', { text: n.text }) : n.text,
        since: n.since,
        where: n.stage ? (tk && tk !== task ? `${tk.title} · ${n.stage.name}` : n.stage.name) : undefined,
        taskId: n.taskId,
        opens: tk && n.stage ? opensFor(tk, n.stage) : undefined,
        isForm: n.kind === 'form',
      }
    })

    /** A request's row is open while everything it opens is open. */
    const isNeedOpen = (x: NeedRow) => !!x.opens?.length && x.opens.every(k => has(k))

    /** Shows a task in the panel; the one the agent works on is the default view. */
    const viewTask = (id?: string) => update($, ui, y => ({ ...y, viewId: id && id !== agentTask?.id ? id : undefined }))

    // A row opens the path to a stage and brings it to the top of the window; pressed again, it folds that
    // path. The pane jumps there: a plugin's own moves raise no `ui.scroll` of its own to slow down, and on
    // desktop the pane finds a row by a Button drawn in it, not by its Box.
    const openPath = async (tk: Task, opens: string[], isOpenNow: boolean) => {
      const inside = opens.flatMap(k => {
        const s = k.startsWith('card:') ? tk.stages.find(y => `card:s:${tk.id}:${y.id}` === k) : undefined
        return s ? insideOf(tk, s) : []
      })
      await update($, ui, y => {
        const rest = y.expanded.filter(k => !opens.includes(k) && !inside.includes(k))
        return { ...y, expanded: isOpenNow ? rest : [...rest, ...opens] }
      })
      if (isOpenNow) return
      const rk = (opens.at(-1) ?? '').replace(/^(card|sub):/, '')
      for (const key of [kb(`open:${rk}`), kb(`q:${rk}`), rk]) {
        const r = await $.ui.scroll({ to: { key }, in: PANE, block: 'start' }).catch((err: unknown) => ({ deny: String(err) }))
        if (!r.deny) break
      }
    }

    const goTo = async (x: NeedRow) => {
      // A request you opened is seen: it stops pulsing.
      await update($, live, y =>
        (y.seenNeeds ?? []).includes(x.key) ? y : { ...y, seenNeeds: [...(y.seenNeeds ?? []), x.key].slice(-100) },
      )
      const isOther = !!x.taskId && x.taskId !== task?.id
      if (isOther) await viewTask(x.taskId)
      const tk = b.tasks.find(y => y.id === x.taskId)
      if (!tk || !x.opens?.length) return
      await openPath(tk, x.opens, !isOther && isNeedOpen(x))
    }

    // ── The task's head ────────────────────────────────────────────────────

    /** What the agent does now. The head speaks of the agent alone: what waits for you is listed above it. */
    const agentLine = (tk: Task): { color: string; head: string; text?: string } => {
      if (tk !== agentTask) {
        return taskStatus(tk) === 'done'
          ? { color: GREEN, head: i18n.t('head.taskDone'), text: tk.result }
          : { color: LINE, head: i18n.t('head.agentElsewhere'), text: i18n.t('head.lastMarkHere', { time: mins(t - tk.lastMarkAt) }) }
      }
      if (l.status === 'busy') {
        return { color: RUN_HEX, head: i18n.t('head.agentWorking'), text: i18n.t('head.lastMark', { time: mins(t - tk.lastMarkAt) }) }
      }
      const bg = tk.stages.flatMap(agentsRunning)
      if (bg.length) {
        return {
          color: RUN_HEX,
          head: i18n.tn('head.agentsWorking', bg.length),
          text: i18n.t('head.longest', { time: mins(t - Math.min(...bg.map(a => a.startedAt))) }),
        }
      }
      if (allNeeds.length) return { color: WAIT_HEX, head: i18n.t('head.agentWaits'), text: i18n.t('head.seeAbove') }
      const halt = stopped(tk)
      if (halt) {
        return {
          color: ORANGE,
          head: i18n.t('head.agentStopped', { time: mins(t - tk.lastMarkAt) }),
          text: i18n.t('head.stageNotClosed', { stage: quoted(halt.name) }),
        }
      }
      if (taskStatus(tk) === 'done') return { color: GREEN, head: i18n.t('head.taskDone'), text: tk.result }
      return { color: LINE, head: i18n.t('head.agentIdle') }
    }

    const head = (tk: Task) => {
      const rk = `t:${tk.id}`
      const top = tk.stages.filter(s => !s.parent)
      const count = (st: StageStatus) => top.filter(s => s.status === st).length
      const dev = deviations(tk)
      // Newest first: the decision you are most likely to look for.
      const decisions = tk.stages
        .flatMap(s => s.items.map((it, n) => ({ s, it, n })).filter(x => x.it.kind === 'decision'))
        .sort((x, y) => y.it.at - x.it.at)
      const canOpen = !!(tk.goal || tk.result || decisions.length)
      const isOpen = canOpen && has(`head:${tk.id}`)
      const turn = agentLine(tk)
      const chips = [
        // Only a deviation is shown: no mark means none.
        dev > 0 && pill(`! ${i18n.tn('head.deviations', dev)}`, ORANGE),
        decisions.length > 0 && pill(i18n.t('head.decisions', { n: decisions.length }), VIOLET, false),
        <Text size="caption" dimColor>
          {i18n.t('head.progress', { done: count('done'), total: top.length })}
        </Text>,
      ].filter(Boolean)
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
          {canOpen && chevron(isOpen, LINE)}
        </Box>
      )
      const headRow = (
        <Box flexDirection="column" gap={0.6} paddingX={1.2} paddingBottom={isDesktop ? 0.7 : 0}>
          <Box flexDirection="column" gap={0.2}>
            <Text {...cut(2)}>
              <Text weight="bold" color={isDesktop ? turn.color : undefined}>
                {turn.head}
              </Text>
              {turn.text ? `: ${turn.text}` : ''}
            </Text>
            {tk.next && (
              <Text size="caption" dimColor {...cut(2)}>
                {i18n.t('head.next', { text: tk.next })}
              </Text>
            )}
          </Box>
          {Pic && (
            <Box overflow="hidden">
              <Pic
                source={progressSvg(tk, barWidth)}
                alt={i18n.t('head.progress', { done: count('done'), total: top.length })}
                width={barWidth}
                height={21}
              />
            </Box>
          )}
          <Box flexDirection="row" gap={0.8} alignItems="center" flexWrap="wrap">
            {chips}
          </Box>
        </Box>
      )
      return (
        <Box key={rk} flexDirection="column" borderStyle="round" borderColor="promptBorder">
          <Box paddingTop={isDesktop ? 0.3 : 0} paddingX={isDesktop ? 0.3 : 0}>
            {withAsk(
              rk,
              canOpen ? (
                <Button key={kb(`open:${rk}`)} plain label={tk.title} onPress={hit(`open:${rk}`, () => toggle('expanded', `head:${tk.id}`))}>
                  {titleLine}
                </Button>
              ) : (
                titleLine
              ),
            )}
          </Box>
          {headRow}
          {(isOpen || !!tk.explain || l.asked.includes(rk) || u.explain === rk) && (
            <Box flexDirection="column" gap={0.5} paddingX={1.2} paddingBottom={isDesktop ? 0.7 : 0}>
              {isOpen &&
                drawer(
                  [
                    tk.goal && (
                      <Text>
                        <Text weight="semibold">{`${i18n.t('head.goal')} `}</Text>
                        {tk.goal}
                      </Text>
                    ),
                    tk.result && (
                      <Text>
                        <Text weight="semibold">{`${i18n.t('head.result')} `}</Text>
                        {tk.result}
                      </Text>
                    ),
                    decisions.length > 0 && (
                      <Box flexDirection="column" gap={0.3} paddingTop={isDesktop && (tk.goal || tk.result) ? 0.7 : 0}>
                        {label(i18n.t('head.allDecisions', { n: decisions.length }), VIOLET)}
                        {decisions.map(({ s, it }) => (
                          <Box flexDirection="row" gap={0.8}>
                            <Text color={VIOLET}>●</Text>
                            <Box flexShrink={1}>
                              <Text>
                                <Text weight="semibold">
                                  {i18n.t('common.label', {
                                    label: `${isUsers(it) ? i18n.t('decision.byYou') : i18n.t('decision.byAgent')} · ${s.name}`,
                                  })}
                                </Text>
                                {it.text}
                                {it.why && <Text dimColor>{` ${i18n.t('decision.why', { why: it.why })}`}</Text>}
                              </Text>
                            </Box>
                          </Box>
                        ))}
                      </Box>
                    ),
                  ].filter(Boolean),
                  LINE,
                )}
              {explainLines(rk, tk.title, tk.explain)}
            </Box>
          )}
        </Box>
      )
    }

    // ── The pane ───────────────────────────────────────────────────────────

    const others = b.tasks.filter(x => x !== task)
    const halt = task && task === agentTask ? stopped(task) : undefined
    const feedKey = `feed:${task?.id ?? ''}`
    const seeAll = () =>
      task &&
      update($, board, x => ({ ...x, tasks: x.tasks.map(y => (y.id === task.id ? { ...y, seenAt: t } : y)) }), {
        lasts: 'transcript',
      })

    const needRowEl = (x: NeedRow) => {
      const tk = x.taskId ? b.tasks.find(y => y.id === x.taskId) : undefined
      // A request you have written about since, with no mark from the agent, is likely stale.
      const wrote = x.isForm || !tk ? 0 : (l.prompts ?? []).filter(at => at > x.since).length
      const marked = tk ? (tk.feed ?? []).filter(f => f.at > x.since && !f.isTurn).length : 0
      const row = (
        <Box flexDirection="row" gap={1.2} alignItems="center" paddingX={isDesktop ? 1 : 0} paddingY={isDesktop ? 0.45 : 0}>
          <Box flexDirection="column" flexShrink={1} flexGrow={1} minWidth={0}>
            <Text>
              <Text weight="medium">{x.text}</Text>
              {x.where && <Text dimColor> · {x.where}</Text>}
            </Text>
            {wrote > 0 && (
              <Text size="caption" dimColor>
                {i18n.tn('need.wroteSince', wrote, { marks: marked })}
              </Text>
            )}
          </Box>
          <Box flexShrink={0}>
            <Text size="caption" color={WAIT_HEX} {...cut()}>
              {mins(t - x.since)}
            </Text>
          </Box>
          {x.opens?.length ? chevron(isNeedOpen(x), WAIT_HEX) : undefined}
        </Box>
      )
      return x.opens?.length ? (
        <Button key={kb(`need:${x.key}`)} plain label={x.text} onPress={hit(`need:${x.key}`, () => void goTo(x))}>
          {row}
        </Button>
      ) : (
        row
      )
    }


    const tree = (
      <Box flexDirection="column" gap={1}>
        {isViewingOther && agentTask && (
          <Button
            key={kb('back')}
            plain
            label={i18n.t('top.agentIn', { task: quoted(agentTask.title) })}
            onPress={hit('back', () => void viewTask(undefined))}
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
            {node('missed', false, true, false, false, true)}
            <Box flexDirection="column" gap={0.2} flexGrow={1} flexShrink={1} minWidth={0}>
              <Text weight="bold">{i18n.t('halt.title')}</Text>
              <Text size="caption">{i18n.t('halt.text', { stage: quoted(halt.name), time: mins(t - task.lastMarkAt) })}</Text>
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
        {isAway && task && (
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
              <Box flexGrow={1}>
                <Text weight="bold">{i18n.t('away.title', { time: mins(t - since) })}</Text>
              </Box>
              <Button key={kb('away-hide')} plain dimColor label={i18n.t('away.read')} onPress={hit('away-hide', () => void seeAll())} />
            </Box>
            {changes
              .slice(-6)
              .reverse()
              .map((f, i) => {
                const s = f.stage ? task.stages.find(y => y.id === f.stage) : undefined
                const line = (
                  <Text color={f.isWarn ? ORANGE : undefined} dimColor={!!f.isTurn}>
                    • {f.text}
                  </Text>
                )
                const k = `chg:${f.at}:${f.stage ?? ''}:${i}`
                return s ? (
                  <Button key={kb(k)} plain label={f.text} onPress={hit(k, () => void openPath(task, opensFor(task, s), false))}>
                    {line}
                  </Button>
                ) : (
                  line
                )
              })}
            {changes.length > 6 && <Text dimColor>{i18n.t('away.more', { n: changes.length - 6 })}</Text>}
          </Box>
        )}
        {task ? (
          <Box flexDirection="column" gap={1}>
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
              label={`${i18n.t('feed.title', { n: task.feed?.length ?? 0 })} ${has(feedKey) ? '▾' : '▸'}`}
              onPress={hit(feedKey, () => toggle('expanded', feedKey))}
            />
            {has(feedKey) &&
              (task.feed ?? [])
                .slice(-30)
                .reverse()
                .map((f: FeedItem) => (
                  <Text size="caption" color={f.isWarn ? ORANGE : undefined} dimColor={!f.isWarn}>
                    {i18n.t('feed.ago', { time: mins(t - f.at), text: f.text })}
                  </Text>
                ))}
          </Box>
        )}
        {others.length > 0 && (
          <Box flexDirection="column" gap={0.4}>
            <Button
              key={kb('others')}
              plain
              dimColor
              label={`${i18n.t('others.title', { n: others.length })} ${u.showOther ? '▾' : '▸'}`}
              onPress={hit('others', () => update($, ui, x => ({ ...x, showOther: !x.showOther })))}
            />
            {u.showOther &&
              others.map(o => (
                <Box key={`other:${o.id}`} borderStyle="round" borderColor="promptBorder">
                  <Button key={kb(`task:${o.id}`)} plain label={o.title} onPress={hit(`task:${o.id}`, () => void viewTask(o.id))}>
                    <Box flexDirection="row" gap={1} alignItems="center" paddingX={1} paddingY={isDesktop ? 0.35 : 0}>
                      {node(taskStatus(o), false, false)}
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
                      {deviations(o) > 0 && pill(`! ${deviations(o)}`, ORANGE)}
                    </Box>
                  </Button>
                </Box>
              ))}
            {u.showOther && (b.archive?.length ?? 0) > 0 && (
              <Text size="caption" dimColor>
                {i18n.t('others.archive', { n: b.archive?.length ?? 0 })}
              </Text>
            )}
          </Box>
        )}
        {task && (
          <Box flexDirection="column" gap={0.4}>
            <Button
              key={kb('legend')}
              plain
              dimColor
              label={`${i18n.t('legend.title')} ${has('legend') ? '▾' : '▸'}`}
              onPress={hit('legend', () => toggle('expanded', 'legend'))}
            />
            {has('legend') && (
              <Box flexDirection="row" gap={1.4} alignItems="center" flexWrap="wrap">
              {(['done', 'run', 'wait', 'missed', 'ahead'] as const).map(s => (
                <Box flexDirection="row" gap={0.5} alignItems="center">
                  {node(s, false, false)}
                  <Text size="caption" dimColor>
                    {s === 'missed' ? i18n.t('legend.missed') : word(s)}
                  </Text>
                </Box>
              ))}
              <Box flexDirection="row" gap={0.5} alignItems="center">
                {node('done', true, false)}
                <Text size="caption" dimColor>
                  {i18n.t('legend.cycle')}
                </Text>
              </Box>
              <Box flexDirection="row" gap={0.5} alignItems="center">
                <Text color={RUN_HEX}>●</Text>
                <Text size="caption" dimColor>
                  {i18n.t('legend.new')}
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
    // A drawing that fails once keeps the last one: a short tree in its place would throw the window to the top.
    if (lastTree && (e.props as { placement?: string }).placement !== 'widget') return lastTree as never
    // A map that cannot be drawn still says so, and how to get it back.
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column" gap={0.5}>
        <Text color="warning">{i18n.t('error.title')}</Text>
        <Text dimColor>{i18n.t('error.hint')}</Text>
      </Box>
    )
  })
}
