'use client'

import { useState, useRef, useEffect, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { api } from '@/lib/api'
import type {
  Message,
  MessageFeedbackCard,
  Persona,
  SessionHealth,
  Situation,
} from '@/lib/types'
import { assessChatSessionHealth } from '@/lib/chat/session-health'
import { Icon } from '@/components/icon'
import Nav from '@/components/layout/nav'
import CollapsibleSidebar from '@/components/layout/collapsible-sidebar'
import ChatSidebar from '@/components/chat/chat-sidebar'

const GLYPH = 'bot'
const ACCENT = 'oklch(0.65 0.21 255)'

const AMBER = 'oklch(0.78 0.17 75)'
const AMBER_BG = 'oklch(0.78 0.17 75 / 0.08)'
const AMBER_BORDER = 'oklch(0.78 0.17 75 / 0.25)'

const iconBtn: CSSProperties = {
  height: 36, width: 36, borderRadius: 999,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  border: '1px solid var(--border)', background: 'transparent',
  color: 'var(--muted-foreground)',
}

const composerIcon: CSSProperties = {
  height: 34, width: 34, borderRadius: 999,
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  border: 0, background: 'transparent', color: 'var(--muted-foreground)',
}

function guardChipStyle(kind: 'warn' | 'danger'): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '4px 8px',
    borderRadius: 999,
    border: `1px solid ${kind === 'danger' ? 'oklch(0.6 0.245 27 / 0.28)' : 'oklch(0.78 0.17 75 / 0.28)'}`,
    background: kind === 'danger' ? 'oklch(0.6 0.245 27 / 0.1)' : 'oklch(0.78 0.17 75 / 0.08)',
    color: kind === 'danger' ? 'oklch(0.8 0.15 27)' : 'oklch(0.75 0.14 70)',
    fontWeight: 600,
    lineHeight: 1,
  }
}

interface ChatClientProps {
  sessionId: string
  initialMessages: Message[]
  persona: Persona
  situation: Situation
  sessionStatus?: 'active' | 'ended'
  initialHealth: SessionHealth
}

function getSecondsLeft(lockedUntil: string | null): number {
  if (!lockedUntil) return 0
  return Math.max(0, Math.ceil((new Date(lockedUntil).getTime() - Date.now()) / 1000))
}

export default function ChatReplay({
  sessionId,
  initialMessages,
  persona,
  situation,
  sessionStatus,
  initialHealth,
}: ChatClientProps) {
  const router = useRouter()
  const isEnded = sessionStatus === 'ended'
  const [messages, setMessages] = useState<Message[]>(initialMessages)
  const [health, setHealth] = useState<SessionHealth>(initialHealth)
  const [typing, setTyping] = useState(false)
  const [isEnding, setIsEnding] = useState(false)
  const [isEndConfirmOpen, setIsEndConfirmOpen] = useState(false)
  const [error, setError] = useState('')
  const [, setTick] = useState(0)
  const bottomRef = useRef<HTMLDivElement>(null)
  const isFirstRender = useRef(true)

  useEffect(() => {
    if (health.guard_state !== 'locked') return
    const id = window.setInterval(() => setTick((v) => v + 1), 1000)
    return () => window.clearInterval(id)
  }, [health.guard_state, health.locked_until])

  useEffect(() => {
    if (!bottomRef.current) return
    // Instant scroll on mount, smooth for subsequent updates.
    bottomRef.current.scrollIntoView({
      behavior: isFirstRender.current ? 'instant' : 'smooth',
      block: 'end',
    })
    isFirstRender.current = false
  }, [messages, typing])

  async function send(text: string) {
    const t = text.trim()
    if (!t || typing || isEnded || health.guard_state === 'locked') return

    const nextHealth = assessChatSessionHealth({
      messages,
      next_user_message: t,
    })
    setHealth(nextHealth)
    if (nextHealth.should_block_spam) {
      setError(`Session tạm khóa ${Math.max(0, Math.ceil((new Date(nextHealth.locked_until ?? Date.now()).getTime() - Date.now()) / 1000)) || 30}s vì tín hiệu spam.`)
      return
    }

    const tempId = `temp-${Date.now()}`
    const optimistic: Message = {
      id: tempId,
      sender: 'user',
      content: t,
      created_at: new Date().toISOString(),
    }
    setMessages(prev => [...prev, optimistic])
    setTyping(true)
    setError('')

    try {
      const data = await api.sendMessage(sessionId, t)
      if (data?.health) setHealth(data.health as SessionHealth)

      if (data?.session_ended) {
        router.push(`/feedback/${sessionId}`)
        return
      }

      // Replace optimistic with real user message (includes coach_card if triggered).
      const realUserMsg: Message = {
        id: data.user_message_id,
        sender: 'user',
        content: t,
        created_at: new Date().toISOString(),
        coach_card: data.coach_card ?? null,
      }
      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        content: data.ai_message,
        created_at: new Date().toISOString(),
      }
      setMessages(prev => [
        ...prev.filter(m => m.id !== tempId),
        realUserMsg,
        aiMsg,
      ])
    } catch (err) {
      setMessages(prev => prev.filter(m => m.id !== tempId))
      const data = err instanceof Error ? (err as Error & { data?: { health?: SessionHealth } }) : null
      if (data?.data?.health) setHealth(data.data.health)
      setError(err instanceof Error ? err.message : 'Gửi thất bại. Thử lại.')
    } finally {
      setTyping(false)
    }
  }

  function openEndConfirm() {
    if (isEnded || isEnding) return
    setIsEndConfirmOpen(true)
  }

  async function confirmEnd() {
    if (isEnded || isEnding) return
    setIsEnding(true)
    setIsEndConfirmOpen(false)
    setError('')
    try {
      await api.endSession(sessionId)
      router.push(`/feedback/${sessionId}`)
    } catch (err) {
      const apiError = err as Error & {
        status?: number
        data?: { detail?: string }
      }
      const detail =
        apiError.data?.detail ||
        apiError.message ||
        `Không thể kết thúc phiên${apiError.status ? ` (${apiError.status})` : ''}.`
      console.error('[chat-client] end session failed:', apiError)
      setError(detail)
      setIsEnding(false)
    }
  }

  const personaName = persona?.name || 'AI'
  const subtitle = isEnded ? 'Phiên đã kết thúc' : 'Phiên luyện tập'
  const isWarning = health.guard_state === 'warning'
  const lockedSeconds = getSecondsLeft(health.locked_until)
  const isLocked = health.guard_state === 'locked' && lockedSeconds > 0
  const isLockExpired = health.guard_state === 'locked' && lockedSeconds <= 0
  const lastSender = messages[messages.length - 1]?.sender
  const showBanner =
    (isWarning || isLocked || isLockExpired) &&
    (lastSender === 'user' || health.should_block_spam)
  const bannerKey = `${health.guard_state}-${health.spam_strike_count ?? 0}-${health.locked_until ?? 'none'}`

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', background: 'var(--background)' }}>
      <Nav current="chat" />
      <div style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        borderTop: '1px solid var(--border)',
        overflow: 'hidden',
      }}>
        <ChatSidebar currentSessionId={sessionId} />
        <main style={{ display: 'flex', flexDirection: 'column', position: 'relative', minHeight: 0, minWidth: 0, flex: 1, overflow: 'hidden', background: 'var(--background)' }}>
          <ChatHeader
            personaName={personaName}
            subtitle={subtitle}
            isEnded={isEnded}
            isEnding={isEnding}
            isEndConfirmOpen={isEndConfirmOpen}
            onEnd={openEndConfirm}
            sessionId={sessionId}
          />
          <EndSessionBanner
            open={isEndConfirmOpen && !isEnding}
            onCancel={() => setIsEndConfirmOpen(false)}
            onConfirm={confirmEnd}
          />
          <div style={{
            flex: 1, overflowY: 'auto',
            padding: '24px 28px',
            display: 'flex', flexDirection: 'column', gap: 14,
          }}>
            {messages.map(m => <MessageBubble key={m.id} m={m} />)}
            {typing && <TypingIndicator />}
            {error && (
              <div className="fade-in" style={{
                alignSelf: 'center', fontSize: 12,
                padding: '8px 14px', borderRadius: 999,
                border: '1px solid oklch(0.6 0.245 27 / 0.3)',
                background: 'oklch(0.6 0.245 27 / 0.1)', color: 'oklch(0.8 0.15 27)',
              }}>{error}</div>
            )}
            <div ref={bottomRef} />
          </div>
          {showBanner && (
            <div
              key={bannerKey}
              className="fade-in"
              style={{
                margin: '0 24px 12px',
                borderRadius: 12,
                padding: '12px 14px',
                border: `1px solid ${(isLocked || isLockExpired) ? 'oklch(0.6 0.245 27 / 0.35)' : 'oklch(0.78 0.17 75 / 0.35)'}`,
                background: (isLocked || isLockExpired) ? 'oklch(0.6 0.245 27 / 0.12)' : 'oklch(0.78 0.17 75 / 0.1)',
                color: (isLocked || isLockExpired) ? 'oklch(0.8 0.15 27)' : 'oklch(0.42 0.12 70)',
                fontSize: 14,
                lineHeight: 1.5,
                animation: 'toast-hide 2.6s ease forwards',
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: 4 }}>
                {isLocked
                  ? 'Session tạm khóa'
                  : isLockExpired
                    ? 'Session sẵn sàng lại'
                    : 'Cảnh báo spam sớm'}
              </div>
              <div>
                {isLocked
                  ? `Hệ thống tạm khóa vì spam. Thử lại sau ${lockedSeconds || 30}s, hoặc đổi hướng câu hỏi.`
                  : isLockExpired
                    ? 'Cooldown đã hết. Bạn có thể hỏi tiếp.'
                    : `Hệ thống đang thấy tín hiệu spam trong chuỗi gần nhất. Còn ${Math.max(0, 5 - (health.spam_strike_count ?? 0))} lần nữa là khóa 30s.`}
              </div>
              <div style={{
                marginTop: 8,
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
                fontSize: 12,
              }}>
                <span style={guardChipStyle(isLocked || isLockExpired ? 'danger' : 'warn')}>
                  Risk {health.spam_risk_score}/100
                </span>
                <span style={guardChipStyle(isLocked || isLockExpired ? 'danger' : 'warn')}>
                  Repeat {Math.round(health.repeat_ratio * 100)}%
                </span>
                <span style={guardChipStyle(isLocked || isLockExpired ? 'danger' : 'warn')}>
                  Rapid {Math.round(health.rapid_fire_ratio * 100)}%
                </span>
                {typeof health.spam_strike_count === 'number' ? (
                  <span style={guardChipStyle(isLocked || isLockExpired ? 'danger' : 'warn')}>
                    Strikes {health.spam_strike_count}/5
                  </span>
                ) : null}
                {isLocked ? (
                  <span style={guardChipStyle('danger')}>
                    Resume in {lockedSeconds || 30}s
                  </span>
                ) : null}
              </div>
              <div style={{ marginTop: 8, fontSize: 12, opacity: 0.9 }}>
                {health.reason}
              </div>
            </div>
          )}
          {!isEnded && (
            <Composer onSend={send} disabled={typing || isEnding || isLocked} />
          )}
          <EndSessionModal open={isEnding} />
        </main>
        <CollapsibleSidebar
          storageKey="chat-right-sidebar"
          side="right"
          defaultOpen
          defaultWidth={320}
          collapsedWidth={60}
          minWidth={200}
          maxWidth={500}
        >
          {state => (
          <InfoPanelContent
              situation={situation}
              isCollapsed={state.isCollapsed}
              isMobile={state.isMobile}
            />
          )}
        </CollapsibleSidebar>
      </div>
    </div>
  )
}

function ChatHeader({
  personaName,
  subtitle,
  isEnded,
  isEnding,
  isEndConfirmOpen,
  onEnd,
  sessionId,
}: {
  personaName: string
  subtitle: string
  isEnded: boolean
  isEnding: boolean
  isEndConfirmOpen: boolean
  onEnd: () => void
  sessionId: string
}) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 16,
      padding: '16px 24px',
      borderBottom: '1px solid var(--border)',
      background: 'oklch(0.06 0.01 260 / 0.85)',
      backdropFilter: 'blur(12px)',
      position: 'sticky', top: 0, zIndex: 5,
    }}>
      <Link href="/situation" style={{
        ...iconBtn,
        background: 'var(--secondary)', color: 'var(--foreground)',
        }} aria-label="Quay lại">
        <Icon name="arrow-left" size={16} />
      </Link>
      <div style={{
        position: 'relative',
        height: 44, width: 44, borderRadius: 12,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        backgroundColor: 'oklch(0.65 0.21 255 / 0.14)',
        border: `1px solid ${ACCENT}`,
        color: ACCENT,
      }}>
        <Icon name={GLYPH} size={20} strokeWidth={1.5} />
        <span style={{
          position: 'absolute', bottom: -2, right: -2,
          height: 12, width: 12, borderRadius: 999,
          background: isEnded ? 'var(--muted-foreground)' : 'oklch(0.7 0.15 145)',
          border: '2px solid var(--background)',
        }} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 600 }}>
          {personaName}
          <Icon name="badge-check" size={14} style={{ color: 'var(--primary)' }} />
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
          {isEnded ? 'Đã kết thúc' : 'Đang chạy'} · {subtitle}
        </div>
      </div>
      {isEnded ? (
        <Link href={`/feedback/${sessionId}`} className="chat-feedback-link" style={{
          ...iconBtn, width: 'auto', padding: '0 14px', gap: 6,
          background: 'var(--primary)', color: 'var(--primary-foreground)', border: 0,
          fontSize: 14, fontWeight: 500,
        }}>
          Nhận xét <Icon name="arrow-right" size={14} />
        </Link>
      ) : (
        <button onClick={onEnd} disabled={isEnding || isEndConfirmOpen} className="chat-end-btn" style={{
          ...iconBtn, width: 'auto', padding: '0 14px',
          fontSize: 14, color: 'var(--foreground)', background: 'var(--secondary)',
        }}>
          {isEnding ? 'Đang kết thúc…' : 'Kết thúc'}
        </button>
      )}
    </div>
  )
}

function EndSessionBanner({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 110,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      background: 'oklch(0.04 0.01 260 / 0.18)',
      backdropFilter: 'blur(4px)',
    }}>
      <div style={{
        width: 'min(360px, 100%)',
        padding: '14px 16px',
        borderRadius: 18,
        border: '1px solid oklch(0.65 0.21 255 / 0.18)',
        background: 'var(--card)',
        boxShadow: '0 20px 60px oklch(0 0 0 / 0.28)',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div style={{
            height: 28,
            width: 28,
            borderRadius: 999,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'oklch(0.65 0.21 255 / 0.14)',
            border: '1px solid oklch(0.65 0.21 255 / 0.28)',
            color: ACCENT,
            flexShrink: 0,
          }}>
            <Icon name="sparkles" size={14} strokeWidth={1.8} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--foreground)' }}>
              Bạn sắp kết thúc phiên
            </div>
            <div style={{ marginTop: 3, fontSize: 12, lineHeight: 1.45, color: 'var(--muted-foreground)' }}>
              Xác nhận xong là hệ thống chấm điểm và chuyển sang kết quả.
            </div>
            <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                onClick={onCancel}
                className="chat-cancel-btn"
                style={{
                  ...iconBtn,
                  width: 'auto',
                  padding: '0 14px',
                  height: 32,
                  fontSize: 14,
                  background: 'transparent',
                  color: 'var(--foreground)',
                }}
              >
                Hủy
              </button>
              <button
                onClick={onConfirm}
                className="chat-confirm-btn"
                style={{
                  ...iconBtn,
                  width: 'auto',
                  padding: '0 14px',
                  height: 32,
                  fontSize: 14,
                  background: ACCENT,
                  color: 'white',
                  borderColor: 'transparent',
                }}
              >
                Xác nhận & chấm điểm
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function EndSessionModal({ open }: { open: boolean }) {
  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 120,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      background: 'oklch(0.04 0.01 260 / 0.24)',
      backdropFilter: 'blur(6px)',
    }}>
      <div style={{
        width: 'min(330px, 100%)',
        padding: '15px 16px',
        borderRadius: 18,
        border: '1px solid var(--border)',
        background: 'var(--card)',
        boxShadow: '0 16px 48px oklch(0 0 0 / 0.28)',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
      }}>
        <div style={{
          height: 16,
          width: 16,
          borderRadius: 999,
          border: '2px solid var(--muted-foreground)',
          borderTopColor: 'transparent',
          animation: 'spin 0.8s linear infinite',
          flexShrink: 0,
        }} />
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--foreground)' }}>
            Đang tạo kết quả
          </div>
          <div style={{ marginTop: 3, fontSize: 12, color: 'var(--muted-foreground)', lineHeight: 1.45 }}>
            Hệ thống đang chấm điểm và dựng feedback cuối phiên.
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function InfoPanelContent({
  situation,
  isCollapsed,
  isMobile,
}: {
  situation: Situation
  isCollapsed: boolean
  isMobile: boolean
}) {
  return <ScenarioSidebar situation={situation} compact={isCollapsed && !isMobile} />
}

export function InfoPanel({ situation }: { situation: Situation }) {
  return <ScenarioSidebar situation={situation} compact={false} />
}

function ScenarioSidebar({
  situation,
  compact,
}: {
  situation: Situation
  compact: boolean
}) {
  const persona = situation.persona_data

  if (compact) {
    return (
      <aside style={{
        height: '100%',
        padding: '14px 8px',
        display: 'block',
        overflow: 'hidden',
      }}>
      </aside>
    )
  }

  return (
    <aside style={{
      width: '100%',
      minHeight: 0,
      padding: 20,
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
      background: 'oklch(0.07 0.012 260)',
      overflowY: 'auto',
    }}>
      <ScenarioSection label="Bối cảnh">
        <div style={{
          padding: '14px 16px',
          borderRadius: 16,
          border: '1px solid var(--border)',
          background: 'var(--card)',
          color: 'var(--foreground)',
          fontSize: 13.5,
          lineHeight: 1.7,
          whiteSpace: 'pre-wrap',
        }}>
          {situation.description || 'Chưa có mô tả bối cảnh cho phiên này.'}
        </div>
      </ScenarioSection>

      <ScenarioSection label="Nhân vật">
        <div style={{
          padding: '14px 16px',
          borderRadius: 16,
          border: '1px solid var(--border)',
          background: 'var(--card)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ fontSize: 14.5, fontWeight: 650 }}>
              {persona.name}
            </div>
            <span style={infoPillStyle}>{persona.age} tuổi</span>
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.65, color: 'var(--muted-foreground)' }}>
            {persona.background}
          </div>
          <div style={{ fontSize: 12, lineHeight: 1.65, color: 'var(--muted-foreground)' }}>
            <span style={{ color: 'var(--foreground)', fontWeight: 500 }}>Tính cách:</span> {persona.personality}
          </div>
          {persona.goal ? (
            <div style={{ fontSize: 12, lineHeight: 1.65, color: 'var(--muted-foreground)' }}>
              <span style={{ color: 'var(--foreground)', fontWeight: 500 }}>Mục tiêu:</span> {persona.goal}
            </div>
          ) : null}
        </div>
      </ScenarioSection>
    </aside>
  )
}

function ScenarioSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section>
      <div style={{
        fontSize: 12,
        fontWeight: 700,
        color: ACCENT,
        textTransform: 'uppercase',
        letterSpacing: '0.12em',
        marginBottom: 8,
      }}>
        {label}
      </div>
      {children}
    </section>
  )
}

const infoPillStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '4px 8px',
  borderRadius: 999,
  border: '1px solid var(--border)',
  background: 'var(--secondary)',
  color: 'var(--muted-foreground)',
  fontSize: 12,
  fontWeight: 600,
  lineHeight: 1,
}

function MessageBubble({ m }: { m: Message }) {
  if (m.sender === 'user') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }} className="fade-in">
        <div style={{
          maxWidth: '70%',
          padding: '12px 16px',
          borderRadius: '18px 18px 4px 18px',
          background: 'var(--primary)',
          color: 'var(--primary-foreground)',
          fontSize: 15, lineHeight: 1.5,
          boxShadow: '0 1px 0 oklch(1 0 0 / 0.05)',
          whiteSpace: 'pre-wrap',
        }}>{m.content}</div>
        {m.coach_card && (
          <div style={{ maxWidth: '70%', width: '100%' }}>
            <MessageFeedbackCardInline card={m.coach_card} />
          </div>
        )}
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }} className="fade-in">
      <div style={{
        height: 32, width: 32, borderRadius: 999, flexShrink: 0,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        background: 'oklch(0.65 0.21 255 / 0.12)',
        border: '1px solid oklch(0.65 0.21 255 / 0.3)',
        color: ACCENT,
      }}>
        <Icon name={GLYPH} size={14} strokeWidth={1.6} />
      </div>
      <div style={{
        maxWidth: '70%',
        padding: '12px 16px',
        borderRadius: '18px 18px 18px 4px',
        background: 'var(--secondary)',
        color: 'var(--foreground)',
        fontSize: 15, lineHeight: 1.55,
        whiteSpace: 'pre-wrap',
        border: '1px solid var(--border)',
      }}>{m.content}</div>
    </div>
  )
}

function MessageFeedbackCardInline({ card }: { card: MessageFeedbackCard }) {
  const [expanded, setExpanded] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  if (dismissed) return null

  // Group blocks by type so each section renders as a unit, even if the agent
  // emitted them interleaved.
  const rewrites = card.blocks.filter(b => b.type === 'rewrite')
  const directions = card.blocks.filter(b => b.type === 'thinking_direction')
  const patterns = card.blocks.filter(b => b.type === 'pattern_nudge')
  const tips = card.blocks.filter(b => b.type === 'tip')

  return (
    <div className="fade-in" style={{
      marginTop: 6,
      borderRadius: 10,
      border: `1px solid ${AMBER_BORDER}`,
      background: AMBER_BG,
      overflow: 'hidden',
    }}>
      {/* Tier 1 â€” always visible */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '8px 12px',
      }}>
        <Icon name="lightbulb" size={13} style={{ color: AMBER, flexShrink: 0 }} />
        <span style={{
          flex: 1, fontSize: 12, color: 'var(--foreground)', lineHeight: 1.4,
        }}>
          Góp ý: {card.issue}
        </span>
        <button
          onClick={() => setExpanded(e => !e)}
          style={{
            fontSize: 12, color: AMBER, fontWeight: 500,
            background: 'transparent', border: 0, cursor: 'pointer',
            padding: '2px 6px', borderRadius: 4, flexShrink: 0,
            fontFamily: 'inherit',
          }}
        >
          {expanded ? 'Thu gọn ↑' : 'Chi tiết ↓'}
        </button>
        <button
          onClick={() => setDismissed(true)}
          style={{
            fontSize: 14, lineHeight: 1, color: 'var(--muted-foreground)',
            background: 'transparent', border: 0, cursor: 'pointer',
            padding: '2px 2px', flexShrink: 0,
            fontFamily: 'inherit',
          }}
          aria-label="Dismiss"
        >
          <Icon name="x" size={14} />
        </button>
      </div>

      {/* Tier 2 â€” expanded details, dynamic per-block */}
      {expanded && (
        <div style={{
          padding: '10px 12px 12px',
          borderTop: `1px solid ${AMBER_BORDER}`,
          display: 'flex', flexDirection: 'column', gap: 12,
        }}>
          {patterns.map((b, i) =>
            b.type === 'pattern_nudge' ? (
              <CoachSection key={`p-${i}`} label={`Mẫu · ${b.sessions_seen} phiên`}>
                <code style={{
                  fontSize: 12, color: 'oklch(0.7 0.17 295)',
                  background: 'oklch(0.7 0.17 295 / 0.12)',
                  padding: '2px 6px', borderRadius: 4,
                  display: 'inline-block', marginBottom: 6,
                }}>
                  {b.pattern}
                </code>
                <div style={{ fontSize: 12, color: 'var(--muted-foreground)', lineHeight: 1.55 }}>
                  {b.explanation}
                </div>
              </CoachSection>
            ) : null,
          )}

          {directions.length > 0 && (
            <CoachSection label="Hướng tư duy">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {directions.map((b, i) =>
                  b.type === 'thinking_direction' ? (
                    <div key={i} style={{
                      fontSize: 12, color: 'var(--foreground)', lineHeight: 1.55,
                    }}>
                      • {b.content}
                    </div>
                  ) : null,
                )}
              </div>
            </CoachSection>
          )}

          {rewrites.length > 0 && (
            <CoachSection label="Câu trả lời mẫu">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {rewrites.map((b, i) =>
                  b.type === 'rewrite' ? (
                    <div key={i} style={{
                      fontSize: 14, padding: '10px 12px', borderRadius: 7,
                      background: 'oklch(0.78 0.17 75 / 0.1)',
                      border: '1px solid oklch(0.78 0.17 75 / 0.2)',
                      color: 'var(--foreground)', lineHeight: 1.55,
                      whiteSpace: 'pre-wrap',
                    }}>
                      <div style={{
                        fontSize: 12, color: AMBER, fontWeight: 600,
                        textTransform: 'uppercase', letterSpacing: '0.08em',
                        marginBottom: 4,
                      }}>
                        {b.angle}
                      </div>
                      {b.better}
                    </div>
                  ) : null,
                )}
              </div>
            </CoachSection>
          )}

          {tips.length > 0 && (
            <CoachSection label="Mẹo">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {tips.map((b, i) =>
                  b.type === 'tip' ? (
                    <div key={i} style={{
                      fontSize: 12, color: 'var(--foreground)', lineHeight: 1.55,
                    }}>
                      • {b.content}
                    </div>
                  ) : null,
                )}
              </div>
            </CoachSection>
          )}

          {card.blocks.length === 0 && (
            <div style={{
              fontSize: 12, color: 'var(--muted-foreground)', fontStyle: 'italic',
            }}>
              (Coach chưa có gợi ý chi tiết)
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function CoachSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{
        fontSize: 12, fontWeight: 700, color: AMBER,
        textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 6,
      }}>
        {label}
      </div>
      {children}
    </div>
  )
}

function TypingIndicator() {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }} className="fade-in">
      <div style={{
        height: 32, width: 32, borderRadius: 999, flexShrink: 0,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        background: 'oklch(0.65 0.21 255 / 0.12)',
        border: '1px solid oklch(0.65 0.21 255 / 0.3)',
        color: ACCENT,
      }}>
        <Icon name={GLYPH} size={14} strokeWidth={1.6} />
      </div>
      <div style={{
        padding: '14px 18px',
        borderRadius: '18px 18px 18px 4px',
        background: 'var(--secondary)',
        border: '1px solid var(--border)',
        display: 'flex', gap: 5, alignItems: 'center',
      }}>
        {[0, 1, 2].map(i => (
          <span key={i} style={{
            height: 6, width: 6, borderRadius: 999,
            background: 'var(--muted-foreground)',
            animation: `typing 1.2s ${i * 0.15}s infinite ease-in-out`,
          }} />
        ))}
      </div>
    </div>
  )
}

function Composer({ onSend, disabled }: { onSend: (t: string) => void; disabled: boolean }) {
  const [text, setText] = useState('')
  const [isListening, setIsListening] = useState(false)
  const [speechError, setSpeechError] = useState('')
  const [speechSupported, setSpeechSupported] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const speechLangRef = useRef('vi-VN')
  const retryCountRef = useRef(0)
  const retryTimerRef = useRef<number | null>(null)
  const baseTextRef = useRef('')

  useEffect(() => {
    if (typeof window === 'undefined') return
    let cancelled = false
    const ctor = getSpeechRecognitionCtor()
    Promise.resolve().then(() => {
      if (!cancelled) setSpeechSupported(ctor !== null)
    })

    if (!ctor) return () => { cancelled = true }

    const recognition = new ctor()
    recognition.lang = speechLangRef.current
    recognition.continuous = false
    recognition.interimResults = true

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map(result => result[0]?.transcript ?? '')
        .join(' ')
        .trim()

      if (!transcript) return
      const prefix = baseTextRef.current.trim()
      setText(prefix ? `${prefix} ${transcript}` : transcript)
      setSpeechError('')
    }

    recognition.onstart = () => {
      setIsListening(true)
      setSpeechError('')
    }

    recognition.onend = () => {
      setIsListening(false)
    }

    recognition.onerror = (event) => {
      setIsListening(false)
      const nextLang = getNextSpeechLanguage(speechLangRef.current)
      const canRetry = (event.error === 'network' || event.error === 'language-not-supported' || event.error === 'service-not-allowed') && nextLang && retryCountRef.current < 1

      if (canRetry) {
        retryCountRef.current += 1
        speechLangRef.current = nextLang
        setSpeechError(`Đang thử lại bằng ${nextLang}...`)
        if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current)
        retryTimerRef.current = window.setTimeout(() => {
          retryTimerRef.current = null
          void startSpeechRecognition(recognition, nextLang, setSpeechError)
        }, 250)
        return
      }

      setSpeechError(getSpeechErrorMessage(event.error))
    }

    recognition.onnomatch = () => {
      setSpeechError('Không nhận rõ giọng nói. Thử nói lại.')
    }

    recognitionRef.current = recognition

    return () => {
      cancelled = true
      retryCountRef.current = 0
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current)
        retryTimerRef.current = null
      }
      recognition.onresult = null
      recognition.onstart = null
      recognition.onend = null
      recognition.onerror = null
      recognition.onnomatch = null
      recognition.stop()
      recognitionRef.current = null
    }
  }, [])

  const send = () => {
    const t = text.trim()
    if (!t) return
    stopListening()
    onSend(t)
    setText('')
  }

  function stopListening() {
    const recognition = recognitionRef.current
    if (!recognition) return
    recognition.stop()
  }

  function toggleListening() {
    if (!speechSupported || disabled) return
    const recognition = recognitionRef.current
    if (!recognition) return

    if (isListening) {
      recognition.stop()
      return
    }

    retryCountRef.current = 0
    speechLangRef.current = resolveSpeechLanguage()
    recognition.lang = speechLangRef.current
    baseTextRef.current = text
    setSpeechError('')
    void startSpeechRecognition(recognition, speechLangRef.current, setSpeechError)
  }

  const canUseSpeech = speechSupported && !disabled
  return (
    <div style={{ padding: '12px 24px 20px', background: 'oklch(0.06 0.01 260)' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '10px 14px',
        borderRadius: 999,
        background: 'var(--card)',
        border: '1px solid var(--border)',
        opacity: disabled ? 0.6 : 1,
      }}>
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
          disabled={disabled}
          placeholder="Luyện nội dung của bạn..."
          style={{
            flex: 1, background: 'transparent', border: 0, outline: 'none',
            color: 'var(--foreground)', fontSize: 15, fontFamily: 'inherit',
            padding: '4px 0 4px 10px',
          }}
        />
        <button
          type="button"
          onClick={toggleListening}
          disabled={!canUseSpeech}
          aria-label={isListening ? 'Dừng voice input' : 'Bật voice input'}
          title={
            !speechSupported
              ? 'Trình duyệt không hỗ trợ voice input'
              : isListening
                ? 'Dừng ghi âm'
                : 'Nhập bằng giọng nói'
          }
          style={{
            ...composerIcon,
            background: isListening ? 'oklch(0.65 0.21 255 / 0.14)' : 'transparent',
            color: isListening ? 'var(--primary)' : 'var(--muted-foreground)',
            opacity: canUseSpeech ? 1 : 0.45,
            cursor: canUseSpeech ? 'pointer' : 'not-allowed',
          }}
        >
          <Icon name="mic" size={16} />
        </button>
        <button onClick={send} disabled={disabled || !text.trim()} style={{
          ...composerIcon,
          background: text.trim() ? 'var(--primary)' : 'transparent',
          color: text.trim() ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
          transition: 'background 0.15s',
        }} aria-label="Send">
          <Icon name="send-horizontal" size={16} />
        </button>
      </div>
      {speechError ? (
        <div style={{ marginTop: 6, fontSize: 12, color: 'oklch(0.78 0.18 25)' }}>
          {speechError}
        </div>
      ) : !speechSupported ? (
        <div style={{ marginTop: 6, fontSize: 12, color: 'var(--muted-foreground)' }}>
          Voice input chưa support trên browser này.
        </div>
      ) : isListening ? (
        <div style={{ marginTop: 6, fontSize: 12, color: 'var(--primary)' }}>
          Đang nghe... nói xong thì bấm mic lần nữa hoặc chờ tự dừng.
        </div>
      ) : null}
      <div style={{ marginTop: 8, fontSize: 12, color: 'var(--muted-foreground)', textAlign: 'center' }}>
        Coach AI · Phản hồi chỉ là khung luyện tập, không phải lời khuyên chuyên môn.
      </div>
    </div>
  )
}

type SpeechRecognitionError = 'no-speech' | 'aborted' | 'audio-capture' | 'network' | 'not-allowed' | 'service-not-allowed' | 'bad-grammar' | 'language-not-supported'

interface SpeechRecognitionEventLike extends Event {
  results: SpeechRecognitionResultList
  resultIndex: number
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: SpeechRecognitionError | string
}

interface SpeechRecognitionInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  processLocally?: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onstart: (() => void) | null
  onend: (() => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onnomatch: (() => void) | null
  start: () => void
  stop: () => void
}

interface SpeechRecognitionConstructor {
  new (): SpeechRecognitionInstance
  available?: (options: { langs: string[]; processLocally?: boolean }) => Promise<'available' | 'downloading' | 'downloadable' | 'unavailable'>
  install?: (options: { langs: string[] }) => Promise<boolean>
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  const w = window as Window & {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

function resolveSpeechLanguage(): string {
  if (typeof navigator === 'undefined') return 'vi-VN'
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language]
  for (const lang of langs) {
    if (!lang) continue
    const normalized = lang.toLowerCase()
    if (normalized.startsWith('vi')) return 'vi-VN'
    if (normalized.startsWith('en')) return 'en-US'
  }
  return navigator.language || 'vi-VN'
}

function getNextSpeechLanguage(current: string): string | null {
  const candidates = [
    'vi-VN',
    'en-US',
  ]
  const idx = candidates.findIndex(lang => lang.toLowerCase() === current.toLowerCase())
  if (idx < 0 || idx >= candidates.length - 1) return null
  return candidates[idx + 1]
}

async function startSpeechRecognition(
  recognition: SpeechRecognitionInstance,
  lang: string,
  setSpeechError: (message: string) => void,
) {
  const ctor = getSpeechRecognitionCtor()
  if (!ctor) {
    setSpeechError('Trình duyệt không hỗ trợ voice input.')
    return
  }

  const localReady = await tryEnableLocalSpeechRecognition(ctor, lang)
  if (localReady !== null) {
    recognition.processLocally = localReady
  }

  try {
    recognition.start()
  } catch (err) {
    setSpeechError(err instanceof Error ? err.message : 'Không thể bật voice recognition.')
  }
}

async function tryEnableLocalSpeechRecognition(
  ctor: SpeechRecognitionConstructor,
  lang: string,
): Promise<boolean | null> {
  if (!ctor.available) return null

  try {
    const status = await ctor.available({ langs: [lang], processLocally: true })
    if (status === 'available') return true
    if (status === 'downloadable' || status === 'downloading') {
      if (ctor.install) {
        return await ctor.install({ langs: [lang] })
      }
      return true
    }
    return false
  } catch {
    return null
  }
}

function getSpeechErrorMessage(error: string): string {
  switch (error) {
    case 'no-speech':
      return 'Không nhận giọng nói. Thử nói lại.'
    case 'audio-capture':
      return 'Không thấy microphone. Kiểm tra quyền mic.'
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Bị chặn quyền microphone trong browser.'
    case 'network':
      return 'Speech service không khả dụng. Thử browser khác.'
    case 'aborted':
      return 'Voice input đã dừng.'
    case 'language-not-supported':
      return 'Ngôn ngữ này chưa support. Thử ngôn ngữ khác.'
    case 'bad-grammar':
      return 'Voice recognition lỗi grammar.'
    default:
      return 'Không bật được voice input.'
  }
}
