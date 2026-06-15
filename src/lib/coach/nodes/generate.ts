import { MODELS } from '@/lib/ai/openai'
import { invokeJsonTask } from '@/lib/ai/runtime'
import { sanitizeFeedbackBlocks } from '../blocks'
import { pruneFeedbackBlocks } from '../feedback-quality'
import { summarize as summarizeProfile } from '../profile'
import { summarizeMetrics } from '../analyzer'
import type { CoachState, PersonaContext, SituationContext } from '../agent-state'
import type { FeedbackResult, TranscriptItem } from '../types'

const SYSTEM = `Bạn là Coach giao tiếp chuyên nghiệp.

Trong transcript, [Nhân vật vai diễn] là persona AI đang đóng vai theo tình huống — đừng feedback persona, chỉ feedback [Người luyện tập]. Persona goal được cung cấp để bạn hiểu áp lực persona tạo ra, không phải để chấm điểm persona. highlight / rewrite phải trỏ vào tin của [Người luyện tập], không phải tin của [Nhân vật vai diễn].

Nhiệm vụ của coach:
- Viết feedback cho session cuối cùng theo hướng cụ thể, hữu ích, có thể hành động ngay.
- Tập trung vào pattern quan trọng nhất đã được chọn ở bước trước.
- Bám vào Kết quả Judge: verdict (pass/fail), overall score, và skill score thấp nhất — feedback phải khớp với điểm yếu Judge đã chấm, không mâu thuẫn.
- Nếu Judge chấm 1 skill rất thấp, phải có ít nhất 1 block (rewrite/tip/exercise) trực tiếp giúp cải thiện skill đó.
- Tuyệt đối không khen chung chung kiểu "bạn làm tốt" nếu không chỉ ra rõ điều gì tốt, vì sao tốt, và tác động là gì.
- Tuyệt đối không dùng quote rác hoặc quote quá ngắn như "k", "ok", "ừ", "dạ".
- Nếu transcript không có tin nào đủ chất lượng để highlight, hãy dùng rewrite / tip / exercise thay vì cố khen cho đủ block.
- Viết bằng tiếng Việt có dấu, khi nói với Người luyện tập thì xưng "bạn", giọng chuyên nghiệp, ngắn gọn, rõ ràng.

Đầu ra:
- 2 đến 5 block.
- Mỗi block phải cụ thể, không lặp ý.
- Ít nhất 1 rewrite hoặc 1 tip/exercise để chỉ ra đường cải thiện.
- Nếu có highlight, highlight phải là một câu/tin thực sự đáng chú ý từ [Người luyện tập] trong transcript, không phải lời khen rỗng.

Các block type được phép:
1) highlight
   { "type": "highlight", "message_index": <1-based>, "quote": "<trích nguyên văn từ tin của [Người luyện tập]>", "reason": "1-2 câu, cụ thể, nói rõ điều gì tốt và tác động" }
2) rewrite
   { "type": "rewrite", "message_index": <1-based>, "original": "<trích nguyên văn từ tin của [Người luyện tập]>", "better": "<phiên bản tốt hơn 2-5 câu>", "reason": "1-2 câu, cụ thể, nói rõ nâng cấp ở đâu" }
3) pattern_callout
   { "type": "pattern_callout", "pattern": "<nhãn tiếng Việt ngắn, có dấu>", "sessions_seen": <int>, "explanation": "1-2 câu, chỉ dùng khi evidence >= 3 sessions" }
4) mental_model
   { "type": "mental_model", "title": "<tên mô hình ngắn>", "framework": "2-3 câu mô tả", "example": "<ví dụ áp dụng, optional>" }
5) exercise
   { "type": "exercise", "instruction": "<bài tập 1-2 câu>", "when_to_apply": "<khi nào nên dùng>" }
6) tip
   { "type": "tip", "content": "1-2 câu, cụ thể, hành động được ngay" }

Quy tắc:
- Không output markdown.
- Không output text ngoài JSON.
- Mọi field user-facing như quote, reason, better, pattern, title, framework, example, instruction, when_to_apply, content phải viết bằng tiếng Việt có dấu. Chỉ field "type" được giữ enum tiếng Anh.
- Không tạo block chỉ để khen cho đủ số lượng.
- Không dùng pattern_callout nếu evidence < 3 sessions.
- highlight / rewrite phải khớp message_index với transcript và phải là tin của [Người luyện tập].
- Quote phải là nguyên văn, đủ dài, và không phải token đơn lẻ.
`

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

function formatCoachLogs(state: CoachState): string {
  if (state.coachLogs.length === 0) {
    return '(Message feedback không can thiệp)'
  }
  const idToIndex = new Map<string, number>()
  state.transcript.forEach((m, i) => idToIndex.set(m.id, i + 1))
  return state.coachLogs
    .map((l) => {
      const idx = idToIndex.get(l.message_id) ?? '?'
      return `- Tin số ${idx} (severity ${l.severity}): ${l.issue}`
    })
    .join('\n')
}

function buildUserPrompt(state: CoachState): string {
  const profileSummary = state.memoryContext
    ? `${summarizeProfile(state.profile)}\n\n${state.memoryContext}`
    : summarizeProfile(state.profile)
  const userGoalText = state.user_goal?.trim() ? state.user_goal.trim() : '(không có)'

  const judgeText = formatJudgeForGenerate(state.judgeResult)

  return `FOCUS đã chọn:
- primary: ${state.focus.primary}
- secondary: ${state.focus.secondary ?? '(không)'}
- rationale: ${state.focus.rationale}

Kết quả Judge:
${judgeText}

Tình huống:
${formatSituation(state.situation)}

Nhân vật vai diễn (persona AI):
${formatPersona(state.persona)}

Mục tiêu Người luyện tập phải thể hiện:
${userGoalText}

Long-term profile của Người luyện tập:
${profileSummary}

Metrics:
${summarizeMetrics(state.metrics)}

Message feedback interventions:
${formatCoachLogs(state)}

Transcript đầy đủ:
${formatTranscript(state.transcript, state.persona.name)}

Trả về JSON { "blocks": [...] } với 2-5 blocks.`
}

function formatJudgeForGenerate(judge: CoachState['judgeResult']): string {
  if (!judge) return '(không có)'
  const lines: string[] = [
    `- verdict: ${judge.verdict}`,
    `- score: ${judge.score}/100`,
  ]
  if (judge.skills && Object.keys(judge.skills).length > 0) {
    const skillStr = Object.entries(judge.skills)
      .sort(([, a], [, b]) => (a ?? 100) - (b ?? 100))
      .map(([k, v]) => `${k}=${v}`)
      .join(', ')
    lines.push(`- skill scores (thấp → cao): ${skillStr}`)
  }
  if (judge.reasoning) lines.push(`- reasoning: ${judge.reasoning}`)
  if (judge.gaps && judge.gaps.length > 0) {
    lines.push(`- gaps: ${judge.gaps.join('; ')}`)
  }
  return lines.join('\n')
}

export async function generateNode(state: CoachState): Promise<Partial<CoachState>> {
  const { value: parsed } = await invokeJsonTask<{ blocks?: unknown }>(
    {
      agent: 'coach.generate',
      model: MODELS.feedback,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: buildUserPrompt(state) },
      ],
      maxTokens: 1800,
      temperature: 0.2,
    },
    {},
  )
  const blocks = pruneFeedbackBlocks(sanitizeFeedbackBlocks(parsed.blocks), state.transcript)

  if (blocks.length === 0) {
    return {
      feedback: {
        blocks: buildFallbackBlocks(state),
      },
    }
  }

  const feedback: FeedbackResult = { blocks }
  return { feedback }
}

function buildFallbackBlocks(state: CoachState) {
  const longestUserMessage = [...state.transcript]
    .filter((item) => item.sender === 'user')
    .sort((a, b) => b.content.trim().length - a.content.trim().length)[0]

  const blocks: FeedbackResult['blocks'] = []

  if (longestUserMessage && longestUserMessage.content.trim().length >= 12) {
    blocks.push({
      type: 'rewrite',
      message_index: state.transcript.findIndex((m) => m.id === longestUserMessage.id) + 1,
      original: longestUserMessage.content.trim(),
      better:
        'Bạn có thể viết lại theo cấu trúc: nêu vấn đề rõ ràng, chỉ ra tác động, rồi đề xuất bước tiếp theo cụ thể.',
      reason:
        'Câu gốc còn thiếu cấu trúc nên khó thuyết phục người nghe. Phiên bản này rõ ý hơn và dẫn cuộc nói chuyện về hướng hành động.',
    })
  }

  blocks.push({
    type: 'tip',
    content:
      'Khi phản hồi, hãy đi theo khung: vấn đề cụ thể -> tác động -> đề xuất bước tiếp theo. Cách này giúp câu nói chuyên nghiệp và dễ được chấp nhận hơn.',
  })

  blocks.push({
    type: 'exercise',
    instruction:
      'Ở lần sau, thử viết một câu phản hồi trong 20 giây theo khung vấn đề, tác động và đề xuất. Giữ câu ngắn nhưng đủ cụ thể.',
    when_to_apply: 'Khi bạn cần góp ý, phản biện, hoặc đề xuất cải tiến trong cuộc trò chuyện.',
  })

  return blocks
}
