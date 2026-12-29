import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { MEDIA_CREDITS } from '../data/media-credits'
import { currentSeat, useStore } from '../store'
import { SHOWS, type Category } from '../venue/shows'
import { SHOW, STAGE, ZONES, distanceToStage, seatsOf, viewAngle, zoneById, type Seat, type Zone } from '../venue/venue'
import { Ticket } from './ticket'

const money = (n: number) => `S$${n.toLocaleString('en-SG')}`
const count = (n: number) => n.toLocaleString('en-SG')
const FREE = new Map(ZONES.map((z) => [z, z.sellable ? seatsOf(z).reduce((n, s) => n + (s.sold ? 0 : 1), 0) : 0]))
const freeCount = (z: Zone) => FREE.get(z)!
const CATEGORIES = SHOW.categories
const categoryById = new Map(CATEGORIES.map((c) => [c.id, c]))
const FREE_BY_PRICE = new Map(CATEGORIES.map((c) => [c.id, ZONES.reduce((n, z) => n + (z.category === c ? freeCount(z) : 0), 0)]))
const FREE_TOTAL = [...FREE_BY_PRICE.values()].reduce((a, b) => a + b, 0)
const PENS = ZONES.some((z) => z.standing)
/** The block shown for a price before the viewer points at one: the middle one of its kind. */
const sampleOf = (c: Category) => { const all = ZONES.filter((z) => z.category === c); return all[Math.floor(all.length / 2)] }
const FIRST = zoneById.get(SHOW.first) ?? ZONES.find((z) => z.label === SHOW.first)!
const kindOf = (z: Zone) => (z.kind === 'tier' ? 'Block' : z.standing && z.label.length < 3 ? 'Pen' : 'Floor')
const shortName = (z: Zone) => (z.label === 'Standing' ? z.label : `${kindOf(z)} ${z.label}`)
export const zoneName = (z: Zone) => shortName(z) + (z.part && `, ${z.part}`)
const placeOf = (z: Zone) => (z.standing ? 'spot' : 'seat')
export const seatName = (z: Zone, s: Seat) => (z.standing ? `Standing, ${Math.round(distanceToStage(s))} m from the stage` : `Row ${s.row}, seat ${s.number}`)
/** Address of another concert. Checks that need `?qa` keep it. */
const linkTo = (id: string) => { const q = new URLSearchParams(location.search); q.set('show', id); return `?${q}` }
const picture = (path: string) => `${import.meta.env.BASE_URL}views/${path}.webp`

/** The running show as seen from the middle of a block. The next picture fades in over the last one. */
function View({ zone, children }: { zone: Zone; children?: ReactNode }) {
  const [pair, setPair] = useState<{ front: Zone; back: Zone | null }>({ front: zone, back: null })
  if (pair.front !== zone) setPair({ front: zone, back: pair.front })
  const src = (z: Zone) => picture(`${SHOW.id}/${z.id}`)
  return (
    <span className="view">
      {pair.back && <img src={src(pair.back)} alt="" />}
      <img key={pair.front.id} className="next" src={src(pair.front)} alt={`The concert seen from ${zoneName(pair.front)}`} onLoad={(e) => { e.currentTarget.dataset.on = 'true' }} />
      {children && <span className="view-text">{children}</span>}
    </span>
  )
}

function Trail() {
  const { step, zone, seatIndex, goTo } = useStore(useShallow(({ step, zone, seatIndex, goTo }) => ({ step, zone, seatIndex, goTo })))
  const seat = currentSeat({ zone, seatIndex })
  return (
    <nav aria-label="Steps" className="trail">
      <ol>
        <li><button type="button" aria-current={step === 'map' ? 'step' : undefined} onClick={() => goTo('map')}>Seat map</button></li>
        {zone && <li><button type="button" aria-current={step === 'zone' ? 'step' : undefined} onClick={() => goTo('zone')}>{zoneName(zone)}</button></li>}
        {seat && step === 'seat' && <li><button type="button" aria-current="step">{zone!.standing ? 'Your spot' : `Row ${seat.row}, seat ${seat.number}`}</button></li>}
      </ol>
    </nav>
  )
}

const fetched = new Set([SHOW.id])
const fetchPicture = (id: string) => { if (!fetched.has(id)) { fetched.add(id); new Image().src = picture(`${id}/open`) } }

/** Every concert held in this stadium, as the picture of its own stage. */
function Lineup() {
  const strip = useRef<HTMLUListElement>(null)
  useEffect(() => { const el = strip.current?.querySelector<HTMLElement>('[aria-current]'); if (el) strip.current!.scrollLeft = el.offsetLeft - 20 }, [])
  return (
    <nav aria-label="Concerts at this stadium">
      <ul className="lineup" ref={strip}>
        {SHOWS.map((s) => (
          <li key={s.id}>
            <a
              href={linkTo(s.id)} aria-current={s === SHOW ? 'page' : undefined} style={{ '--tint': s.accent } as CSSProperties}
              // The large picture is fetched as soon as someone shows interest.
              onPointerEnter={() => fetchPicture(s.id)} onFocus={() => fetchPicture(s.id)}
              onClick={(e) => {
                if (s === SHOW) return e.preventDefault()
                if (e.metaKey || e.ctrlKey || e.shiftKey) return
                // The picture grows into the next page.
                e.currentTarget.querySelector('img')!.style.setProperty('view-transition-name', 'poster')
                try { sessionStorage.setItem('seatview-arriving', s.id) } catch { /* Private mode: the next page simply starts in the dark. */ }
              }}
            >
              <img src={picture(`${s.id}/card`)} alt="" width={480} height={252} />
              <b>{s.title}</b>
              <span>{s.tour}, {s.year}{!s.real && ' (fictional)'}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** The title stands on a dark screen while the hall is being built, then the show comes up behind it. */
function Opening({ ready }: { ready: boolean }) {
  const goTo = useStore((s) => s.goTo)
  return (
    <section className="opening" data-ready={ready} aria-labelledby="show-title">
      <div className="billing">
        <div>
          <h1 id="show-title" style={{ '--chars': SHOW.title.length } as CSSProperties}>{SHOW.title}</h1>
          <p>{SHOW.real ? `${SHOW.tour} at National Stadium, Singapore, ${SHOW.date}` : `${SHOW.tour} at National Stadium, Singapore, ${SHOW.date}. A fictional show.`}</p>
        </div>
        {ready
          ? <button type="button" className="primary" onClick={() => goTo('map')}>Find your seat</button>
          : <p className="wait" role="status">Bringing up the lights</p>}
      </div>
      <Lineup />
    </section>
  )
}

/** Stays mounted while hidden: rebuilding its long list would cost a frame on the way back. */
function MapPanel({ hidden }: { hidden: boolean }) {
  const { category, set, openZone } = useStore(useShallow(({ category, set, openZone }) => ({ category, set, openZone })))
  const [pick, setPick] = useState('')
  const [peek, setPeek] = useState(FIRST)
  useEffect(() => useStore.subscribe((s) => { if (s.step === 'map' && s.hoverZone) setPeek(s.hoverZone) }), [])
  const choose = (id: string) => {
    set({ category: category === id ? null : id })
    if (category !== id && peek.category.id !== id) setPeek(sampleOf(categoryById.get(id)!))
  }
  const chosen = category ? categoryById.get(category)! : null
  return (
    <>
      <p className="tally" hidden={hidden}>
        <b>{count(category ? FREE_BY_PRICE.get(category)! : FREE_TOTAL)} {PENS ? 'spots' : 'seats'} free</b>
        <span>{chosen ? `${chosen.name}, ${money(chosen.price)}${chosen.note ? `, ${chosen.note}` : ''}.` : PENS ? 'Every light is one spot.' : 'Every light is one seat.'}</span>
      </p>
      <section className="panel map-panel" aria-labelledby="map-title" hidden={hidden}>
        <h1 id="map-title" className="sr">Pick a block</h1>
        <button type="button" className="peek" onClick={() => openZone(peek)}>
          <View zone={peek}>
            <span>View from<b>{shortName(peek)}</b>{peek.part}</span>
            <span><strong>{money(peek.category.price)}</strong>{peek.category.name}, {count(freeCount(peek))} {placeOf(peek)}s left</span>
          </View>
        </button>
        <ul className="prices" data-many={CATEGORIES.length > 7}>
          {CATEGORIES.map((c) => (
            <li key={c.id}>
              <button type="button" aria-pressed={category === c.id} onClick={() => choose(c.id)}>
                <i style={{ background: c.color, boxShadow: `0 0 14px ${c.color}` }} aria-hidden />
                <span>{c.name}{c.note && <em className="sr">, {c.note}</em>}</span>
                <small>{count(FREE_BY_PRICE.get(c.id)!)} {c.id === ZONES.find((z) => z.standing && z.category === c)?.category.id ? 'spots' : 'seats'}</small>
                <b>{money(c.price)}</b>
              </button>
            </li>
          ))}
        </ul>
        <form className="jump" onSubmit={(e) => { e.preventDefault(); const z = zoneById.get(pick); if (z) openZone(z) }}>
          <label htmlFor="zone-pick" className="sr">Find a block</label>
          <select id="zone-pick" value={pick} onChange={(e) => { setPick(e.target.value); const z = zoneById.get(e.target.value); if (z) setPeek(z) }}>
            <option value="">Find a block</option>
            {CATEGORIES.map((c) => (
              <optgroup key={c.id} label={`${c.name}, ${money(c.price)}`}>
                {ZONES.filter((z) => z.category === c).map((z) => <option key={z.id} value={z.id}>{zoneName(z)}, {freeCount(z)} {placeOf(z)}s left</option>)}
              </optgroup>
            ))}
          </select>
          <button type="submit" className="ghost" disabled={!pick}>Open</button>
        </form>
      </section>
    </>
  )
}

function ZonePanel({ zone }: { zone: Zone }) {
  const openSeat = useStore((s) => s.openSeat)
  const tried = currentSeat(useStore.getState())
  const seats = seatsOf(zone)
  const { category } = zone
  const rows = useMemo(() => [...new Set(seats.filter((s) => !s.sold).map((s) => s.row))], [seats])
  const [row, setRow] = useState(tried?.row ?? rows[Math.floor(rows.length / 2)])
  /** Standing tickets carry no row, so rows go by their distance. */
  const metres = (r: number) => { const line = seats.filter((s) => s.row === r); return Math.round(line.reduce((n, s) => n + distanceToStage(s), 0) / line.length) }
  const open = seats.map((s, i) => ({ ...s, i })).filter((s) => s.row === row && !s.sold)
  const [index, setIndex] = useState(useStore.getState().seatIndex ?? open[Math.floor(open.length / 2)].i)
  const chosen = open.some((s) => s.i === index) ? index : open[Math.floor(open.length / 2)].i
  return (
    <section className="panel zone-panel" aria-labelledby="zone-title">
      <h1 id="zone-title" style={{ '--chars': zone.label.length } as CSSProperties}><small>{kindOf(zone)} </small>{zone.label}{zone.part && <small className="part"> {zone.part}</small>}</h1>
      <p className="lead">{category.name}{category.note && `, ${category.note}`}, <b>{money(category.price)}</b> per {placeOf(zone)}</p>
      <View zone={zone}><span>View from the middle</span></View>
      <ul className="legend">
        <li><i style={{ background: category.color, boxShadow: `0 0 12px ${category.color}` }} aria-hidden />Free, {count(freeCount(zone))} {placeOf(zone)}s</li>
        <li><i className="sold" aria-hidden />{zone.standing ? 'Taken' : 'Sold'}</li>
      </ul>
      <form className="seat-form" onSubmit={(e) => { e.preventDefault(); openSeat(chosen) }}>
        <label>{zone.standing ? 'Distance' : 'Row'}
          <select value={row} onChange={(e) => setRow(+e.target.value)}>{rows.map((r) => <option key={r} value={r}>{zone.standing ? `${metres(r)} m` : r}</option>)}</select>
        </label>
        <label>{zone.standing ? 'Spot' : 'Seat'}
          <select value={chosen} onChange={(e) => setIndex(+e.target.value)}>{open.map((s) => <option key={s.i} value={s.i}>{s.number}</option>)}</select>
        </label>
        <button type="submit" className="primary">{zone.standing ? 'Stand here' : 'Sit here'}</button>
      </form>
      <p className="hint">{zone.standing ? 'Standing tickets have no number. Each lit figure is a spot you could reach. ' : zone.kind === 'tier' ? 'You are looking up from the stage side. Pick a lit seat to try it. ' : 'Pick a lit seat to try it. '}Drag to turn, scroll to zoom.</p>
    </section>
  )
}

function SeatBar() {
  const { zone, seatIndex, confirmed, seated, lookingAway, set, goTo, faceStage } = useStore()
  const seat = currentSeat({ zone, seatIndex })
  const [hint, setHint] = useState(false)
  const [ticket, setTicket] = useState(false)
  useEffect(() => {
    if (!seated) return setHint(false)
    setHint(true)
    const t = setTimeout(() => setHint(false), 5200)
    return () => clearTimeout(t)
  }, [seated, seatIndex])
  if (!zone || !seat) return null
  const { category } = zone
  const angle = Math.round(viewAngle(seat))
  return (
    <>
      <p className="look" data-on={hint && !lookingAway} aria-hidden>Drag to look around</p>
      {lookingAway && <button type="button" className="look-back" onClick={faceStage}>Back to the stage</button>}
      <section className="seatbar" data-on={seated} aria-labelledby="seat-title">
        <div className="seat-id">
          <h1 id="seat-title">{shortName(zone)}{zone.part && <small> {zone.part}</small>}</h1>
          <p>{zone.standing ? 'Standing ticket' : `Row ${seat.row}, seat ${seat.number}`}. {category.name}, {money(category.price)}</p>
        </div>
        <dl>
          <div><dt>To the stage</dt><dd>{Math.round(distanceToStage(seat))} m</dd></div>
          <div><dt>Angle</dt><dd>{STAGE.place === 'centre' ? 'In the round' : angle < 8 ? 'Head-on' : angle > 90 ? 'Beside the stage' : `${angle}° off centre`}</dd></div>
          <div><dt>Height</dt><dd>{seat.y < 0.5 ? 'Pitch level' : `${Math.round(seat.y)} m`}</dd></div>
        </dl>
        <div className="actions">
          <button type="button" className="ghost" onClick={() => goTo('zone')}>{zone.standing ? 'Try another spot' : 'Try another seat'}</button>
          <button type="button" className="primary" onClick={() => { set({ confirmed: true }); setTicket(true) }}>{confirmed ? 'View ticket' : zone.standing ? 'Take this spot' : 'Take this seat'}</button>
        </div>
      </section>
      {ticket && <Ticket info={{ zone, seat, price: money(category.price), place: category.name, distance: `${Math.round(distanceToStage(seat))} m`, where: `${zoneName(zone)}, ${seatName(zone, seat).toLowerCase()}` }} onClose={() => setTicket(false)} onAnother={() => goTo('zone')} />}
    </>
  )
}

function Tip() {
  const { step, zone, hoverSeat, hoverZone } = useStore()
  const seat = step === 'zone' && zone && hoverSeat !== null ? seatsOf(zone)[hoverSeat] : null
  const on = (step === 'map' || step === 'zone') && (seat || hoverZone)
  return (
    <div id="tip" className="tip" data-on={!!on} aria-hidden>
      {seat ? <><b>{seatName(zone!, seat)}</b><span>{seat.sold ? (zone!.standing ? 'Taken' : 'Sold') : `${money(zone!.category.price)}, click to try it`}</span></>
        : hoverZone && <><b>{zoneName(hoverZone)}</b><span>{hoverZone.category.name}, {money(hoverZone.category.price)}, {count(freeCount(hoverZone))} {placeOf(hoverZone)}s left</span></>}
    </div>
  )
}

function About() {
  const ref = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button type="button" className="about-open" onClick={() => ref.current?.showModal()}>About this project</button>
      <dialog ref={ref} aria-labelledby="about-title" onClick={(e) => { if (e.target === ref.current) ref.current.close() }}>
        <div>
          <h2 id="about-title">About this project</h2>
          <p>The National Stadium model follows the published size of the dome. Block numbers, tunnels and gaps in the stands follow the seat maps of concerts held here. Slopes, row counts and distances are estimates.</p>
          {SHOW.real ? (
            <>
              <p>Prices, the price of each block, the floor layout and the stage position for {SHOW.title} are copied from the seat map. That map is not drawn to scale, so the size of floor blocks, and the row where a block changes price, are estimates. {SHOW.note}</p>
              <p>The concert of {SHOW.date} is over. Free seats, stage pictures and lighting are simulated.</p>
              <h3>Where the map comes from</h3>
              <ul>{SHOW.sources.map((q) => <li key={q.url}><a href={q.url} target="_blank" rel="noreferrer">{q.title}</a></li>)}</ul>
            </>
          ) : <p>The artist, show, prices and free seats of Dải Sáng are all fictional.</p>}
          <p>This is a personal project. It is not connected to the stadium, any artist or any promoter, and it sells no tickets.</p>
          <h3>Photos on the stage screens</h3>
          <ul>{MEDIA_CREDITS.filter((m) => SHOW.cues.some((c) => `${c.image}.jpg` === m.file)).map((m) => <li key={m.file}><a href={m.url} target="_blank" rel="noreferrer">{m.title}</a>, {m.author}, {m.license}</li>)}</ul>
          <button type="button" className="primary" onClick={() => ref.current?.close()}>Close</button>
        </div>
      </dialog>
    </>
  )
}

const arriving = document.documentElement.dataset.arriving === 'true'

export function Overlay() {
  const { step, zone, ready, seated, goTo } = useStore(useShallow(({ step, zone, ready, seated, goTo }) => ({ step, zone, ready, seated, goTo })))
  // The controls wait until the camera has left the show.
  const [path, setPath] = useState({ step, from: '' })
  if (path.step !== step) setPath({ step, from: path.step })
  useEffect(() => { if (ready) document.documentElement.dataset.ready = 'true' }, [ready])
  return (
    <div className="ui" data-step={step} data-from={path.from} data-flight={step === 'seat' && !seated}>
      <div className="loading" data-on={!ready} data-tint={arriving} role={step === 'open' ? undefined : 'status'}>{!ready && step !== 'open' && 'Bringing up the lights'}</div>
      <header>
        <button type="button" className="show" onClick={() => goTo('open')} aria-label={`${SHOW.title}, back to the opening`} hidden={step === 'open'}>{SHOW.title}</button>
        {step !== 'open' && <Trail />}
        <About />
      </header>
      <main>
        {step === 'open' && <Opening ready={ready} />}
        <MapPanel hidden={step !== 'map'} />
        {step === 'zone' && zone && <ZonePanel key={zone.id} zone={zone} />}
        {step === 'seat' && <SeatBar />}
      </main>
      <Tip />
    </div>
  )
}
