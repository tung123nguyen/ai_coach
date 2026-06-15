import { NextResponse } from 'next/server'
import { requireApiUser } from '@/lib/auth'
import { finalizeChatSession } from '@/lib/chat/session-finalizer'
import { traceRoute } from '@/lib/observability/route'
import { updateTraceContext } from '@/lib/observability/context'

async function postHandler(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = await ctx.params
  const auth = await requireApiUser()
  if (!auth.user) return auth.response
  const { user } = auth

  updateTraceContext({
    userId: user.id,
    sessionId,
  })

  try {
    const result = await finalizeChatSession({
      sessionId,
      userId: user.id,
    })

    updateTraceContext({
      sessionContent: {
        session: {
          id: sessionId,
          status: 'ended',
        },
        end_reason: result.end_reason,
        feedback_ready: !!result.feedback,
        judge_verdict: result.judge?.verdict ?? null,
      },
    })

    return NextResponse.json({
      feedback: result.feedback,
      feedback_ready: !!result.feedback,
      judge: result.judge,
      end_reason: result.end_reason,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    if (message === 'Forbidden') {
      return NextResponse.json({ detail: 'Không có quyền truy cập.' }, { status: 403 })
    }
    if (message === 'Session not found') {
      return NextResponse.json({ detail: 'Không tìm thấy phiên.' }, { status: 404 })
    }
    if (message === 'Session lookup failed') {
      return NextResponse.json({ detail: 'Khong the kiem tra phien.' }, { status: 500 })
    }
    console.error('[sessions.end] failed:', error)
    return NextResponse.json({ detail: 'Không thể kết thúc phiên.' }, { status: 500 })
  }
}

export const POST = traceRoute('api/sessions/[id]/end', postHandler)
