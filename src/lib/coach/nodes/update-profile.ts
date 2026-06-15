import { MODELS } from '@/lib/ai/openai'
import { invokeJsonTask } from '@/lib/ai/runtime'
import { applyPatch, summarize as summarizeProfile } from '../profile'
import { summarizeMetrics } from '../analyzer'
import type { CoachState } from '../agent-state'
import type { ProfilePatch, Tendency, TendencyValue } from '../types'

const VALID_VALUES: ReadonlySet<TendencyValue> = new Set([
  'rarely', 'sometimes', 'often', 'low', 'medium', 'high',
])

const VIETNAMESE_LABELS: Record<string, string> = {
  answer_short: 'Trả lời quá ngắn',
  asks_followup: 'Biết hỏi tiếp',
  emotional_expression: 'Biểu lộ cảm xúc',
  one_sided_conversation: 'Trò chuyện một chiều',
  too_formal_for_context: 'Quá trang trọng',
  overexplains: 'Giải thích thừa',
  defensive_response: 'Phản ứng phòng thủ',
  topic_avoidance: 'Né chủ đề',
  clarity: 'Diễn đạt rõ ràng',
  empathy: 'Thấu cảm',
  engagement: 'Duy trì tương tác',
  composure: 'Giữ bình tĩnh',
  goal_pursuit: 'Theo đuổi mục tiêu',
  'general-coaching': 'Kỹ năng giao tiếp tổng quát',
}

const SYSTEM = `Bạn là long-term Coach memory updater. Nhiệm vụ: nhìn vào session vừa rồi (focus, metrics, transcript) và đề xuất cập nhật profile dài hạn của user.

NGUYÊN TẮC TUYỆT ĐỐI:
- CONSERVATIVE. Chỉ cập nhật khi có evidence rõ ràng từ chính session này.
- KHÔNG bịa pattern. Nếu không chắc → trả patch rỗng {}.
- Tendency value CHỈ được dùng: rarely | sometimes | often | low | medium | high.
- Tendency key PHẢI là nhãn tiếng Việt có dấu, ngắn gọn, hiển thị được trực tiếp trên UI.
- recurring_issues_add, recurring_issues_remove, improving_at_add, improving_at_remove PHẢI là các cụm tiếng Việt có dấu, ngắn gọn.
- last_session_focus PHẢI là cụm tiếng Việt có dấu, ngắn gọn, không dùng skill id/code tiếng Anh.
- Không trả về snake_case/kebab-case/code tiếng Anh như "answer_short", "asks_followup", "clarity", "goal_pursuit".

OUTPUT — JSON CHÍNH XÁC:
{
  "tendencies": {
    "<nhãn tiếng Việt>": { "value": "<one of allowed>", "evidence_count": 1 }
  },
  "recurring_issues_add": ["<cụm tiếng Việt>"],
  "recurring_issues_remove": [],
  "improving_at_add": [],
  "improving_at_remove": [],
  "last_session_focus": "<cụm tiếng Việt>"
}

Mọi field đều OPTIONAL. evidence_count luôn là 1 (chỉ session này); merge logic phía code sẽ tự cộng dồn.

KHÔNG markdown, KHÔNG text trước/sau JSON.`

function buildUserPrompt(state: CoachState): string {
  const judgeLines: string[] = []
  if (state.judgeResult) {
    judgeLines.push(`Judge verdict: ${state.judgeResult.verdict} (${state.judgeResult.score}/100)`)
    if (state.judgeResult.gaps && state.judgeResult.gaps.length > 0) {
      judgeLines.push(`Judge gaps: ${state.judgeResult.gaps.join('; ')}`)
    }
    if (state.judgeResult.skills && Object.keys(state.judgeResult.skills).length > 0) {
      const weak = Object.entries(state.judgeResult.skills)
        .filter(([, v]) => typeof v === 'number' && v < 50)
        .map(([k, v]) => `${k}=${v}`)
      if (weak.length > 0) {
        judgeLines.push(`Skill yếu (<50): ${weak.join(', ')}`)
      }
    }
  }
  const judgeBlock = judgeLines.length > 0 ? `\n\n${judgeLines.join('\n')}` : ''

  return `Focus session vừa rồi: ${state.focus.primary} (secondary: ${state.focus.secondary ?? 'none'})
Rationale: ${state.focus.rationale}

Metrics:
${summarizeMetrics(state.metrics)}

Profile hiện tại (dài hạn):
${summarizeProfile(state.profile)}${judgeBlock}

Đề xuất patch JSON. Nhớ: conservative, evidence rõ mới ghi.`
}

function sanitizePatch(raw: unknown): ProfilePatch {
  if (!raw || typeof raw !== 'object') return {}
  const r = raw as Record<string, unknown>

  const patch: ProfilePatch = {}

  if (r.tendencies && typeof r.tendencies === 'object') {
    const out: Record<string, Tendency> = {}
    for (const [key, val] of Object.entries(r.tendencies as Record<string, unknown>)) {
      const label = normalizeProfileLabel(key)
      if (!label) continue
      if (!val || typeof val !== 'object') continue
      const v = (val as { value?: unknown }).value
      if (typeof v !== 'string' || !VALID_VALUES.has(v as TendencyValue)) continue
      out[label] = { value: v as TendencyValue, evidence_count: 1 }
    }
    if (Object.keys(out).length > 0) patch.tendencies = out
  }

  patch.recurring_issues_add = stringArray(r.recurring_issues_add)
  patch.recurring_issues_remove = stringArray(r.recurring_issues_remove)
  patch.improving_at_add = stringArray(r.improving_at_add)
  patch.improving_at_remove = stringArray(r.improving_at_remove)

  if (typeof r.last_session_focus === 'string' && r.last_session_focus.trim()) {
    const label = normalizeProfileLabel(r.last_session_focus)
    if (label) patch.last_session_focus = label
  } else if (r.last_session_focus === null) {
    patch.last_session_focus = null
  }

  return patch
}

function stringArray(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined
  const cleaned = v
    .map((x) => (typeof x === 'string' ? normalizeProfileLabel(x) : null))
    .filter((x): x is string => Boolean(x))
  return cleaned.length > 0 ? cleaned : undefined
}

function normalizeProfileLabel(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')

  if (!trimmed) return null

  const mapped = VIETNAMESE_LABELS[raw.trim()] ?? VIETNAMESE_LABELS[trimmed.replace(/\s+/g, '_')]
  if (mapped) return mapped

  // Reject unknown raw code-like labels; Coach should emit Vietnamese UI labels.
  if (/^[a-z][a-z0-9_-]{1,50}$/i.test(raw.trim())) return null

  if (trimmed.length < 2 || trimmed.length > 80) return null
  if (!/\p{L}/u.test(trimmed)) return null
  return trimmed
}

export async function updateProfileNode(
  state: CoachState,
): Promise<Partial<CoachState>> {
  let patch: ProfilePatch = {}

  try {
    const { value: parsed } = await invokeJsonTask<Record<string, unknown>>(
      {
        agent: 'coach.memory',
        model: MODELS.feedback,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: buildUserPrompt(state) },
        ],
        maxTokens: 600,
        temperature: 0.2,
      },
      {},
    )
    patch = sanitizePatch(parsed)
    // Always set last_session_focus from the agent's chosen focus.
    if (patch.last_session_focus === undefined) {
      patch.last_session_focus =
        normalizeProfileLabel(state.focus.primary) ?? 'Kỹ năng giao tiếp tổng quát'
    }
  } catch (e) {
    // Non-fatal: profile just won't be updated this session.
    console.error('[coach.update_profile] failed, skipping update:', e)
    return {}
  }

  await applyPatch(state.userId, state.profile, patch, {
    incrementSession: true,
  })

  return {}
}
