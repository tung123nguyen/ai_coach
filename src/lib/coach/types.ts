/**
 * Coach Agent — shared types.
 *
 * The user profile is intentionally an open `Record<string, Tendency>` so the
 * Coach can grow new dimensions over time without schema migrations. Keep the
 * agent prompt strict so it doesn't write garbage.
 */

/**
 * Final feedback shape returned to the chat UI at session-end.
 * Produced by the `generate` node and persisted into `feedbacks.blocks`.
 *
 * A session can output 2-5 blocks in any order. The shape lives in `./blocks`.
 */
export type { FeedbackBlock } from './blocks'

import type { FeedbackBlock } from './blocks'
export type FeedbackResult = {
  blocks: FeedbackBlock[]
}

export type TendencyValue =
  | 'rarely'
  | 'sometimes'
  | 'often'
  | 'low'
  | 'medium'
  | 'high'

export type Tendency = {
  value: TendencyValue
  /** How many sessions this tendency has been observed in. >=3 = stable. */
  evidence_count: number
}

import type { SkillId } from './skills'

/** Per-skill long-term progress, updated via EMA each session. */
export type SkillProfile = {
  /** Exponential moving average of session scores, 0-100. */
  ema: number
  /** Total sessions the skill has been scored in. */
  sessions: number
  /** Most recent raw session score (before EMA smoothing). */
  last_score: number
  /** Derived from ema delta vs prior ema. */
  trend: 'improving' | 'flat' | 'declining'
}

export type UserCoachProfile = {
  /** e.g. "answer_short", "asks_followup", "emotional_expression" — open keyset. */
  tendencies: Record<string, Tendency>
  /** Stable issue codes the Coach has seen across sessions. */
  recurring_issues: string[]
  /** Tendencies the user is trending positively on. */
  improving_at: string[]
  /** What the previous session focused on; used to vary feedback. */
  last_session_focus: string | null
  /** Closed-taxonomy skill EMAs. Optional because legacy profiles don't have it. */
  skills?: Partial<Record<SkillId, SkillProfile>>
}

export const EMPTY_PROFILE: UserCoachProfile = {
  tendencies: {},
  recurring_issues: [],
  improving_at: [],
  last_session_focus: null,
  skills: {},
}

export type ConversationMetrics = {
  user_message_count: number
  ai_message_count: number
  /** Share of total characters that came from the user. 0..1 */
  talk_ratio_user: number
  /** Average length of a user message, in characters. */
  avg_user_msg_len: number
  /** Share of user messages under 20 chars. 0..1 */
  short_msg_ratio: number
  /** Number of '?' in user messages. */
  questions_asked_by_user: number
  /** How many times message feedback intervened. */
  coach_interventions: number
  /** Average severity (1..3) across coach interventions. 0 if none. */
  coach_severity_avg: number
}

export type TranscriptItem = {
  id: string
  sender: 'user' | 'ai'
  content: string
  /** ISO timestamp. Optional because some callers (chat page UI) don't need it.
   *  Judge uses it to detect rapid-fire spam patterns. */
  created_at?: string
}

export type CoachLogItem = {
  message_id: string
  severity: number
  issue: string
  suggestions: string[] | string
  explanation: string
}

/** Patch applied on top of the existing profile. The agent emits this. */
export type ProfilePatch = {
  tendencies?: Record<string, Tendency>
  recurring_issues_add?: string[]
  recurring_issues_remove?: string[]
  improving_at_add?: string[]
  improving_at_remove?: string[]
  last_session_focus?: string | null
}
