// Photographs a running show from the middle of every zone, and its opening shot, for the pictures in public/views/<show>.
// Run it again whenever that show or its seating changes. Needs `pnpm preview`.
// Usage: node scripts/bake-views.mjs <show> [part/parts] [zone ids, or "open"]
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { showById } from '../src/venue/shows.ts'
import { createVenue } from '../src/venue/venue.ts'

const [, , id, share = '1/1', ...only] = process.argv
if (!showById.has(id)) throw new Error(`Pick a show: ${[...showById.keys()].join(', ')}`)
const { zones: all, seatsOf } = createVenue(showById.get(id))
const [part, parts] = share.split('/').map(Number)
const out = new URL(`../public/views/${id}/`, import.meta.url)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
// Reduced motion removes the flights, so each seat is ready at once.
const page = await (await browser.newContext({ viewport: { width: 960, height: 564 }, deviceScaleFactor: 1.5, reducedMotion: 'reduce' })).newPage()
const press = await browser.newPage()
await page.goto(`http://localhost:5184/?qa&dpr=1.5&show=${id}`)
await page.waitForFunction(() => window.seatview?.store.getState().ready, null, { timeout: 25000 })
await page.addStyleTag({ content: '#root .ui, #root .ui *, #poster { visibility: hidden !important }' })
/** `zoom` crops towards the stage, which stands a little above the middle of the opening shot. */
const save = async (name, width, height, quality, zoom = 1) => {
  const shot = (await page.screenshot({ type: 'png' })).toString('base64')
  const webp = await press.evaluate(async ([data, width, height, quality, zoom]) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const canvas = Object.assign(document.createElement('canvas'), { width, height })
    const c = canvas.getContext('2d'); c.imageSmoothingQuality = 'high'
    const k = Math.max(width / image.width, height / image.height) * zoom
    c.drawImage(image, (width - image.width * k) / 2, zoom > 1 ? Math.min(0, height * 0.5 - image.height * k * 0.36) : (height - image.height * k) / 2, image.width * k, image.height * k)
    return canvas.toDataURL('image/webp', quality).split(',')[1]
  }, [shot, width, height, quality, zoom])
  const file = Buffer.from(webp, 'base64')
  writeFileSync(new URL(`${name}.webp`, out), file)
  return file.length
}
if (part === 1 && (!only.length || only.includes('open'))) {
  // The same frame that a visitor sees when the picture gives way to the running show.
  await page.setViewportSize({ width: 1440, height: 810 })
  await page.waitForFunction(() => window.seatview.env.uShow.value === 1, null, { timeout: 9000 }); await page.waitForTimeout(1200)
  await save('open', 1440, 810, 0.74)
  await save('card', 480, 252, 0.78, 1.75)
  await page.setViewportSize({ width: 960, height: 564 })
}
const zones = all.filter((z) => z.sellable && (!only.length || only.includes(z.id))).filter((_, i) => i % parts === part - 1)
let bytes = 0
for (const zone of zones) {
  const seats = seatsOf(zone), row = zone.rowFrom + Math.ceil(zone.rows / 2), line = seats.filter((s) => s.row === row), middle = (line[0].number + line.at(-1).number) / 2
  const [seat] = seats.map((s, i) => ({ i, sold: s.sold, d: Math.abs(s.row - row) * 1.5 + Math.abs(s.number - middle) })).filter((s) => !s.sold).sort((a, b) => a.d - b.d)
  await page.evaluate(([id, i]) => { const { store, zones } = window.seatview; store.getState().openZone(zones.find((z) => z.id === id)); store.getState().openSeat(i) }, [zone.id, seat.i])
  await page.waitForFunction(() => window.seatview.env.uShow.value === 1, null, { timeout: 9000 })
  await page.waitForTimeout(200)
  bytes += await save(zone.id, 640, 376, 0.72)
}
if (zones.length) console.log(`${id}: ${zones.length} views, ${(bytes / zones.length / 1024).toFixed(0)} KB each`)
await browser.close()
