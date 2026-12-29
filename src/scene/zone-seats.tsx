import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { ZONES, hash, seatsOf, type Zone } from '../venue/venue'
import { clamp01, damp, env, litMaterial, warmUp } from './environment'
import { detailedSeat, standingMark } from './geometry'

const SOLD = new THREE.Color('#4a4058'), PICK = new THREE.Color('#fff0d2')
const MAX = Math.max(800, ...ZONES.map((z) => (z.standing ? seatsOf(z).length : 0)))
const tint = new THREE.Color()

/** Rounded, individually animated seats for the chosen zone. Free seats are lit from inside. */
export function ZoneSeats() {
  const zone = useStore((s) => s.zone)
  const mesh = useRef<THREE.InstancedMesh>(null!)
  const { geometry, mark, glow } = useMemo(() => {
    const geometry = detailedSeat(), mark = standingMark(), glow = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)
    geometry.setAttribute('aGlow', glow); mark.setAttribute('aGlow', glow)
    return { geometry, mark, glow }
  }, [])
  const material = useMemo(() => litMaterial({ roughness: 0.38 }, {
    vertex: 'attribute float aGlow; varying float vGlow; varying float vUp;',
    transform: 'vGlow = aGlow; vUp = position.y;',
    fragment: 'varying float vGlow; varying float vUp;',
    color: 'vec3 lamp = diffuseColor.rgb; diffuseColor.rgb = mix(diffuseColor.rgb*0.55, mix(vec3(0.75), vec3(0.60,0.012,0.028), step(0.01, vGlow)), uDark);',
    // Brightest where the shell curves away, like light held in translucent plastic.
    emissive: `{ vec3 n = normalize(vWNorm), V = normalize(cameraPosition - vWPos); float rim = pow(clamp(1.0 - abs(dot(n, V)), 0.0, 1.0), 2.0);
      totalEmissiveRadiance += lamp * vGlow * (1.0-uDark) * (0.08 + 0.50*pow(max(n.y, 0.0), 1.5) + 0.35*rim + 1.45*pow(smoothstep(0.44, 0.94, vUp), 2.2)); }`,
  }), [])
  const anim = useRef({ zone: null as Zone | null, age: 0, lift: new Float32Array(MAX), settled: false, fold: 0.62 })
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), s: new THREE.Matrix4(), c: new THREE.Color() }), [])

  useEffect(() => {
    if (!zone) return
    anim.current = { zone, age: 0, lift: new Float32Array(MAX), settled: false, fold: 0.62 }
  }, [zone])

  useFrame((_, rawDt) => {
    const a = anim.current
    const { step, hoverSeat, seatIndex } = useStore.getState()
    // Coloured from the start: adding colours later would need another shader.
    if (warmUp.look === 'zone') { mesh.current.visible = true; mesh.current.count = 1; if (!mesh.current.instanceColor) mesh.current.setColorAt(0, SOLD); return }
    mesh.current.visible = !!a.zone && step !== 'map'
    if (!mesh.current.visible || !a.zone) return
    const dt = Math.min(rawDt, 0.05)
    a.age += dt
    const seats = seatsOf(a.zone)
    const lamp = tint.set(a.zone.category.color)
    mesh.current.count = seats.length
    mesh.current.geometry = a.zone.standing ? mark : geometry
    // The marks give way to the people.
    if (a.zone.standing && env.uDark.value > 0.5) { mesh.current.visible = false; return }
    let moving = a.age < 1.2
    // Sold seats are folded while choosing and open once their owners sit in them.
    const fold = step === 'seat' ? 1 : 0.62
    if (Math.abs(a.fold - fold) > 0.002) { a.fold = damp(a.fold, fold, 6, dt); moving = true } else a.fold = fold
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i]
      const active = i === hoverSeat || i === seatIndex
      // Once the viewer sits down, the seat is back in its place under them.
      const goal = active && step !== 'seat' ? 1 : 0
      if (Math.abs(a.lift[i] - goal) > 0.002) { a.lift[i] = damp(a.lift[i], goal, 18, dt); moving = true } else a.lift[i] = goal
      if (!moving && a.settled) continue
      // Rows rise one after another when the zone opens.
      const grow = clamp01((a.age - 0.12 - (s.row - a.zone.rowFrom) * 0.016) / 0.36)
      const pop = 1 - (1 - grow) ** 3
      const size = pop * (1 + a.lift[i] * 0.16)
      tmp.m.makeRotationY(Math.atan2(s.fx, s.fz)).setPosition(s.x, s.y + a.lift[i] * 0.3, s.z)
      // Sold seats sit lower, so status does not depend on colour alone.
      tmp.s.makeScale(size, size * (s.sold ? a.fold : 1), size)
      mesh.current.setMatrixAt(i, tmp.m.multiply(tmp.s))
      tmp.c.copy(s.sold ? SOLD : lamp).multiplyScalar(0.9 + hash(i * 3.1) * 0.14).lerp(PICK, a.lift[i] * (s.sold ? 0.25 : 1))
      glow.setX(i, s.sold ? 0 : 0.8 + a.lift[i] * 1.5)
      mesh.current.setColorAt(i, tmp.c)
    }
    if (moving || !a.settled) {
      mesh.current.instanceMatrix.needsUpdate = true
      glow.needsUpdate = true
      if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
    }
    a.settled = !moving
  })

  return <instancedMesh ref={mesh} args={[geometry, material, MAX]} receiveShadow frustumCulled={false} raycast={() => null} />
}
