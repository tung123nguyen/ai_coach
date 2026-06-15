import { NextRequest, NextResponse } from 'next/server'
import { requireApiUser } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { traceRoute } from '@/lib/observability/route'
import { updateTraceContext } from '@/lib/observability/context'

async function postHandler(req: NextRequest) {
  const auth = await requireApiUser()
  if (!auth.user) return auth.response
  const { user } = auth

  const body = await req.json().catch(() => ({}))
  const situationId: string | undefined = body?.situation_id
  if (!situationId) {
    return NextResponse.json({ detail: 'situation_id required' }, { status: 400 })
  }

  const sb = createServiceClient()

  const { data: situation, error: sitErr } = await sb
    .from('situations')
    .select('*')
    .eq('id', situationId)
    .single()

  if (sitErr || !situation) {
    return NextResponse.json({ detail: 'Situation not found' }, { status: 404 })
  }

  // 1 situation = max 1 active session per user. If one already exists,
  // resume it instead of creating a duplicate. The DB also has a partial
  // unique index as the source of truth (migration 0003).
  const { data: existingActive } = await sb
    .from('sessions')
    .select('id')
    .eq('user_id', user.id)
    .eq('situation_id', situationId)
    .eq('status', 'active')
    .maybeSingle()

  const openerRaw = (situation.persona_data as { opener?: string | null } | null)?.opener
  const opener = typeof openerRaw === 'string' && openerRaw.trim().length > 0 ? openerRaw : null

  if (existingActive) {
    return NextResponse.json({
      session_id: existingActive.id,
      first_message: opener,
      persona: situation.persona_data,
      resumed: true,
    })
  }

  const { data: sessionRows, error: sessErr } = await sb
    .from('sessions')
    .insert({
      user_id: user.id,
      situation_id: situationId,
      status: 'active',
    })
    .select()

  if (sessErr || !sessionRows || sessionRows.length === 0) {
    // If the unique-index race fires, fetch the winner and resume it.
    const { data: winner } = await sb
      .from('sessions')
      .select('id')
      .eq('user_id', user.id)
      .eq('situation_id', situationId)
      .eq('status', 'active')
      .maybeSingle()
    if (winner) {
      return NextResponse.json({
        session_id: winner.id,
        first_message: opener,
        persona: situation.persona_data,
        resumed: true,
      })
    }
    return NextResponse.json({ detail: sessErr?.message || 'Could not create session' }, { status: 500 })
  }

  const session = sessionRows[0] as { id: string }

  updateTraceContext({
    userId: user.id,
    sessionId: session.id,
    sessionContent: {
      session: {
        id: session.id,
        status: 'active',
        situation_id: situationId,
      },
      message_count: opener ? 1 : 0,
      opener: opener ? { sender: 'ai', content: opener } : null,
    },
  })

  if (opener) {
    await sb.from('messages').insert({
      session_id: session.id,
      sender: 'ai',
      content: opener,
      word_count: opener.split(/\s+/).filter(Boolean).length,
    })
  }

  return NextResponse.json({
    session_id: session.id,
    first_message: opener,
    persona: situation.persona_data,
    resumed: false,
  })
}

export const POST = traceRoute('api/sessions', postHandler)
