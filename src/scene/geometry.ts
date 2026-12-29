import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type V = [number, number, number]

/** Collects flat-shaded quads, each tagged with per-vertex extras. */
export class QuadBuilder {
  position: number[] = []
  normal: number[] = []
  extra: number[] = []
  /** Corners in order around the quad; `towards` picks which side is the front. */
  quad(a: V, b: V, c: V, d: V, towards: V, e0: number, e1: number) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const l = Math.hypot(n[0], n[1], n[2]) || 1
    n = n.map((k) => k / l)
    const flip = n[0] * towards[0] + n[1] * towards[1] + n[2] * towards[2] < 0
    const order = flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]
    for (const p of order) {
      this.position.push(...p)
      this.normal.push(...(flip ? n.map((k) => -k) : n))
      this.extra.push(e0, e1)
    }
  }
  build(extraName: string) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3))
    g.setAttribute(extraName, new THREE.Float32BufferAttribute(this.extra, 2))
    return g
  }
}

const place = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, rz = 0) => {
  g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z)
  return g
}

/** Keeps only the listed box sides: 0 +x, 1 -x, 2 +y, 3 -y, 4 +z, 5 -z. */
const sides = (g: THREE.BoxGeometry, keep: number[]) => {
  const index = g.index!.array
  g.setIndex(keep.flatMap((k) => Array.from(index.slice(k * 6, k * 6 + 6))))
  g.clearGroups()
  return g
}

/** Low-cost seat for the whole stadium, without the faces nobody can see. Faces +z. */
export function simpleSeat(style: 'box' | 'flat' | 'spot') {
  // A place to stand: a six-sided mark on the floor.
  if (style === 'spot') return mergeGeometries([new THREE.CircleGeometry(0.3, 6).rotateX(-Math.PI / 2).translate(0, 0.08, 0)])
  if (style === 'flat') {
    const pan = place(new THREE.PlaneGeometry(0.44, 0.42), 0, 0.42, 0.02, -Math.PI / 2)
    const back = place(new THREE.PlaneGeometry(0.44, 0.44), 0, 0.64, -0.2, -0.16)
    return mergeGeometries([pan, back])
  }
  return mergeGeometries([
    place(sides(new THREE.BoxGeometry(0.44, 0.07, 0.42), [2, 4]), 0, 0.42, 0.02),
    place(sides(new THREE.BoxGeometry(0.44, 0.44, 0.06), [0, 1, 2, 4, 5]), 0, 0.66, -0.2, -0.16),
  ])
}

/** A place in a standing pen: a small lit figure without a face or limbs. */
export function standingMark() {
  return mergeGeometries([
    new THREE.CapsuleGeometry(0.13, 0.42, 4, 10).toNonIndexed().translate(0, 0.42, 0),
    new THREE.SphereGeometry(0.12, 12, 8).toNonIndexed().translate(0, 0.9, 0),
    new THREE.CylinderGeometry(0.3, 0.3, 0.05, 18).toNonIndexed().translate(0, 0.03, 0),
  ])!
}

/** Rounded seat used in the selected zone. */
export function detailedSeat() {
  return mergeGeometries([
    place(new RoundedBoxGeometry(0.45, 0.09, 0.43, 1, 0.032), 0, 0.42, 0.03, 0.06),
    place(new RoundedBoxGeometry(0.45, 0.48, 0.08, 1, 0.03), 0, 0.68, -0.2, -0.17),
    place(new THREE.BoxGeometry(0.05, 0.34, 0.2).toNonIndexed(), 0, 0.2, -0.06),
  ])!
}

const limb = (from: V, to: V, r0: number, r1: number) => {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to)
  const len = a.distanceTo(b)
  const g = new THREE.CylinderGeometry(r1, r0, len, 7, 1, true)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()))
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
  return [g, new THREE.SphereGeometry(r1, 7, 4).translate(b.x, b.y, b.z)]
}

/** How far hips, head and arms come down when a figure sits, and how far back they rest. */
export const SIT_DOWN = -0.3
const SIT: V = [0, SIT_DOWN, -0.04]
/** Height of the hips on the seat: seated figures sway and scale around this point. */
export const HIP = 0.5
/** Raised hand of a seated fan. */
export const HAND: V = [0.3, 1.98 + SIT[1], 0.14 + SIT[2]]

export const HAIR = ['short', 'long', 'cap', 'bun'] as const

const SKIN = '#c08a68', DARK_HAIR = '#1c1413', TROUSERS = '#22242e'

/** A figure 1.72 m tall, facing +z, on its feet or on a stadium seat. Skin, hair and clothes are vertex colours. */
export function person(pose: 'cheer' | 'calm' | 'sing', hair: (typeof HAIR)[number] = 'long', shirt = '#8d8490', seated = false) {
  const parts: THREE.BufferGeometry[] = []
  const add = (color: string, ...geometries: THREE.BufferGeometry[]) => {
    const c = new THREE.Color(color)
    for (const raw of geometries) {
      const g = raw.index ? raw.toNonIndexed() : raw
      const n = g.getAttribute('position').count
      g.setAttribute('color', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3))
      parts.push(g)
    }
  }
  add(SKIN, new THREE.SphereGeometry(0.105, 14, 10).scale(0.9, 1.12, 1).translate(0, 1.58, 0.01))
  add(SKIN, new THREE.SphereGeometry(0.05, 7, 5).scale(0.9, 0.8, 0.9).translate(0, 1.5, 0.045))
  for (const s of [-1, 1]) {
    add(SKIN, new THREE.SphereGeometry(0.02, 7, 5).scale(0.5, 1.25, 0.85).translate(s * 0.095, 1.572, -0.004))
    add(DARK_HAIR, new THREE.SphereGeometry(0.013, 6, 4).scale(1.25, 0.6, 0.5).translate(s * 0.036, 1.592, 0.104))
  }
  add(SKIN, new THREE.SphereGeometry(0.016, 6, 5).scale(0.85, 1.7, 1.2).translate(0, 1.565, 0.112))
  if (hair === 'cap') {
    add('#5d5660', new THREE.SphereGeometry(0.116, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 1.61, 0))
    add('#5d5660', new THREE.CylinderGeometry(0.105, 0.105, 0.014, 16, 1, false, -1.25, 2.5).scale(1, 1, 1.25).translate(0, 1.615, 0.055))
    add(DARK_HAIR, new THREE.SphereGeometry(0.106, 10, 7).scale(0.92, 0.9, 0.9).translate(0, 1.57, -0.018))
  } else add(DARK_HAIR, new THREE.SphereGeometry(0.117, 16, 11).scale(0.95, 0.98, 1).translate(0, 1.632, -0.03))
  if (hair === 'long') add(DARK_HAIR, new THREE.CapsuleGeometry(0.082, 0.2, 3, 10).scale(1.22, 1, 0.55).rotateX(0.1).translate(0, 1.44, -0.075))
  if (hair === 'bun') add(DARK_HAIR, new THREE.SphereGeometry(0.055, 8, 6).translate(0, 1.72, -0.07))
  add(SKIN, ...limb([0, 1.38, 0], [0, 1.5, 0], 0.052, 0.047))
  // Torso narrows from the shoulders to the waist.
  add(shirt, new THREE.CylinderGeometry(0.17, 0.135, 0.42, 12, 1, true).scale(1.08, 1, 0.66).translate(0, 1.13, 0))
  add(shirt, new THREE.CapsuleGeometry(0.066, 0.25, 3, 9).rotateZ(Math.PI / 2).scale(1, 0.95, 0.95).translate(0, 1.345, 0))
  add(shirt, new THREE.SphereGeometry(0.15, 12, 6).scale(1, 0.42, 0.72).translate(0, 1.385, 0))
  add(shirt, new THREE.CylinderGeometry(0.142, 0.158, 0.16, 12, 1, true).scale(1.06, 1, 0.74).translate(0, 0.86, 0))
  const arm = (shoulder: V, elbow: V, hand: V) => {
    const cuff: V = [0, 1, 2].map((i) => shoulder[i] + (elbow[i] - shoulder[i]) * 0.62) as V
    add(shirt, ...limb(shoulder, cuff, 0.058, 0.054))
    add(SKIN, ...limb(cuff, elbow, 0.042, 0.038), ...limb(elbow, hand, 0.038, 0.027), new THREE.SphereGeometry(0.04, 7, 5).scale(0.85, 1.25, 0.7).translate(hand[0], hand[1] + 0.03, hand[2]))
  }
  if (pose === 'cheer') { arm([0.19, 1.35, 0], [0.29, 1.61, 0.09], [0.3, 1.9, 0.13]); arm([-0.19, 1.35, 0], [-0.29, 1.13, 0.1], [-0.18, 1.3, 0.27]) }
  else if (pose === 'sing') { arm([0.19, 1.35, 0], [0.31, 1.17, 0.12], [0.07, 1.42, 0.19]); arm([-0.19, 1.35, 0], [-0.42, 1.48, 0.05], [-0.62, 1.7, 0.1]) }
  else if (seated) { arm([0.19, 1.35, 0], [0.26, 1.08, 0.03], [0.11, 0.94, 0.27]); arm([-0.19, 1.35, 0], [-0.26, 1.08, 0.03], [-0.11, 0.94, 0.27]) }
  else { arm([0.19, 1.35, 0], [0.25, 1.09, 0.0], [0.21, 0.86, 0.1]); arm([-0.19, 1.35, 0], [-0.25, 1.09, 0.0], [-0.21, 0.86, 0.1]) }
  if (seated) for (const g of parts) g.translate(...SIT)
  for (const s of [-1, 1]) {
    if (seated) add(TROUSERS, ...limb([s * 0.085, 0.535, -0.04], [s * 0.105, 0.525, 0.37], 0.085, 0.066), ...limb([s * 0.105, 0.525, 0.37], [s * 0.1, 0.06, 0.36], 0.062, 0.046))
    else add(TROUSERS, ...limb([s * 0.085, 0.82, 0], [s * 0.1, 0.06, 0], 0.083, 0.05))
  }
  return mergeGeometries(parts)!
}

/** Matrix that stretches a unit box (or +y cylinder) between two points. */
const up = new THREE.Vector3(0, 1, 0)
export function strut(a: THREE.Vector3, b: THREE.Vector3, thickness: number, out = new THREE.Matrix4()) {
  const d = b.clone().sub(a)
  const len = d.length()
  return out.compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(up, d.divideScalar(len)), new THREE.Vector3(thickness, len, thickness))
}
