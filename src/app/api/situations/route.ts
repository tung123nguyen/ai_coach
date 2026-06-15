import { NextResponse } from 'next/server'
import { requireApiUser } from '@/lib/auth'
import { createServiceClient } from '@/lib/supabase/service'
import { traceRoute } from '@/lib/observability/route'

async function getHandler() {
  const auth = await requireApiUser()
  if (!auth.user) return auth.response

  const sb = createServiceClient()
  const { data, error } = await sb
    .from('situations')
    .select('*')
    .or(`created_by.is.null,created_by.eq.${auth.user.id}`)
    .order('name')

  if (error) {
    return NextResponse.json({ detail: error.message }, { status: 500 })
  }

  return NextResponse.json(data ?? [])
}

export const GET = traceRoute('api/situations', getHandler)
