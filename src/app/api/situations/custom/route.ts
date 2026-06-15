import { NextRequest, NextResponse } from 'next/server'
import { requireApiUser } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { runSituationGenerator, SituationGeneratorError } from '@/lib/ai/situation-generator'
import type { Difficulty } from '@/lib/types'
import { traceRoute } from '@/lib/observability/route'

const VALID_DIFFICULTY: Difficulty[] = ['easy', 'medium', 'hard']

async function postHandler(req: NextRequest) {
  const auth = await requireApiUser()
  if (!auth.user) return auth.response
  const { user } = auth

  const body = await req.json().catch(() => ({}))
  const description: string = (body?.description ?? '').trim()
  const partner_type: string = (body?.partner_type ?? '').trim()
  const rawDifficulty = String(body?.difficulty ?? 'medium').toLowerCase() as Difficulty

  if (!description || description.length < 30) {
    return NextResponse.json({ detail: 'Mô tả quá ngắn để AI hiểu rõ tình huống.' }, { status: 400 })
  }
  if (description.length > 600) {
    return NextResponse.json({ detail: 'Mô tả quá dài, rút gọn lại giúp AI tập trung hơn.' }, { status: 400 })
  }
  if (!partner_type) {
    return NextResponse.json({ detail: 'Vui lòng chọn đối phương' }, { status: 400 })
  }
  if (!VALID_DIFFICULTY.includes(rawDifficulty)) {
    return NextResponse.json({ detail: 'Độ khó phải là easy, medium hoặc hard' }, { status: 400 })
  }
  const difficulty: Difficulty = rawDifficulty

  const generated = await runSituationGenerator({
    description,
    partner_type,
    difficulty,
  }).catch((error: unknown) => {
    if (error instanceof SituationGeneratorError) {
      return NextResponse.json({ detail: error.message }, { status: error.status })
    }
    console.error('[api/situations/custom] generation error:', error)
    return NextResponse.json(
      { detail: 'Không thể tạo tình huống lúc này. Bạn thử lại sau ít phút nhé.' },
      { status: 500 },
    )
  })

  if (generated instanceof NextResponse) {
    return generated
  }

  const sb = createServiceClient()

  const { data: sitRows, error: sitErr } = await sb
    .from('situations')
    .insert({
      name: generated.name,
      description: generated.description,
      difficulty,
      category: generated.category,
      persona_data: generated.persona_data,
      user_goal: generated.user_goal,
      created_by: user.id,
    })
    .select()

  if (sitErr || !sitRows || sitRows.length === 0) {
    console.error('[api/situations/custom] save situation error:', sitErr)
    return NextResponse.json(
      { detail: 'Tình huống đã được tạo nhưng chưa lưu được. Bạn thử tạo lại nhé.' },
      { status: 500 },
    )
  }

  const situation = sitRows[0] as {
    id: string
    name: string
    description: string
    difficulty: number
    category: string
    image_situation: string | null
    persona_data: { opener?: string | null } & Record<string, unknown>
    user_goal: unknown
  }

  const { data: sessRows, error: sessErr } = await sb
    .from('sessions')
    .insert({
      user_id: user.id,
      situation_id: situation.id,
      status: 'active',
    })
    .select()

  if (sessErr || !sessRows || sessRows.length === 0) {
    console.error('[api/situations/custom] create session error:', sessErr)
    return NextResponse.json(
      { detail: 'Đã lưu tình huống nhưng chưa mở được phiên luyện tập. Bạn thử vào lại tình huống này nhé.' },
      { status: 500 },
    )
  }

  const session = sessRows[0] as { id: string }
  const openerRaw = situation.persona_data?.opener
  const opener = typeof openerRaw === 'string' && openerRaw.trim().length > 0 ? openerRaw : null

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
    situation: {
      id: situation.id,
      name: situation.name,
      description: situation.description,
      difficulty: situation.difficulty,
      category: situation.category,
      image_situation: situation.image_situation ?? null,
      persona_data: situation.persona_data,
      user_goal: situation.user_goal ?? null,
      created_by: user.id,
    },
  })
}

export const POST = traceRoute('api/situations/custom', postHandler)
