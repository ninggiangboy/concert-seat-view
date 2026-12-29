import { describe, expect, it } from 'vitest'
import { useStore } from './store'
import { ZONES, seatsOf } from './venue/venue'

const get = () => useStore.getState()

describe('journey', () => {
  it('opens every sellable zone and refuses the closed ones', () => {
    for (const z of ZONES) {
      get().goTo('map'); get().openZone(z)
      expect(get().step, z.id).toBe(z.sellable ? 'zone' : 'map')
    }
  })

  it('opens every free seat and refuses every sold one', () => {
    let free = 0
    for (const z of ZONES.filter((q) => q.sellable)) {
      seatsOf(z).forEach((s, i) => {
        get().openZone(z); get().openSeat(i)
        if ((get().step === 'seat' && get().seatIndex === i) === s.sold) throw new Error(`${z.id} seat ${i}`)
        if (!s.sold) free++
      })
    }
    expect(free).toBeGreaterThan(20_000)
  })

  it('goes back one step at a time and keeps the last seat', () => {
    const z = ZONES.find((q) => q.id === '147')!
    const i = seatsOf(z).findIndex((s) => !s.sold)
    get().openZone(z); get().openSeat(i); get().set({ confirmed: true })
    get().goTo('zone'); expect(get()).toMatchObject({ step: 'zone', zone: z, seatIndex: i, confirmed: false })
    get().goTo('map'); expect(get()).toMatchObject({ step: 'map', zone: null, seatIndex: null })
  })
})
