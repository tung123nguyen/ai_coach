import type { CSSProperties } from 'react'
import {
  SKILL_IDS,
  SKILL_LABELS,
  type SkillId,
} from '@/lib/coach/skills'
import type { SkillProfile } from '@/lib/coach/types'

type Props = {
  skills: Partial<Record<SkillId, SkillProfile>>
  size?: number
}

const RADIUS = 120
// Asymmetric padding leaves room for the longest Vietnamese labels on the
// left/right axes ("Đạt mục tiêu", "Đồng cảm") which used to overflow the
// 320×320 viewBox and get clipped.
const PAD_X = 95
const PAD_Y = 30
const VIEWBOX_W = RADIUS * 2 + PAD_X * 2
const VIEWBOX_H = RADIUS * 2 + PAD_Y * 2
const CENTER_X = VIEWBOX_W / 2
const CENTER_Y = VIEWBOX_H / 2
const LABEL_OFFSET = 20
const RING_VALUES = [25, 50, 75, 100]
const STROKE_RING = 'oklch(1 0 0 / 0.08)'
const STROKE_AXIS = 'oklch(1 0 0 / 0.12)'
const POLY_FILL = 'oklch(0.7 0.18 255 / 0.18)'
const POLY_STROKE = 'oklch(0.7 0.18 255 / 0.85)'
const POINT_FILL = 'oklch(0.78 0.18 255)'
const LABEL_COLOR = 'var(--foreground)'
const SCORE_COLOR = 'var(--muted-foreground)'

/**
 * Pure SVG radar for 5 communication skills. Each axis runs from 0 at center
 * to 100 at the outer ring. Missing skills are plotted at 0 so the polygon
 * still closes.
 */
export default function SkillRadar({ skills, size = 420 }: Props) {
  const points = SKILL_IDS.map((id, i) => {
    const value = skills[id]?.ema ?? 0
    return polar(i, SKILL_IDS.length, (value / 100) * RADIUS)
  })

  const polygonPoints = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

  return (
    <svg
      viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
      width={size}
      height={size}
      role="img"
      aria-label="Biểu đồ radar 5 kỹ năng giao tiếp"
      style={{ display: 'block', maxWidth: '100%', height: 'auto' }}
    >
      {/* concentric rings */}
      {RING_VALUES.map((v) => (
        <polygon
          key={v}
          points={SKILL_IDS.map((_, i) => {
            const [x, y] = polar(i, SKILL_IDS.length, (v / 100) * RADIUS)
            return `${x.toFixed(1)},${y.toFixed(1)}`
          }).join(' ')}
          fill="none"
          stroke={STROKE_RING}
          strokeWidth={1}
        />
      ))}

      {/* axis lines */}
      {SKILL_IDS.map((_, i) => {
        const [x, y] = polar(i, SKILL_IDS.length, RADIUS)
        return (
          <line
            key={i}
            x1={CENTER_X}
            y1={CENTER_Y}
            x2={x}
            y2={y}
            stroke={STROKE_AXIS}
            strokeWidth={1}
          />
        )
      })}

      {/* data polygon */}
      <polygon
        points={polygonPoints}
        fill={POLY_FILL}
        stroke={POLY_STROKE}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />

      {/* data points */}
      {points.map(([x, y], i) => (
        <circle
          key={SKILL_IDS[i]}
          cx={x}
          cy={y}
          r={3.5}
          fill={POINT_FILL}
          stroke="var(--background)"
          strokeWidth={1.5}
        />
      ))}

      {/* axis labels */}
      {SKILL_IDS.map((id, i) => {
        const [lx, ly] = polar(i, SKILL_IDS.length, RADIUS + LABEL_OFFSET)
        const ema = skills[id]?.ema
        const anchor = labelAnchor(i, SKILL_IDS.length)
        return (
          <g key={id}>
            <text
              x={lx}
              y={ly}
              fill={LABEL_COLOR}
              fontSize={13}
              fontWeight={600}
              textAnchor={anchor}
              dominantBaseline="middle"
            >
              {SKILL_LABELS[id]}
            </text>
            <text
              x={lx}
              y={ly + 14}
              fill={SCORE_COLOR}
              fontSize={11}
              textAnchor={anchor}
              dominantBaseline="middle"
            >
              {ema !== undefined ? ema : '—'}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function polar(index: number, count: number, radius: number): [number, number] {
  // Start at top (12 o'clock), go clockwise.
  const angle = (Math.PI * 2 * index) / count - Math.PI / 2
  return [CENTER_X + Math.cos(angle) * radius, CENTER_Y + Math.sin(angle) * radius]
}

function labelAnchor(index: number, count: number): 'start' | 'middle' | 'end' {
  const angle = (Math.PI * 2 * index) / count - Math.PI / 2
  const cos = Math.cos(angle)
  if (cos > 0.3) return 'start'
  if (cos < -0.3) return 'end'
  return 'middle'
}

export const skillTrendColor: Record<SkillProfile['trend'], string> = {
  improving: 'oklch(0.78 0.18 160)',
  flat: 'var(--muted-foreground)',
  declining: 'oklch(0.7 0.18 25)',
}

export const skillTrendLabel: Record<SkillProfile['trend'], string> = {
  improving: 'Tiến bộ',
  flat: 'Ổn định',
  declining: 'Giảm',
}

export const skillCardStyle: CSSProperties = {
  padding: 16,
  borderRadius: 12,
  background: 'var(--card)',
  border: '1px solid var(--border)',
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
}
