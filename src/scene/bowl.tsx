import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { BOWL, DOME, REACH, SHOW, SLOTS, SLOT_ANGLE, STAGE, STAGE_Z, TIERS, ZONES, bowlPoint, hash, pitchHalfWidth, seatsOf, tierRowY, type Zone } from '../venue/venue'
import { GLSL_ENV, QUALITY, damp, env, litMaterial, loadTasks, zoneTexture } from './environment'
import { QuadBuilder, simpleSeat } from './geometry'

/** aZone.x is the zone index, aZone.y marks the surface: 0 tread, 1 riser, 2 wall. */
function buildBowl() {
  const q = new QuadBuilder()
  const SEG = 3
  for (const zone of ZONES) {
    const i = zone.index
    if (zone.kind === 'floor') {
      const { x0, x1, z0, z1 } = zone.rect!
      // Standing pens reach the curved edge of the pitch, so they are cut into strips that follow it.
      const strips = zone.standing ? 14 : 1
      const edge = (x: number, z: number) => (zone.standing ? Math.sign(x) * Math.min(Math.abs(x), pitchHalfWidth(z) + 0.6) : x)
      for (let k = 0; k < strips; k++) {
        const a = z0 + ((z1 - z0) * k) / strips, b = z0 + ((z1 - z0) * (k + 1)) / strips
        q.quad([edge(x0, a), 0.02, a], [edge(x1, a), 0.02, a], [edge(x1, b), 0.02, b], [edge(x0, b), 0.02, b], [0, 1, 0], i, 0)
      }
      continue
    }
    const t = zone.tier!
    const under = (r: number) => (t.level === 1 ? -0.2 : tierRowY(t, r) - 1.5)
    const at = (a: number, r: number, y: number): [number, number, number] => {
      const p = bowlPoint(a, t.offset + r * t.depth)
      return [p.x, y, p.z]
    }
    const gap = 0.32 / (BOWL.a + t.offset)
    const a0 = zone.a0 + gap, a1 = zone.a1 - gap
    const f = zone.facing, last = zone.rowFrom + zone.rows
    for (let s = 0; s < SEG; s++) {
      const p = a0 + ((a1 - a0) * s) / SEG, n = a0 + ((a1 - a0) * (s + 1)) / SEG
      for (let r = zone.rowFrom; r < last; r++) {
        const y = tierRowY(t, r)
        const low = r === 0 ? under(0) : tierRowY(t, r - 1)
        q.quad(at(p, r, y), at(n, r, y), at(n, r + 1, y), at(p, r + 1, y), [0, 1, 0], i, 0)
        q.quad(at(p, r, low), at(n, r, low), at(n, r, y), at(p, r, y), [f.x, 0, f.z], i, r === 0 ? 2 : 1)
        if (t.level !== 1) q.quad(at(p, r, under(r)), at(n, r, under(r)), at(n, r + 1, under(r + 1)), at(p, r + 1, under(r + 1)), [0, -1, 0], i, 2)
      }
      if (last < t.rows) continue
      const top = tierRowY(t, t.rows - 1) + (t.level === 6 ? 1.3 : 0)
      q.quad(at(p, t.rows, under(t.rows)), at(n, t.rows, under(t.rows)), at(n, t.rows, top), at(p, t.rows, top), [-f.x, 0, -f.z], i, 2)
      if (t.level === 6) q.quad(at(p, t.rows, top - 1.3), at(n, t.rows, top - 1.3), at(n, t.rows, top), at(p, t.rows, top), [f.x, 0, f.z], i, 2)
    }
    for (const [a, sign] of [[a0, -1], [a1, 1]] as const) {
      const side: [number, number, number] = [Math.cos(a) * sign, 0, -Math.sin(a) * sign]
      for (let r = zone.rowFrom; r < last; r++) q.quad(at(a, r, under(r)), at(a, r + 1, under(r)), at(a, r + 1, tierRowY(t, r)), at(a, r, tierRowY(t, r)), side, i, 2)
    }
  }
  return q.build('aZone')
}

/** How far the wave of seat lights has travelled from the stage. */
const SPREAD = `float litFromStage(vec2 p){ return smoothstep(0.0, 0.16, uSpread*1.2 - length(p - vec2(0.0, ORIGIN_Z))/${STAGE.place === 'centre' ? '125.0' : '190.0'}); }`
/** Floor rows stand further apart, so their lights are drawn larger. */
const FIRST_FLOOR = ZONES.findIndex((z) => z.kind === 'floor') - 0.5
const ZONE_VERTEX = 'attribute vec2 aZone; varying vec4 vZone; varying float vSurface;'

interface SeatChunk { full: THREE.BufferGeometry; light: THREE.BufferGeometry; matrices: Float32Array; count: number; standing: boolean }

/** Seats are split into sectors, so the ones outside the view are never sent to the GPU. */
function buildSeats(): SeatChunk[] {
  const groups = new Map<string, Zone[]>()
  for (const z of ZONES) {
    const key = z.kind === 'floor' ? `${z.standing ? 'pen' : 'floor'}-${Math.round(z.center.z / 24)}` : `${z.tier!.level}-${Math.floor(((z.a0 + z.a1) / 2 / SLOT_ANGLE + SLOTS / 2) / 6)}`
    groups.set(key, [...(groups.get(key) ?? []), z])
  }
  const full = simpleSeat(QUALITY.seatFaces), light = simpleSeat('flat')
  const spot = simpleSeat('spot')
  const m = new THREE.Matrix4()
  let n = 0
  return [...groups.values()].map((zones) => {
    const seats = zones.flatMap((z) => seatsOf(z).map((s) => ({ s, z })))
    const zone = new Float32Array(seats.length * 3)
    const matrices = new Float32Array(seats.length * 16)
    seats.forEach(({ s, z }, i) => {
      n++
      m.makeRotationY(Math.atan2(s.fx, s.fz)).setPosition(s.x, s.y, s.z).toArray(matrices, i * 16)
      zone[i * 3] = z.index
      // White seats thin out towards the pitch, as in the real bowl.
      const white = z.kind === 'floor' ? 1 : { 1: 0.1, 4: 0.34, 6: 0.44 }[z.tier!.level] + (s.row / z.tier!.rows) * 0.16
      zone[i * 3 + 1] = hash(n * 1.37) < white ? 1 + hash(n) * 0.9 : hash(n) * 0.9
      zone[i * 3 + 2] = !z.sellable ? -1 : (s.sold ? 0 : 1) + (z.standing ? 2 : 0)
    })
    const aZone = new THREE.InstancedBufferAttribute(zone, 3)
    const withZone = (base: THREE.BufferGeometry) => {
      const g = new THREE.BufferGeometry()
      g.setIndex(base.index)
      for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute)
      return g.setAttribute('aZone', aZone)
    }
    const standing = zones[0].standing
    return { full: withZone(standing ? spot : full), light: withZone(standing ? spot : light), matrices, count: seats.length, standing }
  })
}

/** Balconies, the glazed box level and the LED ribbons between tiers. */
function buildFascia() {
  const wall = new QuadBuilder(), ribbon = new QuadBuilder()
  /** The block at the front of each slot. Balconies vanish together with it. */
  const owner = new Map(ZONES.filter((z) => z.kind === 'tier' && z.rowFrom === 0).map((z) => [`${z.tier!.level}/${z.slot}`, z.index]))
  const ring = (b: QuadBuilder, level: 4 | 6, off0: number, y0: number, off1: number, y1: number, kind: number) => {
    for (const [first, last] of REACH[level]) for (let slot = first; slot <= last; slot++) for (let s = 0; s < 3; s++) {
      const a = (slot - 1 + s / 3) * SLOT_ANGLE, c = (slot - 1 + (s + 1) / 3) * SLOT_ANGLE
      const p = (ang: number, off: number, y: number): [number, number, number] => { const k = bowlPoint(ang, off); return [k.x, y, k.z] }
      const f = bowlPoint((a + c) / 2, 0)
      const l = Math.hypot(f.x, f.z)
      const flat = Math.abs(y1 - y0) < 0.01
      const e = owner.get(`${level}/${slot}`)! * 4 + kind
      b.quad(p(a, off0, y0), p(c, off0, y0), p(c, off1, y1), p(a, off1, y1), flat ? [0, 1, 0] : [-f.x / l, 0, -f.z / l], ((slot - 1) * 3 + s + 0.5) / (SLOTS * 3), e)
    }
  }
  for (const t of TIERS.slice(1)) {
    if (t.level === 1) continue
    ring(ribbon, t.level, t.offset - 0.35, t.baseY - 0.35, t.offset - 0.35, t.baseY + 0.75, 0)
    ring(wall, t.level, t.offset - 0.3, t.baseY - 1.5, t.offset - 0.3, t.baseY + 0.95, 0)
    ring(wall, t.level, t.offset - 0.35, t.baseY + 0.95, t.offset, t.baseY + 0.95, 0)
  }
  const top1 = tierRowY(TIERS[0], TIERS[0].rows - 1)
  ring(wall, 4, 20.2, top1, 24, top1, 0)
  ring(wall, 4, 23.6, top1, 23.6, TIERS[1].baseY - 0.2, 1)
  return { wall: wall.build('aBand'), ribbon: ribbon.build('aBand') }
}

/** Block numbers drawn from one texture atlas, lying flat over the stands. */
async function buildLabels() {
  await document.fonts.load('800 64px "Archivo Variable"').catch(() => undefined)
  const signs = [
    ...ZONES.filter((z) => z.sign).map((z) => ({ text: z.label, at: [z.sign!.x, z.sign!.y + 6, z.sign!.z], size: z.sign!.size, zone: z.sellable ? z.index : -1, wide: 1 })),
    ...(SHOW.signs ?? []).map((g) => ({ text: g.text, at: [g.x, 6, g.z], size: g.size, zone: -3, wide: 4 })),
    // On a round stage the word is wider than the deck, so it is written in light instead of on it.
    { text: 'STAGE', at: [0, 30, STAGE_Z], size: STAGE.place === 'centre' ? Math.min(30, STAGE.radius * 2.4) : 46, zone: STAGE.place === 'centre' && STAGE.radius < 10 ? -3 : -2, wide: 4 },
  ]
  const cols = 12, cell = 168, line = 84
  let slot = 0
  const cells = signs.map((g) => {
    if (g.wide > 1 && (slot % cols) + g.wide > cols) slot += cols - (slot % cols)
    const c = { x: slot % cols, y: Math.floor(slot / cols) }
    slot += g.wide
    return c
  })
  const rows = Math.ceil(slot / cols)
  const canvas = document.createElement('canvas')
  canvas.width = cols * cell; canvas.height = rows * line
  const c = canvas.getContext('2d')!
  c.textAlign = 'center'; c.textBaseline = 'middle'
  c.strokeStyle = '#0a070e'; c.lineWidth = 23; c.lineJoin = 'round'
  const uv = new Float32Array(signs.length * 4), at = new Float32Array(signs.length * 3)
  signs.forEach((g, i) => {
    const { x, y } = cells[i], mx = (x + g.wide / 2) * cell, my = y * line + 45
    let size = 64
    c.font = `800 ${size}px "Archivo Variable", sans-serif`
    size = Math.min(size, (size * (g.wide * cell - 30)) / c.measureText(g.text).width)
    c.font = `800 ${size}px "Archivo Variable", sans-serif`
    c.fillStyle = g.zone === -2 ? '#38131f' : '#fff'
    // A dark rim keeps the numbers readable over the seat lights.
    if (g.zone !== -2) c.strokeText(g.text, mx, my)
    c.fillText(g.text, mx, my)
    uv.set([x / cols, 1 - (y + 1) / rows, g.wide / cols, 1 / rows], i * 4)
    at.set(g.at, i * 3)
  })
  const map = new THREE.CanvasTexture(canvas)
  map.anisotropy = 8
  map.colorSpace = THREE.SRGBColorSpace
  const g = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(1, 0.5).rotateX(-Math.PI / 2)
  g.index = plane.index; g.attributes = { ...plane.attributes }
  g.setAttribute('aCell', new THREE.InstancedBufferAttribute(uv, 4))
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 3))
  g.setAttribute('aIndex', new THREE.InstancedBufferAttribute(Float32Array.from(signs.map((q) => q.zone)), 1))
  // Width on the ground, and how flat the cell is.
  g.setAttribute('aSize', new THREE.InstancedBufferAttribute(Float32Array.from(signs.flatMap((q) => [q.size, q.wide > 1 ? q.size / q.wide : q.size])), 2))
  g.instanceCount = signs.length
  const material = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { ...env, uAtlas: { value: map } },
    vertexShader: `${GLSL_ENV} uniform sampler2D uZones; attribute vec4 aCell; attribute vec3 aAt; attribute float aIndex; attribute vec2 aSize; varying vec2 vUv; varying float vA;
      void main(){ vUv = aCell.xy + uv*aCell.zw; vec3 z = texelFetch(uZones, ivec2(int(max(aIndex,0.0)),0), 0).rgb;
        // Numbers of blocks outside the chosen price step back with their lights.
        vA = aIndex == -1.0 ? 0.0 : aIndex < -1.5 ? 1.0 : mix(0.4, 1.0, smoothstep(0.02, 0.12, max(z.r, max(z.g, z.b))));
        gl_Position = projectionMatrix * viewMatrix * vec4(aAt + position*vec3(aSize.x, 1.0, aSize.y), 1.0); }`,
    fragmentShader: `${GLSL_ENV} uniform sampler2D uAtlas; varying vec2 vUv; varying float vA;
      void main(){ vec4 t = texture2D(uAtlas, vUv); float a = t.a * uMap * vA; if (a < 0.01) discard; gl_FragColor = vec4(t.rgb*0.97, a); }`,
  })
  const mesh = new THREE.Mesh(g, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 20
  return mesh
}

const BLACK = new THREE.Color(0), SPOT = new THREE.Color('#fff3dc')
const target = new THREE.Color()

/** Index distance between two tier blocks around the bowl. */
const slotGap = (a: Zone, b: Zone) => {
  const d = Math.abs(a.slot - b.slot)
  return Math.min(d, SLOTS - d)
}

export const bowlPickMesh: { current: THREE.Mesh | null } = { current: null }

export function Bowl() {
  const { gl, scene, camera } = useThree()
  const shell = useMemo(buildBowl, [])
  const seats = useMemo(buildSeats, [])
  const fascia = useMemo(buildFascia, [])
  const seatMeshes = useRef<THREE.InstancedMesh[]>([])

  const materials = useMemo(() => ({
    shell: litMaterial({ side: THREE.DoubleSide }, {
      vertex: ZONE_VERTEX,
      transform: 'vZone = texelFetch(uZones, ivec2(int(aZone.x),0), 0); vSurface = aZone.y;',
      fragment: `varying vec4 vZone; varying float vSurface; ${SPREAD}`,
      color: `if (vZone.a < 0.995 && vZone.a < hash21(floor(gl_FragCoord.xy)) + 0.004) discard;
        diffuseColor.rgb = mix(mix(vec3(0.115,0.100,0.120), vec3(0.030,0.024,0.034), uMap), vec3(0.42,0.42,0.44), uDark);
        if (vSurface > 0.5 && vSurface < 1.5) diffuseColor.rgb *= 0.86;`,
      // Seat lights spill onto the steps around them.
      emissive: 'if (vSurface < 1.5) totalEmissiveRadiance += vZone.rgb * (1.0-uDark) * mix(0.030, 0.045, uMap) * litFromStage(vWPos.xz);',
    }),
    seats: litMaterial({ side: THREE.DoubleSide, roughness: 0.55 }, {
      vertex: `attribute vec3 aZone; varying vec3 vPaint; varying vec3 vGlow; ${SPREAD}`,
      transform: `vec4 zc = texelFetch(uZones, ivec2(int(aZone.x),0), 0);
        float white = step(1.0, aZone.y); float vary = 0.88 + 0.2*fract(aZone.y);
        vec3 real = mix(vec3(0.60,0.012,0.028), vec3(0.80,0.79,0.80), white) * vary;
        // Closed blocks are covered with dark cloth.
        if (aZone.z < -0.5) real = vec3(0.10,0.055,0.065);
        vPaint = mix(vec3(0.075,0.064,0.082)*(1.0-0.7*uMap), real, uDark);
        // 2 and 3 are places in a standing pen, taken and free: marks on the floor that go out with the lights.
        float pen = step(1.5, aZone.z);
        vGlow = zc.rgb * max(aZone.z - 2.0*pen, 0.0) * (1.0-uDark) * mix(1.15*followSpot(instanceMatrix[3].xyz), 5.2, uMap) * (0.55 + 0.9*fract(aZone.y*7.3)) * litFromStage(instanceMatrix[3].xz);
        transformed *= abs(aZone.x - uHidden) < 0.5 ? 0.0 : smoothstep(0.0, 1.0, zc.a);
        // On the chart each seat shrinks to a point of light with darkness around it.
        transformed.xz *= 1.0 + uMap*(aZone.x > ${FIRST_FLOOR.toFixed(1)} ? 0.02 + 0.5*pen : -0.30);
        transformed *= 1.0 - pen*smoothstep(0.2, 0.8, uDark);`,
      fragment: 'varying vec3 vPaint; varying vec3 vGlow;',
      color: 'diffuseColor.rgb = vPaint;',
      emissive: 'totalEmissiveRadiance += vGlow * (0.30 + 0.70*pow(abs(normalize(vWNorm).y), 2.0));',
    }),
    fascia: litMaterial({ side: THREE.DoubleSide }, {
      vertex: 'attribute vec2 aBand; varying vec2 vBand; varying float vShow;',
      transform: 'vBand = vec2(aBand.x, mod(aBand.y, 4.0)); vShow = texelFetch(uZones, ivec2(int(floor(aBand.y/4.0)),0), 0).a;', fragment: 'varying vec2 vBand; varying float vShow;',
      color: 'if (vShow < 0.995 && vShow < hash21(floor(gl_FragCoord.xy)) + 0.004) discard; diffuseColor.rgb = mix(vec3(0.060,0.050,0.062), vec3(0.16,0.16,0.18), uDark);',
      emissive: 'if (vBand.y > 0.5) totalEmissiveRadiance += vec3(1.0,0.62,0.30) * uHall * mix(0.17 * smoothstep(9.2, 15.5, vWPos.y) * (0.35 + 0.65*hash11(floor(vBand.x*180.0) + 7.0)) * step(0.10, fract(vBand.x*720.0)), 0.16, uDark) * step(mix(0.06, 0.35, uDark), fract(vBand.x*180.0)) * step(0.25, hash11(floor(vBand.x*180.0)));',
    }),
    ribbon: new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: env,
      vertexShader: `${GLSL_ENV} uniform sampler2D uZones; attribute vec2 aBand; varying vec3 vP; varying float vShow; void main(){ vP = position; vShow = texelFetch(uZones, ivec2(int(floor(aBand.y/4.0)),0), 0).a; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }`,
      fragmentShader: `${GLSL_ENV} varying vec3 vP; varying float vShow;
        void main(){ if (vShow < 0.995 && vShow < hash21(floor(gl_FragCoord.xy)) + 0.004) discard; float ang = atan(vP.x, vP.z);
          float chase = smoothstep(0.55, 1.0, sin(abs(ang)*7.0 - uTime*2.2 + step(20.0, vP.y)*1.6)*0.5+0.5);
          float tick = step(0.12, fract(ang*70.0));
          vec3 led = mix(uColB*0.35, uColA*2.6, chase) * tick * uShow;
          // While seats are being chosen the ribbons hold one warm, steady tone.
          vec3 idle = mix(vec3(1.0,0.46,0.16), vec3(1.0,0.16,0.30), 0.5 + 0.5*sin(ang*3.0)) * (1.0-uDark);
          vec2 cell = vec2(ang*260.0, vP.y*4.4), dotp = fract(cell) - 0.5; float blur = max(fwidth(cell.x), fwidth(cell.y));
          float lamp = mix(smoothstep(0.42, 0.22, length(dotp)), 0.32, smoothstep(0.35, 0.9, blur));
          float bars = 0.16 + 0.84*pow(0.5 + 0.5*sin(ang*34.0 + (vP.y - 20.0)*0.9), 3.0);
          idle *= lamp * bars * 1.7;
          gl_FragColor = vec4(vec3(0.012) + led + idle, 1.0); }`,
    }),
    ground: litMaterial({ roughness: 0.9 }, { color: 'diffuseColor.rgb = mix(vec3(0.050,0.043,0.052)*(1.0-0.55*uMap), vec3(0.17,0.165,0.18), uDark);', emissive: `for (int i = 0; i < 5; i++) { float f = float(i); vec2 c = vec2(sin(uTime*0.27+f*2.1)*40.0, 30.0+cos(uTime*0.21+f*1.7)*34.0); totalEmissiveRadiance += (i % 2 == 0 ? uColA : uColB)*exp(-dot(vWPos.xz-c, vWPos.xz-c)/46.0)*0.16*uShow; }` }),
    plinth: litMaterial({ roughness: 0.9 }, { color: 'diffuseColor.rgb = mix(vec3(0.010,0.008,0.012)*(1.0-0.8*uMap), vec3(0.05,0.05,0.06), uDark);' }),
  }), [])

  useEffect(() => {
    seats.forEach((chunk, i) => {
      const m = seatMeshes.current[i]
      m.instanceMatrix.array.set(chunk.matrices)
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    })
    // The sun and the stands never move, so one shadow map lasts for the whole visit.
    gl.shadowMap.needsUpdate = true
  }, [seats, gl])

  useEffect(() => {
    let label: THREE.Mesh | undefined, cancelled = false
    loadTasks.push(buildLabels().then((mesh) => {
      if (cancelled) return
      label = mesh
      scene.add(mesh)
    }))
    return () => { cancelled = true; if (label) scene.remove(label) }
  }, [scene])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const { step, zone, hoverZone, category } = useStore.getState()
    const data = zoneTexture.image.data as Float32Array
    const behind = step === 'zone' && zone?.kind === 'tier' && (camera.position.x - zone.center.x) * zone.facing.x + (camera.position.z - zone.center.z) * zone.facing.z < 3
    for (const z of ZONES) {
      let alpha = 1
      if (step === 'map') {
        if (!z.sellable) target.copy(BLACK)
        else {
          target.set(z.category.color)
          if (category && category !== z.category.id) target.multiplyScalar(0.05)
          if (hoverZone === z) target.lerp(SPOT, 0.6).multiplyScalar(1.7)
        }
      } else {
        // Around the chosen block the other blocks stay lit, only much lower.
        target.set(z.category.color).multiplyScalar(!z.sellable ? 0 : z === zone ? 0.55 : hoverZone === z ? 0.9 : step === 'zone' ? 0.24 : 1)
        // Lift away the tiers above the chosen block when the viewer orbits round behind it.
        if (behind && z.kind === 'tier' && z.tier!.level > zone!.tier!.level && slotGap(z, zone!) <= 6) alpha = 0
      }
      const k = z.index * 4, rate = hoverZone === z ? 22 : 11
      data[k] = damp(data[k], target.r, rate, dt)
      data[k + 1] = damp(data[k + 1], target.g, rate, dt)
      data[k + 2] = damp(data[k + 2], target.b, rate, dt)
      data[k + 3] = Math.abs(data[k + 3] - alpha) < 0.004 ? alpha : damp(data[k + 3], alpha, 6, dt)
    }
    zoneTexture.needsUpdate = true
    // Distant seats, and most seats with someone in them, need only two quads.
    const crowded = env.uDark.value > 0.985
    seats.forEach((chunk, i) => {
      const m = seatMeshes.current[i], ball = m.boundingSphere
      const near = ball && camera.position.distanceTo(ball.center) - ball.radius < (crowded ? 3 : 34)
      m.geometry = near ? chunk.full : chunk.light
      if (chunk.standing) m.visible = env.uDark.value < 0.8
    })
    if (zone) env.uSpot.value.set(zone.center.x, zone.center.y, zone.center.z)
    env.uHidden.value = zone && step !== 'map' ? zone.index : -1
  })

  return (
    <group>
      <mesh ref={(m) => { bowlPickMesh.current = m }} geometry={shell} material={materials.shell} castShadow receiveShadow />
      {seats.map((chunk, i) => (
        <instancedMesh key={i} ref={(m) => { if (m) seatMeshes.current[i] = m }} args={[chunk.light, materials.seats, chunk.count]} castShadow={QUALITY.tier === 'high'} receiveShadow raycast={() => null} />
      ))}
      <mesh geometry={fascia.wall} material={materials.fascia} castShadow receiveShadow />
      <mesh geometry={fascia.ribbon} material={materials.ribbon} />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.03} scale={[BOWL.b + 1, BOWL.a + 1, 1]} material={materials.ground} receiveShadow>
        <circleGeometry args={[1, 96]} />
      </mesh>
      <mesh position-y={-1.2} material={materials.plinth} receiveShadow castShadow>
        <cylinderGeometry args={[DOME.baseRadius, DOME.baseRadius + 2, 2, 128]} />
      </mesh>
    </group>
  )
}
