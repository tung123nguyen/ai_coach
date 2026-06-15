import type { createServiceClient } from '@/lib/supabase/service'

type ServiceClient = ReturnType<typeof createServiceClient>

export async function tryUpdateSessionJudgeResult(
  sb: ServiceClient,
  sessionId: string,
  judgeResult: unknown,
): Promise<void> {
  const { error } = await sb
    .from('sessions')
    .update({ judge_result: judgeResult })
    .eq('id', sessionId)

  if (!error) return
  if (error.code === 'PGRST204') return
  throw error
}

