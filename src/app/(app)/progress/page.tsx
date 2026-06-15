import { requireUser } from '@/lib/auth'
import { getProfile } from '@/lib/coach/profile'
import { analyzeConversation } from '@/lib/coach/analyzer'
import type { CoachLogItem, TranscriptItem } from '@/lib/coach/types'
import ProgressDashboard, { type SessionRow } from '@/components/progress/progress-dashboard'

const SESSION_LIMIT = 20

export default async function ProgressPage() {
  const { user, supabase } = await requireUser()

  const profile = await getProfile(user.id, supabase)

  // Pull recent sessions + their messages, coach_logs, feedbacks in parallel.
  const { data: sessionsRaw } = await supabase
    .from('sessions')
    .select('*')
    .eq('user_id', user.id)
    .order('started_at', { ascending: false })
    .limit(SESSION_LIMIT)

  const sessions = sessionsRaw ?? []
  const sessionIds = sessions.map(s => s.id)

  if (sessionIds.length === 0) {
    return (
      <ProgressDashboard
        sessionCount={0}
        totalMinutes={0}
        sessionsLast7Days={0}
        avgInterventions={0}
        profile={profile}
      />
    )
  }

  const situationIds = Array.from(new Set(sessions.map(s => s.situation_id)))

  const [
    { data: messagesRaw },
    { data: coachLogsRaw },
    { data: feedbacksRaw },
    { data: situationsRaw },
  ] = await Promise.all([
    supabase
      .from('messages')
      .select('id, session_id, sender, content, created_at')
      .in('session_id', sessionIds),
    supabase
      .from('coach_logs')
      .select('session_id, message_id, severity, issue, blocks')
      .in('session_id', sessionIds),
    supabase
      .from('feedbacks')
      .select('session_id')
      .in('session_id', sessionIds),
    supabase
      .from('situations')
      .select('id, name')
      .in('id', situationIds),
  ])

  // Index data by session for O(n) merging.
  const msgsBySession = new Map<string, TranscriptItem[]>()
  const msgSpanBySession = new Map<string, { first: string; last: string }>()
  for (const m of messagesRaw ?? []) {
    const arr = msgsBySession.get(m.session_id) ?? []
    arr.push({
      id: m.id as string,
      sender: m.sender as 'user' | 'ai',
      content: m.content as string,
    })
    msgsBySession.set(m.session_id, arr)

    const ts = m.created_at as string
    const span = msgSpanBySession.get(m.session_id)
    if (!span) {
      msgSpanBySession.set(m.session_id, { first: ts, last: ts })
    } else {
      if (ts < span.first) span.first = ts
      if (ts > span.last) span.last = ts
    }
  }

  const logsBySession = new Map<string, CoachLogItem[]>()
  for (const l of coachLogsRaw ?? []) {
    const arr = logsBySession.get(l.session_id as string) ?? []
    arr.push({
      message_id: l.message_id as string,
      severity: l.severity as number,
      issue: l.issue as string,
      suggestions: [], // unused for analyzer
      explanation: '',
    })
    logsBySession.set(l.session_id as string, arr)
  }

  const feedbackSet = new Set((feedbacksRaw ?? []).map(f => f.session_id as string))

  const situationById = new Map<string, { name: string }>()
  for (const s of situationsRaw ?? []) {
    situationById.set(s.id as string, {
      name: (s.name as string) ?? 'Tình huống',
    })
  }

  // Build rows with deterministic metrics per session.
  const sessionRows: SessionRow[] = sessions.map(s => {
    const transcript = msgsBySession.get(s.id) ?? []
    const logs = logsBySession.get(s.id) ?? []
    const metrics = analyzeConversation(transcript, logs)
    const sit = situationById.get(s.situation_id)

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
      situationName: sit?.name ?? 'Tình huống',
      status: s.status as 'active' | 'ended',
      startedAt,
      durationMin,
      userMessageCount: metrics.user_message_count,
      avgUserMsgLen: metrics.avg_user_msg_len,
      coachInterventions: metrics.coach_interventions,
      coachSeverityAvg: metrics.coach_severity_avg,
      hasFeedback: feedbackSet.has(s.id),
      judgeResult: (s.judge_result as SessionRow['judgeResult'] ?? null),
    }
  })

  // Snapshot stats.
  const endedSessions = sessionRows.filter(r => r.status === 'ended')
  const totalMinutes = endedSessions.reduce((acc, r) => acc + (r.durationMin ?? 0), 0)
  const sevenDaysAgoDate = new Date()
  sevenDaysAgoDate.setDate(sevenDaysAgoDate.getDate() - 7)
  const sevenDaysAgo = sevenDaysAgoDate.getTime()
  const sessionsLast7Days = sessionRows.filter(
    r => new Date(r.startedAt).getTime() >= sevenDaysAgo,
  ).length
  const totalInterventions = sessionRows.reduce((acc, r) => acc + r.coachInterventions, 0)
  const avgInterventions =
    sessionRows.length === 0
      ? 0
      : Math.round((totalInterventions / sessionRows.length) * 10) / 10

  return (
    <ProgressDashboard
      sessionCount={sessionRows.length}
      totalMinutes={totalMinutes}
      sessionsLast7Days={sessionsLast7Days}
      avgInterventions={avgInterventions}
      profile={profile}
    />
  )
}
