import * as THREE from 'three'
import { BOWL, STAGE, STAGE_Z, seatEye, viewAngle, type Seat, type Zone } from '../venue/venue'

/**
 * Orbit pose. `height` is how many metres fit in the viewport at the target, which keeps the
 * framing steady while the lens changes from very long (flat map) to normal (3D model).
 */
export interface Pose {
  target: THREE.Vector3
  az: number
  el: number
  height: number
  fov: number
  /** Screen offset in pixels that makes room for the panels. */
  shiftX: number
  shiftY: number
}

export interface Insets { left: number; right: number; top: number; bottom: number }

const rad = Math.PI / 180
const centre = STAGE.place === 'centre'
/** Ends of the building along the pitch. The highest tier stops short of the closed end. */
const BACK = 107, FRONT = 99

/** The panel sits beside the model on wide screens and on phones held sideways. The stylesheet uses the same test. */
export const isWide = (w: number, h: number) => w >= 900 || w / h > 1.3

export function insetsFor(step: 'map' | 'zone', w: number, h: number): Insets {
  if (isWide(w, h)) return h > 560 ? { left: 24, right: panelWidth(w) + 48, top: 76, bottom: 36 } : { left: 12, right: panelWidth(w) + 28, top: 52, bottom: 10 }
  return step === 'map' ? { left: 6, right: 6, top: 84, bottom: Math.min(238, h * 0.33) } : { left: 0, right: 0, top: 70, bottom: 150 }
}

const shift = (i: Insets) => ({ shiftX: (i.left - i.right) / 2, shiftY: (i.top - i.bottom) / 2 })

/** Width of the side panel, shared with the stylesheet. */
export const panelWidth = (w: number) => (w >= 900 ? Math.min(404, w * 0.34) : w * 0.46)

/** The stage stands in the upper half of the opening shot, clear of the name and the list of concerts below it. The shot drifts through the hall from just in front of the upper tier. `t` counts from the arrival. */
export function openingShot(t: number, w: number, h: number, leanX = 0, leanY = 0) {
  const push = 1 - Math.exp(-t * 0.16)
  const eye = new THREE.Vector3(Math.sin(t * 0.06) * 24 + leanX * 5, 35 - push * 2 + Math.sin(t * 0.09) * 1.5 - leanY * 2.5, 103 - push * 9)
  return { eye, target: new THREE.Vector3(0, centre ? -9 : w / h > 1 ? 1 : 2, centre ? -6 : -50), fov: w / h > 1 ? 45 : 66 }
}

export function mapPose(w: number, h: number): Pose {
  const inset = insetsFor('map', w, h)
  const worldW = (BOWL.b + 51) * 2 + 6, worldH = BACK + FRONT + 7
  const pxPerMetre = Math.min((w - inset.left - inset.right) / worldW, (h - inset.top - inset.bottom) / worldH)
  return { target: new THREE.Vector3(0, 0, (FRONT - BACK) / 2), az: 0, el: 89.9 * rad, height: h / pxPerMetre, fov: 4, ...shift(inset) }
}

/**
 * Floor blocks are seen from behind, with the stage ahead. The stands are too steep for that
 * (25 to 36 degrees), so they are seen from the stage side, where every row is visible.
 */
export function zonePose(zone: Zone, w: number, h: number): Pose {
  const floor = zone.kind === 'floor'
  const facing = new THREE.Vector3(zone.facing.x, 0, zone.facing.z)
  const toStage = new THREE.Vector3(-zone.center.x, 0, STAGE_Z - zone.center.z).normalize()
  const inset = insetsFor('zone', w, h)
  const usable = (w - inset.left - inset.right) / h
  const target = new THREE.Vector3(zone.center.x, zone.center.y, zone.center.z)
  if (floor) {
    target.addScaledVector(toStage, zone.standing ? 3 : 11)
    return { target, az: Math.atan2(-toStage.x, -toStage.z), el: 25 * rad, height: Math.max(37, (zone.rect!.z1 - zone.rect!.z0) * (zone.standing ? 1.45 : 1), (zone.standing ? 32 : 24) / usable), fov: 40, ...shift(inset) }
  }
  const level = zone.tier!.level
  const from = facing.addScaledVector(toStage, 0.3).normalize()
  target.y += level === 1 ? 0.6 : 0.2
  return {
    target, az: Math.atan2(from.x, from.z), el: (level === 1 ? 25 : 17) * rad,
    height: Math.max({ 1: 26, 4: 21, 6: 24 }[level], 14.5 / usable), fov: 36, ...shift(inset),
  }
}

export const poseDistance = (p: Pose) => p.height / 2 / Math.tan((p.fov * rad) / 2)

export function posePosition(p: Pose, out = new THREE.Vector3()) {
  const d = poseDistance(p)
  return out.set(Math.sin(p.az) * Math.cos(p.el), Math.sin(p.el), Math.cos(p.az) * Math.cos(p.el)).multiplyScalar(d).add(p.target)
}

const mixLog = (a: number, b: number, t: number) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * t)

/** Describes a free camera as an orbit pose, so a move can start from exactly the current view. */
export function poseOfCamera(camera: THREE.PerspectiveCamera, shiftX: number, shiftY: number, reach = 45): Pose {
  const d = camera.getWorldDirection(new THREE.Vector3())
  return {
    target: camera.position.clone().addScaledVector(d, reach), az: Math.atan2(-d.x, -d.z), el: Math.asin(-d.y),
    height: 2 * reach * Math.tan((camera.fov * rad) / 2), fov: camera.fov, shiftX, shiftY,
  }
}

/** `tilt` lets the camera rise ahead of the rest of the move. */
export function lerpPose(a: Pose, b: Pose, t: number, tilt = t): Pose {
  let d = (b.az - a.az) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  const lens = mixLog(Math.tan((a.fov * rad) / 2), Math.tan((b.fov * rad) / 2), t)
  return {
    target: a.target.clone().lerp(b.target, t), az: a.az + d * t, el: a.el + (b.el - a.el) * tilt, height: mixLog(a.height, b.height, t),
    fov: (2 * Math.atan(lens)) / rad, shiftX: a.shiftX + (b.shiftX - a.shiftX) * t, shiftY: a.shiftY + (b.shiftY - a.shiftY) * t,
  }
}

/**
 * The main lens of a phone sees about 69 degrees along its long side. Using the same angle makes the stage
 * look as large as in photographs taken from these seats.
 */
const phoneLens = (aspect: number) => (aspect > 1 ? Math.max(38, (2 * Math.atan(Math.tan(34.7 * rad) / aspect)) / rad) : 69)

/** Where the viewer looks when they sit down. */
export function seatLook(seat: Seat, w: number, h: number) {
  const e = seatEye(seat)
  const eye = new THREE.Vector3(e.x, e.y, e.z)
  // The further round the side, the more the screens face away and the eye moves on to the runway.
  const beside = Math.min(1, Math.max(0, (viewAngle(seat) - 85) / 35))
  const d = (centre ? new THREE.Vector3(0, Math.min(10, 4 + Math.hypot(eye.x, eye.z) * 0.09), 0) : new THREE.Vector3(0, 9.5 - 5.5 * beside, -60 + 46 * beside)).sub(eye).normalize()
  return { eye, yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(d.y), fov: phoneLens(w / h) }
}
