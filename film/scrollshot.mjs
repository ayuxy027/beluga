// node scrollshot.mjs URL OUT : scrolls slowly to the bottom so scroll-triggered animations play, then a full-page shot
import { chromium } from 'playwright-core'
import { execSync } from 'node:child_process'
const [url, out] = process.argv.slice(2)
const exe = execSync("find node_modules/.remotion -name chrome-headless-shell -type f | head -1").toString().trim()
const b = await chromium.launch({ executablePath: exe })
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
await p.goto(url, { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(2500)
const before = await p.evaluate(() => document.querySelector('#results figure div[style*="width"]')?.getAttribute('style') ?? 'n/a')
for (let y = 0; y < 14000; y += 450) { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(260) }
await p.waitForTimeout(2500)
await p.screenshot({ path: out, fullPage: true })
console.log('share bar before scrolling:', before)
await b.close()
