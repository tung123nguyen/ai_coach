import { notFound, redirect } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/service'
import FeedbackView from '@/components/feedback/feedback-view'
import FeedbackSkeleton from '@/components/feedback/feedback-skeleton'
import { sanitizeFeedbackBlocks } from '@/lib/coach/blocks'
import { pruneFeedbackBlocks } from '@/lib/coach/feedback-quality'
import { runChatJudge } from '@/lib/coach/judge'
import { tryUpdateSessionJudgeResult } from '@/lib/chat/session-metadata'

interface FeedbackPageProps {
  params: Promise<{ id: string }>
}

export default async function FeedbackPage({ params }: FeedbackPageProps) {
  const { id } = await params
  const { user, supabase } = await requireUser()

  // Ownership check via user-scoped client (RLS-respecting).
  const { data: session } = await supabase
    .from('sessions')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (!session) notFound()

  // Active session has no feedback yet — bounce to chat instead of looping.
  if (session.status === 'active') {
    redirect(`/chat/${id}`)
  }

  // Once ownership is proven, switch to service client to read related data.
  // Avoids any RLS subquery surprises on `feedbacks` and is faster.
  const sb = createServiceClient()

  const [{ data: feedback }, { data: messages }, { data: situation }] = await Promise.all([
    sb
      .from('feedbacks')
      .select('blocks')
      .eq('session_id', id)
      .maybeSingle(),
    sb
      .from('messages')
      .select('id, sender, content, created_at')
      .eq('session_id', id)
      .order('created_at'),
    sb
      .from('situations')
      .select('name, emoji, persona_data')
      .eq('id', session.situation_id)
      .single(),
  ])

  if (!feedback) {
    return (
      <FeedbackSkeleton
        sessionId={id}
        endedAt={session.ended_at as string | null}
      />
    )
  }

  const minutesDiff = session.ended_at
    ? Math.max(1, Math.round((new Date(session.ended_at).getTime() - new Date(session.started_at).getTime()) / 60000))
    : 0
  const userMessageCount = (messages || []).filter((m: { sender: string }) => m.sender === 'user').length
  const feedbackBlocks = pruneFeedbackBlocks(
    sanitizeFeedbackBlocks(feedback.blocks),
    (messages ?? []).map((m: { id: string; sender: 'user' | 'ai'; content: string }) => ({
      id: m.id,
      sender: m.sender,
      content: m.content,
    })),
  )

  let judgeResult = session.judge_result ?? null
  if (!judgeResult) {
    const [{ data: coachLogsRaw }, { data: situationRaw }, { data: messagesRaw }] =
      await Promise.all([
        sb
          .from('coach_logs')
          .select('message_id, severity, issue, blocks')
          .eq('session_id', id),
        sb
          .from('situations')
          .select('name, description, persona_data, user_goal')
          .eq('id', session.situation_id)
          .single(),
        sb
          .from('messages')
          .select('id, sender, content, created_at')
          .eq('session_id', id)
          .order('created_at'),
      ])

    judgeResult = await runChatJudge({
      situationName: (situationRaw?.name as string) ?? 'Tình huống',
      situationDescription: (situationRaw?.description as string) ?? '',
      persona: (situationRaw?.persona_data as {
        name: string
        age: number
        background: string
        personality: string
        goal?: string
      }) ?? {
        name: 'AI',
        age: 0,
        background: '',
        personality: '',
        goal: '',
      },
      user_goal: (situationRaw?.user_goal as string) ?? '',
      transcript: (messagesRaw ?? []).map((m) => ({
        id: m.id as string,
        sender: m.sender as 'user' | 'ai',
        content: m.content as string,
        created_at: m.created_at as string,
      })),
      coachLogs: (coachLogsRaw ?? []).map((log) => ({
        message_id: log.message_id as string,
        severity: log.severity as number,
        issue: log.issue as string,
        suggestions: [],
        explanation: '',
      })),
    })

    try {
      await tryUpdateSessionJudgeResult(sb, id, judgeResult)
    } catch (judgeErr) {
      console.error('[feedback page] judge backfill failed:', judgeErr)
    }
  }

  return (
    <FeedbackView
      sessionId={id}
      feedback={{ blocks: feedbackBlocks }}
      situationName={situation?.name || ''}
      situationEmoji={situation?.emoji || '💬'}
      personaName={situation?.persona_data?.name || 'AI'}
      situationId={session.situation_id as string}
      minutesDiff={minutesDiff}
      userMessageCount={userMessageCount}
      judgeResult={judgeResult}
      endReason={(session.end_reason as 'manual' | null) ?? null}
    />
  )
}
