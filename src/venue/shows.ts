/**
 * The concerts. Block-to-price tables are copied from the published seat plan of each show; `sources` says where.
 * The plans are not drawn to scale, so floor positions, and the row at which a block changes price, are measured
 * off the drawings and then fitted to this model of the pitch.
 *
 * Floor positions are in metres: x to the right when facing the closed end, z towards the open end (West).
 */
export interface Category { id: string; name: string; price: number; color: string; note?: string }

/** Blocks, then their price. With a second price, `share` of the rows, counted from the front, belong to the first. */
export type StandRule = [blocks: string, category: string, back?: string, share?: number]

export interface FloorBlock {
  id: string
  /** x0, x1, z0, z1 */
  at: [number, number, number, number]
  category: string
  /** The part behind or outside the first `share` of the block costs something else. */
  split?: { category: string; side: 'back' | 'outer'; share: number }
  /** Direction the audience faces: W faces the open end, N the 13x blocks, S the 11x blocks. Default E, the closed end. */
  face?: 'E' | 'W' | 'N' | 'S'
  standing?: boolean
  /** Printed on the plan and in headings when the id is only internal. */
  label?: string
  part?: string
}

/** A low platform that people can stand on: runway, stage head or second stage. Sizes are halves. */
export interface Deck { shape: 'box' | 'round' | 'diamond'; x: number; z: number; w: number; d: number; turn?: number }

export interface StagePlan {
  /** At the closed end, or in the middle of the pitch. */
  place: 'end' | 'centre'
  halfWidth: number
  frontZ: number
  backZ: number
  /** Only for a stage in the middle. */
  radius: number
  sides: number
  decks: Deck[]
  screens: 'arc' | 'wide' | 'discs' | 'wings' | 'ring' | 'cube'
  towers: [number, number][]
  towerHeight: number
  desks: { x: number; z: number; w: number; d: number; screen?: boolean }[]
  /** Where the main performers stand, on a runway deck when `low`. */
  stars: { x: number; z: number; low?: boolean }[]
  dancers: number
  band: number
}

export interface Cue { image?: string; a: string; b: string; title?: boolean }

export interface Show {
  id: string
  /** Big name on the opening screen, then the line below it. */
  title: string
  tour: string
  date: string
  year: string
  /** Text on the stage screens. */
  screen: [string, string]
  real: boolean
  accent: string
  motif: 'none' | 'mosaic' | 'rings' | 'bars' | 'signs' | 'waves'
  cues: Cue[]
  categories: Category[]
  stands: StandRule[]
  floor: FloorBlock[]
  signs?: { text: string; x: number; z: number; size: number }[]
  stage: StagePlan
  /** Block shown on the chart before the visitor points at one. */
  first: string
  sources: { title: string; url: string }[]
  note?: string
}

/** The same block on both sides of the centre line, given by its distance from it. Left is North. */
const pair = (left: string, right: string, [inner, outer, z0, z1]: [number, number, number, number], rest: Omit<FloorBlock, 'id' | 'at'>): FloorBlock[] => [
  { id: left, at: [-outer, -inner, z0, z1], ...rest }, { id: right, at: [inner, outer, z0, z1], ...rest },
]

const runway = (halfWidth: number, from: number, to: number): Deck => ({ shape: 'box', x: 0, z: (from + to) / 2, w: halfWidth, d: (to - from) / 2 })
const END = { place: 'end' as const, halfWidth: 29, frontZ: -46, backZ: -70, radius: 0, sides: 0, towerHeight: 15 }

const daiSang: Show = {
  id: 'dai-sang', title: 'Dải Sáng', tour: 'An Miên', date: '14 August 2027', year: '2027', screen: ['DẢI SÁNG', 'AN MIÊN'], real: false,
  accent: '#ffd9a0', motif: 'none',
  cues: [
    { image: 'beams-crowd', a: '#ffc58a', b: '#ff4a52', title: true }, { image: 'blue-smoke', a: '#58b4ff', b: '#6a55ff' },
    { image: 'red-guitar', a: '#ff3a44', b: '#ff8d45' }, { image: 'frontman', a: '#46e0d0', b: '#2f6dff' },
    { image: 'hands', a: '#ff6fae', b: '#ffc27a', title: true }, { image: 'spot-guitar', a: '#ffe2b8', b: '#7f8cff' },
  ],
  // From the colour of the stage light out to the colour of the night.
  categories: [
    { id: 'front', name: 'Floor, by the stage', price: 488, color: '#ffeec4' }, { id: 'rear', name: 'Floor, further back', price: 388, color: '#ffb547' },
    { id: 'lower', name: 'Level 1', price: 328, color: '#ff6547' }, { id: 'middle', name: 'Level 4', price: 248, color: '#ff4a98' },
    { id: 'upper', name: 'Level 6', price: 168, color: '#a274ff' }, { id: 'side', name: 'Side view', price: 108, color: '#4fa6ee' },
  ],
  stands: [
    ['101-117 134-150', 'lower'], ['405-417 434-446', 'middle'], ['606-617 634-645', 'upper'], ['418 419 432 433 618 619 632 633', 'side'],
  ],
  floor: [
    ...pair('A1', 'A4', [20, 37, -41, -20], { category: 'front' }), ...pair('A2', 'A3', [4, 18.5, -41, -20], { category: 'front' }),
    ...pair('B1', 'B4', [27, 44, -17, 8], { category: 'rear' }), ...pair('B2', 'B3', [9, 25.5, -17, 8], { category: 'rear' }),
    ...pair('C1', 'C4', [20.5, 39, 11.5, 35], { category: 'rear' }), ...pair('C2', 'C3', [0.9, 19, 11.5, 35], { category: 'rear' }),
    ...pair('D1', 'D2', [7.5, 30, 38.5, 54.5], { category: 'rear' }),
  ],
  stage: {
    ...END, screens: 'arc', decks: [runway(2.6, -46, -4), { shape: 'round', x: 0, z: -4, w: 7, d: 7 }],
    towers: [[-23, 9.75], [23, 9.75], [-19, 36.75], [19, 36.75]], desks: [{ x: 0, z: 46, w: 5.5, d: 3 }],
    stars: [{ x: 0, z: -4, low: true }], dancers: 8, band: 4,
  },
  first: '101', sources: [],
}

const eras: Show = {
  id: 'taylor-swift', title: 'Taylor Swift', tour: 'The Eras Tour', date: '2–4 and 7–9 March 2024', year: '2024', screen: ['THE ERAS TOUR', 'TAYLOR SWIFT'], real: true,
  accent: '#ffc7e6', motif: 'mosaic',
  cues: [{ a: '#ffb3dd', b: '#a35bff', title: true }, { image: 'beams-crowd', a: '#ffd07a', b: '#ff5f9e' }, { a: '#7fd4ff', b: '#ff7ac8' }, { image: 'hands', a: '#ff4d6a', b: '#b04bff', title: true }, { a: '#9dffd0', b: '#4a7bff' }],
  categories: [
    { id: 'VIP1', name: 'VIP 1', price: 1228, color: '#ff35d0' }, { id: 'VIP2', name: 'VIP 2', price: 728, color: '#1fe8c8' },
    { id: 'VIP3', name: 'VIP 3', price: 628, color: '#c9c24e' }, { id: 'VIP4', name: 'VIP 4', price: 528, color: '#3dff6a' },
    { id: 'VIP5', name: 'VIP 5', price: 428, color: '#4a63ff' }, { id: 'VIP6', name: 'VIP 6', price: 328, color: '#a53bff' },
    { id: 'CAT1', name: 'CAT 1', price: 348, color: '#ffe14a' }, { id: 'CAT2', name: 'CAT 2', price: 328, color: '#3fb0ff' },
    { id: 'CAT3', name: 'CAT 3', price: 288, color: '#ff5650' }, { id: 'CAT4', name: 'CAT 4', price: 248, color: '#62c84e' },
    { id: 'CAT5', name: 'CAT 5', price: 168, color: '#ff9a2e' }, { id: 'CAT6', name: 'CAT 6', price: 108, color: '#a894ff' },
    { id: 'CAT7', name: 'CAT 7', price: 248, color: '#8fae92', note: 'side view' }, { id: 'CAT8', name: 'CAT 8', price: 108, color: '#28cfe0', note: 'side view' },
    { id: 'CAT9', name: 'CAT 9', price: 88, color: '#f59ae0', note: 'restricted view' }, { id: 'CAT10', name: 'CAT 10', price: 348, color: '#c27a45', note: 'side view' },
    { id: 'CAT11', name: 'CAT 11', price: 328, color: '#f0937c', note: 'restricted view' }, { id: 'CAT12', name: 'CAT 12', price: 348, color: '#7f9be0', note: 'restricted view' },
  ],
  stands: [
    ['112 117 134 139', 'CAT1'], ['113-116 135-138', 'VIP2', 'CAT1', 0.5], ['107A-111 140-144B', 'CAT2'],
    ['101 102 105 106 145 146 149 150', 'CAT3'], ['103 104 147 148', 'VIP4', 'CAT3', 0.45], ['119A-120 131-132B', 'CAT9'],
    ['405-410 441-446', 'VIP5', 'CAT4', 0.4], ['411 416 417 434 435 440', 'CAT3'], ['412-415 436-439', 'VIP4', 'CAT3', 0.7],
    ['418 433', 'CAT7'], ['419-421 430-432', 'CAT9'],
    ['606-610 641-645', 'CAT6'], ['611-615 636-640', 'VIP6', 'CAT5', 0.3], ['616 617 634 635', 'CAT5'], ['618 633', 'CAT8'], ['619 620 631 632', 'CAT9'],
  ],
  floor: [
    ...pair('PA1', 'PA4', [31, 39, -43, -36], { category: 'CAT10', split: { category: 'CAT1', side: 'back', share: 0.5 } }),
    ...pair('PB1', 'PB4', [23, 39, -34, -26.5], { category: 'CAT1' }),
    ...pair('PB2', 'PB3', [4, 21.5, -41, -26.5], { category: 'VIP1', split: { category: 'CAT1', side: 'outer', share: 0.76 } }),
    ...pair('PC1', 'PC4', [23, 41, -25, -14.2], { category: 'CAT1' }),
    ...pair('PC2', 'PC3', [9.2, 21.5, -25, -14.2], { category: 'VIP1', split: { category: 'CAT1', side: 'outer', share: 0.72 } }),
    ...pair('PD1', 'PD4', [23, 42, -12.7, -2.2], { category: 'CAT1' }),
    ...pair('PD2', 'PD3', [8, 21.5, -12.7, -2.2], { category: 'VIP1', split: { category: 'CAT1', side: 'outer', share: 0.76 } }),
    ...pair('PE1', 'PE4', [27, 42, -0.5, 8.4], { category: 'CAT12' }), ...pair('PE2', 'PE3', [4, 17, -0.5, 8.4], { category: 'VIP1' }),
    ...pair('PF1', 'PF7', [29, 42.5, 10.5, 18.8], { category: 'CAT1' }), ...pair('PF1A', 'PF7A', [29, 42.5, 20, 28.3], { category: 'CAT1' }),
    ...pair('PF2', 'PF6', [20.4, 27.6, 14.5, 22.4], { category: 'VIP1', split: { category: 'CAT1', side: 'back', share: 0.5 } }),
    ...pair('PF3', 'PF5', [7, 19, 14.5, 28.3], { category: 'VIP1', split: { category: 'CAT1', side: 'back', share: 0.58 } }),
    { id: 'PF4', at: [-6, 6, 14.5, 28.3], category: 'VIP1', split: { category: 'CAT1', side: 'back', share: 0.58 } },
    ...pair('PG1', 'PG7', [30.2, 41, 30, 43], { category: 'CAT11' }), ...pair('PG2', 'PG6', [18.2, 29, 30, 43], { category: 'CAT2' }),
    ...pair('PG3', 'PG5', [6.2, 17, 30, 43], { category: 'VIP3', split: { category: 'CAT2', side: 'back', share: 0.6 } }),
    { id: 'PG4', at: [-5, 5, 30, 43], category: 'VIP3', split: { category: 'CAT2', side: 'back', share: 0.6 } },
    ...pair('PH2', 'PH6', [19.2, 30, 45, 55], { category: 'CAT2' }), ...pair('PH3', 'PH5', [6.2, 17.8, 45, 55], { category: 'CAT2' }),
  ],
  stage: {
    ...END, screens: 'wide',
    decks: [runway(2.4, -46, 10), { shape: 'diamond', x: 0, z: -16, w: 8.4, d: 8.4 }, { shape: 'box', x: 0, z: 11, w: 9, d: 1.9 }],
    towers: [[-22, 4.4], [22, 4.4], [-23.5, 25.8], [23.5, 25.8]], desks: [{ x: 0, z: 50, w: 4.2, d: 3 }],
    stars: [{ x: 0, z: -16, low: true }], dancers: 8, band: 4,
  },
  first: '112', sources: [{ title: 'The Eras Tour seat map, published by MustShareNews', url: 'https://mustsharenews.com/national-stadium-best-seats/' }],
}

/** General standing is one open area. It is cut into eight parts here so that a spot can be picked. */
const pen = (id: string, at: FloorBlock['at'], part: string): FloorBlock => ({ id, at, category: 'GS', standing: true, label: 'Standing', part })
const coldplay: Show = {
  id: 'coldplay', title: 'Coldplay', tour: 'Music of the Spheres', date: '23–24, 26–27 and 30–31 January 2024', year: '2024', screen: ['COLDPLAY', 'MUSIC OF THE SPHERES'], real: true,
  accent: '#b9e6ff', motif: 'rings',
  cues: [{ a: '#ffd166', b: '#ff3f8e', title: true }, { a: '#5ad1ff', b: '#7b4bff' }, { image: 'beams-crowd', a: '#ffe066', b: '#ff8a3c' }, { a: '#6cf5a8', b: '#2f7bff', title: true }, { image: 'hands', a: '#ff6b6b', b: '#ffd166' }],
  categories: [
    { id: 'GS', name: 'General standing', price: 168, color: '#1fe8c8' }, { id: 'CAT1', name: 'CAT 1', price: 298, color: '#ffe14a' }, { id: 'CAT2', name: 'CAT 2', price: 268, color: '#3fa4ff' },
    { id: 'CAT3', name: 'CAT 3', price: 238, color: '#ff5650' }, { id: 'CAT4', name: 'CAT 4', price: 208, color: '#62c84e' }, { id: 'CAT5', name: 'CAT 5', price: 168, color: '#ff9a2e' },
    { id: 'CAT6', name: 'CAT 6', price: 148, color: '#a07cff' }, { id: 'CAT7', name: 'CAT 7', price: 128, color: '#9ad6f2' }, { id: 'CAT8', name: 'CAT 8', price: 98, color: '#f59ae0' },
    { id: 'CAT9', name: 'CAT 9', price: 68, color: '#c9c24e' },
  ],
  stands: [
    ['112-116 135-139', 'CAT1', 'CAT2', 0.5], ['111 140', 'CAT2'], ['109 110 141 142', 'CAT3'], ['101 105-107B 144A-146 150', 'CAT4'], ['102-104 147-149', 'CAT3', 'CAT4', 0.35],
    ['413-416 435-438', 'CAT4'], ['408-412 439-443', 'CAT5'], ['405-407 444-446', 'CAT6'],
    ['609-616 635-642', 'CAT7'], ['607 608 643 644', 'CAT8'], ['606 645', 'CAT9'],
  ],
  floor: [
    pen('GS1', [-47, -0.5, -43, -18], 'left, by the stage'), pen('GS2', [0.5, 47, -43, -18], 'right, by the stage'),
    pen('GS3', [-52, -0.5, -17, 7.5], 'left, upper middle'), pen('GS4', [0.5, 52, -17, 7.5], 'right, upper middle'),
    pen('GS5', [-52, -0.5, 8.5, 33], 'left, lower middle'), pen('GS6', [0.5, 52, 8.5, 33], 'right, lower middle'),
    pen('GS7', [-46, -0.5, 34, 64], 'left, at the back'), pen('GS8', [0.5, 46, 34, 64], 'right, at the back'),
  ],
  signs: [{ text: 'GENERAL STANDING', x: 0, z: 6, size: 44 }],
  stage: {
    ...END, screens: 'discs', decks: [runway(1.8, -46, -16), { shape: 'round', x: 0, z: -16, w: 4.6, d: 4.6 }, { shape: 'round', x: 0, z: 31, w: 3.6, d: 3.6 }],
    towers: [[-17, 17], [17, 17]], desks: [{ x: -28, z: -4, w: 4, d: 3 }, { x: 28, z: -4, w: 4, d: 3 }],
    stars: [{ x: 0, z: -16, low: true }, { x: -9, z: -51 }, { x: 9, z: -51 }], dancers: 0, band: 1,
  },
  first: '112', sources: [{ title: 'Music of the Spheres seat map, published by MustShareNews', url: 'https://mustsharenews.com/national-stadium-best-seats/' }],
  note: 'The official plan has one shared standing area. It is split into eight parts here so you can pick a spot.',
}

const blackpink: Show = {
  id: 'blackpink', title: 'Blackpink', tour: 'Born Pink', date: '13–14 May 2023', year: '2023', screen: ['BORN PINK', 'BLACKPINK'], real: true,
  accent: '#ffb6cf', motif: 'bars',
  cues: [{ a: '#ff9cc2', b: '#ff1f6b', title: true }, { image: 'blue-smoke', a: '#ff7fb0', b: '#8a3bff' }, { a: '#ffffff', b: '#ff2f7d' }, { image: 'beams-crowd', a: '#ffb0a0', b: '#ff2a4d', title: true }],
  categories: [
    { id: 'CAT1', name: 'CAT 1 VIP', price: 398, color: '#ff35d0', note: 'enters Pen A first' }, { id: 'CAT2', name: 'CAT 2 standing', price: 328, color: '#1fe8c8' }, { id: 'CAT3', name: 'CAT 3 standing', price: 248, color: '#ffe14a' },
    { id: 'CAT4', name: 'CAT 4 standing', price: 168, color: '#3fa4ff' }, { id: 'CAT5', name: 'CAT 5', price: 328, color: '#ff5650' }, { id: 'CAT6', name: 'CAT 6', price: 278, color: '#62c84e' },
    { id: 'CAT7', name: 'CAT 7', price: 228, color: '#ff9a2e' }, { id: 'CAT8', name: 'CAT 8', price: 208, color: '#9ad6f2' }, { id: 'CAT9', name: 'CAT 9', price: 168, color: '#a07cff' },
    { id: 'CAT10', name: 'CAT 10', price: 168, color: '#f59ae0', note: 'restricted view' },
  ],
  stands: [
    ['112-116 135-139', 'CAT5'], ['109-111 140-142', 'CAT6'], ['105-107B 144A-146', 'CAT7'], ['102-104 147-149', 'CAT10'],
    ['410-416 435-441', 'CAT6'], ['405-409 442-446', 'CAT7'], ['610-615 636-641', 'CAT8'], ['606-609 642-645', 'CAT9'],
  ],
  floor: [
    ...pair('A1', 'A2', [8.5, 40, -43, -13], { category: 'CAT1', standing: true, split: { category: 'CAT2', side: 'back', share: 0.27 } }),
    ...pair('B1', 'B2', [7.5, 48, -8.5, 21.5], { category: 'CAT3', standing: true }),
    { id: 'C1', at: [-42, -0.5, 26, 64], category: 'CAT4', standing: true, label: 'C', part: 'left' }, { id: 'C2', at: [0.5, 42, 26, 64], category: 'CAT4', standing: true, label: 'C', part: 'right' },
  ],
  stage: {
    ...END, halfWidth: 27, screens: 'wings', decks: [runway(2.2, -46, -24), { shape: 'box', x: 0, z: -23.5, w: 6.4, d: 1.9 }],
    towers: [[-24, -10.7], [24, -10.7], [-15, 23.7], [15, 23.7]], desks: [{ x: 0, z: -2, w: 5, d: 3.2, screen: true }],
    stars: [{ x: -4.5, z: -23.5, low: true }, { x: -1.5, z: -23.5, low: true }, { x: 1.5, z: -23.5, low: true }, { x: 4.5, z: -23.5, low: true }], dancers: 8, band: 4,
  },
  first: '113', sources: [{ title: 'Born Pink seat map, published by MustShareNews', url: 'https://mustsharenews.com/national-stadium-best-seats/' }],
  note: 'CAT 1 tickets enter Pen A first. They have no separate area inside the pen.',
}

const CENTRE = { place: 'centre' as const, frontZ: 0, backZ: 0 }
const both = (west: string, east: string, [x0, x1, near, far]: [number, number, number, number], rest: Omit<FloorBlock, 'id' | 'at' | 'face'>): FloorBlock[] => [
  { id: west, at: [x0, x1, near, far], ...rest }, { id: east, at: [x0, x1, -far, -near], face: 'W', ...rest },
]
const edSheeran: Show = {
  id: 'ed-sheeran', title: 'Ed Sheeran', tour: '+–=÷× Tour', date: '16 February 2024', year: '2024', screen: ['+–=÷× TOUR', 'ED SHEERAN'], real: true,
  accent: '#ffcf9a', motif: 'signs',
  cues: [{ a: '#ffb057', b: '#ff4b3a', title: true }, { a: '#63d2ff', b: '#4a5dff' }, { image: 'hands', a: '#ffdf8a', b: '#ff7a59' }, { a: '#8df07a', b: '#19b5a5', title: true }, { a: '#ff7ad1', b: '#8a5bff' }],
  categories: [
    { id: 'CAT1', name: 'CAT 1', price: 488, color: '#1fe8c8' }, { id: 'CAT2', name: 'CAT 2', price: 348, color: '#ff35d0' }, { id: 'CAT3', name: 'CAT 3', price: 268, color: '#ffe14a' },
    { id: 'CAT4', name: 'CAT 4', price: 218, color: '#3fa4ff' }, { id: 'CAT5', name: 'CAT 5', price: 158, color: '#ff5650' }, { id: 'CAT6', name: 'CAT 6', price: 108, color: '#62c84e' }, { id: 'CAT7', name: 'CAT 7', price: 88, color: '#ff9a2e' },
  ],
  stands: [
    ['101-106 120-131 145-150', 'CAT4', 'CAT5', 0.8], ['110-116 135-141', 'CAT2', 'CAT3', 0.5], ['405-446', 'CAT5'],
    ['612-614 637-639', 'CAT6'], ['606-611 615-620 631-636 640-645', 'CAT6', 'CAT7', 0.72],
  ],
  floor: [
    ...([['PB', -25, -13], ['PC', -12.2, -0.4], ['PD', 0.4, 12.2], ['PE', 13, 25]] as const).flatMap(([row, x0, x1]) => {
      const inner = row === 'PC' || row === 'PD'
      return [
        ...both(`${row}1`, `${row}6`, [x0, x1, 35, 56], { category: 'CAT2', split: { category: 'CAT3', side: 'back', share: 0.2 } }),
        ...both(`${row}2`, `${row}5`, [x0, x1, inner ? 14 : 24, 33], inner ? { category: 'CAT1', split: { category: 'CAT2', side: 'back', share: 0.5 } } : { category: 'CAT2' }),
      ]
    }),
    { id: 'PA3', at: [-38, -14, 1.6, 11.5], face: 'S', category: 'CAT1', split: { category: 'CAT2', side: 'back', share: 0.54 } }, { id: 'PA4', at: [-38, -14, -11.5, -1.6], face: 'S', category: 'CAT1', split: { category: 'CAT2', side: 'back', share: 0.54 } },
    { id: 'PF3', at: [14, 38, 1.6, 11.5], face: 'N', category: 'CAT1', split: { category: 'CAT2', side: 'back', share: 0.45 } }, { id: 'PF4', at: [14, 38, -11.5, -1.6], face: 'N', category: 'CAT1', split: { category: 'CAT2', side: 'back', share: 0.45 } },
  ],
  stage: {
    ...CENTRE, halfWidth: 8, radius: 8, sides: 64, screens: 'ring', decks: [],
    towers: [[-19.5, 18.5], [19.5, 18.5], [-19.5, -18.5], [19.5, -18.5]], towerHeight: 27, desks: [],
    stars: [{ x: 0, z: 0 }], dancers: 0, band: 0,
  },
  first: '138', sources: [{ title: '+–=÷× Tour seat map, published by MustShareNews', url: 'https://mustsharenews.com/ed-sheeran-concert/' }],
}

/** Floor blocks as listed in the reference, along the pitch and across it, scaled to this bowl. */
const btsBlock = (id: string, category: string, [x0, x1, y0, y1]: [number, number, number, number], split?: FloorBlock['split']): FloorBlock => {
  const along = 0.766, across = 1.256
  return { id, category, split, face: ({ A: 'S', C: 'N', D: 'E', B: 'W' } as const)[id[1] as 'A'], at: [y0 * across, y1 * across, -x1 * along, -x0 * along] }
}
const VIP_BACK = { category: 'CAT1', side: 'back' as const, share: 0.73 }, CAT_BACK = { category: 'CAT2', side: 'back' as const, share: 0.58 }
const bts: Show = {
  id: 'bts', title: 'BTS', tour: 'Arirang', date: '17, 19, 20 and 22 December 2026', year: '2026', screen: ['ARIRANG', 'BTS'], real: true,
  accent: '#d9c6ff', motif: 'waves',
  cues: [{ a: '#c9a6ff', b: '#ff3d5a', title: true }, { a: '#8fb8ff', b: '#7a3cff' }, { image: 'blue-smoke', a: '#ff8f7a', b: '#c02bff' }, { a: '#ffe0a8', b: '#ff3f6c', title: true }, { image: 'hands', a: '#b7a0ff', b: '#4b7bff' }],
  categories: [
    { id: 'VIP', name: 'VIP', price: 388, color: '#ff35d0' }, { id: 'CAT1', name: 'CAT 1', price: 328, color: '#ffe14a' }, { id: 'CAT2', name: 'CAT 2', price: 288, color: '#3fa4ff' },
    { id: 'CAT3', name: 'CAT 3', price: 238, color: '#ff5650' }, { id: 'CAT4', name: 'CAT 4', price: 208, color: '#62c84e' }, { id: 'CAT5', name: 'CAT 5', price: 168, color: '#ff9a2e' }, { id: 'CAT6', name: 'CAT 6', price: 148, color: '#a07cff' },
  ],
  stands: [
    ['112-114 137-139', 'CAT1'], ['109-111 115-117 134-136 140-142', 'CAT1', 'CAT2', 0.5], ['101-107B 119A-132B 144A-150', 'CAT3'],
    ['408-418 433-443', 'CAT3'], ['405-407 419-432 444-446', 'CAT4'], ['608-618 633-643', 'CAT5'], ['606 607 619 620 631 632 644 645', 'CAT6'],
  ],
  floor: [
    btsBlock('PA14', 'CAT1', [-48.09, -36.54, -34.86, -25.83]), btsBlock('PA13', 'CAT1', [-34.02, -22.47, -36.12, -25.83]), btsBlock('PA12', 'CAT1', [-19.95, -8.4, -36.75, -25.83]),
    btsBlock('PA11', 'CAT1', [-5.88, 5.67, -35.28, -25.83]), btsBlock('PA10', 'CAT1', [8.19, 19.74, -36.75, -25.83]), btsBlock('PA9', 'CAT1', [22.26, 34.02, -36.12, -25.83]), btsBlock('PA8', 'CAT1', [36.54, 48.09, -34.86, -25.83]),
    btsBlock('PC8', 'CAT1', [-48.09, -36.54, 26.25, 35.49]), btsBlock('PC9', 'CAT1', [-34.02, -22.47, 26.25, 36.54]), btsBlock('PC10', 'CAT1', [-19.95, -8.4, 26.25, 37.38]),
    btsBlock('PC11', 'CAT1', [-5.88, 5.67, 26.25, 35.91]), btsBlock('PC12', 'CAT1', [8.19, 19.74, 26.25, 37.38]), btsBlock('PC13', 'CAT1', [22.26, 34.02, 26.25, 36.54]), btsBlock('PC14', 'CAT1', [36.54, 48.09, 26.25, 35.49]),
    btsBlock('PA7', 'CAT1', [-42.63, -36.54, -24.78, -21]), btsBlock('PA6', 'VIP', [-33.81, -22.47, -24.99, -18.27]), btsBlock('PA5', 'VIP', [-19.95, -8.4, -24.99, -14.7]), btsBlock('PA4', 'VIP', [-5.67, 5.67, -24.99, -14.7]),
    btsBlock('PA3', 'VIP', [8.19, 19.74, -24.99, -14.7]), btsBlock('PA2', 'VIP', [22.47, 34.02, -24.99, -18.27]), btsBlock('PA1', 'CAT1', [36.54, 42.84, -24.78, -21]),
    btsBlock('PC1', 'CAT1', [-42.63, -36.54, 21.63, 25.41]), btsBlock('PC2', 'VIP', [-33.81, -22.47, 18.69, 25.2]), btsBlock('PC3', 'VIP', [-19.95, -8.4, 14.91, 25.2]), btsBlock('PC4', 'VIP', [-5.67, 5.67, 14.91, 25.2]),
    btsBlock('PC5', 'VIP', [8.19, 19.74, 14.91, 25.2]), btsBlock('PC6', 'VIP', [22.47, 34.02, 18.69, 25.2]), btsBlock('PC7', 'CAT1', [36.54, 42.84, 21.63, 25.2]),
    ...[-21.63, -12.81, -3.78, 5.04, 13.86].flatMap((y, i) => [btsBlock(`PD${9 + i}`, 'CAT1', [-73.6, -59.01, y, y + 8.19], CAT_BACK), btsBlock(`PB${13 - i}`, 'CAT1', [59.01, 73.6, y, y + 8.19], CAT_BACK)]),
    btsBlock('PD4', 'CAT1', [-55.02, -42.95, -21.63, -13.44]), btsBlock('PD8', 'CAT1', [-55.02, -42.95, 13.86, 22.05]), btsBlock('PB8', 'CAT1', [42.95, 55.02, -21.63, -13.44]), btsBlock('PB4', 'CAT1', [42.95, 55.02, 13.86, 22.05]),
    ...[-12.81, -3.78, 5.04].flatMap((y, i) => [btsBlock(`PD${5 + i}`, 'VIP', [-55.02, -40.32, y, y + 8.19], VIP_BACK), btsBlock(`PB${7 - i}`, 'VIP', [40.32, 55.02, y, y + 8.19], VIP_BACK)]),
    btsBlock('PD1', 'VIP', [-36.33, -30.24, -9.24, -4.62]), btsBlock('PD2', 'VIP', [-36.12, -21.63, -3.78, 4.2]), btsBlock('PD3', 'VIP', [-36.12, -30.24, 5.25, 9.66]),
    btsBlock('PB3', 'VIP', [30.24, 36.12, -9.24, -4.62]), btsBlock('PB2', 'VIP', [21.63, 36.12, -3.78, 4.2]), btsBlock('PB1', 'VIP', [30.24, 36.12, 5.25, 9.66]),
  ],
  stage: {
    ...CENTRE, halfWidth: 13, radius: 13, sides: 8, screens: 'cube',
    decks: ([[1, 1], [1, -1], [-1, 1], [-1, -1]] as const).flatMap(([sx, sz]): Deck[] => {
      const x = 31.9, z = 41, l = Math.hypot(x, z), turn = Math.atan2(sx * x, sz * z), from = 10
      return [
        { shape: 'box', x: (sx * x * (l + from)) / (2 * l), z: (sz * z * (l + from)) / (2 * l), w: 1.6, d: (l - from) / 2, turn },
        { shape: 'box', x: sx * x, z: sz * z, w: 2.3, d: 2.3, turn },
      ]
    }),
    towers: [], towerHeight: 0, desks: [{ x: -11.5, z: 64.5, w: 4, d: 2.6 }, { x: 11.5, z: 64.5, w: 4, d: 2.6 }, { x: -11.5, z: -64.5, w: 4, d: 2.6 }, { x: 11.5, z: -64.5, w: 4, d: 2.6 }],
    stars: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ x: Math.sin((i / 7) * Math.PI * 2) * 8.5, z: Math.cos((i / 7) * Math.PI * 2) * 8.5 })), dancers: 8, band: 0,
  },
  first: '138', sources: [
    { title: 'BTS Arirang Singapore 3D map, a fan transcription of the official plan', url: 'https://3d-bts-arirang-singapore.pages.dev/' },
  ],
  note: 'This one relies on a fan transcription, not yet compared with an image of the official plan.',
}

export const SHOWS: Show[] = [bts, eras, edSheeran, coldplay, blackpink, daiSang]
export const showById = new Map(SHOWS.map((s) => [s.id, s]))
