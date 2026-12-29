import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { photo } from '../scene/environment'
import { SHOW, type Seat, type Zone } from '../venue/venue'

export interface TicketInfo { zone: Zone; seat: Seat; price: string; place: string; distance: string; where: string }

const INK = '#24101a', GOLD = SHOW.accent, LIGHT = '#fff6ec'

/** Draws the souvenir: what the viewer sees right now, with a stub that says where from. */
function draw(source: HTMLCanvasElement, { zone, seat, price, place, distance }: TicketInfo, tall: boolean) {
  const W = tall ? 1080 : 1800, H = tall ? 1500 : 860, stub = tall ? 430 : 470
  const pw = tall ? W : W - stub, ph = tall ? H - stub : H
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const c = canvas.getContext('2d')!
  const font = (size: number, weight = 500, stretch: CanvasFontStretch = 'normal') => {
    c.fontStretch = stretch
    c.font = `${weight} ${size}px "Archivo Variable", sans-serif`
  }
  // Rounded paper with two bites where the stub tears off.
  c.beginPath(); c.roundRect(0, 0, W, H, 34); c.clip()
  c.fillStyle = GOLD; c.fillRect(0, 0, W, H)

  const scale = Math.max(pw / source.width, ph / source.height), sw = pw / scale, sh = ph / scale
  c.drawImage(source, (source.width - sw) / 2, (source.height - sh) * 0.42, sw, sh, 0, 0, pw, ph)
  const shade = c.createLinearGradient(0, ph, 0, ph * 0.35)
  shade.addColorStop(0, 'rgba(13,10,18,0.94)'); shade.addColorStop(1, 'rgba(13,10,18,0)')
  c.fillStyle = shade; c.fillRect(0, 0, pw, ph)
  c.fillStyle = LIGHT; c.textBaseline = 'alphabetic'
  c.letterSpacing = '-5px'
  const full = tall ? 156 : 164
  font(full, 860, 'expanded')
  font(Math.min(full, (full * (pw - 110)) / c.measureText(SHOW.title).width), 860, 'expanded')
  c.fillText(SHOW.title, 54, ph - 122)
  c.letterSpacing = '0px'; font(tall ? 33 : 34, 520)
  c.fillText(`${SHOW.tour}, National Stadium Singapore, ${SHOW.date}`, 60, ph - 56, pw - 110)

  c.fillStyle = INK
  const x0 = tall ? 60 : pw + 56, y0 = tall ? ph : 0
  const field = (name: string, value: string, x: number, y: number, size: number) => {
    font(34, 520); c.fillText(name, x, y)
    font(size, 860, 'expanded'); c.letterSpacing = '-3px'; c.fillText(value, x - 4, y + size * 0.86 + 12); c.letterSpacing = '0px'
  }
  const kind = zone.kind === 'tier' ? 'Block' : zone.standing && zone.label.length < 3 ? 'Pen' : 'Floor'
  field(zone.part ? `${kind}, ${zone.part}` : kind, zone.label, x0, y0 + 92, Math.min(150, 520 / zone.label.length))
  if (zone.standing) field('To the stage', distance, tall ? 640 : x0, tall ? y0 + 92 : 372, 104)
  else if (tall) { field('Row', String(seat.row), 560, y0 + 92, 104); field('Seat', String(seat.number), 800, y0 + 92, 104) }
  else { field('Row', String(seat.row), x0, 372, 104); field('Seat', String(seat.number), x0 + 196, 372, 104) }
  const foot = tall ? y0 + 322 : H - 178
  font(58, 820, 'expanded'); c.fillText(price, x0, foot)
  font(32, 620); c.fillText(place, tall ? 560 : x0, tall ? foot - 4 : foot + 46)
  font(tall ? 33 : 27, 480); c.fillText('A souvenir, not valid for entry', x0, foot + (tall ? 58 : 92), tall ? undefined : stub - 100)

  c.strokeStyle = INK; c.lineWidth = 5; c.setLineDash([2, 15]); c.lineCap = 'round'
  c.beginPath(); if (tall) { c.moveTo(48, ph); c.lineTo(W - 48, ph) } else { c.moveTo(pw, 48); c.lineTo(pw, H - 48) } c.stroke()
  c.globalCompositeOperation = 'destination-out'
  for (const [x, y] of tall ? [[0, ph], [W, ph]] : [[pw, 0], [pw, H]]) { c.beginPath(); c.arc(x, y, 28, 0, 7); c.fill() }
  return canvas
}

export function Ticket({ info, onClose, onAnother }: { info: TicketInfo; onClose: () => void; onAnother: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), card = useRef<HTMLDivElement>(null)
  const [image, setImage] = useState<{ url: string; w: number; h: number } | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let url = '', alive = true
    dialog.current?.showModal()
    photo.take = (canvas) => {
      try {
        // The drawing surface is only readable in the frame that filled it.
        const ticket = draw(canvas, info, innerWidth < innerHeight)
        ticket.toBlob((blob) => {
          if (!alive) return
          if (!blob) return setFailed(true)
          url = URL.createObjectURL(blob)
          setImage({ url, w: ticket.width, h: ticket.height })
        }, 'image/png')
      } catch { setFailed(true) }
    }
    return () => { alive = false; photo.take = null; if (url) URL.revokeObjectURL(url) }
  }, [])
  const tilt = (e: PointerEvent) => {
    const el = card.current
    if (!el || e.pointerType === 'touch') return
    const b = el.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5
    el.style.setProperty('--rx', `${(-y * 9).toFixed(2)}deg`); el.style.setProperty('--ry', `${(x * 12).toFixed(2)}deg`); el.style.setProperty('--shine', `${((x + 0.5) * 100).toFixed(0)}%`)
  }
  const { zone, seat, where } = info
  return (
    <dialog ref={dialog} className="ticket" aria-labelledby="ticket-title" onClose={onClose} onClick={(e) => { if (e.target === dialog.current) dialog.current.close() }}>
      <h2 id="ticket-title">This spot is yours</h2>
      <div className="ticket-card" ref={card} onPointerMove={tilt} onPointerLeave={() => { card.current?.style.setProperty('--rx', '0deg'); card.current?.style.setProperty('--ry', '0deg') }}>
        {image && <img src={image.url} width={image.w} height={image.h} alt={`${SHOW.title} souvenir ticket, ${where}, printed with the view from there`} />}
        {failed && <p role="alert">The ticket could not be printed. Close this and try again.</p>}
      </div>
      <div className="actions">
        <button type="button" className="ghost" onClick={onAnother}>{zone.standing ? 'Try another spot' : 'Try another seat'}</button>
        {image && <a className="primary" href={image.url} download={`${SHOW.id}-${zone.id}-${seat.row}-${seat.number}.png`}>Save ticket</a>}
      </div>
    </dialog>
  )
}
