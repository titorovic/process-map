// Português (Brasil). As chaves e suas explicações estão em en.ts.
import type { Dict } from '../i18n'

export const pt: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': 'Progresso do trabalho',
  'tool.title': 'Mapa de progresso',
  'common.quoted': '“{text}”',
  'common.label': '{label}: ',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} min',
  'time.hourMin': '{h} h {m} min',
  'time.days': '{n} d',

  // ── Clock times ─────────────────────────────────────────────────────────────
  'clock.months': 'jan,fev,mar,abr,mai,jun,jul,ago,set,out,nov,dez',
  'clock.date': '{dd}/{mm}',
  'clock.withDate': '{time}, {date}',
  'clock.range': '{start} – {end}',
  'clock.since': 'desde {time}',
  'clock.until': 'até {time}',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  'status.done': 'concluída',
  'status.run': 'em andamento',
  'status.wait': 'aguardando você',
  'status.missed': 'pulada',
  'status.skipped': 'pulada com motivo',
  'status.ahead': 'a seguir',

  // ── Review loops ────────────────────────────────────────────────────────────
  'verdict.pass': 'aprovado',
  'verdict.revise': 'precisa de ajustes',
  'cycle.spotCheck': 'Verificação pontual',
  'cycle.round': 'Rodada {n}',
  'cycle.last': '{what}: {verdict}',
  'cycle.lastWithIssues': '{what}: {verdict}, {issues}',
  'cycle.majorIssues': { one: '{n} problema importante', other: '{n} problemas importantes' },
  'cycle.roundRunning': 'rodada {n} em andamento',
  'cycle.fixing': 'corrigindo agora',
  'cycle.notStarted': 'primeira rodada ainda não começou',
  'cycle.roundsLeft': 'rodadas restantes: {left} de {max}',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': 'pulada',
  'pill.offPlan': 'fora do plano',
  'pill.return': 'reaberta',
  'pill.noMark': 'não marcada',
  'pill.overLimit': 'acima do limite',
  'mark.waiting': 'aguardando há {time}',
  'mark.agentWorking': 'agente trabalhando · {time}',
  'mark.agentsWorking': { one: '{n} agente trabalhando · {time}', other: '{n} agentes trabalhando · {time}' },
  'mark.waitingAgents': 'aguardando agentes: {n} · {time}',
  'mark.noMarks': 'sem atualizações há {time}',
  'mark.running': 'em andamento há {time}',
  'mark.optional': 'opcional',

  // ── Why a stage is flagged ──────────────────────────────────────────────────
  'state.missed': 'pulada: nunca foi marcada, e a etapa seguinte começou',
  'state.skipped': 'pulada: {reason}',
  'state.dropped': 'removida do plano: {reason}',
  'state.noReason': 'nenhum motivo informado',
  'state.autoClosed': 'fechada sem ser marcada pelo agente: outra etapa começou',
  'state.return': 'volta a uma etapa já concluída',
  'state.offPlan': 'esta etapa não está no plano',
  'state.overLimit': 'mais rodadas do que o processo permite (no máximo {max})',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'RODADAS',
  'round.issues': { one: '{n} problema', other: '{n} problemas' },
  'section.needs': 'PRECISA DE VOCÊ',
  'section.answers': 'RESPOSTAS ÀS SUAS PERGUNTAS',
  'section.decisions': 'DECISÕES',
  'section.status': 'STATUS E PROBLEMAS',
  'section.statusEarlier': 'anteriores · {n}',
  'section.agents': 'AGENTES · {n}',
  'section.agentsAtWork': 'AGENTES ATIVOS · {n}',
  'agent.working': 'trabalhando há {time}',
  'agent.failed': 'falhou',
  'agent.doneIn': 'concluiu em {time}',
  'decision.byYou': 'Sua decisão',
  'decision.byAgent': 'Decisão do agente',
  'decision.why': '— por quê: {why}',
  'decision.rejected': 'descartado: {rejected}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  'chevron.expand': 'expandir',
  'chevron.collapse': 'recolher',
  'subs.doneLabel': 'Subetapas concluídas: {n}',
  'subs.done': { one: '{n} subetapa concluída', other: '{n} subetapas concluídas' },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': 'CONCLUÍDAS',
  'section.now': 'AGORA',
  'section.ahead': 'A SEGUIR',
  'fold.label': 'Etapas concluídas',
  'fold.stagesDone': { one: '{n} etapa concluída', other: '{n} etapas concluídas' },
  'fold.collapse': 'Recolher',
  'fold.alt': 'etapas concluídas: {n}',
  'ahead.more': { one: 'mais {n} etapa a seguir', other: 'mais {n} etapas a seguir' },
  'ahead.collapseLabel': 'recolher',
  'ahead.collapse': 'ocultar as próximas etapas',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'Tarefa concluída',
  'head.agentElsewhere': 'O agente está em outra tarefa',
  'head.lastMarkHere': 'última atualização aqui há {time}',
  'head.agentWorking': 'O agente está trabalhando',
  'head.lastMark': 'última atualização há {time}',
  'head.agentsWorking': { one: '{n} agente trabalhando', other: '{n} agentes trabalhando' },
  'head.longest': 'o mais antigo há {time}',
  'head.agentWaits': 'O agente está aguardando você',
  'head.seeAbove': 'o que ele precisa está acima, em “Precisa de você”',
  'head.agentStopped': 'O agente parou há {time}',
  'head.stageNotClosed': '{stage} não foi fechada — escreva no chat para o agente continuar',
  'head.agentIdle': 'O agente está inativo',
  'head.deviations': { one: '{n} desvio', other: '{n} desvios' },
  'head.decisions': 'decisões: {n}',
  'head.progress': '{done} de {total} concluídas',
  'head.next': 'A seguir: {text}',
  'head.goal': 'Objetivo:',
  'head.result': 'Resultado:',
  'head.allDecisions': 'TODAS AS DECISÕES DA TAREFA · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'O agente agora está em {task}',
  'needs.title': 'Precisa de você · {n}',
  'need.form': 'responda à pergunta no formulário: {text}',
  'need.stageWaits': 'a etapa está aguardando você',
  'need.permission': 'uma ação precisa da sua permissão no chat',
  'need.wroteSince': {
    one: 'você escreveu uma vez desde o pedido · atualizações do agente: {marks}',
    other: 'você escreveu {n} vezes desde o pedido · atualizações do agente: {marks}',
  },
  'halt.title': 'O agente parou com uma etapa aberta',
  'halt.text': '{stage} · sem atualizações há {time}. Escreva no chat para o agente continuar ou fechar a etapa.',
  'top.nothingNeeded': 'Nada a fazer da sua parte agora',
  'away.title': 'Enquanto você esteve fora · {time}',
  'away.read': 'marcar como lido',
  'away.more': 'e mais {n} — no registro de eventos abaixo',
  'empty.text': 'Ainda não há mapa: o agente desenha um sozinho quando assume uma tarefa com etapas.',
  'empty.button': 'Pedir ao agente para manter um mapa',
  'feed.title': 'Registro de eventos · {n}',
  'feed.ago': 'há {time} · {text}',
  'others.title': 'Outras tarefas deste chat · {n}',
  'others.agentHere': 'agente aqui',
  'others.archive': 'Também arquivadas: {n}. O mapa de uma tarefa assim volta quando o agente a retoma.',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': 'Legenda',
  'legend.missed': 'pulada ou fora do plano',
  'legend.cycle': 'ciclo de revisão: o número no círculo conta os problemas importantes, um losango é uma verificação pontual, um círculo tracejado é uma rodada em andamento',
  'legend.new': 'mudou enquanto você esteve fora',
  'legend.footDesktop': 'Tudo no mapa vem do que o agente marcou · passe o mouse sobre um cartão e clique em “?” para perguntar',
  'legend.footTerminal': 'Tudo no mapa vem do que o agente marcou · ? explica uma linha',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': 'Explicar',
  'ask.pending': 'explicando…',
  'ask.placeholder': 'O que não ficou claro?',
  'ask.submit': 'Enviar',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': 'Precisa de você: {text}',
  'band.needsMore': 'Precisa de você: {text} e mais {n}',
  'band.open': 'Mapa',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'Ainda sem mapa',
  'widget.agentStopped': 'agente parado: {stage} não fechada',
  'widget.agentWorking': 'agente trabalhando: {name}',
  'widget.agentWaiting': 'agente aguardando',
  'widget.needs': 'precisa de você: {n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  'form.question': 'pergunta',
  'form.questions': { one: '{headers} ({n} pergunta)', other: '{headers} ({n} perguntas)' },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description': 'Abrir o mapa de progresso; /map sync: o agente monta ou revisa o mapa (etapas, status, decisões)',
  'command.syncReply': 'Mapa aberto; pedido enviado ao agente para montá-lo ou revisá-lo.',
  'command.openReply': 'Mapa de progresso aberto.',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    'Compare o mapa de progresso com o trabalho. Se estamos trabalhando numa tarefa com etapas e o mapa não a tem, faça um plano: progress op="plan" com o arquivo de estado da tarefa; se houver um progress.json ao lado desse arquivo, pegue dali o id da tarefa, e todo o histórico volta. Se houver mapa, revise-o por inteiro: se as próprias etapas estão certas (remova as que sobram com drop e um motivo, adicione as que faltam, renomeie as imprecisas com um novo op="plan" e from; marque como parallel uma etapa cujas subetapas acontecem ao mesmo tempo), assim como os status, as decisões e as esperas delas. Se agora não houver tarefa com etapas, diga isso em uma linha.',
  'prompt.explain':
    'Explique a linha {row} do mapa. Responda no painel em uma ou duas linhas simples: progress op="explain", row="{key}"; com mais detalhes no chat.',
  'prompt.explainQuestion':
    'Explique a linha {row} do mapa: {question}. Responda no painel em uma ou duas linhas simples: progress op="explain", row="{key}"; com mais detalhes no chat.',

  // ── Event log entries ───────────────────────────────────────────────────────
  'feed.missed': '{stage} pulada: nunca foi marcada',
  'feed.return': 'de volta a {stage}',
  'feed.autoClosed': '{stage} fechada sem ser marcada: {next} começou',
  'feed.skippedNoReason': '{stage} pulada sem motivo',
  'feed.done': '{stage} concluída',
  'feed.waiting': '{stage} está aguardando você',
  'feed.dropped': '{stage} removida do plano: {reason}',
  'feed.offPlan': '{stage} — fora do plano',
  'feed.roundEnd': '{stage}: {what} → {verdict}',
  'feed.roundEndIssues': '{stage}: {what} → {verdict}, problemas: {n}',
  'feed.spotCheck': 'verificação pontual',
  'feed.round': 'rodada {n}',
  'feed.need': 'precisa de você: {text}',
  'feed.decision': 'decisão: {text}',
  'feed.answer': 'resposta: {text}',
  'feed.agentFailed': 'um agente falhou: {label}',
  'feed.turn': 'o agente respondeu: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': 'não foi necessária',
  'note.skippedNoReason': 'pulada sem motivo',
  'note.markedLater': 'marcada depois',
  'note.agentEndUnknown': 'fim do trabalho não marcado',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'Não foi possível desenhar o mapa: erro no mod do mapa.',
  'error.hint': 'Digite /map sync para o agente refazer o mapa, ou avise o agente sobre o erro.',
}
