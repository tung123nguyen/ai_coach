'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type CSSProperties } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Play,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react'
import Nav from '@/components/layout/nav'
import Footer from '@/components/layout/footer'
import { api } from '@/lib/api'
import type { Difficulty } from '@/lib/types'

export type SituationSummary = {
  id: string
  name: string
  description: string
  difficulty: Difficulty
  category: string
  image: string | null
  personaName: string
  personaAge: number | null
  isCustom: boolean
  personaOpener: string | null
}

export type SessionHistoryRow = {
  id: string
  status: 'active' | 'ended'
  startedAt: string
  durationMin: number | null
  userMessageCount: number
  coachInterventions: number
  hasFeedback: boolean
  judgeResult: {
    verdict: 'pass' | 'fail'
    score: number
    reasoning: string
    strengths: string[]
    gaps: string[]
    smurfing_detected: boolean
    confidence: 'low' | 'medium' | 'high'
    evaluated_at: string
    model: string
  } | null
}

interface Props {
  situation: SituationSummary
  activeSessionId: string | null
  sessions: SessionHistoryRow[]
}

export default function SituationDetailClient({
  situation,
  activeSessionId,
  sessions,
}: Props) {
  const router = useRouter()
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')

  async function handleStart() {
    if (starting) return
    setError('')

    // Active session exists → resume it (no new session created).
    if (activeSessionId) {
      router.push(`/chat/${activeSessionId}`)
      return
    }

    setStarting(true)
    try {
      const data = await api.createSession(situation.id)
      router.push(`/chat/${data.session_id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tạo được phiên, thử lại nhé.')
      setStarting(false)
    }
  }

  const endedSessions = sessions.filter(s => s.status === 'ended')

  return (
    <main style={pageStyle}>
      <Nav current="situation" />

      <section style={topSection}>
        <div aria-hidden style={topGlow} />
        <div style={topInner}>
          <Link href="/situation" style={backLink} className="situation-back-link">
            <ArrowLeft size={14} />
            <span>Tất cả tình huống</span>
          </Link>

          <div style={difficultyRow}>
            <DifficultyPill level={situation.difficulty} />
            {situation.category && <span style={categoryPill}>{situation.category}</span>}
            {situation.isCustom && <span style={customPill}>Custom</span>}
          </div>

          <h1 style={title}>{situation.name}</h1>
          <p style={description}>{situation.description}</p>

          <div style={personaRow}>
            <span style={personaLabel}>Đối thoại với</span>
            <span style={personaName}>{situation.personaName}</span>
            {situation.personaAge !== null && (
              <span style={personaAge}>· {situation.personaAge} tuổi</span>
            )}
          </div>
        </div>
      </section>

      {/* Action bar */}
      <section style={section}>
        <div style={contentInner}>
          <div style={actionCard}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={actionEyebrow}>
                {activeSessionId ? (
                  <>
                    <RotateCcw size={11} style={{ color: 'oklch(0.78 0.18 160)' }} />
                    <span style={{ color: 'oklch(0.78 0.18 160)' }}>PHIÊN ĐANG MỞ</span>
                  </>
                ) : (
                  <>
                    <Play size={11} style={{ color: 'var(--primary)' }} />
                    <span style={{ color: 'var(--primary)' }}>SẴN SÀNG</span>
                  </>
                )}
              </div>
              <h2 style={actionTitle}>
                {activeSessionId ? 'Tiếp tục phiên đang dở' : 'Bắt đầu chat mới'}
              </h2>
              <p style={actionSubtitle}>
                {activeSessionId
                  ? 'Bạn còn 1 cuộc trò chuyện chưa kết thúc với tình huống này. Hãy quay lại trước khi bắt đầu cái mới.'
                  : 'Mỗi tình huống chỉ có thể có 1 phiên đang chạy. Khi bạn kết thúc phiên, có thể tạo phiên mới.'}
              </p>

              {error && (
                <div style={errorBox}>
                  <AlertTriangle size={13} />
                  <span>{error}</span>
                </div>
              )}
            </div>
            <button
              onClick={handleStart}
              disabled={starting}
              className="situation-primary-btn"
              style={{
                ...primaryButton,
                opacity: starting ? 0.6 : 1,
                cursor: starting ? 'not-allowed' : 'pointer',
              }}
            >
              {starting ? (
                <>
                  <span style={spinner} />
                  <span style={{ lineHeight: 1 }}>Đang tạo…</span>
                </>
              ) : activeSessionId ? (
                <>
                  Tiếp tục
                  <ArrowRight size={16} />
                </>
              ) : (
                <>
                  Bắt đầu
                  <ArrowRight size={16} />
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* History */}
      <section style={section}>
        <div style={contentInner}>
          <div style={sectionHeader}>
            <p style={sectionEyebrow}>Lịch sử</p>
            <h2 style={sectionTitle}>
                {endedSessions.length === 0
                ? 'Chưa có phiên nào kết thúc'
                : `${endedSessions.length} phiên đã hoàn thành`}
            </h2>
          </div>

          {endedSessions.length === 0 ? (
            <EmptyHistory />
          ) : (
            <div style={listStyle}>
              {endedSessions.map(s => (
                <SessionHistoryCard key={s.id} row={s} />
              ))}
            </div>
          )}
        </div>
      </section>

      <div style={{ height: 40 }} />
      <Footer />
    </main>
  )
}

// ── small components ──────────────────────────────────────────────────────────

function DifficultyPill({ level }: { level: Difficulty }) {
  const label = level.toUpperCase()
  const color =
    level === 'easy' ? 'oklch(0.78 0.18 160)' : level === 'medium' ? 'oklch(0.82 0.17 80)' : 'oklch(0.7 0.18 25)'
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '4px 10px', borderRadius: 999,
      fontSize: 12, fontWeight: 500,
      color,
      background: `${color.replace(')', ' / 0.12)').replace('oklch(', 'oklch(')}`,
      border: `1px solid ${color.replace(')', ' / 0.3)').replace('oklch(', 'oklch(')}`,
    }}>
      {label}
    </span>
  )
}

function SessionHistoryCard({ row }: { row: SessionHistoryRow }) {
  const inner = (
    <>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--foreground)', marginBottom: 4 }}>
          {formatDate(row.startedAt)}
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
          {row.durationMin !== null && `${row.durationMin} phút`}
          {row.userMessageCount > 0 && ` · ${row.userMessageCount} tin`}
          {row.coachInterventions > 0 && ` · ${row.coachInterventions} coach`}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        {row.judgeResult ? (
          <span style={judgeBadge(row.judgeResult.verdict)}>
            {row.judgeResult.verdict.toUpperCase()} {row.judgeResult.score}
          </span>
        ) : null}
        {row.hasFeedback ? (
          <span style={feedbackBadge}>
            <Sparkles size={11} />
            Feedback
          </span>
        ) : (
          <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>—</span>
        )}
        <ArrowRight size={16} style={{ color: 'var(--muted-foreground)' }} />
      </div>
    </>
  )

  const href = row.hasFeedback ? `/feedback/${row.id}` : `/chat/${row.id}`

  return (
    <Link href={href} style={listRow} className="situation-list-row">
      {inner}
    </Link>
  )
}

function EmptyHistory() {
  return (
    <div style={emptyCard}>
      <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-foreground)' }}>
        Bắt đầu session đầu tiên để Coach có dữ liệu phân tích cho tình huống này.
      </p>
    </div>
  )
}

// ── helpers ──────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// ── styles ────────────────────────────────────────────────────────────────────

const pageStyle: CSSProperties = {
  minHeight: '100vh',
  background: 'var(--background)',
  color: 'var(--foreground)',
}

const topSection: CSSProperties = {
  position: 'relative',
  overflow: 'hidden',
  padding: '40px 24px 32px',
}

const topGlow: CSSProperties = {
  position: 'absolute',
  inset: 0,
  background: 'var(--gradient-hero)',
  pointerEvents: 'none',
}

const topInner: CSSProperties = {
  position: 'relative',
  margin: '0 auto',
  maxWidth: 880,
}

const backLink: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  marginBottom: 20,
  padding: '7px 14px',
  borderRadius: 999,
  border: '1px solid var(--border)',
  background: 'oklch(0.16 0.02 260 / 0.6)',
  fontSize: 14,
  color: 'var(--muted-foreground)',
}

const difficultyRow: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
  marginBottom: 16,
}

const categoryPill: CSSProperties = {
  display: 'inline-block',
  padding: '4px 10px',
  borderRadius: 999,
  fontSize: 12,
  background: 'var(--secondary)',
  border: '1px solid var(--border)',
  color: 'var(--muted-foreground)',
  textTransform: 'capitalize',
}

const customPill: CSSProperties = {
  display: 'inline-block',
  padding: '4px 10px',
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 500,
  color: 'oklch(0.75 0.16 295)',
  background: 'oklch(0.75 0.16 295 / 0.12)',
  border: '1px solid oklch(0.75 0.16 295 / 0.3)',
}

const title: CSSProperties = {
  margin: 0,
  fontSize: 'clamp(28px, 4vw, 42px)',
  fontWeight: 600,
  lineHeight: 1.15,
  letterSpacing: '-0.02em',
}

const description: CSSProperties = {
  margin: '12px 0 16px',
  fontSize: 15,
  color: 'var(--muted-foreground)',
  lineHeight: 1.55,
  maxWidth: 640,
}

const personaRow: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'baseline',
  gap: 8,
  padding: '10px 16px',
  borderRadius: 12,
  background: 'var(--card)',
  border: '1px solid var(--border)',
  fontSize: 14,
}

const personaLabel: CSSProperties = {
  color: 'var(--muted-foreground)',
}

const personaName: CSSProperties = {
  fontWeight: 600,
  color: 'var(--foreground)',
}

const personaAge: CSSProperties = {
  color: 'var(--muted-foreground)',
}

const section: CSSProperties = {
  padding: '0 24px 32px',
}

const contentInner: CSSProperties = {
  margin: '0 auto',
  maxWidth: 880,
}

const actionCard: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 24,
  padding: '20px 24px',
  borderRadius: 14,
  background: 'var(--card)',
  border: '1px solid var(--border)',
  flexWrap: 'wrap',
}

const actionEyebrow: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: '0.14em',
  marginBottom: 6,
}

const actionTitle: CSSProperties = {
  margin: 0,
  fontSize: 20,
  fontWeight: 600,
  letterSpacing: '-0.01em',
}

const actionSubtitle: CSSProperties = {
  margin: '6px 0 0',
  fontSize: 14,
  color: 'var(--muted-foreground)',
  lineHeight: 1.6,
}

const errorBox: CSSProperties = {
  marginTop: 12,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  padding: '8px 12px',
  borderRadius: 8,
  fontSize: 12,
  color: 'oklch(0.78 0.18 25)',
  background: 'oklch(0.7 0.18 25 / 0.1)',
  border: '1px solid oklch(0.7 0.18 25 / 0.3)',
}

const primaryButton: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  padding: '12px 24px',
  borderRadius: 10,
  border: 0,
  background: 'var(--primary)',
  color: 'var(--primary-foreground)',
  fontSize: 14,
  fontWeight: 600,
  fontFamily: 'inherit',
  boxShadow: 'var(--shadow-glow)',
  transition: 'opacity 0.15s',
  flexShrink: 0,
}

const spinner: CSSProperties = {
  display: 'inline-block',
  width: 14,
  height: 14,
  borderRadius: 999,
  border: '2px solid oklch(1 0 0 / 0.25)',
  borderTopColor: 'var(--primary-foreground)',
  animation: 'spin 0.7s linear infinite',
}

const sectionHeader: CSSProperties = {
  marginBottom: 18,
}

const sectionEyebrow: CSSProperties = {
  margin: '0 0 6px',
  fontSize: 12,
  textTransform: 'uppercase',
  letterSpacing: '0.16em',
  color: 'var(--primary)',
}

const sectionTitle: CSSProperties = {
  margin: 0,
  fontSize: 22,
  fontWeight: 600,
  letterSpacing: '-0.01em',
}

const listStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
}

const listRow: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  padding: '14px 18px',
  borderRadius: 12,
  background: 'var(--card)',
  border: '1px solid var(--border)',
  transition: 'border-color 0.15s, transform 0.15s, opacity 0.1s',
}

const feedbackBadge: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  padding: '4px 10px',
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 500,
  color: 'var(--primary)',
  background: 'oklch(0.65 0.21 255 / 0.12)',
  border: '1px solid oklch(0.65 0.21 255 / 0.3)',
}

function judgeBadge(verdict: 'pass' | 'fail'): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    padding: '4px 10px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 600,
    color: verdict === 'pass' ? 'oklch(0.78 0.18 160)' : 'oklch(0.78 0.18 25)',
    background: verdict === 'pass' ? 'oklch(0.78 0.18 160 / 0.12)' : 'oklch(0.78 0.18 25 / 0.12)',
    border: verdict === 'pass'
      ? '1px solid oklch(0.78 0.18 160 / 0.28)'
      : '1px solid oklch(0.78 0.18 25 / 0.28)',
  }
}

const emptyCard: CSSProperties = {
  padding: 24,
  borderRadius: 14,
  background: 'var(--card)',
  border: '1px solid var(--border)',
}

