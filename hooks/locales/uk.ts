// Українська. Ключі та пояснення до них — в en.ts.
import type { Dict } from '../i18n'

export const uk: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': 'Хід роботи',
  'tool.title': 'Карта ходу роботи',
  'common.quoted': '«{text}»',
  'common.label': '{label}: ',
  'common.sep': '; ',
  'common.comma': ', ',
  'common.link': 'посилання',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} хв',
  'time.hour': '{n} год',
  'time.hourMin': '{h} год {m} хв',
  'time.days': '{n} дн',
  'time.underMin': 'менше хвилини',
  'time.ago': '{time} тому',
  'time.justNow': 'щойно',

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
  'status.missed': 'не позначено',
  'status.skipped': 'пропущено',
  'status.ahead': 'попереду',

  // ── Review loops ────────────────────────────────────────────────────────────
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
  'cycle.fixPending': 'чекають на виправлення',
  'cycle.notStarted': 'перше коло ще не почалося',
  'cycle.summary': { one: '{n} коло · останнє: {verdict}', few: '{n} кола · останнє: {verdict}', many: '{n} кіл · останнє: {verdict}', other: '{n} кола · останнє: {verdict}' },

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': 'не позначено',
  'pill.noMark': 'закрито без позначки',
  'mark.waiting': 'чекає {time}',
  'mark.running': 'триває {time}',
  'mark.optional': 'необов’язковий',
  'mark.stop': 'вирішуєте ви',

  // ── Why a stage is flagged ──────────────────────────────────────────────────
  'state.missed': 'агент не позначив етап і перейшов до наступного',
  'state.skipped': 'пропущено: {reason}',
  'state.dropped': 'прибрано з плану: {reason}',
  'state.noReason': 'причину не вказано',
  'state.autoClosed': 'закрито без позначки: почався інший етап',
  'state.autoClosedWithParent': 'закрито без позначки: етап {parent}, до якого він входить, позначено завершеним',
  'state.autoClosedOtherWork': 'закрито без позначки: агент узявся за іншу роботу',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'КОЛА',
  'round.issues': { one: '{n} суттєве зауваження', few: '{n} суттєві зауваження', many: '{n} суттєвих зауважень', other: '{n} суттєвих зауважень' },
  'round.fixed': 'виправлено: {fixed}',
  'section.needs': 'ПОТРІБНО ВІД ВАС',
  'section.unanswered': 'ПИТАННЯ БЕЗ ПОЗНАЧЕНОЇ ВІДПОВІДІ',
  'section.answers': 'ВІДПОВІДІ НА ВАШІ ЗАПИТАННЯ',
  'section.formAnswers': 'ВАШІ ВІДПОВІДІ У ФОРМАХ',
  'section.status': 'СТАТУС І ПРОБЛЕМИ',
  'section.statusEarlier': { one: 'Ще {n} раніше', few: 'Ще {n} раніше', many: 'Ще {n} раніше', other: 'Ще {n} раніше' },
  'decision.why': '· чому: {why}',
  'decision.userNote': 'ваша нотатка: {note}',
  'decision.rejected': 'відхилили, бо: {rejected}',
  'decision.recordedAt': 'записано на карту о {time}',
  'decision.replaced': 'замінено о {time} на {new}',
  'decision.replacedNoTime': 'замінено на {new}',
  'decision.instead': 'замість: {old}',
  'decision.challenged': 'оскаржено на рев’ю',
  'decision.upheld': 'залишено після рев’ю',
  'decision.upheldWhy': 'залишено після рев’ю: {why}',
  'decision.reviewed': '✓ перевірено на рев’ю',
  'decision.options': 'Варіанти · {n}',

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
  'ahead.more': { one: 'Ще {n} етап попереду', few: 'Ще {n} етапи попереду', many: 'Ще {n} етапів попереду', other: 'Ще {n} етапів попереду' },
  'ahead.collapse': 'Згорнути подальші етапи',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'Завдання виконано',
  'head.taskLeft': 'Завдання залишено',
  'head.taskLeftWhy': 'агент узявся за іншу роботу',
  'head.agentElsewhere': 'Агент зайнятий іншим завданням',
  'head.agentWorking': 'Агент працює',
  'head.inStage': 'етап {stage}',
  'head.agentStopped': 'Агент зупинився {ago}',
  'head.stageNotClosed': 'етап {stage} не закрито — напишіть у чат, щоб агент продовжив',
  'head.agentIdle': 'Агент зараз не працює',
  'head.decisions': 'Рішення: {list}',
  'head.decisionsYours': 'Ваші рішення · {n}',
  'head.decisionsAgent': 'Рішення агента · {n}',
  'head.decisionsNone': 'Рішення без автора · {n}',
  'head.decisionsNew': { one: '{n} нове', few: '{n} нових', many: '{n} нових', other: '{n} нових' },
  'head.full': 'Карту цього завдання заповнено: вона більше не оновлюється, агент продовжить новим завданням.',
  'decisions.yours': 'ви — {n}',
  'decisions.agent': 'агент — {n}',
  'decisions.none': 'без автора — {n}',
  'decisions.replaced': 'замінено — {n}',
  'decisions.challengedShort': 'оскаржено — {n}',
  'head.progress': 'етапів готово: {done} з {total}',
  'head.progressSkipped': 'етапів готово: {done} з {total}, пропущено: {skipped}',
  'head.progressClosed': 'етапів готово: {done} з {total}, закрито без позначки: {closed}',
  'head.progressSkippedClosed': 'етапів готово: {done} з {total}, пропущено: {skipped}, закрито без позначки: {closed}',
  'head.next': 'Далі: {text}',
  'head.summaryAt': 'оновлено {time}',
  'head.summaryMore': 'Показати повністю',
  'head.risks': 'Ризики',
  'head.research': 'Відомі підходи',
  'head.researchLink': 'дослідження',
  'head.nextStop': 'Ваше наступне рішення — етап {stage}',
  'auto.title': 'Список справ агента',
  'journal.yours': 'ВИ ВИРІШИЛИ · {n}',
  'journal.agent': 'АГЕНТ ВИРІШИВ САМ · {n}',
  'journal.none': 'БЕЗ АВТОРА · {n}',
  'journal.newCount': { one: '{n} НОВЕ', few: '{n} НОВИХ', many: '{n} НОВИХ', other: '{n} НОВИХ' },
  'journal.earlier': { one: 'Ще {n} раніше', few: 'Ще {n} раніше', many: 'Ще {n} раніше', other: 'Ще {n} раніше' },
  'journal.replaced': 'Замінені рішення · {n}',
  'doc.run': 'у роботі',
  'doc.ahead': 'ще ні',
  'doc.review': 'рев’ю {verdict}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'Агент зараз у завданні {task}',
  'needs.title': 'Потрібно від вас · {n}',
  'need.form': 'дайте відповідь у формі: {text}',
  'need.stageWaits': 'етап чекає на вас',
  'need.permission': 'дія чекає на ваш дозвіл у чаті',
  'halt.title': 'Агент зупинився {ago}, етап не закрито',
  'halt.text': 'Напишіть у чат, щоб агент продовжив етап {stage} або закрив його.',
  'top.nothingNeeded': 'Зараз від вас нічого не потрібно',
  'away.title': 'Поки вас не було · {time}',
  'away.read': 'Позначити прочитаним',
  'away.more': { one: 'і ще {n} — у стрічці подій нижче', few: 'і ще {n} — у стрічці подій нижче', many: 'і ще {n} — у стрічці подій нижче', other: 'і ще {n} — у стрічці подій нижче' },
  'away.decisions': 'Рішення: {list}',
  'away.changed': '{new} · замість: {old}',
  'away.review': { one: '{stage}: {verdict} після {n} кола', few: '{stage}: {verdict} після {n} кіл', many: '{stage}: {verdict} після {n} кіл', other: '{stage}: {verdict} після {n} кола' },
  'away.needsClosed': { one: '{n} питання закрито без позначки відповіді', few: '{n} питання закрито без позначки відповіді', many: '{n} питань закрито без позначки відповіді', other: '{n} питання закрито без позначки відповіді' },
  'away.stagesDone': 'етапів готово: {n}',
  'away.subsDone': '{stage}: готово підетапів {done} з {total}',
  'away.events': { one: 'Ще {n} подія', few: 'Ще {n} події', many: 'Ще {n} подій', other: 'Ще {n} подій' },
  'away.eventsAll': { one: '{n} подія', few: '{n} події', many: '{n} подій', other: '{n} подій' },
  'empty.text': 'Карти ще немає: агент складає її сам, коли береться за завдання з етапами.',
  'empty.button': 'Попросити агента вести карту',
  'feed.title': 'Стрічка подій · {n}',
  'feed.ago': '{ago} · {text}',
  'feed.earlier': { one: 'Ще {n} раніше', few: 'Ще {n} раніше', many: 'Ще {n} раніше', other: 'Ще {n} раніше' },
  'others.title': 'Інші завдання в цьому чаті · {n}',
  'others.agentHere': 'агент тут',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Позначення',
  'legend.cycle':
    'цикл рев’ю: у кружечку — кількість суттєвих зауважень, пунктир — коло триває; понад 5 кіл — видно два перші й два останні, тире — кола між ними',
  'legend.new': 'нове або змінилося, поки вас не було',
  'legend.decisionYours': 'ваші рішення',
  'legend.decisionAgent': 'рішення агента',
  'legend.decisionNone': 'рішення без автора',
  'legend.challenged': 'оскаржено на рев’ю, суперечку не закрито',
  'legend.stop': 'тут вирішуєте ви',
  'legend.docDone': 'документ готовий',
  'legend.taskLeft': 'завдання залишено заради іншої роботи',
  'legend.footDesktop': 'Усе на карті — з позначок агента · наведіть на рядок і натисніть «?» — агент пояснить',
  'legend.footTerminal': 'Усе на карті — з позначок агента · «?» біля рядка — агент пояснить',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': 'Поясни',
  'ask.pending': 'агент пояснює…',
  'ask.placeholder': 'Що незрозуміло?',
  'ask.submit': 'Надіслати',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'Карти ще немає',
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
  'command.syncReply': 'Карту відкрито; агента попросили скласти її або переглянути.',
  'command.openReply': 'Карту ходу роботи відкрито.',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    'Звір карту ходу роботи з роботою. Якщо ми працюємо над завданням з етапами, а на карті його немає, склади план: progress op="plan" з файлом стану завдання; якщо поруч із цим файлом лежить progress.json, візьми task звідти, тоді повернеться вся історія. Якщо карта є, переглянь її цілком: чи правильні самі етапи (зайві прибери через drop із причиною, відсутні додай, неточні перейменуй новим op="plan" з from; етап, підетапи якого йдуть одночасно, познач parallel), їхні статуси, рішення й очікування. Якщо завдання з етапами зараз немає, скажи це одним рядком.',
  'prompt.explain':
    'Поясни рядок карти {row}. Відповідай у панелі одним-двома простими рядками: progress op="explain", row="{key}"; докладніше — у чаті.',
  'prompt.explainQuestion':
    'Поясни рядок карти {row}, питання: «{question}». Відповідай у панелі одним-двома простими рядками: progress op="explain", row="{key}"; докладніше — у чаті.',

  // ── Event log entries ───────────────────────────────────────────────────────
  'feed.missed': 'етап {stage} не позначено: агент перейшов до наступного',
  'feed.return': 'повернення до етапу {stage}',
  'feed.autoClosed': 'етап {stage} закрито без позначки: розпочато етап {next}',
  'feed.autoClosedWithParent': 'етап {stage} закрито без позначки: етап {parent} позначено завершеним',
  'feed.autoClosedOtherWork': 'етап {stage} закрито без позначки: агент узявся за іншу роботу',
  'feed.done': 'етап {stage} завершено',
  'feed.waiting': 'етап {stage} чекає на вас',
  'feed.dropped': 'етап {stage} прибрано з плану: {reason}',
  'feed.offPlan': 'етап {stage} — поза планом',
  'feed.roundEnd': 'етап {stage}, {what}: {verdict}',
  'feed.roundEndIssues': 'етап {stage}, {what}: {verdict}, суттєвих зауважень: {n}',
  'feed.round': 'коло {n}',
  'feed.need': 'потрібно від вас: {text}',
  'feed.needClosed': 'питання закрито разом з етапом, відповідь не позначено: {text}',
  'feed.needAnswered': 'позначено, що на питання відповіли: {text}',
  'feed.needAnsweredByUser': 'відповідь на питання записано: {text} — ви вирішили: {decision}',
  'feed.needAnsweredByAgent': 'відповідь на питання записано: {text} — агент вирішив сам: {decision}',
  'feed.decision': 'рішення: {text}',
  'feed.decisionChanged': 'рішення змінено: {text}',
  'feed.decisionDetailed': 'рішення доповнено: {text}',
  'feed.decisionUpheld': 'рішення залишено після рев’ю: {text}',
  'feed.answer': 'відповідь: {text}',
  'feed.turn': 'агент відповів: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': 'не знадобився',
  'note.markedLater': 'позначено пізніше',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'Не вдалося намалювати карту: помилка в моді карти.',
  'error.hint': 'Напишіть /map sync, щоб агент перебудував карту, або повідомте агентові про помилку.',
  'error.stale': 'Карта не оновилася: помилка відображення',
}
