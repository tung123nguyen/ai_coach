import { NextRequest, NextResponse } from 'next/server'
import { requireApiUser } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { traceRoute } from '@/lib/observability/route'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50

export type RecentSession = {
  id: string
  situation_id: string
  situation_name: string
  situation_image: string | null
  category: string
  persona_name: string
  status: 'active' | 'ended'
  started_at: string
  ended_at: string | null
  has_feedback: boolean
  judge_result: {
    verdict: 'pass' | 'fail'
    score: number
    reasoning: string
    strengths: string[]
    gaps: string[]
    smurfing_detected: boolean
    confidence: 'low' | 'medium' | 'high'
    evaluated_at: string
    model: string
  } | null
}

async function getHandler(req: NextRequest) {
  const auth = await requireApiUser()
  if (!auth.user) return auth.response
  const { user } = auth

  const url = new URL(req.url)
  const rawLimit = parseInt(url.searchParams.get('limit') ?? '', 10)
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, MAX_LIMIT)
      : DEFAULT_LIMIT

  const sb = createServiceClient()

  // Sessions for this user, newest first.
  const { data: sessionsRaw } = await sb
    .from('sessions')
    .select('*')
    .eq('user_id', user.id)
    .order('started_at', { ascending: false })
    .limit(limit)

  const sessions = sessionsRaw ?? []
  if (sessions.length === 0) {
    return NextResponse.json({ sessions: [] })
  }

  const situationIds = Array.from(new Set(sessions.map(s => s.situation_id as string)))
  const sessionIds = sessions.map(s => s.id as string)

  const [{ data: situationsRaw }, { data: feedbacksRaw }] = await Promise.all([
    sb
      .from('situations')
      .select('id, name, image_situation, category, persona_data')
      .in('id', situationIds),
    sb
      .from('feedbacks')
      .select('session_id')
      .in('session_id', sessionIds),
  ])

  const situationById = new Map<string, { name: string; image: string | null; category: string; personaName: string }>()
  for (const s of situationsRaw ?? []) {
    const persona = (s.persona_data ?? {}) as { name?: string }
    situationById.set(s.id as string, {
      name: (s.name as string) ?? 'Tình huống',
      image: (s.image_situation as string | null) ?? null,
      category: (s.category as string) ?? '',
      personaName: persona.name ?? 'AI',
    })
  }

  const feedbackSet = new Set((feedbacksRaw ?? []).map(f => f.session_id as string))

  const out: RecentSession[] = sessions.map(s => {
    const sit = situationById.get(s.situation_id as string)
    return {
      id: s.id as string,
      situation_id: s.situation_id as string,
      situation_name: sit?.name ?? 'Tình huống',
      situation_image: sit?.image ?? null,
      category: sit?.category ?? '',
      persona_name: sit?.personaName ?? 'AI',
      status: s.status as 'active' | 'ended',
      started_at: s.started_at as string,
      ended_at: (s.ended_at as string | null) ?? null,
      has_feedback: feedbackSet.has(s.id as string),
      judge_result: (s.judge_result as RecentSession['judge_result']) ?? null,
    }
  })

  return NextResponse.json({ sessions: out })
}

export const GET = traceRoute('api/sessions/recent', getHandler)
