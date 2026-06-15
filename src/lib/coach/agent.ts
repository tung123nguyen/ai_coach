import { END, START, StateGraph } from '@langchain/langgraph'
import type { FeedbackResult } from './types'
import type { SessionJudgeResult } from '@/lib/types'
import { CoachAnnotation, type CoachState, type SharedSessionContext } from './agent-state'
import { loadCoachContextNode, loadContextNode } from './nodes/load-context'
import { analyzeNode } from './nodes/analyze'
import { judgeNode } from './nodes/judge'
import { updateSkillsNode } from './nodes/update-skills'
import { reasonNode } from './nodes/reason'
import { generateNode } from './nodes/generate'
import { updateProfileNode } from './nodes/update-profile'

export type CoachAgentResult = {
  feedback: FeedbackResult
  judgeResult: SessionJudgeResult | null
  state: CoachState
}

/**
 * Session-end Coach graph.
 *
 * START -> load_context
 * load_context -> judge
 * load_context -> load_coach_context
 * load_context -> analyze
 * judge -> update_skills
 * [load_coach_context + analyze + update_skills] -> reason -> generate -> update_profile -> END
 */
const graph = new StateGraph(CoachAnnotation)
  .addNode('load_context', loadContextNode)
  .addNode('judge', judgeNode)
  .addNode('load_coach_context', loadCoachContextNode)
  .addNode('analyze', analyzeNode)
  .addNode('update_skills', updateSkillsNode)
  .addNode('reason', reasonNode)
  .addNode('generate', generateNode)
  .addNode('update_profile', updateProfileNode)
  .addEdge(START, 'load_context')
  .addEdge('load_context', 'judge')
  .addEdge('load_context', 'load_coach_context')
  .addEdge('load_context', 'analyze')
  .addEdge('judge', 'update_skills')
  .addEdge(['load_coach_context', 'analyze', 'update_skills'], 'reason')
  .addEdge('reason', 'generate')
  .addEdge('generate', 'update_profile')
  .addEdge('update_profile', END)
  .compile()

export async function runCoachAgent(input: {
  sessionId: string
  userId: string
  sharedContext?: SharedSessionContext
  /** Pre-loaded judge result - skip the in-graph judge LLM call. */
  preloadedJudge?: SessionJudgeResult | null
}): Promise<CoachAgentResult> {
  const final = await graph.invoke({
    sessionId: input.sessionId,
    userId: input.userId,
    sharedContext: input.sharedContext ?? null,
    judgeResult: input.preloadedJudge ?? null,
  })

  return {
    feedback: final.feedback,
    judgeResult: final.judgeResult,
    state: final,
  }
}
