// Checks 360-degree look-around, the way back, and the whole journey by keyboard.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { seatsOf, zoneById } from '../src/venue/venue.ts'
const free = seatsOf(zoneById.get('A2')).find((s) => !s.sold && s.row === 8)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1200, height: 760 } })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
// A direct link must show every seat of the zone.
await page.goto('http://localhost:5184/?qa#147'); await page.waitForFunction(() => window.seatview?.store.getState().ready, null, { timeout: 25000 }); await page.waitForTimeout(1500)
assert.ok(await page.evaluate(() => { const { scene, store, seatsOf } = window.seatview; const n = seatsOf(store.getState().zone).length; let ok = false; scene().traverse((o) => { if (o.isInstancedMesh && o.visible && o.count === n) ok = true }); return ok }), 'zone seats are drawn')
// The model stops drawing when nothing moves, and wakes for the pointer.
await page.mouse.move(400, 400); await page.waitForTimeout(6500)
const drawn = () => page.evaluate(() => window.seatview.gl.info.render.frame)
const f0 = await drawn(); await page.waitForTimeout(500); assert.equal(await drawn(), f0, 'rests when still')
await page.mouse.move(420, 420); await page.waitForTimeout(200); assert.ok(await drawn() > f0, 'wakes for the pointer')
await page.goto('about:blank'); await page.goto(`http://localhost:5184/?qa#A2/${free.row}/${free.number}`)
await page.waitForSelector('.seatbar[data-on="true"]', { timeout: 20000 })
await page.waitForTimeout(400)
const yaw = () => page.evaluate(() => { const v = new window.seatview.THREE_V(0, 0, -1).applyQuaternion(window.seatview.camera().quaternion); return Math.atan2(-v.x, -v.z) * 180 / Math.PI })
const pitch = () => page.evaluate(() => { const v = new window.seatview.THREE_V(0, 0, -1).applyQuaternion(window.seatview.camera().quaternion); return Math.asin(v.y) * 180 / Math.PI })
const drag = async (dx, dy = 0) => {
  // Vertical drags stay left of the button that appears in the middle.
  const x = dx ? 600 : 300
  await page.mouse.move(x - dx / 2, 300 - dy / 2); await page.mouse.down()
  await page.mouse.move(x + dx / 2, 300 + dy / 2, { steps: 12 }); await page.waitForTimeout(160); await page.mouse.up(); await page.waitForTimeout(420)
}
let turned = 0, last = await yaw()
for (let i = 0; i < 8 && turned < 370; i++) { await drag(700); const now = await yaw(); let d = now - last; while (d < 0) d += 360; turned += d; last = now }
assert.ok(turned >= 360, `turned only ${turned.toFixed(0)} degrees`)
await drag(0, 400); const up = await pitch(); for (let i = 0; i < 3; i++) await drag(0, -500); const down = await pitch()
assert.ok(up > 30 && down < -30, `pitch range ${up.toFixed(0)}..${down.toFixed(0)}`)
await drag(700)
await page.getByRole('button', { name: 'Back to the stage' }).click(); await page.waitForTimeout(900)
assert.equal(await page.evaluate(() => window.seatview.store.getState().lookingAway), false)
const y0 = await yaw(); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(600)
assert.ok(Math.abs((await yaw()) - y0) > 1, 'arrow keys turn the head')

console.log(`turned ${turned.toFixed(0)}°, pitch ${down.toFixed(0)}..${up.toFixed(0)}°`)
await page.goto('about:blank')
await page.goto('http://localhost:5184/?qa'); await page.getByRole('button', { name: 'Find your seat' }).press('Enter'); await page.waitForSelector('.map-panel:not([hidden])'); await page.waitForTimeout(2400)
await page.selectOption('#zone-pick', '446'); await page.getByRole('button', { name: 'Open', exact: true }).press('Enter'); await page.waitForSelector('#zone-title')
await page.getByRole('button', { name: 'Sit here' }).press('Enter'); await page.waitForSelector('.seatbar[data-on="true"]', { timeout: 9000 })
console.log('keyboard journey ok'); assert.deepEqual(errors, [])
await browser.close()
