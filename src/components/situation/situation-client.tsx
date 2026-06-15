'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import type { Difficulty, Situation } from '@/lib/types'
import { DIFFICULTY_RANK } from '@/lib/types'
import { Icon } from '@/components/icon'
import Nav from '@/components/layout/nav'
import Footer from '@/components/layout/footer'
import SituationCard from '@/components/situation/situation-card'
import CustomSituationModal from '@/components/situation/custom-situation-modal'

const mainStyle: CSSProperties = {
  minHeight: '100vh',
  background: 'var(--background)',
  color: 'var(--foreground)',
}

function SituationHeader() {
  return (
    <section className="hero-pad" style={{ padding: '64px 24px 40px', textAlign: 'center', position: 'relative', overflow: 'hidden' }}>
      <div aria-hidden style={{ position: 'absolute', inset: 0, background: 'var(--gradient-hero)', pointerEvents: 'none' }} />
      <div style={{ position: 'relative', margin: '0 auto', maxWidth: 880 }}>
        <div
          style={{
            margin: '0 auto 28px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 14px',
            borderRadius: 999,
            border: '1px solid var(--border)',
            background: 'oklch(0.16 0.02 260 / 0.6)',
            backdropFilter: 'blur(8px)',
            fontSize: 12,
            color: 'var(--muted-foreground)',
          }}
        >
          <span style={{ height: 6, width: 6, borderRadius: 999, background: 'var(--primary)' }} />
          Thư viện tình huống
        </div>
        <div style={{ margin: '0 auto 24px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <span
            style={{
              position: 'relative',
              height: 64,
              width: 64,
              borderRadius: 16,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'oklch(0.65 0.21 255 / 0.12)',
              border: '1px solid oklch(0.65 0.21 255 / 0.3)',
              color: 'var(--primary)',
            }}
          >
            <Icon name="messages-square" size={28} strokeWidth={1.5} />
            <span
              style={{
                position: 'absolute',
                top: -4,
                right: -4,
                height: 16,
                width: 16,
                borderRadius: 999,
                background: 'var(--primary)',
                boxShadow: 'var(--shadow-glow)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--primary-foreground)',
              }}
            >
              <Icon name="sparkles" size={9} strokeWidth={2.5} />
            </span>
          </span>
        </div>
        <h1
          style={{
            margin: 0,
            fontSize: 'clamp(34px, 5vw, 56px)',
            fontWeight: 600,
            letterSpacing: '-0.02em',
            lineHeight: 1.1,
            color: 'var(--foreground)',
          }}
        >
          Luyện giao tiếp <span style={{ color: 'var(--muted-foreground)' }}>với AI</span>.
        </h1>
        <p style={{ margin: '20px auto 0', maxWidth: 620, fontSize: 16, color: 'var(--muted-foreground)', lineHeight: 1.7 }}>
          Chọn một tình huống sẵn có, hoặc tự tạo bối cảnh riêng của bạn, rồi bắt đầu luyện tập trong một session có cấu trúc rõ ràng.
        </p>
      </div>
    </section>
  )
}

function SituationLaunchpad({ onCreateOwn }: { onCreateOwn: () => void }) {
  return (
    <section className="section-pad" style={{ padding: '0 24px 56px' }}>
      <div style={{ margin: '0 auto', maxWidth: 1152 }}>
        <div
          className="situation-launchpad"
          style={{
            position: 'relative',
            overflow: 'hidden',
            borderRadius: 26,
            border: '1px solid oklch(0.65 0.21 255 / 0.2)',
            background: 'linear-gradient(135deg, oklch(0.07 0.012 260) 0%, oklch(0.09 0.02 260) 55%, oklch(0.07 0.012 260) 100%)',
            padding: 28,
            boxShadow: '0 20px 70px oklch(0 0 0 / 0.24)',
          }}
        >
          <div
            aria-hidden
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(circle at 20% 20%, oklch(0.65 0.21 255 / 0.14) 0, transparent 28%), radial-gradient(circle at 85% 25%, oklch(0.65 0.21 255 / 0.10) 0, transparent 22%), radial-gradient(circle at 70% 80%, oklch(0.65 0.21 255 / 0.08) 0, transparent 24%)',
              pointerEvents: 'none',
            }}
          />

          <div style={{ position: 'relative', maxWidth: 760 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 12px',
                borderRadius: 999,
                border: '1px solid oklch(0.65 0.21 255 / 0.25)',
                background: 'oklch(0.65 0.21 255 / 0.08)',
                color: 'oklch(0.68 0.16 255)',
                fontSize: 12,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
              }}
            >
              <Icon name="wand" size={11} />
              Custom
            </div>
            <h2
              style={{
                margin: '16px 0 10px',
                fontSize: 'clamp(30px, 4vw, 46px)',
                lineHeight: 1.08,
                letterSpacing: '-0.03em',
                fontWeight: 600,
                color: 'var(--foreground)',
                maxWidth: 620,
              }}
            >
              Tạo tình huống riêng.
            </h2>
            <p
              style={{
                margin: 0,
                maxWidth: 620,
                fontSize: 16,
                lineHeight: 1.7,
                color: 'var(--muted-foreground)',
              }}
            >
              Chỉ cần mô tả ngắn bối cảnh bạn muốn luyện. Hệ thống sẽ tự chuyển nó thành một phiên có nhân vật, mục tiêu và độ khó rõ ràng.
            </p>

            <div style={{ marginTop: 18, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {['Mô tả ngắn là đủ', 'Sinh bối cảnh + nhân vật', 'Bắt đầu luyện ngay'].map((item) => (
                <span
                  key={item}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 999,
                    background: 'var(--card)',
                    border: '1px solid var(--border)',
                    color: 'var(--muted-foreground)',
                    fontSize: 14,
                  }}
                >
                  {item}
                </span>
              ))}
            </div>

            <div style={{ marginTop: 22, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button
                onClick={onCreateOwn}
                className="situation-create-btn"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  borderRadius: 999,
                  background: 'var(--primary)',
                  color: 'var(--primary-foreground)',
                  padding: '13px 18px',
                  border: '1px solid transparent',
                  fontSize: 14,
                  fontWeight: 600,
                  boxShadow: 'var(--shadow-glow)',
                  cursor: 'pointer',
                  transition: 'opacity 0.15s, transform 0.15s',
                }}
              >
                <Icon name="plus" size={15} />
                Tạo tình huống riêng
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default function SituationClient() {
  const router = useRouter()
  const [situations, setSituations] = useState<Situation[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('All')
  const [showCustomModal, setShowCustomModal] = useState(false)

  useEffect(() => {
    api
      .getSituations()
      .then((data: Situation[]) => setSituations(data))
      .catch(() => setError('Không tải được tình huống'))
      .finally(() => setIsLoading(false))
  }, [])

  function goToSituation(situationId: string) {
    router.push(`/situation/${situationId}`)
  }

  async function handleCreateCustom(params: { description: string; partner_type: string; difficulty: Difficulty }) {
    const data = await api.createCustomSituation(params)
    if (data.situation) {
      setSituations(prev => [...prev, data.situation as Situation])
    }
    router.refresh()
    router.push(`/chat/${data.session_id}`)
  }

  const tags = ['All', 'Custom', 'EASY', 'MEDIUM', 'HARD']
  const sorted = [...situations].sort((a, b) => DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty])
  const list =
    filter === 'All' ? sorted
    : filter === 'Custom' ? sorted.filter(s => !!s.created_by)
    : sorted.filter((s) => s.difficulty.toUpperCase() === filter)

  return (
    <main style={mainStyle}>
      <Nav current="situation" />
      <SituationHeader />
      <SituationLaunchpad onCreateOwn={() => setShowCustomModal(true)} />

      {showCustomModal && (
        <CustomSituationModal
          onClose={() => setShowCustomModal(false)}
          onSubmit={handleCreateCustom}
        />
      )}

      <section className="section-pad" style={{ padding: '0 24px 40px' }}>
        <div style={{ margin: '0 auto', maxWidth: 1152 }}>
          <div className="responsive-section-head" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
            <div>
              <p style={{ margin: '0 0 6px', fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.16em', color: 'var(--primary)' }}>Tình huống</p>
              <h2 style={{ margin: 0, fontSize: 28, fontWeight: 600, letterSpacing: '-0.01em' }}>Duyệt toàn bộ thư viện</h2>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {tags.map((t) => (
                <button
                  key={t}
                  onClick={() => setFilter(t)}
                  className={`situation-filter-btn${filter === t ? '' : ' situation-filter-idle'}`}
                  style={{
                    padding: '7px 15px',
                    fontSize: 14,
                    borderRadius: 999,
                    border: '1px solid ' + (filter === t ? 'transparent' : 'var(--border)'),
                    background: filter === t ? 'var(--foreground)' : 'transparent',
                    color: filter === t ? 'var(--background)' : 'var(--muted-foreground)',
                    transition: 'all 0.15s',
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div
              style={{
                marginBottom: 24,
                padding: '12px 16px',
                borderRadius: 10,
                border: '1px solid oklch(0.6 0.245 27 / 0.3)',
                background: 'oklch(0.6 0.245 27 / 0.1)',
                color: 'oklch(0.8 0.15 27)',
                fontSize: 14,
              }}
            >
              {error}
            </div>
          )}

          {isLoading ? (
            <div className="situation-grid" style={{ display: 'grid', gap: 18, gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {[...Array(4)].map((_, index) => (
                <div key={index} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14, height: 360, opacity: 0.5 }} />
              ))}
            </div>
          ) : list.length === 0 ? (
            <div
              style={{
                padding: '18px 20px',
                borderRadius: 16,
                border: '1px dashed var(--border)',
                background: 'oklch(0.08 0.012 260)',
                color: 'var(--muted-foreground)',
                fontSize: 14,
                lineHeight: 1.6,
              }}
            >
              Chưa có tình huống nào khớp bộ lọc này.
            </div>
          ) : (
            <div className="situation-grid" style={{ display: 'grid', gap: 18, gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {list.map((situation) => (
                <SituationCard
                  key={situation.id}
                  situation={situation}
                  onOpen={() => goToSituation(situation.id)}
                  isLoading={false}
                />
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
