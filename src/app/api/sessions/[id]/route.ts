import { NextResponse } from 'next/server'
import { requireApiUser } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { traceRoute } from '@/lib/observability/route'
import { updateTraceContext } from '@/lib/observability/context'

async function getHandler(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = await ctx.params
  const auth = await requireApiUser()
  if (!auth.user) return auth.response
  const { user } = auth

  const sb = createServiceClient()

  const { data: session, error: sessErr } = await sb
    .from('sessions')
    .select('*')
    .eq('id', sessionId)
    .single()

  if (sessErr || !session) {
    return NextResponse.json({ detail: 'Session not found' }, { status: 404 })
  }
  if (session.user_id !== user.id) {
    return NextResponse.json({ detail: 'Forbidden' }, { status: 403 })
  }

  updateTraceContext({
    userId: user.id,
    sessionId,
  })

  const { data: messages } = await sb
    .from('messages')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at')

  const { data: situation } = await sb
    .from('situations')
    .select('persona_data')
    .eq('id', session.situation_id)
    .single()

  const { data: coachLogs } = await sb
    .from('coach_logs')
    .select('message_id, severity, issue, blocks')
    .eq('session_id', sessionId)

  const coachByMsg = new Map<string, {
    severity: number
    issue: string
    blocks: unknown
  }>()
  for (const log of coachLogs ?? []) {
    coachByMsg.set(log.message_id as string, {
      severity: log.severity as number,
      issue: log.issue as string,
      blocks: log.blocks ?? [],
    })
  }

  const messagesOut = (messages ?? []).map((m) => ({
    id: m.id,
    sender: m.sender,
    content: m.content,
    created_at: m.created_at,
    coach_card: coachByMsg.get(m.id as string) ?? null,
  }))

  updateTraceContext({
    sessionContent: {
      session: {
        id: session.id,
        status: session.status,
        started_at: session.started_at,
        ended_at: session.ended_at,
        situation_id: session.situation_id,
      },
      message_count: messagesOut.length,
      last_message:
        messagesOut.length > 0
          ? {
              sender: messagesOut[messagesOut.length - 1].sender,
              content: messagesOut[messagesOut.length - 1].content,
            }
          : null,
    },
  })

  return NextResponse.json({
    session: {
      id: session.id,
      status: session.status,
      started_at: session.started_at,
      ended_at: session.ended_at,
      situation_id: session.situation_id,
      end_reason: session.end_reason ?? null,
      judge_result: session.judge_result ?? null,
    },
    messages: messagesOut,
    persona: situation?.persona_data ?? null,
  })
}

async function deleteHandler(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = await ctx.params
  const auth = await requireApiUser()
  if (!auth.user) return auth.response
  const { user } = auth

  updateTraceContext({
    userId: user.id,
    sessionId,
    sessionContent: {
      session: {
        id: sessionId,
        action: 'delete',
      },
    },
  })

  const sb = createServiceClient()

  const { data: session, error: sessErr } = await sb
    .from('sessions')
    .select('id, user_id')
    .eq('id', sessionId)
    .single()

  if (sessErr || !session) {
    return NextResponse.json({ detail: 'Session not found' }, { status: 404 })
  }
  if (session.user_id !== user.id) {
    return NextResponse.json({ detail: 'Forbidden' }, { status: 403 })
  }

  // Xóa tường minh các bảng phụ trước, phòng trường hợp FK không có CASCADE.
  await sb.from('coach_logs').delete().eq('session_id', sessionId)
  await sb.from('messages').delete().eq('session_id', sessionId)
  await sb.from('feedbacks').delete().eq('session_id', sessionId)

  const { error: delErr } = await sb.from('sessions').delete().eq('id', sessionId)
  if (delErr) {
    console.error('[sessions.delete] failed:', delErr)
    return NextResponse.json({ detail: 'Không thể xóa phiên.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}

export const GET = traceRoute('api/sessions/[id]', getHandler)
export const DELETE = traceRoute('api/sessions/[id]:delete', deleteHandler)
