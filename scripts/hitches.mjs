// Records every frame during each move of the journey and lists the ones that stall. Run it alone.
// Needs `pnpm preview`. Usage: node scripts/hitches.mjs [rounds] [address, zone, zone]
// Another concert: node scripts/hitches.mjs 2 'http://localhost:5184/?qa&show=coldplay' 137-front GS5
import { chromium } from 'playwright-core'
const [, , rounds = '2', base = 'http://localhost:5184/?qa', near = '147', far = 'B2'] = process.argv
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1470, height: 860 }, deviceScaleFactor: 2 })).newPage()
await page.goto(base)
await page.waitForFunction(() => window.seatview?.store.getState().ready, null, { timeout: 25000 })
await page.waitForTimeout(3500)
const move = (name, ms, action, arg) => page.evaluate(([ms, src, arg]) => new Promise((done) => {
  const s = window.seatview.store.getState, frames = []
  let last = performance.now(), start = last, arrived = 0
  const cam = () => window.seatview.camera().position.toArray().join()
  let pose = cam()
  const tick = (now) => {
    frames.push([now - start, now - last]); last = now
    const p = cam(); if (p !== pose) { arrived = now - start; pose = p }
    now - start < ms ? requestAnimationFrame(tick) : done({ frames, arrived })
  }
  requestAnimationFrame(() => { start = last = performance.now(); new Function('s', 'a', src)(s, arg); requestAnimationFrame(tick) })
}), [ms, action, arg]).then(({ frames, arrived }) => {
  const slow = frames.filter(([, d]) => d > 25)
  const lost = slow.reduce((n, [, d]) => n + d - 16.7, 0)
  console.log(`${name.padEnd(26)} worst ${Math.max(...frames.map((f) => f[1])).toFixed(0).padStart(4)} ms, lost ${lost.toFixed(0).padStart(4)} ms, camera settled ${(arrived / 1000).toFixed(2)} s | ${slow.slice(0, 9).map(([t, d]) => `${(t / 1000).toFixed(2)}s:${d.toFixed(0)}`).join(' ')}`)
})
const zone = "s().openZone(window.seatview.zones.find(z=>z.id===a))"
const seat = "const z=s().zone;const q=window.seatview.seatsOf(z);let i=q.length>>1;while(q[i].sold)i++;s().openSeat(i)"
for (let r = 1; r <= +rounds; r++) {
  console.log(`round ${r}`)
  if (r > 1) await move('map to opening', 3800, "s().goTo('open')")
  await move('opening to map', 3000, "s().goTo('map')")
  await move(`map to zone ${near}`, 2000, zone, near)
  await move('zone to seat', 4200, seat)
  await move('seat back to zone', 2000, "s().goTo('zone')")
  await move('zone to seat again', 4200, seat)
  await move('seat back to map', 2000, "s().goTo('map')")
  await move(`map to zone ${far}`, 2000, zone, far)
  await move('zone back to map', 2000, "s().goTo('map')")
}
await browser.close()
