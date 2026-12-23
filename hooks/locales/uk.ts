// Українська. Ключі та пояснення до них — в en.ts.
import type { Dict } from '../i18n'

export const uk: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': 'Хід роботи',
  'tool.title': 'Карта ходу роботи',
  'common.quoted': '«{text}»',
  'common.label': '{label}: ',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} хв',
  'time.hourMin': '{h} год {m} хв',
  'time.days': '{n} дн',

  // ── Clock times ─────────────────────────────────────────────────────────────
  'clock.months': 'січ,лют,бер,квіт,трав,черв,лип,серп,вер,жовт,лист,груд',
  'clock.date': '{dd}.{mm}',
  'clock.withDate': '{time}, {date}',
  'clock.range': '{start} – {end}',
  'clock.since': 'з {time}',
  'clock.until': 'до {time}',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  'status.done': 'готово',
  'status.run': 'триває',
  'status.wait': 'чекає на вас',
  'status.missed': 'пропущено',
  'status.skipped': 'пропущено обґрунтовано',
  'status.ahead': 'попереду',

  // ── Review loops ────────────────────────────────────────────────────────────
  'verdict.pass': 'прийнято',
  'verdict.revise': 'на доопрацювання',
  'cycle.spotCheck': 'Вибіркова перевірка',
  'cycle.round': 'Коло {n}',
  'cycle.last': '{what}: {verdict}',
  'cycle.lastWithIssues': '{what}: {verdict}, {issues}',
  'cycle.majorIssues': {
    one: '{n} суттєве зауваження',
    few: '{n} суттєві зауваження',
    many: '{n} суттєвих зауважень',
    other: '{n} суттєвих зауважень',
  },
  'cycle.roundRunning': 'триває коло {n}',
  'cycle.fixing': 'триває виправлення',
  'cycle.notStarted': 'перше коло ще не почалося',
  'cycle.roundsLeft': 'залишилося кіл: {left} з {max}',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': 'пропущено',
  'pill.offPlan': 'поза планом',
  'pill.return': 'повернення',
  'pill.noMark': 'без позначки',
  'pill.overLimit': 'понад ліміт',
  'mark.waiting': 'чекає {time}',
  'mark.agentWorking': 'агент працює · {time}',
  'mark.agentsWorking': {
    one: '{n} агент працює · {time}',
    few: '{n} агенти працюють · {time}',
    many: '{n} агентів працюють · {time}',
    other: '{n} агентів працюють · {time}',
  },
  'mark.waitingAgents': 'чекає на агентів: {n} · {time}',
  'mark.noMarks': 'без позначок {time}',
  'mark.running': 'триває {time}',
  'mark.optional': 'за бажанням',

  // ── Why a stage is flagged ──────────────────────────────────────────────────
  'state.missed': 'пропущено без позначки: почався наступний етап',
  'state.skipped': 'пропущено: {reason}',
  'state.dropped': 'прибрано з плану: {reason}',
  'state.noReason': 'причину не вказано',
  'state.autoClosed': 'закрито без позначки агента: почався інший етап',
  'state.return': 'повернення до вже завершеного етапу',
  'state.offPlan': 'цього етапу немає в плані',
  'state.overLimit': 'кіл більше, ніж дозволяє процес (не більше {max})',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'КОЛА',
  'round.issues': {
    one: '{n} зауваження',
    few: '{n} зауваження',
    many: '{n} зауважень',
    other: '{n} зауважень',
  },
  'section.needs': 'ПОТРІБНО ВІД ВАС',
  'section.answers': 'ВІДПОВІДІ НА ВАШІ ЗАПИТАННЯ',
  'section.decisions': 'РІШЕННЯ',
  'section.status': 'СТАТУС І ПРОБЛЕМИ',
  'section.statusEarlier': 'раніше · {n}',
  'section.agents': 'АГЕНТИ · {n}',
  'section.agentsAtWork': 'АГЕНТИ В РОБОТІ · {n}',
  'agent.working': 'працює {time}',
  'agent.failed': 'не впорався',
  'agent.doneIn': 'готово за {time}',
  'decision.byYou': 'Ваше',
  'decision.byAgent': 'Агента',
  'decision.why': '— чому: {why}',
  'decision.rejected': 'відхилено: {rejected}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  'chevron.expand': 'розгорнути',
  'chevron.collapse': 'згорнути',
  'subs.doneLabel': 'Завершено підетапів: {n}',
  'subs.done': {
    one: '{n} підетап завершено',
    few: '{n} підетапи завершено',
    many: '{n} підетапів завершено',
    other: '{n} підетапів завершено',
  },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': 'ПРОЙДЕНО',
  'section.now': 'ЗАРАЗ',
  'section.ahead': 'ПОПЕРЕДУ',
  'fold.label': 'Пройдені етапи',
  'fold.stagesDone': {
    one: '{n} етап завершено',
    few: '{n} етапи завершено',
    many: '{n} етапів завершено',
    other: '{n} етапів завершено',
  },
  'fold.collapse': 'Згорнути',
  'fold.alt': 'пройдено етапів: {n}',
  'ahead.more': {
    one: 'ще {n} етап попереду',
    few: 'ще {n} етапи попереду',
    many: 'ще {n} етапів попереду',
    other: 'ще {n} етапів попереду',
  },
  'ahead.collapseLabel': 'згорнути',
  'ahead.collapse': 'згорнути подальші етапи',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'Завдання виконано',
  'head.agentElsewhere': 'Агент зайнятий іншим завданням',
  'head.lastMarkHere': 'остання позначка тут {time} тому',
  'head.agentWorking': 'Агент працює',
  'head.lastMark': 'остання позначка {time} тому',
  'head.agentsWorking': {
    one: 'Працює {n} агент',
    few: 'Працюють {n} агенти',
    many: 'Працюють {n} агентів',
    other: 'Працюють {n} агентів',
  },
  'head.longest': 'найдовше — {time}',
  'head.agentWaits': 'Агент чекає на вас',
  'head.seeAbove': 'що потрібно — вище, у «Потрібно від вас»',
  'head.agentStopped': 'Агент зупинився {time} тому',
  'head.stageNotClosed': '{stage} не закрито — напишіть у чат, щоб агент продовжив',
  'head.agentIdle': 'Агент простоює',
  'head.deviations': {
    one: '{n} відхилення',
    few: '{n} відхилення',
    many: '{n} відхилень',
    other: '{n} відхилень',
  },
  'head.decisions': 'рішень: {n}',
  'head.progress': 'готово {done} з {total}',
  'head.next': 'Далі: {text}',
  'head.goal': 'Мета:',
  'head.result': 'Результат:',
  'head.allDecisions': 'УСІ РІШЕННЯ ЗАВДАННЯ · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'Агент зараз у завданні {task}',
  'needs.title': 'Потрібно від вас · {n}',
  'need.form': 'дайте відповідь на запитання у формі: {text}',
  'need.stageWaits': 'етап чекає на вас',
  'need.permission': 'дія чекає на ваш дозвіл у чаті',
  'need.wroteSince': {
    one: 'після запиту ви писали {n} раз · позначок агента: {marks}',
    few: 'після запиту ви писали {n} рази · позначок агента: {marks}',
    many: 'після запиту ви писали {n} разів · позначок агента: {marks}',
    other: 'після запиту ви писали {n} разів · позначок агента: {marks}',
  },
  'halt.title': 'Агент зупинився, етап не закрито',
  'halt.text': '{stage} · без позначок {time}. Напишіть у чат, щоб агент продовжив або закрив етап.',
  'top.nothingNeeded': 'Зараз від вас нічого не потрібно',
  'away.title': 'Поки вас не було · {time}',
  'away.read': 'позначити як прочитане',
  'away.more': 'і ще {n} — у стрічці подій нижче',
  'empty.text': 'Карти ще немає: агент складає її сам, коли береться за завдання з етапами.',
  'empty.button': 'Попросити агента вести карту',
  'feed.title': 'Стрічка подій · {n}',
  'feed.ago': '{time} тому · {text}',
  'others.title': 'Інші завдання в цьому чаті · {n}',
  'others.agentHere': 'агент тут',
  'others.archive': 'Ще в архіві: {n}. Карта такого завдання повернеться, коли агент знову за нього візьметься.',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Умовні знаки',
  'legend.missed': 'пропуск або поза планом',
  'legend.cycle':
    'цикл рев’ю: у кружечку — кількість суттєвих зауважень, ромб — вибіркова перевірка, пунктир — коло триває',
  'legend.new': 'змінилося, поки вас не було',
  'legend.footDesktop': 'Усе на карті — з позначок агента · наведіть на картку й натисніть «?» — агент пояснить',
  'legend.footTerminal': 'Усе на карті — з позначок агента · ? пояснює рядок',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': 'Поясни',
  'ask.pending': 'пояснюю…',
  'ask.placeholder': 'Що незрозуміло?',
  'ask.submit': 'Надіслати',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': 'Потрібно від вас: {text}',
  'band.needsMore': 'Потрібно від вас: {text} і ще {n}',
  'band.open': 'Карта',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'Карти ще немає',
  'widget.agentStopped': 'агент зупинився: {stage} не закрито',
  'widget.agentWorking': 'агент працює: {name}',
  'widget.agentWaiting': 'агент чекає',
  'widget.needs': 'потрібно від вас: {n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  'form.question': 'запитання',
  'form.questions': {
    one: '{headers} ({n} запитання)',
    few: '{headers} ({n} запитання)',
    many: '{headers} ({n} запитань)',
    other: '{headers} ({n} запитань)',
  },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description': 'Відкрити карту ходу роботи; /map sync — агент складе карту або перегляне її: етапи, статуси, рішення',
  'command.syncReply': 'Карту відкрито; агента попрошено скласти її або переглянути.',
  'command.openReply': 'Карту ходу роботи відкрито.',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    'Звір карту ходу роботи з роботою. Якщо ми працюємо над завданням з етапами, а на карті його немає, склади план: progress op="plan" з файлом стану завдання; якщо поруч із цим файлом лежить progress.json, візьми task звідти, тоді повернеться вся історія. Якщо карта є, переглянь її цілком: чи правильні самі етапи (зайві прибери через drop із причиною, відсутні додай, неточні перейменуй новим op="plan" з from; етап, підетапи якого йдуть одночасно, познач parallel), їхні статуси, рішення й очікування. Якщо завдання з етапами зараз немає, скажи це одним рядком.',
  'prompt.explain':
    'Поясни рядок карти {row}. Відповідай у панелі одним-двома простими рядками: progress op="explain", row="{key}"; докладніше — у чаті.',
  'prompt.explainQuestion':
    'Поясни рядок карти {row}: {question}. Відповідай у панелі одним-двома простими рядками: progress op="explain", row="{key}"; докладніше — у чаті.',

  // ── Event log entries ───────────────────────────────────────────────────────
  'feed.missed': '{stage} пропущено без позначки',
  'feed.return': 'повернення до {stage}',
  'feed.autoClosed': '{stage} закрито без позначки: розпочато {next}',
  'feed.skippedNoReason': '{stage} пропущено без причини',
  'feed.done': '{stage} завершено',
  'feed.waiting': '{stage} чекає на вас',
  'feed.dropped': '{stage} прибрано з плану: {reason}',
  'feed.offPlan': '{stage} — поза планом',
  'feed.roundEnd': '{stage}: {what} → {verdict}',
  'feed.roundEndIssues': '{stage}: {what} → {verdict}, зауважень: {n}',
  'feed.spotCheck': 'вибіркова перевірка',
  'feed.round': 'коло {n}',
  'feed.need': 'потрібно від вас: {text}',
  'feed.decision': 'рішення: {text}',
  'feed.answer': 'відповідь: {text}',
  'feed.agentFailed': 'агент не впорався: {label}',
  'feed.turn': 'агент відповів: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': 'не знадобився',
  'note.skippedNoReason': 'пропущено без причини',
  'note.markedLater': 'позначено пізніше',
  'note.agentEndUnknown': 'кінець роботи не позначено',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'Не вдалося намалювати карту: помилка в моді карти.',
  'error.hint': 'Напишіть /map sync, щоб агент перебудував карту, або повідомте агентові про помилку.',
}
