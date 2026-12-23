// Simplified Chinese (简体中文). The keys and notes on them are in en.ts.
import type { Dict } from '../i18n'

export const zh: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': '工作进度',
  'tool.title': '进度图',
  'common.quoted': '“{text}”',
  'common.label': '{label}：',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n} 分钟',
  'time.hourMin': '{h} 小时 {m} 分钟',
  'time.days': '{n} 天',

  // ── Clock times on a stage's card ───────────────────────────────────────────
  'clock.months': '1月,2月,3月,4月,5月,6月,7月,8月,9月,10月,11月,12月',
  'clock.date': '{m}月{d}日',
  'clock.withDate': '{date} {time}',
  'clock.range': '{start} – {end}',
  'clock.since': '{time} 起',
  'clock.until': '至 {time}',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  'status.done': '已完成',
  'status.run': '进行中',
  'status.wait': '待你处理',
  'status.missed': '遗漏',
  'status.skipped': '因故跳过',
  'status.ahead': '待开始',

  // ── Review loops ────────────────────────────────────────────────────────────
  'verdict.pass': '通过',
  'verdict.revise': '需修改',
  'cycle.spotCheck': '抽查',
  'cycle.round': '第 {n} 轮',
  'cycle.last': '{what}：{verdict}',
  'cycle.lastWithIssues': '{what}：{verdict}，{issues}',
  'cycle.majorIssues': { other: '{n} 个重大问题' },
  'cycle.roundRunning': '第 {n} 轮进行中',
  'cycle.fixing': '正在修改',
  'cycle.notStarted': '第一轮尚未开始',
  'cycle.roundsLeft': '剩余轮次：{left}/{max}',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': '遗漏',
  'pill.offPlan': '计划外',
  'pill.return': '重新打开',
  'pill.noMark': '无记录',
  'pill.overLimit': '超出上限',
  'mark.waiting': '已等待 {time}',
  'mark.agentWorking': '代理工作中 · {time}',
  'mark.agentsWorking': { other: '{n} 个代理工作中 · {time}' },
  'mark.waitingAgents': '等待代理：{n} · {time}',
  'mark.noMarks': '已 {time}无记录',
  'mark.running': '已进行 {time}',
  'mark.optional': '可选',

  // ── Why a stage is flagged (inside its card) ───────────────────────────────
  'state.missed': '遗漏：未记录就开始了下一阶段',
  'state.skipped': '已跳过：{reason}',
  'state.dropped': '已从计划中移除：{reason}',
  'state.noReason': '未说明原因',
  'state.autoClosed': '代理未记录即结束：另一阶段已开始',
  'state.return': '返回了已完成的阶段',
  'state.offPlan': '此阶段不在计划中',
  'state.overLimit': '轮次超出流程允许的上限（最多 {max} 轮）',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': '轮次',
  'round.issues': { other: '{n} 个问题' },
  'section.needs': '待你处理',
  'section.answers': '问题解答',
  'section.decisions': '决定',
  'section.status': '状态与问题',
  'section.statusEarlier': '更早 · {n}',
  'section.agents': '代理 · {n}',
  'section.agentsAtWork': '工作中的代理 · {n}',
  'agent.working': '已工作 {time}',
  'agent.failed': '失败',
  'agent.doneIn': '已完成，用时 {time}',
  'decision.byYou': '你的决定',
  'decision.byAgent': '代理的决定',
  'decision.why': '— 原因：{why}',
  'decision.rejected': '未采用：{rejected}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  'chevron.expand': '展开',
  'chevron.collapse': '收起',
  'subs.doneLabel': '已完成的子阶段：{n}',
  'subs.done': { other: '{n} 个子阶段已完成' },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': '已完成',
  'section.now': '当前',
  'section.ahead': '后续',
  'fold.label': '已完成的阶段',
  'fold.stagesDone': { other: '{n} 个阶段已完成' },
  'fold.collapse': '收起',
  'fold.alt': '已完成阶段：{n}',
  'ahead.more': { other: '后面还有 {n} 个阶段' },
  'ahead.collapseLabel': '收起',
  'ahead.collapse': '隐藏后续阶段',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': '任务已完成',
  'head.agentElsewhere': '代理正在处理其他任务',
  'head.lastMarkHere': '此处最后记录于 {time}前',
  'head.agentWorking': '代理正在工作',
  'head.lastMark': '最后记录于 {time}前',
  'head.agentsWorking': { other: '{n} 个代理正在工作' },
  'head.longest': '最长 {time}',
  'head.agentWaits': '代理在等你处理',
  'head.seeAbove': '所需内容见上方“待你处理”',
  'head.agentStopped': '代理已于 {time}前停止',
  'head.stageNotClosed': '{stage}未结束——在聊天中留言，让代理继续',
  'head.agentIdle': '代理空闲',
  'head.deviations': { other: '{n} 处偏差' },
  'head.decisions': '决定：{n}',
  'head.progress': '已完成 {done}/{total}',
  'head.next': '下一步：{text}',
  'head.goal': '目标：',
  'head.result': '结果：',
  'head.allDecisions': '任务的全部决定 · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': '代理当前在处理{task}',
  'needs.title': '待你处理 · {n}',
  'need.form': '在表单中回答问题：{text}',
  'need.stageWaits': '此阶段在等你处理',
  'need.permission': '有操作需要你在聊天中批准',
  'need.wroteSince': { other: '请求后你发了 {n} 条消息 · 代理记录：{marks}' },
  'halt.title': '代理已停止，阶段未结束',
  'halt.text': '{stage} · 已 {time}无记录。在聊天中留言，让代理继续或结束此阶段。',
  'top.nothingNeeded': '目前无需你处理',
  'away.title': '你离开期间 · {time}',
  'away.read': '标为已读',
  'away.more': '另有 {n} 条，见下方事件日志',
  'empty.text': '暂无进度图：代理开始处理分阶段的任务时会自行绘制。',
  'empty.button': '让代理维护进度图',
  'feed.title': '事件日志 · {n}',
  'feed.ago': '{time}前 · {text}',
  'others.title': '此聊天中的其他任务 · {n}',
  'others.agentHere': '代理在此',
  'others.archive': '归档中还有 {n} 个。代理重新处理此类任务时，其进度图会恢复。',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': '图例',
  'legend.missed': '遗漏或计划外',
  'legend.cycle': '评审循环：圆圈中的数字是重大问题数，菱形是抽查，虚线圆圈是进行中的一轮',
  'legend.new': '你离开期间有变化',
  'legend.footDesktop': '进度图上的内容均来自代理的记录 · 将鼠标悬停在卡片上并按“?”即可提问',
  'legend.footTerminal': '进度图上的内容均来自代理的记录 · 按 ? 可询问某一行',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': '解释',
  'ask.pending': '正在解释…',
  'ask.placeholder': '哪里不清楚？',
  'ask.submit': '发送',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': '待你处理：{text}',
  'band.needsMore': '待你处理：{text}，另有 {n} 项',
  'band.open': '进度图',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': '暂无进度图',
  'widget.agentStopped': '代理已停止：{stage}未结束',
  'widget.agentWorking': '代理工作中：{name}',
  'widget.agentWaiting': '代理等待中',
  'widget.needs': '待你处理：{n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  'form.question': '问题',
  'form.questions': { other: '{headers}（{n} 个问题）' },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description': '打开进度图；/map sync：代理创建或复查进度图（阶段、状态、决定）',
  'command.syncReply': '已打开进度图，并请代理创建或复查。',
  'command.openReply': '已打开进度图。',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    '将进度图与实际工作核对。如果我们正在处理一个分阶段的任务，而进度图上没有它，就制定计划：progress op="plan"，附上任务的状态文件；如果该文件旁边有 progress.json，从中取出任务 ID，完整的历史就会恢复。如果已有进度图，请整体复查：阶段本身是否正确（多余的用 drop 删除并说明原因，缺少的补上，不准确的用新的 op="plan" 加 from 重命名；子阶段同时进行的阶段标记为 parallel），以及它们的状态、决定和等待是否正确。如果当前没有分阶段的任务，用一行说明即可。',
  'prompt.explain':
    '解释进度图中的行{row}。在面板中用一两行浅显的话回答：progress op="explain", row="{key}"；在聊天中详细说明。',
  'prompt.explainQuestion':
    '解释进度图中的行{row}：{question}。在面板中用一两行浅显的话回答：progress op="explain", row="{key}"；在聊天中详细说明。',

  // ── Event log entries (kept with the task, in the language of the moment) ───
  'feed.missed': '{stage}遗漏：从未记录',
  'feed.return': '返回{stage}',
  'feed.autoClosed': '{stage}未记录即结束：{next}已开始',
  'feed.skippedNoReason': '{stage}已跳过，未说明原因',
  'feed.done': '{stage}已完成',
  'feed.waiting': '{stage}在等你处理',
  'feed.dropped': '{stage}已从计划中移除：{reason}',
  'feed.offPlan': '{stage} — 计划外',
  'feed.roundEnd': '{stage}：{what} → {verdict}',
  'feed.roundEndIssues': '{stage}：{what} → {verdict}，问题：{n}',
  'feed.spotCheck': '抽查',
  'feed.round': '第 {n} 轮',
  'feed.need': '待你处理：{text}',
  'feed.decision': '决定：{text}',
  'feed.answer': '回答：{text}',
  'feed.agentFailed': '代理失败：{label}',
  'feed.turn': '代理回复：{text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': '不需要',
  'note.skippedNoReason': '已跳过，未说明原因',
  'note.markedLater': '事后记录',
  'note.agentEndUnknown': '未记录工作结束',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': '无法绘制进度图：进度图模组出错。',
  'error.hint': '输入 /map sync 让代理重建进度图，或把错误告诉代理。',
}
