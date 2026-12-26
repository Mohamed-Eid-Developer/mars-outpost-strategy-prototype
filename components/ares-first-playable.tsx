'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, BatteryCharging, Check, ChevronLeft, CircleHelp, Construction, Droplets, Gauge, House, Leaf, MapPin, Package, Pause, Play, Radio, Shield, Sparkles, Sun, Wind, Wrench, Zap } from 'lucide-react'
import type { MissionState } from '@/lib/mission'
import { capped } from '@/lib/mission'
import type { AresObjective, AresState } from '@/lib/ares-simulation'
import { AresSurfaceExploration } from '@/components/ares-surface-exploration'
import styles from './ares-first-playable.module.css'

type Props = {
  mission: MissionState
  onUpdate: (update: (current: MissionState) => MissionState) => void
  onNavigate: (screen: 'exploration' | 'colony') => void
  onPause: () => void
}

const objectiveItems: { key: AresObjective; text: string }[] = [
  { key: 'lifeSupportInspected', text: 'Inspect the life support panel' },
  { key: 'oxygenChecked', text: 'Check oxygen reserves' },
  { key: 'powerLocated', text: 'Locate the damaged power system' },
  { key: 'powerRepaired', text: 'Replace the damaged relay' },
  { key: 'powerRestored', text: 'Restore habitat power' },
  { key: 'briefingComplete', text: 'Complete the mission briefing' },
]

const rooms = {
  habitat: [
    { id: 'life', title: 'Life support', sub: 'SCRUBBER / PANEL A', x: 2, y: 2, icon: Wind },
    { id: 'oxygen', title: 'Oxygen reserve', sub: 'TANK BANK / O₂', x: 8, y: 2, icon: Gauge },
    { id: 'power', title: 'Power control', sub: 'DISTRIBUTION / C', x: 8, y: 5, icon: Zap },
    { id: 'airlock', title: 'Airlock', sub: 'SURFACE ACCESS', x: 2, y: 6, icon: Shield },
    { id: 'briefing', title: 'Flight recorder', sub: 'MISSION CONSOLE', x: 5, y: 4, icon: Radio },
  ],
  surface: [
    { id: 'solar', title: 'Solar farm', sub: 'ARRAY / EAST RIDGE', x: 8, y: 2, icon: Sun },
    { id: 'regolith', title: 'Regolith sample', sub: 'COLLECTION SITE', x: 5, y: 5, icon: Package },
    { id: 'airlock', title: 'Habitat airlock', sub: 'RETURN TO SHELTER', x: 2, y: 6, icon: House },
  ],
}

const stationDetails: Record<string, { title: string; description: string; action: string }> = {
  life: { title: 'Life support / panel A', description: 'The CO₂ scrubber is cycling below its normal pressure. A diagnostic will log the fault and confirm the backup loop.', action: 'Run scrubber diagnostic' },
  oxygen: { title: 'Oxygen reserve / tank bank', description: 'Two pressure vessels feed the habitat. Read the regulator to verify the remaining breathable reserve.', action: 'Read reserve gauge' },
  power: { title: 'Power control / distribution C', description: 'A fault trace points to a heat-damaged relay. Replace it to bring the solar farm back online.', action: 'Replace relay · 2 minerals · 1 alloy · 8 kWh' },
  solar: { title: 'Solar farm / east ridge', description: 'The restored array is converting daylight into stored habitat power. Check its operating status from colony control.', action: 'Inspect solar farm' },
  regolith: { title: 'Regolith sample site', description: 'The surface is rich in iron-bearing soil. Collect a sample for the storage inventory before returning inside.', action: 'Collect regolith sample · +3 minerals' },
  briefing: { title: 'Mission recorder / ARES-1', description: 'Life support is inspected, oxygen reserves are verified, and the power relay is repaired and restored. Lock the flight recorder to close the incident.', action: 'Complete mission briefing' },
  airlock: { title: 'Airlock / EVA-01', description: 'Don your pressure suit and cycle the outer hatch. The surface is exposed; oxygen and suit integrity will decline while outside.', action: 'Cycle airlock' },
}

const clamp = (value: number) => Math.max(0, Math.min(100, value))
const accessiblePercent = (value: number) => `${Math.round(value)}%`

export function AresBriefing({ onStart, onBack }: { onStart: () => void; onBack: () => void }) {
  return <section className={styles.briefing} aria-labelledby="mission-briefing-title">
    <button className={styles.back} onClick={onBack}><ChevronLeft size={15}/> Return to title</button>
    <div className={styles.briefingArt} role="img" aria-label="Mars horizon above the Elysium Planitia landing site"><span className={styles.artLabel}>ARES-1 / DESCENT LOG<br/>18°24′ N · 77°31′ E</span><span className={styles.artSignal}><span/> SIGNAL FRAGMENT / 2041</span></div>
    <div className={styles.briefingBody}><div className={styles.kicker}>MISSION 01 / AWAKENING</div><h1 id="mission-briefing-title">The habitat is<br/><em>still breathing.</em></h1><p>You wake alone to the sound of the emergency klaxon. A power fault has cut through the life-support loop. Outside, the storm has buried the landing site in red dust.</p>
      <div className={styles.transmission}><span>LAST AUTOMATED TRANSMISSION</span><blockquote>“ARES-1, power bus instability. Scrubber pressure falling. Manual inspection required.”</blockquote><small>FLIGHT CONTROL · 06:14:22 LMST</small></div>
      <div className={styles.briefingFooter}><span><MapPin size={14}/> ELYSIUM PLANITIA · SOL 001</span><button className={styles.primary} onClick={onStart}>Enter the habitat <ArrowUpRight size={16}/></button></div>
    </div>
  </section>
}

export function AresFirstPlayable({ mission, onUpdate, onNavigate, onPause }: Props) {
  const ares = mission.ares
  const [selected, setSelected] = useState<string | null>(null)
  const [message, setMessage] = useState('Wake sequence complete. Check life support first.')
  const stations = rooms[ares.zone]
  const activeStation = stations.find((station) => station.id === selected)
  const selectedDetail = selected ? stationDetails[selected] : null
  const inRange = activeStation ? Math.abs(ares.position.x - activeStation.x) <= 1 && Math.abs(ares.position.y - activeStation.y) <= 1 : false
  const objectiveCount = objectiveItems.filter(({ key }) => ares.objectives[key]).length

  const update = useCallback((transform: (state: AresState, current: MissionState) => AresState) => {
    onUpdate((current) => ({ ...current, ares: transform(current.ares, current) }))
  }, [onUpdate])

  useEffect(() => {
    const timer = window.setInterval(() => {
      onUpdate((current) => {
        if (current.paused || current.status !== 'active') return current
        const state = current.ares
        const outside = state.zone === 'surface'
        const greenhouseActive = state.buildings.greenhouse === 'operational'
        const production = state.buildings.solarFarm === 'operational' ? 0.18 : 0.06
        const load = greenhouseActive ? 0.16 : 0.13
        const oxygenNeed = state.buildings.oxygenGenerator === 'operational' ? 0.06 : 0.2
        const survival = { ...state.survival,
          oxygen: clamp(state.survival.oxygen + (outside ? -1.7 : 0.6)),
          hydration: clamp(state.survival.hydration + 0.2),
          hunger: clamp(state.survival.hunger + 0.14),
          energy: clamp(state.survival.energy - 0.1),
          suitIntegrity: clamp(state.survival.suitIntegrity - (outside ? 0.16 : -0.02)),
          health: clamp(state.survival.health - ((state.survival.hydration > 88 || state.survival.hunger > 90 || state.survival.oxygen < 15) ? 0.2 : 0)),
        }
        const resources = capped({ ...current.resources,
          power: current.resources.power + production - load,
          food: current.resources.food + (greenhouseActive ? 0.12 : 0) - 0.04,
          lifeSupport: current.resources.lifeSupport - oxygenNeed - (outside ? 0.12 : 0),
        })
        return { ...current, resources, ares: { ...state, survival, inventory: { ...state.inventory, water: Math.max(0, state.inventory.water - 0.08) } } }
      })
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [onUpdate])

  const move = useCallback((dx: number, dy: number) => {
    if (mission.paused || mission.status !== 'active') return
    setSelected(null)
    update((state) => ({ ...state, position: { x: Math.max(1, Math.min(10, state.position.x + dx)), y: Math.max(1, Math.min(7, state.position.y + dy)) }, survival: { ...state.survival, energy: clamp(state.survival.energy - 0.32), ...(state.zone === 'surface' ? { oxygen: clamp(state.survival.oxygen - 0.25), suitIntegrity: clamp(state.survival.suitIntegrity - 0.12) } : {}) } }))
  }, [mission.paused, mission.status, update])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!ares.surface.missionComplete) return
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(event.key) && !(event.target instanceof HTMLInputElement)) {
        event.preventDefault()
        const directions: Record<string, [number, number]> = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] }
        const [dx, dy] = directions[event.key]
        move(dx, dy)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ares.surface.missionComplete, move])

  const interact = () => {
    if (!activeStation || !inRange || !selected) return
    if (selected === 'life') {
      update((state) => ({ ...state, objectives: { ...state.objectives, lifeSupportInspected: true } }))
      setMessage('Scrubber diagnostic stored. The backup loop is holding, but the power bus still needs attention.')
    } else if (selected === 'oxygen') {
      update((state) => ({ ...state, objectives: { ...state.objectives, oxygenChecked: true } }))
      setMessage(`O₂ reserve verified at ${Math.round(mission.resources.lifeSupport)}%. Readings stored in the mission recorder.`)
    } else if (selected === 'power') {
      if (!ares.objectives.powerLocated) {
        update((state) => ({ ...state, objectives: { ...state.objectives, powerLocated: true } }))
        setMessage('Fault traced to the habitat distribution relay. The panel is ready for a field repair.')
      } else if (!ares.objectives.powerRepaired) {
        if (ares.inventory.minerals < 2 || ares.inventory.alloys < 1 || mission.resources.power < 8) {
          setMessage('Repair needs 2 minerals, 1 alloy, and 8 kWh. Available stores are shown on the colony inventory.')
          return
        }
        update((state, current) => ({ ...state,
          inventory: { ...state.inventory, minerals: state.inventory.minerals - 2, alloys: state.inventory.alloys - 1 },
          buildings: { ...state.buildings, solarFarm: 'operational' },
          objectives: { ...state.objectives, powerRepaired: true },
        }))
        onUpdate((current) => ({ ...current, resources: { ...current.resources, power: Math.max(0, current.resources.power - 8) }, powerUsed: current.powerUsed + 8 }))
        setMessage('Relay replaced. The east solar array is now operating at full output.')
      } else if (!ares.objectives.powerRestored) {
        update((state) => ({ ...state, objectives: { ...state.objectives, powerRestored: true } }))
        onUpdate((current) => ({ ...current, resources: capped({ ...current.resources, power: current.resources.power + 8 }) }))
        setMessage('Habitat power restored. Core systems are stable; complete the flight recorder briefing.')
      } else {
        setMessage('Power bus nominal. Solar output and habitat draw are now balanced in colony control.')
      }
    } else if (selected === 'briefing') {
      const ready = ares.objectives.lifeSupportInspected && ares.objectives.oxygenChecked && ares.objectives.powerLocated && ares.objectives.powerRepaired && ares.objectives.powerRestored
      if (!ready) {
        setMessage('Recorder locked. Finish the life-support check, oxygen check, and power repair sequence first.')
        return
      }
      if (!ares.objectives.briefingComplete) {
        update((state) => ({ ...state, objectives: { ...state.objectives, briefingComplete: true } }))
        onUpdate((current) => ({ ...current, xp: current.xp + 100, events: [{ day: current.day, title: 'MISSION 01 · AWAKENING', detail: 'Life support inspected · reserve verified · power relay repaired · habitat power restored.', kind: 'action' }, ...current.events] }))
      }
      setMessage('AWAKENING complete. Habitat systems are stable. Your colony is ready to manage.')
    } else if (selected === 'airlock') {
      if (ares.zone === 'habitat') {
        if (ares.survival.suitIntegrity < 20 || ares.survival.oxygen < 15) {
          setMessage('EVA blocked: suit integrity and personal oxygen must be above 20% and 15%.')
          return
        }
        update((state) => ({ ...state, zone: 'surface', position: { x: 3, y: 6 } }))
        setMessage('Outer hatch open. Keep the EVA short; oxygen and suit seals degrade outside.')
      } else {
        update((state) => ({ ...state, zone: 'habitat', position: { x: 3, y: 6 }, survival: { ...state.survival, oxygen: clamp(state.survival.oxygen + 4) } }))
        setMessage('Airlock repressurized. Habitat pressure is stable; personal oxygen is replenishing.')
      }
    } else if (selected === 'regolith') {
      const sampled = mission.events.some((event) => event.title === 'Regolith sample secured')
      if (sampled) {
        setMessage('Sample canister is empty. The secured minerals are already in colony storage.')
        return
      }
      update((state) => ({ ...state, inventory: { ...state.inventory, minerals: state.inventory.minerals + 3 } }))
      onUpdate((current) => ({ ...current, events: [{ day: current.day, title: 'Regolith sample secured', detail: '+3 minerals added to the shared colony inventory.', kind: 'action' }, ...current.events] }))
      setMessage('Sample secured: 3 minerals transferred to storage. Return through the airlock when ready.')
    } else if (selected === 'solar') {
      setMessage(ares.buildings.solarFarm === 'operational' ? 'Solar farm nominal. Output is being credited to the colony power reserve.' : 'Solar farm offline. Repair the habitat power relay first.')
    }
  }

  const canInteract = Boolean(activeStation && inRange && mission.status === 'active' && !mission.paused)
  const objectiveReady = ares.objectives.lifeSupportInspected && ares.objectives.oxygenChecked && ares.objectives.powerLocated && ares.objectives.powerRepaired && ares.objectives.powerRestored

  return <section className={styles.screen} aria-label="ARES first-person habitat exploration">
    <AresSurfaceExploration mission={mission} onUpdate={onUpdate} onNavigate={onNavigate} />
    <header className={styles.gameHeader}><div><div className={styles.kicker}>ARES / MISSION 01</div><h1>{ares.zone === 'habitat' ? 'Habitat interior' : 'Elysium surface'}</h1></div><div className={styles.headerActions}><span className={styles.zoneTag}><span/> {ares.zone === 'habitat' ? 'PRESSURIZED' : 'EVA ACTIVE'}</span><button className={styles.iconButton} aria-label={mission.paused ? 'Resume simulation' : 'Pause simulation'} onClick={onPause}>{mission.paused ? <Play size={16}/> : <Pause size={16}/>}</button><button className={styles.colonyButton} onClick={() => onNavigate('colony')}><Construction size={15}/> Colony control <ArrowUpRight size={14}/></button></div></header>
    <div className={styles.hud} aria-label="Survival status">
      <SurvivalMeter label="O₂" value={ares.survival.oxygen} icon={<Wind size={15}/>} warning={ares.survival.oxygen < 25}/>
      <SurvivalMeter label="HEALTH" value={ares.survival.health} icon={<ActivityIcon/>} warning={ares.survival.health < 30}/>
      <SurvivalMeter label="HUNGER" value={100 - ares.survival.hunger} icon={<Leaf size={15}/>} warning={ares.survival.hunger > 76}/>
      <SurvivalMeter label="HYDRATION" value={100 - ares.survival.hydration} icon={<Droplets size={15}/>} warning={ares.survival.hydration > 76}/>
      <SurvivalMeter label="ENERGY" value={ares.survival.energy} icon={<BatteryCharging size={15}/>} warning={ares.survival.energy < 25}/>
      <SurvivalMeter label="SUIT" value={ares.survival.suitIntegrity} icon={<Shield size={15}/>} warning={ares.survival.suitIntegrity < 30}/>
    </div>
    <div className={styles.playLayout}>
      <section className={styles.worldPanel} aria-label={`${ares.zone} navigation map`}>
        <div className={styles.mapHeader}><div><span className={styles.liveDot}/> {ares.zone === 'habitat' ? 'HABITAT NAVIGATION MAP' : 'EVA SURVEY MAP'}</div><span>WASD / ARROW KEYS TO MOVE</span></div>
        {ares.zone === 'surface' && <div className={styles.surfaceWarning}><Shield size={14}/> EVA CONSUMES OXYGEN · RETURN TO THE AIRLOCK</div>}
        <div className={`${styles.map} ${ares.zone === 'surface' ? styles.surfaceMap : ''}`}>
          <div className={styles.mapGrid} role="group" aria-label="Move the astronaut around the habitat">
            {Array.from({ length: 70 }, (_, index) => {
              const x = (index % 10) + 1
              const y = Math.floor(index / 10) + 1
              const station = stations.find((item) => item.x === x && item.y === y)
              const playerHere = ares.position.x === x && ares.position.y === y
              return <div className={`${styles.cell} ${station ? styles.stationCell : ''} ${playerHere ? styles.playerCell : ''}`} key={`${x}-${y}`}>
                {station ? <button className={`${styles.station} ${selected === station.id ? styles.stationSelected : ''}`} aria-label={`${station.title} at grid ${x}, ${y}`} onClick={() => setSelected(station.id)}><station.icon size={18}/><span>{station.title}</span></button> : null}
                {playerHere && <span className={styles.player} aria-label="You are here"><span/></span>}
              </div>
            })}
          </div>
          <div className={styles.mapCompass}>N ↑<span>{ares.zone === 'habitat' ? 'HAB-01' : 'EVA-01'} · GRID {String(ares.position.x).padStart(2, '0')}.{String(ares.position.y).padStart(2, '0')}</span></div>
        </div>
        <div className={styles.mapFooter}><span><MapPin size={13}/> {ares.zone === 'habitat' ? 'ARES-1 HABITAT · INTERIOR' : 'ELYSIUM PLANITIA · SURFACE'}</span><span>LOCAL TIME 06:22 LMST</span></div>
      </section>
      <aside className={styles.missionPanel} aria-label="Mission objectives and interactions">
        <div className={styles.missionTitle}><div><span className={styles.kicker}>FLIGHT PLAN / SOL {String(mission.day).padStart(3, '0')}</span><h2>Awakening</h2></div><span className={styles.missionBadge}>{objectiveCount}/6</span></div>
        <div className={styles.objectives}>{objectiveItems.map(({ key, text }) => <div className={`${styles.objective} ${ares.objectives[key] ? styles.objectiveDone : ''}`} key={key}><span className={styles.check}>{ares.objectives[key] ? <Check size={12}/> : <i/>}</span><span>{text}</span></div>)}</div>
        <div className={styles.objectiveProgress}><span style={{ width: `${objectiveCount / objectiveItems.length * 100}%` }}/></div>
        {activeStation && selectedDetail ? <div className={styles.interactionCard}>
          <div className={styles.interactionHeader}><span className={styles.kicker}>INTERACT / {inRange ? 'IN REACH' : 'OUT OF REACH'}</span><button className={styles.dismiss} aria-label="Close interaction" onClick={() => setSelected(null)}>×</button></div>
          <h3>{selectedDetail.title}</h3><p>{selectedDetail.description}</p>
          <button className={styles.interactButton} disabled={!canInteract || (selected === 'briefing' && !objectiveReady)} onClick={interact}>{selected === 'life' ? <Wind size={15}/> : selected === 'oxygen' ? <Gauge size={15}/> : selected === 'regolith' ? <Package size={15}/> : selected === 'solar' ? <Sun size={15}/> : selected === 'airlock' ? <Shield size={15}/> : selected === 'briefing' ? <Radio size={15}/> : <Wrench size={15}/>} {selectedDetail.action}</button>
          {!inRange && <small className={styles.hint}>Move closer to activate this station.</small>}
          {selected === 'briefing' && !objectiveReady && <small className={styles.hint}>The recorder unlocks after the power system is restored.</small>}
        </div> : <div className={styles.radioText}><CircleHelp size={16}/><span>{message}</span></div>}
        <div className={styles.movement}><span className={styles.kicker}>MOVEMENT</span><div className={styles.dpad} aria-label="Movement controls"><button onClick={() => move(0, -1)} aria-label="Move north"><ArrowUp size={17}/></button><button onClick={() => move(-1, 0)} aria-label="Move west"><ArrowLeft size={17}/></button><span className={styles.playerGlyph}><MapPin size={14}/></span><button onClick={() => move(1, 0)} aria-label="Move east"><ArrowRight size={17}/></button><button onClick={() => move(0, 1)} aria-label="Move south"><ArrowDown size={17}/></button></div><small>Every step uses energy. EVA also drains suit oxygen.</small></div>
        <button className={styles.inventoryLink} onClick={() => onNavigate('colony')}><Package size={15}/> SHARED COLONY INVENTORY <ArrowRight size={14}/></button>
        {ares.objectives.briefingComplete && <div className={styles.missionComplete}><Sparkles size={15}/><span><b>MISSION 01 COMPLETE</b><small>Habitat stable · colony systems online</small></span></div>}
        {!ares.objectives.briefingComplete && !objectiveReady && <div className={styles.radioText}><Radio size={15}/><span>{objectiveReady ? 'Mission systems ready.' : 'No contact from Earth. You are on your own.'}</span></div>}
      </aside>
    </div>
    {mission.paused && <div className={styles.paused}><Pause size={21}/><b>SIMULATION PAUSED</b><button onClick={onPause}>Resume mission</button></div>}
  </section>
}

export function AresColony({ mission, onUpdate, onNavigate }: Pick<Props, 'mission' | 'onUpdate' | 'onNavigate'>) {
  const ares = mission.ares
  const [selectedBuilding, setSelectedBuilding] = useState<string | null>(null)
  const production = ares.buildings.solarFarm === 'operational' ? 14 : ares.buildings.solarFarm === 'damaged' ? 4 : 0
  const consumption = 5 + (ares.buildings.oxygenGenerator === 'operational' ? 3 : 0) + (ares.buildings.greenhouse === 'operational' ? 2 : 0)
  const netEnergy = production - consumption
  const buildings = [
    { id: 'habitat', name: 'Habitat', descriptor: 'ARES-1 / PRESSURIZED LIVING', status: ares.buildings.habitat, icon: House, output: 'Crew shelter · 1 occupant', detail: 'Main habitat pressure and thermal systems are nominal.' },
    { id: 'solarFarm', name: 'Solar farm', descriptor: 'EAST RIDGE / ARRAY 01', status: ares.buildings.solarFarm, icon: Sun, output: `${production} kWh / sol`, detail: ares.buildings.solarFarm === 'operational' ? 'Relay repaired. Array tracking is online and charging storage.' : 'Damaged control relay limits output to emergency trickle.' },
    { id: 'oxygenGenerator', name: 'Oxygen generator', descriptor: 'LIFE SUPPORT / SCRUBBER', status: ares.buildings.oxygenGenerator, icon: Wind, output: `${Math.round(mission.resources.lifeSupport)}% reserve`, detail: 'Scrubber is active. Oxygen reserve is shared with astronaut survival.' },
    { id: 'storage', name: 'Storage facility', descriptor: 'INVENTORY / MODULE S-01', status: ares.buildings.storage, icon: Package, output: `${ares.inventory.minerals} mineral · ${ares.inventory.alloys} alloy`, detail: 'All gathered samples and repair components are recorded in colony inventory.' },
    { id: 'greenhouse', name: 'Hydroponic greenhouse', descriptor: 'FOOD PRODUCTION / MODULE G-01', status: ares.buildings.greenhouse, icon: Leaf, output: ares.buildings.greenhouse === 'operational' ? '+0.12 food / min' : 'Not constructed', detail: ares.buildings.greenhouse === 'operational' ? 'Hydroponics produce food and draw water and power each cycle.' : 'Build with 4 minerals, 1 alloy and 14 kWh to add renewable food production.' },
  ]
  const selected = buildings.find((building) => building.id === selectedBuilding)
  const canBuild = ares.buildings.greenhouse !== 'operational' && ares.inventory.minerals >= 4 && ares.inventory.alloys >= 1 && mission.resources.power >= 14 && !mission.paused

  const buildGreenhouse = () => {
    if (!canBuild) return
    onUpdate((current) => ({ ...current,
      resources: { ...current.resources, power: current.resources.power - 14 },
      powerUsed: current.powerUsed + 14,
      ares: { ...current.ares, inventory: { ...current.ares.inventory, minerals: current.ares.inventory.minerals - 4, alloys: current.ares.inventory.alloys - 1 }, buildings: { ...current.ares.buildings, greenhouse: 'operational' } },
      events: [{ day: current.day, title: 'Hydroponic greenhouse online', detail: '4 minerals, 1 alloy, and 14 kWh converted into food production.', kind: 'action' }, ...current.events],
    }))
  }

  return <section className={styles.colony} aria-label="Colony management">
    <header className={styles.gameHeader}><div><div className={styles.kicker}>ARES / COLONY SYSTEMS</div><h1>Mission overview</h1></div><div className={styles.headerActions}><span className={styles.zoneTag}><span/> {ares.objectives.briefingComplete ? 'HABITAT STABLE' : 'POWER FAULT OPEN'}</span><button className={styles.colonyButton} onClick={() => onNavigate('exploration')}><ChevronLeft size={15}/> Return to habitat</button></div></header>
    <div className={styles.colonyLead}><div><span className={styles.kicker}>ELYSIUM PLANITIA · SOL {String(mission.day).padStart(3, '0')}</span><h2>One life. <em>A whole world.</em></h2><p>Every reading below comes from your shared mission simulation. Repairs, EVA samples, and construction change these reserves in real time.</p></div><div className={styles.colonyComms}><Radio size={17}/><span><b>EARTH UPLINK</b><small>DELAYED · 14 MIN 32 SEC</small></span></div></div>
    <div className={styles.colonyKpis}>
      <ColonyResource label="POWER RESERVE" value={Math.round(mission.resources.power)} unit="kWh" icon={<Zap size={16}/>} percent={mission.resources.power}/>
      <ColonyResource label="WATER" value={Math.round(ares.inventory.water)} unit="L" icon={<Droplets size={16}/>} percent={ares.inventory.water}/>
      <ColonyResource label="OXYGEN RESERVE" value={Math.round(mission.resources.lifeSupport)} unit="%" icon={<Wind size={16}/>} percent={mission.resources.lifeSupport}/>
      <ColonyResource label="FOOD STORES" value={Math.round(mission.resources.food)} unit="kg" icon={<Leaf size={16}/>} percent={mission.resources.food}/>
    </div>
    <div className={styles.colonyGrid}>
      <section className={styles.buildingPanel}><div className={styles.sectionHead}><div><span className={styles.kicker}>INFRASTRUCTURE / 04 INITIAL ASSETS</span><h2>Building status</h2></div><span className={styles.solTag}>SOL {String(mission.day).padStart(3, '0')}</span></div>
        <div className={styles.buildingList}>{buildings.map(({ id, name, descriptor, status, icon: Icon, output }) => <button className={`${styles.building} ${selectedBuilding === id ? styles.buildingSelected : ''}`} key={id} onClick={() => setSelectedBuilding(id)}><span className={styles.buildingIcon}><Icon size={17}/></span><span className={styles.buildingCopy}><b>{name}</b><small>{descriptor}</small></span><span className={`${styles.status} ${status === 'operational' ? styles.statusGood : status === 'damaged' ? styles.statusWarn : styles.statusOff}`}>{status}</span><span className={styles.buildingOutput}>{output}</span></button>)}</div>
        {selected && <div className={styles.buildingDetail}><span className={styles.kicker}>FACILITY REPORT / {selected.descriptor}</span><b>{selected.name}</b><p>{selected.detail}</p></div>}
        <button className={styles.buildButton} disabled={!canBuild} onClick={buildGreenhouse}><Construction size={15}/>{ares.buildings.greenhouse === 'operational' ? 'Greenhouse online' : 'Construct hydroponic greenhouse'}<span>{ares.buildings.greenhouse === 'operational' ? 'BUILT' : '4 MIN · 1 ALLOY · 14 kWh'}</span></button>
        {!canBuild && ares.buildings.greenhouse !== 'operational' && <small className={styles.buildHint}>Insufficient inventory or power for construction.</small>}
      </section>
      <section className={styles.colonySide}>
        <div className={styles.energyCard}><div className={styles.sectionHead}><div><span className={styles.kicker}>MICROGRID / CURRENT SOL</span><h2>Energy balance</h2></div><Zap size={17}/></div><div className={styles.energyBalance}><span><small>PRODUCTION</small><b>{production}<i>kWh</i></b></span><span className={styles.energySign}>−</span><span><small>CONSUMPTION</small><b>{consumption}<i>kWh</i></b></span></div><div className={`${styles.netEnergy} ${netEnergy >= 0 ? styles.netPositive : styles.netNegative}`}><span>{netEnergy >= 0 ? 'SURPLUS' : 'DEFICIT'}</span><b>{netEnergy >= 0 ? '+' : '−'}{Math.abs(netEnergy)} kWh / sol</b></div><small className={styles.cardNote}>Array output updates after the power relay repair.</small></div>
        <div className={styles.alertCard}><div className={styles.sectionHead}><div><span className={styles.kicker}>OPERATIONS / LIVE</span><h2>Colony alerts</h2></div><span className={styles.alertCount}>{Number(ares.buildings.solarFarm !== 'operational') + Number(mission.resources.power < 25) + Number(mission.resources.lifeSupport < 30)}</span></div>
          {ares.buildings.solarFarm !== 'operational' && <AlertLine tone="warn" title="Power control damaged" detail="Solar farm at emergency output. Repair relay in the habitat."/>}
          {mission.resources.power < 25 && <AlertLine tone="warn" title="Power reserve low" detail="Reduce non-essential draw or restore solar generation."/>}
          {mission.resources.lifeSupport < 30 && <AlertLine tone="warn" title="Oxygen reserve critical" detail="Life support is shared with the astronaut suit."/>}
          {ares.buildings.solarFarm === 'operational' && mission.resources.power >= 25 && mission.resources.lifeSupport >= 30 && <AlertLine tone="good" title="No critical colony alerts" detail="Life support and energy systems are within safe margins."/>}
        </div>
      </section>
    </div>
    <div className={styles.inventoryStrip}><span><Package size={15}/> INVENTORY</span><b>{ares.inventory.minerals} <small>MINERALS</small></b><b>{ares.inventory.alloys} <small>ALLOYS</small></b><b>{Math.round(ares.inventory.water)} <small>L WATER</small></b><button onClick={() => onNavigate('exploration')}>EXPLORE TO COLLECT <ArrowRight size={13}/></button></div>
  </section>
}

function SurvivalMeter({ label, value, icon, warning }: { label: string; value: number; icon: ReactNode; warning: boolean }) {
  return <div className={`${styles.meter} ${warning ? styles.meterWarning : ''}`} aria-label={`${label} ${accessiblePercent(value)}`}><span className={styles.meterIcon}>{icon}</span><span className={styles.meterValue}>{Math.round(value)}<small>%</small></span><span className={styles.meterLabel}>{label}</span><span className={styles.meterTrack}><i style={{ width: `${clamp(value)}%` }}/></span></div>
}

function ColonyResource({ label, value, unit, icon, percent }: { label: string; value: number; unit: string; icon: ReactNode; percent: number }) {
  const critical = percent < 25
  return <div className={`${styles.resourceCard} ${critical ? styles.resourceCritical : ''}`}><span className={styles.resourceIcon}>{icon}</span><span className={styles.resourceValue}>{value}<small>{unit}</small></span><span className={styles.resourceLabel}>{label}</span><span className={styles.resourceTrack}><i style={{ width: `${clamp(percent)}%` }}/></span></div>
}

function AlertLine({ tone, title, detail }: { tone: 'warn' | 'good'; title: string; detail: string }) {
  return <div className={`${styles.alertLine} ${tone === 'warn' ? styles.alertWarn : styles.alertGood}`}><span/><span><b>{title}</b><small>{detail}</small></span></div>
}

function ActivityIcon() { return <Gauge size={15}/> }
