import { MODELS } from '@/lib/ai/openai'
import { invokeJsonTask } from '@/lib/ai/runtime'
import { analyzeConversation, summarizeMetrics } from '@/lib/coach/analyzer'
import type { CoachLogItem, TranscriptItem } from '@/lib/coach/types'
import {
  SKILL_DESCRIPTIONS,
  SKILL_IDS,
  SKILL_LABELS,
  isSkillId,
  type SkillId,
} from '@/lib/coach/skills'
import type { Persona, SessionJudgeResult } from '@/lib/types'

const MAX_TRANSCRIPT_MESSAGES = 40
const MAX_MESSAGE_CHARS = 1400
const PASS_MIN_SCORE = 45
const PASS_MAX_SCORE = 85

type JudgeInput = {
  situationName: string
  situationDescription: string
  persona: Persona
  user_goal: string
  transcript: Array<TranscriptItem & { created_at?: string }>
  coachLogs: CoachLogItem[]
}

const SKILL_RUBRIC_BLOCK = SKILL_IDS
  .map((id) => `- ${id} (${SKILL_LABELS[id]}): ${SKILL_DESCRIPTIONS[id]}`)
  .join('\n')

const JUDGE_SYSTEM_PROMPT = `Bạn là AI Judge cho một phiên luyện tập.
Nhiệm vụ của bạn là chấm hiệu suất của bạn theo target learning band, KHÔNG phải chấm theo kiểu "càng giỏi càng tốt".

Nguyên tắc:
- PASS chỉ khi bạn đạt mức độ phù hợp với scenario và độ khó.
- FAIL nếu bạn quá yếu, lạc đề, không tạo được tiến triển, hoặc quá tốt theo kiểu smurfing / vượt xa target band.
- "Quá tốt" vẫn có thể là FAIL nếu bạn làm bài quá dễ, đóng vai quá trơn, hoặc phá mục tiêu luyện tập.
- Score 0-100 là đánh giá tổng hợp, nhưng verdict phải bám theo target band của bài.
- Chấm score phải công tâm theo mức độ tham gia:
- Nếu bạn không trả lời hoặc gần như không tương tác, score phải rất thấp, thường 0-15.
- Nếu bạn chỉ nói 1-2 câu ngắn, score không được cao về chất lượng.
- Nếu bạn không dẫn dắt cuộc hội thoại, không đặt câu hỏi, hoặc không cho thấy nội dung đủ để đánh giá, score phải bị ghè xuống thấp.
- Không xưng "người dùng" hay "user" trong phần reasoning. Luôn nói theo ngôi "bạn".
- Không viết markdown. Chỉ trả về JSON.

Tất cả reasoning, strengths, gaps phải bằng tiếng Việt có dấu và xưng hô là "bạn".

NGOÀI score tổng, chấm thêm từng kỹ năng giao tiếp 0-100 theo taxonomy đóng:
${SKILL_RUBRIC_BLOCK}

Quy tắc chấm skill:
- Mỗi skill phải có evidence trong transcript của [Người luyện tập]. Không có evidence → score thấp (0-30), không được bịa.
- Skill không được test rõ trong tình huống này → vẫn chấm thấp (0-40) hơn là bỏ qua, vì người luyện tập đã không tạo cơ hội thể hiện.
- Score skill phải nhất quán với score tổng: không có skill nào > score tổng + 15 hoặc < score tổng - 30.
- Tin nhắn quá ít (< 2 tin user) → mọi skill phải ≤ 25.

Output JSON:
{
  "verdict": "pass" | "fail",
  "score": 0-100 integer,
  "reasoning": "2-4 câu, cụ thể, nêu rõ vì sao pass/fail và luôn xưng hô là bạn",
  "strengths": ["..."],
  "gaps": ["..."],
  "smurfing_detected": true | false,
  "confidence": "low" | "medium" | "high",
  "skills": {
    "clarity": 0-100,
    "empathy": 0-100,
    "engagement": 0-100,
    "composure": 0-100,
    "goal_pursuit": 0-100
  }
}`

export async function runChatJudge(input: JudgeInput): Promise<SessionJudgeResult> {
  const transcript = input.transcript.slice(-MAX_TRANSCRIPT_MESSAGES)
  const metrics = analyzeConversation(transcript, input.coachLogs)
  const signals = analyzeTranscriptSignals(transcript)
  const model = MODELS.judge

  const userPrompt = buildJudgePrompt({
    ...input,
    transcript,
    metrics,
    signals,
  })

  try {
    const { value: parsed, raw } = await invokeJsonTask<Partial<SessionJudgeResult>>(
      {
        agent: 'chat.judge',
        model,
        messages: [
          { role: 'system' as const, content: JUDGE_SYSTEM_PROMPT },
          { role: 'user' as const, content: userPrompt },
        ],
        maxTokens: 1200,
        temperature: 0.2,
      },
      {},
    )
    return normalizeJudgeResult(parsed ?? parseJudgeResult(raw), metrics, model)
  } catch (error) {
    console.error('[chat.judge] model failed:', error)
    return fallbackJudge(input, metrics, signals, model)
  }
}

function buildJudgePrompt(
  input: JudgeInput & {
    metrics: ReturnType<typeof analyzeConversation>
    signals: { repeatRatio: number; rapidFireRatio: number }
  },
): string {
  const userGoalText = input.user_goal?.trim() ? input.user_goal.trim() : '(không có)'

  const systemPrompt = buildSystemPrompt(input.persona, input.situationDescription)
  const transcriptText = input.transcript
    .map((msg, index) => `${index + 1}. ${msg.sender === 'ai' ? 'AI' : 'Bạn'}: ${clip(msg.content)}`)
    .join('\n')

  return `Tình huống: ${input.situationName}

Mô tả tình huống:
${input.situationDescription}

System prompt của session:
${systemPrompt}

Nhân vật:
- Tên: ${input.persona.name}
- Tuổi: ${input.persona.age}
- Background: ${input.persona.background}
- Tính cách: ${input.persona.personality}
- Mục tiêu: ${input.persona.goal || 'Trò chuyện tự nhiên'}

Mục tiêu luyện tập:
${userGoalText}

Transcript đầy đủ:
${transcriptText || '(trống)'}

Metrics:
${summarizeMetrics(input.metrics)}

Tín hiệu bổ sung từ transcript:
- repeat_ratio: ${(input.signals.repeatRatio * 100).toFixed(0)}%
- rapid_fire_ratio: ${(input.signals.rapidFireRatio * 100).toFixed(0)}%

Quy tắc chấm:
- PASS chỉ khi performance nằm trong target band của bài.
- FAIL nếu bạn quá yếu hoặc quá tốt đến mức smurfing.
- Nếu bạn làm quá dễ, đóng vai quá trơn, hoặc phá tan độ khó cần có, đánh FAIL.
- Nếu bạn mất hướng, ngắn, lặp lại, hoặc không giữ được flow hội thoại, đánh FAIL.
- Tuyệt đối không dùng cụm "người dùng"; luôn dùng "bạn".

Trả JSON đúng format.`
}

function buildSystemPrompt(persona: Persona, situationDescription: string): string {
  return [
    `Bạn đang đóng vai ${persona.name}, ${persona.age} tuổi.`,
    `Background: ${persona.background}`,
    `Tính cách: ${persona.personality}`,
    `Mục tiêu: ${persona.goal || 'Trò chuyện tự nhiên'}`,
    `Tình huống: ${situationDescription}`,
  ].join(' ')
}

function parseJudgeResult(raw: string): Partial<SessionJudgeResult> {
  try {
    return JSON.parse(raw) as Partial<SessionJudgeResult>
  } catch {
    return {}
  }
}

function normalizeJudgeResult(
  raw: Partial<SessionJudgeResult>,
  metrics: ReturnType<typeof analyzeConversation>,
  model: string,
): SessionJudgeResult {
  const score = applyFairnessAdjustments(readScore(raw.score), metrics)
  const smurfingDetected =
    typeof raw.smurfing_detected === 'boolean' ? raw.smurfing_detected : score > PASS_MAX_SCORE

  const verdictFromModel = raw.verdict === 'pass' || raw.verdict === 'fail' ? raw.verdict : null
  const verdict =
    smurfingDetected || score < PASS_MIN_SCORE || score > PASS_MAX_SCORE
      ? 'fail'
      : verdictFromModel ?? heuristicVerdict(score, metrics)

  const reasoningSource =
    typeof raw.reasoning === 'string' && raw.reasoning.trim()
      ? raw.reasoning.trim()
      : fallbackReasoning(verdict, score, metrics)
  const reasoning = normalizePerspective(reasoningSource)

  const strengths = cleanStringArray(raw.strengths).map(normalizePerspective).slice(0, 3)
  const gaps = cleanStringArray(raw.gaps).map(normalizePerspective).slice(0, 3)
  const confidence = normalizeConfidence(raw.confidence, metrics.user_message_count)
  const skills = normalizeSkillScores(raw.skills, metrics)

  return {
    verdict,
    score,
    reasoning,
    strengths,
    gaps,
    smurfing_detected: smurfingDetected,
    confidence,
    evaluated_at: new Date().toISOString(),
    model,
    skills,
  }
}

function normalizeSkillScores(
  raw: unknown,
  metrics: ReturnType<typeof analyzeConversation>,
): Partial<Record<SkillId, number>> {
  if (!raw || typeof raw !== 'object') return {}
  const ceiling = metrics.user_message_count < 2 ? 25 : 100
  const out: Partial<Record<SkillId, number>> = {}
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!isSkillId(key)) continue
    const num = typeof val === 'number' ? val : typeof val === 'string' ? parseFloat(val) : NaN
    if (!Number.isFinite(num)) continue
    out[key] = Math.max(0, Math.min(ceiling, Math.round(num)))
  }
  return out
}

function applyFairnessAdjustments(
  rawScore: number,
  metrics: ReturnType<typeof analyzeConversation>,
): number {
  let score = clamp100(rawScore)

  if (metrics.user_message_count === 0) {
    return 0
  }

  if (metrics.user_message_count === 1) {
    score = Math.min(score, 15)
  }

  if (metrics.user_message_count <= 2 && metrics.avg_user_msg_len < 24) {
    score = Math.min(score, 20)
  }

  if (metrics.user_message_count <= 3 && metrics.short_msg_ratio >= 0.67) {
    score = Math.min(score, 25)
  }

  if (metrics.user_message_count <= 2 && metrics.questions_asked_by_user === 0) {
    score = Math.min(score, 20)
  }

  return score
}

function fallbackJudge(
  input: JudgeInput,
  metrics: ReturnType<typeof analyzeConversation>,
  signals: { repeatRatio: number; rapidFireRatio: number },
  model: string,
): SessionJudgeResult {
  const score = fallbackScore(metrics, input.user_goal)
  const verdict = score >= PASS_MIN_SCORE && score <= PASS_MAX_SCORE ? 'pass' : 'fail'
  const smurfingDetected = score > PASS_MAX_SCORE

  return {
    verdict,
    score,
    reasoning: normalizePerspective(fallbackReasoning(verdict, score, metrics)),
    strengths: buildFallbackStrengths(metrics).map(normalizePerspective),
    gaps: buildFallbackGaps(metrics, signals, score).map(normalizePerspective),
    smurfing_detected: smurfingDetected,
    confidence: normalizeConfidence('medium', metrics.user_message_count),
    evaluated_at: new Date().toISOString(),
    model,
    skills: {},
  }
}

function fallbackScore(
  metrics: ReturnType<typeof analyzeConversation>,
  userGoal: string,
): number {
  if (metrics.user_message_count === 0) return 0

  const objectiveCount = userGoal && userGoal.trim().length > 0 ? 3 : 1
  const engagement = clamp01(metrics.user_message_count / 8)
  const balance = clamp01(1 - Math.abs(metrics.talk_ratio_user - 0.5) / 0.5)
  const depth = clamp01(metrics.avg_user_msg_len / 120)
  const clarity = clamp01(
    (1 - metrics.short_msg_ratio) * 0.7 + Math.min(1, metrics.questions_asked_by_user / 4) * 0.3,
  )
  const coachPenalty = clamp01(metrics.coach_interventions / Math.max(4, objectiveCount + 1))

  return clamp100(
    Math.round(
      engagement * 25 +
        balance * 20 +
        depth * 20 +
        clarity * 20 +
        (1 - coachPenalty) * 15,
    ),
  )
}

function heuristicVerdict(score: number, metrics: ReturnType<typeof analyzeConversation>): 'pass' | 'fail' {
  if (score < PASS_MIN_SCORE) return 'fail'
  if (score > PASS_MAX_SCORE) return 'fail'
  if (metrics.user_message_count < 2) return 'fail'
  return 'pass'
}

function fallbackReasoning(
  verdict: 'pass' | 'fail',
  score: number,
  metrics: ReturnType<typeof analyzeConversation>,
): string {
  if (metrics.user_message_count === 0) {
    return 'Bạn gần như không tham gia cuộc trò chuyện nên không đủ dữ liệu để đạt target band. Score phải thấp vì phiên này thiếu tương tác cốt lõi.'
  }

  if (verdict === 'pass') {
    return `Bạn đạt target band với score ${score}/100. Nhịp hội thoại ổn, độ dài câu trả lời vừa đủ, và vẫn giữ được hướng của scenario.`
  }

  if (score > PASS_MAX_SCORE) {
    return `Bạn vượt target band với score ${score}/100. Câu trả lời quá trơn hoặc quá mạnh so với độ khó cần luyện.`
  }

  if (metrics.user_message_count < 2) {
    return `Bạn chưa tham gia đủ để thể hiện năng lực trong scenario này. Với score ${score}/100, phần tương tác còn quá ít để đánh giá công bằng.`
  }

  return `Bạn chưa đạt target band với score ${score}/100. Tin nhắn còn ngắn, lặp lại, hoặc chưa giữ được cuộc hội thoại theo scenario.`
}

function buildFallbackStrengths(metrics: ReturnType<typeof analyzeConversation>): string[] {
  const out: string[] = []
  if (metrics.questions_asked_by_user > 0) out.push('Bạn có đặt câu hỏi để giữ mạch hội thoại')
  if (metrics.avg_user_msg_len >= 40) out.push('Bạn có độ dày hội thoại khá tốt')
  if (metrics.talk_ratio_user >= 0.35 && metrics.talk_ratio_user <= 0.65) {
    out.push('Bạn cân bằng được lượng nói chuyện')
  }
  return out.slice(0, 3)
}

function buildFallbackGaps(
  metrics: ReturnType<typeof analyzeConversation>,
  signals: { repeatRatio: number; rapidFireRatio: number },
  score: number,
): string[] {
  const out: string[] = []
  if (score > PASS_MAX_SCORE) out.push('Bạn đang mạnh hơn target band hoặc có dấu hiệu smurfing')
  if (score < PASS_MIN_SCORE) out.push('Bạn chưa đạt mức độ giao tiếp cần có')
  if (metrics.short_msg_ratio > 0.4) out.push('Bạn có nhiều câu trả lời quá ngắn')
  if (signals.repeatRatio > 0.2) out.push('Bạn lặp lại nội dung')
  if (signals.rapidFireRatio > 0.2) out.push('Nhịp chat của bạn quá nhanh hoặc quá gấp')
  return out.slice(0, 3)
}

function cleanStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}

function normalizeConfidence(raw: unknown, userMessageCount: number): 'low' | 'medium' | 'high' {
  if (raw === 'low' || raw === 'medium' || raw === 'high') return raw
  if (userMessageCount >= 8) return 'high'
  if (userMessageCount >= 4) return 'medium'
  return 'low'
}

function readScore(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.trunc(raw)
  if (typeof raw === 'string') {
    const parsed = parseInt(raw, 10)
    if (Number.isFinite(parsed)) return parsed
  }
  return 50
}

function normalizePerspective(text: string): string {
  return text
    .replace(/\bNgười dùng\b/gi, 'Bạn')
    .replace(/\bUser\b/g, 'Bạn')
    .replace(/\buser\b/g, 'bạn')
    .replace(/\bngười dùng\b/gi, 'bạn')
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n))
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, n))
}

function clip(content: string): string {
  const trimmed = content.trim()
  return trimmed.length <= MAX_MESSAGE_CHARS ? trimmed : `${trimmed.slice(0, MAX_MESSAGE_CHARS)}...`
}

function analyzeTranscriptSignals(transcript: Array<TranscriptItem & { created_at?: string }>): {
  repeatRatio: number
  rapidFireRatio: number
} {
  const userMessages = transcript.filter((m) => m.sender === 'user')
  const normalized = userMessages.map((m) => normalizeMessage(m.content))
  const seen = new Set<string>()
  let repeatedCount = 0

  for (const item of normalized) {
    if (seen.has(item)) repeatedCount += 1
    else seen.add(item)
  }

  let rapidFireCount = 0
  let previousTime: number | null = null
  for (const message of userMessages) {
    const currentTime = new Date(message.created_at ?? '').getTime()
    if (
      previousTime !== null &&
      Number.isFinite(currentTime) &&
      Number.isFinite(previousTime) &&
      currentTime - previousTime < 20_000
    ) {
      rapidFireCount += 1
    }
    if (Number.isFinite(currentTime)) previousTime = currentTime
  }

  const total = userMessages.length
  const repeatRatio = total === 0 ? 0 : round2(repeatedCount / total)
  const rapidFireRatio = total <= 1 ? 0 : round2(rapidFireCount / Math.max(1, total - 1))

  return { repeatRatio, rapidFireRatio }
}

function normalizeMessage(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim()
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}
