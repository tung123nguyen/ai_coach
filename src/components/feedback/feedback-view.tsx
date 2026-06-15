import Link from 'next/link'
import type { CSSProperties } from 'react'
import {
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Pencil,
  Repeat,
  Compass,
  Target,
  Lightbulb,
  type LucideIcon,
} from 'lucide-react'
import Nav from '@/components/layout/nav'
import Footer from '@/components/layout/footer'
import type { Feedback, SessionEndReason, SessionJudgeResult } from '@/lib/types'
import type { FeedbackBlock } from '@/lib/coach/blocks'

interface FeedbackContentProps {
  sessionId: string
  feedback: Feedback
  situationName: string
  situationEmoji: string
  personaName: string
  situationId: string
  minutesDiff: number
  userMessageCount: number
  judgeResult: SessionJudgeResult | null
  endReason: SessionEndReason | null
}

export default function FeedbackView({
  sessionId,
  feedback,
  situationId,
  minutesDiff,
  userMessageCount,
  judgeResult,
  endReason,
}: FeedbackContentProps) {
  return (
    <main style={pageStyle}>
      <Nav current="chat" />

      <section style={heroSection}>
        <div aria-hidden style={heroGlow} />
        <div style={heroInner}>
          <div style={pillStyle}>
            <Sparkles size={13} style={{ color: 'var(--primary)' }} />
            Cuộc chat đã kết thúc
          </div>
          <h1 style={heroTitle}>
            <span style={{ color: 'var(--muted-foreground)' }}>Feedback từ</span>{' '}
            <span style={{ color: 'var(--foreground)' }}>Coach AI</span>
          </h1>
        </div>
      </section>

      <section style={contentSection}>
        <div style={contentInner}>
          <JudgeSummaryCard judgeResult={judgeResult} endReason={endReason} />

          <div style={statsCard}>
            <Stat label="Phút" value={minutesDiff} />
            <div style={statDivider} aria-hidden />
            <Stat label="Tin của bạn" value={userMessageCount} />
            <div style={statDivider} aria-hidden />
            <Stat label="Khối Coach" value={feedback.blocks.length} />
          </div>

          <div style={sectionHeader}>
            <p style={sectionEyebrow}>Kết quả Coach</p>
            <h2 style={sectionTitle}>Nhận xét chi tiết</h2>
          </div>

          <div style={blocksWrap}>
            {feedback.blocks.length === 0 ? (
              <EmptyBlocks />
            ) : (
              feedback.blocks.map((b, i) => <BlockRenderer key={i} block={b} />)
            )}
          </div>

          <div style={actionsRow}>
            <Link href={`/situation/${situationId}`} style={primaryAction} className="feedback-action-primary">
              <span>Làm lại từ đầu</span>
              <ArrowRight size={16} />
            </Link>
            <Link href="/situation" style={secondaryAction} className="feedback-action-secondary">
              Tình huống khác
            </Link>
            <Link href={`/chat/${sessionId}`} style={secondaryAction} className="feedback-action-secondary">
              Xem lại chat
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  )
}

function JudgeSummaryCard({
  judgeResult,
  endReason,
}: {
  judgeResult: SessionJudgeResult | null
  endReason: SessionEndReason | null
}) {
  const verdict = judgeResult?.verdict ?? null
  const accent =
    verdict === 'pass'
      ? {
          text: 'oklch(0.78 0.18 160)',
          bg: 'oklch(0.78 0.18 160 / 0.1)',
          border: 'oklch(0.78 0.18 160 / 0.3)',
        }
      : {
          text: 'oklch(0.78 0.18 25)',
          bg: 'oklch(0.78 0.18 25 / 0.1)',
          border: 'oklch(0.78 0.18 25 / 0.3)',
        }

  return (
    <div
      style={{
        marginBottom: 20,
        padding: 18,
        borderRadius: 14,
        background: 'var(--card)',
        border: `1px solid ${verdict ? accent.border : 'var(--border)'}`,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              minWidth: 74,
              padding: '6px 12px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: verdict ? accent.text : 'var(--muted-foreground)',
              background: verdict ? accent.bg : 'var(--secondary)',
              border: `1px solid ${verdict ? accent.border : 'var(--border)'}`,
            }}
          >
            {verdict ? verdict.toUpperCase() : 'ĐANG CHẤM'}
          </span>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>AI Judge</div>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
              {judgeResult ? `Score ${judgeResult.score}/100` : 'Chưa có kết quả chấm.'}
            </div>
          </div>
        </div>
        {judgeResult && (
          <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
            {endReason === 'manual'
              ? 'Kết thúc thủ công'
              : judgeResult.smurfing_detected
                ? 'Phát hiện smurfing'
                : 'Đã kiểm tra target band'}
          </div>
        )}
      </div>

      {judgeResult ? (
        <>
          <p style={{ margin: '14px 0 0', fontSize: 14, lineHeight: 1.6, color: 'var(--foreground)' }}>
            {judgeResult.reasoning}
          </p>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 14 }}>
            {(judgeResult.strengths ?? []).slice(0, 3).map((item) => (
              <span key={item} style={judgeTagPass}>
                {item}
              </span>
            ))}
            {(judgeResult.gaps ?? []).slice(0, 3).map((item) => (
              <span key={item} style={judgeTagFail}>
                {item}
              </span>
            ))}
          </div>
        </>
      ) : (
        <p style={{ margin: '14px 0 0', fontSize: 14, lineHeight: 1.6, color: 'var(--muted-foreground)' }}>
          Session đã kết thúc nhưng judge chưa chấm xong. Nhập lại feedback để cập nhật điểm.
        </p>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div style={{ flex: 1, textAlign: 'center' }}>
      <div style={statValue}>{value}</div>
      <div style={statLabel}>{label}</div>
    </div>
  )
}

function EmptyBlocks() {
  return <div style={emptyCard}>Coach chưa có nhận xét nào cho session này. Hãy chat thêm để Coach có dữ liệu.</div>
}

type Accent = {
  text: string
  bg: string
  border: string
}

const ACCENTS: Record<FeedbackBlock['type'], Accent> = {
  highlight: {
    text: 'oklch(0.78 0.18 160)',
    bg: 'oklch(0.78 0.18 160 / 0.1)',
    border: 'oklch(0.78 0.18 160 / 0.3)',
  },
  rewrite: {
    text: 'oklch(0.82 0.17 80)',
    bg: 'oklch(0.82 0.17 80 / 0.1)',
    border: 'oklch(0.82 0.17 80 / 0.3)',
  },
  pattern_callout: {
    text: 'oklch(0.7 0.18 295)',
    bg: 'oklch(0.7 0.18 295 / 0.1)',
    border: 'oklch(0.7 0.18 295 / 0.3)',
  },
  mental_model: {
    text: 'oklch(0.72 0.16 220)',
    bg: 'oklch(0.72 0.16 220 / 0.1)',
    border: 'oklch(0.72 0.16 220 / 0.3)',
  },
  exercise: {
    text: 'oklch(0.7 0.18 25)',
    bg: 'oklch(0.7 0.18 25 / 0.1)',
    border: 'oklch(0.7 0.18 25 / 0.3)',
  },
  tip: {
    text: 'oklch(0.7 0.18 255)',
    bg: 'oklch(0.7 0.18 255 / 0.1)',
    border: 'oklch(0.7 0.18 255 / 0.3)',
  },
}

const ICONS: Record<FeedbackBlock['type'], LucideIcon> = {
  highlight: CheckCircle2,
  rewrite: Pencil,
  pattern_callout: Repeat,
  mental_model: Compass,
  exercise: Target,
  tip: Lightbulb,
}

const TITLES: Record<FeedbackBlock['type'], string> = {
  highlight: 'Bạn làm tốt',
  rewrite: 'Có thể nói tốt hơn',
  pattern_callout: 'Pattern dài hạn',
  mental_model: 'Mô hình tư duy',
  exercise: 'Bài tập áp dụng',
  tip: 'Mẹo',
}

function BlockRenderer({ block }: { block: FeedbackBlock }) {
  switch (block.type) {
    case 'highlight':
      return (
        <BlockShell type="highlight">
          <Quote text={block.quote} index={block.message_index} />
          <p style={blockBody}>{block.reason}</p>
        </BlockShell>
      )

    case 'rewrite':
      return (
        <BlockShell type="rewrite">
          <Quote text={block.original} index={block.message_index} muted />
          <div style={blockSubsection}>
            <div style={blockSubLabel}>Phiên bản hay hơn</div>
            <p style={blockEmphasis}>&ldquo;{block.better}&rdquo;</p>
          </div>
          <p style={blockBodyMuted}>{block.reason}</p>
        </BlockShell>
      )

    case 'pattern_callout': {
      const accent = ACCENTS.pattern_callout
      return (
        <BlockShell type="pattern_callout">
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 12,
              marginBottom: 8,
            }}
          >
            <code
              style={{
                fontSize: 12,
                fontFamily: 'ui-monospace, monospace',
                color: accent.text,
                background: accent.bg,
                padding: '2px 8px',
                borderRadius: 4,
              }}
            >
              {block.pattern}
            </code>
            <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
              {block.sessions_seen} {block.sessions_seen === 1 ? 'session' : 'sessions'}
            </span>
          </div>
          <p style={blockBody}>{block.explanation}</p>
        </BlockShell>
      )
    }

    case 'mental_model':
      return (
        <BlockShell type="mental_model" titleOverride={block.title}>
          <p style={blockBody}>{block.framework}</p>
          {block.example && (
            <div style={blockSubsection}>
              <div style={blockSubLabel}>Ví dụ</div>
              <p style={blockEmphasis}>&ldquo;{block.example}&rdquo;</p>
            </div>
          )}
        </BlockShell>
      )

    case 'exercise':
      return (
        <BlockShell type="exercise">
          <p style={blockBody}>{block.instruction}</p>
          <div style={blockSubsection}>
            <div style={blockSubLabel}>Khi nào áp dụng</div>
            <p style={blockBody}>{block.when_to_apply}</p>
          </div>
        </BlockShell>
      )

    case 'tip':
      return (
        <BlockShell type="tip">
          <p style={blockBody}>{block.content}</p>
        </BlockShell>
      )
  }
}

function BlockShell({
  type,
  titleOverride,
  children,
}: {
  type: FeedbackBlock['type']
  titleOverride?: string
  children: React.ReactNode
}) {
  const accent = ACCENTS[type]
  const Icon = ICONS[type]
  const title = titleOverride ?? TITLES[type]

  return (
    <div
      style={{
        padding: 20,
        borderRadius: 14,
        background: 'var(--card)',
        border: '1px solid var(--border)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <span
          style={{
            height: 32,
            width: 32,
            borderRadius: 8,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: accent.bg,
            border: `1px solid ${accent.border}`,
            color: accent.text,
            flexShrink: 0,
          }}
        >
          <Icon size={16} strokeWidth={1.8} />
        </span>
        <span
          style={{
            fontSize: 14,
            fontWeight: 600,
            letterSpacing: '-0.01em',
            color: accent.text,
          }}
        >
          {title}
        </span>
      </div>
      {children}
    </div>
  )
}

function Quote({ text, index, muted }: { text: string; index: number; muted?: boolean }) {
  return (
    <div style={{ opacity: muted ? 0.7 : 1 }}>
      <div style={blockSubLabel}>Tin số {index}</div>
      <p style={blockEmphasis}>&ldquo;{text}&rdquo;</p>
    </div>
  )
}

const pageStyle: CSSProperties = {
  minHeight: '100vh',
  background: 'var(--background)',
  color: 'var(--foreground)',
}

const heroSection: CSSProperties = {
  position: 'relative',
  overflow: 'hidden',
  padding: '64px 24px 48px',
  textAlign: 'center',
}

const heroGlow: CSSProperties = {
  position: 'absolute',
  inset: 0,
  background: 'var(--gradient-hero)',
  pointerEvents: 'none',
}

const heroInner: CSSProperties = {
  position: 'relative',
  margin: '0 auto',
  maxWidth: 720,
}

const pillStyle: CSSProperties = {
  margin: '0 auto 28px',
  display: 'inline-flex',
  alignItems: 'center',
  gap: 8,
  padding: '6px 14px',
  borderRadius: 999,
  border: '1px solid var(--border)',
  background: 'oklch(0.16 0.02 260 / 0.6)',
  backdropFilter: 'blur(8px)',
  fontSize: 12,
  color: 'var(--muted-foreground)',
}

const heroTitle: CSSProperties = {
  margin: 0,
  fontSize: 'clamp(34px, 5vw, 52px)',
  fontWeight: 600,
  lineHeight: 1.1,
  letterSpacing: '-0.02em',
}

const contentSection: CSSProperties = {
  padding: '24px 24px 64px',
}

const contentInner: CSSProperties = {
  margin: '0 auto',
  maxWidth: 720,
}

const statsCard: CSSProperties = {
  display: 'flex',
  alignItems: 'stretch',
  padding: '20px 12px',
  borderRadius: 14,
  background: 'var(--card)',
  border: '1px solid var(--border)',
  marginBottom: 32,
}

const statDivider: CSSProperties = {
  width: 1,
  background: 'var(--border)',
}

const statValue: CSSProperties = {
  fontSize: 28,
  fontWeight: 600,
  letterSpacing: '-0.02em',
  color: 'var(--foreground)',
  lineHeight: 1.1,
}

const statLabel: CSSProperties = {
  marginTop: 6,
  fontSize: 12,
  textTransform: 'uppercase',
  letterSpacing: '0.14em',
  color: 'var(--muted-foreground)',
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
  fontSize: 24,
  fontWeight: 600,
  letterSpacing: '-0.01em',
}

const blocksWrap: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  marginBottom: 32,
}

const emptyCard: CSSProperties = {
  padding: 24,
  borderRadius: 14,
  background: 'var(--card)',
  border: '1px solid var(--border)',
  textAlign: 'center',
  fontSize: 14,
  color: 'var(--muted-foreground)',
}

const blockBody: CSSProperties = {
  margin: 0,
  fontSize: 14,
  lineHeight: 1.6,
  color: 'var(--foreground)',
}

const blockBodyMuted: CSSProperties = {
  margin: '12px 0 0',
  fontSize: 14,
  lineHeight: 1.6,
  color: 'var(--muted-foreground)',
}

const blockSubsection: CSSProperties = {
  marginTop: 12,
  paddingTop: 12,
  borderTop: '1px solid var(--border)',
}

const blockSubLabel: CSSProperties = {
  fontSize: 12,
  textTransform: 'uppercase',
  letterSpacing: '0.14em',
  color: 'var(--muted-foreground)',
  marginBottom: 6,
}

const blockEmphasis: CSSProperties = {
  margin: 0,
  fontSize: 14,
  fontStyle: 'italic',
  lineHeight: 1.6,
  color: 'var(--foreground)',
}

const actionsRow: CSSProperties = {
  display: 'flex',
  gap: 12,
  flexWrap: 'wrap',
}

const primaryAction: CSSProperties = {
  flex: 1,
  minWidth: 200,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  padding: '14px 20px',
  borderRadius: 10,
  background: 'var(--primary)',
  color: 'var(--primary-foreground)',
  fontSize: 14,
  fontWeight: 600,
  boxShadow: 'var(--shadow-glow)',
}

const secondaryAction: CSSProperties = {
  flex: 1,
  minWidth: 200,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '14px 20px',
  borderRadius: 10,
  background: 'var(--secondary)',
  border: '1px solid var(--border)',
  color: 'var(--foreground)',
  fontSize: 14,
  fontWeight: 500,
}

const judgeTagPass: CSSProperties = {
  padding: '4px 10px',
  borderRadius: 999,
  fontSize: 12,
  color: 'oklch(0.78 0.18 160)',
  background: 'oklch(0.78 0.18 160 / 0.1)',
  border: '1px solid oklch(0.78 0.18 160 / 0.25)',
}

const judgeTagFail: CSSProperties = {
  padding: '4px 10px',
  borderRadius: 999,
  fontSize: 12,
  color: 'oklch(0.78 0.18 25)',
  background: 'oklch(0.78 0.18 25 / 0.1)',
  border: '1px solid oklch(0.78 0.18 25 / 0.25)',
}
