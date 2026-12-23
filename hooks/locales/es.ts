// Español. Las claves y sus explicaciones están en en.ts.
import type { Dict } from '../i18n'

export const es: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': 'Progreso del trabajo',
  'tool.title': 'Mapa de progreso',
  'common.quoted': '«{text}»',
  'common.label': '{label}: ',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} min',
  'time.hourMin': '{h} h {m} min',
  'time.days': '{n} d',

  // ── Clock times ─────────────────────────────────────────────────────────────
  'clock.months': 'ene,feb,mar,abr,may,jun,jul,ago,sept,oct,nov,dic',
  'clock.date': '{d} {mon}',
  'clock.withDate': '{time}, {date}',
  'clock.range': '{start} – {end}',
  'clock.since': 'desde {time}',
  'clock.until': 'hasta {time}',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  'status.done': 'completada',
  'status.run': 'en curso',
  'status.wait': 'te espera',
  'status.missed': 'omitida',
  'status.skipped': 'omitida con motivo',
  'status.ahead': 'más adelante',

  // ── Review loops ────────────────────────────────────────────────────────────
  'verdict.pass': 'aprobado',
  'verdict.revise': 'requiere cambios',
  'cycle.spotCheck': 'Comprobación puntual',
  'cycle.round': 'Ronda {n}',
  'cycle.last': '{what}: {verdict}',
  'cycle.lastWithIssues': '{what}: {verdict}, {issues}',
  'cycle.majorIssues': { one: '{n} problema importante', other: '{n} problemas importantes' },
  'cycle.roundRunning': 'ronda {n} en curso',
  'cycle.fixing': 'corrigiendo ahora',
  'cycle.notStarted': 'primera ronda aún sin empezar',
  'cycle.roundsLeft': 'rondas restantes: {left} de {max}',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': 'omitida',
  'pill.offPlan': 'fuera del plan',
  'pill.return': 'reabierta',
  'pill.noMark': 'sin marcar',
  'pill.overLimit': 'límite superado',
  'mark.waiting': 'lleva {time} esperando',
  'mark.agentWorking': 'agente trabajando · {time}',
  'mark.agentsWorking': { one: '{n} agente trabajando · {time}', other: '{n} agentes trabajando · {time}' },
  'mark.waitingAgents': 'esperando agentes: {n} · {time}',
  'mark.noMarks': 'sin actualizar desde hace {time}',
  'mark.running': 'lleva {time} en curso',
  'mark.optional': 'opcional',

  // ── Why a stage is flagged ──────────────────────────────────────────────────
  'state.missed': 'omitida: nunca se marcó y empezó la etapa siguiente',
  'state.skipped': 'omitida: {reason}',
  'state.dropped': 'eliminada del plan: {reason}',
  'state.noReason': 'sin motivo indicado',
  'state.autoClosed': 'cerrada sin que el agente la marcara: empezó otra etapa',
  'state.return': 'vuelta a una etapa ya completada',
  'state.offPlan': 'esta etapa no está en el plan',
  'state.overLimit': 'más rondas de las que permite el proceso (máximo {max})',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'RONDAS',
  'round.issues': { one: '{n} problema', other: '{n} problemas' },
  'section.needs': 'PENDIENTE DE TI',
  'section.answers': 'RESPUESTAS A TUS PREGUNTAS',
  'section.decisions': 'DECISIONES',
  'section.status': 'ESTADO Y PROBLEMAS',
  'section.statusEarlier': 'anteriores · {n}',
  'section.agents': 'AGENTES · {n}',
  'section.agentsAtWork': 'AGENTES ACTIVOS · {n}',
  'agent.working': 'lleva {time} trabajando',
  'agent.failed': 'falló',
  'agent.doneIn': 'terminó en {time}',
  'decision.byYou': 'Tu decisión',
  'decision.byAgent': 'Decisión del agente',
  'decision.why': '— por qué: {why}',
  'decision.rejected': 'descartado: {rejected}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  'chevron.expand': 'expandir',
  'chevron.collapse': 'contraer',
  'subs.doneLabel': 'Subetapas completadas: {n}',
  'subs.done': { one: '{n} subetapa completada', other: '{n} subetapas completadas' },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': 'COMPLETADAS',
  'section.now': 'AHORA',
  'section.ahead': 'MÁS ADELANTE',
  'fold.label': 'Etapas completadas',
  'fold.stagesDone': { one: '{n} etapa completada', other: '{n} etapas completadas' },
  'fold.collapse': 'Contraer',
  'fold.alt': 'etapas completadas: {n}',
  'ahead.more': { one: 'queda {n} etapa más', other: 'quedan {n} etapas más' },
  'ahead.collapseLabel': 'contraer',
  'ahead.collapse': 'ocultar las etapas siguientes',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'Tarea completada',
  'head.agentElsewhere': 'El agente está en otra tarea',
  'head.lastMarkHere': 'última actualización aquí hace {time}',
  'head.agentWorking': 'El agente está trabajando',
  'head.lastMark': 'última actualización hace {time}',
  'head.agentsWorking': { one: '{n} agente trabajando', other: '{n} agentes trabajando' },
  'head.longest': 'el que más lleva, {time}',
  'head.agentWaits': 'El agente te espera',
  'head.seeAbove': 'lo que necesita está arriba, en «Pendiente de ti»',
  'head.agentStopped': 'El agente se detuvo hace {time}',
  'head.stageNotClosed': '{stage} no está cerrada — escribe en el chat para que el agente siga',
  'head.agentIdle': 'El agente está inactivo',
  'head.deviations': { one: '{n} desviación', other: '{n} desviaciones' },
  'head.decisions': 'decisiones: {n}',
  'head.progress': '{done} de {total} completadas',
  'head.next': 'Siguiente: {text}',
  'head.goal': 'Objetivo:',
  'head.result': 'Resultado:',
  'head.allDecisions': 'TODAS LAS DECISIONES DE LA TAREA · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'Ahora el agente está en {task}',
  'needs.title': 'Pendiente de ti · {n}',
  'need.form': 'responde la pregunta del formulario: {text}',
  'need.stageWaits': 'la etapa te espera',
  'need.permission': 'una acción necesita tu permiso en el chat',
  'need.wroteSince': {
    one: 'has escrito una vez desde la solicitud · actualizaciones del agente: {marks}',
    other: 'has escrito {n} veces desde la solicitud · actualizaciones del agente: {marks}',
  },
  'halt.title': 'El agente se detuvo con una etapa abierta',
  'halt.text': '{stage} · sin actualizar desde hace {time}. Escribe en el chat para que el agente siga o cierre la etapa.',
  'top.nothingNeeded': 'Por ahora no hay nada pendiente de ti',
  'away.title': 'Mientras no estabas · {time}',
  'away.read': 'marcar como leído',
  'away.more': 'y {n} más — en el registro de eventos de abajo',
  'empty.text': 'Aún no hay mapa: el agente lo dibuja solo cuando asume una tarea con etapas.',
  'empty.button': 'Pedir al agente que lleve un mapa',
  'feed.title': 'Registro de eventos · {n}',
  'feed.ago': 'hace {time} · {text}',
  'others.title': 'Otras tareas de este chat · {n}',
  'others.agentHere': 'agente aquí',
  'others.archive': 'También archivadas: {n}. El mapa de una tarea así vuelve cuando el agente la retoma.',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Leyenda',
  'legend.missed': 'omitida o fuera del plan',
  'legend.cycle': 'ciclo de revisión: el número en un círculo cuenta los problemas importantes, un rombo es una comprobación puntual, un círculo discontinuo es una ronda en curso',
  'legend.new': 'cambió mientras no estabas',
  'legend.footDesktop': 'Todo el mapa sale de lo que marca el agente · pasa el cursor por una tarjeta y pulsa «?» para preguntar',
  'legend.footTerminal': 'Todo el mapa sale de lo que marca el agente · ? explica una fila',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': 'Explicar',
  'ask.pending': 'explicando…',
  'ask.placeholder': '¿Qué no está claro?',
  'ask.submit': 'Enviar',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': 'Pendiente de ti: {text}',
  'band.needsMore': 'Pendiente de ti: {text} y {n} más',
  'band.open': 'Mapa',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'Aún no hay mapa',
  'widget.agentStopped': 'agente detenido: {stage} sin cerrar',
  'widget.agentWorking': 'agente trabajando: {name}',
  'widget.agentWaiting': 'agente esperando',
  'widget.needs': 'pendiente de ti: {n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  'form.question': 'pregunta',
  'form.questions': { one: '{headers} ({n} pregunta)', other: '{headers} ({n} preguntas)' },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description': 'Abrir el mapa de progreso; /map sync: el agente crea o revisa el mapa (etapas, estados, decisiones)',
  'command.syncReply': 'Mapa abierto; se pidió al agente que lo cree o lo revise.',
  'command.openReply': 'Mapa de progreso abierto.',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    'Compara el mapa de progreso con el trabajo. Si estamos trabajando en una tarea con etapas y el mapa no la tiene, haz un plan: progress op="plan" con el archivo de estado de la tarea; si junto a ese archivo hay un progress.json, toma de ahí el id de la tarea y volverá todo el historial. Si hay mapa, revísalo en conjunto: si las etapas en sí son correctas (quita las que sobran con drop y un motivo, añade las que faltan, renombra las imprecisas con un nuevo op="plan" y from; marca con parallel una etapa cuyas subetapas transcurren a la vez), así como sus estados, decisiones y esperas. Si ahora no hay ninguna tarea con etapas, dilo en una línea.',
  'prompt.explain':
    'Explica la fila {row} del mapa. Responde en el panel en una o dos líneas sencillas: progress op="explain", row="{key}"; con más detalle en el chat.',
  'prompt.explainQuestion':
    'Explica la fila {row} del mapa: {question}. Responde en el panel en una o dos líneas sencillas: progress op="explain", row="{key}"; con más detalle en el chat.',

  // ── Event log entries ───────────────────────────────────────────────────────
  'feed.missed': '{stage} omitida: nunca se marcó',
  'feed.return': 'vuelta a {stage}',
  'feed.autoClosed': '{stage} cerrada sin marcar: empezó {next}',
  'feed.skippedNoReason': '{stage} omitida sin motivo',
  'feed.done': '{stage} completada',
  'feed.waiting': '{stage} te espera',
  'feed.dropped': '{stage} eliminada del plan: {reason}',
  'feed.offPlan': '{stage} — fuera del plan',
  'feed.roundEnd': '{stage}: {what} → {verdict}',
  'feed.roundEndIssues': '{stage}: {what} → {verdict}, problemas: {n}',
  'feed.spotCheck': 'comprobación puntual',
  'feed.round': 'ronda {n}',
  'feed.need': 'pendiente de ti: {text}',
  'feed.decision': 'decisión: {text}',
  'feed.answer': 'respuesta: {text}',
  'feed.agentFailed': 'falló un agente: {label}',
  'feed.turn': 'el agente respondió: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': 'no hizo falta',
  'note.skippedNoReason': 'omitida sin motivo',
  'note.markedLater': 'marcada después',
  'note.agentEndUnknown': 'fin del trabajo sin marcar',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'No se pudo dibujar el mapa: error en el mod del mapa.',
  'error.hint': 'Escribe /map sync para que el agente rehaga el mapa, o cuéntale el error.',
}
