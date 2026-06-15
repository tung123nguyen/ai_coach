import type { NextRequest } from 'next/server'
import { applyTraceHeaders, createTraceContext, runWithTraceContext } from './context'
import { recordTraceLog } from './db'

export function traceRoute<TArgs extends unknown[], TResult extends Response>(
  route: string,
  handler: (...args: TArgs) => Promise<TResult>,
): (...args: TArgs) => Promise<TResult> {
  return (async (...args: TArgs) => {
    const request = args[0] as NextRequest | Request | undefined
    const traceContext = createTraceContext(request, route)
    const startedAt = Date.now()

    return runWithTraceContext(traceContext, async () => {
      console.info(`[trace.${route}] start`, {
        route,
        method: traceContext.method,
        path: traceContext.path,
        requestId: traceContext.requestId,
        traceId: traceContext.traceId,
      })

      try {
        const response = await handler(...args)
        applyTraceHeaders(response, traceContext)
        await recordTraceLog({
          event: 'end',
          level: response.status >= 400 ? 'error' : 'info',
          status: response.status,
          durationMs: Date.now() - startedAt,
          message: `[trace.${route}] end`,
        })
        console.info(`[trace.${route}] end`, {
          route,
          status: response.status,
          durationMs: Date.now() - startedAt,
          requestId: traceContext.requestId,
          traceId: traceContext.traceId,
        })
        return response
      } catch (error) {
        await recordTraceLog({
          event: 'error',
          level: 'error',
          durationMs: Date.now() - startedAt,
          message: `[trace.${route}] error`,
          error,
        })
        console.error(`[trace.${route}] error`, {
          route,
          durationMs: Date.now() - startedAt,
          requestId: traceContext.requestId,
          traceId: traceContext.traceId,
        }, error)
        throw error
      }
    })
  }) as (...args: TArgs) => Promise<TResult>
}
