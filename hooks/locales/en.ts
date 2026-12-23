// The words of the process map's interface, in English: the source every other language is translated from.
//
// For a translator:
// - The map is a panel beside the chat. An AI agent works on a task in stages and marks each step there; the
//   person reading the panel ("you") sees which stage the agent is on, what it decided and what it needs from
//   them. The panel speaks to that person directly, as "you", never about "the user".
// - A word in braces, such as `{n}` or `{stage}`, is filled in by the program: keep each one as it is, and move it
//   where your grammar wants it.
// - `{stage}`, `{next}` and `{task}` are a stage's or a task's name already in quotes (see `common.quoted`);
//   `{name}` is a name without quotes.
// - `{time}` is a short duration such as "5 min" or "1 h 20 min" (see the `time.*` keys).
// - An entry with `one` / `few` / `many` / `other` depends on the number `{n}`: give the forms your language
//   uses (`other` is required; `one` is n = 1 in English, `few` and `many` are for Slavic languages, see
//   `pluralCategory` in hooks/i18n.ts).
// - ALL-CAPS entries are section headings: keep them in capitals if your script has them.
// - Symbols before a text (▶ ✓ ⏸ ↻ ! ●) are added by the program: do not put them in.
// - Keep texts short: they sit in a narrow panel.
export const en = {
  // ── Common ──────────────────────────────────────────────────────────────────
  /** The title of the panel. */
  'pane.title': 'Work progress',
  /** The name the progress tool shows under in the chat, where the agent's calls are listed. */
  'tool.title': 'Progress map',
  /** A stage's or a task's name quoted inside a sentence. */
  'common.quoted': '“{text}”',
  /** A label before its text, such as "Your call: …". `{label}`: the label. */
  'common.label': '{label}: ',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} min',
  /** `{h}` hours and `{m}` minutes. */
  'time.hourMin': '{h} h {m} min',
  'time.days': '{n} d',

  // ── Clock times on a stage's card ───────────────────────────────────────────
  // The time is always 24-hour HH:MM; only the date part and the words around it are translated.
  /** Twelve short month names, comma-separated, January first. Used by `clock.date` as `{mon}`. */
  'clock.months': 'Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec',
  /**
   * A day other than today. `{d}` day, `{dd}` day in two digits, `{m}` month number, `{mm}` month in two digits,
   * `{mon}` short month name from `clock.months`.
   */
  'clock.date': '{mon} {d}',
  /** A time on another day. */
  'clock.withDate': '{time}, {date}',
  /** A finished stage: when it started and ended. */
  'clock.range': '{start} – {end}',
  /** A stage at work: when it started. */
  'clock.since': 'from {time}',
  /** A finished stage whose start is unknown. */
  'clock.until': 'until {time}',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  // Read aloud for a stage's sign and listed under "Legend".
  'status.done': 'done',
  'status.run': 'in progress',
  /** Also the state of a review loop that waits for you. */
  'status.wait': 'waiting for you',
  'status.missed': 'missed',
  'status.skipped': 'skipped for a reason',
  'status.ahead': 'ahead',

  // ── Review loops ────────────────────────────────────────────────────────────
  // A stage can be a review loop: rounds of review and fixes. A round ends with a verdict.
  'verdict.pass': 'accepted',
  'verdict.revise': 'needs changes',
  /** A spot check: a quick check after the last round, not counted as a round. */
  'cycle.spotCheck': 'Spot check',
  'cycle.round': 'Round {n}',
  /** How the last round went. `{what}`: `cycle.spotCheck` or `cycle.round`; `{verdict}`: `verdict.*` or the reviewer's own word. */
  'cycle.last': '{what}: {verdict}',
  /** The same, with the number of major issues found: `{issues}` is `cycle.majorIssues`. */
  'cycle.lastWithIssues': '{what}: {verdict}, {issues}',
  'cycle.majorIssues': { one: '{n} major issue', other: '{n} major issues' },
  'cycle.roundRunning': 'round {n} in progress',
  /** The last round asked for changes, and the agent is making them. */
  'cycle.fixing': 'fixing now',
  'cycle.notStarted': 'first round not started yet',
  'cycle.roundsLeft': 'rounds left: {left} of {max}',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  // Pills that flag a deviation from the plan; the program puts "! " before each.
  'pill.missed': 'missed',
  'pill.offPlan': 'off-plan',
  /** The agent went back to a stage it had already finished. */
  'pill.return': 'reopened',
  /** The map closed the stage itself because another one started; the agent never marked it done. */
  'pill.noMark': 'unmarked',
  /** More review rounds than the process allows. */
  'pill.overLimit': 'over limit',
  /** How long the stage has waited for you. */
  'mark.waiting': 'waiting {time}',
  /** One helper agent works on the stage, for `{time}`. */
  'mark.agentWorking': 'agent working · {time}',
  /** Several helper agents work on the stage (n is 2 or more); `{time}`: the longest one so far. */
  'mark.agentsWorking': { other: '{n} agents working · {time}' },
  /** Helper agents work on the stage's substages. */
  'mark.waitingAgents': 'waiting for agents: {n} · {time}',
  /** The agent has been busy for `{time}` without reporting a step. */
  'mark.noMarks': 'no marks for {time}',
  'mark.running': 'running {time}',
  /** A stage the plan marks as optional. */
  'mark.optional': 'optional',

  // ── Why a stage is flagged (inside its card) ───────────────────────────────
  'state.missed': 'missed: never marked, and the next stage started',
  'state.skipped': 'skipped: {reason}',
  'state.dropped': 'removed from the plan: {reason}',
  /** In place of `{reason}` when none was given. */
  'state.noReason': 'no reason given',
  'state.autoClosed': 'closed without a mark from the agent: another stage started',
  'state.return': 'went back to a stage already done',
  'state.offPlan': 'this stage is not in the plan',
  'state.overLimit': 'more rounds than the process allows (at most {max})',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'ROUNDS',
  'round.issues': { one: '{n} issue', other: '{n} issues' },
  'section.needs': 'NEEDED FROM YOU',
  'section.answers': 'ANSWERS TO YOUR QUESTIONS',
  'section.decisions': 'DECISIONS',
  'section.status': 'STATUS AND PROBLEMS',
  /** A fold that holds the older status notes. */
  'section.statusEarlier': 'earlier · {n}',
  /** Helper agents the agent started for this stage. */
  'section.agents': 'AGENTS · {n}',
  'section.agentsAtWork': 'AGENTS AT WORK · {n}',
  'agent.working': 'working {time}',
  'agent.failed': 'failed',
  'agent.doneIn': 'done in {time}',
  /** Who made a decision: you, or the agent. Followed by ":" and the decision (in the task's list, by " · " and the stage). */
  'decision.byYou': 'Your call',
  'decision.byAgent': 'Agent’s call',
  /** After a decision: why it was taken. */
  'decision.why': '— why: {why}',
  /** After a decision: the alternatives turned down. */
  'decision.rejected': 'rejected: {rejected}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  /** Read aloud for the arrow that opens or folds a card. */
  'chevron.expand': 'expand',
  'chevron.collapse': 'collapse',
  /** A row that folds finished substages into a strip of small signs: its label for a screen reader. */
  'subs.doneLabel': 'Substages done: {n}',
  'subs.done': { one: '{n} substage done', other: '{n} substages done' },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': 'DONE',
  'section.now': 'NOW',
  'section.ahead': 'AHEAD',
  /** The row that folds the finished stages: its label for a screen reader. */
  'fold.label': 'Finished stages',
  'fold.stagesDone': { one: '{n} stage done', other: '{n} stages done' },
  'fold.collapse': 'Collapse',
  /** Read aloud for the strip of small signs of finished stages. */
  'fold.alt': 'stages done: {n}',
  'ahead.more': { one: '{n} more stage ahead', other: '{n} more stages ahead' },
  /** The label of the button that folds the stages ahead again. */
  'ahead.collapseLabel': 'collapse',
  'ahead.collapse': 'hide the later stages',

  // ── The task's head ─────────────────────────────────────────────────────────
  // A line on what the agent does now, in two parts: a bold head and, after ":", a detail.
  'head.taskDone': 'Task complete',
  'head.agentElsewhere': 'The agent is on another task',
  'head.lastMarkHere': 'last mark here {time} ago',
  'head.agentWorking': 'The agent is working',
  'head.lastMark': 'last mark {time} ago',
  /** Helper agents at work while the agent itself waits for them. */
  'head.agentsWorking': { one: '{n} agent working', other: '{n} agents working' },
  /** The helper agent that has worked the longest, for `{time}`. */
  'head.longest': 'the longest for {time}',
  'head.agentWaits': 'The agent is waiting for you',
  'head.seeAbove': 'what it needs is listed above, under “Needed from you”',
  'head.agentStopped': 'The agent stopped {time} ago',
  'head.stageNotClosed': '{stage} is not closed — write in the chat so it goes on',
  'head.agentIdle': 'The agent is idle',
  /** The program puts "! " before it. */
  'head.deviations': { one: '{n} deviation', other: '{n} deviations' },
  'head.decisions': 'decisions: {n}',
  /** Stages done out of all top-level stages. */
  'head.progress': '{done} of {total} done',
  /** The agent's next step. */
  'head.next': 'Next: {text}',
  /** Labels before the task's goal and where its result is; followed by the text. */
  'head.goal': 'Goal:',
  'head.result': 'Result:',
  'head.allDecisions': 'ALL DECISIONS OF THE TASK · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  /** You are looking at another task: a link back to the one the agent works on. */
  'top.agentIn': 'The agent is now in {task}',
  'needs.title': 'Needed from you · {n}',
  /** A request that is a question form in the chat. */
  'need.form': 'answer the question in the form: {text}',
  /** A stage waits for you without a request of its own. */
  'need.stageWaits': 'the stage is waiting for you',
  /** Claude Code asks you to allow an action. */
  'need.permission': 'an action needs your permission in the chat',
  /** A request you have written about since, while the agent marked `{marks}` steps. */
  'need.wroteSince': {
    one: 'you have written once since the request · agent marks: {marks}',
    other: 'you have written {n} times since the request · agent marks: {marks}',
  },
  /** The agent stopped while a stage is still open and nothing is asked of you. */
  'halt.title': 'The agent stopped with a stage open',
  'halt.text': '{stage} · no marks for {time}. Write in the chat so the agent goes on or closes the stage.',
  'top.nothingNeeded': 'Nothing is needed from you now',
  /** What changed since you last looked. */
  'away.title': 'While you were away · {time}',
  'away.read': 'mark as read',
  'away.more': 'and {n} more — in the event log below',
  'empty.text': 'No map yet: the agent draws one itself when it takes on a task with stages.',
  'empty.button': 'Ask the agent to keep a map',
  'feed.title': 'Event log · {n}',
  'feed.ago': '{time} ago · {text}',
  'others.title': 'Other tasks in this chat · {n}',
  'others.agentHere': 'agent here',
  'others.archive': 'Also in the archive: {n}. The map of such a task comes back when the agent takes it up again.',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Legend',
  'legend.missed': 'missed or off-plan',
  'legend.cycle': 'review loop: a number in a circle is how many major issues, a diamond is a spot check, a dashed circle is a round in progress',
  /** A blue dot before a stage's name. */
  'legend.new': 'changed while you were away',
  'legend.footDesktop': 'Everything on the map comes from the agent’s marks · hover a card and press “?” to ask about it',
  'legend.footTerminal': 'Everything on the map comes from the agent’s marks · ? asks about a row',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  /** The "?" button by each row: asks the agent to explain the row in plainer words. */
  'ask.label': 'Explain',
  'ask.pending': 'explaining…',
  'ask.placeholder': 'What is unclear?',
  'ask.submit': 'Send',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': 'Needed from you: {text}',
  'band.needsMore': 'Needed from you: {text} and {n} more',
  /** The button that opens the panel. */
  'band.open': 'Map',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'No map yet',
  'widget.agentStopped': 'agent stopped: {stage} not closed',
  'widget.agentWorking': 'agent working: {name}',
  'widget.agentWaiting': 'agent waiting',
  'widget.needs': 'needed from you: {n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  /** A form with one question and no text. */
  'form.question': 'question',
  /** A form with several questions: their headings, then how many. */
  'form.questions': { one: '{headers} ({n} question)', other: '{headers} ({n} questions)' },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description': 'Open the progress map; /map sync: the agent builds the map or reviews it (stages, statuses, decisions)',
  'command.syncReply': 'Map opened; asked the agent to build it or review it.',
  'command.openReply': 'Progress map opened.',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  // Sent in your language; the program names in them (progress, op="plan", drop, from, parallel, row) stay as they are.
  /** Sent by "/map sync" and by the button of an empty map. */
  'prompt.sync':
    'Check the progress map against the work. If we are working on a task with stages and the map does not have it, make a plan: progress op="plan" with the task\'s state file; if a progress.json lies beside that file, take the task id from there, and the whole history comes back. If there is a map, review it as a whole: are the stages themselves right (remove extra ones with drop and a reason, add missing ones, rename inaccurate ones with a new op="plan" and from; mark parallel a stage whose substages run at the same time), and their statuses, decisions and waits. If there is no task with stages now, say so in one line.',
  /** Sent by the "?" of a row. `{row}`: the row's text in quotes; `{key}`: the row's id, keep it as is. */
  'prompt.explain':
    'Explain the map row {row}. Answer in the panel in one or two plain lines: progress op="explain", row="{key}"; more fully in the chat.',
  /** The same, with your question. */
  'prompt.explainQuestion':
    'Explain the map row {row}: {question}. Answer in the panel in one or two plain lines: progress op="explain", row="{key}"; more fully in the chat.',

  // ── Event log entries (kept with the task, in the language of the moment) ───
  'feed.missed': '{stage} missed: never marked',
  'feed.return': 'back to {stage}',
  /** `{next}`: the stage that started. */
  'feed.autoClosed': '{stage} closed without a mark: {next} started',
  'feed.skippedNoReason': '{stage} skipped with no reason',
  'feed.done': '{stage} done',
  'feed.waiting': '{stage} is waiting for you',
  'feed.dropped': '{stage} removed from the plan: {reason}',
  'feed.offPlan': '{stage} — off-plan',
  /** A review round ended. `{what}`: `feed.spotCheck` or `feed.round`. */
  'feed.roundEnd': '{stage}: {what} → {verdict}',
  'feed.roundEndIssues': '{stage}: {what} → {verdict}, issues: {n}',
  'feed.spotCheck': 'spot check',
  'feed.round': 'round {n}',
  'feed.need': 'needed from you: {text}',
  'feed.decision': 'decision: {text}',
  'feed.answer': 'answer: {text}',
  'feed.agentFailed': 'agent failed: {label}',
  /** The first line of the agent's reply at the end of its turn. */
  'feed.turn': 'agent replied: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  /** An optional stage that was passed over. */
  'note.notNeeded': 'not needed',
  'note.skippedNoReason': 'skipped with no reason',
  /** A missed stage the agent marked done afterwards. */
  'note.markedLater': 'marked later',
  /** A helper agent whose end the map never heard of. */
  'note.agentEndUnknown': 'end of work not marked',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'The map could not be drawn: an error in the map mod.',
  'error.hint': 'Type /map sync so the agent rebuilds the map, or tell the agent about the error.',
}
