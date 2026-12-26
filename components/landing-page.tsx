'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Crosshair, Volume2, VolumeX } from 'lucide-react'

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
          <p className="ares-description">Explore Mars, secure your first sample, and keep your crew alive.</p>
          <div className="ares-actions">
            <Link className="btn-primary btn-large ares-start" href="/mission?new=1">START MISSION <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
        </div>
      </section>
    </main>
  )
}
