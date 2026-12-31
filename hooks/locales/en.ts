// The words of the process map's interface, in English: the source every other language is translated from.
//
// For a translator:
// - The map is a panel beside the chat. An AI agent works on a task in stages and marks each step there; the
//   person reading the panel ("you") sees which stage the agent is on, what it decided and what it needs from
//   them. The panel speaks to that person directly, as "you", never about "the user".
// - A word in braces, such as `{n}` or `{stage}`, is filled in by the program: keep each one as it is, and move it
//   where your grammar wants it.
// - `{stage}`, `{next}`, `{parent}` and `{task}` are a stage's or a task's name already in quotes (see `common.quoted`);
//   `{name}` is a name without quotes.
// - `{time}` is a short duration such as "5 min", "1 h 20 min" or "under a minute" (see the `time.*` keys);
//   `{ago}` is a moment in the past: "5 min ago" or "just now" (`time.ago`, `time.justNow`).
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
  /** A label before its text, such as "Task complete: …". `{label}`: the label. */
  'common.label': '{label}: ',
  /** Between two parts of one line where a sentence would put a semicolon: «why: …; your note: …». */
  'common.sep': '; ',
  /** Between the parts of a list inside one line: a document's state and its review, «in progress, review PASS». */
  'common.comma': ', ',
  /** The word a link shows in place of a bare web address, such as where the task's result is. */
  'common.link': 'link',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} min',
  /** Whole hours: «2 h», never «2 h 0 min». */
  'time.hour': '{n} h',
  /** `{h}` hours and `{m}` minutes. */
  'time.hourMin': '{h} h {m} min',
  'time.days': '{n} d',
  /** A duration under a minute, as in «running under a minute». */
  'time.underMin': 'under a minute',
  /** A moment in the past; `{time}` is a duration. Filled in for `{ago}`. */
  'time.ago': '{time} ago',
  /** The same, less than a minute ago. */
  'time.justNow': 'just now',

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
  /** A clock time a stage began at, where only its start is known. */
  'clock.since': 'since {time}',
  /** A finished stage whose start is unknown. */
  'clock.until': 'until {time}',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  // Read aloud for a stage's sign and listed under "Legend".
  'status.done': 'done',
  'status.run': 'in progress',
  /** Also the state of a review loop that waits for you. */
  'status.wait': 'waiting for you',
  'status.missed': 'not marked',
  'status.skipped': 'skipped',
  'status.ahead': 'ahead',

  // ── Review loops ────────────────────────────────────────────────────────────
  // A stage can be a review loop: rounds of review and fixes. A round ends with a verdict, shown as the reviewer gave it.
  'cycle.round': 'Round {n}',
  /** How the last round went. `{what}`: `cycle.round`; `{verdict}`: the reviewer's verdict as given (PASS, REVISE). */
  'cycle.last': '{what}: {verdict}',
  /** The same, with the number of major issues found: `{issues}` is `cycle.majorIssues`. */
  'cycle.lastWithIssues': '{what}: {verdict}, {issues}',
  'cycle.majorIssues': { one: '{n} major issue', other: '{n} major issues' },
  'cycle.roundRunning': 'round {n} in progress',
  /** The last round asked for changes, and the agent is making them. */
  'cycle.fixing': 'fixing now',
  /** The same while the agent is not at work: the changes wait for it. */
  'cycle.fixPending': 'fixes pending',
  'cycle.notStarted': 'first round not started yet',
  /** Under a review loop that is over, dimmed (in orange when it was marked done on a round that did not pass): how many rounds it took and the last verdict as the reviewer gave it. */
  'cycle.summary': { one: '{n} round · last: {verdict}', other: '{n} rounds · last: {verdict}' },

  // ── Short marks on a stage's title row ──────────────────────────────────────
  // Pills that flag a deviation from the plan; the program puts "! " before each.
  'pill.missed': 'not marked',
  /** The map closed the stage itself because another one started; the agent never marked it done. */
  'pill.noMark': 'closed without a mark',
  /** How long the stage has waited for you. */
  'mark.waiting': 'waiting {time}',
  /** How long the stage has been at work: since it started, or since the agent went back to it. */
  'mark.running': 'running {time}',
  /** A stage the plan marks as optional. */
  'mark.optional': 'optional',
  /** On a stage ahead where you will decide (a stop in the plan), beside a small sign. */
  'mark.stop': 'your decision',

  // ── Why a stage is flagged (inside its card) ───────────────────────────────
  'state.missed': 'the agent did not mark this stage and moved on to the next',
  'state.skipped': 'skipped: {reason}',
  'state.dropped': 'removed from the plan: {reason}',
  /** In place of `{reason}` when none was given. */
  'state.noReason': 'no reason given',
  'state.autoClosed': 'closed without a mark: another stage started',
  /** In orange on a substage the map closed because its stage was marked done while it was still at work; `{parent}` is that stage, named in quotes. */
  'state.autoClosedWithParent': 'closed without a mark: {parent}, the stage it belongs to, was marked done',
  /** In orange on an item of the agent's own task list the map closed because the list took up other work while it was still open. */
  'state.autoClosedOtherWork': 'closed without a mark: the agent took up other work',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'ROUNDS',
  'round.issues': { one: '{n} major issue', other: '{n} major issues' },
  /** Under a review round, dimmed, when given: what was done with the remarks. */
  'round.fixed': 'fixed: {fixed}',
  'section.needs': 'NEEDED FROM YOU',
  /** A heading of its own on a stage's card, in orange: requests closed with their stage before an answer was recorded. Nothing waits for you there. */
  'section.unanswered': 'QUESTIONS WITH NO ANSWER RECORDED',
  'section.answers': 'ANSWERS TO YOUR QUESTIONS',
  /** Your own answers to the agent's question forms. */
  'section.formAnswers': 'YOUR FORM ANSWERS',
  'section.status': 'STATUS AND PROBLEMS',
  /** A toggle that shows the older status notes. */
  'section.statusEarlier': { one: '{n} earlier', other: '{n} earlier' },
  /** After a decision: why it was taken. */
  'decision.why': '· why: {why}',
  /** After a decision you made in a form: the note you wrote on it, apart from the agent's why. */
  'decision.userNote': 'your note: {note}',
  /** Under a decision's options (or alone, with none): why the other options lost. */
  'decision.rejected': 'rejected because: {rejected}',
  /** Sent with a decision a «?» asks about: when it was recorded on the map. `{time}`: a clock time such as 14:32. */
  'decision.recordedAt': 'recorded on the map at {time}',
  /** After a decision a later one replaced, dimmed: when, and the start of the one in force, in quotes. */
  'decision.replaced': 'replaced at {time} by {new}',
  /** The same as `decision.replaced` when the time is not known. */
  'decision.replacedNoTime': 'replaced by {new}',
  /** After a decision that replaced another, dimmed: the start of the old one's text, in quotes. */
  'decision.instead': 'instead of: {old}',
  /** After a decision a review round challenged and nothing has settled since; shown in orange. */
  'decision.challenged': 'challenged in review',
  /** Sent to the agent with «?» on a challenged decision it kept (`upheld`): the challenge is settled. Not on the card. */
  'decision.upheld': 'kept after review',
  /** `decision.upheld` with why the agent kept it. */
  'decision.upheldWhy': 'kept after review: {why}',
  /** Sent to the agent with «?» on a decision a later review round looked at (`covers`) and did not challenge. Not on the card. */
  'decision.reviewed': '✓ checked in review',
  /** A toggle under a decision: the options that were weighed for it. */
  'decision.options': 'Options · {n}',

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
  /** The button that folds the stages ahead again: its text and its label for a screen reader. */
  'ahead.collapse': 'Hide the later stages',

  // ── The task's head ─────────────────────────────────────────────────────────
  // A line on what the agent does now, in two parts: a bold head and, after ":", a detail.
  'head.taskDone': 'Task complete',
  /** A task the agent left for other work before it was done, with what was left open closed by the map: grey, not "complete". */
  'head.taskLeft': 'Task set aside',
  'head.taskLeftWhy': 'the agent took up other work',
  'head.agentElsewhere': 'The agent is on another task',
  'head.agentWorking': 'The agent is working',
  /** After `head.agentWorking`, while the agent named no step that still holds: the stage at work (`{stage}`, quoted). */
  'head.inStage': 'stage {stage}',
  /** The agent ended its turn while a stage is still open: how long ago. */
  'head.agentStopped': 'The agent stopped {ago}',
  /** After `head.agentStopped` in the small widget, which has no room for the block that says it in the panel. */
  'head.stageNotClosed': '{stage} is not closed — write in the chat so the agent goes on',
  'head.agentIdle': 'The agent is not working now',
  /** What a stage card's decision signs, one per author, say to a screen reader. `{list}`: `decisions.*` joined by " · ", a side with none left out. */
  'head.decisions': 'Decisions: {list}',
  /**
   * The toggles of the task's head that open your decisions, the agent's own, and those an older map stored with no
   * author: each a list of its own. `{n}`: how many are in force, or `decisions.replaced` when a later one replaced
   * them all. `head.decisionsNew`: after the agent's count, how many of its decisions came while you were away.
   */
  'head.decisionsYours': 'Your decisions · {n}',
  'head.decisionsAgent': 'The agent’s decisions · {n}',
  'head.decisionsNone': 'Decisions with no author · {n}',
  'head.decisionsNew': { one: '{n} new', other: '{n} new' },
  /**
   * Under the task's title, orange, when its map is past what the session stores even cut short: it stays as it was,
   * and the agent was told to go on with a new task.
   */
  'head.full': 'The map of this task is full: it no longer updates, and the agent goes on with a new task.',
  /** How many decisions are yours, the agent's, and stored with no author: «Decisions: you — 3 · agent — 7». */
  'decisions.yours': 'you — {n}',
  'decisions.agent': 'agent — {n}',
  'decisions.none': 'no author — {n}',
  /** How many decisions a later one replaced. */
  'decisions.replaced': 'replaced — {n}',
  /** How many decisions in force a review challenged and nothing has settled yet: in orange, on the decisions toggle of the task's head and in «while you were away». */
  'decisions.challengedShort': 'challenged — {n}',
  /** Stages done out of all top-level stages. */
  'head.progress': 'stages done: {done} of {total}',
  'head.progressSkipped': 'stages done: {done} of {total}, skipped: {skipped}',
  /** With the stages of a finished list the map closed when the agent took up other work: those are not done. */
  'head.progressClosed': 'stages done: {done} of {total}, closed without a mark: {closed}',
  'head.progressSkippedClosed': 'stages done: {done} of {total}, skipped: {skipped}, closed without a mark: {closed}',
  /** The agent's next step. */
  'head.next': 'Next: {text}',
  /** Under the task's title, below its summary: when the agent last wrote that summary. `{time}`: a clock time. */
  'head.summaryAt': 'updated {time}',
  /** A toggle under the task's summary when it is cut to three lines. */
  'head.summaryMore': 'Show in full',
  /**
   * Toggles in the task's head, and labels in what they open: its main risks, and the known approaches to it — how others
   * solve it (competitors and the practices known in the field) and what the task takes from them. Not «decisions»: the
   * decisions toggle stands beside it.
   */
  'head.risks': 'Risks',
  'head.research': 'Known approaches',
  /** A link after that line, to the research itself. */
  'head.researchLink': 'research',
  /** The first stage ahead where you will decide, under the next step; the program puts "⏸ " before it. */
  'head.nextStop': 'Your next decision — stage {stage}',
  /** The title of that task when the list has none of its own. */
  'auto.title': 'The agent’s task list',
  /** The decision groups on a stage's card: by who decided, newest first. `journal.newCount`: the agent's decisions recorded since you left. */
  'journal.yours': 'YOU DECIDED · {n}',
  'journal.agent': 'THE AGENT DECIDED ON ITS OWN · {n}',
  'journal.none': 'NO AUTHOR · {n}',
  /** After the count of the agent's own decisions, when some came while you were away: how many are new. */
  'journal.newCount': { one: '{n} NEW', other: '{n} NEW' },
  /** A toggle in the head's list of the agent's decisions, under its new ones, that shows its older ones. */
  'journal.earlier': { one: '{n} earlier', other: '{n} earlier' },
  /** A toggle at the end of a list of decisions in the head that shows those of its author a later one replaced. */
  'journal.replaced': 'Replaced decisions · {n}',
  /** The task's documents on one line: «Brief ✓ review PASS · Prototype — in progress · Spec — not yet». */
  'doc.run': 'in progress',
  'doc.ahead': 'not yet',
  'doc.review': 'review {verdict}',

  // ── The top of the panel ────────────────────────────────────────────────────
  /** You are looking at another task: a link back to the one the agent works on. */
  'top.agentIn': 'The agent is now in {task}',
  'needs.title': 'Needed from you · {n}',
  /** A request that is a question form in the chat, of one question or several. */
  'need.form': 'answer in the form: {text}',
  /** A stage waits for you without a request of its own. */
  'need.stageWaits': 'the stage is waiting for you',
  /** Claude Code asks you to allow an action. */
  'need.permission': 'an action needs your permission in the chat',
  /** The agent stopped while a stage is still open and nothing is asked of you: how long ago (`{ago}`, as in `head.agentStopped`). */
  'halt.title': 'The agent stopped {ago} with a stage open',
  /** Under it: what to do with the open stage (`{stage}`, quoted): go on with it or close it. Then, dimmed, the first line of its last reply (`feed.turn`). */
  'halt.text': 'Write in the chat so the agent goes on with {stage} or closes it.',
  'top.nothingNeeded': 'Nothing is needed from you now',
  /** What changed since you last looked; `away.read` hides it. */
  'away.title': 'While you were away · {time}',
  'away.read': 'Mark as read',
  /** More events than the lines shown: a link that opens the event log (the program adds " →"). */
  'away.more': { one: 'and {n} more — in the event log below', other: 'and {n} more — in the event log below' },
  /** Decisions recorded while you were away: a toggle that unfolds them under its line (the program adds " ▸" or " ▾"). */
  'away.decisions': 'Decisions: {list}',
  /** A row of the list `away.decisions` unfolds: a decision that replaced another meanwhile, the start of the new one's text and of the old one's, in quotes (the program adds the sign before it and " →" after). */
  'away.changed': '{new} · instead of: {old}',
  /** A review loop that ended a round while you were away: its name, then its last verdict as the reviewer gave it (PASS, REVISE). */
  'away.review': { one: '{stage}: {verdict} after {n} round', other: '{stage}: {verdict} after {n} rounds' },
  /** Requests to you that closed with their stage while you were away, no answer of yours recorded. */
  'away.needsClosed': { one: '{n} question closed with no answer recorded', other: '{n} questions closed with no answer recorded' },
  /** Stages finished while you were away. */
  'away.stagesDone': 'stages done: {n}',
  'away.subsDone': '{stage}: {done} of {total} substages done',
  /** A toggle at the end of the block, under the line and the decisions, showing the events themselves above it. */
  'away.events': { one: '{n} more event', other: '{n} more events' },
  /** The same when the block tells nothing else: no line, no decisions. */
  'away.eventsAll': { one: '{n} event', other: '{n} events' },
  'empty.text': 'No map yet: the agent draws one itself when it takes on a task with stages.',
  'empty.button': 'Ask the agent to keep a map',
  'feed.title': 'Event log · {n}',
  'feed.ago': '{ago} · {text}',
  'feed.earlier': { one: '{n} earlier', other: '{n} earlier' },
  'others.title': 'Other tasks in this chat · {n}',
  'others.agentHere': 'agent here',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Legend',
  'legend.cycle': 'review loop: a number in a circle is how many major issues, a dashed circle is a round in progress; past 5 rounds, the first two and the last two show, a dash for those between',
  /** What the blue ✦ means: before a stage's name, a stage that changed; before a decision of the agent's, in the head's list and on a stage's card, one new since you left and still in force. */
  'legend.new': 'new or changed while you were away',
  /** Decision dots: yours filled, the agent's a ring, one with no author grey. */
  'legend.decisionYours': 'your decisions',
  'legend.decisionAgent': 'the agent’s decisions',
  'legend.decisionNone': 'decisions with no author',
  /** An orange ring on a decision dot. */
  'legend.challenged': 'challenged in review, not settled yet',
  /** The small sign on a stage where you decide. */
  'legend.stop': 'a stage where you decide',
  /** A ✓ after a document's name. */
  'legend.docDone': 'document done',
  /** A grey pause among the other tasks: a task the agent left for other work before it was done. */
  'legend.taskLeft': 'a task set aside for other work',
  'legend.footDesktop': 'Everything on the map comes from the agent’s marks · hover a row and press “?” — the agent explains it',
  'legend.footTerminal': 'Everything on the map comes from the agent’s marks · “?” by a row — the agent explains it',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  /** The "?" button by each row: asks the agent to explain the row in plainer words. */
  'ask.label': 'Explain',
  'ask.pending': 'the agent is explaining…',
  'ask.placeholder': 'What is unclear?',
  'ask.submit': 'Send',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'No map yet',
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
    'Explain the map row {row}, question: “{question}”. Answer in the panel in one or two plain lines: progress op="explain", row="{key}"; more fully in the chat.',

  // ── Event log entries (kept with the task, in the language of the moment) ───
  'feed.missed': '{stage} not marked: the agent moved on',
  'feed.return': 'back to {stage}',
  /** `{next}`: the stage that started. */
  'feed.autoClosed': '{stage} closed without a mark: {next} started',
  /** A substage still at work when its stage was marked done. `{parent}`: that stage. */
  'feed.autoClosedWithParent': '{stage} closed without a mark: {parent} was marked done',
  /** An item of the agent's own task list still open when the list took up other work. */
  'feed.autoClosedOtherWork': '{stage} closed without a mark: the agent took up other work',
  'feed.done': '{stage} done',
  'feed.waiting': '{stage} is waiting for you',
  'feed.dropped': '{stage} removed from the plan: {reason}',
  'feed.offPlan': '{stage} — off-plan',
  /** A review round ended. `{what}`: `feed.round`. */
  'feed.roundEnd': '{stage}, {what}: {verdict}',
  'feed.roundEndIssues': '{stage}, {what}: {verdict}, major issues: {n}',
  'feed.round': 'round {n}',
  'feed.need': 'needed from you: {text}',
  /**
   * A request to you closed with its stage while no answer of yours to it was recorded (in orange while it stays so,
   * grey once its answer is recorded): you may have answered in the chat. `{text}`: its start, in quotes.
   */
  'feed.needClosed': 'question closed with its stage, no answer recorded: {text}',
  /** The agent marked such a request answered without naming the decision that holds the answer: its text in quotes. */
  'feed.needAnswered': 'question marked as answered: {text}',
  /**
   * The agent recorded the answer to such a request: its text, then the decision that holds the answer, in quotes:
   * yours, or one the agent made on its own (in the words of `journal.agent`).
   */
  'feed.needAnsweredByUser': 'answer to the question recorded: {text} — you decided: {decision}',
  'feed.needAnsweredByAgent': 'answer to the question recorded: {text} — the agent decided on its own: {decision}',
  'feed.decision': 'decision: {text}',
  /** A decision that now replaces another one, linked after the fact. */
  'feed.decisionChanged': 'decision changed: {text}',
  /** The agent added to a decision: why, what lost, the options weighed. What was decided stays. */
  'feed.decisionDetailed': 'decision detailed: {text}',
  'feed.decisionUpheld': 'decision kept after review: {text}',
  'feed.answer': 'answer: {text}',
  /** The first line of the agent's reply at the end of its turn. */
  'feed.turn': 'agent replied: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  /** An optional stage that was passed over. */
  'note.notNeeded': 'not needed',
  /** A missed stage the agent marked done afterwards. */
  'note.markedLater': 'marked later',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'The map could not be drawn: an error in the map mod.',
  'error.hint': 'Type /map sync so the agent rebuilds the map, or tell the agent about the error.',
  /** One line above the last good drawing when the pane could not be drawn again. */
  'error.stale': 'The map did not update: a drawing error',
}
