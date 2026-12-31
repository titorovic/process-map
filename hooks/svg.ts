// The pictures of the pane, as SVG text, and the colours they and the pane share.
import type { CardItem, Round, Stage, StageStatus, Task } from '../types'
import { authorOf, isClosedByMap, isRinged, isRoundPassing } from './model'
import { shownOf, shownRounds } from './view'

export const ORANGE = '#E8833A'
export const RUN_HEX = '#4C8DF6'
export const WAIT_HEX = '#E0A100'

export const GREEN = '#2EA043'
export const SLATE = '#6E7781'
export const LINE = '#8A94A6'
export const LINE_SOFT = '#8A94A659'

export const VIOLET = '#8957E5'

export const FILL: Record<StageStatus, string | undefined> = {
  done: GREEN,
  run: RUN_HEX,
  wait: WAIT_HEX,
  missed: ORANGE,
  skipped: undefined,
  ahead: undefined,
}

export const svg = (w: number, h: number, vw: number, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${vw} 22">${body}</svg>`

export const MARK = {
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
export const nodeBody = (s: StageStatus, isCycle: boolean, isAnimated: boolean, isOutline = false): string => {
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

export const nodeSvg = (s: StageStatus, isCycle: boolean, isAnimated: boolean, size: number, isOutline = false): string =>
  svg(size, size, 22, nodeBody(s, isCycle, isAnimated, isOutline))

/** A row of small nodes, one per stage: the folded «done» stages at a glance. */
export const stripSvg = (list: Stage[]): string => {
  const step = 26
  const body = list
    .map((s, i) => `<g transform="translate(${i * step} 0)">${nodeBody(s.status, !!s.cycle, false, isClosedByMap(s))}</g>`)
    .join('')
  return svg(stripWidth(list), 13, Math.max(22, list.length * step - 4), body)
}

/** A strip's own width in CSS pixels: drawn at it, so the picture never waits on its markup to know its size. */
export const stripWidth = (list: Stage[]): number => Math.round(Math.max(22, list.length * 26 - 4) * 0.6)

/** A round's colour: green for one that passed ({@link isRoundPassing}), else slate, past the loop's limit too. */
export const verdictFill = (r: Round): string => (isRoundPassing(r) === true ? GREEN : SLATE)

/**
 * A cycle's rounds as chips: the number of major remarks in each, every round alike; past
 * five rounds, the first two and the last two with a dash between ({@link shownRounds}). `isRunning`: the
 * loop goes on, so an empty slot follows for the next round (dashed blue while `isRoundRunning`); none for the rounds
 * the loop's limit leaves, which is the agent's business.
 */
export const roundsSvg = (
  s: Stage,
  isRunning: boolean,
  isRoundRunning: boolean,
): { source: string; width: number; height: number } => {
  const rs = s.cycle?.rounds ?? []
  const step = 24
  // A round's colour says how it went, not where it stands against the loop's limit.
  const fills = rs.map(r => verdictFill(r))
  const parts: string[] = []
  let x = 0
  for (const i of shownRounds(rs.length)) {
    if (i < 0) {
      parts.push(`<rect x="${x + 1}" y="10" width="10" height="2.2" rx="1.1" fill="${LINE}"/>`)
      x += 14
      continue
    }
    const r = rs[i]
    const fill = fills[i]
    if (!r || !fill) continue
    const cx = x + 11
    const isPass = fill === GREEN
    const mark =
      r.issues !== undefined && isRoundPassing(r) !== true
        ? `<text x="${cx}" y="14.9" text-anchor="middle" font-family="Segoe UI,-apple-system,sans-serif" font-size="11" font-weight="700" fill="#fff">${r.issues}</text>`
        : `<g transform="translate(${x} 0)">${isPass ? MARK.check.replace('#fff', GREEN) : MARK.check}</g>`
    const shapeFill = isPass ? 'none' : fill
    const stroke = isPass ? ` stroke="${GREEN}" stroke-width="2"` : ''
    parts.push(`<circle cx="${cx}" cy="11" r="${isPass ? 8 : 9}" fill="${shapeFill}"${stroke}/>${mark}`)
    x += step
  }
  if (isRunning) {
    parts.push(
      isRoundRunning
        ? `<circle cx="${x + 11}" cy="11" r="7.8" fill="none" stroke="${RUN_HEX}" stroke-width="1.8" stroke-dasharray="3 2.4"/>`
        : `<circle cx="${x + 11}" cy="11" r="7.8" fill="none" stroke="${LINE}" stroke-width="1.6"/>`,
    )
    x += step
  }
  const vw = Math.max(22, x - 2)
  const h = 20
  return { source: svg(Math.round((vw * h) / 22), h, vw, parts.join('')), width: Math.round((vw * h) / 22), height: h }
}

export const ARROW = { right: 'M9.2 7l4 4-4 4', down: 'M7 9.2l4 4 4-4', up: 'M7 12.8l4-4 4 4' }

/**
 * «Opens»: an arrow in a circle that follows what its row does. A row that opens an item itself (a card that holds
 * something, the folded run of done stages, a stage's folded done substages): right, down once open. A row that only
 * makes a list longer or shorter (`isList`: the stages further ahead): down while folded, up while unfolded.
 */
export const chevronSvg = (isOpen: boolean, color: string, isList = false): string =>
  svg(
    18,
    18,
    22,
    `<circle cx="11" cy="11" r="10" fill="${color}2E"/><path d="${isList ? (isOpen ? ARROW.up : ARROW.down) : isOpen ? ARROW.down : ARROW.right}" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`,
  )

/** The width of one decision sign on a card's title row. */
export const DOT_STEP = 9

/**
 * A stage's decisions as dots, in order: filled violet yours, a violet ring the agent's, a grey ring with no author.
 * One a review challenged, not settled yet, wears an orange ring around its dot, drawn smaller.
 */
export const dotsSvg = (list: CardItem[]): string => {
  const w = Math.max(DOT_STEP, list.length * DOT_STEP)
  const body = list
    .map((it, i) => {
      const cx = (i * DOT_STEP + DOT_STEP / 2).toFixed(1)
      const a = authorOf(it)
      const isRing = isRinged(it)
      const dot =
        a === 'user'
          ? `<circle cx="${cx}" cy="5" r="${isRing ? 2.6 : 3.6}" fill="${VIOLET}"/>`
          : `<circle cx="${cx}" cy="5" r="${isRing ? 2.2 : 3}" fill="none" stroke="${a === 'agent' ? VIOLET : LINE}" stroke-width="${isRing ? 1.2 : 1.4}"/>`
      return isRing ? `${dot}<circle cx="${cx}" cy="5" r="4.2" fill="none" stroke="${ORANGE}" stroke-width="1.1"/>` : dot
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="10" viewBox="0 0 ${w} 10">${body}</svg>`
}

/** A stage where you decide: a grey ring with a pause sign, an outline only: amber stays for a stage that waits now. */
export const stopSvg = (): string =>
  svg(
    14,
    14,
    22,
    `<circle cx="11" cy="11" r="8.2" fill="none" stroke="${LINE}" stroke-width="1.7"/><rect x="7.9" y="7.2" width="2.2" height="7.6" rx="0.9" fill="${LINE}"/><rect x="11.9" y="7.2" width="2.2" height="7.6" rx="0.9" fill="${LINE}"/>`,
  )

export const askSvg = (): string =>
  svg(
    18,
    18,
    22,
    `<circle cx="11" cy="11" r="9.6" fill="${RUN_HEX}1F" stroke="${RUN_HEX}" stroke-width="1.4"/><text x="11" y="15.6" text-anchor="middle" font-family="Segoe UI, system-ui, sans-serif" font-size="13" font-weight="700" fill="${RUN_HEX}">?</text>`,
  )

export const BAR_COLOR: Record<StageStatus, string> = {
  done: GREEN,
  run: RUN_HEX,
  wait: WAIT_HEX,
  missed: ORANGE,
  skipped: SLATE,
  ahead: `${LINE}55`,
}

/** The progress bar's height: the bar, the arrow over the current stage, the ticks under the stages where you decide. */
export const BAR_H = 24

/**
 * Every stage of the plan as a segment, substages as slices of it: where the work is, at a glance. A stage where you
 * decide has a grey tick under its segment. A stage the map closed by itself ({@link isClosedByMap}: another stage
 * started, the list took up other work) is hollow, as its node is: closed without a mark, not done, as the head's count
 * says. A stage that is over sets how its done slices look, as the head counts it: one the agent marked done is filled
 * whole, a substage the map closed with it too; one the map closed is hollow whole, a substage the agent marked done in
 * it too. A stage still at work leaves each slice its own: one the map closed because the next one started is hollow.
 */
export const progressSvg = (tk: Task, width: number): string => {
  const top = tk.stages.filter(s => !s.parent)
  const n = Math.max(1, top.length)
  const w = Math.round(width)
  const gap = 3
  const seg = (w - gap * (n - 1)) / n
  const H = BAR_H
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
    const pieces = subs.length ? subs : [s]
    const k = pieces.length
    const pg = k > 1 ? 1 : 0
    const pw = (seg - pg * (k - 1)) / k
    const rx = k > 1 ? 1.5 : 3
    // A done slice is hollow as its stage is, once the stage is over; while it is at work, as the slice itself is.
    const isHollow = (p: Stage): boolean => p.status === 'done' && (s.status === 'done' ? isClosedByMap(s) : isClosedByMap(p))
    pieces.forEach((p, j) => {
      const x = x0 + j * (pw + pg)
      const st = p.status
      parts.push(
        isHollow(p)
          ? `<rect x="${(x + 0.65).toFixed(1)}" y="${y + 0.65}" width="${Math.max(1, pw - 1.3).toFixed(1)}" height="${h - 1.3}" rx="${rx}" fill="none" stroke="${BAR_COLOR.done}" stroke-width="1.3"/>`
          : `<rect x="${x.toFixed(1)}" y="${y}" width="${Math.max(1, pw).toFixed(1)}" height="${h}" rx="${rx}" fill="${BAR_COLOR[st]}"/>`,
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
    if (s.isStop) {
      const cx = x0 + seg / 2
      parts.push(`<rect x="${(cx - 0.9).toFixed(1)}" y="20.4" width="1.8" height="3.6" rx="0.9" fill="${LINE}"/>`)
    }
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}">${parts.join('')}</svg>`
}

/**
 * A task the agent set aside for other work, among the other tasks: a grey disc with a pause sign, never a tick, as it
 * is not done. Unlike the outlined ring of a stage where you decide ({@link stopSvg}).
 */
export const asideSvg = (size = 14): string => svg(size, size, 22, `<circle cx="11" cy="11" r="8.4" fill="${LINE}"/>${MARK.pause}`)

/** A green ring: nothing waits for you. */
export const ringSvg = (): string => svg(14, 14, 22, `<circle cx="11" cy="11" r="7.4" fill="none" stroke="${GREEN}" stroke-width="2.2"/>`)
