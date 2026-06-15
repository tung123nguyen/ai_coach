import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { analyzeConversation } from '@/lib/coach/analyzer'
import type { CoachLogItem, TranscriptItem } from '@/lib/coach/types'
import type { Difficulty } from '@/lib/types'
import SituationDetailClient, {
  type SituationSummary,
  type SessionHistoryRow,
} from '@/components/situation/situation-detail-client'

interface Props {
  params: Promise<{ situationId: string }>
}

export default async function SituationDetailPage({ params }: Props) {
  const { situationId } = await params
  const { user, supabase } = await requireUser()

  const [{ data: situation }, { data: sessionsRaw }] = await Promise.all([
    supabase
      .from('situations')
      .select('id, name, description, difficulty, category, image_situation, persona_data, created_by')
      .eq('id', situationId)
      .single(),
    supabase
      .from('sessions')
      .select('*')
      .eq('user_id', user.id)
      .eq('situation_id', situationId)
      .order('started_at', { ascending: false }),
  ])

  if (!situation) notFound()

  const sessions = sessionsRaw ?? []
  const activeSession = sessions.find(s => s.status === 'active') ?? null
  const sessionIds = sessions.map(s => s.id)

  // Fetch messages + coach_logs + feedbacks for these sessions in parallel
  // (skip if no sessions yet).
  let msgsBySession = new Map<string, TranscriptItem[]>()
  let msgSpanBySession = new Map<string, { first: string; last: string }>()
  let logsBySession = new Map<string, CoachLogItem[]>()
  let feedbackSet = new Set<string>()

  if (sessionIds.length > 0) {
    const [{ data: messagesRaw }, { data: coachLogsRaw }, { data: feedbacksRaw }] = await Promise.all([
      supabase
        .from('messages')
        .select('id, session_id, sender, content, created_at')
        .in('session_id', sessionIds),
      supabase
        .from('coach_logs')
        .select('session_id, message_id, severity, issue')
        .in('session_id', sessionIds),
      supabase
        .from('feedbacks')
        .select('session_id')
        .in('session_id', sessionIds),
    ])

    msgsBySession = new Map()
    msgSpanBySession = new Map()
    for (const m of messagesRaw ?? []) {
      const sid = m.session_id as string
      const arr = msgsBySession.get(sid) ?? []
      arr.push({
        id: m.id as string,
        sender: m.sender as 'user' | 'ai',
        content: m.content as string,
      })
      msgsBySession.set(sid, arr)

      const ts = m.created_at as string
      const span = msgSpanBySession.get(sid)
      if (!span) {
        msgSpanBySession.set(sid, { first: ts, last: ts })
      } else {
        if (ts < span.first) span.first = ts
        if (ts > span.last) span.last = ts
      }
    }

    logsBySession = new Map()
    for (const l of coachLogsRaw ?? []) {
      const arr = logsBySession.get(l.session_id as string) ?? []
      arr.push({
        message_id: l.message_id as string,
        severity: l.severity as number,
        issue: l.issue as string,
        suggestions: [],
        explanation: '',
      })
      logsBySession.set(l.session_id as string, arr)
    }

    feedbackSet = new Set((feedbacksRaw ?? []).map(f => f.session_id as string))
  }

  const sessionRows: SessionHistoryRow[] = sessions.map(s => {
    const transcript = msgsBySession.get(s.id) ?? []
    const logs = logsBySession.get(s.id) ?? []
    const metrics = analyzeConversation(transcript, logs)
    const startedAt = s.started_at as string
    const endedAt = s.ended_at as string | null
    const span = msgSpanBySession.get(s.id)
    const durationMin = (() => {
      if (span && span.first !== span.last) {
        return Math.max(1, Math.round((new Date(span.last).getTime() - new Date(span.first).getTime()) / 60000))
      }
      if (endedAt) {
        return Math.max(1, Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60000))
      }
      return null
    })()
    return {
      id: s.id,
      status: s.status as 'active' | 'ended',
      startedAt,
      durationMin,
      userMessageCount: metrics.user_message_count,
      coachInterventions: metrics.coach_interventions,
      hasFeedback: feedbackSet.has(s.id),
      judgeResult: (s as { judge_result?: SessionHistoryRow['judgeResult'] | null }).judge_result ?? null,
    }
  })

  const personaData = (situation.persona_data ?? {}) as { name?: string; age?: number }

  const situationSummary: SituationSummary = {
    id: situation.id as string,
    name: (situation.name as string) ?? 'Tình huống',
    description: (situation.description as string) ?? '',
    difficulty: (situation.difficulty as Difficulty) ?? 'easy',
    category: (situation.category as string) ?? '',
    image: (situation.image_situation as string | null) ?? null,
    personaName: personaData.name ?? 'AI',
    personaAge: personaData.age ?? null,
    isCustom: !!situation.created_by,
    personaOpener: (personaData as { opener?: string | null }).opener ?? null,
  }

  return (
    <SituationDetailClient
      situation={situationSummary}
      activeSessionId={activeSession?.id ?? null}
      sessions={sessionRows}
    />
  )
}
