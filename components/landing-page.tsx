'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Crosshair, Orbit, Radio, ShieldCheck, Volume2, VolumeX } from 'lucide-react'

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
  const videoRef = useRef<HTMLVideoElement>(null)
  const replayTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [soundEnabled, setSoundEnabled] = useState(false)

  useEffect(() => () => {
    if (replayTimeout.current) clearTimeout(replayTimeout.current)
  }, [])

  const holdFinalShot = () => {
    replayTimeout.current = setTimeout(() => {
      const video = videoRef.current
      if (!video) return
      video.currentTime = 0
      void video.play().catch(() => undefined)
    }, 1500)
  }

  return (
    <main className="ares-landing">
      <section className="ares-hero" aria-labelledby="hero-title">
        <video
          ref={videoRef}
          className="ares-hero-video"
          src="/ares-mission-hero.mp4"
          autoPlay
          muted={!soundEnabled}
          playsInline
          preload="auto"
          aria-hidden="true"
          tabIndex={-1}
          onEnded={holdFinalShot}
        />
        <div className="ares-hero-shade" aria-hidden="true" />
        <button
          className="ares-sound-toggle"
          type="button"
          aria-label={soundEnabled ? 'Mute Sound' : 'Enable Sound'}
          aria-pressed={soundEnabled}
          data-tooltip={soundEnabled ? 'Mute Sound' : 'Enable Sound'}
          onClick={() => {
            const nextSoundEnabled = !soundEnabled
            if (videoRef.current) videoRef.current.muted = !nextSoundEnabled
            setSoundEnabled(nextSoundEnabled)
          }}
        >
          {soundEnabled ? <Volume2 size={19} aria-hidden="true" /> : <VolumeX size={19} aria-hidden="true" />}
        </button>
        <header className="ares-nav">
          <Link className="ares-brand" href="/" aria-label="ARES Mission Control home">
            <span className="ares-brand-mark"><Crosshair size={20} /></span>
            <span>ARES <small>MISSION CONTROL</small></span>
          </Link>
        </header>

        <div className="ares-hero-copy">
          <div className="mission-badge">HUMANITY&apos;S NEXT FRONTIER — MARS</div>
          <h1 id="hero-title">ARES: MISSION CONTROL</h1>
          <p className="ares-tagline">A New World. A New Beginning.</p>
          <p className="ares-description">Lead your mission on Mars. Explore the unknown, survive the harsh environment, and build humanity&apos;s next home.</p>
          <div className="ares-actions">
            <Link className="btn-primary btn-large ares-start" href="/mission?new=1">START MISSION <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
        </div>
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
