import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { traceRoute } from '@/lib/observability/route'

async function postHandler(request: NextRequest) {
  const supabase = await createClient()
  await supabase.auth.signOut()

  const url = request.nextUrl.clone()
  url.pathname = '/'
  url.search = ''
  return NextResponse.redirect(url, { status: 303 })
}

export const POST = traceRoute('auth/signout', postHandler)
