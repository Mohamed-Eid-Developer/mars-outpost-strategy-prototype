'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import useSWRMutation from 'swr/mutation'
import { useRouter } from 'next/navigation'
import { Activity, AlertTriangle, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, BarChart3, BatteryCharging, Check, ChevronRight, CircleHelp, Clock3, Cpu, Crosshair, Database, Flame, Gauge, Globe2, HardDrive, History, House, Leaf, LockKeyhole, Menu, Pause, Play, Radio, RotateCcw, Shield, ShieldAlert, Signal, Sparkles, Sun, Target, Trophy, Utensils, Wind, X, Zap } from 'lucide-react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Bar, BarChart } from 'recharts'
import { authClient } from '@/lib/auth-client'
import { capped, createMission, currentLevel, failReason, HISTORICAL_RUNS, INITIAL_RESOURCES, LEVELS, snapshot, type EventKind, type MissionEvent, type MissionRun, type MissionState, type Point, type ResourceKey, type ResourceSet } from '@/lib/mission'
import { migrateMissionState } from '@/lib/ares-simulation'
import { AresBriefing, AresColony, AresFirstPlayable } from '@/components/ares-first-playable'

type Screen = 'menu' | 'briefing' | 'game' | 'exploration' | 'colony' | 'dashboard' | 'campaign' | 'history' | 'settings' | 'ending'
type Notice = { title: string; text: string; tone?: 'warn' | 'good' }
type SavePayload = { mission: MissionState | null; screen: Screen; audio: boolean; difficulty: string }
type SaveResponse = { payload: SavePayload | null }

async function fetchSave(url: string): Promise<SaveResponse> {
  const response = await fetch(url, { cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load your cloud save.')
  return response.json()
}

async function persistSave(url: string, { arg }: { arg: SavePayload }) {
  const response = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload: arg }),
  })
  if (!response.ok) throw new Error('Could not sync your latest changes.')
  return response.json() as Promise<{ ok: boolean }>
}

const resourceMeta: Record<ResourceKey, { label: string; unit: string; Icon: typeof Zap }> = {
  power: { label: 'Power', unit: 'kWh', Icon: Zap }, food: { label: 'Food', unit: 'kg', Icon: Utensils }, lifeSupport: { label: 'Life support', unit: 'O₂', Icon: Wind }, shielding: { label: 'Shielding', unit: 'Sv', Icon: Shield },
}
const actionMeta = [
  { key: 'shielding' as const, name: 'Improve shielding', detail: 'Reinforce the habitat against radiation.', cost: '−10 power', gain: '+10 shield', Icon: Shield, power: 10, resource: 'shielding' as const, amount: 10 },
  { key: 'lifeSupport' as const, name: 'Improve life support', detail: 'Tune the scrubber and replenish oxygen.', cost: '−10 power', gain: '+10 O₂', Icon: Wind, power: 10, resource: 'lifeSupport' as const, amount: 10 },
  { key: 'food' as const, name: 'Produce food', detail: 'Run the greenhouse growth cycle.', cost: '−10 power', gain: '+20 food', Icon: Leaf, power: 10, resource: 'food' as const, amount: 20 },
]
const fmt = (n: number) => Math.round(n).toString().padStart(2, '0')

export default function MissionOutpost() {
  const router = useRouter()
  const [mission, setMission] = useState<MissionState | null>(null)
  const [screen, setScreen] = useState<Screen>('menu')
  const [ready, setReady] = useState(false)
  const [saveReady, setSaveReady] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [analyticsRun, setAnalyticsRun] = useState<MissionRun | null>(null)
  const [audio, setAudio] = useState(false)
  const [difficulty, setDifficulty] = useState('Standard')
  const [mobileNav, setMobileNav] = useState(false)
  const hydrated = useRef(false)
  const { data: cloudSave, error: loadError, isLoading: loadingSave } = useSWR<SaveResponse>('/api/mission-save', fetchSave, { revalidateOnFocus: false })
  const { trigger: persist, error: persistError, isMutating } = useSWRMutation<{ ok: boolean }, Error, string, SavePayload>('/api/mission-save', persistSave)

  useEffect(() => {
    if (hydrated.current || (loadingSave && !loadError)) return
    hydrated.current = true
    if (cloudSave?.payload) {
      setMission(cloudSave.payload.mission ? migrateMissionState(cloudSave.payload.mission) : null)
      setScreen(cloudSave.payload.screen)
      setAudio(cloudSave.payload.audio)
      setDifficulty(cloudSave.payload.difficulty)
      setSaveReady(true)
    } else if (!loadError) {
      setSaveReady(true)
    }
    setReady(true)
  }, [cloudSave, loadError, loadingSave])
  const flash = (title: string, text: string, tone: Notice['tone'] = 'good') => {
    setNotice({ title, text, tone })
    window.setTimeout(() => setNotice((current) => current?.title === title ? null : current), 3000)
  }
  const savePayload = useMemo(() => ({ mission, screen, audio, difficulty }), [mission, screen, audio, difficulty])
  useEffect(() => {
    if (!saveReady) return
    const timeout = window.setTimeout(() => { void persist(savePayload).catch(() => undefined) }, 450)
    return () => window.clearTimeout(timeout)
  }, [persist, savePayload, saveReady])
  useEffect(() => {
    if (loadError) flash('Cloud save unavailable', 'Your account save could not be loaded. Changes will not be stored until the connection returns.', 'warn')
    else if (persistError) flash('Cloud sync interrupted', 'Your latest changes could not be saved. Check the connection and retry.', 'warn')
  }, [loadError, persistError])
  const handleSignOut = async () => {
    const result = await authClient.signOut()
    if (result.error) {
      flash('Sign out failed', 'The session could not be closed. Please retry.', 'warn')
      return
    }
    router.replace('/sign-in')
    router.refresh()
  }
  const begin = useCallback((goToBriefing = false) => { setMission(createMission()); setAnalyticsRun(null); setScreen(goToBriefing ? 'briefing' : 'exploration') }, [])
  const updateMission = useCallback((mutate: (current: MissionState) => MissionState) => setMission((current) => current ? mutate(current) : current), [])
  const markEnded = (state: MissionState): MissionState => {
    const reason = failReason(state.resources)
    if (reason) return { ...state, status: 'failed', failureReason: reason, paused: false, pendingEvent: null }
    if (state.day >= 30) return { ...state, status: 'completed', paused: false, pendingEvent: null, xp: state.xp + 200, achievements: Array.from(new Set([...state.achievements, 'red-planet'])) }
    return state
  }
  const performAction = (action: typeof actionMeta[number]) => {
    if (!mission || mission.status !== 'active') return
    if (mission.resources.power < action.power) { flash('Insufficient power', 'This system action requires 10 power.', 'warn'); return }
    updateMission((current) => {
      const resources = capped({ ...current.resources, power: current.resources.power - action.power, [action.resource]: current.resources[action.resource] + action.amount })
      const event: MissionEvent = { day: current.day, title: action.name, detail: `${action.cost} · ${action.gain}`, kind: 'action' }
      const next = { ...current, resources, powerUsed: current.powerUsed + action.power, xp: current.xp + 20, events: [event, ...current.events], points: [...current.points.slice(0, -1), { ...snapshot(current), ...resources, powerUsed: current.powerUsed + action.power }, { day: current.day, ...resources, powerUsed: current.powerUsed + action.power, powerSaved: current.powerSaved }] }
      return markEnded(next)
    })
    flash('System action complete', `${action.name} · +20 commander XP`)
  }
  const toggleSaving = () => {
    if (!mission || mission.status !== 'active') return
    updateMission((current) => ({ ...current, powerSaving: !current.powerSaving, events: [{ day: current.day, title: current.powerSaving ? 'Power saving disengaged' : 'Power saving engaged', detail: current.powerSaving ? 'Normal daily draw restored.' : 'Daily power draw reduced by 2 kWh.', kind: 'action' }, ...current.events], xp: current.xp + 5 }))
    flash('Power protocol updated', mission.powerSaving ? 'Standard energy draw restored.' : 'Save 2 kWh on the next day cycle.')
  }
  const advanceDay = () => {
    if (!mission || mission.status !== 'active' || mission.paused) return
    let eventTriggered = false
    updateMission((current) => {
      const powerDraw = current.powerSaving ? 2 : 3
      const resources = capped({ ...current.resources, power: current.resources.power - powerDraw, food: current.resources.food - 4, lifeSupport: current.resources.lifeSupport - 3 })
      const day = Math.min(30, current.day + 1)
      const powerSaved = current.powerSaved + (current.powerSaving ? 2 : 0)
      const events: MissionEvent[] = [{ day, title: `Day ${day} survived`, detail: `Crew consumption logged · −${powerDraw} power, −4 food, −3 life support`, kind: 'day' }, ...current.events]
      const next: MissionState = { ...current, day, resources, powerSaving: false, powerUsed: current.powerUsed + powerDraw, powerSaved, xp: current.xp + 30, events, points: [...current.points, { day, ...resources, powerUsed: current.powerUsed + powerDraw, powerSaved }] }
      if ([5, 10, 15, 20, 25].includes(day)) {
        const level = day / 5 + 1
        next.unlockedLevel = Math.max(next.unlockedLevel, level)
        next.xp += 100
        next.events = [{ day, title: `Stage ${level - 1} secured`, detail: 'Campaign checkpoint reached · +100 XP', kind: 'level' }, ...next.events]
        next.achievements = Array.from(new Set([...next.achievements, `stage-${level - 1}`]))
      }
      const ended = markEnded(next)
      if (ended.status === 'active' && Math.random() < 0.14) {
        ended.pendingEvent = Math.random() < 0.5 ? 'Solar Storm' : 'Equipment Failure'
        eventTriggered = true
      }
      return ended
    })
    if (eventTriggered) flash('Emergency signal detected', 'A new threat is approaching the outpost.', 'warn')
    else flash('Day cycle complete', 'Resource consumption applied. +30 commander XP.')
  }
  const triggerEvent = (kind: EventKind) => {
    if (!mission || mission.status !== 'active') return
    updateMission((current) => ({ ...current, pendingEvent: kind, paused: false }))
  }
  const respondEvent = (choice: string) => {
    if (!mission?.pendingEvent) return
    const kind = mission.pendingEvent
    const cost = kind === 'Solar Storm' ? (choice === 'Activate emergency shielding' ? 10 : 0) : choice === 'Repair immediately' ? 15 : choice === 'Activate backup system' ? 5 : 0
    if (mission.resources.power < cost) { flash('Insufficient power', `This response requires ${cost} power.`, 'warn'); return }
    updateMission((current) => {
      let lifeDamage = 0
      let powerSaved = current.powerSaved
      if (kind === 'Solar Storm') {
        if (choice === 'Shut down non-essential systems') { lifeDamage = Math.max(0, 15 - current.resources.shielding * 0.2); powerSaved += 5 }
        else lifeDamage = Math.max(0, 20 - current.resources.shielding * 0.2)
      } else if (choice === 'Activate backup system') lifeDamage = 3
      else if (choice === 'Delay repair') lifeDamage = 8
      const resources = capped({ ...current.resources, power: current.resources.power - cost, lifeSupport: current.resources.lifeSupport - lifeDamage })
      const event: MissionEvent = { day: current.day, title: kind, detail: `${choice}${lifeDamage ? ` · −${Math.round(lifeDamage)} life support` : ''}${powerSaved > current.powerSaved ? ' · +5 power saved' : ''}`, kind: 'event', outcome: choice }
      const used = current.powerUsed + cost
      const next = { ...current, resources, powerUsed: used, powerSaved, pendingEvent: null, emergencies: current.emergencies + 1, xp: current.xp + (choice.toLowerCase().includes('repair') || choice.toLowerCase().includes('shield') ? 50 : 25), events: [event, ...current.events], points: [...current.points.slice(0, -1), { day: current.day, ...resources, powerUsed: used, powerSaved }] }
      return markEnded(next)
    })
    flash('Response logged', `${choice} · emergency added to mission log.`)
  }
  const navigate = (next: Screen) => { setScreen(next); setMobileNav(false); if (next === 'game') setAnalyticsRun(null) }
  const currentRun = mission ? missionToRun(mission) : null
  const dataRun = analyticsRun ?? currentRun ?? HISTORICAL_RUNS[0]
  const hasSave = mission?.status === 'active'
  if (!ready) return <div className="boot-screen"><div className="boot-mark"><Crosshair size={22}/></div><span>ESTABLISHING UPLINK</span></div>

  return <div className="game-shell">
    {screen !== 'menu' && <SideNav screen={screen} navigate={navigate} mobileNav={mobileNav} close={() => setMobileNav(false)} />}
    <main className={`main-area ${screen === 'menu' ? 'main-menu' : ''}`}>
      <Header mission={mission} screen={screen} navigate={navigate} onMenu={() => setMobileNav(!mobileNav)} />
      {screen === 'menu' && <Landing hasSave={hasSave} onStart={() => begin(true)} onContinue={() => navigate(mission?.status === 'active' ? 'exploration' : 'ending')} onBriefing={() => navigate('briefing')} onStats={() => navigate('dashboard')} />}
      {screen === 'briefing' && <AresBriefing onStart={() => { if (!mission || mission.status !== 'active') begin(); navigate('exploration') }} onBack={() => navigate('menu')} />}
      {screen === 'exploration' && mission && <AresFirstPlayable mission={mission} onUpdate={updateMission} onNavigate={navigate} onPause={() => updateMission((m) => ({ ...m, paused: !m.paused }))} />}
      {screen === 'colony' && mission && <AresColony mission={mission} onUpdate={updateMission} onNavigate={navigate} />}
      {screen === 'game' && mission && <Game mission={mission} onAction={performAction} onAdvance={advanceDay} onPowerSaving={toggleSaving} onTrigger={triggerEvent} onNavigate={navigate} onPause={() => updateMission((m) => ({ ...m, paused: !m.paused }))} />}
      {(screen === 'game' || screen === 'exploration' || screen === 'colony') && !mission && <EmptyMission onStart={() => navigate('briefing')} />}
      {screen === 'dashboard' && <Dashboard mission={mission} run={dataRun} selected={analyticsRun?.id ?? 'current'} onSelect={(id) => setAnalyticsRun(id === 'current' ? null : HISTORICAL_RUNS.find((run) => run.id === id) ?? null)} />}
      {screen === 'campaign' && <Campaign mission={mission} onStart={() => mission ? navigate('game') : navigate('briefing')} />}
      {screen === 'history' && <HistoryPage runs={currentRun ? [currentRun, ...HISTORICAL_RUNS] : HISTORICAL_RUNS} onInspect={(run) => { setAnalyticsRun(run.id === mission?.id ? null : run); navigate('dashboard') }} onStart={() => navigate('briefing')} />}
      {screen === 'settings' && <Settings audio={audio} difficulty={difficulty} saveStatus={loadError ? 'RECONNECT REQUIRED' : persistError ? 'SYNC ERROR' : isMutating ? 'SYNCING' : saveReady ? 'SYNCED' : 'CONNECTING'} setAudio={setAudio} setDifficulty={setDifficulty} onBack={() => navigate('menu')} onSignOut={handleSignOut} />}
      {screen === 'ending' && mission && <Ending mission={mission} onRestart={() => begin()} onAnalyze={() => { setAnalyticsRun(null); navigate('dashboard') }} onHome={() => navigate('menu')} />}
      {notice && <div className={`toast ${notice.tone === 'warn' ? 'toast-warn' : ''}`} role="status"><span className="toast-icon">{notice.tone === 'warn' ? <AlertTriangle size={16}/> : <Check size={16}/>}</span><span><b>{notice.title}</b><small>{notice.text}</small></span><button aria-label="Dismiss notice" onClick={() => setNotice(null)}><X size={16}/></button></div>}
      {mission?.pendingEvent && <EventModal kind={mission.pendingEvent} resources={mission.resources} onRespond={respondEvent} />}
    </main>
  </div>
}

function missionToRun(m: MissionState): MissionRun { return { id: m.id, startedAt: m.startedAt, endedAt: m.startedAt, day: m.day, crew: m.crew, status: m.status === 'completed' ? 'COMPLETED' : m.status === 'failed' ? 'FAILED' : 'ACTIVE', reason: m.failureReason, resources: m.resources, points: m.points, events: m.events, powerUsed: m.powerUsed, powerSaved: m.powerSaved, emergencies: m.emergencies, xp: m.xp } }

function Header({ mission, screen, navigate, onMenu }: { mission: MissionState | null; screen: Screen; navigate: (s: Screen) => void; onMenu: () => void }) {
  const title: Record<Screen, string> = { menu: 'MISSION CONTROL', briefing: 'MISSION PREPARATION', game: 'OUTPOST MANAGEMENT', exploration: 'ASTRONAUT EXPLORATION', colony: 'COLONY CONTROL', dashboard: 'MISSION TELEMETRY', campaign: 'CAMPAIGN MAP', history: 'MISSION ARCHIVE', settings: 'SYSTEM CONFIGURATION', ending: 'MISSION DEBRIEF' }
  return <header className="topbar"><button className="mobile-menu icon-button" onClick={onMenu} aria-label="Open navigation"><Menu size={18}/></button><div className="topbar-context"><span className="eyebrow">MARS EXPEDITION / <b>{title[screen]}</b></span><span className="topbar-title">{mission && screen !== 'menu' && screen !== 'briefing' ? mission.id : 'ARES // OUTPOST 01'}</span></div><div className="topbar-right"><span className="signal-pill"><span className="signal-dot"/> LINK NOMINAL</span>{mission && <span className="top-day">SOL <b>{fmt(mission.day)}</b><span>/ 30</span></span>}<button className="icon-button top-settings" aria-label="Settings" onClick={() => navigate('settings')}><Cpu size={17}/></button></div></header>
}

function SideNav({ screen, navigate, mobileNav, close }: { screen: Screen; navigate: (s: Screen) => void; mobileNav: boolean; close: () => void }) {
  const items: { id: Screen; label: string; Icon: typeof House }[] = [{ id: 'exploration', label: 'Mission 01', Icon: Crosshair }, { id: 'colony', label: 'Colony control', Icon: House }, { id: 'game', label: 'Outpost systems', Icon: Cpu }, { id: 'campaign', label: 'Campaign', Icon: Target }, { id: 'dashboard', label: 'Telemetry', Icon: BarChart3 }, { id: 'history', label: 'Mission log', Icon: History }]
  return <><aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}><button className="brand" onClick={() => { navigate('menu'); close() }}><span className="brand-symbol"><Crosshair size={21}/></span><span className="brand-name">ARES<span>MISSION CONTROL</span></span></button><div className="side-caption">FLIGHT DECK</div><nav aria-label="Mission navigation">{items.map(({ id, label, Icon }) => <button key={id} onClick={() => { navigate(id); close() }} className={`nav-link ${screen === id ? 'nav-active' : ''}`}><Icon size={17}/><span>{label}</span>{screen === id && <span className="nav-live"/>}</button>)}</nav><div className="side-bottom"><div className="crew-mini"><div className="crew-avatars"><span>AC</span><span>ML</span><span>+4</span></div><div><b>ASTRONAUT STATUS</b><small>01 ON SURFACE · ACTIVE</small></div></div><button className="nav-link settings-link" onClick={() => { navigate('settings'); close() }}><Cpu size={17}/><span>Settings</span></button><div className="side-footer"><span>ARES PROGRAM / FLIGHT 01</span><span>2041 · ACCOUNT SYNC</span></div></div></aside>{mobileNav && <button className="nav-scrim" onClick={close} aria-label="Close navigation"/>}</>
}

function Landing({ hasSave, onStart, onContinue, onBriefing, onStats }: { hasSave: boolean; onStart: () => void; onContinue: () => void; onBriefing: () => void; onStats: () => void }) {
  return <section className="landing-view"><div className="landing-art"/><div className="landing-overlay"/><div className="landing-copy"><div className="mission-badge"><span className="badge-dot"/> CREWED MARS EXPEDITION <span>—</span> 2041</div><h1>THE RED PLANET<br/>DOESN&apos;T <em>FORGIVE.</em></h1><p>One astronaut. One failing habitat. The first night on Mars is yours to survive.</p><div className="landing-actions"><button className="btn-primary btn-large" onClick={onStart}><Play size={16} fill="currentColor"/> BEGIN NEW MISSION <ArrowRight size={16}/></button>{hasSave && <button className="btn-ghost btn-large" onClick={onContinue}><RotateCcw size={15}/> CONTINUE MISSION</button>}</div><div className="landing-secondary"><button onClick={onBriefing}><CircleHelp size={15}/> MISSION BRIEFING <ChevronRight size={14}/></button><button onClick={onStats}><BarChart3 size={15}/> ARCHIVE & ANALYTICS <ChevronRight size={14}/></button></div><div className="landing-foot"><span><Globe2 size={14}/> ELYSIUM PLANITIA · 18.4°N 77.5°E</span><span>MISSION WINDOW <b>30 SOLS</b></span></div></div><div className="landing-mark"><div className="mark-circle"><Crosshair size={22}/></div><span>ARES PROGRAM / FLIGHT 01</span></div><div className="hero-coordinates"><span>FIG 01 / LANDING ZONE</span><span>LAT 18° 24′ 14″ N<br/>LONG 77° 31′ 08″ E</span></div><div className="landing-scroll"><span/> SCROLL TO EXPLORE</div></section>
}

function Briefing({ onStart, onBack }: { onStart: () => void; onBack: () => void }) {
  return <section className="page-wrap briefing-page"><button className="back-link" onClick={onBack}><ArrowLeft size={15}/> RETURN TO TITLE</button><div className="briefing-layout"><div className="briefing-main"><div className="eyebrow orange-text">PRE-LAUNCH CHECKLIST / 01</div><h1 className="page-title">Mission <em>briefing</em></h1><p className="page-lead">Your crew is about to become the first permanent human presence on Mars. Every system is finite. Every sol counts.</p><div className="brief-image"><div className="brief-overlay"/><div className="brief-image-label"><span>LANDING SITE / ELYSIUM PLANITIA</span><b>18°24&apos; N · 77°31&apos; E</b></div></div><div className="brief-stats"><BriefFact label="MISSION DURATION" value="30" unit="SOLs"/><BriefFact label="CREW SIZE" value="06" unit="ASTRONAUTS"/><BriefFact label="MISSION CLASS" value="A-1" unit="SURVIVAL"/></div><button className="btn-primary btn-large briefing-start" onClick={onStart}><Play size={16} fill="currentColor"/> START MISSION <ArrowRight size={17}/></button></div><aside className="briefing-side"><div className="panel-heading"><Target size={15}/> MISSION PARAMETERS</div><div className="brief-objective"><span>PRIMARY OBJECTIVE</span><b>Survive 30 days on Mars</b><p>Keep the crew alive until the return window opens.</p></div><div className="brief-objective"><span>CONDITIONS</span><b>Harsh · Unforgiving · Finite</b><p>4 food and 3 life-support units consumed each sol; save power to stretch reserves.</p></div><div className="brief-objective"><span>INITIAL CARGO</span><div className="cargo-list">{Object.entries(INITIAL_RESOURCES).map(([key, value]) => { const meta = resourceMeta[key as ResourceKey]; return <div key={key}><meta.Icon size={15}/><span>{meta.label}</span><b>{value}</b></div> })}</div></div><div className="brief-warning"><ShieldAlert size={17}/><span>Power, food, or life support reaching zero ends the mission immediately.</span></div><div className="difficulty-tag"><span>MISSION PROFILE</span><b>STANDARD SURVIVAL</b></div></aside></div></section>
}
function BriefFact({ label, value, unit }: { label: string; value: string; unit: string }) { return <div className="brief-fact"><span>{label}</span><b>{value}<small>{unit}</small></b></div> }

function Game({ mission, onAction, onAdvance, onPowerSaving, onTrigger, onNavigate, onPause }: { mission: MissionState; onAction: (a: typeof actionMeta[number]) => void; onAdvance: () => void; onPowerSaving: () => void; onTrigger: (e: EventKind) => void; onNavigate: (s: Screen) => void; onPause: () => void }) {
  const level = currentLevel(mission.day)
  const levelData = LEVELS[level]
  const nextCheckpoint = Math.min(30, (Math.floor((mission.day - 1) / 5) + 1) * 5)
  const remaining = nextCheckpoint - mission.day
  return <section className="game-page page-wrap"><div className="game-heading"><div><div className="eyebrow orange-text">LIVE OPERATIONS / STAGE {String(level + 1).padStart(2, '0')}</div><h1 className="page-title">{levelData.name}</h1><p className="page-lead">{levelData.objective}</p></div><div className="mission-state"><span className="live-pulse"/> MISSION ACTIVE<button className="icon-button" onClick={onPause} aria-label={mission.paused ? 'Resume mission' : 'Pause mission'}>{mission.paused ? <Play size={16}/> : <Pause size={16}/>}</button></div></div><div className="game-grid"><div className="game-primary"><OutpostVisual resources={mission.resources} day={mission.day} /><div className="resource-grid">{(Object.keys(resourceMeta) as ResourceKey[]).map((key) => <ResourceTile key={key} resource={key} value={mission.resources[key]} change={latestChange(mission.points, key)} />)}</div><div className="panel section-actions"><div className="section-title"><div><span className="eyebrow">SYSTEMS MANAGEMENT</span><h2>Outpost actions</h2></div><span className="action-hint"><Zap size={13}/> COSTS POWER</span></div><div className="action-grid">{actionMeta.map((action) => { const affordable = mission.resources.power >= action.power; return <button key={action.key} className={`action-card ${!affordable ? 'action-disabled' : ''}`} disabled={!affordable || mission.status !== 'active'} onClick={() => onAction(action)}><span className="action-icon"><action.Icon size={18}/></span><span className="action-copy"><b>{action.name}</b><small>{action.detail}</small><span className="action-cost"><span>{action.cost}</span><i/><span>{action.gain}</span></span></span><ArrowRight size={16} className="action-arrow"/></button> })}</div><button className={`power-saving ${mission.powerSaving ? 'saving-on' : ''}`} onClick={onPowerSaving}><span className="saving-icon"><BatteryCharging size={18}/></span><span className="saving-text"><b>{mission.powerSaving ? 'Power saving active' : 'Activate power saving'}</b><small>{mission.powerSaving ? '−2 kWh daily draw · resets after this sol' : 'Reduce daily power draw from 3 to 2 kWh'}</small></span><span className="saving-value">{mission.powerSaving ? 'ON' : 'SAVE 2'}<span className="toggle-track"><i/></span></span></button></div></div><aside className="game-aside"><div className="panel day-panel"><div className="day-panel-head"><div><span className="eyebrow">MISSION CLOCK</span><b>SOL {fmt(mission.day)} <small>/ 30</small></b></div><div className="day-round"><Clock3 size={17}/></div></div><div className="day-progress"><span style={{ width: `${mission.day / 30 * 100}%` }}/></div><div className="day-foot"><span>{mission.day} / 30 SOLS</span><span>{30 - mission.day} REMAINING</span></div><button className="btn-primary advance-button" onClick={onAdvance} disabled={mission.paused || mission.status !== 'active'}><ArrowRight size={16}/> ADVANCE DAY</button>{mission.paused && <div className="paused-note"><Pause size={13}/> MISSION PAUSED · RESUME TO ADVANCE</div>}</div><div className="panel campaign-mini"><div className="side-panel-heading"><span className="eyebrow">CAMPAIGN PROGRESS</span><button onClick={() => onNavigate('campaign')}>VIEW MAP <ArrowRight size={12}/></button></div><div className="campaign-current"><span className="campaign-num">0{level + 1}</span><span><b>{levelData.name}</b><small>{remaining === 0 ? 'Checkpoint reached' : `${remaining} sols to next stage`}</small></span><Signal size={15}/></div><div className="campaign-track">{LEVELS.map((item, i) => <span key={item.name} className={`${i <= level ? 'checkpoint-done' : ''} ${i === level ? 'checkpoint-current' : ''}`}/>)}</div><div className="checkpoint-labels"><span>SOL 01</span><span>SOL 30</span></div></div><div className="panel commander-panel"><div className="side-panel-heading"><span className="eyebrow">COMMANDER PROFILE</span><Trophy size={15}/></div><div className="commander-row"><div className="rank-emblem"><Crosshair size={19}/></div><div><b>{mission.xp >= 600 ? 'FLIGHT COMMANDER' : mission.xp >= 250 ? 'MISSION SPECIALIST' : 'MISSION ROOKIE'}</b><small>LEVEL {Math.floor(mission.xp / 250) + 1} · {mission.xp} XP</small></div><span className="rank-label">RANK</span></div><div className="xp-bar"><span style={{ width: `${mission.xp % 250 / 2.5}%` }}/></div><div className="achievement-row">{['First sol', 'Stormproof', 'Stage clear'].map((name, i) => <span key={name} className={mission.achievements.length > i ? 'earned' : ''} title={name}>{i === 0 ? <Sparkles size={13}/> : i === 1 ? <Shield size={13}/> : <Target size={13}/>}</span>)}<small>{mission.achievements.length} BADGES EARNED</small></div></div><div className="panel event-log-panel"><div className="side-panel-heading"><span className="eyebrow">MISSION EVENT LOG</span><span className="log-count">{mission.events.length} ENTRIES</span></div><div className="event-log-list">{mission.events.length === 0 ? <div className="empty-log"><span className="empty-log-icon"><Radio size={15}/></span><span>All systems nominal.<small>Mission events will appear here.</small></span></div> : mission.events.slice(0, 5).map((event, i) => <div className="log-event" key={`${event.day}-${event.title}-${i}`}><span className={`log-marker ${event.kind === 'event' ? 'log-marker-alert' : ''}`}/><div><span>SOL {fmt(event.day)} · {event.kind.toUpperCase()}</span><b>{event.title}</b><small>{event.detail}</small></div></div>)}</div><button className="all-events" onClick={() => onNavigate('history')}>OPEN FULL MISSION LOG <ArrowRight size={13}/></button></div><div className="emergency-shortcut"><div><AlertTriangle size={15}/><span><b>Test an emergency</b><small>Trigger a scenario manually</small></span></div><div className="event-buttons"><button onClick={() => onTrigger('Solar Storm')} disabled={mission.status !== 'active'}>SOLAR STORM</button><button onClick={() => onTrigger('Equipment Failure')} disabled={mission.status !== 'active'}>EQUIPMENT</button></div></div></aside></div>{mission.status !== 'active' && <div className="ending-nudge"><span>{mission.status === 'completed' ? <Trophy size={16}/> : <AlertTriangle size={16}/>} MISSION {mission.status.toUpperCase()} ON SOL {mission.day}</span><button onClick={() => onNavigate('ending')}>VIEW DEBRIEF <ArrowRight size={14}/></button></div>}</section>
}

function OutpostVisual({ resources, day }: { resources: ResourceSet; day: number }) {
  return <div className="outpost-visual"><div className="outpost-bg"/><div className="outpost-scan"/><div className="visual-topline"><span><span className="live-pulse"/> LIVE TERRAIN FEED</span><span>ELY SIUM PLANITIA / SOL {fmt(day)}</span></div><div className="scene-label label-habitat"><span>01</span> HABITAT <i/></div><div className="scene-label label-solar"><span>02</span> SOLAR ARRAY <i/></div><div className="scene-label label-life"><span>03</span> LIFE SUPPORT <i/></div><div className="outpost-telemetry"><span>LOCAL TIME <b>14:28 LMST</b></span><span>OUTSIDE TEMP <b>−63°C</b></span><span>WIND <b>12 M/S</b></span><span>CREW <b>06 / 06</b></span></div><div className="scene-hud"><span><Globe2 size={13}/> OUTPOST ARES-1</span><span>STATUS <b>{resources.power < 25 || resources.food < 25 || resources.lifeSupport < 25 ? 'WATCH' : 'NOMINAL'}</b></span></div></div>
}
function latestChange(points: Point[], key: ResourceKey) { if (points.length < 2) return null; const a = points.at(-1)?.[key] ?? 0; const b = points.at(-2)?.[key] ?? a; return a === b ? null : a - b }
function ResourceTile({ resource, value, change }: { resource: ResourceKey; value: number; change: number | null }) {
  const meta = resourceMeta[resource]
  const level = value <= 20 ? 'critical' : value <= 40 ? 'warning' : 'stable'
  return <div className={`resource-tile resource-${resource} resource-${level}`}><div className="resource-head"><span className="resource-icon"><meta.Icon size={17}/></span><span className="resource-status"><i/>{level.toUpperCase()}</span></div><div className="resource-reading"><b>{fmt(value)}</b><span>{meta.unit}</span>{change !== null && <span className={`resource-change ${change > 0 ? 'change-up' : ''}`}>{change > 0 ? <ArrowUpRight size={13}/> : <ArrowDownRight size={13}/>} {Math.abs(change)}</span>}</div><div className="resource-meter"><span style={{ width: `${value}%` }}/></div><div className="resource-foot"><span>{meta.label.toUpperCase()}</span><span>{value}%</span></div></div>
}

function EventModal({ kind, resources, onRespond }: { kind: EventKind; resources: ResourceSet; onRespond: (choice: string) => void }) {
  const solar = kind === 'Solar Storm'
  const damageShelter = Math.max(0, 20 - resources.shielding * 0.2)
  const damageShutdown = Math.max(0, 15 - resources.shielding * 0.2)
  const choices = solar ? [
    { title: 'Activate emergency shielding', sub: `−10 power · −${Math.round(damageShelter)} life support`, required: 10, featured: true, desc: 'Use the shield grid to reduce crew exposure.' },
    { title: 'Shut down non-essential systems', sub: `+5 power saved · −${Math.round(damageShutdown)} life support`, required: 0, desc: 'Divert energy from non-critical modules.' },
    { title: 'Do nothing', sub: `−${Math.round(damageShelter)} life support`, required: 0, desc: 'Ride out the storm without intervention.' },
  ] : [
    { title: 'Repair immediately', sub: '−15 power · equipment restored', required: 15, featured: true, desc: 'Dispatch a crew member to repair the failed system.' },
    { title: 'Activate backup system', sub: '−5 power · −3 life support', required: 5, desc: 'Switch to the reserve life-support loop.' },
    { title: 'Delay repair', sub: '−8 life support', required: 0, desc: 'Wait for a more favorable maintenance window.' },
  ]
  return <div className="modal-backdrop"><section className="event-modal" role="dialog" aria-modal="true" aria-labelledby="event-title"><div className="event-modal-top"><span className="event-alert"><span className="alert-blink"/> PRIORITY ONE / EMERGENCY</span><span>SOL RESPONSE REQUIRED</span></div><div className="event-hero"><div className="event-icon">{solar ? <Sun size={28}/> : <Cpu size={28}/>}</div><div><div className="eyebrow orange-text">UNEXPECTED EVENT DETECTED</div><h2 id="event-title">{solar ? 'Solar storm' : 'Equipment failure'}</h2></div></div><p className="event-description">{solar ? 'Solar particle event detected on approach. Radiation levels rising outside habitat shielding. Immediate response required to protect the crew.' : 'A critical component has failed in the life-support module. Scrubber efficiency is compromised. Choose a response before oxygen reserves fall.'}</p><div className="event-readout"><span>SHIELDING <b>{resources.shielding}%</b></span><span>POWER <b>{resources.power} kWh</b></span><span>THREAT <b>SEVERE</b></span></div><div className="event-options">{choices.map((choice, i) => { const enabled = resources.power >= choice.required; return <button key={choice.title} className={`event-choice ${choice.featured ? 'event-featured' : ''} ${!enabled ? 'event-choice-disabled' : ''}`} disabled={!enabled} onClick={() => onRespond(choice.title)}><span className="choice-number">0{i + 1}</span><span className="choice-copy"><b>{choice.title}</b><small>{choice.desc}</small><span>{choice.sub}</span></span><ArrowRight size={16}/></button> })}</div><div className="event-modal-foot"><ShieldAlert size={14}/> Consequences are based on current outpost resource levels.</div></section></div>
}

function Dashboard({ mission, run, selected, onSelect }: { mission: MissionState | null; run: MissionRun; selected: string; onSelect: (id: string) => void }) {
  const chart = useMemo(() => run.points, [run])
  const events = run.events.filter((item) => item.kind === 'event')
  const used = chart.map((p, i) => ({ day: p.day, consumption: i ? Math.max(0, p.powerUsed - chart[i - 1].powerUsed) : 0, saved: i ? Math.max(0, p.powerSaved - chart[i - 1].powerSaved) : 0 }))
  const kpis = [{ label: 'SOL REACHED', value: `${run.day} / 30`, icon: Clock3 }, { label: 'POWER REMAINING', value: `${run.resources.power}`, icon: Zap }, { label: 'TOTAL POWER USED', value: `${run.powerUsed}`, icon: BatteryCharging }, { label: 'POWER SAVED', value: `${run.powerSaved}`, icon: Leaf }, { label: 'EVENTS HANDLED', value: `${events.length}`, icon: AlertTriangle }]
  return <section className="page-wrap dashboard-page"><div className="dashboard-heading"><div><div className="eyebrow orange-text">MISSION INTELLIGENCE / AFTER ACTION</div><h1 className="page-title">Telemetry <em>report</em></h1><p className="page-lead">Operational history and resource trends across mission runs.</p></div><label className="run-select-label">MISSION RUN<select value={selected} onChange={(e) => onSelect(e.target.value)}><option value="current">{mission ? `CURRENT · ${mission.id}` : 'CURRENT MISSION'}</option>{HISTORICAL_RUNS.map((r) => <option value={r.id} key={r.id}>{r.id} · {r.status}</option>)}</select></label></div><div className="kpi-grid">{kpis.map(({ label, value, icon: Icon }, i) => <div className="kpi-card" key={label}><div className="kpi-label"><Icon size={15}/>{label}</div><b className={i === 1 && run.resources.power <= 20 ? 'orange-text' : ''}>{value}</b><small>{i === 0 ? 'MISSION DAYS' : i === 1 ? 'KWH AVAILABLE' : i === 2 || i === 3 ? 'KWH LIFETIME' : 'RECORDED'}</small></div>)}</div><div className="dashboard-charts"><div className="panel chart-panel resource-chart-panel"><div className="chart-heading"><div><span className="eyebrow">RESOURCE TRENDS</span><h2>Systems over time</h2></div><span className={`status-label ${run.status === 'COMPLETED' ? 'status-completed' : run.status === 'FAILED' ? 'status-failed' : 'status-active'}`}><i/>{run.status}</span></div><div className="chart-area"><ResponsiveContainer width="100%" height="100%"><LineChart data={chart} margin={{ left: -20, right: 10, top: 10, bottom: 0 }}><CartesianGrid stroke="rgba(150,160,165,.12)" vertical={false}/><XAxis dataKey="day" tick={{ fill: '#85939a', fontSize: 10 }} axisLine={false} tickLine={false}/><YAxis domain={[0, 100]} tick={{ fill: '#85939a', fontSize: 10 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ background: '#111a21', border: '1px solid #33414a', borderRadius: 4, color: '#edf0ec', fontSize: 12 }} labelFormatter={(v) => `SOL ${v}`}/><Legend wrapperStyle={{ fontSize: 10, color: '#aeb8bb' }}/><Line type="monotone" dataKey="power" name="Power" stroke="#ef7948" strokeWidth={2} dot={false} activeDot={{ r: 4 }}/><Line type="monotone" dataKey="food" name="Food" stroke="#b7c0c1" strokeWidth={1.5} dot={false}/><Line type="monotone" dataKey="lifeSupport" name="Life support" stroke="#7f8d91" strokeWidth={1.5} dot={false}/><Line type="monotone" dataKey="shielding" name="Shielding" stroke="#d1a17c" strokeWidth={1.5} dot={false}/></LineChart></ResponsiveContainer></div><div className="chart-foot"><span><i/> RESOURCE LEVEL (%)</span><span>{run.points.length} DATA POINTS</span></div></div><div className="panel chart-panel power-chart-panel"><div className="chart-heading"><div><span className="eyebrow">POWER ANALYSIS</span><h2>Daily energy draw</h2></div><Zap size={16} className="chart-title-icon"/></div><div className="chart-area short-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={used} margin={{ left: -20, right: 4, top: 10, bottom: 0 }}><CartesianGrid stroke="rgba(150,160,165,.12)" vertical={false}/><XAxis dataKey="day" tick={{ fill: '#85939a', fontSize: 9 }} axisLine={false} tickLine={false}/><YAxis tick={{ fill: '#85939a', fontSize: 9 }} axisLine={false} tickLine={false}/><Tooltip contentStyle={{ background: '#111a21', border: '1px solid #33414a', borderRadius: 4, color: '#edf0ec', fontSize: 12 }}/><Legend wrapperStyle={{ fontSize: 10 }}/><Bar dataKey="consumption" name="Used (kWh)" fill="#ef7948" radius={[2, 2, 0, 0]}/><Bar dataKey="saved" name="Saved (kWh)" fill="#85939a" radius={[2, 2, 0, 0]}/></BarChart></ResponsiveContainer></div><div className="efficiency-row"><span>ENERGY EFFICIENCY</span><b>{run.powerUsed ? `${Math.round((run.powerSaved / (run.powerUsed + run.powerSaved)) * 100)}%` : '—'}</b></div></div></div><div className="dashboard-bottom"><div className="panel events-panel"><div className="chart-heading"><div><span className="eyebrow">EVENT LOG</span><h2>Emergency responses</h2></div><span className="log-count">{events.length} EVENTS</span></div>{events.length ? events.slice(0, 5).map((event, i) => <div className="dashboard-event" key={`${event.day}-${i}`}><span className="event-day">SOL {fmt(event.day)}</span><span className="event-line"/><div><b>{event.title}</b><small>{event.outcome ?? event.detail}</small></div></div>) : <div className="dashboard-empty">No emergency events recorded for this mission.</div>}</div><div className="panel performance-panel"><div className="chart-heading"><div><span className="eyebrow">MISSION PERFORMANCE</span><h2>Survival profile</h2></div><Gauge size={17} className="chart-title-icon"/></div><div className="performance-score"><div className="score-ring"><b>{Math.round(run.day / 30 * 100)}</b><small>PTS</small></div><div><b>{run.status === 'COMPLETED' ? 'MISSION ACCOMPLISHED' : run.status === 'FAILED' ? 'SURVIVAL INCOMPLETE' : 'MISSION IN PROGRESS'}</b><small>{run.day} of 30 sols · {run.crew} crew</small></div></div><div className="performance-bars">{(['power', 'food', 'lifeSupport', 'shielding'] as ResourceKey[]).map((key) => <div key={key}><span>{resourceMeta[key].label}</span><i><b style={{ width: `${run.resources[key]}%` }}/></i><small>{run.resources[key]}%</small></div>)}</div></div></div><p className="data-disclaimer"><Database size={13}/> Prototype analytics use browser-stored mission records and illustrative historical runs. No Python simulation, SQL Server, or ETL connection is active.</p></section>
}

function Campaign({ mission, onStart }: { mission: MissionState | null; onStart: () => void }) {
  const day = mission?.day ?? 1
  const current = currentLevel(day)
  const unlocked = mission?.unlockedLevel ?? 1
  return <section className="page-wrap campaign-page"><div className="eyebrow orange-text">ARES PROGRAM / FLIGHT PATH</div><h1 className="page-title">Campaign <em>map</em></h1><p className="page-lead">Six stages stand between touchdown and a safe return window. Each checkpoint unlocks the next leg.</p><div className="campaign-banner"><div className="campaign-banner-img"/><div className="campaign-banner-copy"><span className="eyebrow">CURRENT OBJECTIVE</span><b>{mission ? LEVELS[current].objective : 'Establish your outpost and begin the mission.'}</b><small>{mission ? `SOL ${mission.day} OF 30 · ${30 - mission.day} SOLS REMAINING` : 'MISSION NOT YET STARTED'}</small></div><button className="btn-primary" onClick={onStart}>{mission ? 'RETURN TO OUTPOST' : 'START MISSION'} <ArrowRight size={15}/></button></div><div className="campaign-list">{LEVELS.map((stage, i) => { const state = i + 1 < unlocked ? 'completed' : i + 1 === unlocked ? 'active' : 'locked'; return <div className={`campaign-stage stage-${state}`} key={stage.name}><div className="stage-track"><span>{state === 'completed' ? <Check size={15}/> : state === 'locked' ? <LockKeyhole size={14}/> : `0${i + 1}`}</span>{i < 5 && <i/>}</div><div className="stage-content"><div className="stage-heading"><span className="eyebrow">{stage.tag} · SOL {String(stage.start).padStart(2, '0')}—{String(stage.end).padStart(2, '0')}</span><span className={`stage-state state-${state}`}>{state === 'active' ? 'IN PROGRESS' : state.toUpperCase()}</span></div><h2>{stage.name}</h2><p>{stage.objective}</p><div className="stage-progress"><span><i style={{ width: `${state === 'completed' ? 100 : state === 'active' ? Math.max(0, Math.min(100, ((day - stage.start) / 5) * 100)) : 0}%` }}/></span><small>{state === 'completed' ? 'CHECKPOINT SECURED · +100 XP' : state === 'locked' ? 'COMPLETE THE PREVIOUS STAGE TO UNLOCK' : `${Math.max(0, stage.end - day)} SOLS TO CHECKPOINT`}</small></div></div><div className="stage-reward"><Trophy size={15}/><span><b>{i === 5 ? '200 XP' : '100 XP'}</b><small>STAGE REWARD</small></span></div></div> })}</div><div className="campaign-foot"><Sparkles size={15}/> COMMANDER RANK <b>{mission ? Math.floor(mission.xp / 250) + 1 : 1}</b><span>·</span> XP EARNED <b>{mission?.xp ?? 0}</b><button onClick={onStart}>CONTINUE CAMPAIGN <ArrowRight size={13}/></button></div></section>
}

function HistoryPage({ runs, onInspect, onStart }: { runs: MissionRun[]; onInspect: (run: MissionRun) => void; onStart: () => void }) {
  return <section className="page-wrap history-page"><div className="history-heading"><div><div className="eyebrow orange-text">FLIGHT RECORDS / DECLASSIFIED</div><h1 className="page-title">Mission <em>archive</em></h1><p className="page-lead">Review past attempts and inspect the decisions that shaped each outcome.</p></div><button className="btn-primary" onClick={onStart}>NEW MISSION <ArrowRight size={14}/></button></div><div className="archive-summary"><div><span>RECORDED RUNS</span><b>{String(runs.length).padStart(2, '0')}</b></div><div><span>SUCCESSFUL RETURNS</span><b>{String(runs.filter((r) => r.status === 'COMPLETED').length).padStart(2, '0')}</b></div><div><span>AVG. SURVIVAL</span><b>{runs.length ? Math.round(runs.reduce((a, b) => a + b.day, 0) / runs.length) : 0}<small> SOLS</small></b></div></div><div className="history-table-wrap"><div className="history-table-head"><span>MISSION ID / START DATE</span><span>FINAL SOL</span><span>CREW</span><span>OUTCOME</span><span>FINAL RESERVES</span><span/></div>{runs.map((run) => <button className="history-row" key={run.id} onClick={() => onInspect(run)}><span className="history-id"><b>{run.id}</b><small>{run.startedAt}</small></span><span>{fmt(run.day)}<small> / 30</small></span><span>{String(run.crew).padStart(2, '0')}</span><span><i className={`history-status-dot ${run.status === 'COMPLETED' ? 'dot-success' : 'dot-fail'}`}/>{run.status}</span><span className="history-resources">{(Object.keys(resourceMeta) as ResourceKey[]).map((key) => <i key={key} title={`${resourceMeta[key].label}: ${run.resources[key]}`}><b style={{ height: `${run.resources[key]}%` }}/></i>)}</span><span className="history-open"><ArrowRight size={15}/></span></button>)}</div><div className="history-legend"><span>FINAL RESOURCE LEVELS</span>{(Object.keys(resourceMeta) as ResourceKey[]).map((key) => <span key={key}><i className="legend-dot"/>{resourceMeta[key].label}</span>)}</div></section>
}

function Ending({ mission, onRestart, onAnalyze, onHome }: { mission: MissionState; onRestart: () => void; onAnalyze: () => void; onHome: () => void }) {
  const won = mission.status === 'completed'
  return <section className={`ending-page ${won ? 'ending-win' : 'ending-loss'}`}><div className="ending-image"/><div className="ending-content"><div className="mission-badge"><span className="badge-dot"/> MISSION DEBRIEF / {mission.id}</div><div className="ending-symbol">{won ? <Trophy size={28}/> : <AlertTriangle size={28}/>}</div><div className="eyebrow orange-text">SOL {fmt(mission.day)} / 30 · {won ? 'RETURN WINDOW OPEN' : 'MISSION TERMINATED'}</div><h1>{won ? <>Mission <em>accomplished.</em></> : <>Mission <em>failed.</em></>}</h1><p>{won ? 'Six crew members. Thirty sols. One outpost that held.' : `${mission.failureReason ?? 'A critical system failed'} on sol ${mission.day}. The crew has been recovered. Every decision is now part of the record.`}</p><div className="ending-stats">{[{ label: 'SURVIVAL', value: `${Math.round(mission.day / 30 * 100)}%` }, { label: 'POWER SAVED', value: `${mission.powerSaved} kWh` }, { label: 'EMERGENCIES', value: String(mission.emergencies) }, { label: 'COMMANDER XP', value: String(mission.xp) }].map((s) => <div key={s.label}><span>{s.label}</span><b>{s.value}</b></div>)}</div><div className="ending-resources">{(Object.keys(resourceMeta) as ResourceKey[]).map((key) => <div key={key}><span>{resourceMeta[key].label.toUpperCase()}</span><b>{mission.resources[key]}<small>%</small></b><i><span style={{ width: `${mission.resources[key]}%` }}/></i></div>)}</div><div className="ending-actions"><button className="btn-primary btn-large" onClick={onRestart}><RotateCcw size={15}/> REPLAY MISSION</button><button className="btn-ghost btn-large" onClick={onAnalyze}><BarChart3 size={15}/> VIEW FULL ANALYTICS</button><button className="ending-home" onClick={onHome}>RETURN TO TITLE <ArrowRight size={14}/></button></div><div className="ending-note"><Sparkles size={13}/> {mission.achievements.length} ACHIEVEMENTS · {mission.events.length} MISSION LOG ENTRIES</div></div></section>
}

function Settings({ audio, difficulty, saveStatus, setAudio, setDifficulty, onBack, onSignOut }: { audio: boolean; difficulty: string; saveStatus: string; setAudio: (v: boolean) => void; setDifficulty: (v: string) => void; onBack: () => void; onSignOut: () => void }) {
  return <section className="page-wrap settings-page"><div className="eyebrow orange-text">SYSTEM CONFIGURATION</div><h1 className="page-title">Mission <em>settings</em></h1><p className="page-lead">Configure the prototype experience. Preferences and mission progress sync to your account.</p><div className="settings-panel panel"><div className="settings-row"><span className="settings-icon"><Activity size={17}/></span><div><b>Emergency audio alerts</b><small>Play sound when a random emergency is detected.</small></div><button className={`toggle-button ${audio ? 'toggle-enabled' : ''}`} aria-pressed={audio} onClick={() => setAudio(!audio)}><span/></button></div><div className="settings-row"><span className="settings-icon"><Gauge size={17}/></span><div><b>Mission difficulty</b><small>Prototype difficulty profile selection.</small></div><select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}><option>Standard</option><option>Survival</option><option>Explorer</option></select></div><div className="settings-row"><span className="settings-icon"><Database size={17}/></span><div><b>Private cloud save</b><small>Your current mission and preferences are scoped to your account.</small></div><span className="local-tag"><span/> {saveStatus}</span></div><div className="settings-row"><span className="settings-icon"><LockKeyhole size={17}/></span><div><b>Commander account</b><small>Sign out to close this session on the current device.</small></div><button className="btn-ghost account-signout" onClick={onSignOut}>SIGN OUT</button></div></div><button className="btn-ghost btn-large settings-back" onClick={onBack}><ArrowLeft size={15}/> BACK TO MISSION</button></section>
}

function EmptyMission({ onStart }: { onStart: () => void }) { return <section className="empty-mission"><div className="empty-mission-symbol"><Crosshair size={30}/></div><div className="eyebrow orange-text">NO ACTIVE FLIGHT</div><h1>Awaiting <em>commander.</em></h1><p>Start a mission briefing to initialize the outpost and deploy your crew.</p><button className="btn-primary btn-large" onClick={onStart}>OPEN MISSION BRIEFING <ArrowRight size={15}/></button></section> }
