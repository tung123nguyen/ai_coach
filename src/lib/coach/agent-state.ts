import { Annotation } from '@langchain/langgraph'
import {
  EMPTY_PROFILE,
  type CoachLogItem,
  type ConversationMetrics,
  type FeedbackResult,
  type TranscriptItem,
  type UserCoachProfile,
} from './types'
import type { SessionJudgeResult } from '@/lib/types'

export type Focus = {
  primary: string
  secondary: string | null
  rationale: string
}

export type SituationContext = {
  name: string
  description: string
}

export type PersonaContext = {
  name: string
  age: number
  background: string
  personality: string
  goal: string
}

export type SharedSessionContext = {
  session: {
    id: string
    user_id: string
    situation_id: string
  }
  transcript: TranscriptItem[]
  coachLogs: CoachLogItem[]
  user_goal: string
  situation: SituationContext
  persona: PersonaContext
}

const EMPTY_METRICS: ConversationMetrics = {
  user_message_count: 0,
  ai_message_count: 0,
  talk_ratio_user: 0,
  avg_user_msg_len: 0,
  short_msg_ratio: 0,
  questions_asked_by_user: 0,
  coach_interventions: 0,
  coach_severity_avg: 0,
}

const EMPTY_FOCUS: Focus = { primary: '', secondary: null, rationale: '' }
const EMPTY_FEEDBACK: FeedbackResult = { blocks: [] }

const EMPTY_SITUATION: SituationContext = { name: '', description: '' }
const EMPTY_PERSONA: PersonaContext = { name: '', age: 0, background: '', personality: '', goal: '' }

/**
 * StateGraph annotation. Each field uses the default replace-on-write reducer.
 */
export const CoachAnnotation = Annotation.Root({
  // inputs (set by caller)
  sessionId: Annotation<string>(),
  userId: Annotation<string>(),
  sharedContext: Annotation<SharedSessionContext | null>({
    reducer: (_, x) => x,
    default: () => null,
  }),

  // produced by load_context
  transcript: Annotation<TranscriptItem[]>({
    reducer: (_, x) => x,
    default: () => [],
  }),
  coachLogs: Annotation<CoachLogItem[]>({
    reducer: (_, x) => x,
    default: () => [],
  }),
  user_goal: Annotation<string>({
    reducer: (_, x) => x,
    default: () => '',
  }),
  situation: Annotation<SituationContext>({
    reducer: (_, x) => x,
    default: () => ({ ...EMPTY_SITUATION }),
  }),
  persona: Annotation<PersonaContext>({
    reducer: (_, x) => x,
    default: () => ({ ...EMPTY_PERSONA }),
  }),
  profile: Annotation<UserCoachProfile>({
    reducer: (_, x) => x,
    default: () => ({ ...EMPTY_PROFILE }),
  }),

  // produced by load_context
  memoryContext: Annotation<string>({
    reducer: (_, x) => x,
    default: () => '',
  }),

  // produced by analyze
  metrics: Annotation<ConversationMetrics>({
    reducer: (_, x) => x,
    default: () => ({ ...EMPTY_METRICS }),
  }),

  // produced by reason
  focus: Annotation<Focus>({
    reducer: (_, x) => x,
    default: () => ({ ...EMPTY_FOCUS }),
  }),

  // produced by generate
  feedback: Annotation<FeedbackResult>({
    reducer: (_, x) => x,
    default: () => ({ ...EMPTY_FEEDBACK }),
  }),

  // produced by judge node; can also be pre-injected by caller. When
  // pre-injected, the judge node is skipped by the Coach Agent runner.
  judgeResult: Annotation<SessionJudgeResult | null>({
    reducer: (_, x) => x,
    default: () => null,
  }),
})

export type CoachState = typeof CoachAnnotation.State
