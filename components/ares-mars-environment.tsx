'use client'

import { useMemo } from 'react'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { marsTerrainHeight } from '@/lib/mars-terrain'

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function createTerrainGeometry() {
  const size = 128
  const segments = 144
  const side = segments + 1
  const positions = new Float32Array(side * side * 3)
  const colors = new Float32Array(side * side * 3)
  const uvs = new Float32Array(side * side * 2)
  const indices: number[] = []
  const darkSoil = new THREE.Color('#87503f')
  const ironDust = new THREE.Color('#bc7858')
  const paleDust = new THREE.Color('#d3a077')

  for (let row = 0; row <= segments; row += 1) {
    const z = (row / segments - 0.5) * size
    for (let column = 0; column <= segments; column += 1) {
      const x = (column / segments - 0.5) * size
      const index = row * side + column
      const height = marsTerrainHeight(x, z)
      positions[index * 3] = x
      positions[index * 3 + 1] = height
      positions[index * 3 + 2] = z
      uvs[index * 2] = (x / size + 0.5) * 34
      uvs[index * 2 + 1] = (z / size + 0.5) * 34

      const variation = clamp(0.46 + height * 0.35 + Math.sin(x * 0.25 + z * 0.17) * 0.12, 0, 1)
      const soilColor = darkSoil.clone().lerp(ironDust, variation)
      const color = soilColor.lerp(paleDust, clamp((height - 0.42) * 0.3, 0, 0.3))
      colors[index * 3] = color.r
      colors[index * 3 + 1] = color.g
      colors[index * 3 + 2] = color.b

      if (column < segments && row < segments) {
        const a = index
        const b = index + 1
        const c = index + side
        const d = c + 1
        indices.push(a, c, b, b, c, d)
      }
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

export function MarsTerrain() {
  const geometry = useMemo(createTerrainGeometry, [])
  const texture = useTexture('/textures/mars-regolith-albedo.png')
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.needsUpdate = true

  return (
    <mesh geometry={geometry} receiveShadow frustumCulled={false}>
      <meshStandardMaterial map={texture} bumpMap={texture} bumpScale={0.035} vertexColors roughness={0.97} metalness={0.015} />
    </mesh>
  )
}

function createRockGeometry() {
  const geometry = new THREE.DodecahedronGeometry(1, 1)
  const position = geometry.getAttribute('position')
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index)
    const y = position.getY(index)
    const z = position.getZ(index)
    const noise = 0.9 + Math.sin(index * 7.13 + x * 13) * 0.075 + Math.cos(index * 4.71 + z * 9) * 0.045
    position.setXYZ(index, x * noise, y * (noise * 0.88), z * noise)
  }
  geometry.computeVertexNormals()
  return geometry
}

function createRockField() {
  const geometry = createRockGeometry()
  const material = new THREE.MeshStandardMaterial({ color: '#a56b52', roughness: 0.98, flatShading: true, vertexColors: true })
  const mesh = new THREE.InstancedMesh(geometry, material, 82)
  const transform = new THREE.Object3D()
  const baseColors = ['#694438', '#98604a', '#b17b5b', '#554036'].map((color) => new THREE.Color(color))
  const landmarks = [{ x: -2, z: 0, radius: 2.5 }, { x: 6, z: -7, radius: 3.1 }, { x: 7, z: -5, radius: 1.3 }, { x: -7, z: -4, radius: 2.4 }]
  let placed = 0

  for (let index = 0; index < 200 && placed < 82; index += 1) {
    const angle = index * 2.399963229728653
    const radius = 6.5 + (index % 15) * 1.72 + Math.sin(index * 1.37) * 1.4
    const x = Math.cos(angle) * radius
    const z = Math.sin(angle) * radius
    if (landmarks.some((landmark) => Math.hypot(x - landmark.x, z - landmark.z) < landmark.radius)) continue

    const height = 0.2 + (index % 6) * 0.055
    const width = height * (0.85 + (index % 4) * 0.16)
    transform.position.set(x, marsTerrainHeight(x, z) + height * 0.38, z)
    transform.rotation.set((index % 5) * 0.07, angle * 1.4, (index % 7) * 0.055)
    transform.scale.set(width, height, width * (0.72 + (index % 3) * 0.16))
    transform.updateMatrix()
    mesh.setMatrixAt(placed, transform.matrix)
    mesh.setColorAt(placed, baseColors[index % baseColors.length])
    placed += 1
  }

  mesh.count = placed
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

export function MarsRockField() {
  const rocks = useMemo(createRockField, [])
  return <primitive object={rocks} />
}

function createMesaGeometry(seed: number, height: number, radiusX: number, radiusZ: number) {
  const segments = 36
  const rings = 9
  const positions: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const shadow = new THREE.Color('#63392f')
  const light = new THREE.Color('#a36a52')

  for (let ring = 0; ring <= rings; ring += 1) {
    const t = ring / rings
    const taper = 0.1 + t * 0.9
    const elevation = height * Math.pow(1 - t, 0.94)
    for (let segment = 0; segment <= segments; segment += 1) {
      const angle = (segment / segments) * Math.PI * 2
      const edge = 1 + Math.sin(angle * 3 + seed) * 0.095 + Math.sin(angle * 7 + seed * 1.8) * 0.04
      const strata = Math.sin(t * 27 + seed * 2) * (0.07 + t * 0.08)
      positions.push(
        Math.cos(angle) * taper * edge * radiusX,
        Math.max(0, elevation + strata),
        Math.sin(angle) * taper * edge * radiusZ,
      )
      const band = clamp(0.24 + t * 0.42 + (Math.sin(angle * 5 + seed) + 1) * 0.12, 0, 1)
      const color = shadow.clone().lerp(light, band)
      colors.push(color.r, color.g, color.b)
    }
  }

  for (let ring = 0; ring < rings; ring += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const a = ring * (segments + 1) + segment
      const b = a + 1
      const c = a + segments + 1
      const d = c + 1
      indices.push(a, b, c, b, d, c)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function MarsRidgeRange() {
  const ridges = useMemo(() => [
    { x: -39, z: -41, height: 15, rx: 12, rz: 7, seed: 1.2 },
    { x: -22, z: -45, height: 19, rx: 15, rz: 8, seed: 3.1 },
    { x: -5, z: -43, height: 12, rx: 12, rz: 7, seed: 5.8 },
    { x: 13, z: -46, height: 21, rx: 16, rz: 8, seed: 7.4 },
    { x: 32, z: -42, height: 16, rx: 14, rz: 7, seed: 9.2 },
    { x: 47, z: -47, height: 18, rx: 15, rz: 9, seed: 11.6 },
  ].map((ridge) => ({
    ...ridge,
    geometry: createMesaGeometry(ridge.seed, ridge.height, ridge.rx, ridge.rz),
    baseY: marsTerrainHeight(ridge.x, ridge.z) - 0.3,
  })), [])

  return (
    <group>
      {ridges.map((ridge) => (
        <mesh key={ridge.seed} geometry={ridge.geometry} position={[ridge.x, ridge.baseY, ridge.z]} receiveShadow>
          <meshStandardMaterial vertexColors roughness={0.96} metalness={0.015} flatShading side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

function SolarArray({ position, rotation = 0, scale = 1 }: { position: [number, number, number]; rotation?: number; scale?: number }) {
  const assembly = useMemo(() => {
    const group = new THREE.Group()
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.09, 1.36), new THREE.MeshStandardMaterial({ color: '#8f8a79', metalness: 0.72, roughness: 0.36 }))
    frame.position.y = 0.08
    frame.castShadow = true
    frame.receiveShadow = true
    group.add(frame)

    const cellMaterial = new THREE.MeshStandardMaterial({ color: '#234255', metalness: 0.52, roughness: 0.26, emissive: '#102333', emissiveIntensity: 0.16 })
    const cells = new THREE.InstancedMesh(new THREE.BoxGeometry(0.76, 0.035, 0.57), cellMaterial, 6)
    const dummy = new THREE.Object3D()
    let index = 0
    for (const x of [-0.8, 0, 0.8]) {
      for (const z of [-0.34, 0.34]) {
        dummy.position.set(x, 0.145, z)
        dummy.updateMatrix()
        cells.setMatrixAt(index, dummy.matrix)
        index += 1
      }
    }
    cells.instanceMatrix.needsUpdate = true
    group.add(cells)

    const railMaterial = new THREE.MeshStandardMaterial({ color: '#c6a26d', metalness: 0.64, roughness: 0.36 })
    for (const x of [-1.19, 0, 1.19]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 1.22), railMaterial)
      rail.position.set(x, 0.17, 0)
      group.add(rail)
    }
    return group
  }, [])

  return <primitive object={assembly} position={position} rotation-y={rotation} scale={scale} />
}

function LanderStrut({ side, forward }: { side: number; forward: number }) {
  return (
    <group>
      <mesh position={[side * 0.96, 0.91, forward * 0.96]} rotation={[forward * 0.13, 0, -side * 0.2]} castShadow>
        <cylinderGeometry args={[0.055, 0.095, 1.78, 10]} />
        <meshStandardMaterial color="#b5afa2" metalness={0.68} roughness={0.38} />
      </mesh>
      <mesh position={[side * 1.53, 0.09, forward * 1.53]} rotation-y={side * forward * 0.2} castShadow receiveShadow>
        <boxGeometry args={[0.54, 0.13, 0.42]} />
        <meshStandardMaterial color="#54514a" metalness={0.52} roughness={0.64} />
      </mesh>
      <mesh position={[side * 1.53, 0.18, forward * 1.53]}>
        <cylinderGeometry args={[0.08, 0.08, 0.08, 10]} />
        <meshStandardMaterial color="#d5a46b" metalness={0.62} roughness={0.32} />
      </mesh>
    </group>
  )
}

export function MarsLander({ position = [-2, 0, 0] as [number, number, number] }: { position?: [number, number, number] }) {
  const ground = marsTerrainHeight(position[0], position[2])
  return (
    <group position={[position[0], ground, position[2]]}>
      <mesh position={[0, 2.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.88, 1.04, 1.95, 18, 2]} />
        <meshPhysicalMaterial color="#c5c2b7" metalness={0.56} roughness={0.34} clearcoat={0.34} clearcoatRoughness={0.28} />
      </mesh>
      <mesh position={[0, 3.35, 0]} castShadow>
        <coneGeometry args={[0.9, 0.42, 16]} />
        <meshPhysicalMaterial color="#d6d2c5" metalness={0.48} roughness={0.32} clearcoat={0.4} />
      </mesh>
      {[1.38, 2.15, 2.95].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[y === 2.95 ? 0.86 : 0.91, 0.045, 8, 24]} />
          <meshStandardMaterial color="#77786f" metalness={0.72} roughness={0.32} />
        </mesh>
      ))}
      <mesh position={[0, 1.14, 0]} castShadow>
        <cylinderGeometry args={[0.38, 0.62, 0.42, 14]} />
        <meshStandardMaterial color="#4d4e4a" metalness={0.78} roughness={0.37} />
      </mesh>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([side, forward]) => (
        <LanderStrut key={`${side}-${forward}`} side={side} forward={forward} />
      ))}
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 1.5, 2.08, 0]} rotation-y={side * -0.08}>
          <mesh position={[side * 0.56, 0, 0]} castShadow>
            <boxGeometry args={[1.46, 0.075, 1.05]} />
            <meshStandardMaterial color="#77786e" metalness={0.7} roughness={0.38} />
          </mesh>
          <SolarArray position={[side * 0.58, 0.08, 0]} rotation={0} scale={0.52} />
          <mesh position={[side * 1.33, 0.02, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.045, 0.045, 1.15, 8]} />
            <meshStandardMaterial color="#bd9a66" metalness={0.72} roughness={0.34} />
          </mesh>
        </group>
      ))}
      {[[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]].map(([x, z], index) => (
        <group key={index}>
          <mesh position={[x, 0.68, z]} castShadow>
            <cylinderGeometry args={[0.12, 0.24, 0.55, 12]} />
            <meshStandardMaterial color="#6b6b63" metalness={0.75} roughness={0.34} />
          </mesh>
          <mesh position={[x, 0.46, z]}>
            <cylinderGeometry args={[0.12, 0.2, 0.12, 12]} />
            <meshStandardMaterial color="#da774b" emissive="#d36035" emissiveIntensity={0.7} roughness={0.55} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 3.64, 0]}>
        <sphereGeometry args={[0.11, 12, 8]} />
        <meshStandardMaterial color="#f1bd76" emissive="#e9924f" emissiveIntensity={1.2} />
      </mesh>
    </group>
  )
}

function HabitatWindow({ x, y }: { x: number; y: number }) {
  return (
    <group position={[x, y, 0.84]}>
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.22, 0.22, 0.075, 18]} />
        <meshPhysicalMaterial color="#173947" metalness={0.54} roughness={0.16} clearcoat={1} emissive="#b4764e" emissiveIntensity={0.12} />
      </mesh>
      <mesh>
        <torusGeometry args={[0.25, 0.045, 8, 20]} />
        <meshStandardMaterial color="#b8a77f" metalness={0.74} roughness={0.32} />
      </mesh>
      <mesh position={[0, 0, -0.03]}>
        <boxGeometry args={[0.028, 0.36, 0.03]} />
        <meshStandardMaterial color="#c5aa7a" metalness={0.65} roughness={0.35} />
      </mesh>
    </group>
  )
}

export function MarsHabitat({ position = [6, 0, -7] as [number, number, number] }: { position?: [number, number, number] }) {
  const ground = marsTerrainHeight(position[0], position[2])
  return (
    <group position={[position[0], ground, position[2]]}>
      <mesh position={[0, 1.25, 0]} rotation-z={Math.PI / 2} castShadow receiveShadow>
        <cylinderGeometry args={[0.94, 0.94, 3.2, 24, 2, false]} />
        <meshPhysicalMaterial color="#b9b7ac" metalness={0.42} roughness={0.4} clearcoat={0.24} />
      </mesh>
      <mesh position={[0, 1.25, 0]} rotation-y={Math.PI / 2}>
        <torusGeometry args={[0.96, 0.075, 8, 28]} />
        <meshStandardMaterial color="#7d827c" metalness={0.67} roughness={0.34} />
      </mesh>
      {[-1.22, -0.62, 0, 0.62, 1.22].map((x) => (
        <mesh key={x} position={[x, 1.25, 0]} rotation-y={Math.PI / 2}>
          <torusGeometry args={[0.95, 0.035, 6, 20]} />
          <meshStandardMaterial color="#ddd1b3" metalness={0.62} roughness={0.44} />
        </mesh>
      ))}
      <mesh position={[0, 2.14, 0]} castShadow>
        <sphereGeometry args={[0.94, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshPhysicalMaterial color="#b9b7ac" metalness={0.45} roughness={0.34} clearcoat={0.4} />
      </mesh>
      {[-0.72, 0, 0.72].map((x) => <HabitatWindow key={x} x={x} y={1.32} />)}
      <group position={[0, 0.93, 0.93]}>
        <mesh position={[0, 0, 0]} castShadow>
          <boxGeometry args={[0.88, 1.25, 0.12]} />
          <meshStandardMaterial color="#545b59" metalness={0.52} roughness={0.48} />
        </mesh>
        <mesh position={[0, 0.05, 0.07]}>
          <boxGeometry args={[0.58, 0.9, 0.035]} />
          <meshPhysicalMaterial color="#193743" metalness={0.52} roughness={0.16} emissive="#d78654" emissiveIntensity={0.08} />
        </mesh>
        <mesh position={[0.25, 0.72, 0.1]}>
          <sphereGeometry args={[0.04, 8, 6]} />
          <meshStandardMaterial color="#e0b773" emissive="#e3a35e" emissiveIntensity={0.7} />
        </mesh>
      </group>
      <mesh position={[0, 0.18, 0]}>
        <cylinderGeometry args={[1.45, 1.55, 0.28, 20]} />
        <meshStandardMaterial color="#555b57" metalness={0.59} roughness={0.66} />
      </mesh>
      <mesh position={[0, 0.08, 0]}>
        <cylinderGeometry args={[1.76, 1.82, 0.1, 20]} />
        <meshStandardMaterial color="#79786f" metalness={0.58} roughness={0.76} />
      </mesh>
      <group position={[-2.48, 0.92, -0.04]} rotation-z={Math.PI / 2}>
        <mesh castShadow>
          <cylinderGeometry args={[0.72, 0.72, 2.15, 20, 2]} />
          <meshPhysicalMaterial color="#a8aaa1" metalness={0.46} roughness={0.42} />
        </mesh>
        <mesh position={[0, 0.93, 0]}>
          <sphereGeometry args={[0.7, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#b5b5a9" metalness={0.48} roughness={0.4} />
        </mesh>
      </group>
      <group position={[2.44, 0.88, -0.05]} rotation-z={Math.PI / 2}>
        <mesh castShadow>
          <cylinderGeometry args={[0.68, 0.68, 2.05, 20, 2]} />
          <meshPhysicalMaterial color="#aca99d" metalness={0.48} roughness={0.4} />
        </mesh>
        <mesh position={[0, -0.92, 0]}>
          <sphereGeometry args={[0.65, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          <meshStandardMaterial color="#9da29b" metalness={0.5} roughness={0.42} />
        </mesh>
      </group>
      <SolarArray position={[-3.28, 0.95, 1.55]} rotation={-0.16} scale={0.95} />
      <SolarArray position={[3.22, 0.88, 1.62]} rotation={0.2} scale={1.12} />
      <group position={[0.15, 2.28, -1.18]}>
        <mesh position={[0, 0.58, 0]}>
          <cylinderGeometry args={[0.045, 0.07, 1.15, 8]} />
          <meshStandardMaterial color="#b5a37e" metalness={0.65} roughness={0.36} />
        </mesh>
        <mesh position={[0.34, 0.88, -0.12]} rotation-z={0.38}>
          <sphereGeometry args={[0.48, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#b6ada0" metalness={0.62} roughness={0.34} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0.34, 0.58, -0.12]} rotation-z={0.38}>
          <cylinderGeometry args={[0.045, 0.045, 0.65, 8]} />
          <meshStandardMaterial color="#8c8270" metalness={0.62} roughness={0.4} />
        </mesh>
      </group>
      <mesh position={[-0.3, 1.15, 0.98]}>
        <sphereGeometry args={[0.035, 8, 6]} />
        <meshStandardMaterial color="#e1b778" emissive="#e1a060" emissiveIntensity={1.4} />
      </mesh>
      <pointLight position={[0, 1.65, 1.1]} color="#f5ad6c" intensity={1.2} distance={5} decay={2} />
    </group>
  )
}

export function OxygenGenerator({ position = [7, 0, -5] as [number, number, number] }: { position?: [number, number, number] }) {
  const ground = marsTerrainHeight(position[0], position[2])
  return (
    <group position={[position[0], ground, position[2]]}>
      <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.43, 0.48, 1.4, 14, 2]} />
        <meshPhysicalMaterial color="#99968b" metalness={0.52} roughness={0.44} clearcoat={0.22} />
      </mesh>
      {[0.2, 0.46, 1.02, 1.28].map((y) => (
        <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.44, 0.035, 8, 18]} />
          <meshStandardMaterial color="#6e716c" metalness={0.6} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 1.54, 0]}>
        <sphereGeometry args={[0.22, 14, 10]} />
        <meshStandardMaterial color="#dda36c" emissive="#c96939" emissiveIntensity={0.7} roughness={0.38} />
      </mesh>
      <mesh position={[0.43, 0.78, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.08, 0.08, 0.44, 8]} />
        <meshStandardMaterial color="#c1a06c" metalness={0.57} roughness={0.38} />
      </mesh>
      <mesh position={[0.55, 0.79, 0]}>
        <boxGeometry args={[0.19, 0.28, 0.17]} />
        <meshStandardMaterial color="#3d4646" metalness={0.44} roughness={0.38} />
      </mesh>
      <mesh position={[0.62, 0.83, 0.045]}>
        <boxGeometry args={[0.035, 0.04, 0.025]} />
        <meshStandardMaterial color="#95c4a3" emissive="#89dfa0" emissiveIntensity={0.7} />
      </mesh>
      <mesh position={[-0.27, 0.12, -0.26]} rotation-z={-0.5}>
        <cylinderGeometry args={[0.035, 0.045, 1, 8]} />
        <meshStandardMaterial color="#a98260" metalness={0.54} roughness={0.5} />
      </mesh>
    </group>
  )
}

export function ResourceSample({ collected }: { collected: boolean }) {
  if (collected) return null
  const ground = marsTerrainHeight(-7, -4)
  return (
    <group position={[-7, ground, -4]}>
      <mesh position={[0, 0.18, 0]} rotation={[0.15, 0.6, -0.12]} castShadow>
        <dodecahedronGeometry args={[0.38, 1]} />
        <meshStandardMaterial color="#6b4437" roughness={0.99} flatShading />
      </mesh>
      <mesh position={[0, 0.43, 0.02]} rotation-z={0.12} castShadow>
        <cylinderGeometry args={[0.14, 0.18, 0.4, 10]} />
        <meshPhysicalMaterial color="#c5bba3" metalness={0.55} roughness={0.34} />
      </mesh>
      <mesh position={[0, 0.66, 0.02]}>
        <sphereGeometry args={[0.12, 12, 10]} />
        <meshStandardMaterial color="#e2a56d" emissive="#c66d3d" emissiveIntensity={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2}>
        <torusGeometry args={[0.56, 0.018, 6, 32]} />
        <meshStandardMaterial color="#cf9868" emissive="#a75e3c" emissiveIntensity={0.4} />
      </mesh>
    </group>
  )
}
