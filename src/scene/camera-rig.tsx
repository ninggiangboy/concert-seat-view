import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { currentSeat, isLive, useStore } from '../store'
import { ZONES, seatsOf, type Zone } from '../venue/venue'
import { bowlPickMesh } from './bowl'
import { lerpPose, mapPose, openingShot, poseDistance, poseOfCamera, posePosition, seatLook, zonePose, type Pose } from './camera-poses'
import { clamp01, damp, env, motion, reducedMotion } from './environment'

const ease = (t: number) => { const x = clamp01(t); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2 }
/** For going back: leaves at once, covers most of the way early, lands softly. */
const easeBack = (t: number) => 1 - (1 - clamp01(t) ** 1.3) ** 3.2
const UP = new THREE.Vector3(0, 1, 0)

/** Seconds. Going back is a repeat of something already seen, so it is much shorter than going in. */
const TIMES = { openToMap: 2.1, toOpen: 1.9, toZone: 1.25, toSeat: 2.45, seatToZone: 0.85, zoneToMap: 0.75, seatToMap: 1.05 }

interface Free { pos: THREE.Vector3; quat: THREE.Quaternion; fov: number; shiftX: number; shiftY: number }

export function CameraRig() {
  const { gl, size } = useThree()
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const recenter = useStore((s) => s.recenter)

  const r = useRef({
    mode: 'orbit' as 'orbit' | 'fly' | 'seat' | 'open',
    back: false, lift: false,
    pose: mapPose(size.width, size.height), from: mapPose(size.width, size.height),
    t: 0, duration: 1, key: '', lastZone: null as Zone | null,
    a: null as Free | null, b: null as Free | null, bend: new THREE.Vector3(),
    // Viewer input on top of the pose.
    az: 0, el: 0, zoom: 1, sAz: 0, sEl: 0, sZoom: 1,
    yaw: 0, pitch: 0, lens: 1, sYaw: 0, sPitch: 0, sLens: 1, vYaw: 0,
    shiftX: 0, shiftY: 0, drift: 0, leanX: 0, leanY: 0,
  })
  const pointer = useRef({ x: 0, y: 0, inside: false, moved: false, down: null as null | { x: number; y: number; far: boolean }, touches: new Map<number, { x: number; y: number }>(), pinch: 0, click: null as null | { x: number; y: number; touch: boolean } })
  const ray = useMemo(() => new THREE.Raycaster(), [])
  const v = useMemo(() => ({ a: new THREE.Vector3(), m: new THREE.Matrix4(), e: new THREE.Euler(0, 0, 0, 'YXZ') }), [])

  useEffect(() => { r.current.yaw = 0; r.current.pitch = 0; r.current.lens = 1; r.current.vYaw = 0 }, [recenter])

  useEffect(() => {
    const el = gl.domElement
    const p = pointer.current, s = r.current
    const local = (e: PointerEvent) => { const b = el.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top } }
    const turn = (dx: number, dy: number) => {
      const { step } = useStore.getState()
      if (step === 'zone') { s.az -= dx * 0.005; s.el += dy * 0.004; s.el = Math.max(-0.35, Math.min(0.9, s.el)) }
      if (step === 'seat' && s.mode === 'seat') {
        const k = (camera.fov / size.height) * (Math.PI / 180) * 1.35
        s.yaw += dx * k; s.pitch = Math.max(-1.25, Math.min(1.35, s.pitch + dy * k)); s.vYaw = dx * k
      }
    }
    const zoomBy = (f: number) => {
      const { step } = useStore.getState()
      if (step === 'zone') s.zoom = Math.max(0.42, Math.min(1.7, s.zoom * f))
      if (step === 'seat') s.lens = Math.max(0.42, Math.min(1.35, s.lens * f))
    }
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId)
      const q = local(e)
      p.touches.set(e.pointerId, q)
      p.down = { ...q, far: p.touches.size > 1 }
      s.vYaw = 0
      if (p.touches.size === 2) { const [a, b] = [...p.touches.values()]; p.pinch = Math.hypot(a.x - b.x, a.y - b.y) }
    }
    const move = (e: PointerEvent) => {
      const q = local(e), old = p.touches.get(e.pointerId)
      p.x = q.x; p.y = q.y; p.inside = true; p.moved = true
      if (!old) return
      p.touches.set(e.pointerId, q)
      if (p.touches.size === 2) {
        const [a, b] = [...p.touches.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (p.pinch) zoomBy(p.pinch / d)
        p.pinch = d
        return
      }
      if (p.down && !p.down.far && Math.hypot(q.x - p.down.x, q.y - p.down.y) > (e.pointerType === 'touch' ? 10 : 5)) p.down.far = true
      if (p.down?.far) turn(q.x - old.x, q.y - old.y)
    }
    const upEv = (e: PointerEvent) => {
      const q = local(e)
      p.touches.delete(e.pointerId)
      if (e.type === 'pointerup' && p.down && !p.down.far && p.touches.size === 0) p.click = { ...q, touch: e.pointerType === 'touch' }
      if (p.touches.size === 0) { p.down = null; p.pinch = 0 }
      if (e.pointerType === 'touch') p.inside = false
    }
    const leave = () => { p.inside = false; p.moved = true }
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomBy(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)) }
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,select,button,dialog,summary')) return
      const step = 34
      const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }
      if (moves[e.key]) { e.preventDefault(); const [dx, dy] = moves[e.key]; useStore.getState().step === 'seat' ? turn(dx * 1.6, dy * 1.6) : turn(-dx, -dy) }
    }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', upEv); el.addEventListener('pointercancel', upEv)
    el.addEventListener('pointerleave', leave); el.addEventListener('wheel', wheel, { passive: false })
    addEventListener('keydown', key)
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', upEv); el.removeEventListener('pointercancel', upEv)
      el.removeEventListener('pointerleave', leave); el.removeEventListener('wheel', wheel)
      removeEventListener('keydown', key)
    }
  }, [gl, camera, size.height])

  const snapshot = (): Free => ({ pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov, shiftX: r.current.shiftX, shiftY: r.current.shiftY })
  const freeOf = (p: Pose): Free => {
    const pos = posePosition(p)
    return { pos, quat: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, p.target, UP)), fov: p.fov, shiftX: p.shiftX, shiftY: p.shiftY }
  }

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const s = r.current
    const st = useStore.getState()
    const { width: w, height: h } = size
    const quick = reducedMotion()
    const seat = currentSeat(st)

    // Choose a move whenever the step changes.
    const key = `${st.step}|${st.zone?.id ?? ''}|${st.step === 'seat' ? st.seatIndex : ''}`
    if (key !== s.key) {
      const first = s.key === ''
      s.key = key
      if (st.step === 'open') {
        const look = openingShot(0, w, h)
        s.a = snapshot()
        s.b = { pos: look.eye, quat: new THREE.Quaternion().setFromRotationMatrix(v.m.lookAt(look.eye, look.target, UP)), fov: look.fov, shiftX: 0, shiftY: 0 }
        s.bend.lerpVectors(s.a.pos, s.b.pos, 0.7)
        s.mode = first ? 'open' : 'fly'; s.back = true; s.t = 0; s.duration = quick ? 0.01 : TIMES.toOpen
        s.drift = s.leanX = s.leanY = 0
      } else       if (st.step === 'seat' && seat) {
        if (s.mode === 'orbit' && st.zone && (first || poseDistance(s.pose) > 400)) { s.pose = zonePose(st.zone, w, h); applyPose(s.pose) }
        const look = seatLook(seat, w, h)
        s.a = snapshot()
        s.b = { pos: look.eye, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(look.pitch, look.yaw, 0, 'YXZ')), fov: look.fov, shiftX: 0, shiftY: 0 }
        s.bend.lerpVectors(s.a.pos, s.b.pos, 0.55).addScaledVector(UP, 5)
        s.mode = 'fly'; s.back = false; s.t = 0; s.duration = quick ? 0.01 : TIMES.toSeat
        s.yaw = s.pitch = s.sYaw = s.sPitch = s.vYaw = 0; s.lens = s.sLens = 1
      } else if (s.mode !== 'orbit' && !first) {
        const opening = s.mode === 'open'
        s.a = snapshot(); s.t = 0; s.back = !opening
        if (st.step === 'map') {
          // Lift straight off from wherever the viewer is looking, in one move.
          s.mode = 'orbit'; s.lift = true; s.from = s.pose = poseOfCamera(camera, s.shiftX, s.shiftY); s.duration = quick ? 0.01 : opening ? TIMES.openToMap : TIMES.seatToMap
        } else {
          const via = zonePose((st.zone ?? s.lastZone)!, w, h)
          s.b = freeOf(via); s.pose = via
          s.bend.lerpVectors(s.a.pos, s.b.pos, 0.4).addScaledVector(UP, 4)
          s.mode = 'fly'; s.duration = quick ? 0.01 : TIMES.seatToZone
        }
      } else if (!first) {
        s.from = s.pose; s.t = 0; s.back = st.step === 'map'; s.lift = false
        s.duration = quick ? 0.01 : s.back ? TIMES.zoneToMap : TIMES.toZone
      }
      if (st.zone !== s.lastZone || st.step === 'map') { s.az = s.el = 0; s.zoom = 1 }
      if (st.zone) s.lastZone = st.zone
      if (first && st.step === 'zone' && st.zone) {
        const goal = zonePose(st.zone, w, h)
        s.mode = 'orbit'; s.from = s.pose = { ...goal, height: goal.height * 1.9, el: goal.el + 0.2, az: goal.az + 0.25 }; s.t = 0; s.duration = quick ? 0.01 : 2
      }
    }

    if (s.mode === 'orbit') {
      if (st.ready) s.t += dt / s.duration
      const k = quick ? 1 : (s.back ? easeBack : ease)(s.t)
      const goal = st.step === 'zone' && st.zone ? zonePose(st.zone, w, h) : mapPose(w, h)
      s.sAz = damp(s.sAz, s.az, 9, dt); s.sEl = damp(s.sEl, s.el, 9, dt); s.sZoom = damp(s.sZoom, s.zoom, 9, dt)
      if (st.step === 'zone') { goal.az += s.sAz; goal.el = Math.min(1.45, Math.max(0.16, goal.el + s.sEl)); goal.height *= s.sZoom }
      s.pose = k >= 1 ? goal : lerpPose(s.from, goal, k, s.lift ? 1 - (1 - k) ** 1.9 : k)
      applyPose(s.pose)
    } else if (s.mode === 'fly' && s.a && s.b) {
      s.t += dt / s.duration
      const k = (s.back ? easeBack : ease)(s.t), q = 1 - k
      camera.position.set(0, 0, 0).addScaledVector(s.a.pos, q * q).addScaledVector(s.bend, 2 * q * k).addScaledVector(s.b.pos, k * k)
      camera.quaternion.slerpQuaternions(s.a.quat, s.b.quat, s.back ? k : ease(s.t * 1.08))
      setLens(s.a.fov + (s.b.fov - s.a.fov) * k, s.a.shiftX * q, s.a.shiftY * q, st.step === 'seat' ? 0.12 : 0.4, 5200)
      if (!isLive(st.step)) { s.shiftX = s.b.shiftX * k; s.shiftY = s.b.shiftY * k; setLens(camera.fov, s.shiftX, s.shiftY, 0.4, 5200) }
      if (s.t >= 1) {
        if (st.step === 'seat' || st.step === 'open') s.mode = st.step
        else { s.mode = 'orbit'; s.from = s.pose; s.t = 1 }
      }
    } else if (s.mode === 'open') {
      if (st.ready) s.drift += dt * (quick ? 0.12 : 1)
      const p = pointer.current, follow = p.inside && !quick
      s.leanX = damp(s.leanX, follow ? (p.x / w) * 2 - 1 : 0, 2, dt); s.leanY = damp(s.leanY, follow ? (p.y / h) * 2 - 1 : 0, 2, dt)
      const look = openingShot(s.drift, w, h, s.leanX, s.leanY)
      camera.position.copy(look.eye); camera.up.copy(UP); camera.lookAt(look.target)
      setLens(look.fov, 0, 0, 0.4, 5200)
    } else if (s.mode === 'seat' && seat) {
      const look = seatLook(seat, w, h)
      if (!pointer.current.down && Math.abs(s.vYaw) > 1e-4) { s.yaw += s.vYaw; s.vYaw *= Math.exp(-5 * dt) }
      s.sYaw = damp(s.sYaw, s.yaw, 12, dt); s.sPitch = damp(s.sPitch, s.pitch, 12, dt); s.sLens = damp(s.sLens, s.lens, 9, dt)
      const breathe = quick ? 0 : 1
      const t = env.uTime.value
      camera.position.copy(look.eye).add(v.a.set(Math.sin(t * 0.7) * 0.012, Math.sin(t * 1.1) * 0.01, 0).multiplyScalar(breathe))
      const pitch = Math.max(-1.45, Math.min(1.5, look.pitch + s.sPitch))
      camera.quaternion.setFromEuler(v.e.set(pitch, look.yaw + s.sYaw, 0))
      setLens(look.fov * s.sLens, 0, 0, 0.1, 5200)
      const off = Math.abs(Math.atan2(Math.sin(s.sYaw), Math.cos(s.sYaw))) > 0.95
      if (off !== st.lookingAway) st.set({ lookingAway: off })
    }
    motion.flight = s.mode === 'fly' || (s.mode === 'orbit' && s.t < 1)
    motion.busy = s.mode === 'fly' || (s.mode === 'orbit' && (s.t < 1 || Math.abs(s.az - s.sAz) + Math.abs(s.el - s.sEl) + Math.abs(s.zoom - s.sZoom) > 0.004))
    env.uScale.value = (motion.lines / 2) / Math.tan((camera.fov * Math.PI) / 360)

    pick(st, w, h)
  })

  function setLens(fov: number, shiftX: number, shiftY: number, near: number, far: number) {
    camera.fov = fov; camera.near = near; camera.far = far
    camera.aspect = size.width / size.height
    r.current.shiftX = shiftX; r.current.shiftY = shiftY
    camera.setViewOffset(size.width, size.height, -shiftX, -shiftY, size.width, size.height)
    camera.updateMatrixWorld()
  }
  function applyPose(p: Pose) {
    posePosition(p, camera.position)
    camera.up.copy(UP)
    camera.lookAt(p.target)
    const d = poseDistance(p)
    // The nearest thing below a high camera is the stadium rim, so the near plane can follow it. That keeps thin floor blocks crisp.
    const clear = env.uDark.value < 0.3 ? camera.position.y - 52 : 0
    setLens(p.fov, p.shiftX, p.shiftY, Math.max(0.5, clear, d - 330), env.uDark.value > 0 ? Math.max(d + 900, 6000) : d + 900)
  }

  function pick(st: ReturnType<typeof useStore.getState>, w: number, h: number) {
    const p = pointer.current
    const click = p.click
    p.click = null
    const settled = r.current.mode === 'orbit' && r.current.t >= 0.45
    if (isLive(st.step) || !settled) { gl.domElement.style.cursor = st.step === 'seat' ? (p.down ? 'grabbing' : 'grab') : ''; return }
    if (!p.moved && !click) return
    p.moved = false
    const at = click ?? p
    const live = !!click || (p.inside && !p.down?.far)

    let seatHit: number | null = null
    if (live && st.step === 'zone' && st.zone) {
      // Nearest seat on screen, so small seats stay easy to hit with a finger.
      let best = click?.touch ? 26 : 20
      seatsOf(st.zone).forEach((s, i) => {
        v.a.set(s.x, s.y + 0.55, s.z).project(camera)
        if (v.a.z > 1) return
        const d = Math.hypot((v.a.x * 0.5 + 0.5) * w - at.x, (0.5 - v.a.y * 0.5) * h - at.y)
        if (d < best) { best = d; seatHit = i }
      })
    }
    let zoneHit: Zone | null = null
    if (live && seatHit === null && bowlPickMesh.current) {
      ray.setFromCamera(new THREE.Vector2((at.x / w) * 2 - 1, 1 - (at.y / h) * 2), camera)
      const index = bowlPickMesh.current.geometry.getAttribute('aZone')
      for (const hit of ray.intersectObject(bowlPickMesh.current)) {
        const z = ZONES[index.getX(hit.face!.a)]
        if ((env.uZones.value.image.data as Float32Array)[z.index * 4 + 3] < 0.5) continue
        if (z.sellable && z !== st.zone) zoneHit = z
        break
      }
    }
    if (click) {
      if (seatHit !== null) {
        if (!seatsOf(st.zone!)[seatHit].sold) return st.openSeat(seatHit)
      } else if (zoneHit) return st.openZone(zoneHit)
    }
    if (seatHit !== st.hoverSeat || zoneHit !== st.hoverZone) st.set({ hoverSeat: seatHit, hoverZone: zoneHit })
    const usable = zoneHit || (seatHit !== null && !seatsOf(st.zone!)[seatHit].sold)
    gl.domElement.style.cursor = usable ? 'pointer' : st.step === 'zone' ? (p.down ? 'grabbing' : 'grab') : ''
  }

  return null
}

/** Keeps the HTML tooltip glued to whatever is hovered. */
export function TipAnchor() {
  const { camera, size } = useThree()
  const p = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const tip = document.getElementById('tip')
    if (!tip) return
    const { step, zone, hoverSeat, hoverZone } = useStore.getState()
    if (step === 'zone' && zone && hoverSeat !== null) { const s = seatsOf(zone)[hoverSeat]; p.set(s.x, s.y + 1.35, s.z) }
    else if (hoverZone) p.set(hoverZone.center.x, hoverZone.center.y + 2, hoverZone.center.z)
    else return
    p.project(camera)
    const x = (p.x * 0.5 + 0.5) * size.width, y = (0.5 - p.y * 0.5) * size.height
    const half = tip.offsetWidth / 2 + 8
    tip.style.transform = `translate(${Math.min(size.width - half, Math.max(half, x))}px, ${Math.max(tip.offsetHeight + 80, y - (step === 'map' ? 14 : 4))}px) translate(-50%, -100%)`
  })
  return null
}
