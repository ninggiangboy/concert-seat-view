import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { STAGE, STAGE_Z } from '../venue/venue'
import { GLSL_ENV, QUALITY, env, show } from './environment'

const centre = STAGE.place === 'centre'

interface Fixture { x: number; y: number; z: number; aim?: number; pan: number; tilt: number; group: number; len: number; width: number; gain: number }
function buildFixtures(): Fixture[] {
  const f: Fixture[] = []
  if (STAGE.place === 'centre') {
    // Everything hangs from the ring over the stage or stands on its edge, and points away from it.
    const around = (n: number, radius: number, y: number, tilt: number, group: number, len: number, width: number, gain: number) => {
      for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; f.push({ x: Math.sin(a) * radius, y, z: Math.cos(a) * radius, aim: a, pan: 0.12, tilt, group, len, width, gain }) }
    }
    around(16, 10, 26.4, 0.16, 0, 105, 2.4, 0.26); around(12, STAGE.radius - 0.4, 2.4, 0.95, 1, 90, 1.8, 0.34); around(8, 10.5, 15.6, 0.02, 2, 80, 1.7, 0.2); around(8, 34, 70, -1.25, 3, 88, 4.6, 0.1)
    return f
  }
  for (let i = 0; i < 14; i++) f.push({ x: -26 + i * 4, y: 24.4, z: -51, pan: (i - 6.5) * 0.09, tilt: 0.28, group: 0, len: 125, width: 2.5, gain: 0.27 })
  for (let i = 0; i < 12; i++) f.push({ x: -27.5 + i * 5, y: 3, z: -68, pan: (i - 5.5) * 0.13, tilt: 1.12, group: 1, len: 100, width: 2, gain: 0.42 })
  for (let i = 0; i < 10; i++) f.push({ x: i % 2 ? 42 : -42, y: 5 + Math.floor(i / 2) * 4, z: -57, pan: i % 2 ? -0.35 : 0.35, tilt: 0.25 + Math.floor(i / 2) * 0.11, group: 2, len: 120, width: 1.7, gain: 0.27 })
  for (let i = 0; i < 8; i++) f.push({ x: i % 2 ? 33 : -33, y: 71, z: -38 + Math.floor(i / 2) * 24, pan: i % 2 ? -0.35 : 0.35, tilt: -1.2, group: 3, len: 92, width: 4.6, gain: 0.10 })
  return f.sort((a, b) => a.group - b.group)
}

export function Beams() {
  const fixtures = useMemo(() => {
    const all = buildFixtures()
    if (QUALITY.beams >= all.length) return all
    return all.filter((_, i) => (i * QUALITY.beams) % all.length < QUALITY.beams)
  }, [])
  const beam = useRef<THREE.InstancedMesh>(null!)
  const lens = useRef<THREE.InstancedMesh>(null!)
  const geometry = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 0.1, 1, 18, 1, true).translate(0, 0.5, 0)
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(Float32Array.from(fixtures.flatMap((f, i) => [f.gain, i % 2])), 2))
    return g
  }, [fixtures])
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: env, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 aInfo; varying float vY; varying vec3 vN; varying vec3 vP; varying vec3 vAxis; varying vec2 vI;
      void main(){ vY = position.y; vI = aInfo; vec4 w = instanceMatrix*vec4(position,1.0); vP = w.xyz; vAxis = normalize(instanceMatrix[1].xyz);
        vN = normalize(mat3(instanceMatrix)*vec3(position.x,0.0,position.z)); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${GLSL_ENV} varying float vY; varying vec3 vN; varying vec3 vP; varying vec3 vAxis; varying vec2 vI;
      void main(){ vec3 V = cameraPosition - vP; float dist = length(V); vec3 side = V - vAxis*dot(V, vAxis); side /= max(length(side), 1e-3);
        float edge = pow(abs(dot(normalize(vN), side)), 2.6);
        float fall = pow(max(1.0-vY, 0.0), 1.7)*0.85 + 0.9*exp(-vY*26.0);
        float haze = 0.72 + 0.28*sin(vP.x*0.11 + sin(vP.y*0.17 - uTime*0.35)*1.6 + uTime*0.22);
        vec3 c = mix(uColA, uColB, vI.y);
        gl_FragColor = vec4(c*edge*fall*haze*vI.x*1.9*uShow*(0.85+0.25*uBeat)*smoothstep(0.5,9.0,dist), 1.0); }`,
  }), [])
  const lensMat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: env,
    vertexShader: 'varying float vI; void main(){ vI = float(gl_InstanceID); gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.0); }',
    fragmentShader: `${GLSL_ENV} varying float vI; void main(){ vec3 c = mix(uColA, uColB, mod(vI,2.0)); gl_FragColor = vec4(vec3(0.02) + mix(c, vec3(1.0), 0.55)*5.0*uShow, 1.0); }`,
  }), [])
  const tools = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), d: new THREE.Vector3(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), one: new THREE.Vector3(0.34, 0.34, 0.34), small: new THREE.Vector3(0.15, 0.15, 0.15) }), [])
  useEffect(() => {
    fixtures.forEach((f, i) => lens.current.setMatrixAt(i, tools.m.compose(tools.p.set(f.x, f.y, f.z), tools.q.identity(), centre && f.group === 1 ? tools.small : tools.one)))
    lens.current.instanceMatrix.needsUpdate = true
  }, [fixtures, tools])
  useFrame(() => {
    lens.current.visible = env.uDark.value > 0.05
    beam.current.visible = env.uShow.value > 0.001
    if (!beam.current.visible) return
    const t = show.time
    const spread = 0.75 + 0.45 * Math.sin(t * 0.35)
    fixtures.forEach((f, i) => {
      const phase = t * 0.62 + i * 0.42
      const pan = (f.aim ?? 0) + f.pan * (1.1 + spread) + Math.sin(phase) * 0.2
      const tilt = f.tilt + Math.sin(phase * 0.8 + f.group * 1.7) * (f.group === 3 ? 0.13 : 0.2) + (1 - env.uShow.value) * 0.5
      tools.d.set(Math.sin(pan) * Math.cos(tilt), Math.sin(tilt), Math.cos(pan) * Math.cos(tilt)).normalize()
      tools.q.setFromUnitVectors(tools.up, tools.d)
      beam.current.setMatrixAt(i, tools.m.compose(tools.p.set(f.x, f.y, f.z), tools.q, tools.s.set(f.width, f.len, f.width)))
    })
    beam.current.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <instancedMesh ref={beam} args={[geometry, material, fixtures.length]} frustumCulled={false} raycast={() => null} renderOrder={8} />
      <instancedMesh ref={lens} args={[undefined, lensMat, fixtures.length]} frustumCulled={false} raycast={() => null}><sphereGeometry args={[1, 10, 8]} /></instancedMesh>
    </>
  )
}

/** Soft light hanging in the haze around the stage. */
export function Haze() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: env, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv = uv*2.0-1.0; vec3 c = (modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz; vec3 to = normalize(cameraPosition-c);
      vec3 r = normalize(cross(vec3(0.0,1.0,0.0), to)); vec3 u = cross(to, r); vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
      vec3 p = c + r*position.x*s.x + u*position.y*s.y; vD = distance(cameraPosition, c); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `${GLSL_ENV} varying vec2 vUv; varying float vD; void main(){ float d = length(vUv); float g = pow(max(1.0-d,0.0), 2.2);
      float n = 0.8+0.2*sin(vUv.x*5.0+uTime*0.3+sin(vUv.y*7.0-uTime*0.2)); gl_FragColor = vec4(mix(uColB,uColA,g)*g*n*0.075*uShow*smoothstep(8.0,40.0,vD), 1.0); }`,
  }), [])
  return (
    <>
      <mesh position={[0, 15, STAGE_Z - (centre ? 0 : 4)]} scale={centre ? [96, 60, 1] : [150, 74, 1]} material={material} raycast={() => null} renderOrder={7}><planeGeometry /></mesh>
      <mesh position={[0, 5, centre ? 0 : -30]} scale={centre ? [84, 24, 1] : [120, 26, 1]} material={material} raycast={() => null} renderOrder={7}><planeGeometry /></mesh>
    </>
  )
}
