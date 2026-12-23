// Русский. Ключи и пояснения к ним — в en.ts.
import type { Dict } from '../i18n'

export const ru: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': 'Ход работы',
  'tool.title': 'Карта хода работы',
  'common.quoted': '«{text}»',
  'common.label': '{label}: ',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} мин',
  'time.hourMin': '{h} ч {m} мин',
  'time.days': '{n} дн',

  // ── Clock times ─────────────────────────────────────────────────────────────
  'clock.months': 'янв,фев,мар,апр,мая,июн,июл,авг,сен,окт,ноя,дек',
  'clock.date': '{dd}.{mm}',
  'clock.withDate': '{time}, {date}',
  'clock.range': '{start} – {end}',
  'clock.since': 'с {time}',
  'clock.until': 'до {time}',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  'status.done': 'готово',
  'status.run': 'идёт',
  'status.wait': 'ждёт вас',
  'status.missed': 'пропущен',
  'status.skipped': 'пропущен по причине',
  'status.ahead': 'впереди',

  // ── Review loops ────────────────────────────────────────────────────────────
  'verdict.pass': 'принято',
  'verdict.revise': 'доработать',
  'cycle.spotCheck': 'Точечная проверка',
  'cycle.round': 'Круг {n}',
  'cycle.last': '{what}: {verdict}',
  'cycle.lastWithIssues': '{what}: {verdict}, {issues}',
  'cycle.majorIssues': {
    one: '{n} крупное замечание',
    few: '{n} крупных замечания',
    many: '{n} крупных замечаний',
    other: '{n} крупных замечания',
  },
  'cycle.roundRunning': 'идёт круг {n}',
  'cycle.fixing': 'сейчас правки',
  'cycle.notStarted': 'первый круг ещё не начат',
  'cycle.roundsLeft': 'осталось кругов: {left} из {max}',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': 'пропущен',
  'pill.offPlan': 'вне плана',
  'pill.return': 'возврат',
  'pill.noMark': 'без отметки',
  'pill.overLimit': 'сверх лимита',
  'mark.waiting': 'ждёт {time}',
  'mark.agentWorking': 'агент работает · {time}',
  'mark.agentsWorking': {
    one: 'агентов: {n} · {time}',
    few: 'агентов: {n} · {time}',
    many: 'агентов: {n} · {time}',
    other: 'агентов: {n} · {time}',
  },
  'mark.waitingAgents': 'ждёт агентов: {n} · {time}',
  'mark.noMarks': 'нет отметок {time}',
  'mark.running': 'идёт {time}',
  'mark.optional': 'по желанию',

  // ── Why a stage is flagged ──────────────────────────────────────────────────
  'state.missed': 'пропущен без отметки: начался следующий этап',
  'state.skipped': 'пропущен: {reason}',
  'state.dropped': 'убран из плана: {reason}',
  'state.noReason': 'без причины',
  'state.autoClosed': 'закрыт без отметки: начался соседний этап',
  'state.return': 'возврат к уже пройденному этапу',
  'state.offPlan': 'этапа нет в плане',
  'state.overLimit': 'кругов больше, чем допускает процесс (не больше {max})',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'КРУГИ',
  'round.issues': { one: '{n} замечание', few: '{n} замечания', many: '{n} замечаний', other: '{n} замечания' },
  'section.needs': 'НУЖНО ОТ ВАС',
  'section.answers': 'ОТВЕТЫ НА ВАШИ ВОПРОСЫ',
  'section.decisions': 'РЕШЕНИЯ',
  'section.status': 'СТАТУС И ПРОБЛЕМЫ',
  'section.statusEarlier': 'раньше · {n}',
  'section.agents': 'АГЕНТЫ · {n}',
  'section.agentsAtWork': 'АГЕНТЫ В РАБОТЕ · {n}',
  'agent.working': 'работает {time}',
  'agent.failed': 'не справился',
  'agent.doneIn': 'готово за {time}',
  'decision.byYou': 'Ваше',
  'decision.byAgent': 'Агента',
  'decision.why': '— почему: {why}',
  'decision.rejected': 'отвергли: {rejected}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  'chevron.expand': 'раскрыть',
  'chevron.collapse': 'свернуть',
  'subs.doneLabel': 'Готово подэтапов: {n}',
  'subs.done': {
    one: '{n} подэтап готов',
    few: '{n} подэтапа готовы',
    many: '{n} подэтапов готовы',
    other: '{n} подэтапа готовы',
  },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': 'ПРОЙДЕНО',
  'section.now': 'СЕЙЧАС',
  'section.ahead': 'ВПЕРЕДИ',
  'fold.label': 'Пройденные этапы',
  'fold.stagesDone': { one: '{n} этап готов', few: '{n} этапа готовы', many: '{n} этапов готовы', other: '{n} этапа готовы' },
  'fold.collapse': 'Свернуть',
  'fold.alt': 'пройдено этапов: {n}',
  'ahead.more': {
    one: 'ещё {n} этап впереди',
    few: 'ещё {n} этапа впереди',
    many: 'ещё {n} этапов впереди',
    other: 'ещё {n} этапа впереди',
  },
  'ahead.collapseLabel': 'свернуть',
  'ahead.collapse': 'свернуть дальние этапы',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'Задача завершена',
  'head.agentElsewhere': 'Агент сейчас в другой задаче',
  'head.lastMarkHere': 'последняя отметка здесь {time} назад',
  'head.agentWorking': 'Агент работает',
  'head.lastMark': 'последняя отметка {time} назад',
  'head.agentsWorking': {
    one: 'Работают агенты: {n}',
    few: 'Работают агенты: {n}',
    many: 'Работают агенты: {n}',
    other: 'Работают агенты: {n}',
  },
  'head.longest': 'дольше всех — {time}',
  'head.agentWaits': 'Агент ждёт вас',
  'head.seeAbove': 'что нужно — выше, в «Нужно от вас»',
  'head.agentStopped': 'Агент остановился {time} назад',
  'head.stageNotClosed': '{stage} не закрыт — напишите в чат, чтобы он продолжил',
  'head.agentIdle': 'Агент ничего не делает',
  'head.deviations': { one: '{n} отклонение', few: '{n} отклонения', many: '{n} отклонений', other: '{n} отклонения' },
  'head.decisions': 'решений: {n}',
  'head.progress': 'готово {done} из {total}',
  'head.next': 'Дальше: {text}',
  'head.goal': 'Цель:',
  'head.result': 'Результат:',
  'head.allDecisions': 'ВСЕ РЕШЕНИЯ ЗАДАЧИ · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'Агент сейчас в {task}',
  'needs.title': 'Нужно от вас · {n}',
  'need.form': 'ответьте на вопрос в форме: {text}',
  'need.stageWaits': 'этап ждёт вас',
  'need.permission': 'разрешение на действие — в чате',
  'need.wroteSince': {
    one: 'после запроса вы писали {n} раз · отметок агента: {marks}',
    few: 'после запроса вы писали {n} раза · отметок агента: {marks}',
    many: 'после запроса вы писали {n} раз · отметок агента: {marks}',
    other: 'после запроса вы писали {n} раза · отметок агента: {marks}',
  },
  'halt.title': 'Агент остановился, этап не закрыт',
  'halt.text': '{stage} · без отметок {time}. Напишите в чат, чтобы агент продолжил или закрыл этап.',
  'top.nothingNeeded': 'От вас сейчас ничего не нужно',
  'away.title': 'Пока вас не было · {time}',
  'away.read': 'прочитано',
  'away.more': 'и ещё {n} — в ленте событий внизу',
  'empty.text': 'Карты пока нет: агент рисует её сам, когда берётся за задачу с этапами.',
  'empty.button': 'Попросить агента вести карту',
  'feed.title': 'Лента событий · {n}',
  'feed.ago': '{time} назад · {text}',
  'others.title': 'Другие задачи этого чата · {n}',
  'others.agentHere': 'агент здесь',
  'others.archive': 'Ещё в архиве: {n}. Карта такой задачи вернётся, когда агент снова за неё возьмётся.',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Знаки',
  'legend.missed': 'пропуск или не по плану',
  'legend.cycle': 'цикл ревью: в кружке — число крупных замечаний, ромб — точечная проверка, пунктир — круг идёт',
  'legend.new': 'изменилось, пока вас не было',
  'legend.footDesktop': 'Всё на карте — по отметкам агента · наведите на карточку — «?» поясни',
  'legend.footTerminal': 'Всё на карте — по отметкам агента · ? поясни',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': 'Поясни',
  'ask.pending': 'поясняю…',
  'ask.placeholder': 'Что неясно?',
  'ask.submit': 'Отправить',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': 'Нужно от вас: {text}',
  'band.needsMore': 'Нужно от вас: {text} и ещё {n}',
  'band.open': 'Карта',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'Карты пока нет',
  'widget.agentStopped': 'агент остановился: {stage} не закрыт',
  'widget.agentWorking': 'агент работает: {name}',
  'widget.agentWaiting': 'агент ждёт',
  'widget.needs': 'нужно от вас: {n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  'form.question': 'вопрос',
  'form.questions': {
    one: '{headers} ({n} вопрос)',
    few: '{headers} ({n} вопроса)',
    many: '{headers} ({n} вопросов)',
    other: '{headers} ({n} вопроса)',
  },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description': 'Открыть карту хода работы; /map sync — агент составит карту или пересмотрит её: этапы, статусы, решения',
  'command.syncReply': 'Карта открыта; попросил агента составить её или пересмотреть.',
  'command.openReply': 'Карта хода работы открыта.',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    'Сверь карту хода работы с работой. Если мы работаем над задачей с этапами, а на карте её нет, составь план: progress op="plan" с файлом состояния задачи; если рядом с ним лежит progress.json, возьми task оттуда, тогда вернётся вся история. Если карта есть, пересмотри её целиком: верны ли сами этапы (лишние убери через drop с причиной, недостающие добавь, неточные переименуй новым op="plan" с from; этап, подэтапы которого идут одновременно, отметь parallel), их статусы, решения и ожидания. Если задачи с этапами сейчас нет, скажи это одной строкой.',
  'prompt.explain':
    'Поясни строку карты {row}. Ответь в панели одной-двумя простыми строками: progress op="explain", row="{key}"; полнее — в чате.',
  'prompt.explainQuestion':
    'Поясни строку карты {row}: {question}. Ответь в панели одной-двумя простыми строками: progress op="explain", row="{key}"; полнее — в чате.',

  // ── Event log entries ───────────────────────────────────────────────────────
  'feed.missed': '{stage} пропущен без отметки',
  'feed.return': 'возврат к {stage}',
  'feed.autoClosed': '{stage} закрыт без отметки: начался {next}',
  'feed.skippedNoReason': '{stage} пропущен без причины',
  'feed.done': '{stage} готово',
  'feed.waiting': '{stage} ждёт вас',
  'feed.dropped': '{stage} убран из плана: {reason}',
  'feed.offPlan': '{stage} — вне плана',
  'feed.roundEnd': '{stage}: {what} → {verdict}',
  'feed.roundEndIssues': '{stage}: {what} → {verdict}, замечаний: {n}',
  'feed.spotCheck': 'точечная проверка',
  'feed.round': 'круг {n}',
  'feed.need': 'нужно от вас: {text}',
  'feed.decision': 'решение: {text}',
  'feed.answer': 'ответ: {text}',
  'feed.agentFailed': 'агент не справился: {label}',
  'feed.turn': 'итог хода: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': 'не понадобился',
  'note.skippedNoReason': 'пропущен без причины',
  'note.markedLater': 'отмечен позже',
  'note.agentEndUnknown': 'конец работы не отмечен',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'Карта не отрисовалась: ошибка в моде карты.',
  'error.hint': 'Напишите /map sync, чтобы агент пересобрал карту, или сообщите агенту об ошибке.',
}
