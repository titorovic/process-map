// Čeština. Klíče a jejich vysvětlivky jsou v en.ts.
import type { Dict } from '../i18n'

export const cs: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': 'Průběh práce',
  'tool.title': 'Mapa průběhu práce',
  'common.quoted': '„{text}“',
  'common.label': '{label}: ',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} min',
  'time.hourMin': '{h} h {m} min',
  'time.days': '{n} d',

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
  'status.missed': 'vynecháno',
  'status.skipped': 'přeskočeno s odůvodněním',
  'status.ahead': 'následuje',

  // ── Review loops ────────────────────────────────────────────────────────────
  'verdict.pass': 'přijato',
  'verdict.revise': 'nutné úpravy',
  'cycle.spotCheck': 'Namátková kontrola',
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
  'cycle.notStarted': 'první kolo ještě nezačalo',
  'cycle.roundsLeft': 'zbývá kol: {left} z {max}',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': 'vynecháno',
  'pill.offPlan': 'mimo plán',
  'pill.return': 'návrat',
  'pill.noMark': 'bez záznamu',
  'pill.overLimit': 'nad limit',
  'mark.waiting': 'čeká {time}',
  'mark.agentWorking': 'agent pracuje · {time}',
  'mark.agentsWorking': {
    one: '{n} agent pracuje · {time}',
    few: '{n} agenti pracují · {time}',
    other: '{n} agentů pracuje · {time}',
  },
  'mark.waitingAgents': 'čeká na agenty: {n} · {time}',
  'mark.noMarks': 'bez záznamu už {time}',
  'mark.running': 'běží {time}',
  'mark.optional': 'volitelné',

  // ── Why a stage is flagged ──────────────────────────────────────────────────
  'state.missed': 'vynecháno bez záznamu: začala další fáze',
  'state.skipped': 'přeskočeno: {reason}',
  'state.dropped': 'odebráno z plánu: {reason}',
  'state.noReason': 'důvod neuveden',
  'state.autoClosed': 'uzavřeno bez záznamu agenta: začala jiná fáze',
  'state.return': 'návrat k již dokončené fázi',
  'state.offPlan': 'tato fáze není v plánu',
  'state.overLimit': 'více kol, než proces dovoluje (nejvýše {max})',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'KOLA',
  'round.issues': { one: '{n} připomínka', few: '{n} připomínky', other: '{n} připomínek' },
  'section.needs': 'POTŘEBA OD VÁS',
  'section.answers': 'ODPOVĚDI NA VAŠE OTÁZKY',
  'section.decisions': 'ROZHODNUTÍ',
  'section.status': 'STAV A PROBLÉMY',
  'section.statusEarlier': 'dříve · {n}',
  'section.agents': 'AGENTI · {n}',
  'section.agentsAtWork': 'PRACUJÍCÍ AGENTI · {n}',
  'agent.working': 'pracuje {time}',
  'agent.failed': 'selhal',
  'agent.doneIn': 'hotovo za {time}',
  'decision.byYou': 'Rozhodli jste',
  'decision.byAgent': 'Rozhodl agent',
  'decision.why': '— proč: {why}',
  'decision.rejected': 'zamítnuto: {rejected}',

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
  'ahead.more': {
    one: 'zbývá ještě {n} fáze',
    few: 'zbývají ještě {n} fáze',
    other: 'zbývá ještě {n} fází',
  },
  'ahead.collapseLabel': 'sbalit',
  'ahead.collapse': 'skrýt pozdější fáze',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'Úkol dokončen',
  'head.agentElsewhere': 'Agent pracuje na jiném úkolu',
  'head.lastMarkHere': 'poslední záznam zde před {time}',
  'head.agentWorking': 'Agent pracuje',
  'head.lastMark': 'poslední záznam před {time}',
  'head.agentsWorking': {
    one: 'Pracuje {n} agent',
    few: 'Pracují {n} agenti',
    other: 'Pracuje {n} agentů',
  },
  'head.longest': 'nejdéle {time}',
  'head.agentWaits': 'Agent čeká na vás',
  'head.seeAbove': 'co potřebuje, najdete výše v „Potřeba od vás“',
  'head.agentStopped': 'Agent se zastavil před {time}',
  'head.stageNotClosed': 'Fáze {stage} není uzavřená — napište do chatu, ať agent pokračuje',
  'head.agentIdle': 'Agent je nečinný',
  'head.deviations': { one: '{n} odchylka', few: '{n} odchylky', other: '{n} odchylek' },
  'head.decisions': 'rozhodnutí: {n}',
  'head.progress': 'hotovo {done} z {total}',
  'head.next': 'Dále: {text}',
  'head.goal': 'Cíl:',
  'head.result': 'Výsledek:',
  'head.allDecisions': 'VŠECHNA ROZHODNUTÍ ÚKOLU · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'Agent je teď v úkolu {task}',
  'needs.title': 'Potřeba od vás · {n}',
  'need.form': 'odpovězte na otázku ve formuláři: {text}',
  'need.stageWaits': 'fáze čeká na vás',
  'need.permission': 'akce čeká v chatu na vaše povolení',
  'need.wroteSince': {
    one: 'od požadavku jste psali jednou · záznamů agenta: {marks}',
    few: 'od požadavku jste psali {n}krát · záznamů agenta: {marks}',
    other: 'od požadavku jste psali {n}krát · záznamů agenta: {marks}',
  },
  'halt.title': 'Agent se zastavil, fáze zůstala otevřená',
  'halt.text': '{stage} · bez záznamu už {time}. Napište do chatu, ať agent pokračuje nebo fázi uzavře.',
  'top.nothingNeeded': 'Teď od vás nic není potřeba',
  'away.title': 'Zatímco jste byli pryč · {time}',
  'away.read': 'označit jako přečtené',
  'away.more': 'a dalších {n} — v protokolu událostí níže',
  'empty.text': 'Zatím tu není mapa: agent ji vytvoří sám, když se pustí do úkolu s fázemi.',
  'empty.button': 'Požádat agenta o vedení mapy',
  'feed.title': 'Protokol událostí · {n}',
  'feed.ago': 'před {time} · {text}',
  'others.title': 'Další úkoly v tomto chatu · {n}',
  'others.agentHere': 'agent je zde',
  'others.archive': 'V archivu je ještě: {n}. Mapa takového úkolu se vrátí, až se ho agent znovu ujme.',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Legenda',
  'legend.missed': 'vynecháno nebo mimo plán',
  'legend.cycle':
    'cyklus revizí: v kroužku — počet závažných připomínek, kosočtverec — namátková kontrola, čárkovaný kroužek — probíhající kolo',
  'legend.new': 'změněno, zatímco jste byli pryč',
  'legend.footDesktop': 'Vše na mapě pochází ze záznamů agenta · najeďte na kartu a stiskněte „?“ — agent ji vysvětlí',
  'legend.footTerminal': 'Vše na mapě pochází ze záznamů agenta · ? vysvětlí řádek',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': 'Vysvětlit',
  'ask.pending': 'vysvětluji…',
  'ask.placeholder': 'Co je nejasné?',
  'ask.submit': 'Odeslat',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': 'Potřeba od vás: {text}',
  'band.needsMore': 'Potřeba od vás: {text} a další {n}',
  'band.open': 'Mapa',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'Zatím bez mapy',
  'widget.agentStopped': 'agent se zastavil: fáze {stage} neuzavřena',
  'widget.agentWorking': 'agent pracuje: {name}',
  'widget.agentWaiting': 'agent čeká',
  'widget.needs': 'potřeba od vás: {n} · {text}',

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
    'Vysvětli řádek mapy {row}: {question}. Odpověz v panelu jedním až dvěma jednoduchými řádky: progress op="explain", row="{key}"; podrobněji v chatu.',

  // ── Event log entries ───────────────────────────────────────────────────────
  'feed.missed': '{stage} — vynecháno, bez záznamu',
  'feed.return': 'návrat k fázi {stage}',
  'feed.autoClosed': '{stage} — uzavřeno bez záznamu: začala fáze {next}',
  'feed.skippedNoReason': '{stage} — přeskočeno bez důvodu',
  'feed.done': '{stage} — hotovo',
  'feed.waiting': '{stage} čeká na vás',
  'feed.dropped': '{stage} — odebráno z plánu: {reason}',
  'feed.offPlan': '{stage} — mimo plán',
  'feed.roundEnd': '{stage}: {what} → {verdict}',
  'feed.roundEndIssues': '{stage}: {what} → {verdict}, připomínek: {n}',
  'feed.spotCheck': 'namátková kontrola',
  'feed.round': 'kolo {n}',
  'feed.need': 'potřeba od vás: {text}',
  'feed.decision': 'rozhodnutí: {text}',
  'feed.answer': 'odpověď: {text}',
  'feed.agentFailed': 'agent selhal: {label}',
  'feed.turn': 'agent odpověděl: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': 'nebylo potřeba',
  'note.skippedNoReason': 'přeskočeno bez důvodu',
  'note.markedLater': 'zaznamenáno později',
  'note.agentEndUnknown': 'konec práce nezaznamenán',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'Mapu se nepodařilo vykreslit: chyba v modu mapy.',
  'error.hint': 'Napište /map sync, ať agent mapu sestaví znovu, nebo agentovi chybu nahlaste.',
}
