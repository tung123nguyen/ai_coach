import { AsyncLocalStorage } from 'node:async_hooks'
import { context as otelContext, trace } from '@opentelemetry/api'

export type TraceContext = {
  requestId: string
  traceId: string
  route?: string
  method?: string
  path?: string
  startedAt: number
  userId?: string
  sessionId?: string
  sessionContent?: unknown
}

const traceStore = new AsyncLocalStorage<TraceContext>()

export function runWithTraceContext<T>(context: TraceContext, fn: () => T): T {
  return traceStore.run(context, fn)
}

export function getTraceContext(): TraceContext | undefined {
  return traceStore.getStore()
}

export function updateTraceContext(patch: Partial<TraceContext>): TraceContext | undefined {
  const context = traceStore.getStore()
  if (!context) return undefined
  Object.assign(context, patch)
  return context
}

export function createTraceContext(request: Request | undefined, route?: string): TraceContext {
  const requestHeaders = request?.headers
  const requestId = normalizeId(
    requestHeaders?.get('x-request-id') ??
      requestHeaders?.get('x-correlation-id') ??
      crypto.randomUUID(),
  )
  const activeSpan = trace.getSpan(otelContext.active())
  const traceId = normalizeId(
    requestHeaders?.get('x-trace-id') ??
      activeSpan?.spanContext().traceId ??
      requestId,
  )
  const path = request?.url ? new URL(request.url).pathname + new URL(request.url).search : undefined

  return {
    requestId,
    traceId,
    route,
    method: request?.method,
    path,
    startedAt: Date.now(),
  }
}

export function applyTraceHeaders(response: Response, context: TraceContext): Response {
  response.headers.set('x-request-id', context.requestId)
  response.headers.set('x-trace-id', context.traceId)
  if (context.route) {
    response.headers.set('x-route-name', context.route)
  }
  return response
}

function normalizeId(value: string): string {
  return value.replace(/-/g, '')
}
