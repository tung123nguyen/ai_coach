import { requireUser } from '@/lib/auth'
import SituationClient from '@/components/situation/situation-client'

export default async function SituationPage() {
  await requireUser()
  return <SituationClient />
}