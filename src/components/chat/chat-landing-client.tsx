'use client'

import Link from 'next/link'
import type { CSSProperties } from 'react'
import Nav from '@/components/layout/nav'
import ChatSidebar from '@/components/chat/chat-sidebar'
import { Icon } from '@/components/icon'

export default function ChatLandingClient() {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        overflow: 'hidden',
        background: 'var(--background)',
      }}
    >
      <Nav current="chat" />
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          borderTop: '1px solid var(--border)',
          overflow: 'hidden',
        }}
      >
        <ChatSidebar />
        <main
          style={{
            display: 'flex',
            flexDirection: 'column',
            position: 'relative',
            minHeight: 0,
            minWidth: 0,
            flex: 1,
            overflow: 'hidden',
            background: 'var(--background)',
          }}
        >
          <div style={emptyWrap}>
            <div style={emptyCard}>
              <span style={emptyIcon}>
                <Icon name="messages-square" size={28} strokeWidth={1.5} />
              </span>
              <h1 style={emptyTitle}>Chọn một phiên để xem lại</h1>
              <p style={emptySubtitle}>
                Mở phiên bất kỳ ở sidebar bên trái, hoặc bắt đầu một phiên mới từ thư viện
                tình huống.
              </p>
              <Link href="/situation" style={emptyButton}>
                Vào thư viện
                <Icon name="arrow-right" size={14} />
              </Link>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

const emptyWrap: CSSProperties = {
  flex: 1,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: 24,
}

const emptyCard: CSSProperties = {
  maxWidth: 420,
  textAlign: 'center',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 14,
  padding: '36px 28px',
  borderRadius: 16,
  background: 'var(--card)',
  border: '1px solid var(--border)',
}

const emptyIcon: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  height: 60,
  width: 60,
  borderRadius: 16,
  background: 'oklch(0.65 0.21 255 / 0.12)',
  border: '1px solid oklch(0.65 0.21 255 / 0.3)',
  color: 'var(--primary)',
}

const emptyTitle: CSSProperties = {
  margin: 0,
  fontSize: 20,
  fontWeight: 600,
  letterSpacing: '-0.01em',
}

const emptySubtitle: CSSProperties = {
  margin: 0,
  fontSize: 14,
  color: 'var(--muted-foreground)',
  lineHeight: 1.55,
}

const emptyButton: CSSProperties = {
  marginTop: 4,
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '10px 18px',
  borderRadius: 10,
  background: 'var(--primary)',
  color: 'var(--primary-foreground)',
  fontSize: 14,
  fontWeight: 600,
  boxShadow: 'var(--shadow-glow)',
}
