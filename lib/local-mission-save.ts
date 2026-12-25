import { migrateMissionState, validateAresState } from '@/lib/ares-simulation'
import type { MissionState } from '@/lib/mission'

export const LOCAL_MISSION_SAVE_KEY = 'ares-single-player-save-v1'

export type GameScreen = 'menu' | 'briefing' | 'game' | 'exploration' | 'colony' | 'dashboard' | 'campaign' | 'history' | 'settings' | 'ending'
export type LocalMissionSave = { mission: MissionState | null; screen: GameScreen; audio: boolean; difficulty: string }

const screens = new Set<GameScreen>(['menu', 'briefing', 'game', 'exploration', 'colony', 'dashboard', 'campaign', 'history', 'settings', 'ending'])
const difficulties = new Set(['Standard', 'Survival', 'Explorer'])
const resourceKeys = ['power', 'food', 'lifeSupport', 'shielding'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function isMission(value: unknown): value is MissionState {
  if (!isRecord(value) || typeof value.id !== 'string' || value.id.length > 64) return false
  if (typeof value.startedAt !== 'string' || value.startedAt.length > 32) return false
  if (!Number.isInteger(value.day) || !isFiniteInRange(value.day, 1, 30)) return false
  if (!Number.isInteger(value.crew) || !isFiniteInRange(value.crew, 1, 20)) return false
  const resources = value.resources
  if (!isRecord(resources) || !resourceKeys.every((key) => isFiniteInRange(resources[key], 0, 100))) return false
  if (!Array.isArray(value.points) || value.points.length > 31 || !value.points.every((point) => {
    if (!isRecord(point) || !Number.isInteger(point.day) || !isFiniteInRange(point.day, 1, 30)) return false
    return resourceKeys.every((key) => isFiniteInRange(point[key], 0, 100)) &&
      isFiniteInRange(point.powerUsed, 0, 1_000_000) && isFiniteInRange(point.powerSaved, 0, 1_000_000)
  })) return false
  if (!Array.isArray(value.events) || value.events.length > 1000 || !value.events.every((event) => {
    if (!isRecord(event) || !Number.isInteger(event.day) || !isFiniteInRange(event.day, 1, 30)) return false
    return typeof event.title === 'string' && event.title.length <= 120 &&
      typeof event.detail === 'string' && event.detail.length <= 600 &&
      ['action', 'event', 'day', 'level'].includes(String(event.kind)) &&
      (event.outcome === undefined || (typeof event.outcome === 'string' && event.outcome.length <= 160))
  })) return false
  if (!['active', 'completed', 'failed'].includes(String(value.status))) return false
  if (value.failureReason !== undefined && (typeof value.failureReason !== 'string' || value.failureReason.length > 200)) return false
  if (typeof value.powerSaving !== 'boolean' || typeof value.paused !== 'boolean') return false
  if (!isFiniteInRange(value.powerUsed, 0, 1_000_000) || !isFiniteInRange(value.powerSaved, 0, 1_000_000)) return false
  if (!isFiniteInRange(value.emergencies, 0, 1000) || !isFiniteInRange(value.xp, 0, 1_000_000)) return false
  if (!Number.isInteger(value.unlockedLevel) || !isFiniteInRange(value.unlockedLevel, 1, 6)) return false
  if (!Array.isArray(value.achievements) || value.achievements.length > 100 || !value.achievements.every((item) => typeof item === 'string' && item.length <= 80)) return false
  if (value.pendingEvent !== null && value.pendingEvent !== 'Solar Storm' && value.pendingEvent !== 'Equipment Failure') return false
  const migrated = migrateMissionState(value as unknown as MissionState)
  return validateAresState(migrated.ares)
}

export function parseLocalMissionSave(value: unknown): LocalMissionSave | null {
  if (!isRecord(value)) return null
  if (!(value.mission === null || isMission(value.mission))) return null
  if (typeof value.screen !== 'string' || !screens.has(value.screen as GameScreen)) return null
  if (typeof value.audio !== 'boolean' || typeof value.difficulty !== 'string' || !difficulties.has(value.difficulty)) return null
  return {
    mission: value.mission ? migrateMissionState(value.mission) : null,
    screen: value.screen as GameScreen,
    audio: value.audio,
    difficulty: value.difficulty,
  }
}

export function readLocalMissionSave(): LocalMissionSave | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_MISSION_SAVE_KEY)
    if (!raw || raw.length > 1_000_000) return null
    return parseLocalMissionSave(JSON.parse(raw))
  } catch {
    return null
  }
}

export function writeLocalMissionSave(save: LocalMissionSave): boolean {
  try {
    window.localStorage.setItem(LOCAL_MISSION_SAVE_KEY, JSON.stringify(save))
    return true
  } catch {
    return false
  }
}

export function clearLocalMissionSave(): void {
  try {
    window.localStorage.removeItem(LOCAL_MISSION_SAVE_KEY)
  } catch {
    // Storage may be unavailable in private browsing or restricted contexts.
  }
}
