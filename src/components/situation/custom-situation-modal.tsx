'use client'

import { useState, useRef, useEffect, type CSSProperties } from 'react'
import { Icon } from '@/components/icon'
import type { Difficulty } from '@/lib/types'

const PARTNER_OPTIONS = [
  'Đồng nghiệp',
  'Cấp trên',
  'Bạn bè',
  'Người thân',
  'Hàng xóm',
  'Người lạ',
  'Khác',
]

const FREE_DESC_MIN = 50
const FREE_DESC_MAX = 500

interface Props {
  onClose: () => void
  onSubmit: (params: { description: string; partner_type: string; difficulty: Difficulty }) => Promise<void>
}

export default function CustomSituationModal({ onClose, onSubmit }: Props) {
  const [freeDesc, setFreeDesc] = useState('')
  const [partner, setPartner] = useState('')
  const [partnerCustom, setPartnerCustom] = useState('')
  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [submitting, setSubmitting] = useState(false)

  const [freeDescError, setFreeDescError] = useState('')
  const [partnerError, setPartnerError] = useState('')
  const [submitError, setSubmitError] = useState('')

  const overlayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const resolvedPartner = partner === 'Khác' ? partnerCustom.trim() : partner

  function clearSubmitError() {
    if (submitError) setSubmitError('')
  }

  function validate(): boolean {
    let ok = true
    const d = freeDesc.trim().length
    if (d < FREE_DESC_MIN) {
      setFreeDescError(`Cần thêm ${FREE_DESC_MIN - d} ký tự nữa`)
      ok = false
    } else if (d > FREE_DESC_MAX) {
      setFreeDescError(`Vượt quá ${d - FREE_DESC_MAX} ký tự`)
      ok = false
    } else {
      setFreeDescError('')
    }
    if (!resolvedPartner) {
      setPartnerError('Vui lòng chọn hoặc nhập đối phương')
      ok = false
    } else {
      setPartnerError('')
    }
    return ok
  }

  async function handleSubmit() {
    if (submitting) return
    if (!validate()) return
    setSubmitError('')
    setSubmitting(true)
    try {
      await onSubmit({ description: freeDesc.trim(), partner_type: resolvedPartner, difficulty })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không tạo được tình huống. Hãy thử lại.'
      setSubmitError(message)
    } finally {
      setSubmitting(false)
    }
  }

  function handleOverlayClick(e: React.MouseEvent) {
    if (e.target === overlayRef.current) onClose()
  }

  return (
    <div ref={overlayRef} onClick={handleOverlayClick} style={overlay}>
      <div className="responsive-modal" style={panel} role="dialog" aria-modal="true" aria-label="Tạo tình huống của bạn">
        {/* Header */}
        <div style={headerRow}>
          <span style={headerTitle}>Tạo tình huống của bạn</span>
          <button onClick={onClose} style={closeBtn} className="modal-close-btn" aria-label="Đóng">
            <Icon name="x" size={18} strokeWidth={2} />
          </button>
        </div>

        <FreeDescField
          value={freeDesc}
          onChange={(v) => {
            setFreeDesc(v)
            if (freeDescError) setFreeDescError('')
            clearSubmitError()
          }}
          error={freeDescError}
        />

        {/* Partner type */}
        <div style={fieldWrap}>
          <label style={labelStyle}>
            Đối phương trong tình huống <span style={{ color: 'oklch(0.6 0.245 27)' }}>*</span>
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {PARTNER_OPTIONS.map(opt => (
              <button
                key={opt}
                onClick={() => {
                  setPartner(opt)
                  if (partnerError) setPartnerError('')
                  clearSubmitError()
                }}
                className={`chip-btn${partner === opt ? '' : ' chip-btn-idle'}`}
                style={{
                  ...chipBtn,
                  background: partner === opt ? 'var(--primary)' : 'transparent',
                  color: partner === opt ? 'var(--primary-foreground)' : 'var(--foreground)',
                  borderColor: partner === opt ? 'var(--primary)' : 'var(--border)',
                }}
              >
                {opt}
              </button>
            ))}
          </div>
          {partner === 'Khác' && (
            <input
              type="text"
              value={partnerCustom}
              onChange={e => {
                setPartnerCustom(e.target.value)
                clearSubmitError()
              }}
              placeholder="Nhập vai của đối phương..."
              style={{ ...inputStyle, marginTop: 8 }}
              maxLength={60}
            />
          )}
          {partnerError && <p style={errorText}>{partnerError}</p>}
        </div>

        {/* Difficulty */}
        <div style={fieldWrap}>
          <label style={labelStyle}>Độ khó</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {([
              { label: 'EASY', value: 'easy' as Difficulty },
              { label: 'MEDIUM', value: 'medium' as Difficulty },
              { label: 'HARD', value: 'hard' as Difficulty },
            ] as const).map(({ label, value }) => {
              const active = difficulty === value
              return (
                <button
                  key={label}
                  onClick={() => {
                    setDifficulty(value)
                    clearSubmitError()
                  }}
                  className={`diff-btn${active ? '' : ' diff-btn-idle'}`}
                  style={{
                    ...diffLevelBtn,
                    background: active ? 'var(--primary)' : 'transparent',
                    color: active ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        {submitError && <p style={errorText}>{submitError}</p>}

        {/* Submit */}
        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="submit-btn"
          style={{
            ...submitBtn,
            opacity: submitting ? 0.7 : 1,
            cursor: submitting ? 'not-allowed' : 'pointer',
            transition: 'opacity 0.15s, transform 0.15s',
          }}
        >
          {submitting ? (
            <>
              <span style={spinnerDot} />
              <span style={{ lineHeight: 1 }}>AI đang tạo tình huống...</span>
            </>
          ) : (
            <>
              Tạo &amp; bắt đầu chat
              <Icon name="arrow-right" size={16} strokeWidth={2} />
            </>
          )}
        </button>
      </div>
    </div>
  )
}

function FreeDescField({
  value,
  onChange,
  error,
}: {
  value: string
  onChange: (v: string) => void
  error: string
}) {
  const count = value.length
  const over = count > FREE_DESC_MAX
  return (
    <div style={fieldWrap}>
      <label style={labelStyle}>
        Tình huống bạn muốn luyện <span style={{ color: 'oklch(0.6 0.245 27)' }}>*</span>
      </label>
      <div style={{ position: 'relative' }}>
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="VD: Tôi cần nhờ đồng nghiệp hỗ trợ một task gấp dù biết họ đang bận. Tôi hay ngại miệng trong tình huống này..."
          rows={4}
          style={{
            ...textareaStyle,
            borderColor: error
              ? 'oklch(0.6 0.245 27 / 0.6)'
              : count >= FREE_DESC_MIN && !over
                ? 'oklch(0.55 0.18 160 / 0.5)'
                : 'var(--border)',
          }}
          maxLength={FREE_DESC_MAX + 50}
        />
        <span
          style={{
            position: 'absolute',
            bottom: 8,
            right: 12,
            fontSize: 12,
            color: over ? 'oklch(0.6 0.245 27)' : 'var(--muted-foreground)',
          }}
        >
          {count}/{FREE_DESC_MAX}
        </span>
      </div>
      {error && <p style={errorText}>{error}</p>}
      {!error && count > 0 && count < FREE_DESC_MIN && (
        <p style={hintText}>Cần ít nhất {FREE_DESC_MIN} ký tự để AI hiểu rõ tình huống</p>
      )}
    </div>
  )
}

// ── styles ────────────────────────────────────────────────────────────────────

const overlay: CSSProperties = {
  position: 'fixed', inset: 0, zIndex: 1000,
  background: 'oklch(0 0 0 / 0.55)',
  backdropFilter: 'blur(4px)',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  padding: 16,
}

const panel: CSSProperties = {
  background: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 18,
  padding: '28px 28px 24px',
  width: '100%',
  maxWidth: 520,
  display: 'flex',
  flexDirection: 'column',
  gap: 18,
  maxHeight: '90vh',
  overflowY: 'auto',
}

const headerRow: CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
}

const headerTitle: CSSProperties = {
  fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em',
}

const closeBtn: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  width: 32, height: 32, borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'transparent',
  color: 'var(--muted-foreground)',
  cursor: 'pointer',
}

const fieldWrap: CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: 8,
}

const labelStyle: CSSProperties = {
  fontSize: 14, fontWeight: 500, color: 'var(--foreground)',
}

const textareaStyle: CSSProperties = {
  width: '100%',
  padding: '10px 12px',
  paddingBottom: 24,
  fontSize: 14,
  lineHeight: 1.6,
  background: 'var(--background)',
  border: '1px solid var(--border)',
  borderRadius: 10,
  color: 'var(--foreground)',
  resize: 'vertical',
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 0.15s',
}

const chipBtn: CSSProperties = {
  padding: '7px 14px',
  fontSize: 14,
  borderRadius: 999,
  border: '1px solid',
  cursor: 'pointer',
  transition: 'all 0.15s',
  fontFamily: 'inherit',
}

const inputStyle: CSSProperties = {
  width: '100%',
  padding: '9px 12px',
  fontSize: 14,
  background: 'var(--background)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  color: 'var(--foreground)',
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
  transition: 'border-color 0.15s',
}

const diffLevelBtn: CSSProperties = {
  flex: 1,
  minWidth: 92,
  height: 40,
  padding: '0 16px',
  borderRadius: 10,
  border: '1px solid',
  cursor: 'pointer',
  fontSize: 13,
  letterSpacing: '0.04em',
  transition: 'all 0.15s',
  fontFamily: 'inherit',
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
}

const submitBtn: CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  width: '100%',
  padding: '13px 20px',
  borderRadius: 10,
  border: 'none',
  background: 'var(--primary)',
  color: 'var(--primary-foreground)',
  fontSize: 15,
  fontWeight: 600,
  fontFamily: 'inherit',
  transition: 'opacity 0.15s',
}

const errorText: CSSProperties = {
  margin: 0,
  fontSize: 14,
  color: 'oklch(0.65 0.2 27)',
}

const hintText: CSSProperties = {
  margin: 0,
  fontSize: 14,
  color: 'var(--muted-foreground)',
}

const spinnerDot: CSSProperties = {
  display: 'inline-block',
  width: 14, height: 14,
  borderRadius: '50%',
  border: '2px solid oklch(1 0 0 / 0.3)',
  borderTopColor: 'white',
  animation: 'spin 0.7s linear infinite',
}