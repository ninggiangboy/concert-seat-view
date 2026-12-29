import { create } from 'zustand'
import { seatsOf, zoneById, type Seat, type Zone } from './venue/venue'

export type Step = 'open' | 'map' | 'zone' | 'seat'
/** Steps where the show is running, so the picture never stands still. */
export const isLive = (step: Step) => step === 'open' || step === 'seat'

interface State {
  step: Step
  zone: Zone | null
  seatIndex: number | null
  hoverZone: Zone | null
  hoverSeat: number | null
  category: string | null
  confirmed: boolean
  ready: boolean
  /** True once the camera has arrived and the show has started. */
  seated: boolean
  /** True when the viewer has turned away from the stage. */
  lookingAway: boolean
  lost: boolean
  recenter: number
  openZone: (z: Zone) => void
  openSeat: (index: number) => void
  goTo: (step: Step) => void
  set: (patch: Partial<Pick<State, 'hoverZone' | 'hoverSeat' | 'category' | 'confirmed' | 'ready' | 'seated' | 'lookingAway' | 'lost'>>) => void
  faceStage: () => void
}

export const useStore = create<State>((set, get) => ({
  step: 'open', zone: null, seatIndex: null, hoverZone: null, hoverSeat: null, category: null,
  confirmed: false, ready: false, seated: false, lookingAway: false, lost: false, recenter: 0,
  openZone: (zone) => {
    if (!zone.sellable) return
    set({ step: 'zone', zone, seatIndex: null, hoverZone: null, hoverSeat: null, confirmed: false, seated: false, lookingAway: false })
  },
  openSeat: (seatIndex) => {
    const { zone } = get()
    if (!zone || !seatsOf(zone)[seatIndex] || seatsOf(zone)[seatIndex].sold) return
    set({ step: 'seat', seatIndex, hoverSeat: null, hoverZone: null, confirmed: false, seated: false, lookingAway: false })
  },
  goTo: (step) => {
    const s = get()
    if (step === 'map' || step === 'open') set({ step, zone: null, seatIndex: null, hoverSeat: null, hoverZone: null, confirmed: false, seated: false, lookingAway: false })
    // The last seat stays highlighted so the viewer can find it again.
    else if (step === 'zone' && s.zone) set({ step, hoverSeat: null, hoverZone: null, confirmed: false, seated: false, lookingAway: false })
    else if (step === 'seat' && s.seatIndex !== null) s.openSeat(s.seatIndex)
  },
  set: (patch) => set(patch),
  faceStage: () => set((s) => ({ recenter: s.recenter + 1 })),
}))

export const currentSeat = (s: Pick<State, 'zone' | 'seatIndex'>): Seat | null =>
  s.zone && s.seatIndex !== null ? seatsOf(s.zone)[s.seatIndex] : null

/** The address bar mirrors the current step, so browser back works and a seat can be linked. */
const toHash = (s: State) => {
  if (!s.zone) return '#'
  const seat = currentSeat(s)
  return s.step === 'seat' && seat ? `#${s.zone.id}/${seat.row}/${seat.number}` : `#${s.zone.id}`
}
export function syncWithAddressBar() {
  const read = () => {
    const [id, row, number] = decodeURIComponent(location.hash.slice(1)).split('/')
    const s = useStore.getState()
    if ((location.hash || '#') === toHash(s)) return
    const zone = zoneById.get(id)
    if (!zone?.sellable) return s.goTo('map')
    if (s.zone !== zone || s.step === 'map' || s.step === 'open' || !row) s.zone === zone && s.step === 'seat' ? s.goTo('zone') : s.openZone(zone)
    if (row) {
      const i = seatsOf(zone).findIndex((q) => q.row === +row && q.number === +number)
      if (i >= 0) useStore.getState().openSeat(i)
    }
  }
  read()
  addEventListener('popstate', read)
  return useStore.subscribe((s, prev) => {
    if (s.step === prev.step && s.zone === prev.zone && s.seatIndex === prev.seatIndex) return
    const next = toHash(s)
    if ((location.hash || '#') !== next) history.pushState(null, '', next === '#' ? location.pathname + location.search : next)
  })
}
