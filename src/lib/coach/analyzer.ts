import type { ConversationMetrics, CoachLogItem, TranscriptItem } from './types'

const SHORT_MSG_THRESHOLD = 20

/**
 * Pure, deterministic metrics over a session transcript. No LLM — counting and
 * ratios is exactly the kind of thing models get wrong, so we hand the LLM
 * structured numbers it can quote.
 */
export function analyzeConversation(
  transcript: TranscriptItem[],
  coachLogs: CoachLogItem[],
): ConversationMetrics {
  const userMsgs = transcript.filter(m => m.sender === 'user')
  const aiMsgs = transcript.filter(m => m.sender === 'ai')

  const userChars = sumChars(userMsgs)
  const aiChars = sumChars(aiMsgs)
  const totalChars = userChars + aiChars

  const shortCount = userMsgs.filter(
    m => m.content.trim().length < SHORT_MSG_THRESHOLD,
  ).length

  const questions = userMsgs.reduce(
    (acc, m) => acc + countQuestionMarks(m.content),
    0,
  )

  const severitySum = coachLogs.reduce((acc, log) => acc + (log.severity ?? 0), 0)

  return {
    user_message_count: userMsgs.length,
    ai_message_count: aiMsgs.length,
    talk_ratio_user: totalChars === 0 ? 0 : round2(userChars / totalChars),
    avg_user_msg_len:
      userMsgs.length === 0 ? 0 : Math.round(userChars / userMsgs.length),
    short_msg_ratio:
      userMsgs.length === 0 ? 0 : round2(shortCount / userMsgs.length),
    questions_asked_by_user: questions,
    coach_interventions: coachLogs.length,
    coach_severity_avg:
      coachLogs.length === 0 ? 0 : round2(severitySum / coachLogs.length),
  }
}

/** Render metrics as a compact bullet list for prompt injection. */
export function summarizeMetrics(m: ConversationMetrics): string {
  return [
    `- user_message_count: ${m.user_message_count}`,
    `- ai_message_count: ${m.ai_message_count}`,
    `- talk_ratio_user: ${(m.talk_ratio_user * 100).toFixed(0)}%`,
    `- avg_user_msg_len: ${m.avg_user_msg_len} chars`,
    `- short_msg_ratio: ${(m.short_msg_ratio * 100).toFixed(0)}% of user messages were < ${SHORT_MSG_THRESHOLD} chars`,
    `- questions_asked_by_user: ${m.questions_asked_by_user}`,
    `- coach_interventions: ${m.coach_interventions} (avg severity ${m.coach_severity_avg})`,
  ].join('\n')
}

// ── helpers ───────────────────────────────────────────────────────────────────

function sumChars(msgs: TranscriptItem[]): number {
  return msgs.reduce((acc, m) => acc + m.content.length, 0)
}

function countQuestionMarks(text: string): number {
  // Count both '?' and Vietnamese-friendly '？'. Don't double-count '??'.
  return (text.match(/[?？]+/g) ?? []).length
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}
