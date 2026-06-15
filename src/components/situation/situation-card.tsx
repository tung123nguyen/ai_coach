'use client'

import { useState } from 'react'
import Image from 'next/image'
import { Icon } from '@/components/icon'
import { Situation } from '@/lib/types'

const TONES: Record<string, string> = {
  work:   'oklch(0.45 0.13 230)',
  daily:  'oklch(0.45 0.13 185)',
  social: 'oklch(0.45 0.13 285)',
  dating: 'oklch(0.48 0.14 10)',
}

const FALLBACK_IMAGE = '/default.png'

const LEVEL_COLORS: Record<Situation['difficulty'], string> = {
  easy:   'oklch(0.65 0.15 145)',
  medium: 'oklch(0.72 0.17 60)',
  hard:   'oklch(0.65 0.2 27)',
}

const LEVEL_MINUTES: Record<Situation['difficulty'], number> = {
  easy: 6,
  medium: 9,
  hard: 12,
}

interface SituationCardProps {
  situation: Situation
  onOpen: () => void
  isLoading: boolean
}

export default function SituationCard({ situation, onOpen, isLoading }: SituationCardProps) {
  const [hover, setHover] = useState(false)
  const [pressed, setPressed] = useState(false)
  const tone = TONES[situation.category] ?? 'oklch(0.45 0.13 250)'
  const level = situation.difficulty.toUpperCase()
  const levelColor = LEVEL_COLORS[situation.difficulty]
  const minutes = LEVEL_MINUTES[situation.difficulty]

  return (
    <button
      onClick={onOpen}
      disabled={isLoading}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => { setHover(false); setPressed(false) }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        textAlign: 'left',
        background: 'var(--card)',
        border: `1px solid ${hover ? 'oklch(0.65 0.21 255 / 0.45)' : 'var(--border)'}`,
        borderRadius: 14,
        padding: 0,
        overflow: 'hidden',
        cursor: isLoading ? 'wait' : 'pointer',
        transition: 'border-color 0.2s, box-shadow 0.2s, transform 0.15s, opacity 0.1s',
        transform: pressed ? 'scale(0.97)' : hover ? 'translateY(-3px)' : 'none',
        boxShadow: pressed ? '0 2px 8px oklch(0 0 0 / 0.2)' : hover ? '0 12px 40px oklch(0 0 0 / 0.35)' : '0 2px 8px oklch(0 0 0 / 0.15)',
        display: 'flex',
        flexDirection: 'column',
        color: 'var(--foreground)',
        opacity: isLoading ? 0.55 : pressed ? 0.9 : 1,
        height: 360,
      }}
    >
      {/* ── Image area — 2/3 ── */}
      <div style={{
        flex: 2,
        position: 'relative',
        overflow: 'hidden',
        background: `radial-gradient(ellipse at 35% 45%, ${tone} 0%, oklch(0.08 0.014 260) 72%)`,
      }}>
        <Image
          src={situation.image_situation || FALLBACK_IMAGE}
          alt={situation.name}
          fill
          unoptimized
          sizes="(max-width: 768px) 100vw, 25vw"
          style={{
            objectFit: 'cover',
            transition: 'transform 0.4s ease',
            transform: hover ? 'scale(1.05)' : 'scale(1)',
          }}
        />

        {/* Top-to-bottom scrim: giúp badge đọc được trên mọi ảnh */}
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(to bottom, oklch(0 0 0 / 0.42) 0%, transparent 45%)',
          pointerEvents: 'none',
        }} />

        {/* Bottom-to-top scrim: softens ảnh trước khi vào content */}
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(to top, oklch(0 0 0 / 0.55) 0%, transparent 40%)',
          pointerEvents: 'none',
        }} />

        {/* Badges — top left */}
        <div style={{ position: 'absolute', top: 14, left: 14, display: 'flex', gap: 6, zIndex: 1 }}>
          <span style={{
            fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.12em',
            padding: '4px 10px', borderRadius: 999,
            background: situation.created_by ? 'oklch(0.75 0.16 295 / 0.25)' : 'oklch(0.08 0.01 260 / 0.7)',
            border: situation.created_by ? '1px solid oklch(0.75 0.16 295 / 0.5)' : '1px solid oklch(1 0 0 / 0.12)',
            backdropFilter: 'blur(8px)',
            color: situation.created_by ? 'oklch(0.88 0.12 295)' : 'oklch(1 0 0 / 0.85)',
          }}>
            {situation.created_by ? 'Custom' : 'Tình huống'}
          </span>
        </div>

        {/* Level badge — top right */}
        <div style={{ position: 'absolute', top: 14, right: 14, zIndex: 1 }}>
          <span style={{
            fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.1em',
            padding: '4px 10px', borderRadius: 999,
            background: 'oklch(0.08 0.01 260 / 0.7)',
            border: `1px solid ${levelColor}55`,
            backdropFilter: 'blur(8px)',
            color: levelColor,
          }}>
            {level}
          </span>
        </div>
      </div>

      {/* ── Content area — 1/3 ── */}
      <div style={{
        flex: 1,
        padding: '16px 20px 14px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        minHeight: 0,
      }}>
        <div>
          <h3 style={{
            margin: 0,
            fontSize: 16, fontWeight: 600, lineHeight: 1.3,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {situation.name}
          </h3>
          <p style={{
            margin: '5px 0 0',
            fontSize: 14, lineHeight: 1.5, color: 'var(--muted-foreground)',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}>
            {situation.description}
          </p>
        </div>

        {/* Footer row */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          fontSize: 12, color: 'var(--muted-foreground)',
        }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <Icon name="clock" size={11} />
            {minutes} min
          </span>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 4,
            color: 'var(--primary)',
            opacity: hover ? 1 : 0,
            transition: 'opacity 0.2s',
            fontWeight: 500,
          }}>
            Mở <Icon name="arrow-right" size={11} />
          </span>
        </div>
      </div>
    </button>
  )
}
