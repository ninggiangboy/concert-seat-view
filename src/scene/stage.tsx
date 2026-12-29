import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Deck } from '../venue/shows'
import { STAGE, STAGE_HEIGHT, TOWER_HALF } from '../venue/venue'
import { GLSL_ENV, env, litMaterial } from './environment'
import { strut } from './geometry'
import { Beams, Haze } from './lights'
import { Performers } from './performers'
import { Screens } from './screens'

const centre = STAGE.place === 'centre'
/** Runways and heads are a step lower than the main stage. */
const LOW = 1.88

function buildRig() {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const out: THREE.Matrix4[] = []
  const truss = (a: THREE.Vector3, b: THREE.Vector3, n: number) => {
    const w = 0.55
    for (const [dy, dz] of [[w, w], [w, -w], [-w, w], [-w, -w]]) out.push(strut(a.clone().add(v(0, dy, dz)), b.clone().add(v(0, dy, dz)), 0.14))
    for (let i = 0; i < n; i++) {
      const p = a.clone().lerp(b, i / n), q = a.clone().lerp(b, (i + 1) / n)
      out.push(strut(p.clone().add(v(0, -w, w)), q.clone().add(v(0, w, w)), 0.08), strut(p.clone().add(v(0, w, -w)), q.clone().add(v(0, -w, -w)), 0.08))
    }
  }
  if (STAGE.place === 'centre') {
    // A ring of steel over the stage, hung on masts or from the roof.
    const n = 24, y = 27
    for (const r of [8.6, 11]) for (let i = 0; i < n; i++) {
      const p = (k: number, h: number) => v(Math.sin((k / n) * Math.PI * 2) * r, h, Math.cos((k / n) * Math.PI * 2) * r)
      out.push(strut(p(i, y), p(i + 1, y), 0.16), strut(p(i, y - 1.2), p(i + 1, y - 1.2), 0.16), strut(p(i, y - 1.2), p(i + 1, y), 0.08))
    }
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * Math.PI * 2; out.push(strut(v(Math.sin(a) * 9.8, y, Math.cos(a) * 9.8), v(Math.sin(a) * 15, 78, Math.cos(a) * 15), 0.07)) }
    for (const [x, z] of STAGE.towers) for (const h of [y, y - 1.2]) { const l = Math.hypot(x, z); out.push(strut(v(x, h, z), v((x / l) * 10.6, h, (z / l) * 10.6), 0.15)) }
    // Speaker arrays hang between the screens.
    for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) {
      const a = (k + 0.5) * (Math.PI / 2), q = 14.2 - i * i * 0.02
      out.push(new THREE.Matrix4().compose(v(Math.sin(a) * q, 25 - i * 0.72, Math.cos(a) * q), new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 0.035, a, 0, 'YXZ')), v(1.5, 0.6, 1)))
    }
    return out
  }
  truss(v(-31, 25, -51), v(31, 25, -51), 26)
  truss(v(-24, 25.4, -61), v(24, 25.4, -61), 20)
  for (const x of [-42, 42]) for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) out.push(strut(v(x + dx, 0, -58 + dz), v(x + dx, 24, -58 + dz), 0.16))
  // Hanging speaker arrays.
  // They hang clear of the round screens when there are any.
  const hang = STAGE.screens === 'discs' ? 17.6 : 25.5
  for (const x of [-hang, hang]) for (let i = 0; i < 12; i++) {
    out.push(new THREE.Matrix4().compose(v(x, 21.4 - i * 0.72, -47 - (i * i) * 0.018), new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 0.035, 0, 0)), v(2.1, 0.6, 1.1)))
  }
  return out
}

/** Drawn only during the show: while choosing a seat they would stand in front of the seats. */
function buildTowers() {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const out: THREE.Matrix4[] = []
  for (const [x, z] of STAGE.towers) {
    const w = TOWER_HALF - 0.15, top = STAGE.towerHeight
    for (const [dx, dz] of [[-w, -w], [w, -w], [-w, w], [w, w]]) out.push(strut(v(x + dx, 0, z + dz), v(x + dx, top, z + dz), 0.13))
    for (let y = 0; y < top - 1; y += 2.5) for (const s of [-1, 1]) {
      out.push(strut(v(x - w, y, z + s * w), v(x + w, y + 2.5, z + s * w), 0.07), strut(v(x + s * w, y, z - w), v(x + s * w, y + 2.5, z + w), 0.07))
      out.push(strut(v(x - w, y + 2.5, z + s * w), v(x + w, y + 2.5, z + s * w), 0.07))
    }
    if (STAGE.place === 'centre') continue
    // Delay speakers face away from the stage.
    for (let i = 0; i < 8; i++) out.push(new THREE.Matrix4().compose(v(x, top - 0.6 - i * 0.55, z + 1.7 - i * i * 0.012), new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 0.03, 0, 0)), v(1.3, 0.48, 0.8)))
  }
  return out
}

/** A runway, stage head or second stage with a line of light along its edge. */
function Platform({ deck: { shape, x, z, w, d, turn = 0 }, top, edge }: { deck: Deck; top: THREE.Material; edge: THREE.Material }) {
  const at: [number, number, number] = [x, LOW / 2, z]
  if (shape === 'round') return (
    <>
      <mesh position={at} material={top} castShadow receiveShadow><cylinderGeometry args={[w, w, LOW, 64]} /></mesh>
      <mesh position={[x, LOW - 0.12, z]} rotation-x={Math.PI / 2} material={edge}><torusGeometry args={[w, 0.075, 6, 96]} /></mesh>
    </>
  )
  if (shape === 'diamond') return (
    <>
      <mesh position={at} scale={[w, 1, d]} material={top} castShadow receiveShadow><cylinderGeometry args={[1, 1, LOW, 4]} /></mesh>
      {[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sz]) => (
        <mesh key={`${sx}${sz}`} position={[x + (sx * w) / 2, LOW - 0.12, z + (sz * d) / 2]} rotation-y={Math.atan2(sz * d, sx * w)} material={edge}><boxGeometry args={[Math.hypot(w, d), 0.13, 0.08]} /></mesh>
      ))}
    </>
  )
  return (
    <group position={[x, 0, z]} rotation-y={turn}>
      <mesh position-y={LOW / 2} material={top} castShadow receiveShadow><boxGeometry args={[w * 2, LOW, d * 2]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} position={[s * w, LOW - 0.12, 0]} material={edge}><boxGeometry args={[0.08, 0.13, d * 2]} /></mesh>)}
      <mesh position={[0, LOW - 0.12, d]} material={edge}><boxGeometry args={[w * 2, 0.13, 0.08]} /></mesh>
    </group>
  )
}

export function Stage() {
  const towers = useRef<THREE.InstancedMesh>(null!)
  const masts = useMemo(buildTowers, [])
  useEffect(() => { masts.forEach((t, i) => towers.current.setMatrixAt(i, t)); if (towers.current) towers.current.instanceMatrix.needsUpdate = true }, [masts])
  useFrame(() => { if (towers.current) towers.current.visible = env.uDark.value > 0.3 })
  const rig = useMemo(buildRig, [])
  const mats = useMemo(() => ({
    deck: litMaterial({ roughness: 0.35 }, {
      color: 'diffuseColor.rgb = vec3(0.055,0.055,0.065);',
      // On the chart the stage is the brightest thing in the house.
      emissive: `totalEmissiveRadiance += vec3(1.20,0.84,0.46) * uMap * (1.0-uDark) * (0.72 + 0.4*${centre ? 'smoothstep(24.0, 6.0, length(vWPos.xz))' : 'smoothstep(-40.0, -66.0, vWPos.z)'}) * step(0.5, vWNorm.y);`,
    }),
    desk: litMaterial({ roughness: 0.4 }, { color: 'diffuseColor.rgb = vec3(0.055,0.055,0.065);' }),
    rig: litMaterial({ roughness: 0.5 }, { color: 'if (uMap > hash21(floor(gl_FragCoord.xy))) discard; diffuseColor.rgb = vec3(0.075,0.075,0.085);' }),
    edge: new THREE.ShaderMaterial({
      uniforms: env, vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.0); }',
      fragmentShader: `${GLSL_ENV} varying vec3 vP; void main(){ if (vP.y > 4.0 && uMap > hash21(floor(gl_FragCoord.xy))) discard; float run = 0.5+0.5*sin((length(vP.xz - vec2(0.0, ORIGIN_Z)) + vP.y)*0.45 - uTime*3.0); gl_FragColor = vec4(vec3(0.01) + vec3(1.0,0.55,0.28)*1.1*(1.0-uDark)*(1.0-uMap) + mix(uColB,uColA,run)*(0.7+1.5*run)*uShow, 1.0); }`,
    }),
  }), [])
  const W = STAGE.halfWidth * 2, depth = STAGE.frontZ - STAGE.backZ

  return (
    <group>
      {centre ? (
        <>
          <mesh position-y={STAGE_HEIGHT / 2} rotation-y={Math.PI / STAGE.sides} material={mats.deck} castShadow receiveShadow><cylinderGeometry args={[STAGE.radius, STAGE.radius, STAGE_HEIGHT, STAGE.sides]} /></mesh>
          <mesh position-y={STAGE_HEIGHT - 0.1} rotation={[Math.PI / 2, 0, Math.PI / STAGE.sides + Math.PI / 2]} material={mats.edge}><torusGeometry args={[STAGE.radius, 0.09, 6, STAGE.sides]} /></mesh>
        </>
      ) : (
        <>
          <mesh position={[0, STAGE_HEIGHT / 2, STAGE.backZ + depth / 2]} material={mats.deck} castShadow receiveShadow><boxGeometry args={[W, STAGE_HEIGHT, depth]} /></mesh>
          <mesh position={[0, STAGE_HEIGHT + 0.55, -61.5]} material={mats.deck} castShadow receiveShadow><boxGeometry args={[Math.min(38, W * 0.66), 1.1, 6]} /></mesh>
          <mesh position={[0, STAGE_HEIGHT - 0.14, STAGE.frontZ + 0.03]} material={mats.edge}><boxGeometry args={[W, 0.16, 0.08]} /></mesh>
        </>
      )}
      {STAGE.decks.map((d, i) => <Platform key={i} deck={d} top={mats.deck} edge={mats.edge} />)}
      <Screens back={mats.rig} edge={mats.edge} />
      <instancedMesh
        args={[undefined, undefined, rig.length]} material={mats.rig} frustumCulled={false} raycast={() => null}
        ref={(m) => { if (m) { rig.forEach((t, i) => m.setMatrixAt(i, t)); m.instanceMatrix.needsUpdate = true } }}
      ><boxGeometry args={[1, 1, 1]} /></instancedMesh>
      {masts.length > 0 && <instancedMesh ref={towers} args={[undefined, undefined, masts.length]} material={mats.rig} frustumCulled={false} raycast={() => null}><boxGeometry args={[1, 1, 1]} /></instancedMesh>}
      {STAGE.desks.map(({ x, z, w, d, screen }) => (
        <group key={`${x}/${z}`} position={[x, 0, z]} rotation-y={z < -40 ? Math.PI : 0}>
          <mesh position-y={0.6} material={mats.desk} castShadow receiveShadow><boxGeometry args={[w * 2, 1.2, d * 2]} /></mesh>
          <mesh position={[0, 1.6, -d * 0.53]} material={mats.rig} castShadow><boxGeometry args={[w * 1.45, 0.8, 1]} /></mesh>
          {[-d, d].map((k) => <mesh key={k} position={[0, 1.12, k]} material={mats.edge}><boxGeometry args={[w * 2, 0.07, 0.07]} /></mesh>)}
          {[-0.47, -0.16, 0.16, 0.47].map((k) => <mesh key={k} position={[k * w, 2.25, -d / 2]} rotation-x={-0.2} material={mats.edge}><boxGeometry args={[Math.min(1.1, w * 0.26), 0.6, 0.04]} /></mesh>)}
          {screen && <mesh position={[0, 3.4, d - 0.4]} material={mats.rig} castShadow><boxGeometry args={[w * 1.9, 2.4, 0.3]} /></mesh>}
        </group>
      ))}
      <Performers />
      <Haze />
      <Beams />
    </group>
  )
}
