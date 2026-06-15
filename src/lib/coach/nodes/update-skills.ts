import { applySkillsToProfile } from '../profile'
import type { CoachState } from '../agent-state'

/**
 * Pure-ish persistence node — pushes this-session skill scores into the
 * long-term profile via EMA. Runs after `judge` so it has fresh scores; runs
 * before `reason/generate` so downstream nodes can read the updated
 * profile via state (though they currently use the pre-update snapshot from
 * load_context — that's fine, EMA is per-session and we don't want them to
 * coach to a moving target).
 *
 * Failure is non-fatal — feedback can still ship without an EMA update.
 */
export async function updateSkillsNode(
  state: CoachState,
): Promise<Partial<CoachState>> {
  const skills = state.judgeResult?.skills
  if (!skills || Object.keys(skills).length === 0) {
    return {}
  }

  try {
    await applySkillsToProfile(state.userId, skills)
  } catch (error) {
    console.error('[coach.update_skills] failed, skipping:', error)
  }

  return {}
}
