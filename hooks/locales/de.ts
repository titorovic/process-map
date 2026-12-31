// Deutsch. Die Schlüssel und ihre Erläuterungen stehen in en.ts.
import type { Dict } from '../i18n'

export const de: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': 'Arbeitsfortschritt',
  'tool.title': 'Fortschrittskarte',
  'common.quoted': '„{text}“',
  'common.label': '{label}: ',
  'common.sep': '; ',
  'common.comma': ', ',
  'common.link': 'Link',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} Min.',
  'time.hour': '{n} Std.',
  'time.hourMin': '{h} Std. {m} Min.',
  'time.days': '{n} Tg.',
  'time.underMin': 'weniger als einer Minute',
  'time.ago': 'vor {time}',
  'time.justNow': 'gerade eben',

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
  'status.missed': 'nicht gemeldet',
  'status.skipped': 'übersprungen',
  'status.ahead': 'ausstehend',

  // ── Review loops ────────────────────────────────────────────────────────────
  'cycle.round': 'Runde {n}',
  'cycle.last': '{what}: {verdict}',
  'cycle.lastWithIssues': '{what}: {verdict}, {issues}',
  'cycle.majorIssues': { one: '{n} wesentliche Anmerkung', other: '{n} wesentliche Anmerkungen' },
  'cycle.roundRunning': 'Runde {n} läuft',
  'cycle.fixing': 'Überarbeitung läuft',
  'cycle.fixPending': 'Überarbeitung steht aus',
  'cycle.notStarted': 'erste Runde noch nicht begonnen',
  'cycle.summary': { one: '{n} Runde · letzte: {verdict}', other: '{n} Runden · letzte: {verdict}' },

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': 'nicht gemeldet',
  'pill.noMark': 'ohne Meldung geschlossen',
  'mark.waiting': 'wartet seit {time}',
  'mark.running': 'läuft seit {time}',
  'mark.optional': 'optional',
  'mark.stop': 'Sie entscheiden',

  // ── Why a stage is flagged ──────────────────────────────────────────────────
  'state.missed': 'der Agent hat die Phase nicht gemeldet und ist zur nächsten übergegangen',
  'state.skipped': 'übersprungen: {reason}',
  'state.dropped': 'aus dem Plan entfernt: {reason}',
  'state.noReason': 'kein Grund angegeben',
  'state.autoClosed': 'ohne Meldung geschlossen: eine andere Phase begann',
  'state.autoClosedWithParent': 'ohne Meldung geschlossen: die Phase {parent}, zu der sie gehört, wurde als erledigt gemeldet',
  'state.autoClosedOtherWork': 'ohne Meldung geschlossen: der Agent hat sich anderer Arbeit zugewandt',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'RUNDEN',
  'round.issues': { one: '{n} wesentliche Anmerkung', other: '{n} wesentliche Anmerkungen' },
  'round.fixed': 'behoben: {fixed}',
  'section.needs': 'VON IHNEN BENÖTIGT',
  'section.unanswered': 'FRAGEN OHNE VERMERKTE ANTWORT',
  'section.answers': 'ANTWORTEN AUF IHRE FRAGEN',
  'section.formAnswers': 'IHRE ANTWORTEN IN FORMULAREN',
  'section.status': 'STATUS UND PROBLEME',
  'section.statusEarlier': { one: '{n} frühere', other: '{n} frühere' },
  'decision.why': '· warum: {why}',
  'decision.userNote': 'Ihre Notiz: {note}',
  'decision.rejected': 'verworfen, weil: {rejected}',
  'decision.recordedAt': 'um {time} auf der Karte festgehalten',
  'decision.replaced': 'um {time} ersetzt durch {new}',
  'decision.replacedNoTime': 'ersetzt durch {new}',
  'decision.instead': 'statt: {old}',
  'decision.challenged': 'im Review angefochten',
  'decision.upheld': 'nach dem Review beibehalten',
  'decision.upheldWhy': 'nach dem Review beibehalten: {why}',
  'decision.reviewed': '✓ im Review geprüft',
  'decision.options': 'Optionen · {n}',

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
  'ahead.more': { one: 'Noch {n} Phase ausstehend', other: 'Noch {n} Phasen ausstehend' },
  'ahead.collapse': 'Spätere Phasen ausblenden',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'Aufgabe abgeschlossen',
  'head.taskLeft': 'Aufgabe liegen gelassen',
  'head.taskLeftWhy': 'der Agent hat sich anderer Arbeit zugewandt',
  'head.agentElsewhere': 'Der Agent arbeitet an einer anderen Aufgabe',
  'head.agentWorking': 'Der Agent arbeitet',
  'head.inStage': 'Phase {stage}',
  'head.agentStopped': 'Der Agent hat {ago} angehalten',
  'head.stageNotClosed': 'Phase {stage} ist nicht abgeschlossen — schreiben Sie in den Chat, damit der Agent weitermacht',
  'head.agentIdle': 'Der Agent arbeitet gerade nicht',
  'head.decisions': 'Entscheidungen: {list}',
  'head.decisionsYours': 'Ihre Entscheidungen · {n}',
  'head.decisionsAgent': 'Entscheidungen des Agenten · {n}',
  'head.decisionsNone': 'Entscheidungen ohne Urheber · {n}',
  'head.decisionsNew': { one: '{n} neue', other: '{n} neue' },
  'head.full': 'Die Karte dieser Aufgabe ist voll: Sie wird nicht mehr aktualisiert, der Agent macht mit einer neuen Aufgabe weiter.',
  'decisions.yours': 'Sie — {n}',
  'decisions.agent': 'Agent — {n}',
  'decisions.none': 'ohne Urheber — {n}',
  'decisions.replaced': 'ersetzt — {n}',
  'decisions.challengedShort': 'angefochten — {n}',
  'head.progress': 'Phasen erledigt: {done} von {total}',
  'head.progressSkipped': 'Phasen erledigt: {done} von {total}, übersprungen: {skipped}',
  'head.progressClosed': 'Phasen erledigt: {done} von {total}, ohne Meldung geschlossen: {closed}',
  'head.progressSkippedClosed': 'Phasen erledigt: {done} von {total}, übersprungen: {skipped}, ohne Meldung geschlossen: {closed}',
  'head.next': 'Als Nächstes: {text}',
  'head.summaryAt': 'aktualisiert {time}',
  'head.summaryMore': 'Vollständig anzeigen',
  'head.risks': 'Risiken',
  'head.research': 'Bekannte Ansätze',
  'head.researchLink': 'Recherche',
  'head.nextStop': 'Ihre nächste Entscheidung — Phase {stage}',
  'auto.title': 'Aufgabenliste des Agenten',
  'journal.yours': 'SIE HABEN ENTSCHIEDEN · {n}',
  'journal.agent': 'DER AGENT ENTSCHIED SELBST · {n}',
  'journal.none': 'OHNE URHEBER · {n}',
  'journal.newCount': { one: '{n} NEUE', other: '{n} NEUE' },
  'journal.earlier': { one: '{n} frühere', other: '{n} frühere' },
  'journal.replaced': 'Ersetzte Entscheidungen · {n}',
  'doc.run': 'in Arbeit',
  'doc.ahead': 'noch nicht',
  'doc.review': 'Review {verdict}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'Der Agent arbeitet jetzt an {task}',
  'needs.title': 'Von Ihnen benötigt · {n}',
  'need.form': 'antworten Sie im Formular: {text}',
  'need.stageWaits': 'die Phase wartet auf Sie',
  'need.permission': 'eine Aktion braucht im Chat Ihre Erlaubnis',
  'halt.title': 'Der Agent hat {ago} angehalten, eine Phase ist offen',
  'halt.text': 'Schreiben Sie in den Chat, damit der Agent die Phase {stage} fortsetzt oder abschließt.',
  'top.nothingNeeded': 'Derzeit wird nichts von Ihnen benötigt',
  'away.title': 'Während Sie weg waren · {time}',
  'away.read': 'Als gelesen markieren',
  'away.more': { one: 'und {n} weiteres — im Ereignisprotokoll unten', other: 'und {n} weitere — im Ereignisprotokoll unten' },
  'away.decisions': 'Entscheidungen: {list}',
  'away.changed': '{new} · statt: {old}',
  'away.review': { one: '{stage}: {verdict} nach {n} Runde', other: '{stage}: {verdict} nach {n} Runden' },
  'away.needsClosed': { one: '{n} Frage ohne vermerkte Antwort geschlossen', other: '{n} Fragen ohne vermerkte Antwort geschlossen' },
  'away.stagesDone': 'Phasen erledigt: {n}',
  'away.subsDone': '{stage}: {done} von {total} Teilphasen erledigt',
  'away.events': { one: '{n} weiteres Ereignis', other: '{n} weitere Ereignisse' },
  'away.eventsAll': { one: '{n} Ereignis', other: '{n} Ereignisse' },
  'empty.text': 'Noch keine Karte: Der Agent erstellt sie selbst, sobald er eine Aufgabe mit Phasen übernimmt.',
  'empty.button': 'Agent bitten, eine Karte zu führen',
  'feed.title': 'Ereignisprotokoll · {n}',
  'feed.ago': '{ago} · {text}',
  'feed.earlier': { one: '{n} früheres', other: '{n} frühere' },
  'others.title': 'Weitere Aufgaben in diesem Chat · {n}',
  'others.agentHere': 'Agent ist hier',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Legende',
  'legend.cycle':
    'Review-Schleife: Zahl im Kreis = wesentliche Anmerkungen, gestrichelter Kreis = laufende Runde; über 5 Runden: die ersten beiden, Strich, die letzten beiden',
  'legend.new': 'neu oder geändert, während Sie weg waren',
  'legend.decisionYours': 'Ihre Entscheidungen',
  'legend.decisionAgent': 'Entscheidungen des Agenten',
  'legend.decisionNone': 'Entscheidungen ohne Urheber',
  'legend.challenged': 'im Review angefochten, noch nicht geklärt',
  'legend.stop': 'hier entscheiden Sie',
  'legend.docDone': 'Dokument fertig',
  'legend.taskLeft': 'eine Aufgabe, für andere Arbeit liegen gelassen',
  'legend.footDesktop': 'Alles auf der Karte stammt aus den Meldungen des Agenten · auf eine Zeile zeigen und „?“ drücken — der Agent erklärt sie',
  'legend.footTerminal': 'Alles auf der Karte stammt aus den Meldungen des Agenten · „?“ an einer Zeile — der Agent erklärt sie',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': 'Erklären',
  'ask.pending': 'der Agent erklärt…',
  'ask.placeholder': 'Was ist unklar?',
  'ask.submit': 'Senden',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'Noch keine Karte',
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
    'Erkläre die Kartenzeile {row}, Frage: „{question}“. Antworte im Panel in ein, zwei einfachen Zeilen: progress op="explain", row="{key}"; ausführlicher im Chat.',

  // ── Event log entries ───────────────────────────────────────────────────────
  'feed.missed': 'Phase {stage} nicht gemeldet: der Agent ging weiter',
  'feed.return': 'zurück zu Phase {stage}',
  'feed.autoClosed': 'Phase {stage} ohne Meldung geschlossen: Phase {next} begonnen',
  'feed.autoClosedWithParent': 'Phase {stage} ohne Meldung geschlossen: Phase {parent} als erledigt gemeldet',
  'feed.autoClosedOtherWork': 'Phase {stage} ohne Meldung geschlossen: der Agent hat sich anderer Arbeit zugewandt',
  'feed.done': 'Phase {stage} erledigt',
  'feed.waiting': 'Phase {stage} wartet auf Sie',
  'feed.dropped': 'Phase {stage} aus dem Plan entfernt: {reason}',
  'feed.offPlan': 'Phase {stage} — ungeplant',
  'feed.roundEnd': 'Phase {stage}, {what}: {verdict}',
  'feed.roundEndIssues': 'Phase {stage}, {what}: {verdict}, wesentliche Anmerkungen: {n}',
  'feed.round': 'Runde {n}',
  'feed.need': 'von Ihnen benötigt: {text}',
  'feed.needClosed': 'Frage mit ihrer Phase geschlossen, keine Antwort vermerkt: {text}',
  'feed.needAnswered': 'Frage als beantwortet markiert: {text}',
  'feed.needAnsweredByUser': 'Antwort auf die Frage vermerkt: {text} — Sie haben entschieden: {decision}',
  'feed.needAnsweredByAgent': 'Antwort auf die Frage vermerkt: {text} — der Agent entschied selbst: {decision}',
  'feed.decision': 'Entscheidung: {text}',
  'feed.decisionChanged': 'Entscheidung geändert: {text}',
  'feed.decisionDetailed': 'Entscheidung ergänzt: {text}',
  'feed.decisionUpheld': 'Entscheidung nach dem Review beibehalten: {text}',
  'feed.answer': 'Antwort: {text}',
  'feed.turn': 'Agent antwortete: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': 'nicht benötigt',
  'note.markedLater': 'später gemeldet',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'Die Karte konnte nicht gezeichnet werden: Fehler im Karten-Mod.',
  'error.hint': 'Geben Sie /map sync ein, damit der Agent die Karte neu aufbaut, oder melden Sie ihm den Fehler.',
  'error.stale': 'Die Karte wurde nicht aktualisiert: Fehler beim Zeichnen',
}
