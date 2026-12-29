/**
 * National Stadium Singapore in concert mode, in metres.
 * +x is right when facing the closed end from the open one, +y is up, and an end stage sits at -z, at the
 * closed end of the bowl. The dome opens towards the city at +z, behind the seats that face the stage.
 *
 * The dome span (310 m) and height (83 m) follow published figures. Block numbers, tunnels and the
 * gaps in the tiers follow the seat plans of shows held here. Tier rakes, row counts and all
 * distances are estimates, not taken from drawings.
 */
import { SHOWS, showById, type Category, type Deck, type FloorBlock, type Show } from './shows.ts'

export type { Category } from './shows.ts'

export const BOWL = { a: 72, b: 54 } // inner ellipse: a along z, b along x
export const DOME = { radius: 197.67, centerY: -114.67, baseY: 8, baseRadius: 155, openingZ: 108, stripHalfWidth: 34, stripEndZ: -52 }
export const STAGE_HEIGHT = 2.2
export const TOWER_HALF = 1.35

export interface Tier {
  level: 1 | 4 | 6
  offset: number
  rows: number
  depth: number
  baseY: number
  rise: number
  curve: number
}
export const TIERS: Tier[] = [
  { level: 1, offset: 0, rows: 24, depth: 0.84, baseY: 1.6, rise: 0.34, curve: 0.0042 },
  { level: 4, offset: 22.4, rows: 13, depth: 0.86, baseY: 16.2, rise: 0.56, curve: 0 },
  { level: 6, offset: 34.6, rows: 18, depth: 0.84, baseY: 26, rise: 0.56, curve: 0 },
]
export const tierRowY = (t: Tier, row: number) => t.baseY + row * t.rise + row * row * t.curve

export const SLOTS = 50
export const SLOT_ANGLE = (Math.PI * 2) / SLOTS
/** Blocks x50 and x01 share the axis facing the stage; numbers run clockwise from there on the plan. */
const slotAngle = (n: number) => (n <= SLOTS / 2 ? n - 0.5 : n - 0.5 - SLOTS) * SLOT_ANGLE
/** Slots that hold a tier. The highest one stops short of the closed end. */
export const REACH: Record<Tier['level'], [number, number][]> = { 1: [[1, 50]], 4: [[5, 46]], 6: [[6, 20], [31, 45]] }
/** The four corner tunnels leave a narrow block on either side: slot, name, and the half of the slot that remains. */
const TUNNELS: Record<number, [string, -1 | 1]> = {
  107: ['107A', -1], 108: ['107B', 1], 118: ['119A', -1], 119: ['119B', 1], 132: ['132A', -1], 133: ['132B', 1], 143: ['144A', -1], 144: ['144B', 1],
}
/** Every physical block, in order round the bowl. */
export const BLOCKS = TIERS.flatMap((tier) => REACH[tier.level].flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => {
  const slot = from + i, number = tier.level * 100 + slot, tunnel = TUNNELS[number], mid = slotAngle(slot), half = SLOT_ANGLE / 2
  return {
    label: tunnel ? tunnel[0] : String(number), tier, slot,
    a0: tunnel?.[1] === 1 ? mid - half * 0.1 : mid - half, a1: tunnel?.[1] === -1 ? mid + half * 0.1 : mid + half,
  }
})))
const BLOCK_ORDER = new Map(BLOCKS.map((b, i) => [b.label, i]))

/** `101-103 107A` as a list of blocks. A range follows the order round the bowl. */
export function expandBlocks(text: string) {
  return text.split(' ').flatMap((part) => {
    const [from, to = from] = part.split('-').map((label) => {
      const i = BLOCK_ORDER.get(label)
      if (i === undefined) throw new Error(`no block ${label}`)
      return i
    })
    return BLOCKS.slice(from, to + 1).map((b) => b.label)
  })
}

const SEAT_PITCH = 0.52
const AISLE = 1.15
const FLOOR_ROW = 0.98
/** One place per square metre in the standing pens. */
const PEN_PITCH = 1
/** Eye height above the row for someone sitting down, and for someone on their feet. */
export const SEATED_EYE = 1.25
export const STANDING_EYE = 1.62

export interface Seat {
  row: number
  number: number
  x: number
  y: number
  z: number
  /** Unit vector the seat faces, on the ground plane. */
  fx: number
  fz: number
  sold: boolean
}

export interface Zone {
  index: number
  id: string
  /** Name printed on the plan. The two halves of a block with two prices share it. */
  label: string
  /** Which part of the block, or empty. */
  part: string
  category: Category
  sellable: boolean
  kind: 'tier' | 'floor'
  standing: boolean
  tier?: Tier
  slot: number
  /** Tier blocks: angular range. */
  a0: number
  a1: number
  /** Floor blocks: rectangle. */
  rect?: { x0: number; x1: number; z0: number; z1: number }
  /** Rows of the block that belong to this zone, counted from the front, first one 0. */
  rowFrom: number
  rows: number
  /** Floor blocks: first place in a row. */
  numberFrom: number
  center: { x: number; y: number; z: number }
  /** Unit vector from the zone towards the side it faces. */
  facing: { x: number; z: number }
  /** Where the label goes on the chart. Only the first part of a block carries it. */
  sign: { x: number; y: number; z: number; size: number } | null
}

const CLOSED: Category = { id: '', name: 'Not on sale', price: 0, color: '#000000' }

export const bowlPoint = (angle: number, offset: number) => ({
  x: (BOWL.b + offset) * Math.sin(angle),
  z: (BOWL.a + offset) * Math.cos(angle),
})
const inwardNormal = (angle: number, offset: number) => {
  const nx = Math.sin(angle) / (BOWL.b + offset)
  const nz = Math.cos(angle) / (BOWL.a + offset)
  const l = Math.hypot(nx, nz)
  return { x: -nx / l, z: -nz / l }
}
/** Part of the pitch that can hold people: a walkway stays free in front of the first row of the stands. */
export const pitchHalfWidth = (z: number) => (BOWL.b - 1) * Math.sqrt(Math.max(0, 1 - (z / (BOWL.a - 1)) ** 2))

/** Deterministic hash in [0, 1). */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

const FACES = { E: { x: 0, z: -1 }, W: { x: 0, z: 1 }, N: { x: -1, z: 0 }, S: { x: 1, z: 0 } }

export function insideDeck(d: Deck, x: number, z: number, margin: number) {
  const dx = x - d.x, dz = z - d.z
  if (d.shape === 'round') return Math.hypot(dx, dz) < d.w + margin
  if (d.shape === 'diamond') return Math.abs(dx) / (d.w + margin * 1.42) + Math.abs(dz) / (d.d + margin * 1.42) < 1
  const c = Math.cos(d.turn ?? 0), s = Math.sin(d.turn ?? 0)
  return Math.abs(dx * c - dz * s) < d.w + margin && Math.abs(dx * s + dz * c) < d.d + margin
}

export function createVenue(show: Show) {
  const { stage } = show
  const categoryById = new Map(show.categories.map((c) => [c.id, c]))
  const category = (id: string) => {
    const c = categoryById.get(id)
    if (!c) throw new Error(`${show.id}: no category ${id}`)
    return c
  }
  const zones: Zone[] = []

  /** Anything a person cannot stand on or right next to. */
  const blocked = (x: number, z: number, margin = 0.6) =>
    (stage.place === 'centre' ? Math.hypot(x, z) < stage.radius + margin : Math.abs(x) < stage.halfWidth + margin && z < stage.frontZ + margin)
    || stage.decks.some((d) => insideDeck(d, x, z, margin))
    || stage.towers.some(([tx, tz]) => Math.abs(x - tx) < TOWER_HALF + margin && Math.abs(z - tz) < TOWER_HALF + margin)
    || stage.desks.some((d) => Math.abs(x - d.x) < d.w + margin && Math.abs(z - d.z) < d.d + margin)

  const prices = new Map<string, [string, string?, number?]>()
  for (const [blocks, first, back, share] of show.stands) for (const label of expandBlocks(blocks)) {
    if (prices.has(label)) throw new Error(`${show.id}: block ${label} is priced twice`)
    prices.set(label, [first, back, share])
  }
  for (const { label, tier, slot, a0, a1 } of BLOCKS) {
    const [first, back, share = 1] = prices.get(label) ?? []
    const cut = back ? Math.round(tier.rows * share) : tier.rows
    const mid = (a0 + a1) / 2
    const at = (row: number) => { const p = bowlPoint(mid, tier.offset + row * tier.depth); return { x: p.x, y: tierRowY(tier, row), z: p.z } }
    for (const [from, rows, id, part] of [[0, cut, first, 'front'], [cut, tier.rows - cut, back, 'back']] as const) {
      if (rows === 0) continue
      zones.push({
        index: zones.length, id: back ? `${label}${from ? '-back' : '-front'}` : label, label, part: back ? part : '',
        category: id ? category(id) : CLOSED, sellable: !!id, kind: 'tier', standing: false, tier, slot, a0, a1,
        rowFrom: from, rows, numberFrom: 0, center: at(from + rows / 2), facing: inwardNormal(mid, tier.offset + (from + rows / 2) * tier.depth),
        sign: from ? null : { ...at(tier.rows / 2), size: a1 - a0 < SLOT_ANGLE * 0.9 ? 9 : 11 },
      })
    }
  }
  const pitchOf = (b: FloorBlock) => (b.standing ? { row: PEN_PITCH, seat: PEN_PITCH } : { row: FLOOR_ROW, seat: 0.56 })
  for (const b of show.floor) {
    const [x0, x1, z0, z1] = b.at, face = FACES[b.face ?? 'E'], along = face.x === 0
    const width = along ? x1 - x0 : z1 - z0, depth = along ? z1 - z0 : x1 - x0, pitch = pitchOf(b)
    const rows = Math.floor(depth / pitch.row), places = Math.floor(width / pitch.seat)
    const parts: { rowFrom: number; rows: number; from: number; places: number; category: string; part: string }[] = []
    const whole = { rowFrom: 0, rows, from: 0, places, category: b.category, part: b.part ?? '' }
    if (!b.split) parts.push(whole)
    else if (b.split.side === 'back') {
      const cut = Math.round(rows * b.split.share)
      parts.push({ ...whole, rows: cut, part: 'front' }, { ...whole, rowFrom: cut, rows: rows - cut, category: b.split.category, part: 'back' })
    } else {
      // Places are numbered from left to right, so on the left of the runway the outer part comes first.
      const inner = Math.round(places * b.split.share), left = x1 < 0
      parts.push({ ...whole, from: left ? places - inner : 0, places: inner, part: 'inner' }, { ...whole, from: left ? 0 : inner, places: places - inner, category: b.split.category, part: 'outer' })
    }
    parts.forEach((p, i) => {
      // Edges of the part, in shares of the block, measured along the rows and away from the stage.
      const u0 = (p.from / places) * width, u1 = ((p.from + p.places) / places) * width, v0 = p.rowFrom * pitch.row, v1 = p.rowFrom + p.rows === rows ? depth : (p.rowFrom + p.rows) * pitch.row
      const rect = along
        ? { x0: x0 + u0, x1: x0 + u1, z0: face.z < 0 ? z0 + v0 : z1 - v1, z1: face.z < 0 ? z0 + v1 : z1 - v0 }
        : { z0: z0 + u0, z1: z0 + u1, x0: face.x < 0 ? x0 + v0 : x1 - v1, x1: face.x < 0 ? x0 + v1 : x1 - v0 }
      const suffix = b.split ? (b.split.side === 'back' ? ['-front', '-back'] : ['-inner', '-outer'])[i] : ''
      zones.push({
        index: zones.length, id: b.id + suffix, label: b.label ?? b.id, part: p.part, category: category(p.category), sellable: true, kind: 'floor', standing: !!b.standing,
        slot: 0, a0: 0, a1: 0, rect, rowFrom: p.rowFrom, rows: p.rows, numberFrom: p.from,
        center: { x: (rect.x0 + rect.x1) / 2, y: 0.2, z: (rect.z0 + rect.z1) / 2 }, facing: face,
        sign: i || show.signs || (b.label && b.at[0] > 0) ? null
          : { x: b.label ? 0 : (x0 + x1) / 2, y: 0.2, z: (z0 + z1) / 2, size: b.standing ? 26 : Math.min(14.5, (x1 - x0) * 1.12, (z1 - z0) * 2.4) },
      })
    })
  }
  const zoneById = new Map(zones.map((z) => [z.id, z]))

  /** Sold seats clump into small groups, and dearer blocks sell first. */
  const ranked = [...show.categories].sort((a, b) => b.price - a.price)
  const isSold = (zone: Zone, row: number, n: number) => {
    const demand = 0.64 - 0.4 * (ranked.indexOf(zone.category) / Math.max(1, ranked.length - 1))
    const group = hash(zone.index * 91.7 + row * 13.3 + Math.floor((n + row * 1.7) / 3) * 7.9)
    const single = hash(zone.index * 17.3 + row * 5.1 + n * 3.7)
    return group * 0.72 + single * 0.28 < demand
  }

  const cache = new Map<number, Seat[]>()
  function seatsOf(zone: Zone): Seat[] {
    const cached = cache.get(zone.index)
    if (cached) return cached
    const seats: Seat[] = []
    if (zone.kind === 'floor') {
      const { x0, x1, z0, z1 } = zone.rect!, { x: fx, z: fz } = zone.facing, along = fx === 0
      const pitch = zone.standing ? PEN_PITCH : FLOOR_ROW, width = along ? x1 - x0 : z1 - z0
      const count = Math.max(1, Math.round(width / (zone.standing ? PEN_PITCH : 0.57)))
      for (let r = 0; r < zone.rows; r++) for (let i = 0; i < count; i++) {
        // Nobody stands in a grid.
        const wild = zone.standing ? 0.52 : 0, k = zone.index * 977 + r * 131 + i
        const u = (i + 0.5) * (width / count) + (hash(k) - 0.5) * wild, v = (r + 0.5) * pitch + (hash(k + 0.37) - 0.5) * wild
        const x = along ? x0 + u : fx < 0 ? x0 + v : x1 - v, z = along ? (fz < 0 ? z0 + v : z1 - v) : z0 + u
        if (Math.abs(x) > pitchHalfWidth(z) || blocked(x, z)) continue
        seats.push({ row: zone.rowFrom + r + 1, number: zone.numberFrom + i + 1, x, y: 0.02, z, fx, fz, sold: isSold(zone, r, i) })
      }
    } else {
      const t = zone.tier!
      for (let r = zone.rowFrom; r < zone.rowFrom + zone.rows; r++) {
        const offset = t.offset + (r + 0.5) * t.depth
        const p0 = bowlPoint(zone.a0, offset)
        const p1 = bowlPoint(zone.a1, offset)
        const width = Math.hypot(p1.x - p0.x, p1.z - p0.z)
        const count = Math.floor((width - AISLE) / SEAT_PITCH)
        const span = ((zone.a1 - zone.a0) * (count * SEAT_PITCH)) / width
        const start = (zone.a0 + zone.a1) / 2 - span / 2
        for (let i = 0; i < count; i++) {
          const angle = start + ((i + 0.5) / count) * span
          const p = bowlPoint(angle, offset)
          const f = inwardNormal(angle, offset)
          seats.push({ row: r + 1, number: i + 1, x: p.x, y: tierRowY(t, r), z: p.z, fx: f.x, fz: f.z, sold: isSold(zone, r, i) })
        }
      }
    }
    cache.set(zone.index, seats)
    return seats
  }

  const seatEye = (s: Seat) => ({ x: s.x, y: s.y + (isStanding(s) ? STANDING_EYE : SEATED_EYE), z: s.z })
  const pens = zones.filter((z) => z.standing)
  /** Standing pens share the pitch with no seats of any kind, so the position alone decides. */
  const isStanding = (s: Seat) => s.y < 0.1 && pens.length > 0

  /** Straight-line distance from the eye to the nearest point of the main stage's edge. */
  function distanceToStage(s: Seat) {
    const eye = seatEye(s), up = eye.y - STAGE_HEIGHT
    if (stage.place === 'centre') return Math.hypot(Math.max(0, Math.hypot(s.x, s.z) - stage.radius), up)
    const nearestX = Math.max(-stage.halfWidth, Math.min(stage.halfWidth, s.x))
    return Math.hypot(s.x - nearestX, up, s.z - stage.frontZ)
  }

  /** 0 when the seat faces the stage head-on, 90 when it is level with the stage's front edge. A round stage has no side. */
  const viewAngle = (s: Seat) => (stage.place === 'centre' ? 0 : Math.abs((Math.atan2(s.x, s.z - stage.frontZ) * 180) / Math.PI))

  return { show, zones, zoneById, seatsOf, seatEye, distanceToStage, viewAngle, blocked }
}

const wanted = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('show')
/** The concert of this page. Another one is another page load, so everything below can stay constant. */
export const SHOW = showById.get(wanted ?? '') ?? showById.get('dai-sang') ?? SHOWS[0]
export const STAGE = SHOW.stage
/** Middle of the stage along the pitch. */
export const STAGE_Z = STAGE.place === 'centre' ? 0 : -56
/** The point from which light and cues travel outwards. */
export const ORIGIN_Z = STAGE.place === 'centre' ? 0 : STAGE.frontZ

export const { zones: ZONES, zoneById, seatsOf, seatEye, distanceToStage, viewAngle } = createVenue(SHOW)

/** Interior height of the dome above a ground position. */
export const domeHeightAt = (x: number, z: number) =>
  Math.sqrt(Math.max(0, DOME.radius ** 2 - x * x - z * z)) + DOME.centerY
