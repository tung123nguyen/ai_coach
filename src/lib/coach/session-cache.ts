import type { UserCoachProfile } from './types'

/**
 * Tiny per-process cache for session-scoped data so we don't re-fetch the
 * Coach profile on every user message in a chat. Keyed by `sessionId` because
 * we only need this for the duration of one chat.
 *
 * Notes:
 * - This lives in module scope, so on serverless cold starts it's empty —
 *   that's fine, we just take one extra DB read on the first message.
 * - Entries auto-expire to prevent unbounded growth on long-lived processes.
 */

type Entry = {
  profile: UserCoachProfile
  expiresAt: number
}

const TTL_MS = 30 * 60 * 1000 // 30 min idle
const cache = new Map<string, Entry>()

export function getCachedProfile(sessionId: string): UserCoachProfile | null {
  const entry = cache.get(sessionId)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    cache.delete(sessionId)
    return null
  }
  return entry.profile
}

export function setCachedProfile(sessionId: string, profile: UserCoachProfile): void {
  cache.set(sessionId, { profile, expiresAt: Date.now() + TTL_MS })
  // Opportunistic eviction so the map can't grow forever.
  if (cache.size > 500) {
    const now = Date.now()
    for (const [k, v] of cache) {
      if (v.expiresAt < now) cache.delete(k)
    }
  }
}

export function invalidateSessionProfile(sessionId: string): void {
  cache.delete(sessionId)
}
