import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { isLive, useStore } from '../store'
import { ZONES, seatsOf } from '../venue/venue'
import { Bowl } from './bowl'
import { CameraRig, TipAnchor } from './camera-rig'
import { Crowd } from './crowd'
import { Director } from './director'
import { Dome } from './dome'
import { env, motion, show } from './environment'
import { Pipeline, SHARP } from './pipeline'
import { Skyline, Sky } from './skyline'
import { Stage } from './stage'
import { ZoneSeats } from './zone-seats'

/** Stops drawing while the model is at rest, which keeps the laptop cool and leaves the GPU free for the next move. */
function RestWhenStill() {
  const get = useThree((s) => s.get)
  const idle = useRef(0)
  useEffect(() => {
    const wake = () => {
      idle.current = 0
      const s = get()
      if (s.frameloop !== 'always') { s.setFrameloop('always'); s.invalidate() }
    }
    const events = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'resize', 'visibilitychange'] as const
    events.forEach((e) => addEventListener(e, wake, { passive: true }))
    const stop = useStore.subscribe(wake)
    return () => { events.forEach((e) => removeEventListener(e, wake)); stop() }
  }, [get])
  useFrame((_, dt) => {
    const s = useStore.getState()
    const still = !isLive(s.step) && !motion.busy && env.uDark.value === 0
    idle.current = still ? idle.current + Math.min(dt, 0.05) : 0
    // Only once: every change of this setting asks for another frame.
    if (idle.current > 1.4 && get().frameloop === 'always') get().setFrameloop('demand')
  })
  return null
}

export function Scene() {
  return (
    <Canvas
      className="scene"
      dpr={SHARP}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 30, near: 1, far: 5000 }}
      flat
      shadows={{ type: THREE.PCFShadowMap, autoUpdate: false }}
      onCreated={({ gl, get }) => {
        gl.shadowMap.needsUpdate = true
        gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); useStore.getState().set({ lost: true }) })
        if (import.meta.env.DEV || new URLSearchParams(location.search).has('qa')) Object.assign(window, { seatview: { env, show, store: useStore, gl, zones: ZONES, seatsOf, THREE_V: THREE.Vector3, camera: () => get().camera, scene: () => get().scene } })
      }}
      aria-hidden
    >
      <Director />
      <CameraRig />
      <Sky />
      <Skyline />
      <Dome />
      <Bowl />
      <ZoneSeats />
      <Stage />
      <Crowd />
      <TipAnchor />
      <Pipeline />
      <RestWhenStill />
    </Canvas>
  )
}
