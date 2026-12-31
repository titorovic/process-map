// The task's own file: progress.json beside its state file, read back in a later session and written after each
// change. A file the mod did not write, or another task's, is never written over.
import type { EngineInterface } from 'claude-code'

import type { Task } from '../types'
import { updateBoard } from './board'
import {
  brokenPath,
  fit,
  inForceText,
  isMapFile,
  MAP_KIND,
  mergeTasks,
  mirrorPath,
  normalizeTask,
  savedHasMore,
  seenOnReturn,
  slug,
  stageIdsText,
  uncut,
  type JoinConflict,
} from './model'
import type { ProgressInput } from './protocol'

/**
 * A task the panel has not seen in this session comes back from its progress.json. A task the board holds already
 * is joined with the file when it first gets that file, or when the file holds decisions the board does not, or later
 * changes to them (another chat replaced one, a review challenged one): the board never writes over a history it lacks. A file that holds another task is never written over: the call is
 * refused with the id to pass. A file this mod did not write is never changed or moved: the call is refused. A map
 * of the mod's own that cannot be read is put aside under another name, and the task starts afresh. A task it brings
 * back takes `act`, the user's latest act in this session, as {@link seenOnReturn} says: what they saw before it is no
 * news of an absence. A history too big for the session even cut short is not joined: the call is refused, and `full`
 * names the task, which takes no call for the rest of the session. The agent hears what a task brought back holds:
 * its stage ids with their status and the decisions in force, so that its next plan keeps those ids or renames them
 * with from.
 */
export async function restore(
  $: EngineInterface,
  input: ProgressInput,
  act?: { at: number; isChat: boolean },
): Promise<{ deny?: string; task?: string; note?: string; full?: string }> {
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
  let merged = false
  let isBack = false
  let renamed: [string, string][] = []
  let conflicts: JoinConflict[] = []
  const isStored = await updateBoard($, x => {
    const cur = x.tasks.find(t => t.id === saved.id)
    // Made the active one as it comes back: else the board, full, would put it straight into the archive.
    if (!cur) {
      const back = act && act.at > 0 ? seenOnReturn(saved, act.at, act.isChat) : saved
      isBack = true
      return fit({ ...x, activeId: saved.id, tasks: [...x.tasks, back] })
    }
    merged = !cur.file || mirrorPath(cur.file) !== path || savedHasMore(cur, saved)
    if (!merged) return x
    const m = mergeTasks(cur, saved)
    renamed = m.renamed
    conflicts = m.conflicts
    // The history that comes back can be more than the session keeps: cut to fit as a board is (the file keeps it
    // whole), the task joined the active one, as a task that comes back is.
    return fit({ ...x, activeId: saved.id, tasks: x.tasks.map(t => (t === cur ? m.task : t)) })
  })
  if (!isStored) {
    return {
      full: saved.id,
      deny: `The map of task "${saved.id}" with the history saved in ${path} is past what this session stores, even cut short: it is not joined, and no call for this task will be recorded in this session; ${path} stays as it is. Tell the user in one line that this task's map is full. Go on with the next part of the work as a new task, with a state file in a folder of its own.`,
    }
  }
  // The saved refs stand: a decision only the board held whose ref the file uses has a new one, and the agent hears it.
  const moved = renamed.length
    ? ` The saved history keeps its refs; decisions recorded only on the map are renumbered after them: ${renamed.map(([a, b]) => `${a} → ${b}`).join(', ')}. Use the new refs.`
    : ''
  // A decision replaced in both, differently: the decisions in force at the end of the two lines stay so, and the agent
  // keeps one. The decision replaced twice cannot be replaced again: the new decision replaces the other end, in the
  // words of the one kept, so the two lines end in the same decision and the next join finds no conflict.
  const twice = conflicts
    .map(c => {
      const now = c.thereNow !== c.there || c.hereNow !== c.here ? `; in force now: ${c.thereNow} and ${c.hereNow}` : ''
      return ` ${c.ref} was replaced twice (${c.there} in the copy, ${c.here} here${now}): keep one — record a new decision in the same words as the one you keep, with replaces: the other one (${c.thereNow} or ${c.hereNow}).`
    })
    .join('')
  if (isBack) {
    // The agent of a new session hears what came back: a plan with other ids would show these stages twice.
    const decisions = inForceText(saved)
    return {
      task: saved.id,
      note: ` Brought back from ${path}: ${saved.stages.length ? `stages ${stageIdsText(saved)}` : 'no stages'}${decisions ? `; decisions in force: ${decisions}` : ''}. Keep these stage ids in the plan (a stage's name may change, its id stays); to rename one, give the new id with from: its old id.`,
    }
  }
  return { task: saved.id, ...(merged ? { note: ` Joined with the history saved in ${path}.${moved}${twice}` } : {}) }
}

/**
 * Writes the task's progress.json in one step: a half-written file is never left behind. A file there that this
 * mod did not write, or that holds another task's map, is left as it is.
 */
export async function mirror($: EngineInterface, task: Task): Promise<string> {
  if (!task.file) return ''
  const path = mirrorPath(task.file)
  const tmp = `${path}.tmp`
  let saved: Task | undefined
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
      // A file that holds a decision the task lacks, or a later change to one, is a history the board lacks: never
      // written over.
      saved = normalizeTask(old)
      if (saved && savedHasMore(task, saved)) {
        return ` ${path} was not written: it holds decisions, or later changes to them, that the map's task lacks. Call op plan with task "${task.id}" and file to join them, then go on.`
      }
    }
    // What the board cut short to fit the session is written whole, from the copy the file holds.
    const whole = saved ? uncut(task, saved) : task
    await $.fs.write(tmp, JSON.stringify({ v: 1, kind: MAP_KIND, ...whole }, null, 1))
    await $.fs.rename(tmp, path)
    return ''
  } catch (err) {
    return ` progress.json was not written: ${String(err)}`
  }
}
