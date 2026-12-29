import * as THREE from 'three'
import { ORIGIN_Z, SHOW, STAGE, STAGE_Z, ZONES } from '../venue/venue'

/**
 * One set of uniforms drives every material, so the glowing model, the hall around it and
 * the show always change together.
 */
export const zoneTexture = new THREE.DataTexture(new Float32Array(ZONES.length * 4).fill(1), ZONES.length, 1, THREE.RGBAFormat, THREE.FloatType)
zoneTexture.needsUpdate = true

export const env = {
  uTime: { value: 0 },
  /** 0 the glowing model used for choosing, 1 the real stadium with its lights out. */
  uDark: { value: 0 },
  /** 0 before the first note, 1 with the show running. */
  uShow: { value: 0 },
  /** 1 seen as a chart from above: block numbers, a lit stage, no rig in the way. */
  uMap: { value: 0 },
  /** 1 when the dome, the city and the dusk are around the viewer. */
  uHall: { value: 0 },
  /** Centre of the chosen block, which a follow spot picks out of the dark. */
  uSpot: { value: new THREE.Vector3() },
  /** Seat lights switching on outward from the stage. */
  uSpread: { value: 1 },
  /** 1 roof open, 0 closed. */
  uRoof: { value: 1 },
  uBeat: { value: 0 },
  uColA: { value: new THREE.Color(SHOW.cues[0].a) },
  uColB: { value: new THREE.Color(SHOW.cues[0].b) },
  uZones: { value: zoneTexture },
  /** Zone whose seats are drawn in detail elsewhere. */
  uHidden: { value: -1 },
  uEye: { value: new THREE.Vector3(0, -999, 0) },
  /** Pixels per metre at one metre from the camera. */
  uScale: { value: 1000 },
}

const centre = STAGE.place === 'centre'
const float = (n: number) => n.toFixed(1)

export const GLSL_ENV = /* glsl */ `
const float STAGE_Z = ${float(STAGE_Z)}, ORIGIN_Z = ${float(ORIGIN_Z)};
uniform float uTime, uDark, uShow, uMap, uHall, uSpread, uRoof, uBeat;
uniform vec3 uColA, uColB, uSpot;
float hash11(float n){ return fract(sin(n*127.1+311.7)*43758.5453); }
float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
vec3 stageWash(vec3 p, vec3 n){
  vec3 L = vec3(0.0, ${centre ? '15.0' : '13.0'}, STAGE_Z) - p;
  float d = length(L); L /= d;
  float nl = max(dot(n, L), 0.0)*0.85 + 0.15;
  float sweep = 0.5 + 0.5*sin(atan(p.x, p.z - STAGE_Z + 4.0)*2.6 + uTime*0.5);
  return mix(uColA, uColB, sweep) * nl * uShow * (0.75+0.25*uBeat) * 1500.0/(d*d + 1100.0);
}
float followSpot(vec3 p){ vec3 d = p - uSpot; return mix(1.0, 0.34 + 1.75*exp(-dot(d, d)/230.0), uHall*(1.0-uMap)); }
// Steady light from the stage that models the stands while a seat is being chosen.
vec3 stageGlow(vec3 p, vec3 n){
  vec3 L = vec3(0.0, ${centre ? '24.0' : '17.0'}, ORIGIN_Z) - p; float d = length(L); L /= d;
  vec3 c = mix(vec3(1.0,0.50,0.24), vec3(0.95,0.20,0.42), smoothstep(-46.0, 46.0, p.x));
  return c * followSpot(p) * (max(dot(n, L), 0.0)*0.8 + 0.2) * (1.0-uDark) * 3400.0/(d*d + 1300.0);
}
`

const VERTEX_HEAD = /* glsl */ `
varying vec3 vWPos; varying vec3 vWNorm;
`
const VERTEX_TAIL = /* glsl */ `
#include <project_vertex>
{ vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * wn;
#endif
  vWPos = (modelMatrix * wp).xyz; vWNorm = normalize(mat3(modelMatrix) * wn); }
`

interface Patch {
  /** Extra vertex declarations. */
  vertex?: string
  /** Runs after `transformed` exists. */
  transform?: string
  fragment?: string
  /** Edits `diffuseColor`. */
  color?: string
  /** Edits `totalEmissiveRadiance`. */
  emissive?: string
}

/** A standard material that also reacts to the show lights. */
export function litMaterial(params: THREE.MeshStandardMaterialParameters, patch: Patch = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...params })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, env)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}\nuniform sampler2D uZones; uniform float uHidden;\n${GLSL_ENV}\n${patch.vertex ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${patch.transform ?? ''}`)
      .replace('#include <project_vertex>', VERTEX_TAIL)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${VERTEX_HEAD}\n${GLSL_ENV}\n${patch.fragment ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${patch.color ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (stageWash(vWPos, normalize(vWNorm)) + stageGlow(vWPos, normalize(vWNorm)) + vec3(0.022,0.021,0.034)*uDark);
        ${patch.emissive ?? ''}`)
  }
  m.customProgramCacheKey = () => JSON.stringify(patch)
  return m
}

/** Song cues: the LED picture and every light share a palette. Without a photo the screens draw the motif of the show. */
export const CUES = SHOW.cues.map((c) => ({ image: c.image ?? null, title: !!c.title, a: new THREE.Color(c.a), b: new THREE.Color(c.b) }))
export const CUE_SECONDS = 9

/** A request for the picture on screen, answered right after the next frame is drawn. */
export const photo = { take: null as null | ((canvas: HTMLCanvasElement) => void) }

/** Set by the camera rig: `flight` is a move between steps, `busy` also covers dragging. `lines` is the pixel height of the show. */
export const motion = { busy: true, flight: true, lines: 1000 }

/**
 * Before the first frame is revealed, every look of the scene is drawn once behind the loading screen.
 * Otherwise the GPU compiles materials at the very moment a step is taken.
 */
export const warmUp = { look: 'none' as 'none' | 'zone' | 'dusk' | 'show' }
export const loadTasks: Promise<unknown>[] = []

/** Show clock, restarted every time the lights go out. */
export const show = { time: 0, cue: 0, mix: 0 }

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
export const smooth = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t) }
export const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * (1 - Math.exp(-rate * dt))

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const coarse = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700
/** `sharp` is the render density of the resting map and model, `dpr` that of the show and of every camera flight. */
export const QUALITY = coarse
  ? { tier: 'low' as const, dpr: 1.35, sharp: 2, msaa: 0, shadow: 2048, seatFaces: 'flat' as const, beams: 26 }
  : { tier: 'high' as const, dpr: 1.3, sharp: 2, msaa: 4, shadow: 4096, seatFaces: 'box' as const, beams: 44 }
