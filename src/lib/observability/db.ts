import { createServiceClient } from '@/lib/supabase/service'
import { getTraceContext } from './context'

type TraceEvent = 'end' | 'error'
type TraceLevel = 'info' | 'error'

function normalizeError(error: unknown): { name: string; message: string; stack?: string } | null {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    }
  }

  if (error === undefined || error === null) {
    return null
  }

  let message = String(error)
  try {
    if (typeof error === 'object') {
      message = JSON.stringify(error)
    }
  } catch {
    message = String(error)
  }

  return {
    name: 'Error',
    message,
  }
}

export async function recordTraceLog(input: {
  event: TraceEvent
  level: TraceLevel
  status?: number
  durationMs?: number
  message?: string
  error?: unknown
}): Promise<void> {
  const context = getTraceContext()
  if (!context) return

  const routeName = context.route ?? ''
  const shouldPersist = routeName.startsWith('api/sessions') || input.level === 'error'
  if (!shouldPersist) return

  const sb = createServiceClient()
  const normalizedError = normalizeError(input.error)

  const { error } = await sb.from('trace_logs').insert({
    session_id: context.sessionId ?? null,
    user_id: context.userId ?? null,
    route: context.route ?? null,
    method: context.method ?? null,
    path: context.path ?? null,
    request_id: context.requestId,
    trace_id: context.traceId,
    level: input.level,
    event: input.event,
    status: input.status ?? null,
    duration_ms: input.durationMs ?? null,
    message: input.message ?? null,
    error_name: normalizedError?.name ?? null,
    error_message: normalizedError?.message ?? null,
    extra: normalizedError
      ? { error: normalizedError }
      : { status: input.status ?? null, duration_ms: input.durationMs ?? null },
    session_content: context.sessionContent ?? null,
  })

  if (error) {
    console.error('[trace_logs] insert failed:', error)
  }
}
