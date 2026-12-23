// Korean (한국어). The keys and notes on them are in en.ts.
import type { Dict } from '../i18n'

export const ko: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': '작업 진행 상황',
  'tool.title': '진행 맵',
  'common.quoted': '‘{text}’',
  'common.label': '{label}: ',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n}분',
  'time.hourMin': '{h}시간 {m}분',
  'time.days': '{n}일',

  // ── Clock times on a stage's card ───────────────────────────────────────────
  'clock.months': '1월,2월,3월,4월,5월,6월,7월,8월,9월,10월,11월,12월',
  'clock.date': '{m}월 {d}일',
  'clock.withDate': '{date} {time}',
  'clock.range': '{start} ~ {end}',
  'clock.since': '{time}부터',
  'clock.until': '{time}까지',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  'status.done': '완료',
  'status.run': '진행 중',
  'status.wait': '확인 대기',
  'status.missed': '누락',
  'status.skipped': '사유가 있어 건너뜀',
  'status.ahead': '예정',

  // ── Review loops ────────────────────────────────────────────────────────────
  'verdict.pass': '통과',
  'verdict.revise': '수정 필요',
  'cycle.spotCheck': '간단 점검',
  'cycle.round': '라운드 {n}',
  'cycle.last': '{what}: {verdict}',
  'cycle.lastWithIssues': '{what}: {verdict}, {issues}',
  'cycle.majorIssues': { other: '주요 지적 {n}건' },
  'cycle.roundRunning': '라운드 {n} 진행 중',
  'cycle.fixing': '수정 중',
  'cycle.notStarted': '첫 라운드 시작 전',
  'cycle.roundsLeft': '남은 라운드: {left}/{max}',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': '누락',
  'pill.offPlan': '계획 외',
  'pill.return': '다시 열림',
  'pill.noMark': '기록 없음',
  'pill.overLimit': '한도 초과',
  'mark.waiting': '{time}째 대기 중',
  'mark.agentWorking': '에이전트 작업 중 · {time}',
  'mark.agentsWorking': { other: '에이전트 {n}개 작업 중 · {time}' },
  'mark.waitingAgents': '에이전트 대기: {n} · {time}',
  'mark.noMarks': '{time}째 기록 없음',
  'mark.running': '{time}째 진행 중',
  'mark.optional': '선택 사항',

  // ── Why a stage is flagged (inside its card) ───────────────────────────────
  'state.missed': '누락: 기록 없이 다음 단계가 시작됨',
  'state.skipped': '건너뜀: {reason}',
  'state.dropped': '계획에서 제외: {reason}',
  'state.noReason': '사유 없음',
  'state.autoClosed': '에이전트 기록 없이 종료됨: 다른 단계가 시작됨',
  'state.return': '이미 완료한 단계로 돌아옴',
  'state.offPlan': '계획에 없는 단계',
  'state.overLimit': '프로세스 허용치보다 라운드가 많음(최대 {max})',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': '라운드',
  'round.issues': { other: '지적 {n}건' },
  'section.needs': '확인 필요',
  'section.answers': '질문에 대한 답변',
  'section.decisions': '결정 사항',
  'section.status': '상태 및 문제',
  'section.statusEarlier': '이전 · {n}',
  'section.agents': '에이전트 · {n}',
  'section.agentsAtWork': '작업 중인 에이전트 · {n}',
  'agent.working': '{time}째 작업 중',
  'agent.failed': '실패',
  'agent.doneIn': '{time} 만에 완료',
  'decision.byYou': '내 결정',
  'decision.byAgent': '에이전트 결정',
  'decision.why': '— 이유: {why}',
  'decision.rejected': '기각한 안: {rejected}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  'chevron.expand': '펼치기',
  'chevron.collapse': '접기',
  'subs.doneLabel': '완료된 하위 단계: {n}',
  'subs.done': { other: '하위 단계 {n}개 완료' },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': '완료',
  'section.now': '현재',
  'section.ahead': '예정',
  'fold.label': '완료된 단계',
  'fold.stagesDone': { other: '단계 {n}개 완료' },
  'fold.collapse': '접기',
  'fold.alt': '완료된 단계: {n}',
  'ahead.more': { other: '이후 단계 {n}개 더' },
  'ahead.collapseLabel': '접기',
  'ahead.collapse': '이후 단계 숨기기',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': '작업 완료',
  'head.agentElsewhere': '에이전트가 다른 작업 중',
  'head.lastMarkHere': '여기 마지막 기록: {time} 전',
  'head.agentWorking': '에이전트 작업 중',
  'head.lastMark': '마지막 기록: {time} 전',
  'head.agentsWorking': { other: '에이전트 {n}개 작업 중' },
  'head.longest': '최장 {time}',
  'head.agentWaits': '에이전트가 확인을 기다리는 중',
  'head.seeAbove': '필요한 내용은 위의 ‘확인 필요’에 있습니다',
  'head.agentStopped': '에이전트가 {time} 전에 멈춤',
  'head.stageNotClosed': '{stage} 단계가 닫히지 않았습니다. 에이전트가 계속하도록 채팅에 입력하세요',
  'head.agentIdle': '에이전트 유휴 상태',
  'head.deviations': { other: '이탈 {n}건' },
  'head.decisions': '결정: {n}',
  'head.progress': '{done}/{total} 완료',
  'head.next': '다음: {text}',
  'head.goal': '목표:',
  'head.result': '결과:',
  'head.allDecisions': '작업의 모든 결정 · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': '에이전트가 지금 {task} 작업 중',
  'needs.title': '확인 필요 · {n}',
  'need.form': '양식의 질문에 답하세요: {text}',
  'need.stageWaits': '이 단계가 확인을 기다리는 중',
  'need.permission': '채팅에서 작업을 허용해야 합니다',
  'need.wroteSince': { other: '요청 후 보낸 메시지 {n}개 · 에이전트 기록: {marks}' },
  'halt.title': '에이전트가 단계를 닫지 않고 멈춤',
  'halt.text': '{stage} 단계 · {time}째 기록 없음. 에이전트가 계속하거나 단계를 닫도록 채팅에 입력하세요.',
  'top.nothingNeeded': '지금은 확인할 항목이 없습니다',
  'away.title': '자리를 비운 동안 · {time}',
  'away.read': '읽음으로 표시',
  'away.more': '외 {n}건은 아래 이벤트 로그에',
  'empty.text': '아직 맵이 없습니다. 단계가 있는 작업을 시작하면 에이전트가 직접 그립니다.',
  'empty.button': '에이전트에게 맵 작성 요청',
  'feed.title': '이벤트 로그 · {n}',
  'feed.ago': '{time} 전 · {text}',
  'others.title': '이 채팅의 다른 작업 · {n}',
  'others.agentHere': '에이전트 진행 중',
  'others.archive': '보관된 작업 {n}건이 더 있습니다. 에이전트가 다시 맡으면 해당 작업의 맵이 돌아옵니다.',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': '범례',
  'legend.missed': '누락 또는 계획 외',
  'legend.cycle': '검토 루프: 원 안의 숫자는 주요 지적 수, 마름모는 간단 점검, 점선 원은 진행 중인 라운드',
  'legend.new': '자리를 비운 동안 변경됨',
  'legend.footDesktop': '맵의 모든 내용은 에이전트의 기록에 기반합니다 · 카드에 마우스를 올리고 ‘?’를 누르면 질문할 수 있습니다',
  'legend.footTerminal': '맵의 모든 내용은 에이전트의 기록에 기반합니다 · ?로 행에 대해 질문',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': '설명',
  'ask.pending': '설명 중…',
  'ask.placeholder': '어떤 점이 궁금한가요?',
  'ask.submit': '보내기',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': '확인 필요: {text}',
  'band.needsMore': '확인 필요: {text} 외 {n}건',
  'band.open': '진행 맵',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': '맵 없음',
  'widget.agentStopped': '에이전트 멈춤: {stage} 단계가 닫히지 않음',
  'widget.agentWorking': '에이전트 작업 중: {name}',
  'widget.agentWaiting': '에이전트 대기 중',
  'widget.needs': '확인 필요: {n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  'form.question': '질문',
  'form.questions': { other: '{headers} (질문 {n}개)' },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description': '진행 맵을 엽니다. /map sync: 에이전트가 맵을 만들거나 검토합니다(단계, 상태, 결정)',
  'command.syncReply': '맵을 열고 에이전트에게 작성 또는 검토를 요청했습니다.',
  'command.openReply': '진행 맵을 열었습니다.',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    '진행 맵을 실제 작업과 대조해 주세요. 단계가 있는 작업을 진행 중인데 맵에 없다면 계획을 세워 주세요: 작업의 상태 파일로 progress op="plan". 그 파일 옆에 progress.json이 있으면 거기서 작업 ID를 가져오세요. 그러면 전체 기록이 돌아옵니다. 맵이 있다면 전체를 검토해 주세요: 단계 자체가 맞는지(불필요한 단계는 drop으로 사유와 함께 삭제하고, 빠진 단계는 추가하고, 부정확한 단계는 from을 넣은 새 op="plan"으로 이름을 바꾸세요. 하위 단계가 동시에 진행되는 단계는 parallel로 표시하세요), 그리고 상태, 결정, 대기가 맞는지 확인해 주세요. 지금 단계가 있는 작업이 없다면 한 줄로 그렇게 알려 주세요.',
  'prompt.explain':
    '맵의 {row} 행을 설명해 주세요. 패널에는 쉬운 말로 한두 줄로 답하세요: progress op="explain", row="{key}". 채팅에서는 더 자세히 답하세요.',
  'prompt.explainQuestion':
    '맵의 {row} 행을 설명해 주세요: {question}. 패널에는 쉬운 말로 한두 줄로 답하세요: progress op="explain", row="{key}". 채팅에서는 더 자세히 답하세요.',

  // ── Event log entries (kept with the task, in the language of the moment) ───
  'feed.missed': '{stage} 단계 누락: 기록 없음',
  'feed.return': '{stage} 단계로 돌아감',
  'feed.autoClosed': '{stage} 단계가 기록 없이 종료됨: {next} 단계 시작',
  'feed.skippedNoReason': '{stage} 단계를 사유 없이 건너뜀',
  'feed.done': '{stage} 단계 완료',
  'feed.waiting': '{stage} 단계가 확인 대기 중',
  'feed.dropped': '{stage} 단계를 계획에서 제외: {reason}',
  'feed.offPlan': '{stage} 단계 — 계획 외',
  'feed.roundEnd': '{stage}: {what} → {verdict}',
  'feed.roundEndIssues': '{stage}: {what} → {verdict}, 지적: {n}',
  'feed.spotCheck': '간단 점검',
  'feed.round': '라운드 {n}',
  'feed.need': '확인 필요: {text}',
  'feed.decision': '결정: {text}',
  'feed.answer': '답변: {text}',
  'feed.agentFailed': '에이전트 실패: {label}',
  'feed.turn': '에이전트 답변: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': '필요 없음',
  'note.skippedNoReason': '사유 없이 건너뜀',
  'note.markedLater': '나중에 기록됨',
  'note.agentEndUnknown': '작업 종료 기록 없음',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': '맵을 그릴 수 없습니다: 맵 mod에서 오류가 발생했습니다.',
  'error.hint': '/map sync를 입력해 에이전트가 맵을 다시 만들게 하거나, 에이전트에게 오류를 알려 주세요.',
}
