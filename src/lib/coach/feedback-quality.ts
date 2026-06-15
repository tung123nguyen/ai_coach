import type { FeedbackBlock } from './blocks'
import type { TranscriptItem } from './types'

const MIN_QUOTE_CHARS = 12
const MIN_QUOTE_WORDS = 3
const MIN_REWRITE_BETTER_CHARS = 24
const MIN_REASON_CHARS = 18
const MIN_EXPLANATION_CHARS = 18
const MIN_TIP_CHARS = 18
const MIN_FRAMEWORK_CHARS = 24
const MIN_INSTRUCTION_CHARS = 18
const MIN_WHEN_TO_APPLY_CHARS = 10

const SHORT_TOKEN_BLACKLIST = new Set([
  'k',
  'kk',
  'ok',
  'oke',
  'okay',
  'uh',
  'uhm',
  'ừ',
  'ừm',
  'dạ',
  'vâng',
  'ừa',
  'hm',
  'hmm',
  'được',
  'đc',
])

export function pruneFeedbackBlocks(
  blocks: FeedbackBlock[],
  transcript: TranscriptItem[],
): FeedbackBlock[] {
  const out: FeedbackBlock[] = []
  const seen = new Set<string>()

  for (const block of blocks) {
    if (!isBlockUseful(block, transcript)) continue

    const normalized = normalizeFeedbackBlock(block)
    const key = stableKey(normalized)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(normalized)
  }

  return out.slice(0, 5)
}

function isBlockUseful(block: FeedbackBlock, transcript: TranscriptItem[]): boolean {
  switch (block.type) {
    case 'highlight':
      return isValidIndexedQuote(block.message_index, block.quote, transcript) &&
        isSubstantiveText(block.reason, MIN_REASON_CHARS)
    case 'rewrite':
      return isValidIndexedQuote(block.message_index, block.original, transcript) &&
        isSubstantiveText(block.better, MIN_REWRITE_BETTER_CHARS) &&
        isSubstantiveText(block.reason, MIN_REASON_CHARS) &&
        normalizeLoose(block.original) !== normalizeLoose(block.better)
    case 'pattern_callout':
      return isSubstantiveText(block.pattern, 3) &&
        block.sessions_seen > 0 &&
        isSubstantiveText(block.explanation, MIN_EXPLANATION_CHARS)
    case 'mental_model':
      return isSubstantiveText(block.title, 3) &&
        isSubstantiveText(block.framework, MIN_FRAMEWORK_CHARS)
    case 'exercise':
      return isSubstantiveText(block.instruction, MIN_INSTRUCTION_CHARS) &&
        isSubstantiveText(block.when_to_apply, MIN_WHEN_TO_APPLY_CHARS)
    case 'tip':
      return isSubstantiveText(block.content, MIN_TIP_CHARS)
  }
}

function normalizeFeedbackBlock(block: FeedbackBlock): FeedbackBlock {
  switch (block.type) {
    case 'highlight':
      return {
        ...block,
        reason: normalizePerspective(block.reason),
      }
    case 'rewrite':
      return {
        ...block,
        better: normalizePerspective(block.better),
        reason: normalizePerspective(block.reason),
      }
    case 'pattern_callout':
      return {
        ...block,
        explanation: normalizePerspective(block.explanation),
      }
    case 'mental_model':
      return {
        ...block,
        title: normalizePerspective(block.title),
        framework: normalizePerspective(block.framework),
        ...(block.example ? { example: normalizePerspective(block.example) } : {}),
      }
    case 'exercise':
      return {
        ...block,
        instruction: normalizePerspective(block.instruction),
        when_to_apply: normalizePerspective(block.when_to_apply),
      }
    case 'tip':
      return {
        ...block,
        content: normalizePerspective(block.content),
      }
  }
}

function isValidIndexedQuote(index: number, quote: string, transcript: TranscriptItem[]): boolean {
  const entry = transcript[index - 1]
  if (!entry) return false
  if (!isSubstantiveText(quote, MIN_QUOTE_CHARS)) return false
  const normalizedQuote = normalizeLoose(quote)
  const normalizedEntry = normalizeLoose(entry.content)
  if (!normalizedEntry.includes(normalizedQuote) && !normalizedQuote.includes(normalizedEntry)) {
    return false
  }
  return true
}

function isSubstantiveText(value: string, minChars: number): boolean {
  const text = value.trim()
  if (text.length < minChars) return false
  if (SHORT_TOKEN_BLACKLIST.has(normalizeLoose(text))) return false
  const words = text.split(/\s+/).filter(Boolean)
  return words.length >= Math.max(MIN_QUOTE_WORDS, Math.ceil(minChars / 4))
}

function normalizePerspective(text: string): string {
  return text
    .replace(/\bNgười dùng\b/gi, 'bạn')
    .replace(/\bUser\b/g, 'bạn')
    .replace(/\buser\b/g, 'bạn')
}

function normalizeLoose(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"'.!?,;:()[\]{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function stableKey(block: FeedbackBlock): string {
  switch (block.type) {
    case 'highlight':
      return `highlight:${block.message_index}:${normalizeLoose(block.quote)}:${normalizeLoose(block.reason)}`
    case 'rewrite':
      return `rewrite:${block.message_index}:${normalizeLoose(block.original)}:${normalizeLoose(block.better)}`
    case 'pattern_callout':
      return `pattern:${normalizeLoose(block.pattern)}:${block.sessions_seen}`
    case 'mental_model':
      return `model:${normalizeLoose(block.title)}:${normalizeLoose(block.framework)}`
    case 'exercise':
      return `exercise:${normalizeLoose(block.instruction)}:${normalizeLoose(block.when_to_apply)}`
    case 'tip':
      return `tip:${normalizeLoose(block.content)}`
  }
}
