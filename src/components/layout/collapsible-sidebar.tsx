'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Icon } from '@/components/icon'
import { useResizeSidebar } from '@/hooks/useResizeSidebar'
import { useSidebarState } from '@/hooks/useSidebarState'

type SidebarSide = 'left' | 'right'

export interface SidebarRenderState {
  isOpen: boolean
  isCollapsed: boolean
  isMobile: boolean
  width: number
  toggle: () => void
  open: () => void
  close: () => void
}

interface CollapsibleSidebarProps {
  storageKey: string
  side?: SidebarSide
  overlay?: boolean
  defaultOpen?: boolean
  defaultWidth?: number
  collapsedWidth?: number
  minWidth?: number
  maxWidth?: number
  mobileBreakpoint?: number
  mobileWidth?: number
  className?: string
  children: (state: SidebarRenderState) => ReactNode
}

export default function CollapsibleSidebar({
  storageKey,
  side = 'right',
  overlay = false,
  defaultOpen = true,
  defaultWidth = 320,
  collapsedWidth = 60,
  minWidth = 200,
  maxWidth = 500,
  mobileBreakpoint = 768,
  mobileWidth = 320,
  className,
  children,
}: CollapsibleSidebarProps) {
  const { isOpen, width, setWidth, toggle, open, close } = useSidebarState(storageKey, {
    defaultOpen,
    defaultWidth,
  })
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${mobileBreakpoint - 1}px)`)
    const update = () => setIsMobile(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [mobileBreakpoint])

  const normalizedWidth = Math.min(maxWidth, Math.max(minWidth, width || defaultWidth))
  const desktopWidth = isOpen ? normalizedWidth : collapsedWidth
  const mobileVisibleWidth = Math.min(mobileWidth, Math.max(minWidth, normalizedWidth))
  const isCollapsed = !isMobile && !isOpen

  const { resizeHandleProps } = useResizeSidebar({
    side,
    enabled: isOpen,
    width: normalizedWidth,
    minWidth,
    maxWidth,
    onWidthChange: setWidth,
    onResizeEnd: nextWidth => {
      if (isMobile && nextWidth <= collapsedWidth + 20) {
        close()
      }
    },
  })

  const state = useMemo<SidebarRenderState>(() => {
    return {
      isOpen,
      isCollapsed,
      isMobile,
      width: isMobile ? mobileVisibleWidth : desktopWidth,
      toggle,
      open,
      close,
    }
  }, [close, desktopWidth, isCollapsed, isMobile, isOpen, mobileVisibleWidth, open, toggle])

  const openTransform = 'translateX(0)'
  const closedTransform = side === 'right' ? 'translateX(100%)' : 'translateX(-100%)'

  return (
    <>
      {(isMobile || overlay) && isOpen && (
        <button
          aria-label="Close sidebar backdrop"
          onClick={close}
          className="sidebar-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 39,
            border: 0,
            background: 'oklch(0 0 0 / 0.55)',
            backdropFilter: 'blur(2px)',
          }}
        />
      )}

      <div
        className={className}
        style={{
          flexShrink: 0,
          position: (isMobile || overlay) ? 'fixed' : 'relative',
          top: (isMobile || overlay) ? 0 : 'auto',
          right: side === 'right' ? 0 : 'auto',
          left: side === 'left' ? 0 : 'auto',
          bottom: (isMobile || overlay) ? 0 : 'auto',
          zIndex: (isMobile || overlay) ? 40 : 1,
          width: isMobile ? mobileVisibleWidth : desktopWidth,
          minWidth: isMobile ? mobileVisibleWidth : desktopWidth,
          maxWidth: isMobile ? mobileVisibleWidth : desktopWidth,
          transition: 'width 0.3s ease, min-width 0.3s ease, max-width 0.3s ease',
          willChange: 'width',
          overflow: 'visible',
        }}
      >
        <aside
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
            overflow: 'hidden',
            width: '100%',
            background: 'oklch(0.07 0.012 260)',
            borderLeft: side === 'right' ? '1px solid var(--border)' : 0,
            borderRight: side === 'left' ? '1px solid var(--border)' : 0,
            boxShadow: (isMobile || overlay) && isOpen ? '0 24px 80px oklch(0 0 0 / 0.4)' : 'none',
            transform: (isMobile || overlay) ? (isOpen ? openTransform : closedTransform) : 'none',
            transition: 'transform 0.3s ease',
            willChange: 'transform',
          }}
        >
          {children(state)}
        </aside>

        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            [side === 'right' ? 'left' : 'right']: 0,
            width: 0,
            zIndex: 4,
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              [side === 'right' ? 'left' : 'right']: 0,
              width: 1,
              background: 'var(--border)',
              opacity: isOpen ? 0.9 : 0.7,
              transition: 'opacity 0.3s ease, background 0.3s ease',
            }}
          />

          <button
            type="button"
            aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            title={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            onClick={toggle}
            className="sidebar-toggle-btn"
            style={{
              position: 'absolute',
              top: '50%',
              [side === 'right' ? 'left' : 'right']: 0,
              transform: `translate(${side === 'right' ? '-50%' : '50%'}, -50%)`,
              height: 28,
              width: 28,
              borderRadius: 999,
              border: '1px solid var(--border)',
              background: 'var(--background)',
              color: 'var(--foreground)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 20px oklch(0 0 0 / 0.25)',
              zIndex: 5,
              cursor: 'pointer',
              pointerEvents: 'auto',
            }}
          >
            <Icon name={side === 'right' ? (isOpen ? 'chevron-right' : 'chevron-left') : (isOpen ? 'chevron-left' : 'chevron-right')} size={14} />
          </button>
        </div>

        <button
          type="button"
          aria-label="Resize sidebar"
          title="Drag to resize"
          {...resizeHandleProps}
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            [side === 'right' ? 'left' : 'right']: 0,
            width: 12,
            border: 0,
            background: 'transparent',
            cursor: isOpen ? 'ew-resize' : 'default',
            touchAction: 'none',
            zIndex: 2,
          }}
        />
      </div>
    </>
  )
}
