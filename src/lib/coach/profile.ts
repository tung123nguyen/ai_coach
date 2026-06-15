import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import {
  EMPTY_PROFILE,
  type ProfilePatch,
  type SkillProfile,
  type Tendency,
  type UserCoachProfile,
} from './types'
import { isSkillId, type SkillId } from './skills'

const TABLE = 'user_coach_memory'

/** Cap on tendencies kept on a profile, to prevent unbounded JSON growth. */
const MAX_TENDENCIES = 15

/** EMA smoothing factor. Higher = more reactive to recent sessions. */
const SKILL_EMA_ALPHA = 0.3
/** EMA delta threshold (in score points) below which trend is considered flat. */
const SKILL_TREND_DEADBAND = 3

export async function getProfile(
  userId: string,
  client?: SupabaseClient,
): Promise<UserCoachProfile> {
  const sb = client ?? createServiceClient()
  const { data } = await sb
    .from(TABLE)
    .select('data')
    .eq('user_id', userId)
    .maybeSingle()

  if (!data?.data) return { ...EMPTY_PROFILE }
  return normalize(data.data as Partial<UserCoachProfile>)
}

/** Format the profile as a compact human-readable summary for prompts. */
export function summarize(profile: UserCoachProfile): string {
  const stableTendencies = Object.entries(profile.tendencies)
    .filter(([, t]) => t.evidence_count >= 3)
    .map(([k, t]) => `- ${k}: ${t.value} (${t.evidence_count} sessions)`)

  if (
    stableTendencies.length === 0 &&
    profile.recurring_issues.length === 0 &&
    profile.improving_at.length === 0
  ) {
    return '(chưa có pattern dài hạn — đây là một trong những session đầu của user)'
  }

  const parts: string[] = []
  if (stableTendencies.length > 0) {
    parts.push(`Xu hướng ổn định (≥3 sessions):\n${stableTendencies.join('\n')}`)
  }
  if (profile.recurring_issues.length > 0) {
    parts.push(`Vấn đề lặp lại: ${profile.recurring_issues.join(', ')}`)
  }
  if (profile.improving_at.length > 0) {
    parts.push(`Đang tiến bộ ở: ${profile.improving_at.join(', ')}`)
  }
  if (profile.last_session_focus) {
    parts.push(`Session trước tập trung vào: ${profile.last_session_focus}`)
  }
  return parts.join('\n')
}

/**
 * Merge a patch into the existing profile and persist. Idempotent.
 * Caller is responsible for incrementing session_count.
 *
 * Re-reads the row inside so an earlier upsert in the same pipeline
 * (e.g. `update_skills` writing EMA into `data.skills`) is preserved
 * instead of being clobbered by the stale `current` snapshot.
 */
export async function applyPatch(
  userId: string,
  current: UserCoachProfile,
  patch: ProfilePatch,
  opts?: { incrementSession?: boolean; client?: SupabaseClient },
): Promise<UserCoachProfile> {
  const sb = opts?.client ?? createServiceClient()

  const { data: existing } = await sb
    .from(TABLE)
    .select('data, session_count')
    .eq('user_id', userId)
    .maybeSingle()

  const fresh = existing?.data
    ? normalize(existing.data as Partial<UserCoachProfile>)
    : current

  const merged = mergeProfile(fresh, patch)

  const sessionCount =
    (existing?.session_count ?? 0) + (opts?.incrementSession ? 1 : 0)

  await sb.from(TABLE).upsert(
    {
      user_id: userId,
      data: merged,
      session_count: sessionCount,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  )

  return merged
}

// ── pure helpers ──────────────────────────────────────────────────────────────

function normalize(raw: Partial<UserCoachProfile>): UserCoachProfile {
  return {
    tendencies: typeof raw.tendencies === 'object' && raw.tendencies !== null
      ? raw.tendencies as Record<string, Tendency>
      : {},
    recurring_issues: Array.isArray(raw.recurring_issues) ? raw.recurring_issues : [],
    improving_at: Array.isArray(raw.improving_at) ? raw.improving_at : [],
    last_session_focus: typeof raw.last_session_focus === 'string'
      ? raw.last_session_focus
      : null,
    skills: normalizeSkills(raw.skills),
  }
}

function normalizeSkills(
  raw: unknown,
): Partial<Record<SkillId, SkillProfile>> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Partial<Record<SkillId, SkillProfile>> = {}
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!isSkillId(key)) continue
    if (!val || typeof val !== 'object') continue
    const v = val as Record<string, unknown>
    const ema = clamp100(toNum(v.ema))
    const sessions = Math.max(0, Math.trunc(toNum(v.sessions)))
    const last_score = clamp100(toNum(v.last_score))
    const trend =
      v.trend === 'improving' || v.trend === 'declining' || v.trend === 'flat'
        ? v.trend
        : 'flat'
    if (sessions === 0) continue
    out[key] = { ema, sessions, last_score, trend }
  }
  return out
}

export function mergeProfile(
  current: UserCoachProfile,
  patch: ProfilePatch,
): UserCoachProfile {
  // Tendencies: patch values overwrite, but evidence_count accumulates.
  const tendencies = { ...current.tendencies }
  if (patch.tendencies) {
    for (const [key, incoming] of Object.entries(patch.tendencies)) {
      const prior = tendencies[key]
      tendencies[key] = {
        value: incoming.value,
        evidence_count: (prior?.evidence_count ?? 0) + Math.max(1, incoming.evidence_count),
      }
    }
  }

  const trimmedTendencies = capTendencies(tendencies)

  const recurring = applyAddRemove(
    current.recurring_issues,
    patch.recurring_issues_add,
    patch.recurring_issues_remove,
  )
  const improving = applyAddRemove(
    current.improving_at,
    patch.improving_at_add,
    patch.improving_at_remove,
  )

  return {
    ...current,
    tendencies: trimmedTendencies,
    recurring_issues: recurring,
    improving_at: improving,
    last_session_focus:
      patch.last_session_focus !== undefined
        ? patch.last_session_focus
        : current.last_session_focus,
  }
}

/**
 * Apply a set of per-skill session scores to the long-term profile via EMA.
 * Pure — caller persists the result. Unknown skill keys are ignored.
 */
export function applySkillScores(
  current: UserCoachProfile,
  scores: Partial<Record<SkillId, number>>,
): UserCoachProfile {
  const next: Partial<Record<SkillId, SkillProfile>> = { ...(current.skills ?? {}) }

  for (const [key, raw] of Object.entries(scores)) {
    if (!isSkillId(key)) continue
    if (typeof raw !== 'number' || !Number.isFinite(raw)) continue
    const score = clamp100(raw)
    const prior = next[key]

    if (!prior) {
      next[key] = { ema: score, sessions: 1, last_score: score, trend: 'flat' }
      continue
    }

    const ema = Math.round(SKILL_EMA_ALPHA * score + (1 - SKILL_EMA_ALPHA) * prior.ema)
    const delta = ema - prior.ema
    const trend: SkillProfile['trend'] =
      delta > SKILL_TREND_DEADBAND ? 'improving'
      : delta < -SKILL_TREND_DEADBAND ? 'declining'
      : 'flat'
    next[key] = {
      ema,
      sessions: prior.sessions + 1,
      last_score: score,
      trend,
    }
  }

  return { ...current, skills: next }
}

/**
 * Merge session skill scores into profile and persist. Re-reads the row inside
 * to minimize the window where a concurrent updateProfile node could clobber us.
 */
export async function applySkillsToProfile(
  userId: string,
  scores: Partial<Record<SkillId, number>>,
  client?: SupabaseClient,
): Promise<UserCoachProfile | null> {
  const validEntries = Object.entries(scores).filter(
    ([k, v]) => isSkillId(k) && typeof v === 'number' && Number.isFinite(v),
  )
  if (validEntries.length === 0) return null

  const sb = client ?? createServiceClient()
  const fresh = await getProfile(userId, sb)
  const merged = applySkillScores(fresh, Object.fromEntries(validEntries))

  await sb.from(TABLE).upsert(
    {
      user_id: userId,
      data: merged,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  )

  return merged
}

function toNum(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const parsed = parseFloat(v)
    if (Number.isFinite(parsed)) return parsed
  }
  return 0
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)))
}

function applyAddRemove(
  base: string[],
  add: string[] | undefined,
  remove: string[] | undefined,
): string[] {
  const removeSet = new Set(remove ?? [])
  const after = base.filter(x => !removeSet.has(x))
  for (const x of add ?? []) {
    if (!after.includes(x)) after.push(x)
  }
  return after
}

function capTendencies(t: Record<string, Tendency>): Record<string, Tendency> {
  const entries = Object.entries(t)
  if (entries.length <= MAX_TENDENCIES) return t
  // Keep the most-evidenced ones; the long tail is just noise.
  entries.sort((a, b) => b[1].evidence_count - a[1].evidence_count)
  return Object.fromEntries(entries.slice(0, MAX_TENDENCIES))
}
