// node shot.mjs URL OUT [width] [height] [fullPage] [js-to-run-before]
import { chromium } from 'playwright-core'
import { execSync } from 'node:child_process'
const [url, out, w = '1440', h = '900', full = '1', pre = ''] = process.argv.slice(2)
const exe = execSync("find node_modules/.remotion -name chrome-headless-shell -type f | head -1").toString().trim()
const b = await chromium.launch({ executablePath: exe })
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 })
await p.goto(url, { waitUntil: 'domcontentloaded' })
await p.waitForTimeout(2500)
if (pre) { await p.evaluate(pre); await p.waitForTimeout(9000) }
await p.screenshot({ path: out, fullPage: full === '1' })
await b.close()
