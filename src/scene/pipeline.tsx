import { useFrame, useThree } from '@react-three/fiber'
import { BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from 'postprocessing'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { isLive, useStore } from '../store'
import { QUALITY, env, motion, photo, warmUp } from './environment'

/** `?dpr=1.5` pins the density of flights and the show, for measuring. */
const pinned = Number(new URLSearchParams(location.search).get('dpr')) || 0
/** Density of the canvas, and so of the resting map and model. */
export const SHARP = Math.min(devicePixelRatio, QUALITY.sharp)

/**
 * Two sets of buffers over one full-density canvas. The eye only sees full sharpness in a still picture, so
 * flights and the show use the lighter set and a resting map or model uses the sharp one. Both stay allocated:
 * resizing a single set instead would stall the first frame of every move.
 */
export function Pipeline() {
  const { gl, scene, size } = useThree()
  const camera = useThree((s) => s.camera)
  const density = useRef(pinned || Math.min(devicePixelRatio, QUALITY.dpr))

  const { light, sharp, lenses, smooth } = useMemo(() => {
    const options = { frameBufferType: THREE.HalfFloatType, stencilBuffer: false }
    const light = new EffectComposer(gl, { ...options, multisampling: QUALITY.msaa })
    // Each set needs its own copies, but both must look the same: the switch happens in full view.
    const lens = () => ({
      bloom: new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.25, radius: 0.72, levels: QUALITY.tier === 'high' ? 6 : 5 }),
      vignette: new VignetteEffect({ offset: 0.28, darkness: 0 }),
    })
    const a = lens(), b = lens()
    const smooth = new EffectPass(camera, new SMAAEffect())
    light.addPass(new RenderPass(scene, camera))
    light.addPass(smooth)
    light.addPass(new EffectPass(camera, a.bloom, a.vignette, new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL })))

    const sharp = new EffectComposer(gl, { ...options, multisampling: 4 })
    sharp.addPass(new RenderPass(scene, camera))
    sharp.addPass(new EffectPass(camera, b.bloom, b.vignette, new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL })))
    return { light, sharp, lenses: [a, b], smooth }
  }, [gl, scene, camera])

  const fit = () => {
    sharp.setSize(size.width, size.height, false)
    const w = Math.round(size.width * density.current), h = Math.round(size.height * density.current)
    light.inputBuffer.setSize(w, h)
    light.outputBuffer.setSize(w, h)
    light.passes.forEach((p) => p.setSize(w, h))
    // The halo is measured in pixels, so the sharp set blurs at the density of the light one.
    lenses[1].bloom.setSize(w, h)
    motion.lines = h
  }
  useEffect(fit, [light, sharp, size.width, size.height])
  useEffect(() => () => { light.dispose(); sharp.dispose() }, [light, sharp])

  const pace = useRef({ frames: 0, time: 0, slow: 0 })
  useFrame((_, dt) => {
    const { step } = useStore.getState()
    const dark = env.uDark.value
    for (const { bloom, vignette } of lenses) { bloom.intensity = 0.5 + 0.2 * dark; vignette.darkness = 0.3 + 0.32 * dark }
    if (!isLive(step) && !motion.busy && dark === 0 || warmUp.look === 'zone') {
      sharp.render(dt)
      if (warmUp.look !== 'zone') { pace.current.frames = pace.current.time = 0; return }
    }
    // The model needs multisampling for its fine edges. The show is all glow and makes do with a cheaper
    // smoothing pass. The change happens while the screen is black.
    const samples = dark > 0.99 ? 0 : QUALITY.msaa
    if (light.multisampling !== samples) light.multisampling = samples
    smooth.enabled = samples === 0
    light.render(dt)
    if (photo.take) { const take = photo.take; photo.take = null; take(gl.domElement) }

    // Lower the density when the show cannot keep up. Two slow windows in a row, as one is usually a hiccup.
    const c = pace.current
    if (dt > 0.25 || motion.flight || !isLive(step)) { c.frames = c.time = c.slow = 0; return }
    c.frames++; c.time += dt
    if (c.time < 1.6) return
    const fps = c.frames / c.time
    ;(window as unknown as { seatviewFps?: number }).seatviewFps = fps
    c.frames = c.time = 0
    c.slow = fps < 50 ? c.slow + 1 : 0
    if (c.slow > 1 && !pinned && density.current > 0.85) { c.slow = 0; density.current = Math.max(0.85, density.current - 0.15); fit() }
  }, 1)
  return null
}
