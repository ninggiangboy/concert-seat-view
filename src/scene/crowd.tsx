import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { currentSeat, useStore } from '../store'
import { ZONES, hash, seatsOf } from '../venue/venue'
import { GLSL_ENV, QUALITY, env, litMaterial, smooth, warmUp } from './environment'
import { HAIR, HAND, HIP, SIT_DOWN, person } from './geometry'

const PENS = ZONES.some((z) => z.standing)
/** Seated fans, and people on their feet when the show has standing pens. */
const CASTS = PENS ? [true, false] : [true]
/** Fans closer than this are drawn as solid figures instead of silhouettes. */
const NEAR = QUALITY.tier === 'high' ? 7 : 4.5
/** Fans this close keep their arms down so the view stays open. */
const CALM = 2.4

function buildFans() {
  const pos: number[] = [], up: boolean[] = [], face: number[] = [], rnd: number[] = [], block: number[] = []
  /** First and last fan of each zone, so a seat only searches the blocks around it. */
  const range: [number, number][] = []
  let i = 0
  for (const z of ZONES) { const first = pos.length / 3; if (z.sellable) for (const s of seatsOf(z)) {
    i++
    if (hash(i * 0.77) > 0.965) continue
    // Standing pens hold two people per place, so they look as packed as they are.
    for (let k = 0; k < (z.standing ? 2 : 1); k++) {
      const j = i + k * 0.41
      pos.push(s.x + k * (0.36 + 0.2 * hash(j)), s.y, s.z + k * (0.3 + 0.25 * hash(j * 1.9)))
      face.push(s.fx, s.fz)
      // The fraction tells the shaders who is on their feet.
      block.push(z.index + (z.standing ? 0.5 : 0))
      up.push(z.standing)
      rnd.push(hash(j * 1.13), hash(j * 2.31), hash(j * 3.7))
    }
  } range.push([first, pos.length / 3]) }
  return { pos: new Float32Array(pos), face: new Float32Array(face), rnd: new Float32Array(rnd), block: new Float32Array(block), up, range, count: pos.length / 3 }
}

const FAN_HEAD = `${GLSL_ENV}
uniform vec3 uEye; uniform float uScale;
uniform sampler2D uZones;
attribute vec3 aPos; attribute vec2 aFace; attribute vec3 aRnd; attribute float aBlock;
// Seated fans nod with the beat instead of jumping.
float onFeet(){ return step(0.25, fract(aBlock)); }
float bob(vec3 p, float r){ return uShow * mix(0.014, 0.07, onFeet()) * abs(sin(uTime*3.1416 + r*1.2)); }
`

export function Crowd() {
  const fans = useMemo(buildFans, [])
  const group = useRef<THREE.Group>(null!)
  const cheer = useRef<THREE.InstancedMesh[]>([]), calm = useRef<THREE.InstancedMesh[]>([]), wands = useRef<THREE.InstancedMesh[]>([])

  const { body, sticks, bodyMat, stickMat } = useMemo(() => {
    const attrs = {
      aPos: new THREE.InstancedBufferAttribute(fans.pos, 3), aFace: new THREE.InstancedBufferAttribute(fans.face, 2), aRnd: new THREE.InstancedBufferAttribute(fans.rnd, 3), aBlock: new THREE.InstancedBufferAttribute(fans.block, 1),
    }
    const body = new THREE.InstancedBufferGeometry()
    const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
    body.index = plane.index
    body.setAttribute('position', plane.attributes.position)
    for (const [k, v] of Object.entries(attrs)) body.setAttribute(k, v)
    body.instanceCount = fans.count
    const sticks = new THREE.BufferGeometry()
    sticks.setAttribute('position', new THREE.BufferAttribute(fans.pos, 3))
    sticks.setAttribute('aPos', new THREE.BufferAttribute(fans.pos, 3))
    sticks.setAttribute('aFace', new THREE.BufferAttribute(fans.face, 2))
    sticks.setAttribute('aRnd', new THREE.BufferAttribute(fans.rnd, 3))
    sticks.setAttribute('aBlock', new THREE.BufferAttribute(fans.block, 1))

    const bodyMat = new THREE.ShaderMaterial({
      uniforms: env,
      vertexShader: `${FAN_HEAD} varying vec2 vQ; varying vec3 vR; varying vec3 vW; varying float vFront; varying float vMirror; varying float vUp;
        void main(){ vUp = onFeet(); vMirror = dot(aFace, cameraPosition.xz - aPos.xz) < 0.0 ? -1.0 : 1.0; vec3 toCam = cameraPosition - aPos; float d = distance(aPos.xz, uEye.xz);
          vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x));
          vQ = vec2(position.x*1.06, position.y*mix(1.84, 2.12, vUp)); vR = aRnd;
          // Fans take their seats only once it is dark.
          float rise = smoothstep(0.86, 1.0, uDark);
          float keep = (rise < 0.01 || d < ${NEAR.toFixed(2)}) ? 0.0 : 1.0;
          float size = 0.94 + aRnd.y*0.12;
          vec3 p = aPos + right*vQ.x*size + vec3(0.0, (${HIP} + (vQ.y-${HIP})*size + (size-1.0)*${HIP}*vUp + bob(aPos, aRnd.z))*rise, 0.0);
          vW = p; vFront = dot(normalize(vec3(-aPos.x, 0.0, STAGE_Z-aPos.z)), normalize(vec3(-toCam.x, 0.0, -toCam.z)));
          gl_Position = projectionMatrix*viewMatrix*vec4(mix(aPos, p, keep), 1.0); if (keep < 0.5) gl_Position = vec4(2.0,2.0,2.0,1.0); }`,
      fragmentShader: `${GLSL_ENV} varying vec2 vQ; varying vec3 vR; varying vec3 vW; varying float vFront; varying float vMirror; varying float vUp;
        float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0); return length(pa-ba*h)-r; }
        void main(){ vec2 q = vQ; q.x *= vMirror;
          // Hips on the seat, shins below it; everything above is drawn 30 cm lower than for someone standing.
          float legs = min(cap(q, vec2(0.10,0.06), vec2(0.10,0.48), 0.055), cap(q, vec2(-0.10,0.06), vec2(-0.10,0.48), 0.055));
          vec2 lap = abs(q-vec2(0.0,0.54)) - vec2(0.10,0.02); legs = min(legs, length(max(lap,0.0)) + min(max(lap.x,lap.y),0.0) - 0.09);
          if (vUp > 0.5) legs = min(cap(q, vec2(0.09,0.06), vec2(0.09,0.85), 0.075), cap(q, vec2(-0.09,0.06), vec2(-0.09,0.85), 0.075)); else q.y += 0.30;
          float d = length((q-vec2(0.0,1.58))*vec2(1.12,0.92)) - 0.112;
          d = min(d, cap(q, vec2(0.0,1.40), vec2(0.0,1.52), 0.05));
          vec2 t = abs(q-vec2(0.0,1.10)) - vec2(0.115, 0.24); d = min(d, length(max(t,0.0)) + min(max(t.x,t.y),0.0) - 0.10);
          if (vR.x < 0.66) { d = min(d, cap(q, vec2(0.19,1.36), vec2(0.30,1.64), 0.045)); d = min(d, cap(q, vec2(0.30,1.64), vec2(0.30,1.98), 0.038)); }
          else if (vR.x < 0.78) { d = min(d, cap(q, vec2(0.19,1.36), vec2(0.34,1.92), 0.042)); d = min(d, cap(q, vec2(-0.19,1.36), vec2(-0.34,1.92), 0.042)); }
          else { d = min(d, cap(q, vec2(0.21,1.34), vec2(0.24,0.86), 0.05)); d = min(d, cap(q, vec2(-0.21,1.34), vec2(-0.24,0.86), 0.05)); }
          d = min(d, legs);
          if (d > 0.0) discard;
          // Back-lit fans catch a rim of stage light, fans facing the camera catch it on the front.
          float rim = smoothstep(-0.055, -0.004, d) * smoothstep(0.5, 1.7, q.y);
          vec3 wash = stageWash(vW, normalize(vec3(-vW.x, 6.0, STAGE_Z-vW.z)));
          vec3 cloth = mix(vec3(0.030,0.030,0.040), vec3(0.10,0.085,0.09), vR.y*vR.y);
          vec3 col = cloth*wash*mix(1.4, 0.10, smoothstep(-0.3,0.5,vFront)) + wash*rim*0.36 + vec3(0.0022,0.0025,0.005);
          gl_FragColor = vec4(col*smoothstep(0.1,1.5,q.y), 1.0); }`,
    })
    const stickMat = new THREE.ShaderMaterial({
      uniforms: env, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `${FAN_HEAD} varying vec3 vC; varying float vCore; varying float vNear;
        void main(){ vec3 right = vec3(aFace.y, 0.0, -aFace.x); float d = distance(aPos.xz, uEye.xz);
          // Same lean as the solid figures, so a glow never drifts off its wand.
          float lean = sin(uTime*1.5708 + aPos.x*0.045 + aRnd.z*0.7)*0.09*uShow, size = 0.94 + aRnd.y*0.1;
          vec2 reach = vec2(${HAND[0]}, ${(HAND[1] + 0.15 - HIP).toFixed(3)});
          vec2 hand = vec2(reach.x*cos(lean) + reach.y*sin(lean), reach.y*cos(lean) - reach.x*sin(lean))*size + vec2(0.0, ${HIP} + onFeet()*${(-SIT_DOWN).toFixed(2)});
          vec3 p = aPos + right*hand.x + vec3(aFace.x, 0.0, aFace.y)*${HAND[2]}*size + vec3(0.0, hand.y + bob(aPos, aRnd.z), 0.0);
          vNear = d < ${NEAR.toFixed(2)} ? 1.0 : 0.0;
          // Wristbands are cued from the desk: rings travel outward from the stage, then the stands trade colours.
          float r = length(aPos.xz - vec2(0.0, ORIGIN_Z));
          float ring = pow(0.5+0.5*sin(r*0.085 - uTime*2.1), 6.0);
          float halves = smoothstep(-0.2, 0.2, sin(atan(aPos.x, aPos.z+20.0)*3.0 + uTime*0.35));
          vec3 c = mix(uColA, uColB, mix(halves, 1.0-ring, 0.45));
          c = mix(c, vec3(1.0,0.93,0.84), step(0.90, aRnd.y));
          float level = 0.55 + 1.5*ring + 0.35*uBeat*step(0.5, aRnd.z);
          float arrive = smoothstep(0.0, 1.0, uShow*3.2 - r*0.011);
          // On the way to the chart every light takes the price colour of its block.
          vec3 price = texelFetch(uZones, ivec2(int(aBlock),0), 0).rgb;
          vC = mix(c * level, price * 1.5, smoothstep(0.05, 0.55, 1.0-uDark)) * arrive;
          // Phone screens glimmer in the dark while everyone waits for the first note.
          float phone = step(0.94, aRnd.y)*(0.55+0.45*sin(uTime*1.3 + aRnd.z*40.0))*smoothstep(0.9,1.0,uDark)*(1.0-uShow);
          vC += vec3(0.72,0.86,1.0)*phone*0.9;
          float on = (aRnd.x < 0.66 && d > ${CALM.toFixed(2)}) ? 1.0 : 0.0;
          vec4 mv = viewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv;
          float spot = uScale * 0.62 / -mv.z; vCore = clamp(spot/14.0, 0.0, 1.0);
          float px = clamp(spot, 2.2, 110.0); vC *= min(1.0, 0.35 + spot*0.20);
          gl_PointSize = px*on*step(0.001, arrive + phone); if (on < 0.5) gl_Position = vec4(2.0,2.0,2.0,1.0); }`,
      fragmentShader: `varying vec3 vC; varying float vCore; varying float vNear;
        void main(){ float d = length(gl_PointCoord-0.5)*2.0; if (d > 1.0) discard;
          float halo = pow(1.0-d, 3.0), core = smoothstep(mix(0.75,0.16,vCore), mix(0.2,0.05,vCore), d);
          gl_FragColor = vec4(vC*(halo*mix(0.6,0.30,vCore) + core*mix(1.2,2.4,vCore)*(1.0-vCore*0.85)*(1.0-vNear)), 1.0); }`,
    })
    return { body, sticks, bodyMat, stickMat }
  }, [fans])

  const figures = useMemo(() => ({
    casts: CASTS.map((seated) => ({
      cheer: HAIR.map((h) => person('cheer', h, undefined, seated)), calm: HAIR.map((h) => person('calm', h, undefined, seated)),
      wand: new THREE.CapsuleGeometry(0.017, 0.19, 3, 8).translate(HAND[0], HAND[1] + 0.14 - (seated ? 0 : SIT_DOWN), HAND[2] + (seated ? 0 : 0.04)),
    })),
    skin: litMaterial({ roughness: 0.75, color: '#6d6570', vertexColors: true }, {
      emissive: `{ vec3 V = normalize(cameraPosition - vWPos); float rim = pow(clamp(1.0 - dot(normalize(vWNorm), V), 0.0, 1.0), 2.6);
        vec3 w = stageWash(vWPos, normalize(vWNorm)); totalEmissiveRadiance += w*rim*0.34; }`,
    }),
    glow: new THREE.ShaderMaterial({
      uniforms: env, vertexShader: 'varying float vI; void main(){ vI = float(gl_InstanceID); gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.0); }',
      fragmentShader: `${GLSL_ENV} varying float vI; void main(){ vec3 c = mix(uColA, uColB, step(0.5, hash11(vI))); gl_FragColor = vec4(mix(c, vec3(1.0), 0.45)*(0.15 + 2.6*uShow), 1.0); }`,
    }),
  }), [])

  const near = useRef<{ up: number[]; down: number[] }>({ up: [], down: [] })
  const zone = useStore((s) => s.zone), seatIndex = useStore((s) => s.seatIndex)
  useEffect(() => {
    const seat = currentSeat({ zone, seatIndex })
    if (!seat) return
    env.uEye.value.set(seat.x, seat.y, seat.z)
    const up: { i: number; d: number }[] = [], down: { i: number; d: number }[] = []
    for (const z of ZONES) if (Math.hypot(z.center.x - seat.x, z.center.z - seat.z) < 34) for (let i = fans.range[z.index][0]; i < fans.range[z.index][1]; i++) {
      const d = Math.hypot(fans.pos[i * 3] - seat.x, fans.pos[i * 3 + 2] - seat.z)
      // Nobody in a pen stands with their nose in someone's hair.
      if (d < (zone?.standing ? 0.95 : 0.35) || d >= NEAR || Math.abs(fans.pos[i * 3 + 1] - seat.y) > 6) continue
      ;(d > CALM && fans.rnd[i * 3] < 0.66 ? up : down).push({ i, d })
    }
    near.current = { up: up.map((f) => f.i).slice(0, 420), down: down.map((f) => f.i).slice(0, 420) }
  }, [zone, seatIndex, fans])

  const m = useMemo(() => new THREE.Matrix4(), [])
  const s = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const on = env.uDark.value > 0.86 || env.uShow.value > 0.01
    group.current.visible = on
    if (!on) return
    const t = env.uTime.value
    if (warmUp.look === 'show' || warmUp.look === 'dusk') { for (const m of [...cheer.current, ...calm.current, ...wands.current]) m.count = 1; return }
    const pose = (mesh: THREE.InstancedMesh, list: number[]) => {
      list.forEach((f, k) => {
        const x = fans.pos[f * 3], y = fans.pos[f * 3 + 1], z = fans.pos[f * 3 + 2], r = fans.rnd[f * 3 + 2]
        const bob = env.uShow.value * (fans.up[f] ? 0.07 : 0.014) * Math.abs(Math.sin(t * Math.PI + r * 1.2))
        const lean = Math.sin(t * Math.PI * 0.5 + x * 0.045 + r * 0.7) * 0.09 * env.uShow.value
        // Whoever sits right in front is a little shorter, so one head does not cover the stage.
        const ahead = (x - env.uEye.value.x) * fans.face[f * 2] + (z - env.uEye.value.z) * fans.face[f * 2 + 1]
        const size = ahead > 0.4 && ahead < 1.3 ? 0.9 : 0.94 + fans.rnd[f * 3 + 1] * 0.1
        m.makeRotationY(Math.atan2(fans.face[f * 2], fans.face[f * 2 + 1])).multiply(rot.makeRotationZ(-lean)).scale(s.set(size, size * smooth((env.uDark.value - 0.86) / 0.14) + 0.001, size))
        // The hips stay on the seat while the body sways.
        const e = m.elements
        m.setPosition(x - e[4] * HIP, y + HIP + bob - e[5] * HIP, z - e[6] * HIP)
        mesh.setMatrixAt(k, m)
      })
      mesh.count = list.length
      mesh.instanceMatrix.needsUpdate = true
    }
    CASTS.forEach((seated, c) => {
      const mine = (list: number[], h: number) => list.filter((f) => f % HAIR.length === h && fans.up[f] !== seated)
      HAIR.forEach((_, h) => {
        pose(cheer.current[c * HAIR.length + h], mine(near.current.up, h))
        pose(calm.current[c * HAIR.length + h], mine(near.current.down, h))
      })
      pose(wands.current[c], near.current.up.filter((f) => fans.up[f] !== seated))
    })
  })

  return (
    <group ref={group}>
      <mesh geometry={body} material={bodyMat} frustumCulled={false} raycast={() => null} />
      <points geometry={sticks} material={stickMat} frustumCulled={false} raycast={() => null} renderOrder={6} />
      {figures.casts.map((cast, c) => (
        <group key={c}>
          {HAIR.map((h, i) => (
            <group key={h}>
              <instancedMesh ref={(m) => { if (m) cheer.current[c * HAIR.length + i] = m }} args={[cast.cheer[i], figures.skin, 420]} frustumCulled={false} raycast={() => null} />
              <instancedMesh ref={(m) => { if (m) calm.current[c * HAIR.length + i] = m }} args={[cast.calm[i], figures.skin, 420]} frustumCulled={false} raycast={() => null} />
            </group>
          ))}
          <instancedMesh ref={(m) => { if (m) wands.current[c] = m }} args={[cast.wand, figures.glow, 420]} frustumCulled={false} raycast={() => null} />
        </group>
      ))}
    </group>
  )
}
const rot = new THREE.Matrix4()
