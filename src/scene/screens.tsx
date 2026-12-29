import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Show } from '../venue/shows'
import { SHOW, STAGE } from '../venue/venue'
import { CUES, GLSL_ENV, env, loadTasks, show } from './environment'

/** Two lines of plain type. No logos: every show gets the typeface of this site. */
async function drawTitle() {
  await document.fonts.load('800 200px "Archivo Variable"').catch(() => undefined)
  const canvas = document.createElement('canvas')
  canvas.width = 2048; canvas.height = 840
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fontStretch = 'expanded'
  const fit = (weight: number, size: number, text: string) => {
    c.font = `${weight} ${size}px "Archivo Variable", sans-serif`
    c.font = `${weight} ${Math.min(size, (size * 1840) / c.measureText(text).width)}px "Archivo Variable", sans-serif`
  }
  fit(800, 300, SHOW.screen[0])
  c.fillText(SHOW.screen[0], 1024, 430)
  c.letterSpacing = '26px'
  fit(600, 78, SHOW.screen[1])
  c.fillText(SHOW.screen[1], 1024, 690)
  const t = new THREE.CanvasTexture(canvas)
  t.anisotropy = 8
  return t
}

/** Moving pictures drawn by the GPU, one per show, in the colours of the song. `p` is centred, one unit tall. */
const MOTIFS: Record<Show['motif'], string> = {
  none: 'vec3 motif(vec2 p){ return uColB*0.3; }',
  // Panes of tinted glass that catch the light one by one.
  mosaic: `vec3 motif(vec2 p){ float a = uTime*0.22; float w = 0.5+0.5*sin(p.x*2.6 + a*2.0 + sin(p.y*3.4 - a)*1.3);
    vec2 g = p*9.0; g.x += 0.5*mod(floor(g.y), 2.0); vec2 id = floor(g), q = fract(g)-0.5;
    float glint = pow(hash21(id + floor(uTime*0.9 + hash21(id)*6.0)), 9.0), pane = smoothstep(0.5, 0.42, max(abs(q.x), abs(q.y)));
    return (mix(uColB, uColA, w)*(0.30 + 0.45*hash21(id*1.7)) + vec3(1.0,0.92,0.96)*glint*1.1)*pane; }`,
  // Planets: rings in all colours spreading from a centre that drifts.
  rings: `vec3 motif(vec2 p){ p -= vec2(sin(uTime*0.21)*0.35, 0.08*cos(uTime*0.3)); float r = length(p);
    vec3 hue = 0.5+0.5*cos(6.283*(r*1.15 - uTime*0.09) + vec3(0.0,2.1,4.2)); float band = pow(0.5+0.5*cos(r*34.0 - uTime*2.0), 2.0);
    vec3 ball = mix(uColA, uColB, clamp(0.5 + (p.x+p.y)*1.8, 0.0, 1.0))*(0.45 + 0.55*smoothstep(0.24, 0.0, length(p-vec2(-0.07,0.08))));
    return mix(hue*(0.10 + 0.85*band)*smoothstep(1.7, 0.3, r), ball, smoothstep(0.225, 0.215, r)); }`,
  // Slanted bars of hot light on black.
  bars: `vec3 motif(vec2 p){ float x = (p.x + p.y*0.55)*2.2 - uTime*0.35; float id = floor(x), q = fract(x), n = hash11(id);
    float bar = smoothstep(0.0, 0.04, q)*smoothstep(0.25+0.55*n, 0.21+0.55*n, q); float shine = pow(0.5+0.5*sin(p.y*5.0 + n*20.0 - uTime*1.6), 3.0);
    return mix(uColB*0.05, mix(uColB, uColA, shine), bar)*(0.55 + 0.75*shine); }`,
  // Plus, minus, equals, divide and times, each in its own cell.
  signs: `float sgBar(vec2 q, float w, float h){ vec2 d = abs(q) - vec2(w, h); return max(d.x, d.y); }
    float sgn(vec2 q, float k){ float l = 0.30, t = 0.075; vec2 r = vec2(q.x+q.y, q.y-q.x)*0.7071;
      if (k < 1.0) return min(sgBar(q, l, t), sgBar(q, t, l)); if (k < 2.0) return sgBar(q, l, t);
      if (k < 3.0) return min(sgBar(q-vec2(0.0,0.13), l, t), sgBar(q+vec2(0.0,0.13), l, t));
      if (k < 4.0) return min(sgBar(q, l, t), min(length(q-vec2(0.0,0.23)), length(q+vec2(0.0,0.23))) - 0.08); return min(sgBar(r, l, t), sgBar(r, t, l)); }
    vec3 motif(vec2 p){ vec2 g = p*2.6 + vec2(uTime*0.12, 0.0); vec2 id = floor(g), q = fract(g)-0.5; float n = hash21(id), k = mod(floor(n*5.0 + uTime*0.25 + id.x*0.3), 5.0);
      float ink = smoothstep(0.012, -0.012, sgn(q, k)); vec3 ground = mix(uColB, uColA, 0.5+0.5*sin(id.x*1.7+id.y*2.3+uTime*0.4))*0.42;
      return mix(ground, vec3(1.15,1.08,0.98), ink*(0.55+0.45*sin(uTime*1.2+n*9.0))); }`,
  // Ridges of ink sliding over each other.
  waves: `vec3 motif(vec2 p){ vec3 c = mix(uColB*0.10, uColA*0.75, smoothstep(-0.2, 0.6, p.y)); float sun = smoothstep(0.17, 0.155, length(p-vec2(0.0,0.16))); c = mix(c, vec3(1.2,0.45,0.35)*0.9 + uColB*0.4, sun);
    for (int i = 0; i < 5; i++) { float f = float(i); float h = 0.16 - f*0.13 + 0.07*sin(p.x*(2.0+f*0.7) + uTime*(0.25+f*0.08) + f*2.3) + 0.035*sin(p.x*(5.5+f) - uTime*0.4 + f);
      float d = h - p.y; c = mix(c, mix(uColB, uColA, 0.75 - f*0.18)*(0.10 + 0.75*exp(-max(d, 0.0)*13.0)), smoothstep(-0.004, 0.004, d)); } return c; }`,
}
const glsl = (c: THREE.Color, k: number) => `vec3(${[c.r, c.g, c.b].map((v) => (v * k).toFixed(3)).join(',')})`

export function useScreens() {
  const gl = useThree((s) => s.gl)
  const uniforms = useMemo(() => ({
    ...env,
    uPrev: { value: null as THREE.Texture | null }, uNext: { value: null as THREE.Texture | null }, uTitle: { value: null as THREE.Texture | null },
    uMixCue: { value: 0 }, uTitleOn: { value: 1 },
    /** 1 when the previous or the current song shows the motif instead of a photo. */
    uDrawn: { value: new THREE.Vector2() },
  }), [])
  const textures = useRef<THREE.Texture[]>([])
  useEffect(() => {
    const loader = new THREE.TextureLoader()
    textures.current = CUES.map((c) => {
      const t = new THREE.Texture()
      if (!c.image) return t
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 4
      // Decode and upload now, so a new song never stalls on its picture.
      loadTasks.push(loader.loadAsync(`${import.meta.env.BASE_URL}media/${c.image}.jpg`).then(async (loaded) => {
        await (loaded.image as HTMLImageElement).decode?.().catch(() => undefined)
        t.image = loaded.image
        t.needsUpdate = true
        gl.initTexture(t)
      }).catch(() => undefined))
      return t
    })
    let title: THREE.Texture | undefined
    loadTasks.push(drawTitle().then((t) => { title = t; uniforms.uTitle.value = t; gl.initTexture(t) }))
    return () => { textures.current.forEach((t) => t.dispose()); title?.dispose() }
  }, [uniforms, gl])
  useFrame(() => {
    const n = CUES.length
    uniforms.uPrev.value = textures.current[(show.cue + n - 1) % n] ?? null
    uniforms.uNext.value = textures.current[show.cue % n] ?? null
    uniforms.uDrawn.value.set(CUES[(show.cue + n - 1) % n].image ? 0 : 1, CUES[show.cue % n].image ? 0 : 1)
    uniforms.uMixCue.value = show.mix
    const on = CUES[show.cue % n].title ? 1 : 0, was = CUES[(show.cue + n - 1) % n].title && show.time > 2 ? 1 : 0
    uniforms.uTitleOn.value = was + (on - was) * show.mix
  })
  return useMemo(() => {
    const make = (aspect: number, title: boolean, focus: number, repeat = 1) => new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uAspect: { value: aspect }, uHasTitle: { value: title ? 1 : 0 }, uFocus: { value: focus }, uRepeat: { value: repeat } }, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `${GLSL_ENV}
        uniform sampler2D uPrev, uNext, uTitle; uniform float uMixCue, uTitleOn, uAspect, uHasTitle, uFocus, uRepeat; uniform vec2 uDrawn; varying vec2 vUv;
        ${MOTIFS[SHOW.motif]}
        vec3 shot(sampler2D t, vec2 uv){ float a = 1.5; vec2 s = uAspect > a ? vec2(1.0, a/uAspect) : vec2(uAspect/a, 1.0);
          s *= 0.92 - 0.10*sin(uTime*0.11); vec2 q = (uv-0.5)*s + vec2(0.5 + 0.02*sin(uTime*0.17), uFocus);
          vec3 c = texture2D(t, clamp(q, 0.002, 0.998)).rgb; float l = dot(c, vec3(0.30,0.55,0.15)); l = pow(l, 0.95);
          vec3 duo = mix(vec3(0.004,0.003,0.010), uColB*0.62, smoothstep(0.03,0.46,l)); duo = mix(duo, uColA*1.0, smoothstep(0.38,0.84,l)); duo = mix(duo, vec3(1.35,1.28,1.22), smoothstep(0.84,1.0,l));
          return mix(duo, c*1.1, 0.22); }
        // The title keeps its shape on any screen.
        float titleInk(vec2 uv){ float a = 2.44; vec2 s = uAspect > a ? vec2(uAspect/a, 1.0) : vec2(1.0, a/uAspect); vec2 q = (uv - vec2(0.5, 0.40))*s*1.04 + vec2(0.5, 0.32);
          vec2 inside = step(vec2(0.004), q)*step(q, vec2(0.996)); return texture2D(uTitle, clamp(q, 0.0, 1.0)).r*inside.x*inside.y; }
        void main(){
          if (!gl_FrontFacing) { gl_FragColor = vec4(vec3(0.012,0.010,0.016), 1.0); return; }
          // A ring of screens repeats the same picture for every side of the house.
          vec2 uv = vec2(fract(vUv.x*uRepeat), vUv.y), p = (uv - 0.5)*vec2(uAspect, 1.0);
          vec3 was = uDrawn.x > 0.5 ? motif(p) : shot(uPrev, uv), now = uDrawn.y > 0.5 ? motif(p) : shot(uNext, uv);
          vec3 col = mix(was, now, smoothstep(0.0,1.0,uMixCue));
          col *= 1.0 + 0.10*uBeat;
          float sweep = smoothstep(0.10, 0.0, abs(vUv.x + vUv.y*0.25 - fract(uTime*0.11)*1.7 + 0.2)); col += uColA*sweep*0.18;
          if (uHasTitle > 0.5) { float t = titleInk(uv)*uTitleOn; col = mix(col*mix(1.0,0.34,uTitleOn), vec3(1.55,1.48,1.40), t); }
          vec2 cell = vUv*vec2(uAspect,1.0)*170.0; float f = max(fwidth(cell.x), fwidth(cell.y));
          vec2 g = abs(fract(cell)-0.5); float led = mix(1.0, smoothstep(0.5,0.34,max(g.x,g.y))*1.3, smoothstep(0.30,0.12,f));
          float open = smoothstep(0.0, 0.5, uShow*1.6 - abs(uv.x-0.5)*1.4);
          // Before the show the screens hold a still poster.
          vec3 poster = mix(${glsl(CUES[0].b, 0.42)}, ${glsl(CUES[0].a, 0.9)}, smoothstep(0.0, 1.0, vUv.y*0.7 + (0.5-abs(vUv.x-0.5))*0.6)) * 0.42;
          if (uHasTitle > 0.5) poster = mix(poster*0.75, vec3(1.25,1.10,0.92), titleInk(uv));
          vec3 off = mix(poster*mix(1.0, led, 0.7), vec3(0.006,0.006,0.009), uDark);
          gl_FragColor = vec4(mix(off, col*led*1.12, open*uDark), 1.0); }`,
    })
    return { make }
  }, [uniforms])
}

/** Ribbons of light rising behind the screens, echoing the ribs of the dome. */
function Ribbons() {
  const geometry = useMemo(() => {
    const positions: number[] = [], index: number[] = [], meta: number[] = []
    const count = 8, seg = 90, sides = 6
    for (let k = 0; k < count; k++) {
      const a = 24.5 + k * 2.7, h = 23.5 + k * 1.75, z = -70.5 - k * 1.05
      const base = positions.length / 3
      for (let i = 0; i <= seg; i++) {
        const t = i / seg, ang = Math.PI * t
        const c = [Math.cos(ang) * a, Math.pow(Math.sin(ang), 0.72) * h, z]
        const n = [Math.cos(ang) / a, Math.sin(ang) / h]
        const l = Math.hypot(n[0], n[1])
        for (let s = 0; s < sides; s++) {
          const q = (s / sides) * Math.PI * 2, r = 0.2
          positions.push(c[0] + (n[0] / l) * Math.cos(q) * r, c[1] + (n[1] / l) * Math.cos(q) * r, c[2] + Math.sin(q) * r)
          meta.push(t, k)
        }
      }
      for (let i = 0; i < seg; i++) for (let s = 0; s < sides; s++) {
        const p = base + i * sides + s, q = base + i * sides + ((s + 1) % sides)
        index.push(p, q, p + sides, q, q + sides, p + sides)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    g.setAttribute('aMeta', new THREE.Float32BufferAttribute(meta, 2))
    g.setIndex(index)
    return g
  }, [])
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: env, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 aMeta; varying vec2 vM; void main(){ vM = aMeta; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `${GLSL_ENV} varying vec2 vM;
      void main(){ if (uMap > hash21(floor(gl_FragCoord.xy))) discard; float s = abs(vM.x-0.5)*2.0; float run = fract(uTime*0.22 - vM.y*0.085 + s*0.55);
        float pulse = smoothstep(0.0,0.10,run)*smoothstep(0.62,0.12,run);
        float draw = smoothstep(0.0, 0.12, uShow*1.7 - (1.0-s) - vM.y*0.05);
        vec3 led = mix(uColB, uColA, vM.y/7.0)*(0.30 + 2.3*pulse + 0.35*uBeat)*draw;
        gl_FragColor = vec4(vec3(0.010) + led*uDark + mix(vec3(0.95,0.20,0.36), vec3(1.0,0.55,0.26), vM.y/7.0)*0.75*(1.0-uDark), 1.0); }`,
  }), [])
  return <mesh geometry={geometry} material={material} />
}

/** Flat LED wall with a steel back. */
function Wall({ at, turn = 0, size, material, back, legs = true }: { at: [number, number, number]; turn?: number; size: [number, number]; material: THREE.Material; back: THREE.Material; legs?: boolean }) {
  const [w, h] = size
  return (
    <group position={at} rotation-y={turn}>
      <mesh material={material} castShadow><planeGeometry args={[w, h]} /></mesh>
      <mesh position={[0, 0, -0.35]} material={back} castShadow><boxGeometry args={[w + 0.4, h + 0.4, 0.5]} /></mesh>
      {legs && [-0.4, 0.4].map((k) => <mesh key={k} position={[k * w, -h / 2 - (at[1] - h / 2) / 2, -0.7]} material={back}><boxGeometry args={[0.4, Math.max(0.1, at[1] - h / 2), 0.4]} /></mesh>)}
    </group>
  )
}

/** The screens of each production, simplified from how its stage looked. */
export function Screens({ back, edge }: { back: THREE.Material; edge: THREE.Material }) {
  const { make } = useScreens()
  const kind = STAGE.screens
  const m = useMemo(() => {
    if (kind === 'arc') return { main: make(40 / 16.4, true, 0.5), side: make(12.5 / 16, false, 0.5) }
    if (kind === 'wide') return { main: make(34 / 17, true, 0.5), side: make(17 / 13, false, 0.5) }
    if (kind === 'discs') return { main: make(28 / 14, true, 0.5), side: make(1, false, 0.5) }
    if (kind === 'wings') return { main: make(30 / 16, true, 0.5), side: make(15 / 16, false, 0.5) }
    if (kind === 'ring') return { main: make((Math.PI * 2 * 9.5) / 6 / 3, true, 0.5, 3), side: make(5 / 7, false, 0.5) }
    return { main: make(19 / 10.5, true, 0.5), side: make(1, false, 0.5) }
  }, [make, kind])
  const arc = useMemo(() => {
    const angle = 0.62, r = 40 / angle
    // Seen from inside the curve, so the texture must run right to left.
    return new THREE.CylinderGeometry(r, r, 16.4, 48, 1, true, Math.PI - angle / 2, angle).scale(-1, 1, 1).translate(0, 0, r)
  }, [])
  const planets = useMemo(() => new THREE.ShaderMaterial({
    uniforms: env, vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vC; void main(){ vN = normal; vC = instanceMatrix[3].xyz; vec4 w = instanceMatrix*vec4(position,1.0); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `${GLSL_ENV} varying vec3 vN; varying vec3 vP; varying vec3 vC;
      void main(){ if (uMap > hash21(floor(gl_FragCoord.xy))) discard; vec3 V = normalize(cameraPosition - vP); float rim = pow(clamp(1.0 - dot(vN, V), 0.0, 1.0), 2.0); float h = hash11(vC.x*0.13);
        float band = 0.5+0.5*sin(vN.y*(7.0+h*9.0) + sin(vN.x*4.0+uTime*0.3)*1.2 + h*20.0);
        vec3 c = mix(uColA, uColB, band)*0.55 + (0.5+0.5*cos(h*30.0+vec3(0.0,2.1,4.2)))*0.35;
        gl_FragColor = vec4(c*(0.10 + 0.75*uShow)*(0.55 + 0.9*rim) , 1.0); }`,
  }), [])
  const ball = useMemo(() => [[-33, 27, -46, 3.6], [34, 29, -44, 4.4], [-21, 33, -58, 2.6], [20, 34, -60, 3], [0, 37, -62, 5], [-46, 21, -36, 2.4], [47, 20, -34, 2.8]].map(([x, y, z, r]) => new THREE.Matrix4().makeScale(r, r, r).setPosition(x, y, z)), [])

  if (kind === 'arc') return (
    <>
      <mesh geometry={arc} material={m.main} position={[0, 12.6, -68.2]} castShadow />
      {[-1, 1].map((s) => <Wall key={s} at={[s * 33.5, 12, -60]} turn={-s * 0.3} size={[12.5, 16]} material={m.side} back={back} />)}
      <Ribbons />
    </>
  )
  if (kind === 'wide') return (
    <>
      <Wall at={[0, 13.2, -67.5]} size={[34, 17]} material={m.main} back={back} />
      {[-1, 1].map((s) => <Wall key={s} at={[s * 25.7, 11.2, -65.4]} turn={-s * 0.25} size={[17, 13]} material={m.side} back={back} />)}
      {[-1, 1].map((s) => <mesh key={s} position={[s * 17.3, 13.2, -67]} material={edge}><boxGeometry args={[0.16, 17.6, 0.16]} /></mesh>)}
      <mesh position={[0, 22, -67]} material={edge}><boxGeometry args={[34.6, 0.16, 0.16]} /></mesh>
    </>
  )
  if (kind === 'discs') return (
    <>
      <Wall at={[0, 11.8, -67]} size={[28, 14]} material={m.main} back={back} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 28.5, 12.6, -62]} rotation-y={-s * 0.28}>
          <mesh material={m.side} castShadow><circleGeometry args={[8.4, 72]} /></mesh>
          <mesh position-z={-0.3} rotation-x={Math.PI / 2} material={back}><cylinderGeometry args={[8.7, 8.7, 0.4, 72]} /></mesh>
          <mesh position-z={0.05} material={edge}><torusGeometry args={[8.55, 0.14, 6, 90]} /></mesh>
        </group>
      ))}
      {[0, 1, 2].map((i) => <mesh key={i} position={[0, 4, -66.6 - i * 0.4]} material={edge}><torusGeometry args={[18 + i * 1.3, 0.16, 6, 90, Math.PI]} /></mesh>)}
      <instancedMesh args={[undefined, planets, ball.length]} frustumCulled={false} raycast={() => null} ref={(q) => { if (q) { ball.forEach((t, i) => q.setMatrixAt(i, t)); q.instanceMatrix.needsUpdate = true } }}><sphereGeometry args={[1, 40, 28]} /></instancedMesh>
    </>
  )
  if (kind === 'wings') return (
    <>
      <Wall at={[0, 12.6, -66]} size={[30, 16]} material={m.main} back={back} />
      {[-1, 1].map((s) => <Wall key={s} at={[s * 27, 11.4, -61]} turn={-s * 0.42} size={[15, 16]} material={m.side} back={back} />)}
      {[-1, 1].flatMap((s) => [0, 1].map((i) => <mesh key={`${s}${i}`} position={[s * (17 + i * 2), 17, -63 - i]} rotation-z={s * (0.2 + i * 0.06)} material={edge}><coneGeometry args={[0.7, 32 - i * 5, 4]} /></mesh>))}
    </>
  )
  if (kind === 'ring') return (
    <>
      <mesh material={m.main} position-y={19} castShadow><cylinderGeometry args={[9.5, 9.5, 6, 96, 1, true]} /></mesh>
      {[16, 22].map((y) => <mesh key={y} position-y={y} rotation-x={Math.PI / 2} material={edge}><torusGeometry args={[9.6, 0.13, 6, 96]} /></mesh>)}
      {STAGE.towers.map(([x, z]) => <Wall key={`${x}${z}`} at={[x * 1.04, 17, z * 1.04]} turn={Math.atan2(x, z)} size={[5, 7]} material={m.side} back={back} legs={false} />)}
    </>
  )
  return (
    <>
      {[0, 1, 2, 3].map((i) => <Wall key={i} at={[Math.sin((i * Math.PI) / 2) * 9.9, 20.5, Math.cos((i * Math.PI) / 2) * 9.9]} turn={(i * Math.PI) / 2} size={[19, 10.5]} material={m.main} back={back} legs={false} />)}
      <mesh position-y={15.4} material={back}><boxGeometry args={[19.2, 0.3, 19.2]} /></mesh>
      {[14.9, 26.1].flatMap((y) => [0, 1, 2, 3].map((i) => <mesh key={`${y}${i}`} position={[Math.sin((i * Math.PI) / 2) * 10, y, Math.cos((i * Math.PI) / 2) * 10]} rotation-y={(i * Math.PI) / 2} material={edge}><boxGeometry args={[20.2, 0.16, 0.16]} /></mesh>))}
    </>
  )
}
