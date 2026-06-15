import { NextRequest, NextResponse } from 'next/server'
import { requireApiUser } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { runChat } from '@/lib/ai/chat'
import {
  runMessageFeedback,
  shouldShowMessageFeedbackCard,
  type MessageFeedbackResult,
} from '@/lib/ai/message-feedback'
import { getProfile, summarize as summarizeProfile } from '@/lib/coach/profile'
import { getCachedProfile, setCachedProfile } from '@/lib/coach/session-cache'
import { buildSemanticMemoryQuery, retrieveSemanticMemoryContext } from '@/lib/coach/semantic-memory'
import type { Message } from '@/lib/types'
import { assessChatSessionHealth } from '@/lib/chat/session-health'
import { traceRoute } from '@/lib/observability/route'
import { updateTraceContext } from '@/lib/observability/context'

async function postHandler(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id: sessionId } = await ctx.params
  const auth = await requireApiUser()
  if (!auth.user) return auth.response
  const { user } = auth

  const body = await req.json().catch(() => ({}))
  const content: string | undefined = body?.content
  if (!content || typeof content !== 'string' || content.trim().length === 0 || content.length > 500) {
    return NextResponse.json({ detail: 'Nội dung phải dài từ 1 đến 500 ký tự.' }, { status: 400 })
  }

  const sb = createServiceClient()

  const { data: session, error: sessErr } = await sb
    .from('sessions')
    .select('*')
    .eq('id', sessionId)
    .single()
  if (sessErr || !session) return NextResponse.json({ detail: 'Phiên không tồn tại.' }, { status: 404 })
  if (session.user_id !== user.id) return NextResponse.json({ detail: 'Không có quyền truy cập.' }, { status: 403 })
  if (session.status !== 'active') return NextResponse.json({ detail: 'Phiên đã kết thúc.' }, { status: 400 })

  updateTraceContext({
    userId: user.id,
    sessionId,
  })

  const { data: userMsgInsert, error: insErr } = await sb
    .from('messages')
    .insert({
      session_id: sessionId,
      sender: 'user',
      content,
      word_count: content.split(/\s+/).filter(Boolean).length,
    })
    .select()
  if (insErr || !userMsgInsert || userMsgInsert.length === 0) {
    return NextResponse.json({ detail: insErr?.message || 'Không thể lưu tin nhắn.' }, { status: 500 })
  }
  const userMessageId = userMsgInsert[0].id as string

  const { data: situation } = await sb
    .from('situations')
    .select('*')
    .eq('id', session.situation_id)
    .single()
  if (!situation) {
    return NextResponse.json({ detail: 'Không tìm thấy tình huống.' }, { status: 500 })
  }

  const { data: allMsgs } = await sb
    .from('messages')
    .select('*')
    .eq('session_id', sessionId)
    .order('created_at')
  const existingMessages = (allMsgs ?? []) as Message[]

  const preflightHealth = assessChatSessionHealth({
    messages: existingMessages,
    next_user_message: content,
  })
  if (preflightHealth.should_block_spam) {
    const resumeInSec = preflightHealth.locked_until
      ? Math.max(0, Math.ceil((new Date(preflightHealth.locked_until).getTime() - Date.now()) / 1000))
      : 30
    return NextResponse.json(
      {
        detail: `Phiên tạm khóa ${resumeInSec}s vì tín hiệu spam. Hãy viết nội dung khác để tiếp tục.`,
        health: preflightHealth,
      },
      { status: 429 },
    )
  }

  const history = existingMessages
    .filter((m) => m.id !== userMessageId)
    .map((m) => ({
      role: (m.sender === 'ai' ? 'assistant' : 'user') as 'assistant' | 'user',
      content: m.content as string,
    }))

  const persona = situation.persona_data
  const userGoal: string = (situation.user_goal as string) ?? ''

  let profile = getCachedProfile(sessionId)
  if (!profile) {
    profile = await getProfile(user.id, sb)
    setCachedProfile(sessionId, profile)
  }
  const profileSummary = summarizeProfile(profile)
  const memory = await retrieveSemanticMemoryContext({
    userId: user.id,
    query: buildSemanticMemoryQuery({
      situationName: (situation.name as string) ?? '',
      situationDescription: (situation.description as string) ?? '',
      personaName: (persona as { name?: string })?.name ?? '',
      user_goal: userGoal,
      profileSummary,
      transcript: history.map((msg) => ({
        id: '',
        sender: msg.role === 'assistant' ? 'ai' : 'user',
        content: msg.content,
      })),
      currentMessage: content,
    }),
    client: sb,
  })

  const [chatResult, messageFeedbackResultRaw] = await Promise.allSettled([
    runChat({
      persona,
      history,
      userMessage: content,
      situationDescription: situation.description as string,
      memoryContext: memory.context,
    }),
    runMessageFeedback({
      history,
      userMessage: content,
      user_goal: userGoal,
      situationName: (situation.name as string) ?? '',
      situationDescription: situation.description as string,
      personaName: (persona as { name?: string })?.name ?? '',
      personaBackground: (persona as { background?: string })?.background ?? '',
      personaPersonality: (persona as { personality?: string })?.personality ?? '',
      personaGoal: (persona as { goal?: string })?.goal ?? '',
      profileSummary,
      memoryContext: memory.context,
    }),
  ])

  if (chatResult.status === 'rejected') {
    return NextResponse.json(
      { detail: `Lỗi AI: ${String(chatResult.reason)}` },
      { status: 503 },
    )
  }
  const aiResponse = chatResult.value
  const messageFeedbackResult =
    messageFeedbackResultRaw.status === 'fulfilled' ? messageFeedbackResultRaw.value : null
  if (messageFeedbackResultRaw.status === 'rejected') {
    console.error('[messages] message feedback failed:', messageFeedbackResultRaw.reason)
  }

  await sb.from('messages').insert({
    session_id: sessionId,
    sender: 'ai',
    content: aiResponse,
    word_count: aiResponse.split(/\s+/).filter(Boolean).length,
  })

  let messageFeedbackCardOut: Pick<MessageFeedbackResult, 'severity' | 'issue' | 'blocks'> | null = null

  if (shouldShowMessageFeedbackCard(messageFeedbackResult)) {
    const cr = messageFeedbackResult!
    const { error: logErr } = await sb.from('coach_logs').insert({
      session_id: sessionId,
      message_id: userMessageId,
      severity: cr.severity,
      issue: cr.issue,
      blocks: cr.blocks,
    })
    if (logErr) console.error('[messages] message feedback log insert failed:', logErr)

    messageFeedbackCardOut = {
      severity: cr.severity,
      issue: cr.issue,
      blocks: cr.blocks,
    }
  }

  const health = assessChatSessionHealth({
    messages: [
      ...existingMessages,
      {
        id: userMessageId,
        sender: 'user',
        content,
        created_at: new Date().toISOString(),
      },
    ],
  })

  updateTraceContext({
    sessionContent: {
      session: {
        id: sessionId,
        status: session.status,
        situation_id: session.situation_id,
      },
      message_count: existingMessages.length + 2,
      last_messages: [
        {
          sender: 'user',
          content,
        },
        {
          sender: 'ai',
          content: aiResponse,
        },
      ],
    },
  })

  return NextResponse.json({
    ai_message: aiResponse,
    user_message_id: userMessageId,
    coach_card: messageFeedbackCardOut,
    health,
    session_ended: false,
    end_reason: null,
    judge: null,
  })
}

export const POST = traceRoute('api/sessions/[id]/messages', postHandler)
