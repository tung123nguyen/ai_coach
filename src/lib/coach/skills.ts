/**
 * Communication skill taxonomy — closed set of 5. Used by the judge to score
 * each session and by the profile to maintain an EMA per skill. Keep this list
 * stable; adding a new skill resets the long-term comparison baseline.
 */

export const SKILL_IDS = [
  'clarity',
  'empathy',
  'engagement',
  'composure',
  'goal_pursuit',
] as const

export type SkillId = (typeof SKILL_IDS)[number]

export const SKILL_LABELS: Record<SkillId, string> = {
  clarity: 'Rõ ràng',
  empathy: 'Đồng cảm',
  engagement: 'Chủ động',
  composure: 'Bình tĩnh',
  goal_pursuit: 'Đạt mục tiêu',
}

export const SKILL_DESCRIPTIONS: Record<SkillId, string> = {
  clarity:
    'Diễn đạt 1 ý chính rõ ràng, có cấu trúc (vấn đề → tác động → đề xuất), dùng ví dụ/số/hành vi cụ thể.',
  empathy:
    'Nhận biết và acknowledge cảm xúc/quan điểm đối phương trước khi push agenda; hỏi follow-up đúng chỗ.',
  engagement:
    'Chủ động chia sẻ thông tin, dẫn dắt cuộc trò chuyện, mở rộng chủ đề — không trả lời cộc lốc, không để đối phương phải gánh toàn bộ hội thoại.',
  composure:
    'Giữ tone bình tĩnh khi bị phản đối/căng; sửa được khi lỡ awkward mà không leo thang.',
  goal_pursuit:
    'Dẫn cuộc trò chuyện về mục tiêu của Người luyện tập mà không lan man; biết close khi đủ.',
}

export function isSkillId(value: unknown): value is SkillId {
  return typeof value === 'string' && (SKILL_IDS as readonly string[]).includes(value)
}
