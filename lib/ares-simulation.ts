import type { MissionState } from '@/lib/mission'

export type AresObjective = 'lifeSupportInspected' | 'oxygenChecked' | 'powerLocated' | 'powerRepaired' | 'powerRestored' | 'briefingComplete'
export type AresBuildingKey = 'habitat' | 'solarFarm' | 'oxygenGenerator' | 'storage' | 'greenhouse'
export type SurfaceExploration = {
  position: { x: number; z: number }
  facing: number
  landerExited: boolean
  landingSiteExplored: boolean
  habitatApproached: boolean
  oxygenGeneratorInspected: boolean
  resourceSampleCollected: boolean
  returnedToHabitat: boolean
  missionComplete: boolean
}
export type AresState = {
  survival: { oxygen: number; health: number; hunger: number; hydration: number; energy: number; suitIntegrity: number }
  objectives: Record<AresObjective, boolean>
  zone: 'habitat' | 'surface'
  position: { x: number; y: number }
  surface: SurfaceExploration
  inventory: { water: number; minerals: number; alloys: number }
  buildings: Record<AresBuildingKey, 'operational' | 'damaged' | 'offline'>
}

export function createAresState(): AresState {
  return {
    survival: { oxygen: 100, health: 100, hunger: 18, hydration: 16, energy: 88, suitIntegrity: 100 },
    objectives: { lifeSupportInspected: false, oxygenChecked: false, powerLocated: false, powerRepaired: false, powerRestored: false, briefingComplete: false },
    zone: 'habitat',
    position: { x: 5, y: 7 },
    surface: { position: { x: 0, z: 0 }, facing: 0, landerExited: false, landingSiteExplored: false, habitatApproached: false, oxygenGeneratorInspected: false, resourceSampleCollected: false, returnedToHabitat: false, missionComplete: false },
    inventory: { water: 68, minerals: 4, alloys: 2 },
    buildings: { habitat: 'operational', solarFarm: 'damaged', oxygenGenerator: 'operational', storage: 'operational', greenhouse: 'offline' },
  }
}

export function migrateMissionState(mission: MissionState): MissionState {
  const current = mission as MissionState & { ares?: Partial<AresState> }
  if (!current.ares) return { ...mission, ares: createAresState() }
  const defaults = createAresState()
  return {
    ...mission,
    ares: {
      ...defaults,
      ...current.ares,
      survival: { ...defaults.survival, ...current.ares.survival },
      objectives: { ...defaults.objectives, ...current.ares.objectives },
      position: { ...defaults.position, ...current.ares.position },
      surface: { ...defaults.surface, ...current.ares.surface, position: { ...defaults.surface.position, ...current.ares.surface?.position } },
      inventory: { ...defaults.inventory, ...current.ares.inventory },
      buildings: { ...defaults.buildings, ...current.ares.buildings },
    },
  }
}

export function validateAresState(value: unknown): value is AresState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const state = value as Record<string, unknown>
  const validNumbers = (record: unknown, keys: string[], max: number) => {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return false
    return keys.every((key) => typeof (record as Record<string, unknown>)[key] === 'number' && Number.isFinite((record as Record<string, number>)[key]) && (record as Record<string, number>)[key] >= 0 && (record as Record<string, number>)[key] <= max)
  }
  const validSignedNumbers = (record: unknown, keys: string[], maxMagnitude: number) => {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return false
    return keys.every((key) => typeof (record as Record<string, unknown>)[key] === 'number' && Number.isFinite((record as Record<string, number>)[key]) && Math.abs((record as Record<string, number>)[key]) <= maxMagnitude)
  }
  const survivalKeys = ['oxygen', 'health', 'hunger', 'hydration', 'energy', 'suitIntegrity']
  const objectiveKeys: AresObjective[] = ['lifeSupportInspected', 'oxygenChecked', 'powerLocated', 'powerRepaired', 'powerRestored', 'briefingComplete']
  const buildingKeys: AresBuildingKey[] = ['habitat', 'solarFarm', 'oxygenGenerator', 'storage', 'greenhouse']
  if (!validNumbers(state.survival, survivalKeys, 100) || !validNumbers(state.inventory, ['water', 'minerals', 'alloys'], 10000)) return false
  if (!state.objectives || typeof state.objectives !== 'object' || !objectiveKeys.every((key) => typeof (state.objectives as Record<string, unknown>)[key] === 'boolean')) return false
  if (state.zone !== 'habitat' && state.zone !== 'surface') return false
  if (!state.position || typeof state.position !== 'object' || !validNumbers(state.position, ['x', 'y'], 10)) return false
  if (!state.surface || typeof state.surface !== 'object') return false
  const surface = state.surface as Record<string, unknown>
  if (!surface.position || !validSignedNumbers(surface.position, ['x', 'z'], 50) || !isFiniteNumber(surface.facing)) return false
  if (['landerExited', 'landingSiteExplored', 'habitatApproached', 'oxygenGeneratorInspected', 'resourceSampleCollected', 'returnedToHabitat', 'missionComplete'].some((key) => typeof surface[key] !== 'boolean')) return false
  if (!state.buildings || typeof state.buildings !== 'object' || !buildingKeys.every((key) => ['operational', 'damaged', 'offline'].includes(String((state.buildings as Record<string, unknown>)[key])))) return false
  return Number.isInteger((state.position as Record<string, number>).x) && Number.isInteger((state.position as Record<string, number>).y)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1000
}
