'use client'

import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Sparkles } from '@react-three/drei'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'

function Terrain() {
  const geometry = useMemo(() => {
    const terrain = new THREE.PlaneGeometry(100, 100, 110, 110)
    const positions = terrain.attributes.position
    for (let index = 0; index < positions.count; index += 1) {
      const x = positions.getX(index)
      const y = positions.getY(index)
      positions.setZ(index, Math.sin(x * 0.15) * 0.16 + Math.cos(y * 0.11) * 0.13 + Math.sin((x + y) * 0.055) * 0.27)
    }
    terrain.computeVertexNormals()
    return terrain
  }, [])

  return <mesh geometry={geometry} rotation-x={-Math.PI / 2} receiveShadow>
    <meshStandardMaterial color="#724339" roughness={1} flatShading />
  </mesh>
}

function Lander({ position = [0, 0, 0] as [number, number, number] }: { position?: [number, number, number] }) {
  return <group position={position}>
    <mesh position={[0, 2.15, 0]} castShadow><cylinderGeometry args={[1.08, 1.28, 1.65, 8]} /><meshStandardMaterial color="#aab1ae" metalness={0.58} roughness={0.4} /></mesh>
    <mesh position={[0, 3.1, 0]} castShadow><coneGeometry args={[1.08, 0.55, 8]} /><meshStandardMaterial color="#d4d6cf" metalness={0.5} roughness={0.36} /></mesh>
    <mesh position={[0, 1.27, 0]}><cylinderGeometry args={[0.42, 0.62, 0.35, 12]} /><meshStandardMaterial color="#4a5150" metalness={0.75} roughness={0.3} /></mesh>
    {[[-1.05, -1.05], [1.05, -1.05], [-1.05, 1.05], [1.05, 1.05]].map(([x, z], index) => <group key={index}>
      <mesh position={[x * 0.7, 0.68, z * 0.7]} rotation-z={x * 0.18} castShadow><cylinderGeometry args={[0.055, 0.075, 1.4, 6]} /><meshStandardMaterial color="#858d88" metalness={0.72} roughness={0.35} /></mesh>
      <mesh position={[x, 0.06, z]} castShadow><boxGeometry args={[0.5, 0.09, 0.38]} /><meshStandardMaterial color="#777d77" metalness={0.58} roughness={0.48} /></mesh>
    </group>)}
    <mesh position={[0, 0.95, 0]}><cylinderGeometry args={[0.28, 0.48, 0.28, 12]} /><meshStandardMaterial color="#de824d" emissive="#d14c22" emissiveIntensity={1.7} /></mesh>
    <mesh position={[0, 3.35, 0]}><boxGeometry args={[0.38, 0.13, 0.38]} /><meshStandardMaterial color="#d7a76e" emissive="#c16b35" emissiveIntensity={1.2} /></mesh>
  </group>
}

function Habitat({ position = [8, 0, -5] as [number, number, number] }: { position?: [number, number, number] }) {
  return <group position={position}>
    <mesh position={[0, 1.3, 0]} castShadow><cylinderGeometry args={[1.65, 1.75, 2.6, 12]} /><meshStandardMaterial color="#9da8a5" metalness={0.42} roughness={0.56} /></mesh>
    <mesh position={[0, 2.62, 0]} castShadow><sphereGeometry args={[1.65, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#b9c0b7" metalness={0.35} roughness={0.48} /></mesh>
    <mesh position={[0, 1.15, 1.77]}><boxGeometry args={[0.88, 1.45, 0.12]} /><meshStandardMaterial color="#263d43" emissive="#1d5260" emissiveIntensity={0.7} metalness={0.3} /></mesh>
    <mesh position={[0, 0.14, 0]}><cylinderGeometry args={[2.15, 2.22, 0.22, 12]} /><meshStandardMaterial color="#444b49" metalness={0.5} roughness={0.7} /></mesh>
    <mesh position={[2.55, 0.35, -0.4]} rotation-y={-0.22} castShadow><boxGeometry args={[2.65, 0.08, 1.45]} /><meshStandardMaterial color="#243b45" metalness={0.48} roughness={0.38} /></mesh>
    <mesh position={[2.55, 0.42, -0.4]} rotation-y={-0.22}><boxGeometry args={[2.5, 0.025, 1.31]} /><meshStandardMaterial color="#315c70" metalness={0.34} roughness={0.38} emissive="#18384b" emissiveIntensity={0.28} /></mesh>
    {Array.from({ length: 5 }, (_, index) => <mesh key={index} position={[1.55 + index * 0.5, 0.445, -0.4]} rotation-y={-0.22}><boxGeometry args={[0.025, 0.03, 1.31]} /><meshStandardMaterial color="#b5a16b" metalness={0.3} /></mesh>)}
    <group position={[1.2, 0.1, 1.8]}><mesh position={[0, 0.48, 0]}><cylinderGeometry args={[0.22, 0.27, 0.8, 10]} /><meshStandardMaterial color="#d0b675" metalness={0.35} /></mesh><mesh position={[0, 0.92, 0]}><sphereGeometry args={[0.3, 12, 8]} /><meshStandardMaterial color="#a9b2ab" metalness={0.45} /></mesh></group>
  </group>
}

function Astronaut({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  return <group position={position} rotation-y={rotation}>
    <mesh position={[0, 0.94, 0]} castShadow><capsuleGeometry args={[0.24, 0.5, 5, 10]} /><meshStandardMaterial color="#d7d9d0" roughness={0.77} /></mesh>
    <mesh position={[0, 1.57, 0]} castShadow><sphereGeometry args={[0.29, 14, 12]} /><meshStandardMaterial color="#d7d9d0" roughness={0.63} /></mesh>
    <mesh position={[0, 1.58, 0.24]}><sphereGeometry args={[0.19, 14, 10]} /><meshStandardMaterial color="#547078" metalness={0.45} roughness={0.19} /></mesh>
    <mesh position={[0, 0.94, -0.24]}><boxGeometry args={[0.34, 0.48, 0.16]} /><meshStandardMaterial color="#8d897a" roughness={0.82} /></mesh>
    {[-1, 1].map((side) => <group key={side}>
      <mesh position={[side * 0.31, 0.94, 0]} rotation-z={side * -0.15} castShadow><capsuleGeometry args={[0.085, 0.43, 4, 7]} /><meshStandardMaterial color="#c2c7bf" roughness={0.8} /></mesh>
      <mesh position={[side * 0.14, 0.28, 0]} castShadow><capsuleGeometry args={[0.105, 0.38, 4, 7]} /><meshStandardMaterial color="#b8beb7" roughness={0.82} /></mesh>
      <mesh position={[side * 0.14, 0.07, 0.06]}><boxGeometry args={[0.22, 0.12, 0.34]} /><meshStandardMaterial color="#464b48" roughness={0.85} /></mesh>
    </group>)}
    <mesh position={[0, 1.03, 0.175]}><boxGeometry args={[0.12, 0.09, 0.035]} /><meshStandardMaterial color="#d07842" emissive="#c45a2e" emissiveIntensity={0.6} /></mesh>
  </group>
}

function Rocks() {
  const rocks = useMemo(() => Array.from({ length: 50 }, (_, index) => {
    const angle = index * 2.399
    const radius = 9 + (index % 9) * 2.1
    return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, size: 0.18 + (index % 5) * 0.13, rotate: angle * 1.7 }
  }), [])
  return <group>{rocks.map((rock, index) => <mesh key={index} position={[rock.x, rock.size * 0.38, rock.z]} rotation={[rock.rotate, rock.rotate * 0.7, rock.rotate * 0.2]} castShadow><dodecahedronGeometry args={[rock.size, 0]} /><meshStandardMaterial color={index % 3 === 0 ? '#5e3931' : '#986052'} roughness={1} flatShading /></mesh>)}</group>
}

function MountainRidge() {
  return <group position={[0, -0.1, -29]}>
    {Array.from({ length: 19 }, (_, index) => {
      const x = -33 + index * 3.8
      const height = 4.5 + Math.abs(Math.sin(index * 2.17)) * 8
      return <mesh key={index} position={[x, height / 2, Math.sin(index * 0.7) * 2]} rotation-y={Math.sin(index) * 0.2} castShadow><coneGeometry args={[2.8 + (index % 3) * 0.7, height, 5]} /><meshStandardMaterial color={index % 2 ? '#744b40' : '#895749'} roughness={1} flatShading /></mesh>
    })}
    <group position={[-14, 2, 2]}><mesh position={[0, 1.1, 0]}><cylinderGeometry args={[1.6, 1.8, 2.2, 8]} /><meshStandardMaterial color="#68746f" roughness={0.8} /></mesh><mesh position={[0, 2.25, 0]}><coneGeometry args={[1.65, 0.55, 8]} /><meshStandardMaterial color="#93988c" roughness={0.8} /></mesh><pointLight position={[0, 3, 1]} color="#df915d" intensity={3} distance={8} /></group>
  </group>
}

function Scene({ interactive, playerPosition = [0, 0, 0] as [number, number, number], facing = 0, reducedMotion = false }: { interactive: boolean; playerPosition?: [number, number, number]; facing?: number; reducedMotion?: boolean }) {
  const controls = useRef<{ target: THREE.Vector3; update: () => void } | null>(null)
  const camera = useRef<THREE.PerspectiveCamera>(null)
  const dustRef = useRef<THREE.Points>(null)
  useFrame((_, delta) => {
    if (!interactive && !reducedMotion && camera.current) camera.current.position.x = THREE.MathUtils.damp(camera.current.position.x, 4 + Math.sin(Date.now() * 0.00012) * 1.1, 0.18, delta)
    if (interactive && controls.current) {
      controls.current.target.lerp(new THREE.Vector3(playerPosition[0], 1, playerPosition[2]), 0.08)
      controls.current.update()
    }
    if (!reducedMotion && dustRef.current) dustRef.current.rotation.y += delta * 0.012
  })
  return <>
    <color attach="background" args={['#301d1a']} />
    <fog attach="fog" args={['#4a2c25', 23, 78]} />
    <ambientLight intensity={0.63} color="#dbc2a8" />
    <directionalLight position={[-12, 19, 8]} intensity={3.4} color="#ffd09a" castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-far={60} shadow-camera-left={-30} shadow-camera-right={30} shadow-camera-top={30} shadow-camera-bottom={-30} />
    <hemisphereLight args={['#eca971', '#4a2824', 0.65]} />
    <Terrain />
    <MountainRidge />
    <Lander position={interactive ? [-2, 0, 0] : [-2, 0, 0]} />
    <Habitat />
    <Astronaut position={interactive ? [playerPosition[0], 0, playerPosition[2]] : [0, 0, 0]} rotation={facing} />
    <Rocks />
    <Sparkles count={reducedMotion ? 0 : 75} scale={[48, 11, 48]} size={1.8} speed={0.13} opacity={0.5} color="#efbd8a" position={[0, 4.5, 0]} />
    <points ref={dustRef}><bufferGeometry><bufferAttribute attach="attributes-position" args={[new Float32Array(Array.from({ length: 300 }, (_, i) => i % 3 === 0 ? Math.sin(i * 19.3) * 22 : i % 3 === 1 ? 0.3 + Math.abs(Math.cos(i * 7.1)) * 3 : Math.cos(i * 9.4) * 20)), 3]} /></bufferGeometry><pointsMaterial color="#e6ae81" size={0.055} transparent opacity={reducedMotion ? 0 : 0.34} sizeAttenuation /></points>
    <OrbitControls ref={controls as never} makeDefault enabled={interactive} enablePan={false} minDistance={4} maxDistance={13} minPolarAngle={0.38} maxPolarAngle={1.42} target={playerPosition} />
  </>
}

export function AresMarsWorld({ interactive = false, playerPosition, facing = 0, className, reducedMotion = false }: { interactive?: boolean; playerPosition?: [number, number, number]; facing?: number; className?: string; reducedMotion?: boolean }) {
  const [renderer, setRenderer] = useState<THREE.WebGLRenderer | null>(null)
  const [graphicsFailed, setGraphicsFailed] = useState(false)
  const cameraPosition: [number, number, number] = interactive ? [0, 6, 10] : [4, 6, 14]

  useEffect(() => {
    try {
      setRenderer(new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }))
    } catch {
      setGraphicsFailed(true)
    }
  }, [])

  if (graphicsFailed) return <div className={className} aria-hidden={interactive ? undefined : true} role={interactive ? 'img' : undefined} aria-label={interactive ? 'Mars surface scene unavailable in this browser; mission controls remain available' : undefined} style={{ background: "#301d1a url('/ares-mars-landing.png') center / cover no-repeat" }} />
  if (!renderer) return <div className={className} aria-hidden={interactive ? undefined : true} style={{ background: "#301d1a url('/ares-mars-landing.png') center / cover no-repeat" }} />

  return <div className={className} aria-hidden={interactive ? undefined : true}>
    <Canvas shadows dpr={[1, 1.4]} camera={{ position: cameraPosition, fov: 41 }} gl={() => renderer}>
      <Suspense fallback={null}><Scene interactive={interactive} playerPosition={playerPosition} facing={facing} reducedMotion={reducedMotion} /></Suspense>
    </Canvas>
  </div>
}
