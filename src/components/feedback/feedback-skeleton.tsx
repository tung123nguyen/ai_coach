'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AlertTriangle, Sparkles } from 'lucide-react'
import Nav from '@/components/layout/nav'
import { api } from '@/lib/api'

const POLL_INTERVAL_MS = 2000
const PROCESSING_GRACE_SEC = 30

interface FeedbackProcessingProps {
  sessionId: string
  endedAt: string | null
}

export default function FeedbackSkeleton({ sessionId, endedAt }: FeedbackProcessingProps) {
  const router = useRouter()
  const [nowMs, setNowMs] = useState<number | null>(null)
  const [expired, setExpired] = useState(endedAt === null)
  const [retrying, setRetrying] = useState(false)
  const [retryError, setRetryError] = useState('')

  useEffect(() => {
    const tick = () => setNowMs(Date.now())
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (expired) return
    if (!endedAt) return

    const endedAtMs = new Date(endedAt).getTime()
    const elapsedMs = Date.now() - endedAtMs
    const remainingMs = Math.max(0, PROCESSING_GRACE_SEC * 1000 - elapsedMs)

    const expireTimer = setTimeout(() => setExpired(true), remainingMs)
    const pollTimer = setInterval(() => router.refresh(), POLL_INTERVAL_MS)
    return () => {
      clearTimeout(expireTimer)
      clearInterval(pollTimer)
    }
  }, [router, expired, endedAt])

  const endedAgoSec =
    endedAt && nowMs !== null ? Math.floor((nowMs - new Date(endedAt).getTime()) / 1000) : 0

  async function handleRetry() {
    if (retrying) return
    setRetrying(true)
    setRetryError('')
    try {
      await api.generateFeedback(sessionId)
      router.refresh()
    } catch (e) {
      setRetryError(e instanceof Error ? e.message : 'Tạo feedback thất bại, thử lại sau.')
      setRetrying(false)
    }
  }

  return (
    <main style={pageStyle}>
      <Nav current="chat" />
      <section style={section}>
        <div aria-hidden style={glow} />
        <div style={inner}>
          {expired ? (
            <ErrorState
              sessionId={sessionId}
              onRetry={handleRetry}
              retrying={retrying}
              retryError={retryError}
            />
          ) : (
            <ProcessingState sessionId={sessionId} endedAgoSec={endedAgoSec} />
          )}
        </div>
      </section>
    </main>
  )
}

function ProcessingState({ sessionId, endedAgoSec }: { sessionId: string; endedAgoSec: number }) {
  return (
    <>
      <div style={spinnerWrap}>
        <span style={spinnerRing} />
        <span style={spinnerIcon}>
          <Sparkles size={22} style={{ color: 'var(--primary)' }} />
        </span>
      </div>
      <p style={eyebrow}>Đang xử lý ({endedAgoSec}s)</p>
      <h2 style={title}>Coach AI đang phân tích...</h2>
      <p style={subtitle}>Đang đọc lại từng câu để chuẩn bị feedback cho bạn.</p>
      <p style={meta}>Phiên: {sessionId.slice(0, 8)}...</p>
    </>
  )
}

function ErrorState({
  sessionId,
  onRetry,
  retrying,
  retryError,
}: {
  sessionId: string
  onRetry: () => void
  retrying: boolean
  retryError: string
}) {
  return (
    <>
      <div style={errIconWrap}>
        <AlertTriangle size={26} style={{ color: 'oklch(0.78 0.18 25)' }} />
      </div>
      <p style={{ ...eyebrow, color: 'oklch(0.78 0.18 25)' }}>Feedback chưa được tạo</p>
      <h2 style={title}>Coach chưa phân tích session này</h2>
      <p style={subtitle}>
        Có thể session được kết thúc qua đường khác hoặc Coach AI gặp lỗi lúc đó. Nhấn “Tạo feedback”
        để chạy lại Coach Agent cho session này.
      </p>

      {retryError && <div style={errBox}>{retryError}</div>}

      <div style={actionsRow}>
        <button
          onClick={onRetry}
          disabled={retrying}
          style={{
            ...primaryBtn,
            opacity: retrying ? 0.6 : 1,
            cursor: retrying ? 'not-allowed' : 'pointer',
          }}
        >
          {retrying ? (
            <>
              <span style={btnSpinner} />
              Đang tạo...
            </>
          ) : (
            'Tạo feedback'
          )}
        </button>
        <Link href={`/chat/${sessionId}`} style={secondaryBtn}>
          Xem lại chat
        </Link>
      </div>
      <p style={meta}>Phiên: {sessionId.slice(0, 8)}...</p>
    </>
  )
}

const pageStyle: CSSProperties = {
  minHeight: '100vh',
  background: 'var(--background)',
  color: 'var(--foreground)',
}

const section: CSSProperties = {
  position: 'relative',
  overflow: 'hidden',
  padding: '120px 24px 64px',
  textAlign: 'center',
}

const glow: CSSProperties = {
  position: 'absolute',
  inset: 0,
  background: 'var(--gradient-hero)',
  pointerEvents: 'none',
}

const inner: CSSProperties = {
  position: 'relative',
  margin: '0 auto',
  maxWidth: 480,
}

const spinnerWrap: CSSProperties = {
  position: 'relative',
  margin: '0 auto 28px',
  width: 64,
  height: 64,
}

const spinnerRing: CSSProperties = {
  position: 'absolute',
  inset: 0,
  borderRadius: 999,
  border: '2px solid var(--border)',
  borderTopColor: 'var(--primary)',
  animation: 'glow-spin 1s linear infinite',
}

const spinnerIcon: CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
}

const errIconWrap: CSSProperties = {
  margin: '0 auto 28px',
  width: 64,
  height: 64,
  borderRadius: 16,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'oklch(0.7 0.18 25 / 0.12)',
  border: '1px solid oklch(0.7 0.18 25 / 0.3)',
}

const eyebrow: CSSProperties = {
  margin: '0 0 8px',
  fontSize: 12,
  textTransform: 'uppercase',
  letterSpacing: '0.2em',
  color: 'var(--primary)',
}

const title: CSSProperties = {
  margin: '0 0 12px',
  fontSize: 24,
  fontWeight: 600,
  letterSpacing: '-0.01em',
  color: 'var(--foreground)',
}

const subtitle: CSSProperties = {
  margin: 0,
  fontSize: 14,
  color: 'var(--muted-foreground)',
  lineHeight: 1.6,
}

const errBox: CSSProperties = {
  margin: '20px auto 0',
  maxWidth: 360,
  padding: '10px 14px',
  borderRadius: 8,
  fontSize: 12,
  color: 'oklch(0.78 0.18 25)',
  background: 'oklch(0.7 0.18 25 / 0.1)',
  border: '1px solid oklch(0.7 0.18 25 / 0.3)',
}

const actionsRow: CSSProperties = {
  display: 'flex',
  gap: 10,
  justifyContent: 'center',
  marginTop: 28,
  flexWrap: 'wrap',
}

const primaryBtn: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  padding: '12px 22px',
  borderRadius: 10,
  border: 0,
  background: 'var(--primary)',
  color: 'var(--primary-foreground)',
  fontSize: 14,
  fontWeight: 600,
  fontFamily: 'inherit',
  transition: 'opacity 0.15s',
}

const btnSpinner: CSSProperties = {
  display: 'inline-block',
  width: 12,
  height: 12,
  borderRadius: 999,
  border: '2px solid oklch(1 0 0 / 0.25)',
  borderTopColor: 'var(--primary-foreground)',
  animation: 'glow-spin 0.7s linear infinite',
}

const secondaryBtn: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '12px 22px',
  borderRadius: 10,
  background: 'var(--secondary)',
  border: '1px solid var(--border)',
  color: 'var(--foreground)',
  fontSize: 14,
  fontWeight: 500,
}

const meta: CSSProperties = {
  marginTop: 24,
  fontSize: 12,
  letterSpacing: '0.06em',
  color: 'var(--muted-foreground)',
  opacity: 0.6,
}
