import { analyzeConversation } from '../analyzer'
import type { CoachState } from '../agent-state'

/** Pure node — no LLM, just deterministic counting. */
export async function analyzeNode(
  state: CoachState,
): Promise<Partial<CoachState>> {
  return {
    metrics: analyzeConversation(state.transcript, state.coachLogs),
  }
}
