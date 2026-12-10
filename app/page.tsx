import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import LandingPage from '@/components/landing-page'
import MissionOutpost from '@/components/mission-outpost'
import { auth } from '@/lib/auth'

export default async function Page() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return <LandingPage />
  return <MissionOutpost />
}
