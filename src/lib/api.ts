async function apiFetch(endpoint: string, options: RequestInit = {}) {
  const response = await fetch(endpoint, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'API error' }))
    const err = new Error(error.detail || `HTTP ${response.status}`) as Error & {
      status?: number
      data?: unknown
    }
    err.status = response.status
    err.data = error
    throw err
  }
  return response.json()
}

export const api = {
  getSituations: () => apiFetch('/api/situations'),

  createSession: (situation_id: string) =>
    apiFetch('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({ situation_id }),
    }),

  getSession: (id: string) => apiFetch(`/api/sessions/${id}`),

  getRecentSessions: (limit = 20) =>
    apiFetch(`/api/sessions/recent?limit=${limit}`),

  sendMessage: (session_id: string, content: string) =>
    apiFetch(`/api/sessions/${session_id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  endSession: (session_id: string) =>
    apiFetch(`/api/sessions/${session_id}/end`, { method: 'POST' }),

  deleteSession: (session_id: string) =>
    apiFetch(`/api/sessions/${session_id}`, { method: 'DELETE' }),

  getFeedback: (session_id: string) =>
    apiFetch(`/api/sessions/${session_id}/feedback`),

  generateFeedback: (session_id: string) =>
    apiFetch(`/api/sessions/${session_id}/feedback`, { method: 'POST' }),

  createCustomSituation: (params: { description: string; partner_type: string; difficulty: import('./types').Difficulty }) =>
    apiFetch('/api/situations/custom', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
}
