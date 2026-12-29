import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { DOME } from '../venue/venue'
import { GLSL_ENV, env, litMaterial } from './environment'
import { strut } from './geometry'

const onDome = (x: number, z: number, inset: number) =>
  new THREE.Vector3(x, Math.sqrt(Math.max(0, (DOME.radius - inset) ** 2 - x * x - z * z)) + DOME.centerY, z)

/** The two great arches along the sliding roof, the cross arches, and the arch over the open end. */
function buildTrusses() {
  const out: THREE.Matrix4[] = []
  const truss = (path: (t: number, inset: number, side: number) => THREE.Vector3, n: number, depth: number, width: number, thick: number) => {
    for (let i = 0; i < n; i++) {
      const t = i / n, u = (i + 1) / n
      const a = path(t, 0.6, -width), b = path(u, 0.6, -width), c = path(t, 0.6, width), d = path(u, 0.6, width)
      const e = path(t, depth, 0), f = path(u, depth, 0)
      out.push(strut(a, b, thick), strut(c, d, thick), strut(e, f, thick * 1.15))
      out.push(strut(a, f, thick * 0.55), strut(c, f, thick * 0.55), strut(e, a, thick * 0.55), strut(e, c, thick * 0.55), strut(a, d, thick * 0.45))
    }
  }
  const z0 = DOME.openingZ, z1 = DOME.stripEndZ
  for (const s of [-1, 1]) {
    truss((t, inset, w) => onDome(s * DOME.stripHalfWidth + w, z0 + (z1 - 62 - z0) * t, inset), 34, 6, 1.7, 0.42)
  }
  for (let k = 0; k <= 8; k++) {
    const z = z0 - 2 + ((z1 - z0 + 2) * k) / 8
    truss((t, inset, w) => onDome(-DOME.stripHalfWidth + 2 * DOME.stripHalfWidth * t, z + w, inset), 12, 3.4, 0.8, 0.24)
  }
  const half = Math.sqrt(DOME.baseRadius ** 2 - DOME.openingZ ** 2) - 3
  truss((t, inset, w) => onDome(-half + 2 * half * t, z0 - 1 + w, inset), 44, 5, 1.4, 0.4)
  return out
}

export function Dome() {
  const group = useRef<THREE.Group>(null!)
  const theta = Math.asin(DOME.baseRadius / DOME.radius)
  const trusses = useMemo(buildTrusses, [])
  const steel = useMemo(() => litMaterial({ roughness: 0.6, transparent: true }, {
    color: 'diffuseColor = vec4(vec3(0.34,0.35,0.38), uHall);',
    emissive: 'totalEmissiveRadiance += vec3(0.030,0.034,0.050)*uHall;',
  }), [])
  const shell = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, uniforms: env,
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.0); }',
    fragmentShader: `${GLSL_ENV}
      varying vec3 vP;
      float line(float x, float w){ float f = fwidth(x); float d = abs(fract(x-0.5)-0.5); return (1.0 - smoothstep(w, w + max(f, 1e-4)*1.4, d)) * min(1.0, w*2.4/max(f, 1e-4)); }
      void main(){
        vec3 p = vP;
        if (p.z > ${DOME.openingZ.toFixed(1)}) discard;
        float ax = abs(p.x);
        bool strip = ax < ${DOME.stripHalfWidth.toFixed(1)} && p.z > ${DOME.stripEndZ.toFixed(1)};
        // The two halves of the sliding roof meet over the centre line.
        if (strip && ax < ${DOME.stripHalfWidth.toFixed(1)}*uRoof) discard;
        vec3 n = normalize(p - vec3(0.0, ${DOME.centerY.toFixed(1)}, 0.0));
        vec3 wash = stageWash(p, -n) + stageGlow(p, -n)*0.55;
        vec3 col;
        if (!strip) {
          float ph = atan(n.x, n.z), w = log(tan(acos(clamp(n.y,-1.0,1.0))*0.5));
          float a = (ph + w)*10.1859, b = (ph - w)*10.1859;
          float big = max(line(a, 0.021), line(b, 0.021));
          float fine = max(line(a*4.0, 0.03), line(b*4.0, 0.03));
          float ring = line(w*7.0, 0.016);
          float steel = max(max(big, ring), fine*0.34);
          col = vec3(0.0075,0.0085,0.0150) + wash*0.050;
          col += steel*(vec3(0.030,0.034,0.052) + wash*0.26);
        } else {
          // Translucent cushions of the sliding roof with LEDs behind them.
          float panel = max(line(p.z/7.5, 0.012), line(p.x/3.4, 0.022));
          col = vec3(0.016,0.021,0.046) + wash*0.11 + panel*vec3(0.030,0.034,0.05);
          vec2 cell = vec2(p.x, p.z)/1.7; vec2 q = fract(cell)-0.5; vec2 id = floor(cell);
          float d = length(vec2(id.x*1.7, id.y*1.7 - STAGE_Z + 2.0));
          float wave = pow(0.5+0.5*sin(d*0.16 - uTime*2.4), 5.0);
          float tw = step(0.86, hash21(id + floor(uTime*0.7)));
          float dotm = smoothstep(0.24, 0.10, length(q)) * min(1.0, 0.35/max(fwidth(cell.x)+fwidth(cell.y), 1e-3));
          float avg = 0.13 * smoothstep(0.35, 1.6, fwidth(cell.x)+fwidth(cell.y));
          col += mix(uColB, uColA, wave) * (dotm + avg) * (wave*2.2 + tw*0.8 + 0.05) * uShow;
        }
        // Moving spots from the stage rig.
        for (int i = 0; i < 6; i++) {
          float f = float(i);
          vec2 c = vec2(sin(uTime*0.23 + f*1.9)*86.0, 8.0 + cos(uTime*0.19 + f*2.6)*74.0);
          float s = exp(-dot(p.xz-c, p.xz-c)/190.0);
          col += (i % 2 == 0 ? uColA : uColB) * s * 0.10 * uShow;
        }
        gl_FragColor = vec4(col, smoothstep(0.15, 0.85, uHall));
      }`,
  }), [])
  useFrame(() => { group.current.visible = env.uHall.value > 0.01 })

  return (
    <group ref={group}>
      <mesh material={shell} position-y={DOME.centerY} renderOrder={-5}>
        <sphereGeometry args={[DOME.radius, 128, 48, 0, Math.PI * 2, 0, theta]} />
      </mesh>
      <instancedMesh
        args={[undefined, undefined, trusses.length]}
        ref={(m) => { if (m) { trusses.forEach((t, i) => m.setMatrixAt(i, t)); m.instanceMatrix.needsUpdate = true } }}
        material={steel} frustumCulled={false} raycast={() => null}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
    </group>
  )
}
