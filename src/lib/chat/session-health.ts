import type { Message, SessionHealth } from '@/lib/types'

type AssessInput = {
  messages: Message[]
  next_user_message?: string | null
  next_created_at?: string
}

const RAPID_FIRE_THRESHOLD_MS = 20_000
const WARNING_SPAM_THRESHOLD = 55
const LOCK_SPAM_THRESHOLD = 75
const WARNING_SPAM_STRIKES = 2
const LOCK_SPAM_STRIKES = 5
const SPAM_STREAK_RESET_MS = 90_000
const LOCK_WINDOW_MS = 30_000

export function assessChatSessionHealth(input: AssessInput): SessionHealth {
  const userMessages = [...input.messages.filter((m) => m.sender === 'user')]
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())

  if (input.next_user_message && input.next_user_message.trim()) {
    userMessages.push({
      id: '__pending__',
      sender: 'user',
      content: input.next_user_message.trim(),
      created_at: input.next_created_at ?? new Date().toISOString(),
    })
  }

  const nowMs = Date.now()
  const userMessageCount = userMessages.length
  const userChars = userMessages.reduce((acc, m) => acc + m.content.length, 0)
  const avgUserMsgLen = userMessageCount === 0 ? 0 : Math.round(userChars / userMessageCount)
  const shortMsgRatio =
    userMessageCount === 0
      ? 0
      : round2(
          userMessages.filter((m) => normalizeMessage(m.content).length <= 2).length /
            userMessageCount,
        )

  const normalized = userMessages.map((m) => normalizeMessage(m.content))
  const seen = new Set<string>()
  let repeatedCount = 0
  for (const content of normalized) {
    if (seen.has(content)) repeatedCount += 1
    else seen.add(content)
  }
  const repeatRatio = userMessageCount === 0 ? 0 : round2(repeatedCount / userMessageCount)

  let rapidFireCount = 0
  for (let i = 1; i < userMessages.length; i += 1) {
    const prev = new Date(userMessages[i - 1].created_at).getTime()
    const curr = new Date(userMessages[i].created_at).getTime()
    if (Number.isFinite(prev) && Number.isFinite(curr) && curr - prev < RAPID_FIRE_THRESHOLD_MS) {
      rapidFireCount += 1
    }
  }
  const rapidFireRatio = userMessageCount <= 1 ? 0 : round2(rapidFireCount / (userMessageCount - 1))

  const spamTrace = collectSpamTrace(userMessages)
  const spamStrikeCount = spamTrace.strikes
  const lastSpamAt = spamTrace.lastSpamAt

  const questionCount = userMessages.reduce(
    (acc, m) => acc + (/[?¿؟]/.test(m.content) ? 1 : 0),
    0,
  )
  const questionRatio = userMessageCount === 0 ? 0 : questionCount / userMessageCount
  const lenScore = clamp01((avgUserMsgLen - 20) / 140)
  const depthScore = clamp01(questionRatio * 0.65 + lenScore * 0.35)
  const stabilityScore = clamp01(1 - repeatRatio * 0.65 - rapidFireRatio * 0.55)

  const completionRatio = 0
  const masteryScore = clamp100(Math.round(completionRatio * 55 + depthScore * 30 + stabilityScore * 15))
  const spamRiskScore = clamp100(
    Math.round(
      shortMsgRatio * 40 +
        repeatRatio * 35 +
        rapidFireRatio * 20 +
        (avgUserMsgLen > 0 && avgUserMsgLen < 15 ? 10 : 0),
    ),
  )

  const lockedUntil =
    spamStrikeCount >= LOCK_SPAM_STRIKES && lastSpamAt
      ? new Date(lastSpamAt + LOCK_WINDOW_MS).toISOString()
      : null
  const lockActive = !!lockedUntil && new Date(lockedUntil).getTime() > nowMs

  const guardState: SessionHealth['guard_state'] = lockActive
    ? 'locked'
    : spamStrikeCount >= WARNING_SPAM_STRIKES || spamRiskScore >= WARNING_SPAM_THRESHOLD
      ? 'warning'
      : 'normal'

  const qualityLabel: SessionHealth['quality_label'] = masteryScore >= 55 ? 'okay' : 'weak'
  const confidence: SessionHealth['confidence'] =
    userMessageCount >= 8 ? 'high' : userMessageCount >= 4 ? 'medium' : 'low'

  const shouldBlockSpam = lockActive
  const shouldNudge = guardState !== 'normal' || spamRiskScore >= WARNING_SPAM_THRESHOLD || qualityLabel === 'weak'

  return {
    guard_state: guardState,
    locked_until: lockedUntil,
    completion_ratio: completionRatio,
    mastery_score: masteryScore,
    spam_risk_score: spamRiskScore,
    spam_strike_count: spamStrikeCount,
    confidence,
    quality_label: qualityLabel,
    should_block_spam: shouldBlockSpam,
    should_nudge: shouldNudge,
    reason: buildReason({
      guardState,
      spamStrikeCount,
      spamRiskScore,
      qualityLabel,
      userMessageCount,
      repeatRatio,
      rapidFireRatio,
    }),
    user_message_count: userMessageCount,
    avg_user_msg_len: avgUserMsgLen,
    short_msg_ratio: shortMsgRatio,
    repeat_ratio: repeatRatio,
    rapid_fire_ratio: rapidFireRatio,
  }
}

function buildReason(input: {
  guardState: SessionHealth['guard_state']
  spamStrikeCount: number
  spamRiskScore: number
  qualityLabel: SessionHealth['quality_label']
  userMessageCount: number
  repeatRatio: number
  rapidFireRatio: number
}): string {
  if (input.guardState === 'locked') {
    return `Tạm khóa 30s vì tín hiệu spam lặp lại trong chuỗi gần nhất (${input.spamStrikeCount}/5).`
  }
  if (input.guardState === 'warning') {
    return `Đã thấy tín hiệu spam trong chuỗi gần nhất (${input.spamStrikeCount}/5). Hãy đổi kiểu hỏi.`
  }
  if (input.userMessageCount === 0) {
    return 'Chưa có đủ tín hiệu để đánh giá.'
  }
  if (input.spamRiskScore >= LOCK_SPAM_THRESHOLD) {
    return `Spam risk cao: lặp lại ${Math.round(input.repeatRatio * 100)}%, nhịp gửi dày.`
  }
  if (input.qualityLabel === 'okay') {
    return 'Tín hiệu tương tác tạm ổn, nhưng hệ thống vẫn theo dõi spam.'
  }
  return `Tín hiệu spam còn thấp. Repeat ${Math.round(input.repeatRatio * 100)}%, Rapid ${Math.round(input.rapidFireRatio * 100)}%.`
}

function collectSpamTrace(messages: Message[]): { strikes: number; lastSpamAt: number | null } {
  let strikes = 0
  let lastSpamAt: number | null = null

  for (let i = 0; i < messages.length; i += 1) {
    const current = messages[i]
    const prev = i > 0 ? messages[i - 1] : null
    const currentTime = new Date(current.created_at).getTime()
    const prevTime = prev ? new Date(prev.created_at).getTime() : NaN
    const normalized = normalizeMessage(current.content)
    const prevNormalized = prev ? normalizeMessage(prev.content) : ''
    const isRapidFire = Number.isFinite(prevTime) && Number.isFinite(currentTime)
      ? currentTime - prevTime < RAPID_FIRE_THRESHOLD_MS
      : false
    const isSpammy =
      normalized.length <= 2 ||
      normalized === prevNormalized ||
      (isRapidFire && normalized.length <= 4)

    const streakExpired =
      lastSpamAt !== null &&
      Number.isFinite(currentTime) &&
      currentTime - lastSpamAt > SPAM_STREAK_RESET_MS

    if (streakExpired) {
      strikes = 0
      lastSpamAt = null
    }

    if (isSpammy) {
      strikes += 1
      lastSpamAt = Number.isFinite(currentTime) ? currentTime : lastSpamAt
    } else {
      strikes = 0
      lastSpamAt = null
    }
  }

  return { strikes, lastSpamAt }
}

function normalizeMessage(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim()
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n))
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, n))
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}
