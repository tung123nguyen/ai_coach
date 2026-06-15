import { runChatJudge } from '../judge'
import type { CoachState } from '../agent-state'

/**
 * Judge node — runs `chat.judge` LLM call inside the coach pipeline.
 *
 * No-op when `state.judgeResult` is already populated (caller pre-injected an
 * existing judge result — e.g. session finalizer ran judge first for the
 * auto-pass gate, or a previous coach run already wrote it to `sessions`).
 */
export async function judgeNode(state: CoachState): Promise<Partial<CoachState>> {
  if (state.judgeResult) return {}

  const judgeResult = await runChatJudge({
    situationName: state.situation.name || 'Tình huống',
    situationDescription: state.situation.description,
    persona: {
      name: state.persona.name || 'AI',
      age: state.persona.age,
      background: state.persona.background,
      personality: state.persona.personality,
      goal: state.persona.goal,
    },
    user_goal: state.user_goal,
    transcript: state.transcript,
    coachLogs: state.coachLogs,
  })

  return { judgeResult }
}
