// Measures frame times of one concert at Retina density. Run it alone. Usage: node scripts/perf.mjs [desktop|mobile] [show] [baseUrl]
import { chromium } from 'playwright-core'
import { showById } from '../src/venue/shows.ts'
import { createVenue } from '../src/venue/venue.ts'

const [, , view = 'desktop', show = 'dai-sang', root = 'http://localhost:5184/'] = process.argv
const base = `${root}?show=${show}`
const { seatsOf, zoneById, zones } = createVenue(showById.get(show))
/** A floor seat, a side block, a high block and one at the back of the house. */
const wanted = show === 'dai-sang' ? ['A2', '147', '633', '645'] : [zones.find((z) => z.kind === 'floor').id, zones.find((z) => z.label === '138').id, zones.filter((z) => z.sellable && z.tier?.level === 6)[4].id]
const block = zones.find((z) => z.label === '147').id
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext(view === 'mobile' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1470, height: 860 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
const link = (id) => { const s = seatsOf(zoneById.get(id)).filter((q) => !q.sold); const m = s[Math.floor(s.length / 2)]; return `#${id}/${m.row}/${m.number}` }
for (const [name, hash, ready] of [['opening', '', '.opening[data-ready="true"]'], ['map', '', '.opening[data-ready="true"]'], ['zone 147', `#${block}`, '.panel:not([hidden])'], ...wanted.map((id) => [`seat ${id}`, link(id), '.seatbar[data-on="true"]'])]) {
  await page.goto('about:blank')
  await page.goto(base + hash)
  await page.waitForSelector(ready, { timeout: 20000 })
  if (name === 'map') await page.getByRole('button', { name: 'Find your seat' }).click()
  await page.waitForTimeout(name.startsWith('seat') ? 1200 : 3200)
  const r = await page.evaluate(() => new Promise((done) => {
    const t = []; let last = performance.now()
    const tick = (now) => { t.push(now - last); last = now; now - start < 3000 ? requestAnimationFrame(tick) : done({ t, w: document.querySelector('canvas').width, h: document.querySelector('canvas').height }) }
    const start = last; requestAnimationFrame(tick)
  }))
  const t = r.t.slice(5).sort((a, b) => a - b)
  console.log(view, show, name, `avg ${(1000 / (t.reduce((a, b) => a + b, 0) / t.length)).toFixed(0)} fps`, `p95 ${t[Math.floor(t.length * 0.95)].toFixed(1)} ms`, `canvas ${r.w}x${r.h}`)
}
await browser.close()
