import { requireUser } from '@/lib/auth'
import ChatLandingClient from '@/components/chat/chat-landing-client'

export default async function ChatLandingPage() {
  await requireUser()
  return <ChatLandingClient />
}
