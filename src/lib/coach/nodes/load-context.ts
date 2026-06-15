import { createServiceClient } from '@/lib/supabase/service'
import { getProfile, summarize as summarizeProfile } from '../profile'
import { buildSemanticMemoryQuery, retrieveSemanticMemoryContext } from '../semantic-memory'
import type { CoachState, SharedSessionContext } from '../agent-state'
import type { CoachLogItem, TranscriptItem } from '../types'

type ServiceClient = ReturnType<typeof createServiceClient>

/**
 * Load the data shared by ChatJudge and the session-end Coach pipeline.
 *
 * This intentionally stops before profile, semantic memory, and metrics so
 * those Coach-only steps can run in parallel with ChatJudge.
 */
export async function loadSharedSessionContext(input: {
  sessionId: string
  userId?: string
  session?: { id?: string; user_id: string; situation_id: string }
  client?: ServiceClient
}): Promise<SharedSessionContext> {
  const sb = input.client ?? createServiceClient()
  const knownSession = input.session
    ? {
        id: input.session.id ?? input.sessionId,
        user_id: input.session.user_id,
        situation_id: input.session.situation_id,
      }
    : null

  const [
    { data: msgs },
    { data: coachLogs },
    sessionResult,
  ] = await Promise.all([
    sb
      .from('messages')
      .select('id, sender, content, created_at')
      .eq('session_id', input.sessionId)
      .order('created_at'),
    sb
      .from('coach_logs')
      .select('message_id, severity, issue, blocks')
      .eq('session_id', input.sessionId),
    knownSession
      ? Promise.resolve({ data: knownSession, error: null })
      : sb
          .from('sessions')
          .select('id, situation_id, user_id')
          .eq('id', input.sessionId)
          .single(),
  ])

  const { data: session, error: sessErr } = sessionResult
  if (sessErr || !session) {
    throw new Error(`Session ${input.sessionId} not found`)
  }
  if (input.userId && session.user_id !== input.userId) {
    throw new Error('Forbidden')
  }

  const { data: situation } = await sb
    .from('situations')
    .select('name, description, persona_data, user_goal')
    .eq('id', session.situation_id)
    .single()

  const transcript: TranscriptItem[] = (msgs ?? []).map((m) => ({
    id: m.id as string,
    sender: m.sender as 'user' | 'ai',
    content: m.content as string,
    created_at: m.created_at as string,
  }))

  const logs: CoachLogItem[] = (coachLogs ?? []).map((l) => ({
    message_id: l.message_id as string,
    severity: l.severity as number,
    issue: l.issue as string,
    suggestions: [],
    explanation: '',
  }))

  const personaRaw = (situation?.persona_data ?? {}) as {
    name?: string
    age?: number
    background?: string
    personality?: string
    goal?: string
  }

  return {
    session: {
      id: session.id,
      user_id: session.user_id,
      situation_id: session.situation_id,
    },
    transcript,
    coachLogs: logs,
    user_goal: (situation?.user_goal as string) ?? '',
    situation: {
      name: (situation?.name as string) ?? '',
      description: (situation?.description as string) ?? '',
    },
    persona: {
      name: personaRaw.name ?? '',
      age: typeof personaRaw.age === 'number' ? personaRaw.age : 0,
      background: personaRaw.background ?? '',
      personality: personaRaw.personality ?? '',
      goal: personaRaw.goal ?? '',
    },
  }
}

export async function loadCoachOnlyContext(input: {
  userId: string
  sharedContext: SharedSessionContext
  client?: ServiceClient
}): Promise<Partial<CoachState>> {
  const sb = input.client ?? createServiceClient()
  const profile = await getProfile(input.userId, sb)

  const memoryQuery = buildSemanticMemoryQuery({
    situationName: input.sharedContext.situation.name,
    situationDescription: input.sharedContext.situation.description,
    personaName: input.sharedContext.persona.name,
    user_goal: input.sharedContext.user_goal,
    profileSummary: summarizeProfile(profile),
    transcript: input.sharedContext.transcript,
  })
  const memory = await retrieveSemanticMemoryContext({
    userId: input.userId,
    query: memoryQuery,
    client: sb,
  })

  return {
    transcript: input.sharedContext.transcript,
    coachLogs: input.sharedContext.coachLogs,
    user_goal: input.sharedContext.user_goal,
    situation: input.sharedContext.situation,
    persona: input.sharedContext.persona,
    profile,
    memoryContext: memory.context,
  }
}

/**
 * Root Coach node: load only the context shared by Judge and Coach-specific
 * branches. Profile, semantic memory, and metrics are loaded by downstream
 * parallel nodes.
 */
export async function loadContextNode(
  state: CoachState,
): Promise<Partial<CoachState>> {
  const sharedContext = state.sharedContext ?? await loadSharedSessionContext({
    sessionId: state.sessionId,
    userId: state.userId,
  })

  return {
    sharedContext,
    transcript: sharedContext.transcript,
    coachLogs: sharedContext.coachLogs,
    user_goal: sharedContext.user_goal,
    situation: sharedContext.situation,
    persona: sharedContext.persona,
  }
}

export async function loadCoachContextNode(
  state: CoachState,
): Promise<Partial<CoachState>> {
  const sharedContext = state.sharedContext ?? {
    session: {
      id: state.sessionId,
      user_id: state.userId,
      situation_id: '',
    },
    transcript: state.transcript,
    coachLogs: state.coachLogs,
    user_goal: state.user_goal,
    situation: state.situation,
    persona: state.persona,
  }

  return loadCoachOnlyContext({
    userId: state.userId,
    sharedContext,
  })
}
