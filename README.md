# Process map — a live map of your product work with Claude Code

For product work you do with Claude Code: researching a feature, designing it, writing the spec, reviewing it in
rounds. Leave it for a few hours, come back, and see in one panel beside the chat where the task stands, what was
decided and by whom, and what waits for your call, without reading the transcript.

Tools for agents mostly watch the agent: its tool calls, tokens and cost. Process map keeps you in the work itself:
the plan, the decisions and their reasons, the documents and what changed while you were away, laid out so you take
them in at a glance.

A long design task produces a lot: research, a brief, a prototype, review rounds, decisions, questions for you. In
the chat it is one long stream: to learn where things stand you scroll, a question asked an hour ago is buried, and
the reasons behind a decision get lost once the chat is compacted. Process map gives that work a structure:

- **The gist after a break**: under the title, the task's goal, then what the task is and the way the agent
  recommends in two sentences; your next decision; the main risks and the known approaches (how others and the
  field solve it, and what the task takes from them) one click away.
- **Decisions, yours and the agent's**: two lists, each decision with its time, its stage and its reason, the
  options weighed and turned down one click away on its stage's card; replaced and challenged ones marked as such;
  what the agent decided on its own while you were away counted as new. When you answer the agent's question in a
  decision form, your choice is recorded as your decision.
- **The plan as stages**: the agent's plan (say, research, brief, prototype, review, spec): done, now, ahead, with
  clock times and substages; review loops with their rounds, verdicts and what each round fixed; the task's documents on one line
  ("Brief ✓ review PASS · Prototype — in progress · Spec — not yet").
- **Your call, at the top**: the agent's questions, forms and permission prompts, and the stage that waits for your
  decision; the next stage where you decide shows in the task's head. A request that belongs to a stage also shows
  on that stage, so nothing sinks in the chat.
- **What changed while you were away**: one line that sums up a break, the decisions and the events behind it, each
  behind a toggle of its own; skipped or out-of-order steps in orange.
- **Ask about a row**: «?» on a stage, a decision, a request or a note asks the agent what it means; the short
  answer appears right under the row.
- **Details folded**: a card shows the gist; open it for the reasons, notes and results when you need them.
- **Picks up where you left off**: within a chat the map survives compaction, resume and an update of the mod. To
  get it back in a new chat days later, keep the task in a folder of its own with a status file (ask: "keep this
  task in docs/referrals/ with a STATUS.md"): the map is saved beside it as `progress.json` and comes back when, in
  a new chat in the same project folder, you say "go on with docs/referrals/STATUS.md".

![The process map beside the chat: the agent's question waits in the chat and at the top of the map](docs/screenshot.png)

*The pictures show version 0.6 on a coding task: the top of a task (the goal, the summary, decisions in two lists,
risks, known approaches) and "While you were away" look different now.*

The agent fills the map itself through a `progress` tool. It works in the Claude Code desktop app (Code tab) and
in the terminal, in 11 languages.

![A 23-second recording: the map fills as the agent plans, builds three parts side by side, runs a review loop and asks one question](docs/demo.gif)

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install process-map --marketplace titorovic/process-map
```

From a shell:

```
claude plugin install process-map --marketplace titorovic/process-map
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**,
**Add marketplace** with `titorovic/process-map`, then **Add plugin**.

Answer `y` to add the marketplace, then pick the scope (user scope makes it work in every session). The panel
opens by itself at the start of the next session, in the desktop app's Code tab and in a terminal at least 144
columns wide; `/map` opens it any time, in a narrower terminal too.

**Requirements:** Claude Code 2.1.355 or later (the version it is tested with). Mods do not run in a session started
with `--safe-mode` or `--bare`, or where your organization's policy turns them off.

## Try it

Three prompts that show the map at work, in any project:

- *"Design a referral program for our app: research how three competitors do it, write a brief, review it in up to
  three rounds and ask me before you write the spec. Keep this task in docs/referrals/ with a STATUS.md and the
  process map current."* — stages, known approaches, a review loop with what each round fixed, and the stage where
  you decide; in a new chat, "go on with docs/referrals/STATUS.md" brings the map back.
- *"Write a PRD for bulk editing in the admin. Record every decision with the options you weighed and ask me the
  open questions as you go."* — the two lists of decisions, yours and the agent's, each with its reason, and the
  options turned down on its stage's card.
- *"Compare three ways to price the Pro plan, recommend one and ask me to pick before you write it up."* — the
  question at the top of the map while the form with the options waits in the chat; your answer recorded as your
  decision, with the options you turned down.

For a task already under way, `/map sync` asks the agent to draw its map.

## What you see

![A finished task: what happened while you were away, the goal, the result and every decision](docs/finished.png)

*Version 0.6: the top of the task and "While you were away" look different now.*

- **Needed from you**, at the top: an open form, a permission request, the agent's requests and stages that wait
  for you, across all tasks of the chat. A form where you decide, open while a stage of its task where you decide
  waits for you or holds an open request of its own, is one request with that stage: its row names the stage and
  takes you to it. A new request pulses until you have seen it. With nothing there, "Nothing is needed from you now"
  in green.
- **The task's head**, the picture first:
  - Under the title, the task's goal in grey, when the agent wrote one. Then a bar of stages with a tick under each
    stage where you decide, "stages done: N of M" (", skipped: K" when some were skipped; ", closed without a mark: K"
    for the top-level stages the map closed by itself — because another one started, or the agent took up other work —
    which are not counted as done, and hollow in the bar, as their nodes are; a substage the map closed because its
    stage was marked done is not counted there: its own node is hollow, and its stage counts as done and is filled in
    the bar).
  - Right under the bar, the work itself: while the agent works, itself or through subagents, one line, "The agent
    is working: " and what it said it does. When it named nothing since a stage last moved or a round ended, or since
    your last message or form answer (an older step may be done by then), the line names the stage at work, if one
    runs (their stage, while substages run side by side): "The agent is working: stage “Brief”"; and the agent's first
    call after your message or answer is asked for its step. Otherwise the line says the task is
    done, with where its result is ("Task complete: …"), or the agent is not working; nothing while it waits for you (that is under "Needed from you") or stopped with
    a stage open (the orange block at the top says so). While the agent does not work, the step it wrote shows on a
    line of its own, by the same rule, drawn like the working line: its label in bold, nothing dimmed ("Next: …"). It
    never shows once the task is finished; a step that no longer holds shows nowhere.
  - The agent's summary — what the task is and the way it recommends — with when it was updated: whole, or in three
    lines with "Show in full" for the rest when the panel guesses it runs past four lines. The panel cannot see where a text wraps and
    guesses from its length, so a summary a little past three lines shows whole rather than with a toggle that would
    unfold nothing.
  - "⏸ Your next decision — stage …" (the next stage ahead where you decide); under it, the task's documents, all on
    one line ("Brief ✓ review PASS · Prototype — in progress · Spec — not yet", a name with an https address is a
    link).
  - Below, a labeled toggle for each part that has something in it: "Your decisions · 3", "The agent's decisions · 7"
    (with "· 2 new" since you left; either one with "challenged — N" in orange while a review's challenge of one of its
    decisions is not settled), for
    decisions an older map stored without an author "Decisions with no author · 1", "Risks", "Known approaches" (how
    others solve it, competitors and the practices known, with a link to the research). One part opens at a time, right
    under the toggles, and nothing above them moves; the decisions, yours too, show only there.
  - Each list of decisions: newest first (those of one form in its order), each with its time and stage, each taking
    you to it on its stage's card. The agent's list shows the newest down to the oldest one new since you left or
    challenged by a review, each new one marked ✦; only older ones wait behind "N earlier", and once that is open all of
    them show in their order. Decisions a later one replaced wait at the end of their author's list behind "Replaced
    decisions", dimmed, each with when and by what.
- **Web addresses** the agent writes open as links, wherever it wrote them (a gist, a decision, its why, its options
  and why they lost, a request, a round's remarks and what was fixed, a stage's state, an answer to
  «?», the event log): one that stands alone or after a colon shows as "link", one inside a sentence as its site with
  an arrow ("github.com ↗"). On a row that is itself a button, the site shows as plain text. An address ends before
  the quotes and brackets of any of the panel's languages, a backtick, an em dash, and the Chinese, Japanese or Korean
  text or punctuation written right after it; it never ends in the punctuation that ends a sentence, in a closing
  bracket unless it closes one opened in the address ("…/wiki/Mercury_(planet)"), or in the `'`, `*`, `_`, `~`, `–`
  around a word, and a text cut short is never cut inside one: the link opens the address as the agent wrote it,
  letters outside ASCII sent as %-codes, as a browser sends them.
  Where a decision and the one it replaced link to two pages of one site, each shows the last segment of its path
  ("example.com/new ↗", "github.com/…/12 ↗"), which tells the two apart unless that segment is the same.
- **While you were away**: once you have been away 10 minutes or more (no message, no form answered) and something
  other than a request, a stage waiting for you or the agent's reply happened, a block appears above the task's head,
  right under "Needed from you" or what stands in its place. Requests and stages waiting for you are left out: they
  are under "Needed from you".
  - One line sums it up: reviews that ended a round (the verdict as the reviewer gave it, after how many rounds;
    "REVISE after 2 rounds, fixing now" for a loop still at work
    on a round that did not pass, "fixes pending" while the agent is not at work on this task; in orange for a loop
    marked done on a round that did not pass), stages done, the substages done of a stage still at work
    ("“Edits”: 13 of 14 substages done"), and in orange questions closed with no answer recorded still (one whose
    answer was recorded since is not counted; "! 2 questions closed with no answer recorded →" takes you to them: one,
    or several on one card, to that card, to the first of their lines; several on more cards, to the events below,
    where theirs come first, whatever the events' limit). Under the line, on a row of its own: the decisions made
    meanwhile by author with how many were replaced and, in orange, challenged. "Decisions: … ▸" unfolds them below
    it, with those still challenged, newest first, one that replaced another as "“new” · instead of: “old”"; each row
    takes you to the decision on its stage's card and marks it there, as the decisions in the head's lists do.
  - The block ends with the toggle for the events ("3 more events ▾"); unfolded, they come above it and it reads
    "Collapse ▴", under what it folds. The events are those the line does not already say: the latest events of the task, without the agent's
    replies (the event log at the bottom keeps them) or repeats, each taking you to its stage (a question closed with no answer recorded, to its own line on the
    stage's card while it is marked so, in orange until then, grey after; its answer recorded later follows as an event
    of its own, "answer to the question recorded: “…” — you decided: “…”" or "— the agent decided on its own: “…”",
    never a decision's number, or "question marked as answered: “…”" when the agent named no decision);
    stage starts are left out when there is anything else to say. "and N more — in the event log below →" opens that
    log. Changed stages carry a blue star (✦).
  - It stays until you mark it read, or write in the chat 10 minutes or more after you came back; answering a form or
    a quick message leaves it. Until then it also takes in what is done after you came back, except your own
    decisions, but for one that replaced another, and its time stays how long you were away. If you leave again before
    that and more happens, it starts over from your last message or answer. Meanwhile the list of the agent's decisions in the head and the
    stages' cards count the agent's decisions made since you left as new. Only what you do counts as your act: a background task's notice, a schedule
    or another session's message does not.
- **Stages** in three groups — done, now, ahead — with substages inside; a stage marked `parallel` holds
  substages that run side by side. Four or more done stages with nothing to tell fold into one row ("N stages done",
  a small sign for each), and three or more done substages of a stage at work into another; a review loop never
  folds, and a closed card still shows its substages that are review loops, with their rounds, and those missed. A
  finished stage shows its gist under its name, first, whatever its substages did; a skipped one its reason. A request
  closed with its stage while no answer to it was recorded stays on the card in orange, as the log says it ("question
  closed with its stage, no answer recorded: “…”"), and once the card is open, as the question alone (“…”) under a
  heading of its own, "Questions with no answer recorded" (not "Needed from you": nothing waits for you there),
  until the agent records its answer.
- **Arrows follow the label**: what opens a card, a section or a folded group points right, then down once open
  (▸ ▾); what makes a list longer or shorter ("N earlier", "Show in full", the stages further ahead) points down,
  then up (▾ ▴), stands under what it unfolds, and once unfolded reads "Collapse ▴" (the stages further ahead: "Hide
  the later stages"). A row that
  takes you elsewhere ends with "→": it opens whatever holds its target folded, marks the row it lands on when it lands
  on a stage or a line of a card, and brings it into view (for questions with no answer recorded on more cards than
  one, the events of "while you were away" open in place); it closes nothing but another part of the task's head, of
  which one is open at a time (a card's own arrow folds the card).
- **Clock times**: a done stage shows its start and end, with the day when it is not today; one at work or waiting
  says how long it has been at it ("running 6 min", "waiting 6 min"), counted from the agent's return when it went
  back to the stage.
- **Review loops**: a circle per round with the number of major issues, a dashed circle for the round in
  progress; past five rounds, the first two and the last two with a dash between; "fixing now"
  while the last round did not pass and the agent is at work on this task, "fixes pending" while it is not (a loop at
  work, stage or substage, says this first, its details after it); a loop that is over keeps its circles and a line
  such as "3 rounds · last: PASS" (in orange when it was marked done on a round that did not pass); in the card, under
  each round, what was fixed. A round with major issues left does not pass; else it
  passes when its verdict starts with PASS, APPROVED, LGTM or OK (any case), does not pass when it says REVISE,
  REVISION, FAIL, REJECT, BLOCKED, NO GO, CHANGES REQUESTED or NOT PASS anywhere, and counts as neither otherwise; a
  label before it ("Verdict:", "Overall:", "Result:"…) is skipped.
- **Orange marks** for what went off the plan: a stage skipped without a mark, a stage closed by the map because the
  next one started, a substage closed by the map because its stage was marked done (its card names that stage), an
  item of the agent's own list closed by the map because the list took up other work, and an optional stage the map
  passed over; a stage the agent skipped with its reason went as planned, and its line is grey. A stage or
  substage the map closed by itself has a hollow node wherever it is drawn, read aloud as "closed without a mark" (a
  grey tick in a terminal). Also in orange, though no stage left the plan: a question closed with its stage while no
  answer to it was recorded. An agent that stopped with a stage open gets an orange block at the top: when it stopped,
  the stage, what to do, and where the agent left off.
- **A stage's card** (click):
  - In this order: its gist (the agent's last line about it), how it went off the plan if it did, its rounds, status
    and problems, what is needed from you, the requests closed with it while no answer was recorded (in orange, under
    their own heading), decisions, then the agent's answers to your questions and your answers in forms.
  - Decisions are grouped by author, as the head's lists are: "You decided", "The agent decided on its own", "No author", each
    with how many it holds, newest first (those of one form in its order); a replaced one stays in its place, dimmed,
    with when and by what. The agent's decisions made since you left and still in force each have a ✦, as in the head's
    list, and their heading counts them as new; a replaced one has none. A group with none is left out.
  - A decision shows its time, why, your own note apart from it and the alternatives turned down; its group says
    whose it is. One with options has its own "Options" toggle: the chosen one first, the others dimmed.
  - The one that replaced another says what it came instead of; one a review challenged, not settled since, is marked
    in orange. Where the agent kept a decision after a challenge, or a review looked at it without challenging it, the
    card says nothing of it: «?» on the decision tells the agent so ("kept after review", "✓ checked in review"), and
    a decision with no why of its own shows the reason it was kept as its why.
  - Its title row shows one sign per author with decisions in force there, whatever their number: filled for yours,
    a ring for the agent's, a grey ring for those with no author, ringed in orange while a review's challenge to one of
    them is not settled. A stage where you decide says so: "your decision".
- **«?»** on a row (any but the task's title): ask what it means; the agent answers in one or two plain lines under
  the row where you asked (a decision shows in the head's list and on its card: the answer shows in one place), and
  more fully in the chat.
- **The agent's own task list**, while the agent keeps no plan on the map: its to-do list (or the plan you approved)
  as one task, each item a stage, named by the first line of your latest message of four words or more that is not a
  question (with no such message yet, it is "The agent's task list").
  When the list takes up other work it is named again; if the old list holds decisions of yours, it stays as a
  finished task of its own with them, "Task set aside: the agent took up other work" in grey, never "complete", and
  a grey pause sign among the other tasks, never a tick (an item still open there is closed by the map, in orange,
  never as done; one never begun with nothing on it goes), and the new list starts a task of its own with only the
  items the old one did not hold — on every later write of the list too, until a whole list with none of those items,
  nor of the new one's, replaces it. An item of a later write is the old list's only with the name and status it had
  when the list took up other work, and no more times than it stood there (every list set aside so far counts); one
  with another status, or one more of the same name, is new work. An item the agent's tool names by its id
  (TaskCreate, TaskUpdate) goes by that id alone. It gives way to the agent's own plan: your decisions, answers and
  requests on the list move to the plan's stage at work (a new plan's first stage), the decisions under the plan's
  next refs; with no stage to take them, the list stays until there is one. It comes back only once that plan has
  nothing left to do.
- **At the bottom**: the task's event log (the latest 30 events, newest first, a form's decisions and answers in its
  order; the older ones behind "N earlier"), the other tasks of this chat and a legend (the signs of a stage, the
  hollow tick of one closed without a mark, the circles of a review loop with the dash past five rounds, ✦ for what
  is new or changed while you were away, the signs of decisions — yours, the agent's, with no author, challenged in review —,
  a stage where you decide, a document done, a task set aside for other work).
- **As a widget** (desktop app, minimized pane): the task the agent works in, even when the panel shows another; what
  the agent does, as the head says it ("The agent is working: " and the next step), or that it stopped with a stage
  open; what waits for you, when
  something does.

## How the agent fills it

The agent reports through the `progress` tool, whose description tells it how; nothing else is needed. To make
it a habit, add a line to your `CLAUDE.md`, for example: *"For work with stages, keep the process map current
with the `progress` tool, each task in a folder of its own with a STATUS.md."*

- `plan` — the whole plan: stages with substages (`parent`), review loops (`cycle`, `maxRounds`), `optional`,
  `parallel`, `stop` (a stage where you decide); work done before the map with its `status`; `from` to rename a
  stage; `drop` to take one out with a reason. A stage the plan leaves out stays on the map, after the plan's
  stages, if it saw work; one that holds only what a plan gave it goes; the reply names both.
- `stage`, `round`, `note` — a stage's status, a finished review round, a note on a card (a decision, an answer, a status, a request to you). The reply names a request's id
  (`n1`, `n2`…); `need_done` closes it by that `id` or by the start of its `text`, and with neither the only
  request open; where several open ones fit, it closes none and lists them, unless the text is the whole text of one.
  With `ref` it names the decision that answered it, and the log says whose decision that was and what it said. A
  review loop marked done while its last round did not pass (a verdict such as REVISE or FAIL, or major issues left)
  is accepted, and the reply says so: if fixes and another round follow, mark it run again (the map shows "fixing
  now") and done after a passing round.
  A stage marked done — by `stage` or in a `plan` — closes its substages still at work, in orange, and passes over
  those never begun (in a task's first plan, which fills in work done before the map, a substage it leaves unset was
  done with its stage, an optional one not needed: none is missed); a stage skipped takes its substages with it (skipped again or dropped, they follow it), and
  taking one of them up later — by `stage` or in a `plan` — starts the stage again, its reason gone, and the reply
  says to mark it done or skipped; a stage taken up out of skipped loses its reason. A request still open on a stage
  that closes is closed with it, in orange ("question closed with its stage, no answer recorded"): the map never
  guesses which form or decision answered it, so a request answered in a form is closed with `need_done` before its
  stage is marked, as the form's reply says. The reply tells the agent to close it with `need_done` and its `id` (and
  `ref` for the decision the form recorded) if you answered it in a form; if you answered in the chat, to record that
  as your decision (`by: user`), then name it in `need_done`; to record its own decision and name it so if it settled
  it itself; or to ask again in the same words. Only `need_done` with its `id` takes the orange off (the log keeps the
  entry, grey from then on, and adds "answer to the question recorded" with the decision `ref` names, or "question
  marked as answered" without one; a `ref` to a decision replaced since names the one in force), or the same request
  asked again in the same words, on any stage of the task, which takes the marked one's
  place. Until then every form answered, decision recorded and `need_done` reminds the agent which requests are still
  so marked; with several so marked, it names none of them for that answer, nor one of a form's several decisions:
  the agent names the request it answered and the decision that holds the answer. A form answered while several
  requests are open asks the agent to close each it answered, then the stage once none it waits for is open. The
  replies repeat the text of a request they name, and `need_done`'s the text of the decision it names; with several
  tasks on the board, the calls they suggest name the task.
- A decision needs `by` (`user` or `agent`): the map refuses one without it. The reply names the decision's `ref`
  (`D1`, `D2`…, given by the map; a `ref` the task does not hold is refused); a `note` with that `ref` refines its
  `why`, `rejected` or `options`, never what was decided or who decided it. `options` (`[{label, description,
  chosen}]`, at most six) lists the choices weighed; a new decision with `replaces: <ref>` takes the place of that
  one, which stays in the log as replaced (an unknown ref is refused). `ref` with `replaces` links a decision
  recorded on its own to the one it replaced.
- A `round` also takes `fixed` (what was done with the remarks; the card shows it under the round, and the stage no
  longer says "fixes pending"), `disputes` (refs of the decisions the review
  challenged: marked in orange until a decision replaces them, or the agent keeps one with `ref`, `upheld: true` and
  `why`: the orange goes, the decision's own why unchanged, or that reason as its why where it had none; «?» on it
  tells the agent "kept after review") and `covers` (refs of the decisions the review looked at: one it does not
  challenge again is settled; «?» on it tells the agent "✓ checked in review"). A remark the agent turns down is its
  own decision, recorded with `by: agent`. The reply names each challenged ref once, with what to do: decisions
  challenged again are said in one sentence.
- A form where you decide: the agent passes `metadata: { source: "decision" }` to AskUserQuestion (with
  `replaces: "D3"` to replace a decision), and the map records your choice as your decision — your own words too,
  when you type them instead of picking an option — with every option and the chosen one flagged, and tells the
  agent its ref. Your note on the question stays yours ("your note: …"), apart from the agent's why, which the agent
  is asked for only where you wrote none. An answer to any other form is recorded as your answer, under "Your form
  answers", apart from the agent's answers to your questions. A subagent's form, a form dismissed, answered by the
  idle timeout or turned into more questions, and another mod's question are left out.
- `doc` — a document of the task (`id`, `name`, `status` `ahead` | `run` | `done`, the `verdict` of its last
  review, a `url`), listed in the task's head in the order first named; the same `id` again updates it.
- `explain` — the answer to a «?» question.
- Any call also takes `next` (what the agent does now: shown after "The agent is working: " while it works, and as
  "Next: …" otherwise, until a stage moves, a round ends, or you write or answer a form; passed again as it moves
  on, and a reply asks for it when a stage starts or a round ends without it, and once after you write or answer a
  form, unless the task is over or waits for you), `summary` (what the task is and the way the agent recommends, at
  most 400 characters, updated at the end of each stage), `risks`, `research` (known approaches: how others solve
  it and what you take, at most 600 characters) and `researchUrl`; an empty text clears the field.

A skill can declare its stages in a fenced `map-stages` block (`id: Name {cycle, max=3, optional, parallel, stop}`,
indented for a substage); the map adds those the agent's plan leaves out, and keeps a skill's `stop` on a stage the
plan names without one.

Until the agent plans, the map follows its own task list: TodoWrite, TaskCreate and TaskUpdate, the desktop app's
plan list, or a plan you approved while there is no list yet (its first twelve top-level steps; a plan of fewer than
two makes none). It becomes one task with no state file; the agent's first `plan` takes its place. A subagent's
list is left out.

The map lives in the session's state, so it survives compaction and resume; a map an older version of the mod kept
there is read after an update, in today's form. When the agent names the task's state file (`STATUS.md`, a task's
own `README.md`…), a copy is written to `progress.json` in that file's folder, and a later session restores the map
from there, the reply naming the stage ids and the decisions in force it brought back; a task already on the map that first gets its file is joined with the saved copy, and the map never
writes over a copy holding decisions it lacks. A decision replaced in both, differently, is followed down each line of
replacements to the decision in force at its end; where those two differ, the reply names them and asks the agent to
keep one: a new decision in the same words as the one kept, replacing the other, so both lines end in one decision.
A long task is cut short in the session, never in its file: older tasks go to the archive list, then the logs
shrink, then the stages done keep their decisions (reasons cut short), the requests still shown and their latest
note. As a task comes close to what the session holds even so, the agent hears once to finish the stage at work and
go on with a new task. A task past it records nothing more in that session, on the map or in its file, so the two
never part: each call is refused in the same words, the agent is asked to tell you and go on with a new task, and the
map says so in orange under the task's title.
One folder holds one task's map: give each task a folder of its own.

## What it changes in a session

Process map makes no network calls. Everything else it does:

- **A tool in every session.** The `progress` tool's description and input schema (about 4,000 and 2,000
  characters) are part of every session in every project, and ask the agent to report each step: an estimated
  1,500 tokens a session (at four characters a token), and some tool calls while the agent works. Subagents do not
  see the tool.
- **Short notes for the agent.** After an Agent, Write, Edit or AskUserQuestion call, and when the conversation is
  compacted, the mod may add a few short lines for the agent, which you do not see in the chat: which stage on the
  map a subagent is filed under, that a stage still waits for you, the refs of the decisions it recorded from your
  answers to a form (each with its text, when there are several), which requests are still open or marked closed
  with no answer recorded, and the call that closes them, or what to keep about the map in the summary. A skill's
  `map-stages` block, if the skill has one, is replaced with the list of its stages.
- **Forms are watched, never changed.** An open AskUserQuestion form shows under "Needed from you", and your answer
  goes on the map of the task at hand. The mod never approves, refuses or changes a tool call.
- **The agent's task list is read, never changed.** After a TodoWrite, TaskCreate, TaskUpdate, ExitPlanMode or
  desktop plan-list call, the map reads the list from the call and its result; the call and its result pass as
  they are.
- **Messages to the agent only when you ask.** `/map sync` and the «?» on a row send the agent a message, marked as
  coming from the plugin.
- **Files only beside the task's state file**, when the agent names one: `progress.json` in that folder, written
  through `progress.json.tmp`. It never changes, moves or writes over a file it did not write; a map of its own
  that cannot be read is kept as `progress.broken-<time>.json`. It writes these files itself, not through the
  Write tool, so your permission rules for Write do not ask about them.
- **What `progress.json` holds:** the stages, notes and decisions, the summary, risks and research the agent wrote,
  the task's documents and their addresses, when you last looked at the task (written too when you write in the chat,
  answer a form or mark "While you were away" read), the first line of each of the agent's answers, and the
  subagents the agent started for a stage: the description it gave each, and when it started and ended. If that
  folder is in a repository you share, add `progress.json` to its `.gitignore`.
- **The panel opens by itself** at the start of each session.
- **It reads** Claude Code's `language` setting (for `auto`) and the session's list of subagents.

## Commands

- `/map` — open the map in its default view.
- `/map sync` — ask the agent to draw the map, or to review the whole of it: the stages themselves, their
  statuses, decisions and requests. The empty map offers the same as a button.

## Language

The panel speaks English, Chinese, Czech, French, German, Japanese, Korean, Portuguese, Russian, Spanish and
Ukrainian. The `language` option picks one; `auto` (the default) follows Claude Code's own `language` setting, then
the system's language, and falls back to English. Change it with `/plugin configure process-map@process-map` in a
terminal session, or in `settings.json`:

```json
"pluginConfigs": { "process-map@process-map": { "options": { "language": "de" } } }
```

What the agent writes on the map — stage names, notes, answers — comes in the language you write to it.

Adding a language takes:

1. A table in `hooks/locales/`, translated from `en.ts` (its header has the rules): every key, with the plural forms
   the language has.
2. In `hooks/i18n.ts`: its import, its code in `Lang` and in `LANGS`, its table in `DICTS`, its plural rule in
   `pluralCategory` where it is not English's, and its names in `NAMES` (as people write it in Claude Code's
   `language` setting).
3. Its code among the `language` option's values in `.claude-plugin/plugin.json`.

Corrections to the existing translations are welcome too.

## Uninstall

```
claude plugin uninstall process-map@process-map
claude plugin marketplace remove process-map
```

The `progress.json` files the map wrote stay where they are; delete them if you no longer need them.

## Feedback

Bugs, ideas and translation fixes: [GitHub issues](https://github.com/titorovic/process-map/issues).

## Questions it answers

- **How do I come back to a long task after a few hours and see where it stands, without reading the
  transcript?** The head of the task: its goal, what it is and the way the agent recommends, how far along it is,
  what is next and your next decision; "While you were away" shows what changed.
- **How do I keep track of what was decided, by whom and why?** Your decisions and the agent's are two lists, each
  decision with its reason, what replaced it and whether a review challenged it; the options turned down are on its
  stage's card.
- **How do I know when the task waits for my decision?** "Needed from you" at the top lists the agent's questions,
  forms, permission prompts and the stage that waits for you; a new one pulses until you have seen it. The task's
  head names the next stage where you decide.
- **How do I follow a design or a spec through its review rounds?** A review loop shows each round with its
  verdict and what it fixed; the task's documents show on one line with their state.
- **How do I pick up a task after a compaction or in a new session days later?** Within a chat the map survives
  compaction by itself. For a new chat, keep the task in a folder of its own with a status file (say, "keep this
  task in docs/referrals/ with a STATUS.md"): the map is restored from `progress.json` beside it, with its stages,
  decisions and notes, when the agent takes the task up again from that file (say, "go on with
  docs/referrals/STATUS.md").
- **How do I make a skill's workflow visible: its stages, review loops, checklist?** A skill can declare its
  stages in a `map-stages` block; the map adds those the agent's plan leaves out.

## Known issues

- In the desktop app a click in the panel, or scrolling it, can make it jump: the app redraws a plugin's panel on
  every scroll step and resets its scroll position
  ([anthropics/claude-code#116129](https://github.com/anthropics/claude-code/issues/116129)). The panel puts
  itself back right away; a short flicker can remain.
- A task whose map grows past what one session can store, even cut short (hundreds of decisions and events), stops
  being recorded in that session, and the panel says so; the agent is told to go on with the next part as a new
  task. The new task then takes the old one's place on the panel, and the old task's "While you were away" and open
  requests leave with it; its `progress.json`, if it has one, keeps what was recorded before. A fix is planned.

## Development

```
claude plugin validate .
claude plugin test .
```

`plugin validate` type-checks the code, and still ends with "passed" when it finds a type error: read its output
for `error TS` lines, and keep it free of them. `plugin test` runs the tests without type-checking, so a check that
lives in the types (such as the schema listing every field of the tool's input) shows only there.

To run a working copy, start Claude Code with `claude --plugin-dir <folder>`: it loads the mod from that folder and
reloads it after each edit. It also writes `.claude-plugin/types/` there, which `tsconfig.json` extends; until
then an editor shows type errors.

## Author

Vjaceslav Titorovic — [LinkedIn](https://www.linkedin.com/in/titorovic/)

## License

[MIT](LICENSE)
