'use client'

import { Component, Suspense, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { marsTerrainHeight } from '@/lib/mars-terrain'

type AstronautProps = {
  position: [number, number, number]
  rotation: number
  moving: boolean
  running: boolean
  jumpTrigger: number
}

type SuitRig = {
  group: THREE.Group
  bones: Record<string, THREE.Bone>
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function createSuitRig(source: THREE.Group): SuitRig {
  const sourceScene = source.clone(true)
  sourceScene.updateMatrixWorld(true)
  const sourceMeshes: THREE.Mesh[] = []
  sourceScene.traverse((object) => {
    if ((object as THREE.Mesh).isMesh) sourceMeshes.push(object as THREE.Mesh)
  })
  const sourceMesh = sourceMeshes[0]
  if (!sourceMesh) throw new Error('The local Z2 suit model has no mesh.')

  const geometry = sourceMesh.geometry.clone()
  geometry.applyMatrix4(sourceMesh.matrixWorld)
  geometry.computeBoundingBox()
  const material = Array.isArray(sourceMesh.material)
    ? sourceMesh.material.map((item) => item.clone())
    : sourceMesh.material.clone()

  const root = new THREE.Bone()
  root.name = 'root'
  const bones: Record<string, THREE.Bone> = { root }
  const orderedBones = [root]
  const addBone = (name: string, parent: THREE.Bone, position: [number, number, number]) => {
    const bone = new THREE.Bone()
    bone.name = name
    bone.position.set(...position)
    parent.add(bone)
    bones[name] = bone
    orderedBones.push(bone)
    return bone
  }

  const pelvis = addBone('pelvis', root, [0, 0.93, 0])
  const spine = addBone('spine', pelvis, [0, 0.22, 0])
  const chest = addBone('chest', spine, [0, 0.22, 0])
  const neck = addBone('neck', chest, [0, 0.18, 0])
  addBone('head', neck, [0, 0.12, 0])

  for (const side of [-1, 1] as const) {
    const label = side < 0 ? 'left' : 'right'
    const shoulder = addBone(`${label}Shoulder`, chest, [side * 0.27, 0.04, 0])
    const elbow = addBone(`${label}Elbow`, shoulder, [side * 0.1, -0.34, 0])
    const wrist = addBone(`${label}Wrist`, elbow, [side * 0.02, -0.31, 0])
    addBone(`${label}Hand`, wrist, [side * 0.01, -0.12, 0.02])

    const thigh = addBone(`${label}Thigh`, pelvis, [side * 0.14, -0.04, 0])
    const knee = addBone(`${label}Knee`, thigh, [side * 0.01, -0.4, 0])
    const ankle = addBone(`${label}Ankle`, knee, [0, -0.37, 0])
    addBone(`${label}Foot`, ankle, [0, -0.08, 0.08])
  }

  const vertices = geometry.getAttribute('position')
  const skinIndices = new Uint16Array(vertices.count * 4)
  const skinWeights = new Float32Array(vertices.count * 4)
  const setPair = (vertex: number, first: THREE.Bone, second: THREE.Bone, blend: number) => {
    const offset = vertex * 4
    const firstIndex = orderedBones.indexOf(first)
    const secondIndex = orderedBones.indexOf(second)
    skinIndices[offset] = firstIndex
    skinIndices[offset + 1] = secondIndex
    skinWeights[offset] = 1 - blend
    skinWeights[offset + 1] = blend
  }

  for (let index = 0; index < vertices.count; index += 1) {
    const x = vertices.getX(index)
    const y = vertices.getY(index)
    const side = x < 0 ? 'left' : 'right'

    if (y > 1.59) {
      setPair(index, bones.neck, bones.head, clamp((y - 1.59) / 0.28, 0, 1))
    } else if (Math.abs(x) > 0.235 && y > 0.68 && y < 1.58) {
      const shoulder = bones[`${side}Shoulder`]
      const elbow = bones[`${side}Elbow`]
      const wrist = bones[`${side}Wrist`]
      if (y > 1.15) setPair(index, shoulder, elbow, clamp((1.48 - y) / 0.42, 0, 1))
      else setPair(index, elbow, wrist, clamp((1.12 - y) / 0.42, 0, 1))
    } else if (y < 0.94 && Math.abs(x) > 0.055) {
      const thigh = bones[`${side}Thigh`]
      const knee = bones[`${side}Knee`]
      const ankle = bones[`${side}Ankle`]
      if (y > 0.47) setPair(index, thigh, knee, clamp((0.91 - y) / 0.44, 0, 1))
      else setPair(index, knee, ankle, clamp((0.46 - y) / 0.42, 0, 1))
    } else if (y < 1.18) {
      setPair(index, pelvis, spine, clamp((y - 0.84) / 0.34, 0, 1))
    } else if (y < 1.48) {
      setPair(index, spine, chest, clamp((y - 1.17) / 0.31, 0, 1))
    } else {
      setPair(index, chest, neck, clamp((y - 1.45) / 0.2, 0, 1))
    }
  }

  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4))
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4))
  const suit = new THREE.SkinnedMesh(geometry, material)
  suit.name = 'NASA Z2 EVA suit'
  suit.castShadow = true
  suit.receiveShadow = true
  suit.frustumCulled = false

  const group = new THREE.Group()
  group.add(suit)
  group.add(root)
  group.updateMatrixWorld(true)
  suit.bind(new THREE.Skeleton(orderedBones), new THREE.Matrix4())
  return { group, bones }
}

function RiggedSuit({ position, rotation, moving, running, jumpTrigger }: AstronautProps) {
  const gltf = useGLTF('/models/ares-z2.glb')
  const rig = useMemo(() => createSuitRig(gltf.scene), [gltf.scene])
  const lastJump = useRef(jumpTrigger)
  const jumpStart = useRef<number | null>(null)
  const smoothPosition = useRef(new THREE.Vector3(...position))
  const smoothRotation = useRef(rotation)

  useFrame((state, delta) => {
    if (lastJump.current !== jumpTrigger) {
      lastJump.current = jumpTrigger
      jumpStart.current = state.clock.elapsedTime
    }
    const elapsed = jumpStart.current === null ? Infinity : state.clock.elapsedTime - jumpStart.current
    const jumpHeight = elapsed < 0.78 ? Math.sin((elapsed / 0.78) * Math.PI) * 0.62 : 0
    const cycle = state.clock.elapsedTime * (running ? 10.6 : 7.2)
    const stride = moving ? (running ? 0.45 : 0.25) : 0.015
    const bounce = moving ? Math.abs(Math.sin(cycle)) * (running ? 0.055 : 0.028) : Math.sin(state.clock.elapsedTime * 1.4) * 0.008

    smoothPosition.current.x = THREE.MathUtils.damp(smoothPosition.current.x, position[0], 13, delta)
    smoothPosition.current.y = THREE.MathUtils.damp(smoothPosition.current.y, position[1] + jumpHeight + bounce, 16, delta)
    smoothPosition.current.z = THREE.MathUtils.damp(smoothPosition.current.z, position[2], 13, delta)
    rig.group.position.copy(smoothPosition.current)
    const rotationDelta = Math.atan2(Math.sin(rotation - smoothRotation.current), Math.cos(rotation - smoothRotation.current))
    smoothRotation.current += rotationDelta * (1 - Math.exp(-14 * delta))
    rig.group.rotation.y = smoothRotation.current

    rig.bones.leftThigh.rotation.x = Math.sin(cycle) * stride
    rig.bones.rightThigh.rotation.x = Math.sin(cycle + Math.PI) * stride
    rig.bones.leftKnee.rotation.x = Math.max(0, Math.sin(cycle + 0.8)) * (moving ? 0.28 : 0.02)
    rig.bones.rightKnee.rotation.x = Math.max(0, Math.sin(cycle + Math.PI + 0.8)) * (moving ? 0.28 : 0.02)
    rig.bones.leftShoulder.rotation.x = -Math.sin(cycle) * stride * 0.72
    rig.bones.rightShoulder.rotation.x = -Math.sin(cycle + Math.PI) * stride * 0.72
    rig.bones.leftElbow.rotation.x = -0.08 + Math.max(0, Math.sin(cycle + 1.2)) * (moving ? 0.16 : 0.015)
    rig.bones.rightElbow.rotation.x = -0.08 + Math.max(0, Math.sin(cycle + Math.PI + 1.2)) * (moving ? 0.16 : 0.015)
    rig.bones.spine.rotation.x = moving ? Math.sin(cycle * 2) * (running ? 0.025 : 0.012) : 0
    const jumpPose = elapsed < 0.78 ? Math.sin((elapsed / 0.78) * Math.PI) : 0
    rig.bones.leftShoulder.rotation.z = 0.02 + jumpPose * 0.38
    rig.bones.rightShoulder.rotation.z = -0.02 - jumpPose * 0.38
  })

  return <primitive object={rig.group} />
}

function ProceduralAstronaut({ position, rotation, moving, running, jumpTrigger }: AstronautProps) {
  const group = useRef<THREE.Group>(null)
  const leftArm = useRef<THREE.Group>(null)
  const rightArm = useRef<THREE.Group>(null)
  const leftLeg = useRef<THREE.Group>(null)
  const rightLeg = useRef<THREE.Group>(null)
  const lastJump = useRef(jumpTrigger)
  const jumpStart = useRef<number | null>(null)
  useFrame((state, delta) => {
    if (!group.current) return
    if (lastJump.current !== jumpTrigger) {
      lastJump.current = jumpTrigger
      jumpStart.current = state.clock.elapsedTime
    }
    const elapsed = jumpStart.current === null ? Infinity : state.clock.elapsedTime - jumpStart.current
    const jumpHeight = elapsed < 0.78 ? Math.sin((elapsed / 0.78) * Math.PI) * 0.62 : 0
    const cycle = state.clock.elapsedTime * (running ? 10.6 : 7.2)
    const stride = moving ? (running ? 0.42 : 0.24) : 0.015
    group.current.position.x = THREE.MathUtils.damp(group.current.position.x, position[0], 13, delta)
    group.current.position.y = THREE.MathUtils.damp(group.current.position.y, position[1] + jumpHeight + (moving ? Math.abs(Math.sin(cycle)) * 0.035 : 0), 16, delta)
    group.current.position.z = THREE.MathUtils.damp(group.current.position.z, position[2], 13, delta)
    const deltaRotation = Math.atan2(Math.sin(rotation - group.current.rotation.y), Math.cos(rotation - group.current.rotation.y))
    group.current.rotation.y += deltaRotation * (1 - Math.exp(-14 * delta))
    if (leftArm.current) leftArm.current.rotation.x = -Math.sin(cycle) * stride * 0.72
    if (rightArm.current) rightArm.current.rotation.x = -Math.sin(cycle + Math.PI) * stride * 0.72
    if (leftLeg.current) leftLeg.current.rotation.x = Math.sin(cycle) * stride
    if (rightLeg.current) rightLeg.current.rotation.x = Math.sin(cycle + Math.PI) * stride
  })

  return (
    <group ref={group}>
      <mesh position={[0, 1.04, 0]} castShadow>
        <capsuleGeometry args={[0.29, 0.7, 7, 14]} />
        <meshPhysicalMaterial color="#d0cec2" roughness={0.76} clearcoat={0.12} />
      </mesh>
      <mesh position={[0, 1.76, 0]} castShadow>
        <sphereGeometry args={[0.33, 24, 18]} />
        <meshPhysicalMaterial color="#c9c8bd" roughness={0.38} metalness={0.18} clearcoat={0.6} />
      </mesh>
      <mesh position={[0, 1.77, 0.235]} scale={[0.78, 0.73, 0.52]}>
        <sphereGeometry args={[0.29, 24, 16]} />
        <meshPhysicalMaterial color="#314b55" metalness={0.66} roughness={0.13} clearcoat={1} clearcoatRoughness={0.08} />
      </mesh>
      <mesh position={[0, 1.02, -0.34]} castShadow>
        <boxGeometry args={[0.54, 0.72, 0.3]} />
        <meshStandardMaterial color="#77766e" metalness={0.44} roughness={0.56} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <group ref={side < 0 ? leftArm : rightArm} position={[side * 0.31, 1.36, 0]}>
            <mesh position={[side * 0.08, -0.25, 0]} rotation-z={side * -0.16} castShadow>
              <capsuleGeometry args={[0.11, 0.34, 6, 10]} />
              <meshStandardMaterial color="#c9c8bd" roughness={0.78} />
            </mesh>
            <mesh position={[side * 0.1, -0.52, 0.03]} castShadow>
              <sphereGeometry args={[0.12, 12, 10]} />
              <meshStandardMaterial color="#4e5551" roughness={0.74} />
            </mesh>
          </group>
          <group ref={side < 0 ? leftLeg : rightLeg} position={[side * 0.15, 0.62, 0]}>
            <mesh position={[0, -0.28, 0]} castShadow>
              <capsuleGeometry args={[0.13, 0.36, 6, 10]} />
              <meshStandardMaterial color="#c6c5b9" roughness={0.8} />
            </mesh>
            <mesh position={[0, -0.57, 0.08]} castShadow>
              <boxGeometry args={[0.25, 0.15, 0.38]} />
              <meshStandardMaterial color="#484b48" metalness={0.12} roughness={0.86} />
            </mesh>
          </group>
        </group>
      ))}
      <mesh position={[0, 1.1, 0.28]}>
        <boxGeometry args={[0.16, 0.11, 0.035]} />
        <meshStandardMaterial color="#c97847" metalness={0.28} roughness={0.48} />
      </mesh>
      <mesh position={[0.15, 1.12, 0.31]}>
        <sphereGeometry args={[0.035, 10, 8]} />
        <meshStandardMaterial color="#9ed1b1" emissive="#8fd39f" emissiveIntensity={0.65} />
      </mesh>
    </group>
  )
}

function SuitLoadingPose({ position }: { position: [number, number, number] }) {
  return (
    <>
      <ProceduralAstronaut position={position} rotation={0} moving={false} running={false} jumpTrigger={0} />
      <Html position={[position[0], position[1] + 2.22, position[2]]} center distanceFactor={9}>
        <div role="status" aria-live="polite" style={{ padding: '5px 8px', border: '1px solid #d4a57588', background: '#10181edd', color: '#ecd0a7', font: '9px ui-monospace, monospace', letterSpacing: '0.1em', whiteSpace: 'nowrap' }}>
          LOADING ARES SUIT SYSTEMS
        </div>
      </Html>
    </>
  )
}

type BoundaryProps = { fallback: ReactNode; children: ReactNode }

class SuitErrorBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export function AresAstronaut(props: AstronautProps) {
  return (
    <SuitErrorBoundary fallback={<ProceduralAstronaut {...props} />}>
      <Suspense fallback={<SuitLoadingPose position={props.position} />}>
        <RiggedSuit {...props} />
      </Suspense>
    </SuitErrorBoundary>
  )
}
