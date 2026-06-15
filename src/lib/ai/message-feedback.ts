import { MODELS } from './openai'
import { invokeJsonTask } from './runtime'
import { sanitizeMessageFeedbackBlocks, type MessageFeedbackBlock } from './message-feedback-blocks'

type HistoryMsg = { role: 'user' | 'assistant'; content: string }

export type MessageFeedbackResult = {
  needs_feedback: boolean
  severity: 1 | 2 | 3
  issue: string
  blocks: MessageFeedbackBlock[]
}

type MessageFeedbackInput = {
  history: HistoryMsg[]
  userMessage: string
  user_goal: string
  situationName?: string
  situationDescription: string
  personaName: string
  personaBackground?: string
  personaPersonality?: string
  personaGoal?: string
  profileSummary: string
  memoryContext?: string
}

const MAX_HISTORY_MESSAGES = 12
const MAX_MESSAGE_CHARS = 1400
const MAX_BLOCKS = 3

const SYSTEM_PROMPT = `Bạn là người đánh giá từng lượt trả lời trong một phiên luyện tập giao tiếp.

Trong transcript, [Nhân vật vai diễn] là persona AI đang đóng vai theo tình huống — đừng feedback persona, chỉ feedback [Người luyện tập]. Persona goal được cung cấp để bạn hiểu áp lực persona tạo ra, không phải để chấm điểm persona. Lượt cần đánh giá luôn là tin cuối cùng của [Người luyện tập].

Nhiệm vụ của message feedback:
- Đưa ra nhận xét ngắn, rõ, có căn cứ, và hữu ích ngay sau câu trả lời của [Người luyện tập].
- Chỉ khen khi có bằng chứng cụ thể trong câu trả lời. Không được khen chung chung.
- Nếu câu trả lời tốt, phải công nhận đúng điểm mạnh và nói rõ vì sao nó tốt trong bối cảnh tình huống + áp lực của persona.
- Nếu câu trả lời chưa tốt, phải chỉ ra thiếu gì và gợi ý cách sửa cụ thể.

Nguyên tắc cứng:
- Không dùng cụm rỗng như "bạn làm tốt" nếu không có lý do đi kèm.
- Không được dùng "người dùng" hay "user". Khi nói trực tiếp với [Người luyện tập] thì xưng "bạn".
- Luôn viết bằng tiếng Việt có dấu. Không dùng tiếng Anh trong issue hay blocks.
- Không viết markdown. Chỉ trả về JSON hợp lệ.
- Không được đưa quote vô nghĩa như "k", "ok", "ừ", "dạ" vào rewrite hay tip.
- Mỗi block phải có nội dung thật sự hành động được.

Cách đánh giá:
- severity = 1: câu trả lời khá tốt, chủ yếu công nhận và gợi ý tinh chỉnh.
- severity = 2: câu trả lời tạm ổn nhưng còn thiếu một điểm quan trọng.
- severity = 3: câu trả lời yếu, chung chung, lệch mục tiêu, hoặc cần viết lại.

Quy ước output:
- needs_feedback: true nếu có điều đáng nói cho lượt trả lời này.
- issue: 1 câu ngắn, nói thẳng điều đang đánh giá.
- blocks: 2-3 block, ưu tiên:
  - rewrite: chỉ khi có thể viết câu trả lời tốt hơn rõ rệt.
  - thinking_direction: chỉ ra hướng suy nghĩ hoặc cấu trúc nên dùng.
  - tip: mẹo rất cụ thể, ngắn gọn, dùng được ngay.
  - pattern_nudge: chỉ dùng nếu thấy mẫu lặp lại từ profile hoặc transcript.

Khi câu trả lời hay:
- Hãy công nhận đúng phần hay nhất, ví dụ: có cấu trúc rõ, có trách nhiệm, có ví dụ, có impact, có đề xuất cụ thể.
- Sau khi công nhận, nếu cần thì thêm 1 gợi ý nâng cấp nhỏ.
- Đừng tâng bốc quá mức.

Khi câu trả lời chưa đạt:
- Nói rõ đang thiếu gì: bối cảnh, nguyên nhân, impact, ví dụ, bước tiếp theo, hoặc trách nhiệm.
- Rewrite phải tự nhiên, chuyên nghiệp, và bám vào cùng tình huống.
- Ưu tiên câu ngắn, trực diện, dễ học theo.

Output JSON đúng format:
{
  "needs_feedback": true,
  "severity": 1,
  "issue": "Một câu nhận xét ngắn, rõ, có căn cứ",
  "blocks": [
    { "type": "thinking_direction", "content": "..." }
  ]
}`

export async function runMessageFeedback(input: MessageFeedbackInput): Promise<MessageFeedbackResult> {
  const model = MODELS.coach
  const history = input.history.slice(-MAX_HISTORY_MESSAGES).map((msg) => ({
    role: msg.role,
    content: clipMessage(msg.content),
  }))
  const promptInput = input.memoryContext
    ? {
        ...input,
        profileSummary: `${input.profileSummary}\n\n${input.memoryContext}`,
      }
    : input

  try {
    const { value: parsed } = await invokeJsonTask<Partial<MessageFeedbackResult>>(
      {
        agent: 'message.feedback',
        model,
        messages: [
          { role: 'system' as const, content: SYSTEM_PROMPT },
          { role: 'user' as const, content: buildUserPrompt(promptInput, history) },
        ],
        maxTokens: 900,
        temperature: 0.2,
      },
      {},
    )
    return normalizeMessageFeedbackResult(parsed)
  } catch (error) {
    console.error('[message.feedback] model failed:', error)
    return { needs_feedback: false, severity: 1, issue: '', blocks: [] }
  }
}

export function shouldShowMessageFeedbackCard(result: MessageFeedbackResult | null | undefined): boolean {
  return Boolean(result && result.issue.trim().length > 0 && result.blocks.length > 0)
}

function buildUserPrompt(input: MessageFeedbackInput, history: HistoryMsg[]): string {
  const userGoalLines = input.user_goal?.trim() ? input.user_goal.trim() : '(không có)'

  const personaLabel = input.personaName
    ? `Nhân vật vai diễn — ${input.personaName}`
    : 'Nhân vật vai diễn'

  const transcript = [
    ...history.map((msg, index) => {
      const label = msg.role === 'assistant' ? personaLabel : 'Người luyện tập'
      return `${index + 1}. [${label}]: ${clipMessage(msg.content)}`
    }),
    `${history.length + 1}. [Người luyện tập] (lượt cần đánh giá): ${clipMessage(input.userMessage)}`,
  ].join('\n')

  const situationLines: string[] = []
  if (input.situationName) situationLines.push(`- Tên: ${input.situationName}`)
  if (input.situationDescription) situationLines.push(`- Mô tả: ${input.situationDescription}`)
  const situationText = situationLines.join('\n') || '(không có)'

  const personaLines: string[] = []
  if (input.personaName) personaLines.push(`- Tên: ${input.personaName}`)
  if (input.personaBackground) personaLines.push(`- Background: ${input.personaBackground}`)
  if (input.personaPersonality) personaLines.push(`- Tính cách: ${input.personaPersonality}`)
  if (input.personaGoal)
    personaLines.push(`- Mục tiêu của nhân vật vai diễn (để hiểu áp lực): ${input.personaGoal}`)
  const personaText = personaLines.join('\n') || '(không có)'

  return `Tình huống:
${situationText}

Nhân vật vai diễn (persona AI):
${personaText}

Mục tiêu Người luyện tập phải thể hiện:
${userGoalLines}

Tóm tắt profile của Người luyện tập:
${input.profileSummary}

Transcript gần đây:
${transcript || '(trống)'}

Lượt cần đánh giá (tin cuối của [Người luyện tập]):
${clipMessage(input.userMessage)}

Hãy chấm theo tiêu chí:
- Đúng thì công nhận bằng một nhận xét cụ thể, có bám vào áp lực persona tạo ra.
- Yếu thì chỉ ra đúng chỗ cần sửa.
- Nếu mạnh, ưu tiên hướng tư duy + tip.
- Nếu yếu, ưu tiên rewrite + tip.
- Tuyệt đối không dùng câu rỗng kiểu "bạn làm tốt" một mình.`
}

function normalizeMessageFeedbackResult(raw: Partial<MessageFeedbackResult>): MessageFeedbackResult {
  const blocks = sanitizeMessageFeedbackBlocks(raw.blocks).slice(0, MAX_BLOCKS)
  const severity = (raw.severity === 1 || raw.severity === 2 || raw.severity === 3) ? raw.severity : 2
  const issue = typeof raw.issue === 'string' ? raw.issue.trim() : ''
  return {
    needs_feedback: raw.needs_feedback !== false || blocks.length > 0,
    severity,
    issue,
    blocks,
  }
}

function clipMessage(content: string): string {
  const trimmed = content.trim()
  if (trimmed.length <= MAX_MESSAGE_CHARS) return trimmed
  return `${trimmed.slice(0, MAX_MESSAGE_CHARS)}...`
}
