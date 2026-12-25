import { eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { missionSaves } from '@/lib/db/schema'
import type { MissionState, Point, ResourceSet } from '@/lib/mission'

import { validateAresState } from '@/lib/ares-simulation'

const screens = new Set(['menu', 'briefing', 'game', 'exploration', 'colony', 'dashboard', 'campaign', 'history', 'settings', 'ending'])
const resourceKeys = ['power', 'food', 'lifeSupport', 'shielding'] as const
const eventKinds = new Set(['action', 'event', 'day', 'level'])
const saveFields = new Set(['mission', 'screen', 'audio', 'difficulty'])
const difficultyOptions = new Set(['Standard', 'Survival', 'Explorer'])

type SavePayload = { mission: MissionState | null; screen: string; audio: boolean; difficulty: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown, min = 0, max = 1_000_000): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function isResources(value: unknown): value is ResourceSet {
  return isRecord(value) && resourceKeys.every((key) => isFiniteNumber(value[key], 0, 100))
}

function isPoint(value: unknown): value is Point {
  return isRecord(value) && Number.isInteger(value.day) && isFiniteNumber(value.day, 1, 30) &&
    resourceKeys.every((key) => isFiniteNumber(value[key], 0, 100)) &&
    isFiniteNumber(value.powerUsed) && isFiniteNumber(value.powerSaved)
}

function isMission(value: unknown): value is MissionState {
  if (!isRecord(value)) return false
  const events = value.events
  const achievements = value.achievements
  if (value.ares !== undefined && !validateAresState(value.ares)) return false
  return typeof value.id === 'string' && value.id.length <= 64 &&
    typeof value.startedAt === 'string' && value.startedAt.length <= 32 &&
    Number.isInteger(value.day) && isFiniteNumber(value.day, 1, 30) &&
    Number.isInteger(value.crew) && isFiniteNumber(value.crew, 1, 20) &&
    isResources(value.resources) && Array.isArray(value.points) && value.points.length <= 31 && value.points.every(isPoint) &&
    Array.isArray(events) && events.length <= 1000 && events.every((event) => isRecord(event) &&
      Number.isInteger(event.day) && isFiniteNumber(event.day, 1, 30) &&
      typeof event.title === 'string' && event.title.length <= 120 &&
      typeof event.detail === 'string' && event.detail.length <= 600 &&
      typeof event.kind === 'string' && eventKinds.has(event.kind) &&
      (event.outcome === undefined || (typeof event.outcome === 'string' && event.outcome.length <= 160))) &&
    ['active', 'completed', 'failed'].includes(String(value.status)) &&
    (value.failureReason === undefined || (typeof value.failureReason === 'string' && value.failureReason.length <= 200)) &&
    typeof value.powerSaving === 'boolean' && isFiniteNumber(value.powerUsed) && isFiniteNumber(value.powerSaved) &&
    isFiniteNumber(value.emergencies, 0, 1000) && isFiniteNumber(value.xp) &&
    Number.isInteger(value.unlockedLevel) && isFiniteNumber(value.unlockedLevel, 1, 6) &&
    Array.isArray(achievements) && achievements.length <= 100 && achievements.every((item) => typeof item === 'string' && item.length <= 80) &&
    (value.pendingEvent === null || value.pendingEvent === 'Solar Storm' || value.pendingEvent === 'Equipment Failure') &&
    typeof value.paused === 'boolean'
}

function parseSave(value: unknown): SavePayload | null {
  if (!isRecord(value) || Object.keys(value).some((key) => !saveFields.has(key))) return null
  if (!(value.mission === null || isMission(value.mission))) return null
  if (typeof value.screen !== 'string' || !screens.has(value.screen)) return null
  if (typeof value.audio !== 'boolean') return null
  if (typeof value.difficulty !== 'string' || !difficultyOptions.has(value.difficulty)) return null
  return { mission: value.mission, screen: value.screen, audio: value.audio, difficulty: value.difficulty }
}

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() })
  return session?.user.id ?? null
}

export async function GET() {
  const userId = await getUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const [save] = await db.select({ payload: missionSaves.payload }).from(missionSaves).where(eq(missionSaves.userId, userId)).limit(1)
  return NextResponse.json({ payload: save?.payload ?? null })
}

export async function PUT(request: Request) {
  const userId = await getUserId()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const raw = await request.text()
  if (new TextEncoder().encode(raw).byteLength > 1_000_000) {
    return NextResponse.json({ error: 'Save is too large' }, { status: 413 })
  }

  let parsedBody: unknown
  try {
    parsedBody = JSON.parse(raw)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const payload = isRecord(parsedBody) ? parseSave(parsedBody.payload) : null
  if (!payload) return NextResponse.json({ error: 'Invalid save data' }, { status: 400 })

  await db.insert(missionSaves).values({ userId, payload }).onConflictDoUpdate({
    target: missionSaves.userId,
    set: { payload, updatedAt: new Date() },
  })
  return NextResponse.json({ ok: true })
}
