'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Sky } from '@react-three/drei'
import { Component, Suspense, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { AresAstronaut } from '@/components/ares-astronaut'
import { MarsHabitat, MarsLander, MarsRidgeRange, MarsRockField, MarsTerrain, OxygenGenerator, ResourceSample } from '@/components/ares-mars-environment'
import { marsTerrainHeight } from '@/lib/mars-terrain'

function Scene({ interactive, playerPosition = [0, 0, 0] as [number, number, number], facing = 0, reducedMotion = false, moving = false, running = false, jumpTrigger = 0, sampleCollected = false }: { interactive: boolean; playerPosition?: [number, number, number]; facing?: number; reducedMotion?: boolean; moving?: boolean; running?: boolean; jumpTrigger?: number; sampleCollected?: boolean }) {
  const controls = useRef<{ target: THREE.Vector3; update: () => void } | null>(null)
  const camera = useRef<THREE.PerspectiveCamera>(null)
  const dustRef = useRef<THREE.Points>(null)
  const followTarget = useMemo(() => new THREE.Vector3(), [])
  const initialTarget = useRef(true)
  const dustPositions = useMemo(() => {
    const points = new Float32Array(420 * 3)
    for (let index = 0; index < 420; index += 1) {
      points[index * 3] = Math.sin(index * 16.73) * 34
      points[index * 3 + 1] = 0.25 + Math.abs(Math.cos(index * 7.21)) * 7.5
      points[index * 3 + 2] = Math.cos(index * 9.37) * 32
    }
    return points
  }, [])

  useFrame((state, delta) => {
    if (!interactive && !reducedMotion && camera.current) {
      camera.current.position.x = THREE.MathUtils.damp(camera.current.position.x, 4 + Math.sin(state.clock.elapsedTime * 0.12) * 1.2, 0.18, delta)
    }
    if (interactive && controls.current && camera.current) {
      const terrainY = marsTerrainHeight(playerPosition[0], playerPosition[2])
      followTarget.set(playerPosition[0], terrainY + 1.12, playerPosition[2])
      if (initialTarget.current) {
        controls.current.target.copy(followTarget)
        initialTarget.current = false
      } else {
        controls.current.target.lerp(followTarget, 1 - Math.exp(-6.5 * delta))
      }
      controls.current.update()
      const minimumCameraY = marsTerrainHeight(camera.current.position.x, camera.current.position.z) + 1.15
      if (camera.current.position.y < minimumCameraY) {
        camera.current.position.y = minimumCameraY
        controls.current.update()
      }
    }
    if (!reducedMotion && dustRef.current) dustRef.current.rotation.y += delta * 0.009
  })

  const terrainPosition: [number, number, number] = [playerPosition[0], marsTerrainHeight(playerPosition[0], playerPosition[2]), playerPosition[2]]

  return (
    <>
      <color attach="background" args={['#704b3c']} />
      <fog attach="fog" args={['#a2765e', 34, 112]} />
      <Sky distance={180} sunPosition={[-24, 9, 12]} turbidity={15} rayleigh={1.1} mieCoefficient={0.009} mieDirectionalG={0.84} />
      <ambientLight intensity={0.42} color="#f1d2b1" />
      <hemisphereLight args={['#f2b88a', '#482c25', 0.52]} />
      <directionalLight
        position={[-18, 24, 8]}
        intensity={3.1}
        color="#ffd2a0"
        castShadow
        shadow-mapSize-width={1536}
        shadow-mapSize-height={1536}
        shadow-camera-far={90}
        shadow-camera-left={-42}
        shadow-camera-right={42}
        shadow-camera-top={42}
        shadow-camera-bottom={-42}
        shadow-bias={-0.00018}
        shadow-normalBias={0.025}
      />
      <Suspense fallback={<mesh rotation-x={-Math.PI / 2} position={[0, -0.3, 0]} receiveShadow><planeGeometry args={[128, 128]} /><meshStandardMaterial color="#895241" roughness={1} /></mesh>}>
        <MarsTerrain />
      </Suspense>
      <MarsRidgeRange />
      <MarsLander position={[-2, 0, 0]} />
      <MarsHabitat />
      <OxygenGenerator />
      <ResourceSample collected={sampleCollected} />
      <MarsRockField />
      <AresAstronaut position={terrainPosition} rotation={facing} moving={moving} running={running} jumpTrigger={jumpTrigger} />
      <points ref={dustRef} visible={!reducedMotion}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dustPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#edbd98" size={0.045} transparent opacity={0.34} sizeAttenuation depthWrite={false} />
      </points>
      <OrbitControls
        ref={controls as never}
        makeDefault
        enabled={interactive}
        enablePan={false}
        enableDamping
        dampingFactor={0.085}
        rotateSpeed={0.48}
        minDistance={5.5}
        maxDistance={19}
        minPolarAngle={0.28}
        maxPolarAngle={1.49}
      />
    </>
  )
}

type SceneBoundaryProps = { fallback: ReactNode; children: ReactNode }

class SceneErrorBoundary extends Component<SceneBoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

function SceneFallback({ interactive, playerPosition, sampleCollected }: { interactive: boolean; playerPosition: [number, number, number]; sampleCollected: boolean }) {
  const [x, , z] = playerPosition
  const playerStyle = { position: 'absolute' as const, left: `${50 + x / 36 * 42}%`, top: `${50 + z / 32 * 38}%`, width: 16, height: 22, background: '#e5d7bf', clipPath: 'polygon(50% 0, 100% 100%, 50% 76%, 0 100%)', transform: 'translate(-50%, -50%)' }
  const landmarkStyle = { position: 'absolute' as const, width: 11, height: 11, border: '2px solid #dfaa70', borderRadius: '50%', background: '#221812', transform: 'translate(-50%, -50%)' }
  return <div role={interactive ? 'img' : undefined} aria-hidden={interactive ? undefined : true} aria-label={interactive ? 'Simplified Mars surface view with lander, habitat, astronaut and resource site; 3D graphics are unavailable.' : undefined} style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: "#301d1a url('/ares-mars-landing.png') center / cover no-repeat" }}>
    {interactive && <>
      <span aria-hidden="true" style={{ ...landmarkStyle, left: '45%', top: '49%' }} />
      <span aria-hidden="true" style={{ ...landmarkStyle, left: '72%', top: '35%', borderColor: '#d2d8d0' }} />
      {!sampleCollected && <span aria-hidden="true" style={{ ...landmarkStyle, left: '32%', top: '40%', width: 8, height: 8, borderColor: '#e4a460', boxShadow: '0 0 14px #d96e31' }} />}
      <span aria-hidden="true" style={playerStyle} />
    </>}
  </div>
}

export function AresMarsWorld({ interactive = false, playerPosition, facing = 0, className, reducedMotion = false, moving = false, running = false, jumpTrigger = 0, sampleCollected = false }: { interactive?: boolean; playerPosition?: [number, number, number]; facing?: number; className?: string; reducedMotion?: boolean; moving?: boolean; running?: boolean; jumpTrigger?: number; sampleCollected?: boolean }) {
  const currentPosition = playerPosition ?? [0, 0, 0]
  const terrainPosition: [number, number, number] = [currentPosition[0], marsTerrainHeight(currentPosition[0], currentPosition[2]), currentPosition[2]]
  const cameraPosition: [number, number, number] = interactive ? [0, 8, 16] : [4, 7, 18]
  const fallback = <SceneFallback interactive={interactive} playerPosition={currentPosition} sampleCollected={sampleCollected} />

  return <div className={className} aria-hidden={interactive ? undefined : true}>
    <SceneErrorBoundary fallback={fallback}>
      <Canvas
        style={{ display: 'block', width: '100%', height: '100%' }}
        shadows
        dpr={[1, 1.35]}
        camera={{ position: cameraPosition, fov: 48, near: 0.1, far: 180 }}
        gl={{ antialias: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping
          gl.toneMappingExposure = 1.08
          gl.shadowMap.type = THREE.PCFSoftShadowMap
        }}
      >
        <Scene interactive={interactive} playerPosition={terrainPosition} facing={facing} reducedMotion={reducedMotion} moving={moving} running={running} jumpTrigger={jumpTrigger} sampleCollected={sampleCollected} />
      </Canvas>
    </SceneErrorBoundary>
  </div>
}
