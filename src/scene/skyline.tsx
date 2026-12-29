import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { hash } from '../venue/venue'
import { GLSL_ENV, env } from './environment'

/** Marina Bay seen through the open end of the dome, behind the seats that face the stage. Positions are composed for the view, not surveyed. */
function buildCity() {
  const m: THREE.Matrix4[] = [], seed: number[] = []
  const add = (x: number, z: number, w: number, h: number, d: number, tilt = 0) => {
    m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, h / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, tilt)), new THREE.Vector3(w, h, d)))
    seed.push(hash(m.length * 2.7))
  }
  // Central business district, tallest right of centre.
  for (let i = 0; i < 74; i++) {
    const x = 120 + hash(i + 1) * 900 - 60
    const peak = Math.exp(-(((x - 520) / 260) ** 2))
    add(x, -1750 - hash(i + 40) * 500, 34 + hash(i + 80) * 30, 70 + peak * (120 + hash(i + 120) * 130) + hash(i + 9) * 40, 40)
  }
  for (let i = 0; i < 60; i++) add(-1300 + hash(i + 300) * 1000, -1700 - hash(i + 340) * 700, 40 + hash(i + 380) * 46, 34 + hash(i + 420) * 86, 40)
  for (let i = 0; i < 46; i++) add(1000 + hash(i + 500) * 700, -1500 - hash(i + 540) * 600, 46 + hash(i + 560) * 40, 30 + hash(i + 580) * 80, 40)
  // Lower districts wrap round both sides, so the view from the wings still ends in a city.
  for (let i = 0; i < 150; i++) {
    const side = i % 2 ? 1 : -1, a = side * (0.62 + hash(i + 700) * 0.95), r = 1750 + hash(i + 860) * 700
    add(Math.sin(a) * r, -Math.cos(a) * r - 80, 50 + hash(i + 900) * 70, 26 + hash(i + 940) ** 2 * 120, 50)
  }
  // Three leaning towers under one long deck.
  for (let k = 0; k < 3; k++) { add(-432 + k * 104, -1420, 34, 236, 46, 0.05); add(-410 + k * 104, -1420, 30, 234, 46, -0.05) }
  return { m, seed }
}

export function Skyline() {
  const group = useRef<THREE.Group>(null!)
  const city = useMemo(buildCity, [])
  const tower = useMemo(() => new THREE.ShaderMaterial({
    uniforms: env, transparent: true,
    vertexShader: `attribute float aSeed; varying vec3 vN; varying vec2 vM; varying float vS; varying float vH;
      void main(){ vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vN = normal; vS = aSeed; vM = vec2((abs(normal.x) > 0.5 ? position.z*s.z : position.x*s.x), (position.y+0.5)*s.y); vH = position.y+0.5;
        gl_Position = projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.0); }`,
    fragmentShader: `${GLSL_ENV} varying vec3 vN; varying vec2 vM; varying float vS; varying float vH;
      void main(){ vec2 c = vM/vec2(5.0, 7.0) + vS*31.0; vec2 id = floor(c), q = fract(c);
        float lit = step(0.50 + 0.22*vS, hash21(id + vS*17.0));
        float win = step(0.18, q.x)*step(q.x, 0.82)*step(0.28, q.y)*step(q.y, 0.80);
        float blur = smoothstep(0.35, 1.1, max(fwidth(c.x), fwidth(c.y)));
        vec3 tone = mix(vec3(1.0,0.72,0.42), vec3(0.62,0.80,1.0), step(0.62, hash21(id*1.7+vS)));
        vec3 body = mix(vec3(0.050,0.045,0.085), vec3(0.030,0.030,0.066), vH) * (0.8 + 0.4*abs(vN.x));
        vec3 col = body + tone * mix(lit*win, 0.15, blur) * 0.85;
        col += vec3(1.0,0.75,0.5) * smoothstep(0.988, 1.0, vH) * 0.45 * step(0.45, vS);
        gl_FragColor = vec4(col, uHall); }`,
  }), [])
  const glow = useMemo(() => new THREE.ShaderMaterial({
    uniforms: env, transparent: true, vertexShader: 'void main(){ gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `${GLSL_ENV} void main(){ gl_FragColor = vec4(vec3(1.0,0.80,0.56)*1.05, uHall); }`,
  }), [])
  const wheel = useMemo(() => new THREE.ShaderMaterial({
    uniforms: env, transparent: true, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `${GLSL_ENV} varying vec2 vUv; void main(){ float k = 0.5+0.5*sin(vUv.x*37.7 - uTime*0.6); gl_FragColor = vec4(mix(vec3(0.35,0.55,1.4), vec3(1.4,0.4,0.9), k)*0.9, uHall); }`,
  }), [])
  const water = useMemo(() => new THREE.ShaderMaterial({
    uniforms: env, transparent: true,
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.0); }',
    fragmentShader: `${GLSL_ENV} varying vec3 vP;
      float n1(float x){ float i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f); return mix(hash11(i), hash11(i+1.0), f); }
      void main(){ float far = smoothstep(250.0, 1350.0, vP.z);
        float streak = pow(n1(vP.x*0.045), 3.0) + 0.6*pow(n1(vP.x*0.13+9.0), 4.0);
        float rip = 0.6 + 0.4*sin(vP.z*0.21 + sin(vP.x*0.05+uTime*0.4)*2.0 + uTime*0.9);
        vec3 col = vec3(0.016,0.016,0.040) + vec3(0.95,0.52,0.30)*streak*far*0.42*rip + vec3(0.20,0.10,0.16)*far*0.35;
        gl_FragColor = vec4(col, uHall); }`,
  }), [])
  useFrame(() => { group.current.visible = env.uHall.value > 0.01 })
  const geometry = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1)
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from(city.seed), 1))
    return g
  }, [city])

  return (
    <group ref={group} rotation-y={Math.PI}>
      <instancedMesh
        args={[geometry, tower, city.m.length]} frustumCulled={false} raycast={() => null}
        ref={(mesh) => { if (mesh) { city.m.forEach((t, i) => mesh.setMatrixAt(i, t)); mesh.instanceMatrix.needsUpdate = true } }}
      />
      <mesh position={[-312, 241, -1420]} material={glow} scale={[188, 6, 26]}><sphereGeometry args={[1, 40, 10]} /></mesh>
      <group position={[-760, 92, -1100]} rotation-y={0.5}>
        <mesh material={wheel}><torusGeometry args={[78, 1.5, 6, 96]} /></mesh>
        {[-1, 1].map((s) => <mesh key={s} material={wheel} position={[s * 20, -48, 0]} rotation-z={s * 0.4}><cylinderGeometry args={[1.2, 1.2, 104, 6]} /></mesh>)}
      </group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -3, -1470]} material={water}><planeGeometry args={[7000, 2600]} /></mesh>
    </group>
  )
}

/** Plain night behind the chart, a warm dusk over the city from inside the hall. */
export function Sky() {
  const mesh = useRef<THREE.Mesh>(null!)
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: env,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.0,1.0); gl_Position = p.xyww; }',
    fragmentShader: `${GLSL_ENV} varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0);
        float city = 0.55 + 0.45*smoothstep(-0.2, 0.95, d.z);
        vec3 dusk = mix(vec3(0.62,0.235,0.14)*city, vec3(0.20,0.085,0.19), smoothstep(0.0, 0.10, h));
        dusk = mix(dusk, vec3(0.040,0.034,0.110), smoothstep(0.07, 0.30, h));
        dusk = mix(dusk, vec3(0.008,0.010,0.030), smoothstep(0.28, 0.8, h));
        float cloud = sin(d.x*9.0 + sin(d.y*46.0)*1.4)*0.5+0.5;
        dusk += vec3(0.30,0.10,0.07)*cloud*smoothstep(0.015,0.06,h)*smoothstep(0.17,0.08,h)*city*0.5;
        dusk = d.y < 0.0 ? mix(vec3(0.05,0.03,0.05), dusk, 0.35) : dusk;
        gl_FragColor = vec4(mix(vec3(0.0042,0.0031,0.0064), dusk, uHall), 1.0); }`,
  }), [])
  return <mesh ref={mesh} material={material} frustumCulled={false} renderOrder={-100} raycast={() => null}><sphereGeometry args={[1, 32, 24]} /></mesh>
}
