/**
 * Message feedback block schema. Pure types + sanitizer — no OpenAI
 * imports — so client components can render feedback cards without pulling the
 * inference runtime into the browser bundle.
 */

export type MessageFeedbackBlock =
  | {
      type: 'rewrite'
      better: string
      angle: string
    }
  | {
      type: 'thinking_direction'
      content: string
    }
  | {
      type: 'pattern_nudge'
      pattern: string
      sessions_seen: number
      explanation: string
    }
  | {
      type: 'tip'
      content: string
    }

export type MessageFeedbackBlockType = MessageFeedbackBlock['type']

const MESSAGE_FEEDBACK_BLOCK_TYPES: ReadonlySet<MessageFeedbackBlockType> = new Set([
  'rewrite',
  'thinking_direction',
  'pattern_nudge',
  'tip',
])

export function sanitizeMessageFeedbackBlocks(raw: unknown): MessageFeedbackBlock[] {
  if (!Array.isArray(raw)) return []
  const out: MessageFeedbackBlock[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const b = item as Record<string, unknown>
    const type = b.type
    if (typeof type !== 'string' || !MESSAGE_FEEDBACK_BLOCK_TYPES.has(type as MessageFeedbackBlockType)) continue

    switch (type) {
      case 'rewrite':
        if (isStr(b.better) && isStr(b.angle)) {
          out.push({ type: 'rewrite', better: b.better, angle: b.angle })
        }
        break
      case 'thinking_direction':
        if (isStr(b.content)) {
          out.push({ type: 'thinking_direction', content: b.content })
        }
        break
      case 'pattern_nudge':
        if (isStr(b.pattern) && isStr(b.explanation) && isInt(b.sessions_seen)) {
          out.push({
            type: 'pattern_nudge',
            pattern: b.pattern,
            sessions_seen: b.sessions_seen,
            explanation: b.explanation,
          })
        }
        break
      case 'tip':
        if (isStr(b.content)) {
          out.push({ type: 'tip', content: b.content })
        }
        break
    }
  }
  return out
}

function isStr(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0
}
function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v)
}
