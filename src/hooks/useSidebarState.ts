import { useCallback, useMemo, useSyncExternalStore } from 'react'

type SidebarStoredState = {
  open: boolean
  width: number
}

interface UseSidebarStateOptions {
  defaultOpen?: boolean
  defaultWidth?: number
}

const CHANGE_EVENT = 'sidebar-storage-change'

let serverSnapshotCache: SidebarStoredState | null = null
let serverSnapshotKey: string | null = null
let clientSnapshotCache: {
  key: string
  raw: string | null
  value: SidebarStoredState
} | null = null

function readStoredState(
  storageKey: string,
  defaultOpen: boolean,
  defaultWidth: number,
): SidebarStoredState {
  if (typeof window === 'undefined') {
    return { open: defaultOpen, width: defaultWidth }
  }

  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return { open: defaultOpen, width: defaultWidth }
    const parsed = JSON.parse(raw) as Partial<SidebarStoredState>
    return {
      open: typeof parsed.open === 'boolean' ? parsed.open : defaultOpen,
      width:
        typeof parsed.width === 'number' && Number.isFinite(parsed.width)
          ? parsed.width
          : defaultWidth,
    }
  } catch {
    return { open: defaultOpen, width: defaultWidth }
  }
}

function getCachedServerSnapshot(
  storageKey: string,
  defaultOpen: boolean,
  defaultWidth: number,
): SidebarStoredState {
  if (serverSnapshotKey !== storageKey || !serverSnapshotCache) {
    serverSnapshotKey = storageKey
    serverSnapshotCache = { open: defaultOpen, width: defaultWidth }
  }
  return serverSnapshotCache
}

function getCachedClientSnapshot(
  storageKey: string,
  defaultOpen: boolean,
  defaultWidth: number,
): SidebarStoredState {
  if (typeof window === 'undefined') {
    return getCachedServerSnapshot(storageKey, defaultOpen, defaultWidth)
  }

  const raw = window.localStorage.getItem(storageKey)
  if (
    clientSnapshotCache &&
    clientSnapshotCache.key === storageKey &&
    clientSnapshotCache.raw === raw
  ) {
    return clientSnapshotCache.value
  }

  const value = readStoredState(storageKey, defaultOpen, defaultWidth)
  clientSnapshotCache = { key: storageKey, raw, value }
  return value
}

function writeStoredState(storageKey: string, next: SidebarStoredState): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(next))
    window.dispatchEvent(new Event(CHANGE_EVENT))
  } catch {
    // Ignore storage quota / privacy mode failures.
  }
}

export function useSidebarState(
  storageKey: string,
  { defaultOpen = true, defaultWidth = 320 }: UseSidebarStateOptions = {},
) {
  const subscribe = useCallback((onStoreChange: () => void) => {
    const onChange = () => onStoreChange()
    window.addEventListener('storage', onChange)
    window.addEventListener(CHANGE_EVENT, onChange)
    return () => {
      window.removeEventListener('storage', onChange)
      window.removeEventListener(CHANGE_EVENT, onChange)
    }
  }, [])

  const snapshot = useSyncExternalStore(
    subscribe,
    () => getCachedClientSnapshot(storageKey, defaultOpen, defaultWidth),
    () => getCachedServerSnapshot(storageKey, defaultOpen, defaultWidth),
  )

  const setIsOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const current = readStoredState(storageKey, defaultOpen, defaultWidth)
      const value = typeof next === 'function' ? next(current.open) : next
      writeStoredState(storageKey, { open: value, width: current.width })
    },
    [defaultOpen, defaultWidth, storageKey],
  )

  const setWidth = useCallback(
    (next: number | ((prev: number) => number)) => {
      const current = readStoredState(storageKey, defaultOpen, defaultWidth)
      const value = typeof next === 'function' ? next(current.width) : next
      writeStoredState(storageKey, { open: current.open, width: value })
    },
    [defaultOpen, defaultWidth, storageKey],
  )

  const api = useMemo(() => {
    return {
      isOpen: snapshot.open,
      width: snapshot.width,
      setWidth,
      setIsOpen,
      open: () => setIsOpen(true),
      close: () => setIsOpen(false),
      toggle: () => setIsOpen((prev) => !prev),
    }
  }, [setIsOpen, setWidth, snapshot.open, snapshot.width])

  return api
}
