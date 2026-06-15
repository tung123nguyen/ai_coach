export type Persona = {
  name: string
  age: number
  background: string
  personality: string
  goal?: string
  opener?: string | null
}

export type Difficulty = 'easy' | 'medium' | 'hard'

export const DIFFICULTY_RANK: Record<Difficulty, number> = {
  easy: 0,
  medium: 1,
  hard: 2,
}

export type Situation = {
  id: string
  name: string
  description: string
  difficulty: Difficulty
  category: string
  image_situation?: string | null
  persona_data: Persona
  user_goal?: string
  created_by?: string | null
}

import type { MessageFeedbackBlock } from './ai/message-feedback-blocks'
import type { FeedbackBlock } from './coach/blocks'

export type MessageFeedbackCard = {
  severity: number  // 2 | 3
  issue: string
  blocks: MessageFeedbackBlock[]
}

export type Message = {
  id: string
  sender: 'user' | 'ai'
  content: string
  created_at: string
  coach_card?: MessageFeedbackCard | null
}

export type Session = {
  id: string
  status: 'active' | 'ended'
  started_at: string
  ended_at?: string
  situation_id: string
  end_reason?: SessionEndReason | null
  judge_result?: SessionJudgeResult | null
}

export type SessionJudgeVerdict = 'pass' | 'fail'
export type SessionEndReason = 'manual'

export type SessionJudgeResult = {
  verdict: SessionJudgeVerdict
  score: number
  reasoning: string
  strengths: string[]
  gaps: string[]
  smurfing_detected: boolean
  confidence: 'low' | 'medium' | 'high'
  evaluated_at: string
  model: string
  /** Score 0-100 per skill from the closed taxonomy. Optional for backward
   *  compatibility with sessions judged before this field existed. */
  skills?: Partial<Record<import('./coach/skills').SkillId, number>>
}

export type Feedback = {
  blocks: FeedbackBlock[]
}

export type SessionHealth = {
  guard_state: 'normal' | 'warning' | 'locked'
  locked_until: string | null
  completion_ratio: number
  mastery_score: number
  spam_risk_score: number
  spam_strike_count?: number
  confidence: 'low' | 'medium' | 'high'
  quality_label: 'weak' | 'okay' | 'strong'
  should_block_spam: boolean
  should_nudge: boolean
  reason: string
  user_message_count: number
  avg_user_msg_len: number
  short_msg_ratio: number
  repeat_ratio: number
  rapid_fire_ratio: number
}
