import type { CSSProperties } from 'react'
import {
  Activity,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import Nav from '@/components/layout/nav'
import Footer from '@/components/layout/footer'
import type { Tendency, UserCoachProfile } from '@/lib/coach/types'
import { SKILL_IDS, SKILL_LABELS, type SkillId } from '@/lib/coach/skills'
import SkillRadar, { skillTrendColor, skillTrendLabel } from './skill-radar'

export type SessionRow = {
  id: string
  situationName: string
  status: 'active' | 'ended'
  startedAt: string
  durationMin: number | null
  userMessageCount: number
  avgUserMsgLen: number
  coachInterventions: number
  coachSeverityAvg: number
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
  sessionCount: number
  totalMinutes: number
  sessionsLast7Days: number
  avgInterventions: number
  profile: UserCoachProfile
}

export default function ProgressDashboard({
  sessionCount,
  totalMinutes,
  sessionsLast7Days,
  avgInterventions,
  profile,
}: Props) {
  return (
    <main style={pageStyle}>
      <Nav current="progress" />

      {/* Hero */}
      <section className="hero-pad" style={heroSection}>
        <div aria-hidden style={heroGlow} />
        <div style={heroInner}>
          <div style={pillStyle}>
            <Sparkles size={13} style={{ color: 'var(--primary)' }} />
            Tiến độ Coach
          </div>
          <h1 style={heroTitle}>
            <span style={{ color: 'var(--muted-foreground)' }}>Hành trình</span>{' '}
            <span style={{ color: 'var(--foreground)' }}>luyện tập</span>
          </h1>
          <p style={heroSubtitle}>
            Coach đang theo dõi pattern dài hạn và đo lường mỗi phiên để giúp bạn nhìn thấy mình tiến bộ ở đâu.
          </p>
        </div>
      </section>

      {/* Skill radar — replaces the old 4-stat snapshot */}
      <section className="section-pad" style={section}>
        <div style={contentInner}>
          <SectionHeader eyebrow="Bản đồ kỹ năng" title="5 trục giao tiếp" />
          <SkillSnapshot
            profile={profile}
            sessionCount={sessionCount}
            totalMinutes={totalMinutes}
            sessionsLast7Days={sessionsLast7Days}
            avgInterventions={avgInterventions}
          />
        </div>
      </section>

      {/* Hồ sơ dài hạn */}
      <section className="section-pad" style={section}>
        <div style={contentInner}>
          <SectionHeader eyebrow="Hồ sơ dài hạn" title="Coach hiểu bạn thế nào" />
          <ProfileSection profile={profile} />
        </div>
      </section>

      <div style={{ height: 40 }} />
      <Footer />
    </main>
  )
}

// ── snapshot ─────────────────────────────────────────────────────────────────

function SkillSnapshot({
  profile,
  sessionCount,
  totalMinutes,
  sessionsLast7Days,
  avgInterventions,
}: {
  profile: UserCoachProfile
  sessionCount: number
  totalMinutes: number
  sessionsLast7Days: number
  avgInterventions: number
}) {
  const skills = profile.skills ?? {}
  const ratedCount = SKILL_IDS.filter((id) => (skills[id]?.sessions ?? 0) > 0).length

  return (
    <div style={skillSnapshotGrid}>
      <div style={radarPanel}>
        <SkillRadar skills={skills} />
        {ratedCount === 0 && (
          <p style={radarEmptyText}>
            Hoàn thành 1 phiên để Coach chấm 5 kỹ năng và bắt đầu vẽ biểu đồ.
          </p>
        )}
      </div>

      <div style={skillSidePanel}>
        <div className="progress-stats-grid" style={miniStatsGrid}>
          <MiniStat label="Tổng phiên" value={sessionCount} />
          <MiniStat label="Phút luyện" value={totalMinutes} />
          <MiniStat label="7 ngày qua" value={sessionsLast7Days} />
          <MiniStat label="Coach / phiên" value={avgInterventions} />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {SKILL_IDS.map((id) => (
            <SkillRow key={id} skillId={id} profile={skills[id]} />
          ))}
        </div>
      </div>
    </div>
  )
}

function SkillRow({
  skillId,
  profile,
}: {
  skillId: SkillId
  profile: import('@/lib/coach/types').SkillProfile | undefined
}) {
  const has = profile && profile.sessions > 0
  const ema = has ? profile.ema : null
  const trend = has ? profile.trend : null

  return (
    <div style={skillRow}>
      <span style={{ fontSize: 14, fontWeight: 500, color: 'var(--foreground)', flex: 1 }}>
        {SKILL_LABELS[skillId]}
      </span>
      <span style={skillBar}>
        <span
          style={{
            ...skillBarFill,
            width: `${ema ?? 0}%`,
            background: ema === null ? 'var(--border)' : 'oklch(0.7 0.18 255 / 0.7)',
          }}
        />
      </span>
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--foreground)', minWidth: 28, textAlign: 'right' }}>
        {ema ?? '—'}
      </span>
      {trend && (
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: skillTrendColor[trend],
            minWidth: 56,
            textAlign: 'right',
          }}
        >
          {skillTrendLabel[trend]}
        </span>
      )}
    </div>
  )
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div style={miniStatCard}>
      <div style={miniStatValue}>{value}</div>
      <div style={miniStatLabel}>{label}</div>
    </div>
  )
}

// â”€â”€ profile section â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function ProfileSection({ profile }: { profile: UserCoachProfile }) {
  const stableTendencies = Object.entries(profile.tendencies).filter(
    ([, t]) => t.evidence_count >= 3,
  )
  const buildingTendencies = Object.entries(profile.tendencies).filter(
    ([, t]) => t.evidence_count > 0 && t.evidence_count < 3,
  )

  const hasAnyData =
    stableTendencies.length > 0 ||
    buildingTendencies.length > 0 ||
    profile.recurring_issues.length > 0 ||
    profile.improving_at.length > 0

  if (!hasAnyData) {
    return (
      <div style={emptyCard}>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-foreground)' }}>
          Coach chưa đủ dữ liệu để xây profile dài hạn. Cần ≥ 3 phiên để pattern được xem là ổn định.
        </p>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {stableTendencies.length > 0 && (
        <ProfileCard
          icon={Activity}
          accent="primary"
          title="Xu hướng (≥3 phiên)"
          subtitle="Pattern Coach đã quan sát đủ nhiều để xem là ổn định"
        >
          <div style={chipsWrap}>
            {stableTendencies.map(([key, t]) => (
              <TendencyChip key={key} keyName={key} tendency={t} stable />
            ))}
          </div>
        </ProfileCard>
      )}

      {buildingTendencies.length > 0 && (
        <ProfileCard
          icon={Activity}
          accent="muted"
          title="Đang xây dựng"
          subtitle="Mới quan sát, cần thêm phiên để xác nhận"
        >
          <div style={chipsWrap}>
            {buildingTendencies.map(([key, t]) => (
              <TendencyChip key={key} keyName={key} tendency={t} />
            ))}
          </div>
        </ProfileCard>
      )}

      {profile.improving_at.length > 0 && (
        <ProfileCard
          icon={TrendingUp}
          accent="emerald"
          title="Đang cải thiện"
          subtitle="Coach thấy bạn đang lên ở những điểm này"
        >
          <div style={chipsWrap}>
            {profile.improving_at.map(item => (
              <span key={item} style={chipEmerald}>{humanize(item)}</span>
            ))}
          </div>
        </ProfileCard>
      )}

      {profile.recurring_issues.length > 0 && (
        <ProfileCard
          icon={AlertTriangle}
          accent="amber"
          title="Vấn đề lặp lại"
          subtitle="Lỗi xuất hiện nhiều phiên — tập trung chính khi luyện"
        >
          <div style={chipsWrap}>
            {profile.recurring_issues.map(item => (
              <span key={item} style={chipAmber}>{humanize(item)}</span>
            ))}
          </div>
        </ProfileCard>
      )}

      {profile.last_session_focus && (
        <ProfileCard
          icon={Sparkles}
          accent="violet"
          title="Trọng tâm phiên gần nhất"
        >
          <code style={{
            fontSize: 12, fontFamily: 'ui-monospace, monospace',
            color: 'oklch(0.75 0.16 295)',
            background: 'oklch(0.75 0.16 295 / 0.12)',
            padding: '4px 10px', borderRadius: 6,
            display: 'inline-block',
          }}>
            {humanize(profile.last_session_focus)}
          </code>
        </ProfileCard>
      )}
    </div>
  )
}

const ACCENT_COLORS = {
  primary: { text: 'oklch(0.7 0.18 255)', bg: 'oklch(0.7 0.18 255 / 0.12)', border: 'oklch(0.7 0.18 255 / 0.3)' },
  emerald: { text: 'oklch(0.78 0.18 160)', bg: 'oklch(0.78 0.18 160 / 0.12)', border: 'oklch(0.78 0.18 160 / 0.3)' },
  amber:   { text: 'oklch(0.82 0.17 80)',  bg: 'oklch(0.82 0.17 80 / 0.12)',  border: 'oklch(0.82 0.17 80 / 0.3)' },
  violet:  { text: 'oklch(0.75 0.16 295)', bg: 'oklch(0.75 0.16 295 / 0.12)', border: 'oklch(0.75 0.16 295 / 0.3)' },
  muted:   { text: 'var(--muted-foreground)', bg: 'oklch(1 0 0 / 0.05)', border: 'var(--border)' },
} as const

function ProfileCard({
  icon: Icon,
  accent,
  title,
  subtitle,
  children,
}: {
  icon: LucideIcon
  accent: keyof typeof ACCENT_COLORS
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  const c = ACCENT_COLORS[accent]
  return (
    <div style={profileCard}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
        <span style={{
          height: 32, width: 32, borderRadius: 8,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          background: c.bg, border: `1px solid ${c.border}`,
          color: c.text, flexShrink: 0,
        }}>
          <Icon size={16} strokeWidth={1.8} />
        </span>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: c.text, letterSpacing: '-0.01em' }}>
            {title}
          </div>
          {subtitle && (
            <div style={{ marginTop: 2, fontSize: 14, color: 'var(--muted-foreground)' }}>
              {subtitle}
            </div>
          )}
        </div>
      </div>
      {children}
    </div>
  )
}

function TendencyChip({ keyName, tendency, stable }: { keyName: string; tendency: Tendency; stable?: boolean }) {
  const valueColor = TENDENCY_COLOR[tendency.value] ?? 'var(--muted-foreground)'
  const valueLabel = TENDENCY_LABEL[tendency.value] ?? tendency.value
  return (
    <div style={tendencyChip}>
      <span style={{ fontSize: 14, color: 'var(--foreground)' }}>{humanize(keyName)}</span>
      <span style={{
        fontSize: 12, fontWeight: 600, color: valueColor,
        textTransform: 'uppercase', letterSpacing: '0.06em',
      }}>
        {valueLabel}
      </span>
      <span style={{
        fontSize: 12, color: 'var(--muted-foreground)',
        opacity: stable ? 1 : 0.6,
      }}>
        {tendency.evidence_count} {tendency.evidence_count === 1 ? 'phiên' : 'phiên'}
      </span>
    </div>
  )
}

const TENDENCY_COLOR: Record<string, string> = {
  rarely:    'oklch(0.78 0.18 160)',
  low:       'oklch(0.78 0.18 160)',
  sometimes: 'oklch(0.82 0.17 80)',
  medium:    'oklch(0.82 0.17 80)',
  often:     'oklch(0.7 0.18 25)',
  high:      'oklch(0.7 0.18 25)',
}

const TENDENCY_LABEL: Record<string, string> = {
  rarely: 'Hiếm',
  low: 'Thấp',
  sometimes: 'Thỉnh thoảng',
  medium: 'Vừa',
  often: 'Thường',
  high: 'Cao',
}

// â”€â”€ helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function SectionHeader({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <p style={sectionEyebrow}>{eyebrow}</p>
      <h2 style={sectionTitle}>{title}</h2>
    </div>
  )
}

const KNOWN_LABELS: Record<string, string> = {
  answer_short: 'Trả lời quá ngắn',
  asks_followup: 'Biết hỏi tiếp',
  emotional_expression: 'Biểu lộ cảm xúc',
  one_sided_conversation: 'Trò chuyện một chiều',
  too_formal_for_context: 'Quá trang trọng',
  overexplains: 'Giải thích thừa',
  defensive_response: 'Phản ứng phòng thủ',
  topic_avoidance: 'Né chủ đề',
  clarity: 'Diễn đạt rõ ràng',
  empathy: 'Thấu cảm',
  engagement: 'Duy trì tương tác',
  composure: 'Giữ bình tĩnh',
  goal_pursuit: 'Theo đuổi mục tiêu',
  'general-coaching': 'Kỹ năng giao tiếp tổng quát',
}

function humanize(key: string): string {
  const trimmed = key.trim()
  if (KNOWN_LABELS[trimmed]) return KNOWN_LABELS[trimmed]
  if (/^[\x00-\x7F]+$/.test(trimmed)) return 'Mẫu giao tiếp'
  if (!/^[a-z][a-z0-9_-]{1,50}$/i.test(trimmed)) return trimmed
  // kebab/snake-case â†’ Title Case
  return trimmed
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
}


// â”€â”€ styles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const pageStyle: CSSProperties = {
  minHeight: '100vh',
  background: 'var(--background)',
  color: 'var(--foreground)',
}

const heroSection: CSSProperties = {
  position: 'relative',
  overflow: 'hidden',
  padding: '64px 24px 40px',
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
  margin: '0 auto 24px',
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

const heroSubtitle: CSSProperties = {
  margin: '20px auto 0',
  maxWidth: 540,
  fontSize: 16,
  color: 'var(--muted-foreground)',
  lineHeight: 1.6,
}

const section: CSSProperties = {
  padding: '0 24px 32px',
}

const contentInner: CSSProperties = {
  margin: '0 auto',
  maxWidth: 1024,
}

const skillSnapshotGrid: CSSProperties = {
  display: 'grid',
  gap: 20,
  gridTemplateColumns: 'minmax(320px, 440px) 1fr',
  alignItems: 'start',
}

const radarPanel: CSSProperties = {
  padding: 20,
  borderRadius: 14,
  background: 'var(--card)',
  border: '1px solid var(--border)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 12,
}

const radarEmptyText: CSSProperties = {
  margin: 0,
  fontSize: 13,
  color: 'var(--muted-foreground)',
  textAlign: 'center',
  maxWidth: 280,
}

const skillSidePanel: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 16,
}

const miniStatsGrid: CSSProperties = {
  display: 'grid',
  gap: 8,
  gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
}

const miniStatCard: CSSProperties = {
  padding: '10px 14px',
  borderRadius: 10,
  background: 'var(--card)',
  border: '1px solid var(--border)',
}

const miniStatValue: CSSProperties = {
  fontSize: 20,
  fontWeight: 600,
  letterSpacing: '-0.01em',
  color: 'var(--foreground)',
  lineHeight: 1.1,
}

const miniStatLabel: CSSProperties = {
  marginTop: 2,
  fontSize: 11,
  textTransform: 'uppercase',
  letterSpacing: '0.1em',
  color: 'var(--muted-foreground)',
}

const skillRow: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '10px 14px',
  borderRadius: 10,
  background: 'var(--card)',
  border: '1px solid var(--border)',
}

const skillBar: CSSProperties = {
  position: 'relative',
  flex: '0 1 140px',
  height: 6,
  borderRadius: 999,
  background: 'oklch(1 0 0 / 0.06)',
  overflow: 'hidden',
}

const skillBarFill: CSSProperties = {
  position: 'absolute',
  inset: 0,
  borderRadius: 999,
  transition: 'width 0.3s ease',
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

const profileCard: CSSProperties = {
  padding: 20,
  borderRadius: 14,
  background: 'var(--card)',
  border: '1px solid var(--border)',
}

const chipsWrap: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
}

const tendencyChip: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 10,
  padding: '8px 14px',
  borderRadius: 999,
  background: 'var(--secondary)',
  border: '1px solid var(--border)',
}

const chipEmerald: CSSProperties = {
  display: 'inline-block',
  padding: '6px 14px',
  borderRadius: 999,
  fontSize: 14,
  background: 'oklch(0.78 0.18 160 / 0.12)',
  border: '1px solid oklch(0.78 0.18 160 / 0.3)',
  color: 'oklch(0.78 0.18 160)',
}

const chipAmber: CSSProperties = {
  display: 'inline-block',
  padding: '6px 14px',
  borderRadius: 999,
  fontSize: 14,
  background: 'oklch(0.82 0.17 80 / 0.12)',
  border: '1px solid oklch(0.82 0.17 80 / 0.3)',
  color: 'oklch(0.82 0.17 80)',
}

const emptyCard: CSSProperties = {
  padding: 24,
  borderRadius: 14,
  background: 'var(--card)',
  border: '1px solid var(--border)',
}
