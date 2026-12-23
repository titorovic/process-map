// Français. Les clés et leurs explications sont dans en.ts.
import type { Dict } from '../i18n'

export const fr: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': 'Avancement du travail',
  'tool.title': 'Carte d’avancement',
  'common.quoted': '«\u202f{text}\u202f»',
  'common.label': '{label}\u202f: ',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} min',
  'time.hourMin': '{h} h {m} min',
  'time.days': '{n} j',

  // ── Clock times ─────────────────────────────────────────────────────────────
  'clock.months': 'janv.,févr.,mars,avr.,mai,juin,juil.,août,sept.,oct.,nov.,déc.',
  'clock.date': '{d} {mon}',
  'clock.withDate': '{time}, {date}',
  'clock.range': '{start} – {end}',
  'clock.since': 'depuis {time}',
  'clock.until': 'jusqu’à {time}',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  'status.done': 'terminée',
  'status.run': 'en cours',
  'status.wait': 'vous attend',
  'status.missed': 'manquée',
  'status.skipped': 'sautée avec motif',
  'status.ahead': 'à venir',

  // ── Review loops ────────────────────────────────────────────────────────────
  'verdict.pass': 'accepté',
  'verdict.revise': 'à corriger',
  'cycle.spotCheck': 'Vérification ponctuelle',
  'cycle.round': 'Tour {n}',
  'cycle.last': '{what}\u00a0: {verdict}',
  'cycle.lastWithIssues': '{what}\u00a0: {verdict}, {issues}',
  'cycle.majorIssues': { one: '{n} problème majeur', other: '{n} problèmes majeurs' },
  'cycle.roundRunning': 'tour {n} en cours',
  'cycle.fixing': 'correction en cours',
  'cycle.notStarted': 'premier tour pas encore commencé',
  'cycle.roundsLeft': 'tours restants\u00a0: {left} sur {max}',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': 'manquée',
  'pill.offPlan': 'hors plan',
  'pill.return': 'rouverte',
  'pill.noMark': 'non marquée',
  'pill.overLimit': 'limite dépassée',
  'mark.waiting': 'attend depuis {time}',
  'mark.agentWorking': 'agent au travail · {time}',
  'mark.agentsWorking': { one: '{n} agent au travail · {time}', other: '{n} agents au travail · {time}' },
  'mark.waitingAgents': 'attend les agents\u00a0: {n} · {time}',
  'mark.noMarks': 'aucune mise à jour depuis {time}',
  'mark.running': 'en cours depuis {time}',
  'mark.optional': 'facultative',

  // ── Why a stage is flagged ──────────────────────────────────────────────────
  'state.missed': 'manquée\u00a0: jamais marquée, et l’étape suivante a commencé',
  'state.skipped': 'sautée\u00a0: {reason}',
  'state.dropped': 'retirée du plan\u00a0: {reason}',
  'state.noReason': 'aucun motif indiqué',
  'state.autoClosed': 'fermée sans être marquée par l’agent\u00a0: une autre étape a commencé',
  'state.return': 'retour à une étape déjà terminée',
  'state.offPlan': 'cette étape n’est pas dans le plan',
  'state.overLimit': 'plus de tours que le processus n’en autorise (au plus {max})',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'TOURS',
  'round.issues': { one: '{n} problème', other: '{n} problèmes' },
  'section.needs': 'ATTENDU DE VOUS',
  'section.answers': 'RÉPONSES À VOS QUESTIONS',
  'section.decisions': 'DÉCISIONS',
  'section.status': 'STATUT ET PROBLÈMES',
  'section.statusEarlier': 'précédentes · {n}',
  'section.agents': 'AGENTS · {n}',
  'section.agentsAtWork': 'AGENTS ACTIFS · {n}',
  'agent.working': 'au travail depuis {time}',
  'agent.failed': 'a échoué',
  'agent.doneIn': 'terminé en {time}',
  'decision.byYou': 'Votre choix',
  'decision.byAgent': 'Choix de l’agent',
  'decision.why': '— pourquoi\u00a0: {why}',
  'decision.rejected': 'écarté\u00a0: {rejected}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  'chevron.expand': 'déplier',
  'chevron.collapse': 'replier',
  'subs.doneLabel': 'Sous-étapes terminées\u00a0: {n}',
  'subs.done': { one: '{n} sous-étape terminée', other: '{n} sous-étapes terminées' },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': 'TERMINÉES',
  'section.now': 'MAINTENANT',
  'section.ahead': 'À VENIR',
  'fold.label': 'Étapes terminées',
  'fold.stagesDone': { one: '{n} étape terminée', other: '{n} étapes terminées' },
  'fold.collapse': 'Replier',
  'fold.alt': 'étapes terminées\u00a0: {n}',
  'ahead.more': { one: 'encore {n} étape à venir', other: 'encore {n} étapes à venir' },
  'ahead.collapseLabel': 'replier',
  'ahead.collapse': 'masquer les étapes suivantes',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'Tâche terminée',
  'head.agentElsewhere': 'L’agent est sur une autre tâche',
  'head.lastMarkHere': 'dernière mise à jour ici il y a {time}',
  'head.agentWorking': 'L’agent travaille',
  'head.lastMark': 'dernière mise à jour il y a {time}',
  'head.agentsWorking': { one: '{n} agent au travail', other: '{n} agents au travail' },
  'head.longest': 'le plus ancien depuis {time}',
  'head.agentWaits': 'L’agent vous attend',
  'head.seeAbove': 'ce qu’il lui faut est listé plus haut, sous «\u202fAttendu de vous\u202f»',
  'head.agentStopped': 'L’agent s’est arrêté il y a {time}',
  'head.stageNotClosed': '{stage} n’est pas fermée — écrivez dans le chat pour que l’agent continue',
  'head.agentIdle': 'L’agent est inactif',
  'head.deviations': { one: '{n} écart', other: '{n} écarts' },
  'head.decisions': 'décisions\u00a0: {n}',
  'head.progress': '{done} sur {total} terminées',
  'head.next': 'Ensuite\u00a0: {text}',
  'head.goal': 'Objectif\u00a0:',
  'head.result': 'Résultat\u00a0:',
  'head.allDecisions': 'TOUTES LES DÉCISIONS DE LA TÂCHE · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'L’agent est maintenant sur {task}',
  'needs.title': 'Attendu de vous · {n}',
  'need.form': 'répondez à la question du formulaire\u00a0: {text}',
  'need.stageWaits': 'l’étape vous attend',
  'need.permission': 'une action attend votre autorisation dans le chat',
  'need.wroteSince': {
    one: 'vous avez écrit une fois depuis la demande · mises à jour de l’agent\u00a0: {marks}',
    other: 'vous avez écrit {n} fois depuis la demande · mises à jour de l’agent\u00a0: {marks}',
  },
  'halt.title': 'L’agent s’est arrêté avec une étape ouverte',
  'halt.text': '{stage} · aucune mise à jour depuis {time}. Écrivez dans le chat pour que l’agent continue ou ferme l’étape.',
  'top.nothingNeeded': 'Rien n’est attendu de vous pour l’instant',
  'away.title': 'Pendant votre absence · {time}',
  'away.read': 'marquer comme lu',
  'away.more': 'et {n} de plus — dans le journal des événements ci-dessous',
  'empty.text': 'Pas encore de carte\u00a0: l’agent en dessine une lui-même quand il prend en charge une tâche par étapes.',
  'empty.button': 'Demander à l’agent de tenir une carte',
  'feed.title': 'Journal des événements · {n}',
  'feed.ago': 'il y a {time} · {text}',
  'others.title': 'Autres tâches de ce chat · {n}',
  'others.agentHere': 'agent ici',
  'others.archive': 'Également archivées\u00a0: {n}. La carte d’une telle tâche revient quand l’agent la reprend.',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Légende',
  'legend.missed': 'manquée ou hors plan',
  'legend.cycle': 'cycle de revue\u00a0: le chiffre dans un cercle compte les problèmes majeurs, un losange est une vérification ponctuelle, un cercle pointillé est un tour en cours',
  'legend.new': 'modifié pendant votre absence',
  'legend.footDesktop': 'Tout sur la carte vient de ce que l’agent a marqué · survolez une étape et appuyez sur «\u202f?\u202f» pour poser une question',
  'legend.footTerminal': 'Tout sur la carte vient de ce que l’agent a marqué · ? explique une ligne',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': 'Expliquer',
  'ask.pending': 'explication en cours…',
  'ask.placeholder': 'Qu’est-ce qui n’est pas clair\u202f?',
  'ask.submit': 'Envoyer',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': 'Attendu de vous\u00a0: {text}',
  'band.needsMore': 'Attendu de vous\u00a0: {text} et {n} de plus',
  'band.open': 'Carte',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'Pas encore de carte',
  'widget.agentStopped': 'agent arrêté\u00a0: {stage} non fermée',
  'widget.agentWorking': 'agent au travail\u00a0: {name}',
  'widget.agentWaiting': 'agent en attente',
  'widget.needs': 'attendu de vous\u00a0: {n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  'form.question': 'question',
  'form.questions': { one: '{headers} ({n} question)', other: '{headers} ({n} questions)' },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description': 'Ouvrir la carte d’avancement\u202f; /map sync\u00a0: l’agent construit ou révise la carte (étapes, statuts, décisions)',
  'command.syncReply': 'Carte ouverte\u202f; l’agent a été invité à la construire ou à la réviser.',
  'command.openReply': 'Carte d’avancement ouverte.',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    'Compare la carte d’avancement avec le travail. Si nous travaillons sur une tâche par étapes et que la carte ne l’a pas, fais un plan\u00a0: progress op="plan" avec le fichier d’état de la tâche\u202f; si un progress.json se trouve à côté de ce fichier, prends-y l’id de la tâche, et tout l’historique revient. S’il y a une carte, révise-la dans son ensemble\u00a0: les étapes elles-mêmes sont-elles justes (retire celles en trop avec drop et un motif, ajoute celles qui manquent, renomme les imprécises par un nouvel appel op="plan" avec from\u202f; marque parallel une étape dont les sous-étapes se déroulent en même temps), ainsi que leurs statuts, décisions et attentes. S’il n’y a pas de tâche par étapes en ce moment, dis-le en une ligne.',
  'prompt.explain':
    'Explique la ligne {row} de la carte. Réponds dans le panneau en une ou deux lignes simples\u00a0: progress op="explain", row="{key}"\u202f; plus en détail dans le chat.',
  'prompt.explainQuestion':
    'Explique la ligne {row} de la carte\u00a0: {question}. Réponds dans le panneau en une ou deux lignes simples\u00a0: progress op="explain", row="{key}"\u202f; plus en détail dans le chat.',

  // ── Event log entries ───────────────────────────────────────────────────────
  'feed.missed': '{stage} manquée\u00a0: jamais marquée',
  'feed.return': 'retour à {stage}',
  'feed.autoClosed': '{stage} fermée sans être marquée\u00a0: {next} a commencé',
  'feed.skippedNoReason': '{stage} sautée sans motif',
  'feed.done': '{stage} terminée',
  'feed.waiting': '{stage} vous attend',
  'feed.dropped': '{stage} retirée du plan\u00a0: {reason}',
  'feed.offPlan': '{stage} — hors plan',
  'feed.roundEnd': '{stage}\u00a0: {what} → {verdict}',
  'feed.roundEndIssues': '{stage}\u00a0: {what} → {verdict}, problèmes\u00a0: {n}',
  'feed.spotCheck': 'vérification ponctuelle',
  'feed.round': 'tour {n}',
  'feed.need': 'attendu de vous\u00a0: {text}',
  'feed.decision': 'décision\u00a0: {text}',
  'feed.answer': 'réponse\u00a0: {text}',
  'feed.agentFailed': 'échec d’un agent\u00a0: {label}',
  'feed.turn': 'réponse de l’agent\u00a0: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': 'pas nécessaire',
  'note.skippedNoReason': 'sautée sans motif',
  'note.markedLater': 'marquée plus tard',
  'note.agentEndUnknown': 'fin du travail non signalée',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'Impossible d’afficher la carte\u00a0: erreur dans le mod de la carte.',
  'error.hint': 'Tapez /map sync pour que l’agent reconstruise la carte, ou signalez-lui l’erreur.',
}
