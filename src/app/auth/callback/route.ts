import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { traceRoute } from '@/lib/observability/route'

/**
 * OAuth / email-link callback.
 *
 * Supabase redirects here with `?code=<...>` after the user clicks an email link
 * or completes an OAuth flow. We exchange the code for a session cookie, then
 * forward to `next` (or `/situation` by default).
 */
async function getHandler(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  const next = request.nextUrl.searchParams.get('next') ?? '/situation'

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      const errUrl = request.nextUrl.clone()
      errUrl.pathname = '/login'
      errUrl.search = `?error=${encodeURIComponent(error.message)}`
      return NextResponse.redirect(errUrl)
    }
  }

  const dest = request.nextUrl.clone()
  dest.pathname = next.startsWith('/') ? next : '/situation'
  dest.search = ''
  return NextResponse.redirect(dest)
}

export const GET = traceRoute('auth/callback', getHandler)
