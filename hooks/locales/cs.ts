// Čeština. Klíče a jejich vysvětlivky jsou v en.ts.
import type { Dict } from '../i18n'

export const cs: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': 'Průběh práce',
  'tool.title': 'Mapa průběhu práce',
  'common.quoted': '„{text}“',
  'common.label': '{label}: ',
  'common.sep': '; ',
  'common.comma': ', ',
  'common.link': 'odkaz',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} min',
  'time.hour': '{n} h',
  'time.hourMin': '{h} h {m} min',
  'time.days': '{n} d',
  'time.underMin': 'méně než minutu',
  'time.ago': 'před {time}',
  'time.justNow': 'právě teď',

  // ── Clock times ─────────────────────────────────────────────────────────────
  'clock.months': 'led,úno,bře,dub,kvě,čvn,čvc,srp,zář,říj,lis,pro',
  'clock.date': '{d}. {m}.',
  'clock.withDate': '{time}, {date}',
  'clock.range': '{start} – {end}',
  'clock.since': 'od {time}',
  'clock.until': 'do {time}',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  'status.done': 'hotovo',
  'status.run': 'probíhá',
  'status.wait': 'čeká na vás',
  'status.missed': 'nezaznamenáno',
  'status.skipped': 'přeskočeno',
  'status.ahead': 'následuje',

  // ── Review loops ────────────────────────────────────────────────────────────
  'cycle.round': 'Kolo {n}',
  'cycle.last': '{what}: {verdict}',
  'cycle.lastWithIssues': '{what}: {verdict}, {issues}',
  'cycle.majorIssues': {
    one: '{n} závažná připomínka',
    few: '{n} závažné připomínky',
    other: '{n} závažných připomínek',
  },
  'cycle.roundRunning': 'probíhá kolo {n}',
  'cycle.fixing': 'probíhají opravy',
  'cycle.fixPending': 'opravy čekají',
  'cycle.notStarted': 'první kolo ještě nezačalo',
  'cycle.summary': { one: '{n} kolo · poslední: {verdict}', few: '{n} kola · poslední: {verdict}', other: '{n} kol · poslední: {verdict}' },

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': 'nezaznamenáno',
  'pill.noMark': 'uzavřeno bez záznamu',
  'mark.waiting': 'čeká {time}',
  'mark.running': 'běží {time}',
  'mark.optional': 'nepovinná',
  'mark.stop': 'rozhodujete vy',

  // ── Why a stage is flagged ──────────────────────────────────────────────────
  'state.missed': 'agent fázi nezaznamenal a přešel k další',
  'state.skipped': 'přeskočeno: {reason}',
  'state.dropped': 'odebráno z plánu: {reason}',
  'state.noReason': 'důvod neuveden',
  'state.autoClosed': 'uzavřeno bez záznamu: začala jiná fáze',
  'state.autoClosedWithParent': 'uzavřeno bez záznamu: fáze {parent}, do které patří, byla označena jako hotová',
  'state.autoClosedOtherWork': 'uzavřeno bez záznamu: agent se pustil do jiné práce',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'KOLA',
  'round.issues': { one: '{n} závažná připomínka', few: '{n} závažné připomínky', other: '{n} závažných připomínek' },
  'round.fixed': 'opraveno: {fixed}',
  'section.needs': 'OD VÁS JE POTŘEBA',
  'section.unanswered': 'OTÁZKY BEZ ZAZNAMENANÉ ODPOVĚDI',
  'section.answers': 'ODPOVĚDI NA VAŠE OTÁZKY',
  'section.formAnswers': 'VAŠE ODPOVĚDI VE FORMULÁŘÍCH',
  'section.status': 'STAV A PROBLÉMY',
  'section.statusEarlier': { one: 'Ještě {n} starší', few: 'Ještě {n} starší', other: 'Ještě {n} starších' },
  'decision.why': '· proč: {why}',
  'decision.userNote': 'vaše poznámka: {note}',
  'decision.rejected': 'zamítnuto, protože: {rejected}',
  'decision.recordedAt': 'zapsáno do mapy v {time}',
  'decision.replaced': 'nahrazeno v {time} rozhodnutím {new}',
  'decision.replacedNoTime': 'nahrazeno rozhodnutím {new}',
  'decision.instead': 'místo: {old}',
  'decision.challenged': 'zpochybněno při revizi',
  'decision.upheld': 'ponecháno po revizi',
  'decision.upheldWhy': 'ponecháno po revizi: {why}',
  'decision.reviewed': '✓ ověřeno při revizi',
  'decision.options': 'Možnosti · {n}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  'chevron.expand': 'rozbalit',
  'chevron.collapse': 'sbalit',
  'subs.doneLabel': 'Hotové dílčí fáze: {n}',
  'subs.done': {
    one: '{n} dílčí fáze hotová',
    few: '{n} dílčí fáze hotové',
    other: '{n} dílčích fází hotovo',
  },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': 'HOTOVO',
  'section.now': 'NYNÍ',
  'section.ahead': 'NÁSLEDUJE',
  'fold.label': 'Dokončené fáze',
  'fold.stagesDone': { one: '{n} fáze hotová', few: '{n} fáze hotové', other: '{n} fází hotovo' },
  'fold.collapse': 'Sbalit',
  'fold.alt': 'hotové fáze: {n}',
  'ahead.more': { one: 'Zbývá ještě {n} fáze', few: 'Zbývají ještě {n} fáze', other: 'Zbývá ještě {n} fází' },
  'ahead.collapse': 'Skrýt pozdější fáze',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'Úkol dokončen',
  'head.taskLeft': 'Úkol odložen',
  'head.taskLeftWhy': 'agent se pustil do jiné práce',
  'head.agentElsewhere': 'Agent pracuje na jiném úkolu',
  'head.agentWorking': 'Agent pracuje',
  'head.inStage': 'fáze {stage}',
  'head.agentStopped': 'Agent se zastavil {ago}',
  'head.stageNotClosed': 'fáze {stage} není uzavřená — napište do chatu, ať agent pokračuje',
  'head.agentIdle': 'Agent teď nepracuje',
  'head.decisions': 'Rozhodnutí: {list}',
  'head.decisionsYours': 'Vaše rozhodnutí · {n}',
  'head.decisionsAgent': 'Rozhodnutí agenta · {n}',
  'head.decisionsNone': 'Rozhodnutí bez autora · {n}',
  'head.decisionsNew': { one: '{n} nové', few: '{n} nová', other: '{n} nových' },
  'head.full': 'Mapa tohoto úkolu je plná: už se neaktualizuje a agent pokračuje novým úkolem.',
  'decisions.yours': 'vy — {n}',
  'decisions.agent': 'agent — {n}',
  'decisions.none': 'bez autora — {n}',
  'decisions.replaced': 'nahrazeno — {n}',
  'decisions.challengedShort': 'zpochybněno — {n}',
  'head.progress': 'hotové fáze: {done} z {total}',
  'head.progressSkipped': 'hotové fáze: {done} z {total}, přeskočené: {skipped}',
  'head.progressClosed': 'hotové fáze: {done} z {total}, uzavřené bez záznamu: {closed}',
  'head.progressSkippedClosed': 'hotové fáze: {done} z {total}, přeskočené: {skipped}, uzavřené bez záznamu: {closed}',
  'head.next': 'Dále: {text}',
  'head.summaryAt': 'aktualizováno {time}',
  'head.summaryMore': 'Zobrazit celé',
  'head.risks': 'Rizika',
  'head.research': 'Známé přístupy',
  'head.researchLink': 'průzkum',
  'head.nextStop': 'Vaše další rozhodnutí — fáze {stage}',
  'auto.title': 'Seznam úkolů agenta',
  'journal.yours': 'ROZHODLI JSTE · {n}',
  'journal.agent': 'AGENT ROZHODL SÁM · {n}',
  'journal.none': 'BEZ AUTORA · {n}',
  'journal.newCount': { one: '{n} NOVÉ', few: '{n} NOVÁ', other: '{n} NOVÝCH' },
  'journal.earlier': { one: 'Ještě {n} starší', few: 'Ještě {n} starší', other: 'Ještě {n} starších' },
  'journal.replaced': 'Nahrazená rozhodnutí · {n}',
  'doc.run': 'rozpracováno',
  'doc.ahead': 'zatím ne',
  'doc.review': 'revize {verdict}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'Agent je teď v úkolu {task}',
  'needs.title': 'Od vás je potřeba · {n}',
  'need.form': 'odpovězte ve formuláři: {text}',
  'need.stageWaits': 'fáze čeká na vás',
  'need.permission': 'akce čeká v chatu na vaše povolení',
  'halt.title': 'Agent se zastavil {ago}, fáze zůstala otevřená',
  'halt.text': 'Napište do chatu, ať agent ve fázi {stage} pokračuje, nebo ji uzavře.',
  'top.nothingNeeded': 'Teď od vás nic není potřeba',
  'away.title': 'Zatímco jste byli pryč · {time}',
  'away.read': 'Označit jako přečtené',
  'away.more': { one: 'a ještě {n} — v protokolu událostí níže', few: 'a ještě {n} — v protokolu událostí níže', other: 'a ještě {n} — v protokolu událostí níže' },
  'away.decisions': 'Rozhodnutí: {list}',
  'away.changed': '{new} · místo: {old}',
  'away.review': { one: '{stage}: {verdict} po {n} kole', few: '{stage}: {verdict} po {n} kolech', other: '{stage}: {verdict} po {n} kolech' },
  'away.needsClosed': { one: '{n} otázka uzavřena bez zaznamenané odpovědi', few: '{n} otázky uzavřeny bez zaznamenané odpovědi', other: '{n} otázek uzavřeno bez zaznamenané odpovědi' },
  'away.stagesDone': 'hotové fáze: {n}',
  'away.subsDone': '{stage}: hotovo {done} z {total} dílčích fází',
  'away.events': { one: 'Ještě {n} událost', few: 'Ještě {n} události', other: 'Ještě {n} událostí' },
  'away.eventsAll': { one: '{n} událost', few: '{n} události', other: '{n} událostí' },
  'empty.text': 'Zatím tu není mapa: agent ji vytvoří sám, když se pustí do úkolu s fázemi.',
  'empty.button': 'Požádat agenta o vedení mapy',
  'feed.title': 'Protokol událostí · {n}',
  'feed.ago': '{ago} · {text}',
  'feed.earlier': { one: 'Ještě {n} starší', few: 'Ještě {n} starší', other: 'Ještě {n} starších' },
  'others.title': 'Další úkoly v tomto chatu · {n}',
  'others.agentHere': 'agent je zde',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Legenda',
  'legend.cycle':
    'cyklus revizí: v kroužku — počet závažných připomínek, čárkovaný kroužek — probíhající kolo; nad 5 kol — jsou vidět první dvě a poslední dvě, pomlčka — kola mezi nimi',
  'legend.new': 'nové nebo změněné, zatímco jste byli pryč',
  'legend.decisionYours': 'vaše rozhodnutí',
  'legend.decisionAgent': 'rozhodnutí agenta',
  'legend.decisionNone': 'rozhodnutí bez autora',
  'legend.challenged': 'zpochybněno při revizi, zatím nevyřešeno',
  'legend.stop': 'fáze, kde rozhodujete vy',
  'legend.docDone': 'dokument hotový',
  'legend.taskLeft': 'úkol odložený kvůli jiné práci',
  'legend.footDesktop': 'Vše na mapě pochází ze záznamů agenta · najeďte na řádek a stiskněte „?“ — agent ho vysvětlí',
  'legend.footTerminal': 'Vše na mapě pochází ze záznamů agenta · „?“ u řádku — agent ho vysvětlí',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': 'Vysvětlit',
  'ask.pending': 'agent vysvětluje…',
  'ask.placeholder': 'Co je nejasné?',
  'ask.submit': 'Odeslat',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'Zatím bez mapy',
  'widget.needs': 'od vás je potřeba: {n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  'form.question': 'otázka',
  'form.questions': {
    one: '{headers} ({n} otázka)',
    few: '{headers} ({n} otázky)',
    other: '{headers} ({n} otázek)',
  },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description': 'Otevřít mapu průběhu práce; /map sync — agent mapu sestaví nebo zkontroluje: fáze, stavy, rozhodnutí',
  'command.syncReply': 'Mapa otevřena; agent byl požádán, aby ji sestavil nebo zkontroloval.',
  'command.openReply': 'Mapa průběhu práce otevřena.',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    'Porovnej mapu průběhu práce se skutečnou prací. Pokud pracujeme na úkolu s fázemi a mapa ho nemá, sestav plán: progress op="plan" se souborem stavu úkolu; pokud vedle toho souboru leží progress.json, vezmi task odtud a vrátí se celá historie. Pokud mapa existuje, zkontroluj ji jako celek: jsou správné samotné fáze (nadbytečné odeber přes drop s důvodem, chybějící doplň, nepřesné přejmenuj novým op="plan" s from; fázi, jejíž dílčí fáze běží současně, označ jako parallel), jejich stavy, rozhodnutí a čekání? Pokud teď žádný úkol s fázemi není, řekni to jedním řádkem.',
  'prompt.explain':
    'Vysvětli řádek mapy {row}. Odpověz v panelu jedním až dvěma jednoduchými řádky: progress op="explain", row="{key}"; podrobněji v chatu.',
  'prompt.explainQuestion':
    'Vysvětli řádek mapy {row}, otázka: „{question}“. Odpověz v panelu jedním až dvěma jednoduchými řádky: progress op="explain", row="{key}"; podrobněji v chatu.',

  // ── Event log entries ───────────────────────────────────────────────────────
  'feed.missed': 'fáze {stage} nezaznamenána: agent přešel k další',
  'feed.return': 'návrat k fázi {stage}',
  'feed.autoClosed': 'fáze {stage} uzavřena bez záznamu: začala fáze {next}',
  'feed.autoClosedWithParent': 'fáze {stage} uzavřena bez záznamu: fáze {parent} označena jako hotová',
  'feed.autoClosedOtherWork': 'fáze {stage} uzavřena bez záznamu: agent se pustil do jiné práce',
  'feed.done': 'fáze {stage} hotová',
  'feed.waiting': 'fáze {stage} čeká na vás',
  'feed.dropped': 'fáze {stage} odebrána z plánu: {reason}',
  'feed.offPlan': 'fáze {stage} — mimo plán',
  'feed.roundEnd': 'fáze {stage}, {what}: {verdict}',
  'feed.roundEndIssues': 'fáze {stage}, {what}: {verdict}, závažných připomínek: {n}',
  'feed.round': 'kolo {n}',
  'feed.need': 'od vás je potřeba: {text}',
  'feed.needClosed': 'otázka uzavřena spolu s fází, odpověď nezaznamenána: {text}',
  'feed.needAnswered': 'otázka označena jako zodpovězená: {text}',
  'feed.needAnsweredByUser': 'odpověď na otázku zaznamenána: {text} — rozhodli jste: {decision}',
  'feed.needAnsweredByAgent': 'odpověď na otázku zaznamenána: {text} — agent rozhodl sám: {decision}',
  'feed.decision': 'rozhodnutí: {text}',
  'feed.decisionChanged': 'rozhodnutí změněno: {text}',
  'feed.decisionDetailed': 'rozhodnutí doplněno: {text}',
  'feed.decisionUpheld': 'rozhodnutí ponecháno po revizi: {text}',
  'feed.answer': 'odpověď: {text}',
  'feed.turn': 'agent odpověděl: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': 'nebylo potřeba',
  'note.markedLater': 'zaznamenáno později',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'Mapu se nepodařilo vykreslit: chyba v modu mapy.',
  'error.hint': 'Napište /map sync, ať agent mapu sestaví znovu, nebo agentovi chybu nahlaste.',
  'error.stale': 'Mapa se neaktualizovala: chyba vykreslení',
}
