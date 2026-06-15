import { redirect } from 'next/navigation'
import { NextResponse } from 'next/server'
import type { User, SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

/**
 * Use inside Server Components / Server Actions on protected pages.
 *
 * Middleware is the primary gate, but calling this:
 *   1. Gives you a typed `user` and `supabase` in one line.
 *   2. Fails closed if middleware is misconfigured.
 */
export async function requireUser(): Promise<{ user: User; supabase: SupabaseClient }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  return { user, supabase }
}

/**
 * Use inside route handlers. Returns either a `user` to proceed with
 * or a 401 `response` to short-circuit:
 *
 *   const auth = await requireApiUser()
 *   if (!auth.user) return auth.response
 *   // ...use auth.user, auth.supabase
 */
export async function requireApiUser(): Promise<
  | { user: User; supabase: SupabaseClient; response: null }
  | { user: null; supabase: null; response: NextResponse }
> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return {
      user: null,
      supabase: null,
      response: NextResponse.json({ detail: 'Not authenticated' }, { status: 401 }),
    }
  }
  return { user, supabase, response: null }
}
