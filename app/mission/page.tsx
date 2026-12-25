import MissionOutpost from '@/components/mission-outpost'

export default async function MissionPage({ searchParams }: { searchParams: Promise<{ continue?: string; new?: string }> }) {
  const params = await searchParams
  return <MissionOutpost resumeMission={params.continue === '1'} newMission={params.new === '1'} />
}
