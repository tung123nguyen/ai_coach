import { NextResponse, type NextRequest } from 'next/server'
import { createMiddlewareClient } from '@/lib/supabase/middleware'

export async function proxy(request: NextRequest) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-request-id', requestId)

  const { supabase, response } = createMiddlewareClient(request, requestHeaders)
  const { data: { user } } = await supabase.auth.getUser()

  const { pathname, search } = request.nextUrl
  const publicPaths = ['/', '/login', '/signup'] as const
  const publicPrefixes = ['/auth/'] as const
  const protectedPrefixes = ['/practice', '/chat', '/feedback'] as const
  const authOnlyPaths = ['/login', '/signup'] as const

  const matchesPrefix = (path: string, prefix: string) =>
    prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix || path.startsWith(`${prefix}/`)

  const isPublicPath =
    publicPaths.includes(pathname as (typeof publicPaths)[number]) ||
    publicPrefixes.some(prefix => matchesPrefix(pathname, prefix))

  const isAuthOnlyPath = authOnlyPaths.some(prefix => matchesPrefix(pathname, prefix))
  const isProtectedPath = protectedPrefixes.some(prefix => matchesPrefix(pathname, prefix))

  if (user && isAuthOnlyPath) {
    const url = request.nextUrl.clone()
    url.pathname = '/practice'
    url.search = ''
    const redirect = NextResponse.redirect(url)
    redirect.headers.set('x-request-id', requestId)
    return redirect
  }

  if (isPublicPath) {
    response.headers.set('x-request-id', requestId)
    return response
  }

  if (!user && isProtectedPath) {
    if (pathname.startsWith('/api/')) {
      const json = NextResponse.json({ detail: 'Not authenticated' }, { status: 401 })
      json.headers.set('x-request-id', requestId)
      return json
    }

    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = `?next=${encodeURIComponent(pathname + search)}`
    const redirect = NextResponse.redirect(url)
    redirect.headers.set('x-request-id', requestId)
    return redirect
  }

  response.headers.set('x-request-id', requestId)
  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|woff|woff2|ttf|otf|css|js|map)$).*)',
  ],
}
