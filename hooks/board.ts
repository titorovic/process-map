// The board: every task of the chat, kept with the transcript, and the one way it is read and changed. The other
// values (what is live in the session, the panel's own state, the minute) are register.tsx's: a value is read and
// written only in the file that declares it.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Board } from '../types'
import { BOARD_MAX, fit, normalizeBoard } from './model'

// The shape stays `board-1`: a board an older version stored is read, not dropped, and comes back in today's form
// (`normalizeBoard`). A log entry of a request closed or answered that names no request, as 0.8 pre-release builds
// wrote it, is matched to its request there, once: the first write stores it with the request's id (or as matched to
// none), and the mark on the request.
const board = atom({ plugin: 'process-map', key: 'board' } as const, { tasks: [] } as Board, {
  shape: 'board-1',
})

/**
 * The board as stored, read as a file is: a value an older version wrote comes back in today's form. A function
 * declaration, as every helper `$` is handed to past an import must be.
 */
export async function readBoard($: EngineInterface): Promise<Board> {
  return normalizeBoard(await read($, board))
}

/**
 * Changes the board as `readBoard` reads it; a change that changes nothing writes back what was stored. A board past
 * what the session stores is cut to fit (`fit`), and one still past it is not stored: the board stays as it was, and
 * the answer is false.
 */
export async function updateBoard($: EngineInterface, change: (b: Board) => Board): Promise<boolean> {
  let isStored = true
  await update(
    $,
    board,
    b => {
      // A write retried after another one landed first is judged again: only the last try's answer counts.
      isStored = true
      const n = normalizeBoard(b)
      const x = change(n)
      if (x === n) return b
      const y = JSON.stringify(x).length > BOARD_MAX ? fit(x) : x
      if (JSON.stringify(y).length <= BOARD_MAX) return y
      isStored = false
      return b
    },
    { lasts: 'transcript' },
  )
  return isStored
}
