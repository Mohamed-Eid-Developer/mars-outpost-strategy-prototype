export type ResourceKey = 'power' | 'food' | 'lifeSupport' | 'shielding'
export type ResourceSet = Record<ResourceKey, number>
export type EventKind = 'Solar Storm' | 'Equipment Failure'
export type MissionStatus = 'active' | 'completed' | 'failed'
export type MissionEvent = { day: number; title: string; detail: string; kind: 'action' | 'event' | 'day' | 'level'; outcome?: string }
export type Point = { day: number } & ResourceSet & { powerUsed: number; powerSaved: number }
export type MissionRun = { id: string; startedAt: string; endedAt: string; day: number; crew: number; status: 'COMPLETED' | 'FAILED' | 'ACTIVE'; reason?: string; resources: ResourceSet; points: Point[]; events: MissionEvent[]; powerUsed: number; powerSaved: number; emergencies: number; xp: number }
import { createAresState, type AresState } from '@/lib/ares-simulation'

export type MissionState = { id: string; startedAt: string; day: number; crew: number; resources: ResourceSet; points: Point[]; events: MissionEvent[]; status: MissionStatus; failureReason?: string; powerSaving: boolean; powerUsed: number; powerSaved: number; emergencies: number; xp: number; unlockedLevel: number; achievements: string[]; pendingEvent: EventKind | null; paused: boolean; ares: AresState }

export const INITIAL_RESOURCES: ResourceSet = { power: 100, food: 80, lifeSupport: 70, shielding: 50 }
export const LEVELS = [
  { name: 'Landing & Establishment', objective: 'Secure the habitat and stabilize the landing zone.', start: 1, end: 5, tag: 'TOUCHDOWN' },
  { name: 'Resource Management', objective: 'Balance finite supplies against the needs of six.', start: 6, end: 10, tag: 'SUSTAINMENT' },
  { name: 'System Optimization', objective: 'Keep critical infrastructure operating efficiently.', start: 11, end: 15, tag: 'EFFICIENCY' },
  { name: 'Environmental Threats', objective: 'Adapt the outpost to Mars’ volatile conditions.', start: 16, end: 20, tag: 'EXPOSURE' },
  { name: 'Critical Survival', objective: 'Protect the crew as reserves enter the red.', start: 21, end: 25, tag: 'RESILIENCE' },
  { name: 'Final Survival Challenge', objective: 'Hold the line until the return window opens.', start: 26, end: 30, tag: 'RETURN WINDOW' },
]
export const HISTORICAL_RUNS: MissionRun[] = [
  { id: 'MO-2041-008', startedAt: '2041-04-12', endedAt: '2041-05-11', day: 30, crew: 6, status: 'COMPLETED', resources: { power: 28, food: 20, lifeSupport: 19, shielding: 71 }, points: Array.from({ length: 31 }, (_, day) => ({ day, power: Math.round(100 - day * 2.4), food: Math.max(0, Math.round(80 - day * 2)), lifeSupport: Math.max(0, Math.round(70 - day * 1.7)), shielding: Math.min(100, Math.round(50 + day * 0.7)), powerUsed: day * 3.4, powerSaved: day * 0.3 })), events: [{ day: 9, title: 'Solar Storm', detail: 'Emergency shielding deployed.', kind: 'event', outcome: 'Sheltered crew' }, { day: 21, title: 'Equipment Failure', detail: 'Backup system stabilized the scrubbers.', kind: 'event', outcome: 'Backup activated' }], powerUsed: 112, powerSaved: 9, emergencies: 2, xp: 860 },
  { id: 'MO-2041-006', startedAt: '2041-03-02', endedAt: '2041-03-22', day: 20, crew: 6, status: 'FAILED', reason: 'Food reserves depleted', resources: { power: 42, food: 0, lifeSupport: 24, shielding: 35 }, points: Array.from({ length: 21 }, (_, day) => ({ day, power: Math.round(100 - day * 2.8), food: Math.max(0, Math.round(80 - day * 4)), lifeSupport: Math.max(0, Math.round(70 - day * 2.3)), shielding: Math.max(0, Math.round(50 - day * 0.75)), powerUsed: day * 3.5, powerSaved: day * 0.1 })), events: [{ day: 12, title: 'Equipment Failure', detail: 'Repair delayed to conserve power.', kind: 'event', outcome: 'Repair delayed' }], powerUsed: 70, powerSaved: 2, emergencies: 1, xp: 440 },
  { id: 'MO-2041-004', startedAt: '2041-01-16', endedAt: '2041-02-02', day: 17, crew: 6, status: 'FAILED', reason: 'Life support failed', resources: { power: 16, food: 18, lifeSupport: 0, shielding: 68 }, points: Array.from({ length: 18 }, (_, day) => ({ day, power: Math.round(100 - day * 4.8), food: Math.max(0, Math.round(80 - day * 3.6)), lifeSupport: Math.max(0, Math.round(70 - day * 4.1)), shielding: Math.min(100, Math.round(50 + day)), powerUsed: day * 4.3, powerSaved: 0 })), events: [{ day: 7, title: 'Solar Storm', detail: 'Radiation event impacted the life-support module.', kind: 'event', outcome: 'Did nothing' }, { day: 14, title: 'Equipment Failure', detail: 'Backup system engaged.', kind: 'event', outcome: 'Backup activated' }], powerUsed: 73, powerSaved: 0, emergencies: 2, xp: 320 },
]

const today = () => new Date().toISOString().slice(0, 10)
export function createMission(): MissionState {
  const resources: ResourceSet = { ...INITIAL_RESOURCES, power: 68, food: 80, lifeSupport: 72, shielding: 50 }
  return { id: `ARES-2041-${Math.random().toString(36).slice(2, 6).toUpperCase()}`, startedAt: today(), day: 1, crew: 1, resources, points: [{ day: 1, ...resources, powerUsed: 0, powerSaved: 0 }], events: [], status: 'active', powerSaving: false, powerUsed: 0, powerSaved: 0, emergencies: 0, xp: 0, unlockedLevel: 1, achievements: [], pendingEvent: null, paused: false, ares: createAresState() }
}
export function currentLevel(day: number) { return Math.min(5, Math.floor(Math.max(1, day - 1) / 5)) }
export function capped(resources: ResourceSet): ResourceSet { return { power: Math.min(100, Math.max(0, resources.power)), food: Math.min(100, Math.max(0, resources.food)), lifeSupport: Math.min(100, Math.max(0, resources.lifeSupport)), shielding: Math.min(100, Math.max(0, resources.shielding)) } }
export function failReason(r: ResourceSet) { if (r.power <= 0) return 'Power reserves exhausted'; if (r.food <= 0) return 'Food reserves depleted'; if (r.lifeSupport <= 0) return 'Life support failed'; return undefined }
export function snapshot(state: MissionState): Point { return { day: state.day, ...state.resources, powerUsed: state.powerUsed, powerSaved: state.powerSaved } }
export function historicalToState(run: MissionRun): MissionState { return { ...createMission(), id: run.id, startedAt: run.startedAt, day: run.day, crew: run.crew, resources: run.resources, points: run.points, events: run.events, status: run.status === 'COMPLETED' ? 'completed' : 'failed', failureReason: run.reason, powerUsed: run.powerUsed, powerSaved: run.powerSaved, emergencies: run.emergencies, xp: run.xp } }
