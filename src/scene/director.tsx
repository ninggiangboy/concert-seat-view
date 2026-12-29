import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useStore, type Step } from '../store'
import { CUES, CUE_SECONDS, QUALITY, damp, env, loadTasks, reducedMotion, show, smooth, warmUp } from './environment'

/** Seconds from picking a seat until the first note. */
export const SHOW_AT = 2.75
/** True when the visitor came from another concert: its picture is on screen, so this one starts mid-song. */
const arriving = document.documentElement.dataset.arriving === 'true'

const settle = (u: { value: number }, goal: number, rate: number, dt: number) => {
  u.value = Math.abs(u.value - goal) < 0.004 ? goal : damp(u.value, goal, rate, dt)
}

/** Runs the clock for house lights, roof, songs and the glowing model. */
export function Director() {
  const since = useRef(0)
  const last = useRef<Step | ''>(''), before = useRef<Step | ''>('')
  const warm = useRef({ loaded: false, frame: 0 })
  useEffect(() => {
    let alive = true
    // Tasks register while the scene mounts. A slow picture must not hold the page for ever.
    Promise.race([Promise.all(loadTasks), new Promise((r) => setTimeout(r, 8000))]).then(() => { if (alive) warm.current.loaded = true })
    return () => { alive = false }
  }, [])
  const hemi = useRef<THREE.HemisphereLight>(null!), sun = useRef<THREE.DirectionalLight>(null!), fill = useRef<THREE.DirectionalLight>(null!)

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const { step, ready, seated } = useStore.getState()
    const w = warm.current
    if (!ready) {
      env.uDark.value = 1
      if (!w.loaded) return
      // Two frames of each look, hidden by the loading screen. Dusk is the show halfway through its fade.
      const look = (['zone', 'zone', 'dusk', 'dusk', 'show', 'show'] as const)[w.frame++]
      warmUp.look = look ?? 'none'
      env.uDark.value = look === 'zone' ? 0 : look === 'dusk' ? 0.9 : 1
      env.uShow.value = look === 'show' || look === 'dusk' ? 1 : 0
      env.uMap.value = look === 'zone' ? 0.5 : 0
      env.uHall.value = 1
      if (w.frame > 8) useStore.getState().set({ ready: true })
      return
    }
    if (last.current !== step) {
      before.current = last.current; last.current = step; since.current = 0
      // The opening always starts in the dark; a direct link starts at the glowing model.
      if (!before.current) env.uDark.value = step === 'open' ? 1 : 0
    }
    since.current += dt
    const quick = reducedMotion()
    const t = quick ? since.current + 3 : since.current
    // Lights and crowd still move for people who ask for less motion, only much more slowly.
    const tempo = quick ? 0.18 : 1
    env.uTime.value += dt * tempo

    if (step === 'seat' || step === 'open') {
      const opening = step === 'open'
      const begin = opening ? (before.current ? 1.5 : arriving ? -9 : 0.35) : SHOW_AT
      env.uDark.value = Math.max(env.uDark.value, smooth(t / 1.25))
      env.uHall.value = Math.max(env.uHall.value, smooth(t / 0.9))
      env.uRoof.value = opening && !before.current ? 0 : Math.min(env.uRoof.value, 1 - smooth((t - 0.4) / 1.9))
      settle(env.uMap, 0, 9, dt)
      const on = smooth((t - begin) / (opening ? 2.2 : 1.1))
      if (on > 0 && env.uShow.value === 0) { show.time = 0; show.cue = 0; show.mix = 1 }
      env.uShow.value = on
      if (on > 0 && step === 'seat' && !seated) useStore.getState().set({ seated: true })
    } else if (step === 'map' && before.current === 'open' && !quick && since.current < 1.6) {
      // The crowd's lights take on the price colours, then hand over to the free seats.
      env.uDark.value = 1 - smooth((t - 0.2) / 1.1)
      env.uShow.value = 1 - smooth((t - 0.75) / 0.6)
      env.uHall.value = 1 - smooth((t - 0.35) / 0.8)
      env.uSpread.value = smooth((t - 0.55) / 1.05)
      env.uMap.value = smooth((t - 0.95) / 0.5)
    } else {
      settle(env.uShow, 0, 13, dt)
      settle(env.uDark, 0, 8.5, dt)
      settle(env.uRoof, 1, 3, dt)
      settle(env.uSpread, 1, 6, dt)
      settle(env.uHall, step === 'zone' ? 1 : 0, 7, dt)
      settle(env.uMap, step === 'map' ? 1 : 0, 10, dt)
    }

    if (env.uShow.value > 0) {
      show.time += dt * tempo
      show.cue = Math.floor(show.time / CUE_SECONDS)
      show.mix = show.cue === 0 ? 1 : smooth(((show.time % CUE_SECONDS) / 1.4))
      const now = CUES[show.cue % CUES.length], was = CUES[(show.cue + CUES.length - 1) % CUES.length]
      env.uColA.value.lerpColors(was.a, now.a, show.mix)
      env.uColB.value.lerpColors(was.b, now.b, show.mix)
      // 60 pulses a minute with a soft decay, well under any flicker threshold.
      env.uBeat.value = quick ? 0.4 : Math.pow(1 - (show.time % 1), 2.2)
    }
    const model = 1 - env.uDark.value
    hemi.current.intensity = 1.25 * model
    sun.current.intensity = 1.1 * model
    // A soft fill travels with the viewer so no block is seen only from its shaded side.
    fill.current.position.copy(camera.position); fill.current.intensity = 0.9 * model * (1 - env.uMap.value)
  })

  return (
    <>
      <hemisphereLight ref={hemi} args={['#8f8aa6', '#2a1c26', 1]} />
      <directionalLight ref={fill} args={['#d6cbe0', 1]} />
      <directionalLight ref={sun} args={['#ffd9c4', 1]} position={[-88, 235, 74]} castShadow
        shadow-mapSize={[QUALITY.shadow, QUALITY.shadow]} shadow-camera-left={-165} shadow-camera-right={165} shadow-camera-top={165} shadow-camera-bottom={-165}
        shadow-camera-near={20} shadow-camera-far={460} shadow-normalBias={0.12} shadow-bias={-0.0004} shadow-radius={5} />
    </>
  )
}
