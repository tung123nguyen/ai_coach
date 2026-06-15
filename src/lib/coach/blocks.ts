/**
 * Session-end Coach Agent block schema.
 *
 * Message feedback blocks live separately in
 * `src/lib/ai/message-feedback-blocks.ts` to keep them out of the session-end
 * coach pipeline and out of client bundles that would otherwise pull the
 * inference runtime in.
 *
 * Adding a new block type:
 *   1. Add the variant here.
 *   2. Update the LLM prompt in `nodes/generate.ts` to describe + allow it.
 *   3. Add a render branch in the feedback UI component.
 *   4. Update `sanitizeFeedbackBlocks` below.
 */

export type FeedbackBlock =
  | {
      type: 'highlight'
      message_index: number
      quote: string
      reason: string
    }
  | {
      type: 'rewrite'
      message_index: number
      original: string
      better: string
      reason: string
    }
  | {
      type: 'pattern_callout'
      pattern: string
      sessions_seen: number
      explanation: string
    }
  | {
      type: 'mental_model'
      title: string
      framework: string
      example?: string
    }
  | {
      type: 'exercise'
      instruction: string
      when_to_apply: string
    }
  | {
      type: 'tip'
      content: string
    }

export type FeedbackBlockType = FeedbackBlock['type']

const FEEDBACK_BLOCK_TYPES: ReadonlySet<FeedbackBlockType> = new Set([
  'highlight',
  'rewrite',
  'pattern_callout',
  'mental_model',
  'exercise',
  'tip',
])

// LLM output is untrusted. Drop blocks that don't match the schema; never throw.
export function sanitizeFeedbackBlocks(raw: unknown): FeedbackBlock[] {
  if (!Array.isArray(raw)) return []
  const out: FeedbackBlock[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const b = item as Record<string, unknown>
    const type = b.type
    if (typeof type !== 'string' || !FEEDBACK_BLOCK_TYPES.has(type as FeedbackBlockType)) continue

    switch (type) {
      case 'highlight':
        if (isStr(b.quote) && isStr(b.reason) && isInt(b.message_index)) {
          out.push({
            type: 'highlight',
            message_index: b.message_index,
            quote: b.quote,
            reason: b.reason,
          })
        }
        break
      case 'rewrite':
        if (isStr(b.original) && isStr(b.better) && isStr(b.reason) && isInt(b.message_index)) {
          out.push({
            type: 'rewrite',
            message_index: b.message_index,
            original: b.original,
            better: b.better,
            reason: b.reason,
          })
        }
        break
      case 'pattern_callout':
        if (isStr(b.pattern) && isStr(b.explanation) && isInt(b.sessions_seen)) {
          out.push({
            type: 'pattern_callout',
            pattern: b.pattern,
            sessions_seen: b.sessions_seen,
            explanation: b.explanation,
          })
        }
        break
      case 'mental_model':
        if (isStr(b.title) && isStr(b.framework)) {
          out.push({
            type: 'mental_model',
            title: b.title,
            framework: b.framework,
            ...(isStr(b.example) ? { example: b.example } : {}),
          })
        }
        break
      case 'exercise':
        if (isStr(b.instruction) && isStr(b.when_to_apply)) {
          out.push({
            type: 'exercise',
            instruction: b.instruction,
            when_to_apply: b.when_to_apply,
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
