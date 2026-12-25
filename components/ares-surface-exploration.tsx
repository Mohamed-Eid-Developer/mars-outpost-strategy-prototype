'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleHelp, Compass, Crosshair, House, Package, Radio, Shield, Wind } from 'lucide-react'
import type { MissionState } from '@/lib/mission'
import { capped } from '@/lib/mission'
import type { SurfaceExploration } from '@/lib/ares-simulation'
import { AresMarsWorld } from '@/components/ares-mars-world'
import styles from './ares-surface-exploration.module.css'

const steps: { key: keyof SurfaceExploration; label: string }[] = [
  { key: 'landerExited', label: 'Exit the spacecraft' },
  { key: 'landingSiteExplored', label: 'Explore the landing site' },
  { key: 'habitatApproached', label: 'Approach the habitat' },
  { key: 'oxygenGeneratorInspected', label: 'Inspect the oxygen generator' },
  { key: 'resourceSampleCollected', label: 'Collect Martian resources' },
  { key: 'returnedToHabitat', label: 'Return to the habitat' },
  { key: 'missionComplete', label: 'Complete the mission' },
]

const habitat = { x: 8, z: -5 }
const generator = { x: 9, z: -3 }
const sample = { x: -7, z: -4 }
const distance = (point: { x: number; z: number }, target: { x: number; z: number }) => Math.hypot(point.x - target.x, point.z - target.z)

type Props = { mission: MissionState; onUpdate: (update: (current: MissionState) => MissionState) => void; onNavigate: (screen: 'exploration' | 'colony') => void }

export function AresSurfaceExploration({ mission, onUpdate, onNavigate }: Props) {
  const { surface } = mission.ares
  const [message, setMessage] = useState(() => surface.missionComplete ? 'Mission complete. Survey data, oxygen reserve, and collected minerals are all recorded in colony control.' : surface.resourceSampleCollected ? 'Sample secured: +3 minerals added to the shared colony inventory. Return to the habitat.' : surface.oxygenGeneratorInspected ? 'Generator inspection complete. Six points of oxygen reserve are now shared with the habitat.' : surface.landerExited ? 'EVA started. Use WASD to survey the site; the habitat is east of the lander.' : 'The lander is secure. Cycle the hatch to begin your EVA.')
  const [reducedMotion, setReducedMotion] = useState(false)
  const facing = surface.facing
  const actor = surface.position
  const completed = steps.filter(({ key }) => surface[key]).length
  const actorPosition: [number, number, number] = useMemo(() => [actor.x, 0, actor.z], [actor.x, actor.z])

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(preference.matches)
    sync()
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [])

  const apply = useCallback((change: (current: MissionState) => MissionState) => onUpdate(change), [onUpdate])

  const move = useCallback((dx: number, dz: number) => {
    if (mission.paused || mission.status !== 'active' || !surface.landerExited || surface.missionComplete) return
    const next = { x: Math.max(-18, Math.min(18, actor.x + dx)), z: Math.max(-16, Math.min(16, actor.z + dz)) }
    const nextSurface = { ...surface, position: next, facing: dx !== 0 ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : dz !== 0 ? (dz > 0 ? Math.PI : 0) : surface.facing }
    const explored = !surface.landingSiteExplored && distance(next, { x: 0, z: 0 }) >= 6
    const approached = surface.landingSiteExplored && !surface.habitatApproached && distance(next, habitat) <= 2.5
    if (explored) {
      nextSurface.landingSiteExplored = true
      setMessage('Landing site surveyed. The habitat is marked on your suit compass.')
    }
    if (approached) {
      nextSurface.habitatApproached = true
      setMessage('Habitat reached. The oxygen generator is ready for inspection.')
    }
    apply((current) => ({ ...current, ares: { ...current.ares, surface: nextSurface, survival: { ...current.ares.survival, energy: Math.max(0, current.ares.survival.energy - 0.04), oxygen: Math.max(0, current.ares.survival.oxygen - 0.03) } }, events: explored || approached ? [{ day: current.day, title: explored ? 'Landing site survey logged' : 'Habitat reached', detail: explored ? 'The astronaut mapped the Elysium landing zone from the surface.' : 'The habitat and oxygen generator are within EVA reach.', kind: 'action' }, ...current.events] : current.events }))
  }, [actor.x, actor.z, apply, mission.paused, mission.status, surface])

  const interact = useCallback(() => {
    if (mission.paused || mission.status !== 'active' || surface.missionComplete) return
    const here = surface.position
    const landerDistance = distance(here, { x: -2, z: 0 })
    const habitatDistance = distance(here, habitat)
    const generatorDistance = distance(here, generator)
    const sampleDistance = distance(here, sample)

    if (!surface.landerExited && landerDistance <= 3.1) {
      apply((current) => ({ ...current, ares: { ...current.ares, zone: 'surface', surface: { ...current.ares.surface, landerExited: true } } }))
      setMessage('EVA started. Use WASD to survey the site; the habitat is east of the lander.')
      return
    }
    if (surface.habitatApproached && !surface.oxygenGeneratorInspected && generatorDistance <= 2.5) {
      apply((current) => ({ ...current, resources: capped({ ...current.resources, lifeSupport: current.resources.lifeSupport + 6 }), ares: { ...current.ares, surface: { ...current.ares.surface, oxygenGeneratorInspected: true } }, events: [{ day: current.day, title: 'Oxygen generator inspected', detail: 'Generator telemetry verified; +6 oxygen reserve credited to the habitat.', kind: 'action' }, ...current.events] }))
      setMessage('Generator inspection complete. Six points of oxygen reserve are now shared with the habitat.')
      return
    }
    if (surface.oxygenGeneratorInspected && !surface.resourceSampleCollected && sampleDistance <= 2.4) {
      apply((current) => ({ ...current, ares: { ...current.ares, surface: { ...current.ares.surface, resourceSampleCollected: true }, inventory: { ...current.ares.inventory, minerals: current.ares.inventory.minerals + 3 } }, events: [{ day: current.day, title: 'Martian resource sample secured', detail: '+3 minerals added directly to colony storage from the surface EVA.', kind: 'action' }, ...current.events] }))
      setMessage('Sample secured: +3 minerals added to the shared colony inventory. Return to the habitat.')
      return
    }
    if (surface.resourceSampleCollected && habitatDistance <= 2.8) {
      apply((current) => ({ ...current, ares: { ...current.ares, zone: 'habitat', surface: { ...current.ares.surface, returnedToHabitat: true, missionComplete: true }, objectives: { ...current.ares.objectives, briefingComplete: true } }, xp: current.xp + 150, events: [{ day: current.day, title: 'MISSION 01 · FIRST STEPS ON MARS', detail: 'Exited the lander · surveyed Elysium · inspected oxygen systems · secured a regolith sample · returned to habitat.', kind: 'action' }, ...current.events] }))
      setMessage('Mission complete. Survey data, oxygen reserve, and collected minerals are all recorded in colony control.')
      return
    }
    if (!surface.landerExited && landerDistance > 3.1) setMessage('Move closer to the lander hatch before cycling the EVA airlock.')
    else if (!surface.habitatApproached) setMessage('Survey the landing site, then approach the habitat marker to the east.')
    else if (!surface.oxygenGeneratorInspected) setMessage('Move close to the oxygen generator beside the habitat and press E to inspect it.')
    else if (!surface.resourceSampleCollected) setMessage('The marked regolith sample sits west of the lander. Approach it and press E to collect it.')
    else setMessage('Return to the habitat airlock and press E to complete the mission.')
  }, [apply, mission.paused, mission.status, surface])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLButtonElement) return
      const key = event.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        event.preventDefault()
        const direction: Record<string, [number, number]> = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] }
        const [dx, dz] = direction[key]
        move(dx * 1.25, dz * 1.25)
      } else if (key === 'e' && !event.repeat) {
        event.preventDefault()
        interact()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [interact, move])

  const prompt = !surface.landerExited ? distance(actor, { x: -2, z: 0 }) <= 3.1 ? 'E  CYCLE LANDER HATCH' : 'APPROACH LANDER' : surface.resourceSampleCollected ? distance(actor, habitat) <= 2.8 ? 'E  COMPLETE MISSION' : 'RETURN TO HABITAT' : !surface.oxygenGeneratorInspected && surface.habitatApproached ? distance(actor, generator) <= 2.5 ? 'E  INSPECT OXYGEN GENERATOR' : 'GENERATOR / NEAR HABITAT' : surface.oxygenGeneratorInspected ? distance(actor, sample) <= 2.4 ? 'E  COLLECT REGOLITH SAMPLE' : 'REGOLITH / WEST OF LANDER' : surface.habitatApproached ? 'APPROACH GENERATOR' : 'SURVEY LANDING SITE'

  return <section className={styles.mission} aria-label="Mission 01, first steps on Mars">
    <div className={styles.world}>
      <AresMarsWorld interactive playerPosition={actorPosition} facing={facing} reducedMotion={reducedMotion} className={styles.canvas} />
      <div className={styles.worldTop}><div><span className={styles.live} /> MISSION 01 <b>/ FIRST STEPS ON MARS</b></div><button type="button" onClick={() => onNavigate('colony')}><House size={14} /> COLONY CONTROL <ArrowRight size={13} /></button></div>
      <div className={styles.worldReadout}><Crosshair size={13} /><span>ELYSIUM PLANITIA</span><b>{actor.x.toFixed(0)} / {actor.z.toFixed(0)}</b></div>
      <div className={styles.worldPrompt} aria-live="polite"><span>{prompt}</span><small>{message}</small></div>
      <div className={styles.worldLegend}><span><i className={styles.legendLander} /> ARES-1</span><span><i className={styles.legendHabitat} /> HABITAT</span><span><i className={styles.legendSample} /> SAMPLE SITE</span></div>
      <div className={styles.cameraNote}><Compass size={13} /> WASD MOVE <b>·</b> MOUSE ORBIT <b>·</b> E INTERACT</div>
      <div className={styles.dpad} aria-label="Touch movement controls">
        <button aria-label="Move north" onClick={() => move(0, -1.25)}><ArrowLeft className={styles.north} size={17} /></button>
        <button aria-label="Move west" onClick={() => move(-1.25, 0)}><ArrowLeft size={17} /></button>
        <span aria-hidden="true"><Crosshair size={14} /></span>
        <button aria-label="Move east" onClick={() => move(1.25, 0)}><ArrowRight size={17} /></button>
        <button aria-label="Move south" onClick={() => move(0, 1.25)}><ArrowRight className={styles.south} size={17} /></button>
      </div>
    </div>
    <aside className={styles.objectivePanel}>
      <div className={styles.panelKicker}>FLIGHT PLAN / SOL {String(mission.day).padStart(3, '0')}</div>
      <h2>First steps<br /><em>on Mars.</em></h2>
      <div className={styles.progressLine}><span style={{ width: `${completed / steps.length * 100}%` }} /></div>
      <div className={styles.stepCount}>{String(completed).padStart(2, '0')} <span>/ {steps.length} OBJECTIVES</span></div>
      <ol className={styles.objectives}>{steps.map(({ key, label }, index) => <li className={surface[key] ? styles.done : ''} key={key}><span>{surface[key] ? <Check size={13} /> : String(index + 1).padStart(2, '0')}</span><b>{label}</b></li>)}</ol>
      <div className={styles.contextCard}>
        <div className={styles.contextIcon}>{surface.resourceSampleCollected ? <Package size={16} /> : surface.habitatApproached ? <Wind size={16} /> : <CircleHelp size={16} />}</div>
        <div><strong>{surface.missionComplete ? 'EVA DEBRIEF COMPLETE' : surface.resourceSampleCollected ? 'SAMPLE IN STORAGE' : surface.habitatApproached ? 'HABITAT SYSTEMS' : 'EVA FIELD NOTE'}</strong><p>{surface.missionComplete ? 'Your collection and generator telemetry are shared with colony command.' : surface.resourceSampleCollected ? `${mission.ares.inventory.minerals} minerals available to the outpost. Return to the habitat to close the EVA.` : surface.habitatApproached ? 'The generator sits beside the habitat entry. Its readings directly affect the oxygen reserve.' : 'Reach the habitat to inspect the oxygen generator. Your regolith sample is waiting west of the lander.'}</p></div>
      </div>
      <div className={styles.sharedInventory}><Package size={15} /><span>SHARED COLONY INVENTORY</span><b>{mission.ares.inventory.minerals} <small>MIN</small></b><b>{Math.round(mission.resources.lifeSupport)} <small>O₂</small></b></div>
      {surface.missionComplete && <div className={styles.complete}><Shield size={15} /><span><b>MISSION COMPLETE</b><small>+150 commander XP · resources transferred</small></span></div>}
      <button className={styles.actionButton} type="button" onClick={interact} disabled={mission.paused || mission.status !== 'active' || surface.missionComplete}><Radio size={15} />{prompt}</button>
      <p className={styles.controlsNote}><Wind size={13} /> EVA oxygen and energy are shared with survival systems.</p>
    </aside>
  </section>
}
