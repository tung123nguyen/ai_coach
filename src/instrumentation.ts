import { registerOTel } from '@vercel/otel'
import type { Instrumentation } from 'next'

export function register(): void {
  registerOTel({
    serviceName: 'a20-app-127',
  })

  if (process.env.NEXT_RUNTIME === 'nodejs') {
    void import('./lib/observability/node').then(({ registerNodeObservability }) =>
      registerNodeObservability(),
    )
  }
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const message = error instanceof Error ? error.message : String(error)
  const digest = error instanceof Error && 'digest' in error ? error.digest : undefined
  console.error('[trace.request.error]', {
    message,
    digest,
    request,
    context,
  })
}
