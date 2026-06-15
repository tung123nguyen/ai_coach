import { NextResponse } from 'next/server'
import { requireApiUser } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { runCoachAgent } from '@/lib/coach/agent'
import { invalidateSessionProfile } from '@/lib/coach/session-cache'
import { scheduleSemanticMemoryCapture } from '@/lib/coach/semantic-memory'
import { applySkillsToProfile, getProfile, summarize as summarizeProfile } from '@/lib/coach/profile'
import { runChatJudge } from '@/lib/coach/judge'
import { tryUpdateSessionJudgeResult } from '@/lib/chat/session-metadata'
import { traceRoute } from '@/lib/observability/route'
import { updateTraceContext } from '@/lib/observability/context'

async function getHandler(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = await ctx.params
  const auth = await requireApiUser()
  if (!auth.user) return auth.response
  const { user } = auth

  updateTraceContext({
    userId: user.id,
    sessionId,
  })

  const sb = createServiceClient()

  const { data: session } = await sb
    .from('sessions')
    .select('user_id')
    .eq('id', sessionId)
    .single()
  if (!session || session.user_id !== user.id) {
    return NextResponse.json({ detail: 'Không có quyền truy cập.' }, { status: 403 })
  }

  const { data: fb } = await sb
    .from('feedbacks')
    .select('blocks')
    .eq('session_id', sessionId)
    .maybeSingle()

  if (!fb) {
    return NextResponse.json({ detail: 'Không tìm thấy feedback.' }, { status: 404 })
  }

  return NextResponse.json({
    feedback: { blocks: fb.blocks ?? [] },
  })
}

async function loadJudgeContext(
  sb: ReturnType<typeof createServiceClient>,
  sessionId: string,
  situationId: string,
) {
  const [{ data: messagesRaw }, { data: coachLogsRaw }, { data: situationRaw }] = await Promise.all([
    sb
      .from('messages')
      .select('id, sender, content, created_at')
      .eq('session_id', sessionId)
      .order('created_at'),
    sb
      .from('coach_logs')
      .select('message_id, severity, issue, blocks')
      .eq('session_id', sessionId),
    sb
      .from('situations')
      .select('name, description, persona_data, user_goal')
      .eq('id', situationId)
      .single(),
  ])

  return {
    messages: (messagesRaw ?? []).map((m) => ({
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
    situation: situationRaw,
  }
}

/**
 * Route khôi phục cuối session có tính idempotent.
 * Nếu thiếu feedback thì tạo lại, và nếu thiếu judge_result thì chấm lại.
 */
async function postHandler(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = await ctx.params
  const auth = await requireApiUser()
  if (!auth.user) return auth.response
  const { user } = auth

  const sb = createServiceClient()

  const { data: session } = await sb
    .from('sessions')
    .select('*')
    .eq('id', sessionId)
    .single()
  if (!session || session.user_id !== user.id) {
    return NextResponse.json({ detail: 'Không có quyền truy cập.' }, { status: 403 })
  }
  if (session.status !== 'ended') {
    return NextResponse.json(
      { detail: 'Session phải được kết thúc trước khi tạo feedback.' },
      { status: 400 },
    )
  }

  const { data: existingFeedback } = await sb
    .from('feedbacks')
    .select('blocks')
    .eq('session_id', sessionId)
    .maybeSingle()

  updateTraceContext({
    sessionContent: {
      session: {
        id: sessionId,
        status: session.status,
      },
      feedback_exists: !!existingFeedback,
      judge_exists: !!session.judge_result,
    },
  })

  const needJudge = !session.judge_result
  const needFeedback = !existingFeedback

  if (!needJudge && !needFeedback) {
    return NextResponse.json({
      feedback: { blocks: existingFeedback?.blocks ?? [] },
      judge: session.judge_result,
    })
  }

  const context = await loadJudgeContext(sb, sessionId, session.situation_id)
  const profile = await getProfile(user.id, sb)

  // Branch A: only judge missing — run judge alone (skip coach pipeline). Avoids
  // Wasted LLM calls on the rare path where
  // feedback already exists but judge_result is null.
  if (!needFeedback) {
    let judgeResult
    try {
      judgeResult = await runChatJudge({
        situationName: (context.situation?.name as string) ?? 'Tình huống',
        situationDescription: (context.situation?.description as string) ?? '',
        persona: (context.situation?.persona_data as {
          name: string
          age: number
          background: string
          personality: string
          goal?: string
        }) ?? {
          name: 'AI', age: 0, background: '', personality: '', goal: '',
        },
        user_goal: (context.situation?.user_goal as string) ?? '',
        transcript: context.messages,
        coachLogs: context.coachLogs,
      })
    } catch (e) {
      console.error('[feedback POST] judge-only failed:', e)
      return NextResponse.json(
        { detail: 'Judge tạm thời chưa sẵn sàng. Thử lại sau.' },
        { status: 503 },
      )
    }

    try {
      await tryUpdateSessionJudgeResult(sb, sessionId, judgeResult)
    } catch (judgeErr) {
      console.error('[feedback POST] judge update failed:', judgeErr)
    }
    // Skill EMA: judge-only path persists directly since no coach pipeline runs.
    if (judgeResult?.skills && Object.keys(judgeResult.skills).length > 0) {
      try {
        await applySkillsToProfile(user.id, judgeResult.skills, sb)
      } catch (skillErr) {
        console.error('[feedback POST] skill EMA update failed:', skillErr)
      }
    }

    return NextResponse.json({
      feedback: { blocks: existingFeedback?.blocks ?? [] },
      judge: judgeResult,
    })
  }

  // Branch B: feedback needs to be generated (and possibly judge too).
  // Run the full coach pipeline. Pre-inject existing judge_result so the
  // judge node becomes a no-op when we only need feedback regeneration.
  invalidateSessionProfile(sessionId)

  let agentResult
  try {
    agentResult = await runCoachAgent({
      sessionId,
      userId: user.id,
      preloadedJudge: session.judge_result ?? null,
    })
  } catch (e) {
    console.error('[feedback POST] agent failed:', e)
    return NextResponse.json(
      { detail: 'Coach AI tạm thời chưa sẵn sàng. Thử lại sau.' },
      { status: 503 },
    )
  }

  const { feedback, judgeResult: pipelineJudge } = agentResult
  const judgeResult = pipelineJudge ?? session.judge_result ?? null

  // Persist judge_result if it's new (pipeline computed it because preload was null).
  if (needJudge && judgeResult) {
    try {
      await tryUpdateSessionJudgeResult(sb, sessionId, judgeResult)
    } catch (judgeErr) {
      console.error('[feedback POST] judge update failed:', judgeErr)
    }
  }

  const { error: insErr } = await sb.from('feedbacks').insert({
    session_id: sessionId,
    blocks: feedback.blocks,
  })

  if (insErr) {
    const { data: winner } = await sb
      .from('feedbacks')
      .select('blocks')
      .eq('session_id', sessionId)
      .maybeSingle()
    if (winner) {
      return NextResponse.json({
        feedback: { blocks: winner.blocks ?? [] },
        judge: judgeResult,
      })
    }
    return NextResponse.json({ detail: insErr.message }, { status: 500 })
  }

  scheduleSemanticMemoryCapture({
    userId: user.id,
    sessionId,
    transcript: context.messages,
    situationName: (context.situation?.name as string) ?? 'Tình huống',
    situationDescription: (context.situation?.description as string) ?? '',
    persona: (context.situation?.persona_data as {
      name: string
      age: number
      background: string
      personality: string
      goal?: string
    }) ?? {
      name: 'AI', age: 0, background: '', personality: '', goal: '',
    },
    user_goal: (context.situation?.user_goal as string) ?? '',
    profileSummary: summarizeProfile(profile),
    judge: judgeResult,
    feedback,
    client: sb,
  })

  return NextResponse.json({
    feedback,
    judge: judgeResult,
  })
}

export const GET = traceRoute('api/sessions/[id]/feedback:get', getHandler)
export const POST = traceRoute('api/sessions/[id]/feedback:post', postHandler)
