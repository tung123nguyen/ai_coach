import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

type SidebarSide = 'left' | 'right'

interface UseResizeSidebarOptions {
  side?: SidebarSide
  enabled?: boolean
  width: number
  minWidth?: number
  maxWidth?: number
  onWidthChange: (width: number) => void
  onResizeEnd?: (width: number) => void
}

function clamp(value: number, minWidth: number, maxWidth: number) {
  return Math.min(maxWidth, Math.max(minWidth, value))
}

export function useResizeSidebar({
  side = 'right',
  enabled = true,
  width,
  minWidth = 200,
  maxWidth = 500,
  onWidthChange,
  onResizeEnd,
}: UseResizeSidebarOptions) {
  const startRef = useRef({ x: 0, width: 0 })
  const currentWidthRef = useRef(width)
  const [isResizing, setIsResizing] = useState(false)

  useEffect(() => {
    currentWidthRef.current = width
  }, [width])

  useEffect(() => {
    if (!isResizing) return

    const onPointerMove = (event: PointerEvent) => {
      const delta = side === 'right'
        ? startRef.current.x - event.clientX
        : event.clientX - startRef.current.x
      const nextWidth = clamp(startRef.current.width + delta, minWidth, maxWidth)
      currentWidthRef.current = nextWidth
      onWidthChange(nextWidth)
    }

    const onPointerUp = () => {
      setIsResizing(false)
      onResizeEnd?.(currentWidthRef.current)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)

    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [isResizing, maxWidth, minWidth, onResizeEnd, onWidthChange, side])

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!enabled) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    startRef.current = { x: event.clientX, width }
    setIsResizing(true)
  }

  return {
    isResizing,
    resizeHandleProps: {
      onPointerDown,
    },
  }
}
