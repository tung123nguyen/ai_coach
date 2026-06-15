import { MODELS } from '@/lib/ai/openai'
import { invokeJsonTask } from '@/lib/ai/runtime'
import { summarize as summarizeProfile } from '../profile'
import { summarizeMetrics } from '../analyzer'
import type { CoachState, Focus, PersonaContext, SituationContext } from '../agent-state'
import type { TranscriptItem } from '../types'

const SYSTEM = `Bạn là head coach.
Trước khi viết feedback, bạn chọn 1-2 pattern lớn nhất để focus.

Trong transcript, [Nhân vật vai diễn] là persona AI đang đóng vai theo tình huống — đừng feedback persona, chỉ feedback [Người luyện tập]. Persona goal được cung cấp để bạn hiểu áp lực persona tạo ra, không phải để chấm điểm persona.

Đầu vào bạn nhận: tình huống, persona, metrics, long-term profile, mục tiêu của người luyện tập, coach_logs, transcript, VÀ kết quả Judge (overall score + 5 skill score 0-100).

Quy tắc chọn focus:
- Ưu tiên skill có score thấp nhất từ Judge — đó là điểm yếu rõ ràng nhất của session này.
- Nếu profile dài hạn cho thấy pattern đã lặp ≥3 phiên, ưu tiên pattern đó hơn skill yếu một lần.
- Khi pick skill thấp, primary nên dùng đúng id taxonomy: clarity / empathy / engagement / composure / goal_pursuit.
- Bỏ qua lỗi vụn vặt nếu có pattern lớn hơn.
- primary là focus chính. secondary là phụ, có thể null.
- rationale phải ngắn, cụ thể, có số liệu hoặc quote từ metrics/transcript/skill score.

Output JSON chính xác:
{
  "primary": "<skill_id từ taxonomy hoặc short kebab-case code>",
  "secondary": "<code khác hoặc null>",
  "rationale": "<1-2 câu, có số/quote từ metrics, skill score hoặc transcript>"
}`

function formatTranscript(transcript: TranscriptItem[], personaName: string): string {
  const personaLabel = personaName
    ? `Nhân vật vai diễn — ${personaName}`
    : 'Nhân vật vai diễn'
  return transcript
    .map((m, i) => {
      const label = m.sender === 'ai' ? personaLabel : 'Người luyện tập'
      return `Tin số ${i + 1} [${label}]: ${m.content}`
    })
    .join('\n')
}

function formatSituation(situation: SituationContext): string {
  if (!situation.name && !situation.description) return '(không có)'
  const lines: string[] = []
  if (situation.name) lines.push(`- Tên: ${situation.name}`)
  if (situation.description) lines.push(`- Mô tả: ${situation.description}`)
  return lines.join('\n')
}

function formatPersona(persona: PersonaContext): string {
  if (!persona.name && !persona.goal && !persona.background && !persona.personality) {
    return '(không có)'
  }
  const lines: string[] = []
  if (persona.name) lines.push(`- Tên: ${persona.name}`)
  if (persona.background) lines.push(`- Background: ${persona.background}`)
  if (persona.personality) lines.push(`- Tính cách: ${persona.personality}`)
  if (persona.goal) lines.push(`- Mục tiêu của nhân vật vai diễn (để hiểu áp lực): ${persona.goal}`)
  return lines.join('\n')
}

function buildUserPrompt(state: CoachState): string {
  const profileSummary = state.memoryContext
    ? `${summarizeProfile(state.profile)}\n\n${state.memoryContext}`
    : summarizeProfile(state.profile)
  const userGoalText = state.user_goal?.trim() ? state.user_goal.trim() : '(không có)'

  const logsText =
    state.coachLogs.length === 0
      ? '(Message feedback không can thiệp lần nào)'
      : state.coachLogs.map((l) => `- severity ${l.severity}: ${l.issue}`).join('\n')

  const transcriptText = formatTranscript(state.transcript, state.persona.name)

  const judgeText = formatJudge(state.judgeResult)

  return `Tình huống:
${formatSituation(state.situation)}

Nhân vật vai diễn (persona AI):
${formatPersona(state.persona)}

Mục tiêu Người luyện tập phải thể hiện:
${userGoalText}

Kết quả Judge:
${judgeText}

Long-term profile của Người luyện tập:
${profileSummary}

Metrics session này:
${summarizeMetrics(state.metrics)}

Message feedback interventions:
${logsText}

Transcript đầy đủ:
${transcriptText}

Chọn focus và trả JSON.`
}

function formatJudge(judge: CoachState['judgeResult']): string {
  if (!judge) return '(không có)'
  const lines: string[] = []
  lines.push(`- verdict: ${judge.verdict}`)
  lines.push(`- score: ${judge.score}`)
  if (judge.skills && Object.keys(judge.skills).length > 0) {
    const skillLines = Object.entries(judge.skills)
      .sort(([, a], [, b]) => (a ?? 100) - (b ?? 100))
      .map(([k, v]) => `  · ${k}: ${v}`)
      .join('\n')
    lines.push(`- skill scores (thấp → cao):\n${skillLines}`)
  }
  if (judge.gaps && judge.gaps.length > 0) {
    lines.push(`- gaps: ${judge.gaps.join('; ')}`)
  }
  return lines.join('\n')
}

export async function reasonNode(state: CoachState): Promise<Partial<CoachState>> {
  const { value: parsed } = await invokeJsonTask<Partial<Focus>>(
    {
      agent: 'coach.reason',
      model: MODELS.feedback,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: buildUserPrompt(state) },
      ],
      maxTokens: 400,
      temperature: 0.2,
    },
    {},
  )

  const focus: Focus = {
    primary:
      typeof parsed.primary === 'string' && parsed.primary.trim()
        ? parsed.primary.trim()
        : 'general-coaching',
    secondary:
      typeof parsed.secondary === 'string' && parsed.secondary.trim()
        ? parsed.secondary.trim()
        : null,
    rationale: typeof parsed.rationale === 'string' ? parsed.rationale : '',
  }

  return { focus }
}
