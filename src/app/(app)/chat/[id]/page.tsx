import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import ChatReplay from '@/components/chat/chat-replay'
import type { Message, MessageFeedbackCard, Situation } from '@/lib/types'
import { sanitizeMessageFeedbackBlocks } from '@/lib/ai/message-feedback-blocks'
import { assessChatSessionHealth } from '@/lib/chat/session-health'

interface ChatPageProps {
  params: Promise<{ id: string }>
}

export default async function ChatPage({ params }: ChatPageProps) {
  const { id } = await params
  const { user, supabase } = await requireUser()

  const { data: session } = await supabase
    .from('sessions')
    .select('*')
    .eq('id', id)
    .eq('user_id', user.id)
    .single()

  if (!session) notFound()

  const [{ data: messages }, { data: situation }, { data: messageFeedbackLogs }] = await Promise.all([
    supabase
      .from('messages')
      .select('id, sender, content, created_at')
      .eq('session_id', id)
      .order('created_at'),
    supabase
      .from('situations')
      .select('*')
      .eq('id', session.situation_id)
      .single(),
    supabase
      .from('coach_logs')
      .select('message_id, severity, issue, blocks')
      .eq('session_id', id),
  ])

  // Map message_id to message feedback so each user message gets its card when replaying.
  const feedbackByMsgId: Record<string, MessageFeedbackCard> = {}
  for (const log of messageFeedbackLogs || []) {
    feedbackByMsgId[log.message_id] = {
      severity: log.severity,
      issue: log.issue,
      blocks: sanitizeMessageFeedbackBlocks(log.blocks),
    }
  }

  const messagesWithFeedback: Message[] = (messages || []).map(m => ({
    ...m,
    coach_card: feedbackByMsgId[m.id] ?? null,
  }))
  const health = assessChatSessionHealth({
    messages: messagesWithFeedback,
  })

  return (
    <ChatReplay
      sessionId={id}
      initialMessages={messagesWithFeedback}
      persona={situation?.persona_data || {}}
      situation={situation as Situation}
      sessionStatus={session.status}
      initialHealth={health}
    />
  )
}
