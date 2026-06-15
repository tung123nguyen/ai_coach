import { MODELS } from './openai'
import { invokeJsonTask } from './runtime'
import type { Difficulty, Persona } from '@/lib/types'

const DIFFICULTY_HINT: Record<Difficulty, string> = {
  easy: 'Dễ — tình huống nhẹ nhàng, nhân vật dễ chịu',
  medium: 'Trung bình — có một chút căng thẳng hoặc awkward',
  hard: 'Khó — tình huống phức tạp, nhân vật có phản ứng khó đoán hoặc defensive',
}

export type GeneratedSituation = {
  name: string
  description: string
  category: string
  persona_data: Persona
  user_goal: string
}

export class SituationGeneratorError extends Error {
  constructor(
    message: string,
    public readonly status = 502,
  ) {
    super(message)
    this.name = 'SituationGeneratorError'
  }
}

const PARTNER_CATEGORY_MAP: Record<string, string> = {
  'Đồng nghiệp': 'work',
  'Cấp trên': 'work',
  'Bạn bè': 'social',
  'Người thân': 'social',
  'Hàng xóm': 'daily',
  'Người lạ': 'daily',
}

export function resolveCategory(partnerType: string): string {
  return PARTNER_CATEGORY_MAP[partnerType] ?? 'social'
}

const SYSTEM_PROMPT = `Bạn là chuyên gia thiết kế tình huống luyện giao tiếp tiếng Việt. Nhiệm vụ: từ mô tả tình huống của user, tạo ra một cấu trúc luyện tập hoàn chỉnh.

OUTPUT YÊU CẦU — JSON CHÍNH XÁC, không markdown, không text khác:

{
  "name": "Tên tình huống ngắn gọn (3-6 từ)",
  "description": "Mô tả tình huống rõ ràng, 1-2 câu, đủ context cho người chơi",
  "persona_data": {
    "name": "Tên người (Việt Nam)",
    "age": <số nguyên phù hợp vai>,
    "background": "1-2 câu background phù hợp với partner_type",
    "personality": "2-3 đặc điểm tính cách tự nhiên, có ảnh hưởng đến cách họ giao tiếp",
    "goal": "Mục tiêu của nhân vật trong cuộc trò chuyện này — HOẶC null nếu opener là null",
    "opener": "Câu mở đầu của NHÂN VẬT (AI) bằng tiếng Việt, 1-2 câu, KHÔNG phải câu chào hỏi nhàm — HOẶC null nếu trong tình huống này user phải là người mở lời trước"
  },
  "user_goal": "1-2 câu nêu rõ Người luyện tập cần thể hiện gì trong tình huống này. Gộp cả mục tiêu chính + 1-2 điểm phụ vào cùng 1 chuỗi."
}

QUY TẮC:
- Persona phải phù hợp với partner_type và tình huống
- persona_data.opener: chỉ điền khi tình huống tự nhiên có việc NHÂN VẬT (AI) chủ động mở lời trước (vd: sếp gọi user vào phòng, bạn nhắn tin trách móc, người yêu approach để nói chuyện). Nếu tình huống mà USER phải là người chủ động bắt chuyện (vd: user muốn xin tăng lương, user muốn xin lỗi, user muốn rủ đi chơi, user muốn từ chối lời mời), set persona_data.opener = null để user nhập tin nhắn đầu tiên.
- persona_data.goal và persona_data.opener phải đi theo cặp: nếu có opener thì bắt buộc có goal cụ thể của NHÂN VẬT; nếu opener = null thì goal cũng phải = null.
- Khi có persona_data.opener, nó phải tạo ra một khoảnh khắc awkward, căng thẳng hoặc thú vị — không phải "Xin chào!"
- user_goal là 1 chuỗi tiếng Việt 1-2 câu, đo lường được, không dùng list hoặc bullet, không xuống dòng. Gộp ý chính + phụ vào 1 chuỗi.
- difficulty ảnh hưởng đến mức độ phức tạp của tình huống và tính cách nhân vật
- Tiếng Việt tự nhiên, đúng văn phong
- OUTPUT: JSON valid duy nhất, KHÔNG wrap markdown`

export async function runSituationGenerator(params: {
  description: string
  partner_type: string
  difficulty: Difficulty
}): Promise<GeneratedSituation> {
  const { description, partner_type, difficulty } = params
  const category = resolveCategory(partner_type)

  try {
    const userPrompt = `Tạo tình huống luyện tập từ thông tin sau:

Mô tả tình huống: ${description}
Đối phương: ${partner_type}
Độ khó: ${difficulty.toUpperCase()} (${DIFFICULTY_HINT[difficulty]})

Tạo JSON theo format đã yêu cầu.`

    const { value: parsed } = await invokeJsonTask<Partial<GeneratedSituation>>(
      {
        agent: 'situation.generate',
        model: MODELS.chat,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
        maxTokens: 1000,
        temperature: 0.7,
      },
      {},
    )

    const persona = parsed.persona_data
    const userGoal = normalizeUserGoal(parsed.user_goal)

    if (
      !isNonEmptyString(parsed.name) ||
      !persona ||
      !isNonEmptyString(persona.name) ||
      typeof persona.age !== 'number' ||
      !Number.isFinite(persona.age) ||
      !isNonEmptyString(persona.background) ||
      !isNonEmptyString(persona.personality) ||
      !userGoal
    ) {
      throw new SituationGeneratorError(
        'AI chưa tạo được tình huống hợp lệ. Bạn thử mô tả cụ thể hơn một chút, ví dụ nêu rõ bối cảnh, đối phương và điều bạn muốn luyện.',
      )
    }

    const { opener, goal } = normalizePersonaOpeningPair(persona)

    const personaData: Persona = {
      ...persona,
      opener,
    }
    if (goal) {
      personaData.goal = goal
    } else {
      delete personaData.goal
    }

    return {
      name: parsed.name,
      description: parsed.description || description,
      category,
      persona_data: personaData,
      user_goal: userGoal,
    }
  } catch (e) {
    console.error('[situation_generator] error:', e)
    if (e instanceof SituationGeneratorError) {
      throw e
    }
    throw new SituationGeneratorError(
      'AI tạo tình huống đang tạm thời chưa sẵn sàng. Bạn thử lại sau ít phút nhé.',
      503,
    )
  }
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function normalizePersonaOpeningPair(persona: Partial<Persona>): Pick<Persona, 'opener' | 'goal'> {
  const openerRaw = persona.opener
  const opener =
    typeof openerRaw === 'string' && openerRaw.trim().length > 0
      ? openerRaw.trim()
      : null
  const goalRaw = persona.goal
  const goal =
    typeof goalRaw === 'string' && goalRaw.trim().length > 0
      ? goalRaw.trim()
      : null

  if (!opener || !goal) {
    return { opener: null }
  }

  return { opener, goal }
}

function normalizeUserGoal(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim()
  if (Array.isArray(raw)) {
    return raw
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .join('. ')
  }
  if (raw && typeof raw === 'object') {
    return Object.values(raw as Record<string, unknown>)
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean)
      .join('. ')
  }
  return ''
}
