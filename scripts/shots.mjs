// Drives the running app in Chrome and saves screenshots, frame rates and console errors.
// Usage: node scripts/shots.mjs <outDir> <case,case,...> [baseUrl]
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'
import { seatsOf, zoneById } from '../src/venue/venue.ts'

/** Closest available seat to a row and number. */
const seat = (id, row, number) => {
  const s = seatsOf(zoneById.get(id)).filter((q) => !q.sold).sort((a, b) => Math.hypot(a.row - row, a.number - number) - Math.hypot(b.row - row, b.number - number))[0]
  return `#${id}/${s.row}/${s.number}`
}

const [, , out = 'shots', list = 'intro,map', base = 'http://localhost:5184/'] = process.argv
mkdirSync(out, { recursive: true })
const CASES = {
  intro: { wait: 700 }, map: { wait: 4200 }, zone147: { hash: '#147', wait: 4200 }, zone633: { hash: '#633', wait: 4200 }, floor: { hash: '#B2', wait: 4200 },
  zone645: { hash: '#645', wait: 4200 }, zone107: { hash: '#107A', wait: 4200 },
  seat147: { hash: seat('147', 9, 12), wait: 7500 }, seatA2: { hash: seat('A2', 8, 10), wait: 7500 }, seat633: { hash: seat('633', 9, 12), wait: 7500 }, seat645: { hash: seat('645', 10, 12), wait: 7500 },
  seat416: { hash: seat('416', 6, 9), wait: 7500 }, seatC2: { hash: seat('C2', 15, 16), wait: 7500 },
}
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] })
async function run(item) {
  const [name, view = 'desktop', yaw = '0', pitch = '0', extra = '0'] = item.split(':')
  const c = CASES[name]
  const mobile = view === 'mobile'
  const ctx = await browser.newContext(mobile ? { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  const errors = []
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('THREE.Clock')) errors.push(m.text().slice(0, 700)) })
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 700)))
  await page.goto(base + (c.hash ?? ''))
  await page.waitForFunction(() => document.querySelector('.loading')?.dataset.on === 'false', null, { timeout: 30000 }).catch(() => errors.push('never became ready'))
  await page.waitForTimeout(c.wait + Number(extra))
  if (Number(yaw) || Number(pitch)) {
    const { width, height } = page.viewportSize()
    const steps = Math.max(1, Math.ceil(Math.abs(yaw) / 60))
    for (let i = 0; i < steps; i++) {
      await page.mouse.move(width / 2, height / 2.5); await page.mouse.down()
      await page.mouse.move(width / 2 + (Number(yaw) / steps) * (height / 56) / 1.35, height / 2.5 + (i ? 0 : Number(pitch) * (height / 56) / 1.35), { steps: 6 })
      await page.waitForTimeout(120); await page.mouse.up()
    }
    await page.waitForTimeout(900)
  }
  const file = `${out}/${item.replaceAll(':', '_')}.jpg`
  await page.screenshot({ path: file, type: 'jpeg', quality: 72 })
  const fps = await page.evaluate(() => Math.round(window.seatviewFps ?? 0))
  console.log(name, c.hash ?? '', view, `fps=${fps}`, errors.length ? errors.slice(0, 4).join('\n   ') : 'no errors')
  await ctx.close()
}
for (const item of list.split(',')) await run(item)
await browser.close()
