// Clicks through the whole journey of one concert like a visitor and checks each step.
// Usage: node scripts/flow.mjs [desktop|mobile] [show] [outDir]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

/** Zones to visit: a block, then floor or anything unusual. The last ones are left out on phones. */
const VISIT = {
  'dai-sang': ['147', '633', 'B2'], 'taylor-swift': ['136-front', 'PB2-inner'], coldplay: ['GS5', '137-back'],
  blackpink: ['B1', '613'], 'ed-sheeran': ['PC2-back', '425'], bts: ['PD6-front', '113'],
}

const [, , view = 'desktop', show = 'dai-sang', out = `/tmp/seatview-flow/${show}`] = process.argv
mkdirSync(out, { recursive: true })
const mobile = view === 'mobile'
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const ctx = await browser.newContext(mobile ? { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
page.on('pageerror', (e) => errors.push(String(e)))
let loads = 0
page.on('load', () => loads++)
const state = () => page.evaluate(() => { const s = window.seatview.store.getState(); return { step: s.step, zone: s.zone?.id, seat: s.seatIndex, seated: s.seated, hoverSeat: s.hoverSeat, confirmed: s.confirmed } })
const shot = (n) => page.screenshot({ path: `${out}/${view}-${n}.jpg`, type: 'jpeg', quality: 70 })
const press = (x, y) => (mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
/** Finds a point on the canvas where hovering or probing hits something of interest. */
const project = (fn, arg) => page.evaluate(([src, a]) => new Function('a', src)(a), [fn, arg])
const zonePoint = (id) => project('const {camera,THREE_V,zones}=window.seatview; const z=zones.find(q=>q.id===a); const v=new THREE_V(z.center.x,z.center.y,z.center.z).project(camera()); return [(v.x*.5+.5)*innerWidth,(.5-v.y*.5)*innerHeight]', id)
const seatPoint = (i) => project('const {camera,THREE_V,store,seatsOf}=window.seatview; const s=seatsOf(store.getState().zone)[a]; const v=new THREE_V(s.x,s.y+.55,s.z).project(camera()); return [(v.x*.5+.5)*innerWidth,(.5-v.y*.5)*innerHeight]', i)
/** Free places that are in view and not under the panel. */
const freeSeats = () => project('const {store,seatsOf,camera,THREE_V}=window.seatview; return seatsOf(store.getState().zone).map((s,i)=>{ if (s.sold) return -1; const v=new THREE_V(s.x,s.y+.55,s.z).project(camera()); const x=(v.x*.5+.5)*innerWidth, y=(.5-v.y*.5)*innerHeight; return x>8&&x<innerWidth-8&&y>8&&document.elementFromPoint(x,y)?.tagName==="CANVAS"?i:-1 }).filter(i=>i>=0)')

await page.goto(`http://localhost:5184/?qa&show=${show}`)
await page.waitForSelector('.opening[data-ready="true"]', { timeout: 20000 })
assert.equal((await state()).step, 'open'); await page.waitForTimeout(2600); await shot('0-open')
assert.ok(await page.evaluate(() => [...document.querySelectorAll('.lineup img')].every((i) => i.complete && i.naturalWidth > 0)), 'every concert has its picture')
const first = VISIT[show][0]
await page.getByRole('button', { name: 'Find your seat' }).click()
await page.waitForTimeout(3400); assert.equal((await state()).step, 'map'); await shot('1-map')
if (!mobile) {
  await page.mouse.move(...(await zonePoint(VISIT[show][1]))); await page.waitForTimeout(500)
  assert.ok((await page.locator('.peek img.next').getAttribute('src')).endsWith(`views/${show}/${VISIT[show][1]}.webp`), 'pointing at a block shows its view')
  assert.ok(await page.locator('.peek img.next').evaluate((i) => i.complete && i.naturalWidth > 0), 'the view picture loads')
}
for (const id of mobile ? [first] : VISIT[show]) {
  await press(...(await zonePoint(id)))
  await page.waitForTimeout(2600)
  let s = await state()
  assert.equal(s.step, 'zone'); assert.equal(s.zone, id)
  await shot(`2-zone-${id}`)
  const free = await freeSeats()
  const pick = free[Math.floor(free.length * 0.55)]
  const at = await seatPoint(pick)
  if (!mobile) { await page.mouse.move(...at); await page.waitForTimeout(350); assert.equal((await state()).hoverSeat, pick, 'hover finds the seat'); await shot(`3-hover-${id}`) }
  await press(...at)
  for (let k = 0; k < 4 && !mobile && id === first; k++) { await page.waitForTimeout(620); await shot(`4-flight-${k}`) }
  await page.waitForFunction(() => window.seatview.store.getState().seated, null, { timeout: 9000 })
  await page.waitForTimeout(1500)
  s = await state()
  assert.equal(s.step, 'seat'); assert.equal(s.seat, pick)
  await shot(`5-seat-${id}`)
  const bar = await page.locator('.seatbar').boundingBox(), size = page.viewportSize()
  assert.ok(bar.x >= 0 && bar.x + bar.width <= size.width + 1 && bar.y + bar.height <= size.height + 1, 'the seat bar fits on screen')
  await page.getByRole('button', { name: /^Take this (seat|spot)$/ }).click()
  assert.equal((await state()).confirmed, true)
  await page.waitForSelector('.ticket img'); await page.waitForTimeout(1100)
  const card = await page.locator('.ticket img').boundingBox()
  assert.ok(card.x >= -4 && card.x + card.width <= size.width + 4 && card.y >= 0 && card.y + card.height <= size.height, 'the ticket fits on screen')
  await shot(`5b-ticket-${id}`)
  if (id === first) { const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Save ticket' }).click()]); assert.match(file.suggestedFilename(), new RegExp(`^${show}-${id}-\\d+-\\d+\\.png$`)); await file.saveAs(`${out}/${view}-ticket.png`) }
  await page.getByRole('dialog').getByRole('button', { name: /^Try another (seat|spot)$/ }).click()
  await page.waitForTimeout(2300)
  assert.equal((await state()).step, 'zone')
  if (id === first) await shot('6-back-zone')
  await page.goBack(); await page.waitForTimeout(400)
  assert.equal((await state()).step, 'seat', 'browser back returns to the seat')
  await page.waitForFunction(() => window.seatview.store.getState().seated, null, { timeout: 9000 })
  await page.getByRole('button', { name: 'Seat map' }).click()
  await page.waitForTimeout(4300)
  assert.equal((await state()).step, 'map')
  if (id === first) await shot('7-back-map')
}
await page.getByRole('button', { name: /back to the opening/ }).click(); await page.waitForTimeout(2600)
assert.equal((await state()).step, 'open'); await shot('8-open-again')
assert.equal(loads, 1, 'one concert is one page load')
// Another concert opens on its own picture, already in full swing.
const next = show === 'coldplay' ? 'bts' : 'coldplay'
await page.locator(`.lineup a[href*="show=${next}"]`).scrollIntoViewIfNeeded()
await page.locator(`.lineup a[href*="show=${next}"]`).click()
await page.waitForURL(`**/?*show=${next}*`)
assert.equal(await page.evaluate(() => document.documentElement.dataset.arriving), 'true')
await shot('9-arriving')
await page.waitForSelector('.opening[data-ready="true"]', { timeout: 20000 }); await page.waitForTimeout(700)
assert.equal(await page.evaluate(() => window.seatview.env.uShow.value), 1, 'the next concert is already running'); await shot('10-next')
await page.goBack(); await page.waitForURL(`**/?*show=${show}*`)
assert.deepEqual(errors, [])
console.log(view, show, 'flow ok')
await browser.close()
