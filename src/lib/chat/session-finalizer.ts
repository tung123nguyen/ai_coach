import { createServiceClient } from '@/lib/supabase/service'
import { invalidateSessionProfile } from '@/lib/coach/session-cache'
import { runCoachAgent } from '@/lib/coach/agent'
import { scheduleSemanticMemoryCapture } from '@/lib/coach/semantic-memory'
import { summarize as summarizeProfile } from '@/lib/coach/profile'
import { tryUpdateSessionJudgeResult } from './session-metadata'
import type { FeedbackResult } from '@/lib/coach/types'
import type { SessionEndReason, SessionJudgeResult } from '@/lib/types'

export type FinalizeChatSessionResult = {
  judge: SessionJudgeResult | null
  feedback: FeedbackResult | null
  end_reason: SessionEndReason
  already_ended: boolean
  session_closed: boolean
}

export async function finalizeChatSession(input: {
  sessionId: string
  userId: string
}): Promise<FinalizeChatSessionResult> {
  const sb = createServiceClient()

  const { data: session, error: sessErr } = await sb
    .from('sessions')
    .select('*')
    .eq('id', input.sessionId)
    .maybeSingle()

  if (sessErr) {
    console.error('[chat.finalizer] session load failed:', {
      sessionId: input.sessionId,
      userId: input.userId,
      error: sessErr,
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    })
    throw new Error('Session lookup failed')
  }
  if (!session) {
    console.warn('[chat.finalizer] session not found:', {
      sessionId: input.sessionId,
      userId: input.userId,
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    })
    throw new Error('Session not found')
  }
  if (session.user_id !== input.userId) {
    throw new Error('Forbidden')
  }

  const sessionRow = session as {
    judge_result?: SessionJudgeResult | null
    end_reason?: SessionEndReason | null
  }

  if (session.status === 'ended') {
    const { data: feedbackRow } = await sb
      .from('feedbacks')
      .select('blocks')
      .eq('session_id', input.sessionId)
      .maybeSingle()

    return {
      judge: sessionRow.judge_result ?? null,
      feedback: feedbackRow
        ? { blocks: (feedbackRow.blocks as FeedbackResult['blocks']) ?? [] }
        : null,
      end_reason: sessionRow.end_reason ?? 'manual',
      already_ended: true,
      session_closed: true,
    }
  }

  invalidateSessionProfile(input.sessionId)

  let agentResult
  try {
    agentResult = await runCoachAgent({
      sessionId: input.sessionId,
      userId: input.userId,
      preloadedJudge: sessionRow.judge_result ?? null,
    })
  } catch (error) {
    console.error('[chat.finalizer] coach graph failed:', error)
    throw new Error('Coach graph failed')
  }

  const judge = agentResult.judgeResult
  let feedback: FeedbackResult | null = agentResult.feedback

  const endedAt = new Date().toISOString()
  const { error: closeErr } = await sb
    .from('sessions')
    .update({
      status: 'ended',
      ended_at: endedAt,
    })
    .eq('id', input.sessionId)

  if (closeErr) {
    console.error('[chat.finalizer] session close failed:', closeErr)
    throw new Error('Could not close session')
  }

  const { error: metaErr } = await sb
    .from('sessions')
    .update({
      end_reason: 'manual',
    })
    .eq('id', input.sessionId)

  if (metaErr && metaErr.code !== 'PGRST204') {
    console.warn('[chat.finalizer] session metadata update skipped:', metaErr)
  }

  if (judge) {
    try {
      await tryUpdateSessionJudgeResult(sb, input.sessionId, judge)
    } catch (judgeErr) {
      console.warn('[chat.finalizer] judge update skipped:', judgeErr)
    }
  }

  if (feedback) {
    const { error: insErr } = await sb.from('feedbacks').insert({
      session_id: input.sessionId,
      blocks: feedback.blocks,
    })

    if (insErr) {
      const { data: winner } = await sb
        .from('feedbacks')
        .select('blocks')
        .eq('session_id', input.sessionId)
        .maybeSingle()
      if (winner) {
        feedback = { blocks: winner.blocks ?? [] }
      } else {
        console.error('[chat.finalizer] feedback insert failed:', insErr)
        feedback = null
      }
    }
  }

  const state = agentResult.state
  scheduleSemanticMemoryCapture({
    userId: input.userId,
    sessionId: input.sessionId,
    transcript: state.transcript.map((m) => ({
      id: m.id,
      sender: m.sender,
      content: m.content,
    })),
    situationName: state.situation.name || 'Tinh huong',
    situationDescription: state.situation.description,
    persona: state.persona,
    user_goal: state.user_goal,
    profileSummary: summarizeProfile(state.profile),
    judge,
    feedback,
    client: sb,
  })

  return {
    judge,
    feedback,
    end_reason: 'manual',
    already_ended: false,
    session_closed: true,
  }
}
