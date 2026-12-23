// Japanese (日本語). The keys and notes on them are in en.ts.
import type { Dict } from '../i18n'

export const ja: Dict = {
  // ── Common ──────────────────────────────────────────────────────────────────
  'pane.title': '作業の進捗',
  'tool.title': '進捗マップ',
  'common.quoted': '「{text}」',
  'common.label': '{label}：',

  // ── Durations ───────────────────────────────────────────────────────────────
  'time.min': '{n}分',
  'time.hourMin': '{h}時間{m}分',
  'time.days': '{n}日',

  // ── Clock times on a stage's card ───────────────────────────────────────────
  'clock.months': '1月,2月,3月,4月,5月,6月,7月,8月,9月,10月,11月,12月',
  'clock.date': '{m}月{d}日',
  'clock.withDate': '{date} {time}',
  'clock.range': '{start}〜{end}',
  'clock.since': '{time}から',
  'clock.until': '{time}まで',

  // ── Stage statuses ──────────────────────────────────────────────────────────
  'status.done': '完了',
  'status.run': '進行中',
  'status.wait': '対応待ち',
  'status.missed': '記録漏れ',
  'status.skipped': '理由ありでスキップ',
  'status.ahead': '未着手',

  // ── Review loops ────────────────────────────────────────────────────────────
  'verdict.pass': '承認',
  'verdict.revise': '要修正',
  'cycle.spotCheck': '簡易チェック',
  'cycle.round': 'ラウンド{n}',
  'cycle.last': '{what}: {verdict}',
  'cycle.lastWithIssues': '{what}: {verdict}、{issues}',
  'cycle.majorIssues': { other: '重大な指摘{n}件' },
  'cycle.roundRunning': 'ラウンド{n}進行中',
  'cycle.fixing': '修正中',
  'cycle.notStarted': '最初のラウンドは未開始',
  'cycle.roundsLeft': '残りラウンド: {left}/{max}',

  // ── Short marks on a stage's title row ──────────────────────────────────────
  'pill.missed': '記録漏れ',
  'pill.offPlan': '計画外',
  'pill.return': '再オープン',
  'pill.noMark': '記録なし',
  'pill.overLimit': '上限超過',
  'mark.waiting': '対応待ち {time}',
  'mark.agentWorking': 'エージェント作業中 · {time}',
  'mark.agentsWorking': { other: '作業中のエージェント: {n} · {time}' },
  'mark.waitingAgents': 'エージェント待ち: {n} · {time}',
  'mark.noMarks': '{time}記録なし',
  'mark.running': '{time}経過',
  'mark.optional': '任意',

  // ── Why a stage is flagged (inside its card) ───────────────────────────────
  'state.missed': '記録漏れ: 完了の記録がないまま次のステージが開始',
  'state.skipped': 'スキップ: {reason}',
  'state.dropped': '計画から削除: {reason}',
  'state.noReason': '理由なし',
  'state.autoClosed': 'エージェントの記録なしで終了: 別のステージが開始',
  'state.return': '完了済みのステージに戻りました',
  'state.offPlan': 'このステージは計画にありません',
  'state.overLimit': 'ラウンド数がプロセスの上限を超過（最大{max}）',

  // ── Inside a stage's card ───────────────────────────────────────────────────
  'section.rounds': 'ラウンド',
  'round.issues': { other: '指摘{n}件' },
  'section.needs': '要対応',
  'section.answers': '質問への回答',
  'section.decisions': '決定事項',
  'section.status': '状況と問題',
  'section.statusEarlier': '以前 · {n}',
  'section.agents': 'エージェント · {n}',
  'section.agentsAtWork': '作業中のエージェント · {n}',
  'agent.working': '{time}作業中',
  'agent.failed': '失敗',
  'agent.doneIn': '{time}で完了',
  'decision.byYou': 'あなたの判断',
  'decision.byAgent': 'エージェントの判断',
  'decision.why': '— 理由: {why}',
  'decision.rejected': '不採用: {rejected}',

  // ── Folding ─────────────────────────────────────────────────────────────────
  'chevron.expand': '展開',
  'chevron.collapse': '折りたたむ',
  'subs.doneLabel': '完了したサブステージ: {n}',
  'subs.done': { other: '{n}個のサブステージが完了' },

  // ── The line of stages ──────────────────────────────────────────────────────
  'section.done': '完了',
  'section.now': '現在',
  'section.ahead': '今後',
  'fold.label': '完了したステージ',
  'fold.stagesDone': { other: '{n}個のステージが完了' },
  'fold.collapse': '折りたたむ',
  'fold.alt': '完了したステージ: {n}',
  'ahead.more': { other: 'あと{n}個のステージ' },
  'ahead.collapseLabel': '折りたたむ',
  'ahead.collapse': '後のステージを隠す',

  // ── The task's head ─────────────────────────────────────────────────────────
  'head.taskDone': 'タスク完了',
  'head.agentElsewhere': 'エージェントは別のタスクを作業中',
  'head.lastMarkHere': 'ここでの最終記録は{time}前',
  'head.agentWorking': 'エージェントが作業中',
  'head.lastMark': '最終記録は{time}前',
  'head.agentsWorking': { other: '作業中のエージェント: {n}' },
  'head.longest': '最長{time}',
  'head.agentWaits': 'エージェントが対応待ち',
  'head.seeAbove': '必要な対応は上の「要対応」にあります',
  'head.agentStopped': 'エージェントが{time}前に停止',
  'head.stageNotClosed': '{stage}が未完了です。チャットに書き込んで続行を促してください',
  'head.agentIdle': 'エージェントは待機中',
  'head.deviations': { other: '逸脱{n}件' },
  'head.decisions': '決定: {n}',
  'head.progress': '{done}/{total} 完了',
  'head.next': '次: {text}',
  'head.goal': '目標:',
  'head.result': '結果:',
  'head.allDecisions': 'タスクの全決定事項 · {n}',

  // ── The top of the panel ────────────────────────────────────────────────────
  'top.agentIn': 'エージェントは現在{task}を作業中',
  'needs.title': '要対応 · {n}',
  'need.form': 'フォームの質問に回答: {text}',
  'need.stageWaits': 'ステージが対応を待っています',
  'need.permission': 'チャットで操作の許可が必要です',
  'need.wroteSince': { other: '依頼後の書き込み: {n}回 · エージェントの記録: {marks}' },
  'halt.title': 'エージェントがステージを閉じずに停止しました',
  'halt.text': '{stage} · {time}記録なし。チャットに書き込んで、続行するかステージを閉じるようエージェントに伝えてください。',
  'top.nothingNeeded': '今は対応が必要なものはありません',
  'away.title': '不在中の変更 · {time}',
  'away.read': '既読にする',
  'away.more': 'ほか{n}件は下のイベントログに',
  'empty.text': 'マップはまだありません。ステージのあるタスクに取りかかると、エージェントが自分で作成します。',
  'empty.button': 'エージェントにマップの作成を依頼',
  'feed.title': 'イベントログ · {n}',
  'feed.ago': '{time}前 · {text}',
  'others.title': 'このチャットの他のタスク · {n}',
  'others.agentHere': 'エージェント作業中',
  'others.archive': 'アーカイブにも{n}件あります。エージェントがそのタスクを再開すると、マップも戻ります。',

  // ── Legend ──────────────────────────────────────────────────────────────────
  'legend.title': '凡例',
  'legend.missed': '記録漏れ・計画外',
  'legend.cycle': 'レビューループ: 丸の中の数字は重大な指摘の数、ひし形は簡易チェック、破線の丸は進行中のラウンド',
  'legend.new': '不在中に変更あり',
  'legend.footDesktop': 'マップの内容はすべてエージェントの記録に基づきます · カードにポインターを合わせて「?」を押すと質問できます',
  'legend.footTerminal': 'マップの内容はすべてエージェントの記録に基づきます · ? で行について質問',

  // ── Asking about a row ("?") ────────────────────────────────────────────────
  'ask.label': '説明',
  'ask.pending': '説明中…',
  'ask.placeholder': 'どこがわかりにくいですか？',
  'ask.submit': '送信',

  // ── The band above the prompt ───────────────────────────────────────────────
  'band.needs': '要対応: {text}',
  'band.needsMore': '要対応: {text} ほか{n}件',
  'band.open': 'マップ',

  // ── The small widget ────────────────────────────────────────────────────────
  'widget.noMap': 'マップなし',
  'widget.agentStopped': 'エージェント停止: {stage}が未完了',
  'widget.agentWorking': 'エージェント作業中: {name}',
  'widget.agentWaiting': 'エージェントが対応待ち',
  'widget.needs': '要対応: {n} · {text}',

  // ── A question form the agent opened ────────────────────────────────────────
  'form.question': '質問',
  'form.questions': { other: '{headers}（{n}問）' },

  // ── The /map command ────────────────────────────────────────────────────────
  'command.description': '進捗マップを開きます。/map sync: エージェントがマップを作成または見直します（ステージ、ステータス、決定事項）',
  'command.syncReply': 'マップを開き、エージェントに作成または見直しを依頼しました。',
  'command.openReply': '進捗マップを開きました。',

  // ── Messages the panel sends to the agent for you (marked as the plugin's) ──
  'prompt.sync':
    '進捗マップを実際の作業と照合してください。ステージのあるタスクに取り組んでいるのにマップにない場合は、計画を作成してください: タスクの状態ファイルを指定して progress op="plan"。そのファイルの隣に progress.json があれば、そこからタスク ID を取得してください。履歴がすべて戻ります。マップがある場合は全体を見直してください: ステージ自体が正しいか（余分なものは drop で理由を添えて削除し、足りないものは追加し、不正確なものは新しい op="plan" と from で名前を変更する。サブステージが同時に進むステージには parallel を付ける）、そしてステータス、決定事項、待ち状態が正しいか。今ステージのあるタスクがなければ、そのことを1行で伝えてください。',
  'prompt.explain':
    'マップの行{row}を説明してください。パネルには平易な1〜2行で回答: progress op="explain", row="{key}"。チャットではより詳しく。',
  'prompt.explainQuestion':
    'マップの行{row}を説明してください: {question}。パネルには平易な1〜2行で回答: progress op="explain", row="{key}"。チャットではより詳しく。',

  // ── Event log entries (kept with the task, in the language of the moment) ───
  'feed.missed': '{stage}が記録漏れ: 記録されないまま進行',
  'feed.return': '{stage}に戻りました',
  'feed.autoClosed': '{stage}が記録なしで終了: {next}が開始',
  'feed.skippedNoReason': '{stage}を理由なしでスキップ',
  'feed.done': '{stage}完了',
  'feed.waiting': '{stage}が対応待ち',
  'feed.dropped': '{stage}を計画から削除: {reason}',
  'feed.offPlan': '{stage} — 計画外',
  'feed.roundEnd': '{stage}: {what} → {verdict}',
  'feed.roundEndIssues': '{stage}: {what} → {verdict}、指摘: {n}',
  'feed.spotCheck': '簡易チェック',
  'feed.round': 'ラウンド{n}',
  'feed.need': '要対応: {text}',
  'feed.decision': '決定: {text}',
  'feed.answer': '回答: {text}',
  'feed.agentFailed': 'エージェント失敗: {label}',
  'feed.turn': 'エージェントの返答: {text}',

  // ── Notes the map puts on a stage itself ────────────────────────────────────
  'note.notNeeded': '不要',
  'note.skippedNoReason': '理由なしでスキップ',
  'note.markedLater': '後から記録',
  'note.agentEndUnknown': '作業終了の記録なし',

  // ── When the panel cannot draw ──────────────────────────────────────────────
  'error.title': 'マップを表示できません: マップの MOD でエラーが発生しました。',
  'error.hint': '/map sync と入力してエージェントにマップを作り直させるか、エージェントにエラーを伝えてください。',
}
