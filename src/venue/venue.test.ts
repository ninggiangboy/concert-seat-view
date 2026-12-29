import { describe, expect, it } from 'vitest'
import { SHOWS, showById } from './shows'
import { BLOCKS, TIERS, createVenue, domeHeightAt, expandBlocks, insideDeck } from './venue'

const venues = SHOWS.map((show) => ({ name: show.title, show, venue: createVenue(show) }))
const venueOf = (id: string) => createVenue(showById.get(id)!)

describe('the building', () => {
  it('has the blocks printed on the published plans and no others', () => {
    const labels = new Set(BLOCKS.map((b) => b.label))
    for (const id of ['107A', '107B', '119A', '119B', '132A', '132B', '144A', '144B', '101', '150', '125', '405', '425', '446', '606', '620', '631', '645']) expect(labels.has(id), id).toBe(true)
    for (const id of ['107', '108', '118', '119', '132', '133', '143', '144', '401', '404', '447', '450', '601', '605', '621', '630', '646', '650']) expect(labels.has(id), id).toBe(false)
    expect(labels.size).toBe(50 + 42 + 30)
  })

  it('expands ranges in order round the bowl', () => {
    expect(expandBlocks('106-109 131-134')).toEqual(['106', '107A', '107B', '109', '131', '132A', '132B', '134'])
    expect(() => expandBlocks('621')).toThrow()
  })

  it('keeps every rake at or below 34 degrees', () => {
    for (const { rows, rise, curve, depth, level } of TIERS) expect((Math.atan((rise + (2 * rows - 3) * curve) / depth) * 180) / Math.PI, String(level)).toBeLessThanOrEqual(34)
  })
})

describe.each(venues)('$name', ({ show, venue }) => {
  const { zones, zoneById, seatsOf, seatEye } = venue

  it('has unique zones, uses every category and holds a believable crowd', () => {
    expect(zoneById.size).toBe(zones.length)
    expect(new Set(zones.filter((z) => z.sellable).map((z) => z.category.id))).toEqual(new Set(show.categories.map((c) => c.id)))
    const total = zones.reduce((n, z) => n + seatsOf(z).length, 0)
    expect(total).toBeGreaterThan(40_000)
    expect(total).toBeLessThan(63_000)
    expect(zoneById.get(show.first) ?? zones.find((z) => z.label === show.first)).toBeTruthy()
  })

  it('offers free places in every zone on sale, and never more than the seat model can draw', () => {
    for (const z of zones.filter((q) => q.sellable)) {
      const free = seatsOf(z).filter((s) => !s.sold).length
      expect(free, z.id).toBeGreaterThan(3)
      expect(seatsOf(z).length, z.id).toBeLessThanOrEqual(1500)
    }
  })

  it('gives every seat its own row and number', () => {
    for (const z of zones) expect(new Set(seatsOf(z).map((s) => `${s.row}/${s.number}`)).size, z.id).toBe(seatsOf(z).length)
    for (const label of new Set(zones.map((z) => z.label))) {
      const parts = zones.filter((z) => z.label === label && z.kind === 'tier')
      const rows = parts.flatMap((z) => [...new Set(seatsOf(z).map((s) => s.row))])
      expect(new Set(rows).size, label).toBe(rows.length)
    }
  })

  it('keeps every eye inside the dome with headroom', () => {
    for (const z of zones) for (const s of seatsOf(z)) {
      const e = seatEye(s)
      if (domeHeightAt(e.x, e.z) - e.y <= 1) throw new Error(`${z.id} ${s.row}`)
    }
  })

  it('keeps people off the stage, runways, towers and desks', () => {
    for (const z of zones.filter((q) => q.kind === 'floor')) for (const s of seatsOf(z)) if (venue.blocked(s.x, s.z, 0.3)) throw new Error(`${z.id} ${s.row}/${s.number}`)
    // Obstacles stand in the aisles of a seated floor: they must not eat into its blocks.
    for (const z of zones.filter((q) => q.kind === 'floor' && !q.standing)) {
      const { x0, x1, z0, z1 } = z.rect!, full = Math.round((x1 - x0) * (z1 - z0) / (0.98 * 0.57))
      expect(seatsOf(z).length / full, z.id).toBeGreaterThan(0.65)
    }
  })

  it('does not lay two floor blocks over each other', () => {
    const floor = zones.filter((z) => z.kind === 'floor')
    for (const a of floor) for (const b of floor) {
      if (a.index >= b.index) continue
      const p = a.rect!, q = b.rect!
      const over = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0) > 0.01 && Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0) > 0.01
      expect(over, `${a.id} and ${b.id}`).toBe(false)
    }
  })

  it('is mirrored left to right, as on the plan', () => {
    const mirror = (label: string) => { const b = BLOCKS.find((q) => q.label === label)!; return BLOCKS.find((q) => q.tier === b.tier && q.slot === 51 - b.slot)!.label }
    const price = (label: string) => zones.filter((z) => z.label === label).map((z) => z.category.id).join()
    for (const { label } of BLOCKS) expect(price(label), label).toBe(price(mirror(label)))
  })

  it('names its sources when it is a real concert', () => { if (show.real) expect(show.sources.length).toBeGreaterThan(0) })
})

/** Read off the published plans a second time, block by block, independently of the tables in shows.ts. Front price, then back price. */
const PLAN: Record<string, Record<string, string>> = {
  'taylor-swift': {
    101: 'CAT3', 103: 'VIP4 CAT3', 104: 'VIP4 CAT3', 105: 'CAT3', '107A': 'CAT2', '107B': 'CAT2', 111: 'CAT2', 112: 'CAT1', 113: 'VIP2 CAT1', 116: 'VIP2 CAT1', 117: 'CAT1', '119A': 'CAT9', 120: 'CAT9', 121: '', 130: '', 131: 'CAT9', '132B': 'CAT9', 134: 'CAT1', 138: 'VIP2 CAT1', 139: 'CAT1', 140: 'CAT2', '144A': 'CAT2', 147: 'VIP4 CAT3',
    405: 'VIP5 CAT4', 410: 'VIP5 CAT4', 411: 'CAT3', 412: 'VIP4 CAT3', 415: 'VIP4 CAT3', 416: 'CAT3', 417: 'CAT3', 418: 'CAT7', 419: 'CAT9', 421: 'CAT9', 422: '', 429: '', 430: 'CAT9', 433: 'CAT7', 434: 'CAT3', 440: 'CAT3', 441: 'VIP5 CAT4',
    606: 'CAT6', 610: 'CAT6', 611: 'VIP6 CAT5', 615: 'VIP6 CAT5', 616: 'CAT5', 617: 'CAT5', 618: 'CAT8', 619: 'CAT9', 620: 'CAT9', 631: 'CAT9', 633: 'CAT8', 634: 'CAT5', 636: 'VIP6 CAT5', 641: 'CAT6',
    PA1: 'CAT10 CAT1', PB1: 'CAT1', PB2: 'VIP1 CAT1', PC3: 'VIP1 CAT1', PD4: 'CAT1', PE1: 'CAT12', PE2: 'VIP1', PF1A: 'CAT1', PF4: 'VIP1 CAT1', PG1: 'CAT11', PG2: 'CAT2', PG4: 'VIP3 CAT2', PG7: 'CAT11', PH3: 'CAT2',
  },
  coldplay: {
    101: 'CAT4', 102: 'CAT3 CAT4', 103: 'CAT3 CAT4', 105: 'CAT4', '107B': 'CAT4', 109: 'CAT3', 110: 'CAT3', 111: 'CAT2', 112: 'CAT1 CAT2', 116: 'CAT1 CAT2', 117: '', 134: '', 135: 'CAT1 CAT2', 139: 'CAT1 CAT2', 140: 'CAT2', 141: 'CAT3', 150: 'CAT4',
    405: 'CAT6', 407: 'CAT6', 408: 'CAT5', 412: 'CAT5', 413: 'CAT4', 416: 'CAT4', 417: '', 434: '', 435: 'CAT4', 438: 'CAT4', 439: 'CAT5', 443: 'CAT5', 444: 'CAT6',
    606: 'CAT9', 607: 'CAT8', 608: 'CAT8', 609: 'CAT7', 616: 'CAT7', 617: '', 635: 'CAT7', 642: 'CAT7', 643: 'CAT8', 645: 'CAT9',
  },
  blackpink: {
    101: '', 102: 'CAT10', 104: 'CAT10', 105: 'CAT7', '107A': 'CAT7', 109: 'CAT6', 111: 'CAT6', 112: 'CAT5', 116: 'CAT5', 117: '', 135: 'CAT5', 139: 'CAT5', 140: 'CAT6', 146: 'CAT7', 147: 'CAT10', 150: '',
    405: 'CAT7', 409: 'CAT7', 410: 'CAT6', 416: 'CAT6', 417: '', 435: 'CAT6', 441: 'CAT6', 442: 'CAT7', 446: 'CAT7',
    606: 'CAT9', 609: 'CAT9', 610: 'CAT8', 615: 'CAT8', 616: '', 635: '', 636: 'CAT8', 641: 'CAT8', 642: 'CAT9',
    A1: 'CAT1 CAT2', A2: 'CAT1 CAT2', B1: 'CAT3', B2: 'CAT3', C: 'CAT4 CAT4',
  },
  'ed-sheeran': {
    101: 'CAT4 CAT5', 106: 'CAT4 CAT5', '107A': '', 109: '', 110: 'CAT2 CAT3', 113: 'CAT2 CAT3', 116: 'CAT2 CAT3', 117: '', '119A': '', 120: 'CAT4 CAT5', 125: 'CAT4 CAT5', 131: 'CAT4 CAT5', 134: '', 135: 'CAT2 CAT3', 141: 'CAT2 CAT3', 142: '', 145: 'CAT4 CAT5',
    405: 'CAT5', 425: 'CAT5', 446: 'CAT5', 606: 'CAT6 CAT7', 611: 'CAT6 CAT7', 612: 'CAT6', 614: 'CAT6', 615: 'CAT6 CAT7', 620: 'CAT6 CAT7', 636: 'CAT6 CAT7', 637: 'CAT6', 640: 'CAT6 CAT7',
    PB1: 'CAT2 CAT3', PE6: 'CAT2 CAT3', PB2: 'CAT2', PC2: 'CAT1 CAT2', PD5: 'CAT1 CAT2', PE5: 'CAT2', PA3: 'CAT1 CAT2', PF4: 'CAT1 CAT2',
  },
  bts: {
    101: 'CAT3', '107B': 'CAT3', 109: 'CAT1 CAT2', 111: 'CAT1 CAT2', 112: 'CAT1', 114: 'CAT1', 115: 'CAT1 CAT2', 117: 'CAT1 CAT2', '119A': 'CAT3', 125: 'CAT3', 134: 'CAT1 CAT2', 137: 'CAT1', 140: 'CAT1 CAT2', '144A': 'CAT3',
    405: 'CAT4', 407: 'CAT4', 408: 'CAT3', 418: 'CAT3', 419: 'CAT4', 432: 'CAT4', 433: 'CAT3', 443: 'CAT3', 444: 'CAT4', 606: 'CAT6', 607: 'CAT6', 608: 'CAT5', 618: 'CAT5', 619: 'CAT6', 632: 'CAT6', 633: 'CAT5',
    PA4: 'VIP', PA1: 'CAT1', PA11: 'CAT1', PD2: 'VIP', PD6: 'VIP CAT1', PD11: 'CAT1 CAT2', PB4: 'CAT1', PB13: 'CAT1 CAT2', PC7: 'CAT1', PC6: 'VIP',
  },
}
const PRICES: Record<string, string> = {
  'taylor-swift': 'VIP1 1228, VIP2 728, VIP3 628, VIP4 528, VIP5 428, VIP6 328, CAT1 348, CAT2 328, CAT3 288, CAT4 248, CAT5 168, CAT6 108, CAT7 248, CAT8 108, CAT9 88, CAT10 348, CAT11 328, CAT12 348',
  coldplay: 'GS 168, CAT1 298, CAT2 268, CAT3 238, CAT4 208, CAT5 168, CAT6 148, CAT7 128, CAT8 98, CAT9 68',
  blackpink: 'CAT1 398, CAT2 328, CAT3 248, CAT4 168, CAT5 328, CAT6 278, CAT7 228, CAT8 208, CAT9 168, CAT10 168',
  'ed-sheeran': 'CAT1 488, CAT2 348, CAT3 268, CAT4 218, CAT5 158, CAT6 108, CAT7 88',
  bts: 'VIP 388, CAT1 328, CAT2 288, CAT3 238, CAT4 208, CAT5 168, CAT6 148',
}

describe.each(Object.keys(PLAN))('published plan of %s', (id) => {
  const { zones, seatsOf } = venueOf(id)
  it.each(Object.entries(PLAN[id]))('%s is %s', (label, expected) => {
    const parts = zones.filter((z) => z.label === label)
    expect(parts.length).toBeGreaterThan(0)
    expect(parts.map((z) => z.category.id).join(' ')).toBe(expected)
    if (parts.length > 1 && parts[0].part === 'front') expect(Math.max(...seatsOf(parts[0]).map((s) => s.row))).toBeLessThan(Math.min(...seatsOf(parts[1]).map((s) => s.row)))
  })
  it('has the published prices', () => expect(showById.get(id)!.categories.map((c) => `${c.id} ${c.price}`).join(', ')).toBe(PRICES[id]))
})

describe('views', () => {
  const middle = (v: ReturnType<typeof createVenue>, id: string) => { const s = v.seatsOf(v.zoneById.get(id)!); return s[Math.floor(s.length / 2)] }
  it('puts blocks 101 and 150 head-on and 633 beside an end stage', () => {
    const v = venueOf('dai-sang')
    expect(v.viewAngle(middle(v, '101'))).toBeLessThan(6)
    expect(v.viewAngle(middle(v, '150'))).toBeLessThan(6)
    expect(v.viewAngle(middle(v, '633'))).toBeGreaterThan(60)
    expect(v.distanceToStage(middle(v, 'A2'))).toBeLessThan(v.distanceToStage(middle(v, '101')))
  })
  it('turns the audience towards a stage in the middle', () => {
    for (const id of ['ed-sheeran', 'bts']) {
      const v = venueOf(id)
      for (const z of v.zones.filter((q) => q.kind === 'floor')) expect(z.center.x * z.facing.x + z.center.z * z.facing.z, `${id} ${z.id}`).toBeLessThan(0)
      const [side, end] = id === 'bts' ? ['113', '101'] : ['113-front', '101-front']
      expect(v.distanceToStage(middle(v, side))).toBeLessThan(v.distanceToStage(middle(v, end)))
    }
  })
  it('finds points on turned runways', () => {
    const d = { shape: 'box' as const, x: 0, z: 0, w: 1, d: 10, turn: Math.PI / 4 }
    expect(insideDeck(d, 5, 5, 0)).toBe(true)
    expect(insideDeck(d, 5, -5, 0)).toBe(false)
  })
})
