import { context as otelContext, trace } from '@opentelemetry/api'
import { getTraceContext } from './context'

type LogLevel = 'debug' | 'info' | 'warn' | 'error'

type ConsoleMethod = (...args: unknown[]) => void

const PATCH_FLAG = Symbol.for('a20.observability.console')

export function installStructuredConsole(): void {
  const globalAny = globalThis as typeof globalThis & {
    [PATCH_FLAG]?: boolean
  }

  if (globalAny[PATCH_FLAG]) {
    return
  }

  globalAny[PATCH_FLAG] = true

  const originalConsole = {
    debug: console.debug.bind(console),
    info: console.info.bind(console),
    warn: console.warn.bind(console),
    error: console.error.bind(console),
    log: console.log.bind(console),
  }

  const patch = (method: keyof typeof originalConsole, level: LogLevel): void => {
    const original = originalConsole[method]
    const wrapped: ConsoleMethod = (...args: unknown[]) => {
      original(formatEntry(level, args))
    }

    console[method] = wrapped as typeof console[typeof method]
  }

  patch('debug', 'debug')
  patch('info', 'info')
  patch('warn', 'warn')
  patch('error', 'error')
  patch('log', 'info')
}

function formatEntry(level: LogLevel, args: unknown[]): string {
  const traceContext = getTraceContext()
  const activeSpan = trace.getSpan(otelContext.active())
  const traceId = traceContext?.traceId ?? activeSpan?.spanContext().traceId ?? null
  const requestId = traceContext?.requestId ?? null

  const [first, ...rest] = args
  const message =
    typeof first === 'string'
      ? first
      : first instanceof Error
        ? first.message
        : first === undefined
          ? ''
          : safeStringify(first)

  const extra = rest.length > 0 ? rest.map((value) => normalizeValue(value)) : undefined

  const entry = {
    ts: new Date().toISOString(),
    level,
    requestId,
    traceId,
    route: traceContext?.route ?? null,
    method: traceContext?.method ?? null,
    path: traceContext?.path ?? null,
    message,
    extra,
  }

  return safeStringify(entry)
}

function normalizeValue(value: unknown): unknown {
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
    }
  }

  if (typeof value === 'bigint') {
    return value.toString()
  }

  if (typeof value === 'function') {
    return `[Function ${value.name || 'anonymous'}]`
  }

  if (value === undefined || value === null) {
    return value
  }

  if (typeof value !== 'object') {
    return value
  }

  return safeParseSafeStringify(value)
}

function safeParseSafeStringify(value: unknown): unknown {
  try {
    return JSON.parse(safeStringify(value))
  } catch {
    return String(value)
  }
}

function safeStringify(value: unknown): string {
  const seen = new WeakSet<object>()
  return JSON.stringify(value, (_, currentValue) => {
    if (typeof currentValue === 'bigint') {
      return currentValue.toString()
    }

    if (typeof currentValue === 'function') {
      return `[Function ${currentValue.name || 'anonymous'}]`
    }

    if (currentValue && typeof currentValue === 'object') {
      if (seen.has(currentValue)) {
        return '[Circular]'
      }
      seen.add(currentValue)
    }

    return currentValue
  })
}
