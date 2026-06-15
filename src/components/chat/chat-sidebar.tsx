'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Icon } from '@/components/icon'
import { api } from '@/lib/api'
import type { RecentSession } from '@/app/api/sessions/recent/route'

const ACCENT = 'oklch(0.65 0.21 255)'

const CATEGORY_ICONS: Record<string, string> = {
  work: 'briefcase',
  daily: 'message-square',
  social: 'users',
  dating: 'sparkles',
}

const iconBtn: CSSProperties = {
  height: 36,
  width: 36,
  borderRadius: 999,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  border: '1px solid var(--border)',
  background: 'transparent',
  color: 'var(--muted-foreground)',
}

type SessionFilter = 'all' | 'active' | 'ended'

const FILTER_LABELS: Record<SessionFilter, string> = {
  all: 'Tất cả',
  active: 'Đang chạy',
  ended: 'Đã kết thúc',
}

interface Props {
  currentSessionId?: string | null
}

export default function ChatSidebar({ currentSessionId = null }: Props) {
  const router = useRouter()
  const [sessions, setSessions] = useState<RecentSession[]>([])
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<SessionFilter>('all')
  const [navigatingId, setNavigatingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<RecentSession | null>(null)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    let cancelled = false
    api
      .getRecentSessions()
      .then((data: { sessions: RecentSession[] }) => {
        if (cancelled) return
        setSessions(data.sessions)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  function open(target: RecentSession) {
    if (target.id === currentSessionId) return
    if (navigatingId) return
    setNavigatingId(target.id)
    router.push(`/chat/${target.id}`)
  }

  function requestDelete(target: RecentSession) {
    if (deletingId) return
    setDeleteError('')
    setConfirmTarget(target)
  }

  function cancelDelete() {
    if (deletingId) return
    setConfirmTarget(null)
    setDeleteError('')
  }

  async function confirmDelete() {
    const target = confirmTarget
    if (!target || deletingId) return
    setDeletingId(target.id)
    setDeleteError('')
    try {
      await api.deleteSession(target.id)
      setSessions((prev) => prev.filter((s) => s.id !== target.id))
      setConfirmTarget(null)
      if (target.id === currentSessionId) {
        router.push('/chat')
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể xóa phiên.'
      setDeleteError(message)
    } finally {
      setDeletingId(null)
    }
  }

  const filtered = sessions.filter(s => {
    if (filter === 'active' && s.status !== 'active') return false
    if (filter === 'ended' && s.status !== 'ended') return false
    if (!search) return true
    const q = search.toLowerCase()
    return (
      s.situation_name.toLowerCase().includes(q) ||
      s.persona_name.toLowerCase().includes(q)
    )
  })

  return (
    <aside
      className="chat-sidebar"
      style={{
        width: 320,
        borderRight: '1px solid var(--border)',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        background: 'oklch(0.07 0.012 260)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: '20px 20px 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600, letterSpacing: '-0.01em' }}>
          Phiên
        </h2>
        <Link
          href="/situation"
          style={{ ...iconBtn, height: 32, width: 32 }}
          aria-label="Phiên mới"
        >
          <Icon name="square-pen" size={14} />
        </Link>
      </div>

      <div style={{ padding: '0 20px 12px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 999,
            background: 'var(--secondary)',
            border: '1px solid var(--border)',
            color: 'var(--muted-foreground)',
            fontSize: 14,
          }}
        >
          <Icon name="search" size={14} />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Tìm phiên"
            style={{
              background: 'transparent',
              border: 0,
              outline: 'none',
              flex: 1,
              color: 'var(--foreground)',
              fontSize: 14,
              fontFamily: 'inherit',
            }}
          />
        </div>
      </div>

      <div style={{ padding: '0 20px 8px', display: 'flex', gap: 18, fontSize: 14 }}>
        {(['all', 'active', 'ended'] as SessionFilter[]).map(t => {
          const active = filter === t
          return (
            <button
              key={t}
              onClick={() => setFilter(t)}
              style={{
                paddingBottom: 6,
                background: 'transparent',
                border: 0,
                borderBottom: `1px solid ${active ? 'var(--primary)' : 'transparent'}`,
                color: active ? 'var(--primary)' : 'var(--muted-foreground)',
                fontWeight: active ? 600 : 400,
                fontSize: 14,
                fontFamily: 'inherit',
                cursor: 'pointer',
                textTransform: 'capitalize',
              }}
            >
              {FILTER_LABELS[t]}
            </button>
          )
        })}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '4px 8px 16px' }}>
        {loading ? (
          <div
            style={{
              padding: '24px 16px',
              fontSize: 14,
              color: 'var(--muted-foreground)',
              textAlign: 'center',
            }}
          >
            Đang tải…
          </div>
        ) : filtered.length === 0 ? (
          <div
            style={{
              padding: '24px 16px',
              fontSize: 14,
              color: 'var(--muted-foreground)',
              textAlign: 'center',
            }}
          >
            {search ? 'Không tìm thấy session nào.' : 'Chưa có session nào.'}
          </div>
        ) : (
          filtered.map(s => (
            <SidebarItem
              key={s.id}
              session={s}
              isCurrent={s.id === currentSessionId}
              isNavigating={navigatingId === s.id}
              isNavigatingOther={navigatingId !== null && navigatingId !== s.id}
              isDeleting={deletingId === s.id}
              onPick={() => open(s)}
              onDelete={() => requestDelete(s)}
            />
          ))
        )}
      </div>

      {confirmTarget && (
        <DeleteConfirmModal
          target={confirmTarget}
          isDeleting={deletingId === confirmTarget.id}
          error={deleteError}
          onCancel={cancelDelete}
          onConfirm={confirmDelete}
        />
      )}
    </aside>
  )
}

function DeleteConfirmModal({
  target,
  isDeleting,
  error,
  onCancel,
  onConfirm,
}: {
  target: RecentSession
  isDeleting: boolean
  error: string
  onCancel: () => void
  onConfirm: () => void
}) {
  const overlayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !isDeleting) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel, isDeleting])

  function onOverlayClick(e: React.MouseEvent) {
    if (e.target === overlayRef.current && !isDeleting) onCancel()
  }

  return (
    <div
      ref={overlayRef}
      onClick={onOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-session-title"
      style={modalOverlay}
    >
      <div style={modalPanel}>
        <div style={modalIconWrap}>
          <Icon name="trash-2" size={20} style={{ color: 'oklch(0.78 0.18 25)' }} />
        </div>
        <h3 id="delete-session-title" style={modalTitle}>
          Xóa phiên này?
        </h3>
        <p style={modalBody}>
          Bạn sắp xóa phiên <strong style={{ color: 'var(--foreground)' }}>&quot;{target.situation_name}&quot;</strong>.
          Toàn bộ tin nhắn, coach logs và feedback của phiên sẽ bị xóa vĩnh viễn.
        </p>
        {error && <p style={modalError}>{error}</p>}
        <div style={modalActions}>
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="chat-cancel-btn"
            style={modalCancelBtn}
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="modal-delete-btn"
            style={{
              ...modalDeleteBtn,
              opacity: isDeleting ? 0.7 : 1,
              cursor: isDeleting ? 'not-allowed' : 'pointer',
            }}
          >
            {isDeleting ? (
              <>
                <span
                  style={{
                    height: 12,
                    width: 12,
                    borderRadius: 999,
                    border: '2px solid oklch(1 0 0 / 0.4)',
                    borderTopColor: 'white',
                    animation: 'spin 0.7s linear infinite',
                  }}
                />
                <span style={{ lineHeight: 1 }}>Đang xóa…</span>
              </>
            ) : (
              <span style={{ lineHeight: 1 }}>Xóa phiên</span>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

function SidebarItem({
  session,
  isCurrent,
  isNavigating,
  isNavigatingOther,
  isDeleting,
  onPick,
  onDelete,
}: {
  session: RecentSession
  isCurrent: boolean
  isNavigating: boolean
  isNavigatingOther: boolean
  isDeleting: boolean
  onPick: () => void
  onDelete: () => void
}) {
  const [hover, setHover] = useState(false)
  const bg =
    isCurrent || isNavigating
      ? 'var(--secondary)'
      : hover && !isNavigatingOther
        ? 'oklch(0.12 0.018 260)'
        : 'transparent'

  const isActive = session.status === 'active'
  const disabled = isNavigating || isNavigatingOther || isDeleting

  return (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{ position: 'relative' }}
    >
      <button
        onClick={onPick}
        disabled={disabled}
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          width: '100%',
          padding: 12,
          paddingRight: 40,
          borderRadius: 10,
          border: 0,
          background: bg,
          color: 'var(--foreground)',
          textAlign: 'left',
          transition: 'background 0.15s, opacity 0.15s',
          fontFamily: 'inherit',
          opacity: isNavigatingOther || isDeleting ? 0.45 : 1,
          cursor: isNavigating ? 'progress' : disabled ? 'not-allowed' : 'pointer',
        }}
      >
      <div
        style={{
          position: 'relative',
          height: 40,
          width: 40,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            height: '100%',
            width: '100%',
            borderRadius: 10,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'oklch(0.65 0.21 255 / 0.12)',
            border: '1px solid oklch(0.65 0.21 255 / 0.25)',
            color: ACCENT,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {session.situation_image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={session.situation_image}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            <Icon
              name={CATEGORY_ICONS[session.category] ?? 'message-square'}
              size={18}
              strokeWidth={1.5}
            />
          )}
          {isNavigating && (
            <span
              style={{
                position: 'absolute',
                inset: 0,
                background: 'oklch(0.07 0.012 260 / 0.65)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <span
                style={{
                  height: 16,
                  width: 16,
                  borderRadius: 999,
                  border: '2px solid var(--primary)',
                  borderTopColor: 'transparent',
                  animation: 'spin 0.8s linear infinite',
                }}
              />
            </span>
          )}
        </div>
        {isActive && !isNavigating && (
          <span
            style={{
              position: 'absolute',
              bottom: -2,
              right: -2,
              height: 12,
              width: 12,
              borderRadius: 999,
              background: 'oklch(0.7 0.15 145)',
              border: '2px solid oklch(0.07 0.012 260)',
            }}
          />
        )}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              fontSize: 14,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              flex: 1,
              minWidth: 0,
            }}
          >
            {session.situation_name}
          </span>
          {session.judge_result ? (
            <span style={judgePill(session.judge_result.verdict)}>
              {session.judge_result.verdict.toUpperCase()} {session.judge_result.score}
            </span>
          ) : null}
          {session.has_feedback && (
            <Icon
              name="sparkles"
              size={11}
              style={{ color: 'var(--primary)', flexShrink: 0 }}
            />
          )}
        </div>
        <div
          style={{
            fontSize: 12,
            color: 'var(--muted-foreground)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {session.persona_name} · {formatRelativeTime(session.started_at)}
        </div>
      </div>
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onDelete()
        }}
        disabled={disabled}
        aria-label="Xóa phiên"
        title="Xóa phiên"
        className="sidebar-delete-btn"
        style={{
          position: 'absolute',
          top: '50%',
          right: 10,
          transform: 'translateY(-50%)',
          height: 28,
          width: 28,
          borderRadius: 8,
          border: 0,
          background: 'transparent',
          color: 'var(--muted-foreground)',
          display: hover || isDeleting ? 'inline-flex' : 'none',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: isDeleting ? 0.6 : 1,
        }}
      >
        {isDeleting ? (
          <span
            style={{
              height: 12,
              width: 12,
              borderRadius: 999,
              border: '2px solid var(--muted-foreground)',
              borderTopColor: 'transparent',
              animation: 'spin 0.8s linear infinite',
            }}
          />
        ) : (
          <Icon name="trash-2" size={14} />
        )}
      </button>
    </div>
  )
}

function judgePill(verdict: 'pass' | 'fail'): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    padding: '2px 8px',
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 700,
    color: verdict === 'pass' ? 'oklch(0.78 0.18 160)' : 'oklch(0.78 0.18 25)',
    background: verdict === 'pass' ? 'oklch(0.78 0.18 160 / 0.12)' : 'oklch(0.78 0.18 25 / 0.12)',
    border:
      verdict === 'pass'
        ? '1px solid oklch(0.78 0.18 160 / 0.25)'
        : '1px solid oklch(0.78 0.18 25 / 0.25)',
  }
}

const modalOverlay: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 1000,
  background: 'oklch(0 0 0 / 0.55)',
  backdropFilter: 'blur(4px)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 16,
  animation: 'fade-in 0.15s ease',
}

const modalPanel: CSSProperties = {
  background: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 16,
  padding: '24px 22px 18px',
  width: '100%',
  maxWidth: 380,
  boxShadow: '0 24px 80px oklch(0 0 0 / 0.5)',
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
}

const modalIconWrap: CSSProperties = {
  height: 44,
  width: 44,
  borderRadius: 999,
  background: 'oklch(0.78 0.18 25 / 0.12)',
  border: '1px solid oklch(0.78 0.18 25 / 0.3)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
}

const modalTitle: CSSProperties = {
  margin: 0,
  fontSize: 17,
  fontWeight: 600,
  letterSpacing: '-0.01em',
  color: 'var(--foreground)',
}

const modalBody: CSSProperties = {
  margin: 0,
  fontSize: 14,
  lineHeight: 1.55,
  color: 'var(--muted-foreground)',
}

const modalError: CSSProperties = {
  margin: 0,
  fontSize: 13,
  color: 'oklch(0.78 0.18 25)',
}

const modalActions: CSSProperties = {
  marginTop: 6,
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 8,
}

const modalCancelBtn: CSSProperties = {
  height: 36,
  padding: '0 16px',
  borderRadius: 10,
  border: '1px solid var(--border)',
  background: 'var(--secondary)',
  color: 'var(--foreground)',
  fontSize: 14,
  fontWeight: 500,
  fontFamily: 'inherit',
  cursor: 'pointer',
}

const modalDeleteBtn: CSSProperties = {
  height: 36,
  padding: '0 16px',
  borderRadius: 10,
  border: 0,
  background: 'oklch(0.65 0.21 25)',
  color: 'white',
  fontSize: 14,
  fontWeight: 600,
  fontFamily: 'inherit',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  transition: 'opacity 0.15s, transform 0.15s',
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diffMs / 60000)
  if (min < 1) return 'vừa xong'
  if (min < 60) return `${min}p`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h`
  const day = Math.floor(hr / 24)
  if (day < 7) return `${day}d`
  const week = Math.floor(day / 7)
  if (week < 5) return `${week}w`
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}
