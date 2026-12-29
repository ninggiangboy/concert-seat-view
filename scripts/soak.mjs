// Three minutes in one seat, reported every 30 s, to see whether a fanless laptop slows down. Usage: node scripts/soak.mjs [baseUrl]
import { chromium } from 'playwright-core'
const [, , base = 'http://localhost:5184/'] = process.argv
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await (await browser.newContext({ viewport: { width: 1470, height: 860 }, deviceScaleFactor: 2 })).newPage()
await page.goto(`${base}#147/7/11`); await page.waitForSelector('.seatbar[data-on="true"]', { timeout: 20000 })
for (let i = 1; i <= 6; i++) {
  const r = await page.evaluate(() => new Promise((d) => { const t = []; let l = performance.now(); const s = l; const f = (n) => { t.push(n - l); l = n; n - s < 29500 ? requestAnimationFrame(f) : d({ fps: t.length / ((n - s) / 1000), p95: t.sort((a, b) => a - b)[Math.floor(t.length * 0.95)], w: document.querySelector('canvas').width, mb: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6) }) }; requestAnimationFrame(f) }))
  console.log(`${i * 30}s: ${r.fps.toFixed(1)} fps, p95 ${r.p95.toFixed(1)} ms, canvas width ${r.w}, heap ${r.mb} MB`)
}
await browser.close()
