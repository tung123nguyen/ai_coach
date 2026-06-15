import type { SupabaseClient } from '@supabase/supabase-js'
import { after } from 'next/server'
import { MODELS } from '@/lib/ai/openai'
import { embedTexts, invokeJsonTask } from '@/lib/ai/runtime'
import { createServiceClient } from '@/lib/supabase/service'
import { sanitizeFeedbackBlocks } from './blocks'
import type { FeedbackResult, TranscriptItem } from './types'
import type { Persona, SessionJudgeResult } from '@/lib/types'

const TABLE = 'coach_memory_items'
const MAX_RETRIEVED_ROWS = 160
const MAX_CONTEXT_ITEMS = 5
const MAX_CAPTURED_ITEMS = 5
const MAX_CAPTURE_TEXT_CHARS = 360

export type CoachMemoryKind =
  | 'session_summary'
  | 'preference'
  | 'pattern'
  | 'fact'
  | 'goal'
  | 'boundary'

export type CoachMemoryRow = {
  id: string
  user_id: string
  source_session_id: string
  memory_type: CoachMemoryKind
  title: string
  summary: string
  content: string
  tags: string[]
  importance: number
  confidence: number
  embedding: number[] | null
  raw: Record<string, unknown>
  created_at?: string
  updated_at?: string
  access_count?: number
  last_accessed_at?: string | null
}

type MemoryCapturePayload = {
  session_summary: {
    title: string
    summary: string
    content: string
    tags?: string[]
    importance?: number
    confidence?: number
  }
  memories: Array<{
    kind: CoachMemoryKind
    title: string
    summary: string
    content: string
    tags?: string[]
    importance?: number
    confidence?: number
  }>
}

export type SemanticMemoryContext = {
  items: CoachMemoryRow[]
  context: string
}

type RetrieveInput = {
  userId: string
  query: string
  client?: SupabaseClient
  limit?: number
  topK?: number
}

type CaptureInput = {
  userId: string
  sessionId: string
  transcript: TranscriptItem[]
  situationName: string
  situationDescription: string
  persona: Persona
  user_goal: string
  profileSummary: string
  judge: SessionJudgeResult | null
  feedback: FeedbackResult | null
  client?: SupabaseClient
}

const CAPTURE_SYSTEM = `Bạn là semantic memory writer cho Coach Agent.
Nhiệm vụ: trích xuất trí nhớ dài hạn, tái sử dụng qua nhiều session.

Chỉ ghi memory nếu nó có ích cho các session sau.
- Không ghi chi tiết vụn vặt, câu xã giao, hoặc thứ chỉ đúng cho một lượt chat.
- Ưu tiên: sở thích, thói quen, pattern lặp lại, giới hạn, mục tiêu, bối cảnh cá nhân quan trọng, điều đang cải thiện, điều cần tránh.
- session_summary phải là bản tóm tắt ngắn nhưng đủ để người đọc hiểu session vừa rồi nói về gì.
- memory item phải độc lập, ngắn, hữu ích, và có thể truy hồi sau này.
- Nếu không có memory thật sự mới, vẫn trả session_summary và 0-2 item tốt nhất.

Output JSON:
{
  "session_summary": {
    "title": "ngắn gọn",
    "summary": "1-2 câu",
    "content": "tóm tắt đầy đủ hơn, nhưng vẫn ngắn",
    "tags": ["tag1", "tag2"],
    "importance": 5,
    "confidence": 5
  },
  "memories": [
    {
      "kind": "preference | pattern | fact | goal | boundary",
      "title": "ngắn gọn",
      "summary": "1 câu",
      "content": "1-2 câu",
      "tags": ["tag1", "tag2"],
      "importance": 1-5,
      "confidence": 1-5
    }
  ]
}`

export function buildSemanticMemoryQuery(input: {
  situationName?: string
  situationDescription?: string
  personaName?: string
  user_goal?: string
  profileSummary?: string
  transcript?: TranscriptItem[]
  currentMessage?: string
}): string {
  const userGoalLine = input.user_goal ? input.user_goal.trim() : ''

  const transcriptTail =
    input.transcript && input.transcript.length > 0
      ? input.transcript
          .slice(-6)
          .map((m) => `${m.sender === 'ai' ? 'AI' : 'User'}: ${clip(m.content)}`)
          .join(' | ')
      : ''

  return [
    input.situationName ? `Situation: ${input.situationName}` : '',
    input.situationDescription ? `Description: ${clip(input.situationDescription)}` : '',
    input.personaName ? `Persona: ${input.personaName}` : '',
    userGoalLine ? `User goal: ${userGoalLine}` : '',
    input.profileSummary ? `Profile: ${clip(input.profileSummary, 900)}` : '',
    transcriptTail ? `Recent session: ${transcriptTail}` : '',
    input.currentMessage ? `Current message: ${clip(input.currentMessage)}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export async function retrieveSemanticMemoryContext(
  input: RetrieveInput,
): Promise<SemanticMemoryContext> {
  const query = input.query.trim()
  if (!query) {
    return { items: [], context: '' }
  }

  const client = input.client ?? createServiceClient()
  const rows = await fetchMemoryRows(client, input.userId, input.limit ?? MAX_RETRIEVED_ROWS)
  if (rows.length === 0) {
    return { items: [], context: '' }
  }

  const [queryEmbedding] = await embedTexts([query])
  const scored = rows
    .map((row) => ({
      row,
      score: scoreMemory(query, queryEmbedding, row),
    }))
    .filter((item) => item.score > 0.12)
    .sort((a, b) => b.score - a.score || recencySort(b.row, a.row))
    .slice(0, input.topK ?? MAX_CONTEXT_ITEMS)

  const items = scored.map((item) => item.row)
  return {
    items,
    context: formatMemoryContext(scored),
  }
}

export async function captureSemanticMemoriesFromSession(
  input: CaptureInput,
): Promise<void> {
  const client = input.client ?? createServiceClient()
  const transcript = input.transcript.slice(-40)
  const feedbackBlocks = input.feedback ? sanitizeFeedbackBlocks(input.feedback.blocks) : []

  const userPrompt = buildCapturePrompt({
    ...input,
    transcript,
    feedbackBlocks,
  })

  const { value: parsed } = await invokeJsonTask<Partial<MemoryCapturePayload>>(
    {
      agent: 'coach.memory.capture',
      model: MODELS.feedback,
      messages: [
        { role: 'system', content: CAPTURE_SYSTEM },
        { role: 'user', content: userPrompt },
      ],
      maxTokens: 1300,
      temperature: 0.2,
    },
    {},
  )

  const payload = normalizeCapturePayload(parsed, {
    transcript,
    feedbackBlocks,
    situationName: input.situationName,
    situationDescription: input.situationDescription,
    persona: input.persona,
    user_goal: input.user_goal,
    profileSummary: input.profileSummary,
    judge: input.judge,
  })

  const rows = buildMemoryRows(input, payload)
  if (rows.length === 0) {
    return
  }

  const embeddings = await embedTexts(rows.map((row) => memoryTextForEmbedding(row)))
  await client.from(TABLE).delete().eq('user_id', input.userId).eq('source_session_id', input.sessionId)

  const insertRows = rows.map((row, index) => ({
    user_id: input.userId,
    source_session_id: input.sessionId,
    memory_type: row.memory_type,
    title: row.title,
    summary: row.summary,
    content: row.content,
    tags: row.tags,
    importance: row.importance,
    confidence: row.confidence,
    embedding: embeddings[index] ?? [],
    raw: row.raw,
  }))

  const { error } = await client.from(TABLE).insert(insertRows)
  if (error) {
    console.error('[coach.semantic_memory] insert failed:', error)
  }
}

export function scheduleSemanticMemoryCapture(input: CaptureInput): void {
  after(async () => {
    try {
      await captureSemanticMemoriesFromSession(input)
    } catch (error) {
      console.error('[coach.semantic_memory] background capture failed:', error)
    }
  })
}

function buildCapturePrompt(input: CaptureInput & {
  transcript: TranscriptItem[]
  feedbackBlocks: FeedbackResult['blocks']
}): string {
  const userGoalText = input.user_goal?.trim() ? input.user_goal.trim() : '(không có)'

  const transcriptText = input.transcript
    .map((m, i) => `${i + 1}. ${m.sender === 'ai' ? 'AI' : 'User'}: ${clip(m.content)}`)
    .join('\n')

  const feedbackText =
    input.feedbackBlocks.length === 0
      ? '(không có)'
      : input.feedbackBlocks
          .map((block, index) => `- #${index + 1}: ${JSON.stringify(block)}`)
          .join('\n')

  return `Situation:
${input.situationName}
${input.situationDescription ? `Description: ${input.situationDescription}` : ''}

Persona:
- name: ${input.persona.name}
- age: ${input.persona.age}
- background: ${input.persona.background}
- personality: ${input.persona.personality}
- goal: ${input.persona.goal || '(không có)'}

User goal:
${userGoalText}

Profile summary:
${input.profileSummary}

Judge:
${input.judge ? JSON.stringify(input.judge) : '(không có)'}

Feedback blocks:
${feedbackText}

Transcript:
${transcriptText}

Trả JSON theo format yêu cầu.`
}

function normalizeCapturePayload(
  raw: Partial<MemoryCapturePayload>,
  input: {
    transcript: TranscriptItem[]
    feedbackBlocks: FeedbackResult['blocks']
    situationName: string
    situationDescription: string
    persona: Persona
    user_goal: string
    profileSummary: string
    judge: SessionJudgeResult | null
  },
): MemoryCapturePayload {
  const sessionSummary = raw.session_summary && isNonEmpty(raw.session_summary.title)
    ? {
        title: raw.session_summary.title.trim(),
        summary: ensureShort(raw.session_summary.summary ?? raw.session_summary.content),
        content: raw.session_summary.content?.trim() || raw.session_summary.summary?.trim() || fallbackSessionSummary(input),
        tags: normalizeTags(raw.session_summary.tags, ['session_summary', 'coach']),
        importance: clampMemoryScore(raw.session_summary.importance ?? 5, 5),
        confidence: clampMemoryScore(raw.session_summary.confidence ?? 4, 4),
      }
    : {
        title: `${input.situationName || 'Session'} summary`,
        summary: fallbackSessionSummary(input),
        content: fallbackSessionSummary(input),
        tags: ['session_summary', 'coach'],
        importance: 5,
        confidence: 3,
      }

  const memories = sanitizeMemories(raw.memories).slice(0, MAX_CAPTURED_ITEMS)
  return { session_summary: sessionSummary, memories }
}

function sanitizeMemories(raw: unknown): MemoryCapturePayload['memories'] {
  if (!Array.isArray(raw)) return []
  const out: MemoryCapturePayload['memories'] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const kind = row.kind
    if (
      kind !== 'preference' &&
      kind !== 'pattern' &&
      kind !== 'fact' &&
      kind !== 'goal' &&
      kind !== 'boundary'
    ) {
      continue
    }
    if (!isNonEmpty(row.title) || !isNonEmpty(row.summary) || !isNonEmpty(row.content)) continue
    out.push({
      kind,
      title: row.title.trim(),
      summary: ensureShort(row.summary),
      content: row.content.trim(),
      tags: normalizeTags(row.tags),
      importance: clampMemoryScore(row.importance ?? 3, 3),
      confidence: clampMemoryScore(row.confidence ?? 3, 3),
    })
  }
  return out
}

function buildMemoryRows(
  input: CaptureInput,
  payload: MemoryCapturePayload,
): Array<{
  memory_type: CoachMemoryKind
  title: string
  summary: string
  content: string
  tags: string[]
  importance: number
  confidence: number
  raw: Record<string, unknown>
}> {
  const rows = [
    {
      memory_type: 'session_summary' as const,
      title: payload.session_summary.title,
      summary: payload.session_summary.summary,
      content: payload.session_summary.content,
      tags: payload.session_summary.tags ?? ['session_summary', 'coach'],
      importance: payload.session_summary.importance ?? 5,
      confidence: payload.session_summary.confidence ?? 4,
      raw: {
        source: 'session_summary',
        situation_name: input.situationName,
        situation_description: input.situationDescription,
        transcript_length: input.transcript.length,
      },
    },
    ...payload.memories.map((memory) => ({
      memory_type: memory.kind,
      title: memory.title,
      summary: memory.summary,
      content: memory.content,
      tags: memory.tags ?? [],
      importance: memory.importance ?? 3,
      confidence: memory.confidence ?? 3,
      raw: {
        source: 'memory_item',
        kind: memory.kind,
      },
    })),
  ]

  return rows
}

async function fetchMemoryRows(
  client: SupabaseClient,
  userId: string,
  limit: number,
): Promise<CoachMemoryRow[]> {
  const { data } = await client
    .from(TABLE)
    .select(
      'id, user_id, source_session_id, memory_type, title, summary, content, tags, importance, confidence, embedding, raw, created_at, updated_at, access_count, last_accessed_at',
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)

  return (data ?? []).map((row) => normalizeRow(row as Record<string, unknown>))
}

function normalizeRow(raw: Record<string, unknown>): CoachMemoryRow {
  return {
    id: String(raw.id ?? ''),
    user_id: String(raw.user_id ?? ''),
    source_session_id: String(raw.source_session_id ?? ''),
    memory_type: normalizeMemoryKind(raw.memory_type),
    title: isNonEmpty(raw.title) ? raw.title.trim() : '',
    summary: isNonEmpty(raw.summary) ? raw.summary.trim() : '',
    content: isNonEmpty(raw.content) ? raw.content.trim() : '',
    tags: normalizeTags(raw.tags),
    importance: clampMemoryScore(raw.importance ?? 1, 1),
    confidence: clampMemoryScore(raw.confidence ?? 1, 1),
    embedding: normalizeEmbedding(raw.embedding),
    raw: isRecord(raw.raw) ? raw.raw : {},
    created_at: asOptionalString(raw.created_at),
    updated_at: asOptionalString(raw.updated_at),
    access_count: typeof raw.access_count === 'number' ? raw.access_count : 0,
    last_accessed_at: asOptionalString(raw.last_accessed_at),
  }
}

function scoreMemory(query: string, queryEmbedding: number[], row: CoachMemoryRow): number {
  const embeddingScore =
    queryEmbedding.length > 0 && row.embedding && row.embedding.length === queryEmbedding.length
      ? cosineSimilarity(queryEmbedding, row.embedding)
      : 0
  const textScore = lexicalSimilarity(query, `${row.title} ${row.summary} ${row.content} ${row.tags.join(' ')}`)
  const recencyScore = recencyBoost(row.created_at)
  const importanceScore = clamp01((row.importance ?? 1) / 5) * 0.08
  return embeddingScore * 0.7 + textScore * 0.2 + recencyScore * 0.08 + importanceScore
}

function formatMemoryContext(scored: Array<{ row: CoachMemoryRow; score: number }>): string {
  if (scored.length === 0) return ''
  return [
    '<semantic_memory>',
    'Relevant long-term memory from previous sessions:',
    ...scored.map((item, index) => {
      const row = item.row
      return `- Memory ${index + 1} [${row.memory_type}] ${row.title}: ${clip(row.summary || row.content, MAX_CAPTURE_TEXT_CHARS)}`
    }),
    '</semantic_memory>',
  ].join('\n')
}

function memoryTextForEmbedding(row: {
  title: string
  summary: string
  content: string
  tags: string[]
}): string {
  return [row.title, row.summary, row.content, row.tags.join(', ')].filter(Boolean).join('\n')
}

function fallbackSessionSummary(input: {
  situationName: string
  situationDescription: string
  transcript: TranscriptItem[]
  feedbackBlocks: FeedbackResult['blocks']
  judge: SessionJudgeResult | null
}): string {
  const transcriptTail = input.transcript
    .slice(-8)
    .map((m) => `${m.sender === 'ai' ? 'AI' : 'User'}: ${clip(m.content, 120)}`)
    .join(' | ')
  const feedbackTail =
    input.feedbackBlocks.length > 0
      ? input.feedbackBlocks.slice(0, 3).map((block) => block.type).join(', ')
      : 'no-feedback'
  return `Session ${input.situationName || 'unknown'} about ${clip(input.situationDescription, 120)}. Transcript tail: ${transcriptTail || 'n/a'}. Feedback: ${feedbackTail}. Judge: ${input.judge?.verdict ?? 'n/a'}.`
}

function lexicalSimilarity(a: string, b: string): number {
  const tokensA = new Set(tokenize(a))
  const tokensB = new Set(tokenize(b))
  if (tokensA.size === 0 || tokensB.size === 0) return 0

  let intersection = 0
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1
  }
  return intersection / Math.max(tokensA.size, tokensB.size)
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u1ef9]+/giu, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3)
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  if (normA === 0 || normB === 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

function recencyBoost(createdAt?: string): number {
  if (!createdAt) return 0
  const ageMs = Date.now() - new Date(createdAt).getTime()
  if (!Number.isFinite(ageMs) || ageMs <= 0) return 0.08
  const ageDays = ageMs / (24 * 60 * 60 * 1000)
  return clamp01(1 - ageDays / 180) * 0.08
}

function normalizeMemoryKind(raw: unknown): CoachMemoryKind {
  if (
    raw === 'session_summary' ||
    raw === 'preference' ||
    raw === 'pattern' ||
    raw === 'fact' ||
    raw === 'goal' ||
    raw === 'boundary'
  ) {
    return raw
  }
  return 'fact'
}

function normalizeTags(raw: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(raw)) return fallback
  const tags = raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
    .slice(0, 8)
  return tags.length > 0 ? tags : fallback
}

function normalizeEmbedding(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null
  const values = raw
    .map((item) => (typeof item === 'number' && Number.isFinite(item) ? item : null))
    .filter((item): item is number => item !== null)
  return values.length > 0 ? values : null
}

function clampMemoryScore(raw: unknown, fallback: number): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.trunc(raw) : fallback
  return Math.max(1, Math.min(5, n))
}

function ensureShort(text: string | undefined): string {
  return clip(text?.trim() || '', 160)
}

function clip(text: string, max = MAX_CAPTURE_TEXT_CHARS): string {
  const trimmed = text.trim()
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max)}...`
}

function isNonEmpty(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function asOptionalString(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n))
}

function recencySort(a: CoachMemoryRow, b: CoachMemoryRow): number {
  const aTime = a.created_at ? new Date(a.created_at).getTime() : 0
  const bTime = b.created_at ? new Date(b.created_at).getTime() : 0
  return bTime - aTime
}
