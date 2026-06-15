export type AgentId =
  | 'chat.roleplay'
  | 'situation.generate'
  | 'chat.judge'
  | 'message.feedback'
  | 'coach.reason'
  | 'coach.generate'
  | 'coach.memory'
  | 'coach.memory.capture'

export type AgentSpec = {
  id: AgentId
  domain: string
  purpose: string
}

export const AGENT_SYSTEM: Record<AgentId, AgentSpec> = {
  'chat.roleplay': {
    id: 'chat.roleplay',
    domain: 'conversation',
    purpose: 'Keep persona-driven roleplay aligned with situation context.',
  },
  'situation.generate': {
    id: 'situation.generate',
    domain: 'content',
    purpose: 'Generate a structured practice situation from a user brief.',
  },
  'chat.judge': {
    id: 'chat.judge',
    domain: 'evaluation',
    purpose: 'Evaluate session quality against target band and goals.',
  },
  'message.feedback': {
    id: 'message.feedback',
    domain: 'feedback',
    purpose: 'Review a single user message and return in-session feedback.',
  },
  'coach.reason': {
    id: 'coach.reason',
    domain: 'coaching',
    purpose: 'Pick the main coaching focus for the session-end report.',
  },
  'coach.generate': {
    id: 'coach.generate',
    domain: 'coaching',
    purpose: 'Generate final feedback blocks for the session-end report.',
  },
  'coach.memory': {
    id: 'coach.memory',
    domain: 'coaching',
    purpose: 'Update long-term profile memory from the current session.',
  },
  'coach.memory.capture': {
    id: 'coach.memory.capture',
    domain: 'coaching',
    purpose: 'Extract semantic memory items from a finished session.',
  },
}

export function getAgentSpec(agent: AgentId): AgentSpec {
  return AGENT_SYSTEM[agent]
}
