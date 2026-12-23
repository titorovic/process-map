// Deutsch. Die Schlüssel und ihre Erläuterungen stehen in en.ts.
import type { Dict } from '../i18n'

export const de: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': 'Arbeitsfortschritt',
  'tool.title': 'Fortschrittskarte',
  'common.quoted': '„{text}“',
  'common.label': '{label}: ',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} Min.',
  'time.hourMin': '{h} Std. {m} Min.',
  'time.days': '{n} Tg.',

  // ── Clock times ─────────────────────────────────────────────────────────────
  'clock.months': 'Jan,Feb,Mär,Apr,Mai,Jun,Jul,Aug,Sep,Okt,Nov,Dez',
  'clock.date': '{dd}.{mm}.',
  'clock.withDate': '{time}, {date}',
  'clock.range': '{start} – {end}',
  'clock.since': 'seit {time}',
  'clock.until': 'bis {time}',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  'status.done': 'erledigt',
  'status.run': 'läuft',
  'status.wait': 'wartet auf Sie',
  'status.missed': 'ausgelassen',
  'status.skipped': 'begründet übersprungen',
  'status.ahead': 'ausstehend',

  // ── Review loops ────────────────────────────────────────────────────────────
  'verdict.pass': 'freigegeben',
  'verdict.revise': 'Änderungen nötig',
  'cycle.spotCheck': 'Stichprobe',
  'cycle.round': 'Runde {n}',
  'cycle.last': '{what}: {verdict}',
  'cycle.lastWithIssues': '{what}: {verdict}, {issues}',
  'cycle.majorIssues': { one: '{n} wesentliche Anmerkung', other: '{n} wesentliche Anmerkungen' },
  'cycle.roundRunning': 'Runde {n} läuft',
  'cycle.fixing': 'Überarbeitung läuft',
  'cycle.notStarted': 'erste Runde noch nicht begonnen',
  'cycle.roundsLeft': 'noch {left} von {max} Runden',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': 'ausgelassen',
  'pill.offPlan': 'ungeplant',
  'pill.return': 'wieder offen',
  'pill.noMark': 'ohne Meldung',
  'pill.overLimit': 'über Limit',
  'mark.waiting': 'wartet seit {time}',
  'mark.agentWorking': 'Agent arbeitet · {time}',
  'mark.agentsWorking': { one: '{n} Agent arbeitet · {time}', other: '{n} Agenten arbeiten · {time}' },
  'mark.waitingAgents': 'wartet auf Agenten: {n} · {time}',
  'mark.noMarks': 'keine Meldung seit {time}',
  'mark.running': 'läuft seit {time}',
  'mark.optional': 'optional',

  // ── Why a stage is flagged ──────────────────────────────────────────────────
  'state.missed': 'ausgelassen: nie gemeldet, die nächste Phase begann',
  'state.skipped': 'übersprungen: {reason}',
  'state.dropped': 'aus dem Plan entfernt: {reason}',
  'state.noReason': 'kein Grund angegeben',
  'state.autoClosed': 'ohne Meldung des Agenten geschlossen: eine andere Phase begann',
  'state.return': 'zurück zu einer bereits erledigten Phase',
  'state.offPlan': 'diese Phase ist nicht im Plan',
  'state.overLimit': 'mehr Runden, als der Prozess erlaubt (höchstens {max})',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'RUNDEN',
  'round.issues': { one: '{n} Anmerkung', other: '{n} Anmerkungen' },
  'section.needs': 'VON IHNEN BENÖTIGT',
  'section.answers': 'ANTWORTEN AUF IHRE FRAGEN',
  'section.decisions': 'ENTSCHEIDUNGEN',
  'section.status': 'STATUS UND PROBLEME',
  'section.statusEarlier': 'früher · {n}',
  'section.agents': 'AGENTEN · {n}',
  'section.agentsAtWork': 'AKTIVE AGENTEN · {n}',
  'agent.working': 'arbeitet seit {time}',
  'agent.failed': 'fehlgeschlagen',
  'agent.doneIn': 'erledigt in {time}',
  'decision.byYou': 'Von Ihnen',
  'decision.byAgent': 'Vom Agenten',
  'decision.why': '— warum: {why}',
  'decision.rejected': 'verworfen: {rejected}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  'chevron.expand': 'aufklappen',
  'chevron.collapse': 'zuklappen',
  'subs.doneLabel': 'Erledigte Teilphasen: {n}',
  'subs.done': { one: '{n} Teilphase erledigt', other: '{n} Teilphasen erledigt' },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': 'ERLEDIGT',
  'section.now': 'JETZT',
  'section.ahead': 'AUSSTEHEND',
  'fold.label': 'Erledigte Phasen',
  'fold.stagesDone': { one: '{n} Phase erledigt', other: '{n} Phasen erledigt' },
  'fold.collapse': 'Zuklappen',
  'fold.alt': 'erledigte Phasen: {n}',
  'ahead.more': { one: 'noch {n} Phase ausstehend', other: 'noch {n} Phasen ausstehend' },
  'ahead.collapseLabel': 'zuklappen',
  'ahead.collapse': 'spätere Phasen ausblenden',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'Aufgabe abgeschlossen',
  'head.agentElsewhere': 'Der Agent arbeitet an einer anderen Aufgabe',
  'head.lastMarkHere': 'letzte Meldung hier vor {time}',
  'head.agentWorking': 'Der Agent arbeitet',
  'head.lastMark': 'letzte Meldung vor {time}',
  'head.agentsWorking': { one: '{n} Agent arbeitet', other: '{n} Agenten arbeiten' },
  'head.longest': 'der längste seit {time}',
  'head.agentWaits': 'Der Agent wartet auf Sie',
  'head.seeAbove': 'was er braucht, steht oben unter „Von Ihnen benötigt“',
  'head.agentStopped': 'Der Agent hat vor {time} angehalten',
  'head.stageNotClosed': '{stage} ist nicht abgeschlossen — schreiben Sie in den Chat, damit der Agent weitermacht',
  'head.agentIdle': 'Der Agent ist untätig',
  'head.deviations': { one: '{n} Abweichung', other: '{n} Abweichungen' },
  'head.decisions': 'Entscheidungen: {n}',
  'head.progress': '{done} von {total} erledigt',
  'head.next': 'Als Nächstes: {text}',
  'head.goal': 'Ziel:',
  'head.result': 'Ergebnis:',
  'head.allDecisions': 'ALLE ENTSCHEIDUNGEN DER AUFGABE · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'Der Agent arbeitet jetzt an {task}',
  'needs.title': 'Von Ihnen benötigt · {n}',
  'need.form': 'beantworten Sie die Frage im Formular: {text}',
  'need.stageWaits': 'die Phase wartet auf Sie',
  'need.permission': 'eine Aktion braucht im Chat Ihre Erlaubnis',
  'need.wroteSince': {
    one: 'Sie haben seit der Anfrage einmal geschrieben · Meldungen des Agenten: {marks}',
    other: 'Sie haben seit der Anfrage {n}-mal geschrieben · Meldungen des Agenten: {marks}',
  },
  'halt.title': 'Der Agent hat angehalten, eine Phase ist offen',
  'halt.text':
    '{stage} · keine Meldung seit {time}. Schreiben Sie in den Chat, damit der Agent weitermacht oder die Phase abschließt.',
  'top.nothingNeeded': 'Derzeit wird nichts von Ihnen benötigt',
  'away.title': 'Während Sie weg waren · {time}',
  'away.read': 'als gelesen markieren',
  'away.more': 'und {n} weitere — im Ereignisprotokoll unten',
  'empty.text': 'Noch keine Karte: Der Agent erstellt sie selbst, sobald er eine Aufgabe mit Phasen übernimmt.',
  'empty.button': 'Agent bitten, eine Karte zu führen',
  'feed.title': 'Ereignisprotokoll · {n}',
  'feed.ago': 'vor {time} · {text}',
  'others.title': 'Weitere Aufgaben in diesem Chat · {n}',
  'others.agentHere': 'Agent ist hier',
  'others.archive':
    'Außerdem im Archiv: {n}. Die Karte einer solchen Aufgabe erscheint wieder, sobald der Agent sie erneut aufnimmt.',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Legende',
  'legend.missed': 'ausgelassen oder ungeplant',
  'legend.cycle':
    'Review-Schleife: Zahl im Kreis = wesentliche Anmerkungen, Raute = Stichprobe, gestrichelter Kreis = laufende Runde',
  'legend.new': 'geändert, während Sie weg waren',
  'legend.footDesktop':
    'Alles auf der Karte stammt aus den Meldungen des Agenten · auf eine Karte zeigen und „?“ drücken, um nachzufragen',
  'legend.footTerminal': 'Alles auf der Karte stammt aus den Meldungen des Agenten · ? erklärt eine Zeile',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': 'Erklären',
  'ask.pending': 'wird erklärt…',
  'ask.placeholder': 'Was ist unklar?',
  'ask.submit': 'Senden',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': 'Von Ihnen benötigt: {text}',
  'band.needsMore': 'Von Ihnen benötigt: {text} und {n} weitere',
  'band.open': 'Karte',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'Noch keine Karte',
  'widget.agentStopped': 'Agent angehalten: {stage} nicht abgeschlossen',
  'widget.agentWorking': 'Agent arbeitet: {name}',
  'widget.agentWaiting': 'Agent wartet',
  'widget.needs': 'von Ihnen benötigt: {n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  'form.question': 'Frage',
  'form.questions': { one: '{headers} ({n} Frage)', other: '{headers} ({n} Fragen)' },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description':
    'Fortschrittskarte öffnen; /map sync: Der Agent erstellt die Karte oder prüft sie (Phasen, Status, Entscheidungen)',
  'command.syncReply': 'Karte geöffnet; der Agent wurde gebeten, sie zu erstellen oder zu prüfen.',
  'command.openReply': 'Fortschrittskarte geöffnet.',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    'Gleiche die Fortschrittskarte mit der Arbeit ab. Wenn wir an einer Aufgabe mit Phasen arbeiten und sie auf der Karte fehlt, erstelle einen Plan: progress op="plan" mit der Statusdatei der Aufgabe; liegt neben dieser Datei eine progress.json, nimm task von dort, dann kehrt der ganze Verlauf zurück. Gibt es eine Karte, prüfe sie als Ganzes: Stimmen die Phasen selbst (entferne überflüssige mit drop und Begründung, ergänze fehlende, benenne ungenaue mit einem neuen op="plan" und from um; markiere eine Phase, deren Teilphasen gleichzeitig laufen, als parallel), ihre Status, Entscheidungen und Wartezustände? Gibt es gerade keine Aufgabe mit Phasen, sag das in einer Zeile.',
  'prompt.explain':
    'Erkläre die Kartenzeile {row}. Antworte im Panel in ein, zwei einfachen Zeilen: progress op="explain", row="{key}"; ausführlicher im Chat.',
  'prompt.explainQuestion':
    'Erkläre die Kartenzeile {row}: {question}. Antworte im Panel in ein, zwei einfachen Zeilen: progress op="explain", row="{key}"; ausführlicher im Chat.',

  // ── Event log entries ───────────────────────────────────────────────────────
  'feed.missed': '{stage} ausgelassen: nie gemeldet',
  'feed.return': 'zurück zu {stage}',
  'feed.autoClosed': '{stage} ohne Meldung geschlossen: {next} begonnen',
  'feed.skippedNoReason': '{stage} ohne Grund übersprungen',
  'feed.done': '{stage} erledigt',
  'feed.waiting': '{stage} wartet auf Sie',
  'feed.dropped': '{stage} aus dem Plan entfernt: {reason}',
  'feed.offPlan': '{stage} — ungeplant',
  'feed.roundEnd': '{stage}: {what} → {verdict}',
  'feed.roundEndIssues': '{stage}: {what} → {verdict}, Anmerkungen: {n}',
  'feed.spotCheck': 'Stichprobe',
  'feed.round': 'Runde {n}',
  'feed.need': 'von Ihnen benötigt: {text}',
  'feed.decision': 'Entscheidung: {text}',
  'feed.answer': 'Antwort: {text}',
  'feed.agentFailed': 'Agent fehlgeschlagen: {label}',
  'feed.turn': 'Agent antwortete: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': 'nicht benötigt',
  'note.skippedNoReason': 'ohne Grund übersprungen',
  'note.markedLater': 'später gemeldet',
  'note.agentEndUnknown': 'Ende der Arbeit nicht gemeldet',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'Die Karte konnte nicht gezeichnet werden: Fehler im Karten-Mod.',
  'error.hint': 'Geben Sie /map sync ein, damit der Agent die Karte neu aufbaut, oder melden Sie ihm den Fehler.',
}
