'use client'

import { useEffect, useMemo, useRef } from 'react'
import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { clone as cloneSkinnedScene } from 'three/addons/utils/SkeletonUtils.js'
import * as THREE from 'three'

type AstronautProps = {
  position: [number, number, number]
  rotation: number
  moving: boolean
  running: boolean
  movementSpeed: number
  jumpTrigger: number
}

function RiggedSuit({ position, rotation, moving, running, movementSpeed, jumpTrigger }: AstronautProps) {
  const gltf = useGLTF('/models/ares-astronaut-rigged.glb')
  const astronautScene = useMemo(() => {
    const scene = cloneSkinnedScene(gltf.scene)
    const expectedBones = ['Hips', 'Chest', 'Head', 'UpperArm_L', 'LowerArm_L', 'Hand_L', 'UpperArm_R', 'LowerArm_R', 'Hand_R', 'UpperLeg_L', 'LowerLeg_L', 'Foot_L', 'UpperLeg_R', 'LowerLeg_R', 'Foot_R']
    const missingBones = expectedBones.filter((name) => !scene.getObjectByName(name))
    const bodyNode = scene.getObjectByName('Spacewalk_Astronaut_Body')
    const skinnedMeshes: THREE.SkinnedMesh[] = []
    scene.traverse((object) => {
      if (object instanceof THREE.SkinnedMesh) skinnedMeshes.push(object)
    })
    const hasHumanoidSkinnedMesh = skinnedMeshes.some((mesh) =>
      mesh.skeleton.bones.length >= expectedBones.length &&
      expectedBones.every((name) => mesh.skeleton.bones.some((bone) => bone.name === name)),
    )
    if (missingBones.length > 0 || !bodyNode || !hasHumanoidSkinnedMesh) {
      throw new Error(`The local astronaut GLB must include a 15-bone humanoid rig and skinned body mesh. Missing bones: ${missingBones.join(', ') || 'none'}; body node: ${bodyNode?.type ?? 'missing'}; skinned meshes: ${skinnedMeshes.length}.`)
    }
    const chest = scene.getObjectByName('Chest')
    if (!chest) throw new Error('The local astronaut GLB is missing its Chest bone.')

    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Unable to create the astronaut mission patch texture.')
    context.fillStyle = '#172a33'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.strokeStyle = '#6dc9e7'
    context.lineWidth = 8
    context.strokeRect(5, 5, canvas.width - 10, canvas.height - 10)
    context.fillStyle = '#d9f4fc'
    context.font = 'bold 54px sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText('ARES', 128, 66)

    const patchTexture = new THREE.CanvasTexture(canvas)
    patchTexture.colorSpace = THREE.SRGBColorSpace
    const patch = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15, 0.075),
      new THREE.MeshBasicMaterial({ map: patchTexture, toneMapped: false }),
    )
    patch.position.set(0.13, 0.055, 0.16)
    chest.add(patch)

    const indicator = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#55caff', emissive: '#1686b8', emissiveIntensity: 1.5 }),
    )
    indicator.position.set(-0.12, 0.065, 0.16)
    chest.add(indicator)
    return scene
  }, [gltf.scene])
  const group = useRef<THREE.Group>(null)
  const { actions } = useAnimations(gltf.animations, astronautScene)
  const activeAction = useRef<THREE.AnimationAction | null>(null)
  const lastJump = useRef(jumpTrigger)
  const jumpStart = useRef<number | null>(null)
  const smoothPosition = useRef(new THREE.Vector3(...position))
  const smoothRotation = useRef(rotation)
  const requiredAnimations = ['Idle', 'Walk', 'Run']
  const missingAnimations = requiredAnimations.filter((name) => !gltf.animations.some((clip) => clip.name === name))

  if (missingAnimations.length > 0) {
    const availableAnimations = gltf.animations.map((clip) => clip.name)
    throw new Error(`Astronaut animation clips missing: ${missingAnimations.join(', ')}. Available clips: ${availableAnimations.join(', ') || 'none'}.`)
  }

  useEffect(() => {
    const nextAction = actions[running && moving ? 'Run' : moving ? 'Walk' : 'Idle']
    if (!nextAction || nextAction === activeAction.current) return
    nextAction.reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveTimeScale(1).play()
    if (activeAction.current) {
      activeAction.current.crossFadeTo(nextAction, 0.28, false)
    } else {
      nextAction.setEffectiveWeight(1)
    }
    activeAction.current = nextAction
  }, [actions, moving, running])

  useFrame((state, delta) => {
    if (!group.current) return
    const referenceSpeed = running ? 6.2 : 3.6
    const gaitScale = moving ? THREE.MathUtils.clamp(movementSpeed / referenceSpeed, 0.3, 1.12) : 1
    const action = activeAction.current
    if (action) {
      action.setEffectiveTimeScale(THREE.MathUtils.damp(action.getEffectiveTimeScale(), gaitScale, 5.5, delta))
    }
    if (lastJump.current !== jumpTrigger) {
      lastJump.current = jumpTrigger
      jumpStart.current = state.clock.elapsedTime
    }
    const elapsed = jumpStart.current === null ? Infinity : state.clock.elapsedTime - jumpStart.current
    const jumpHeight = elapsed < 0.78 ? Math.sin((elapsed / 0.78) * Math.PI) * 0.42 : 0

    smoothPosition.current.x = THREE.MathUtils.damp(smoothPosition.current.x, position[0], 13, delta)
    smoothPosition.current.y = THREE.MathUtils.damp(smoothPosition.current.y, position[1] + jumpHeight, 16, delta)
    smoothPosition.current.z = THREE.MathUtils.damp(smoothPosition.current.z, position[2], 13, delta)
    group.current.position.copy(smoothPosition.current)

    const rotationDelta = Math.atan2(Math.sin(rotation - smoothRotation.current), Math.cos(rotation - smoothRotation.current))
    smoothRotation.current += rotationDelta * (1 - Math.exp(-14 * delta))
    group.current.rotation.y = smoothRotation.current
  })

  return (
    <group ref={group}>
      <primitive object={astronautScene} />
    </group>
  )
}

export function AresAstronaut(props: AstronautProps) {
  return <RiggedSuit {...props} />
}

useGLTF.preload('/models/ares-astronaut-rigged.glb')
