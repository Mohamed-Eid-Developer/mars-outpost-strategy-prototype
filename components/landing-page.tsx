'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowRight, Crosshair, Orbit, Radio, Rocket, ShieldCheck, RotateCcw } from 'lucide-react'
import { clearLocalMissionSave, readLocalMissionSave } from '@/lib/local-mission-save'
import { AresMarsWorld } from '@/components/ares-mars-world'

const features = [
  {
    number: '01',
    title: 'SPACE EXPLORATION',
    description: 'Explore mysterious planets, discover new environments, and experience the unknown.',
    className: 'feature-exploration',
    Icon: Orbit,
  },
  {
    number: '02',
    title: 'ASTRONAUT LIFE',
    description: 'Experience the challenges and responsibilities of living and working in space.',
    className: 'feature-astronaut',
    Icon: ShieldCheck,
  },
  {
    number: '03',
    title: 'MISSION CONTROL',
    description: 'Manage missions, track progress, and save your exploration records.',
    className: 'feature-control',
    Icon: Radio,
  },
]

export default function LandingPage() {
  const [hasSave, setHasSave] = useState(false)
  const [status, setStatus] = useState('')
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    setHasSave(Boolean(readLocalMissionSave()?.mission))
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(preference.matches)
    sync()
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [])

  const resetProgress = () => {
    if (!window.confirm('Reset all saved ARES mission progress on this device? This cannot be undone.')) return
    clearLocalMissionSave()
    setHasSave(false)
    setStatus('Saved mission progress has been reset on this device.')
  }

  return (
    <main className="ares-landing">
      <section className="ares-hero" aria-labelledby="hero-title">
        <div className="ares-hero-art" aria-hidden="true" />
        <AresMarsWorld className="ares-hero-world" reducedMotion={reducedMotion} />
        <div className="ares-hero-shade" aria-hidden="true" />
        <header className="ares-nav">
          <Link className="ares-brand" href="/" aria-label="ARES Mission Control home">
            <span className="ares-brand-mark"><Crosshair size={20} /></span>
            <span>ARES <small>MISSION CONTROL</small></span>
          </Link>
          <div className="ares-nav-status"><span className="badge-dot" /> EXPEDITION SIGNAL ACTIVE</div>
          <Link className="ares-nav-link" href="/mission?new=1">NEW MISSION <ArrowRight size={14} /></Link>
        </header>

        <div className="ares-hero-copy">
          <div className="mission-badge"><span className="badge-dot" /> HUMANITY&apos;S NEXT FRONTIER <span>—</span> MARS</div>
          <h1 id="hero-title">ARES:<br /><span>MISSION CONTROL</span></h1>
          <p className="ares-tagline">Beyond Earth. Beyond Limits.<br />Your Mission Begins Here.</p>
          <p className="ares-description">Step into the life of an astronaut. Explore unknown planets, manage your space missions, survive extreme environments, and build your legacy among the stars.</p>
          <div className="ares-actions">
            <Link className="btn-primary btn-large ares-start" href="/mission?new=1"><Rocket size={17} /> START MISSION <ArrowRight size={16} /></Link>
            <a className="btn-ghost btn-large ares-explore" href="#features">EXPLORE THE UNIVERSE <ArrowDown size={15} /></a>
            {hasSave && <Link className="ares-continue" href="/mission?continue=1"><RotateCcw size={15} /> CONTINUE MISSION</Link>}
            {hasSave && <button className="ares-reset" type="button" onClick={resetProgress}>RESET PROGRESS</button>}
          </div>
          <div className="ares-transmission"><span className="signal-dot" /> MARS EXPEDITION <b>·</b> ELYSIUM PLANITIA <b>·</b> FLIGHT 01</div>
          {status && <p className="sr-only" role="status">{status}</p>}
        </div>

        <div className="ares-hero-caption" aria-hidden="true"><span>FIG 01 / A NEW WORLD</span><span>18° 24′ 14″ N<br />77° 31′ 08″ E</span></div>
        <a className="ares-scroll-cue" href="#features" aria-label="Scroll to game features"><span /> SCROLL TO EXPLORE</a>
      </section>

      <section className="ares-features" id="features" aria-labelledby="features-title">
        <div className="ares-features-heading">
          <div>
            <div className="eyebrow orange-text">YOUR FRONTIER IS WAITING</div>
            <h2 id="features-title">A life among the stars.</h2>
          </div>
          <p>One crew. An unforgiving planet. A future shaped by every choice.</p>
        </div>
        <div className="ares-feature-grid">
          {features.map(({ number, title, description, className, Icon }) => (
            <article className={`ares-feature-card ${className}`} key={title}>
              <div className="ares-feature-art" aria-hidden="true" />
              <div className="ares-feature-content">
                <div className="ares-feature-top"><span>{number} / ARES PROGRAM</span><Icon size={18} /></div>
                <div><h3>{title}</h3><p>{description}</p></div>
              </div>
            </article>
          ))}
        </div>
        <footer className="ares-footer"><span>ARES: MISSION CONTROL</span><span>BUILT FOR THE UNKNOWN <b>·</b> EST. 2041</span></footer>
      </section>
    </main>
  )
}
