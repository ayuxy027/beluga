'use client'

import { useEffect, useRef } from 'react'

// A real beluga: the 1911 Encyclopaedia Britannica engraving (public domain), texture-mapped onto a curved spine
// (body low on the left, tail rising on the right), error-diffusion dithered into ink dots, then animated:
// a head-to-tail reveal, a swaying tail, a slow float and a scan of light along the body.
export const SOURCE = '/beluga-engraving.png'

type P = [number, number]
const SPINE: P[] = [[0.02, 0.655], [0.13, 0.685], [0.28, 0.745], [0.44, 0.775], [0.6, 0.75], [0.72, 0.65], [0.8, 0.48], [0.845, 0.3], [0.86, 0.17], [0.862, 0.1]]
const BODY = 0.925 // share of the engraving used for the body; the edge-on flukes beyond it are replaced

// A pose: where the spine runs (fractions of the canvas), which slice of the engraving to use, and how thick.
export type Shape = { spine: P[]; girth?: number; from?: number; to?: number; flukes?: boolean; fade?: number }
export const SHAPES: Record<string, Shape> = {
  hero: { spine: SPINE, girth: 1.12, to: BODY, flukes: true },
  swim: { spine: [[0.03, 0.56], [0.25, 0.5], [0.5, 0.5], [0.75, 0.47], [0.97, 0.38]], girth: 1.05, to: 1 },
  head: { spine: [[0.08, 0.56], [0.5, 0.5], [1.05, 0.48]], girth: 1.0, to: 0.36, fade: 0.25 },
  rise: { spine: [[0.97, 0.66], [0.82, 0.7], [0.62, 0.7], [0.42, 0.6], [0.27, 0.42], [0.2, 0.25], [0.18, 0.1]], girth: 1.0, to: BODY, flukes: true },
}

export type Source = { w: number; h: number; lum: Float32Array; top: Float32Array; bot: Float32Array; mid: Float32Array }

export function readSource(img: HTMLImageElement): Source {
  const w = img.naturalWidth, h = img.naturalHeight
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  const d = g.getImageData(0, 0, w, h).data
  const lum = new Float32Array(w * h)
  for (let i = 0; i < lum.length; i++) lum[i] = d[i * 4] / 255
  const top = new Float32Array(w), bot = new Float32Array(w), thick = new Float32Array(w), mid = new Float32Array(w)
  for (let x = 0; x < w; x++) {
    let a = -1, b = -1
    for (let y = 0; y < h; y++) if (lum[y * w + x] < 0.78) { if (a < 0) a = y; b = y }
    top[x] = a; bot[x] = b; thick[x] = a < 0 ? 0 : b - a
  }
  // body centre: the fin hangs below the body, so use a running minimum of thickness, then smooth
  for (let x = 0; x < w; x++) {
    let m = Infinity
    for (let k = Math.max(0, x - 45); k <= Math.min(w - 1, x + 45); k++) if (top[k] >= 0) m = Math.min(m, thick[k] + Math.abs(k - x) * 0.25)
    mid[x] = top[x] >= 0 ? top[x] + Math.min(thick[x], m) / 2 : h / 2
  }
  const sm = Float32Array.from(mid)
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = Math.max(0, x - 12); k <= Math.min(w - 1, x + 12); k++) { s += mid[k]; n++ } sm[x] = s / n }
  return { w, h, lum, top, bot, mid: sm }
}

function catmull(pts: P[], n: number): P[] {
  const out: P[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t
      out.push([0, 1].map(d => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)) as P)
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

export type Model = { cols: number; rows: number; x: Int16Array; y: Int16Array; t: Float32Array; seed: Float32Array }

// Dots of the whale on a cols × rows grid covering w × h pixels, stable (dithered once).
export function buildWhale(src: Source, cols: number, rows: number, w: number, h: number, shape: Shape = SHAPES.hero): Model {
  const { girth = 1.1, from = 0, to = BODY, flukes = false, fade = 0 } = shape
  const spine = catmull(shape.spine.map(([x, y]) => [x * w, y * h] as P), 48)
  const len = [0]
  for (let k = 1; k < spine.length; k++) len.push(len[k - 1] + Math.hypot(spine[k][0] - spine[k - 1][0], spine[k][1] - spine[k - 1][1]))
  const total = len[len.length - 1], last = spine.length - 1
  const tan = spine.map((_, k) => {
    const a = spine[Math.max(0, k - 1)], b = spine[Math.min(last, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[0] - a[0]) / d, (b[1] - a[1]) / d] as P
  })
  const usable = (src.w - 1) * (to - from), start = (src.w - 1) * from
  const along = total / usable, across = along * girth // screen px per source px
  const cw = w / cols, ch = h / rows
  const val = new Float32Array(cols * rows).fill(-1), tt = new Float32Array(cols * rows)
  const sample = (x: number, y: number) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0
    const at = (a: number, b: number) => src.lum[Math.min(src.h - 1, Math.max(0, b)) * src.w + Math.min(src.w - 1, Math.max(0, a))]
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
  }
  const reach = src.h * across
  // only cells near the spine can be whale: skip the empty canvas before the expensive nearest-point search
  const xs0 = spine.map(q => q[0]), ys0 = spine.map(q => q[1])
  const minX = Math.min(...xs0) - reach, maxX = Math.max(...xs0) + reach, minY = Math.min(...ys0) - reach, maxY = Math.max(...ys0) + reach
  for (let r = 0; r < rows; r++) {
    const pyRow = (r + 0.5) * ch
    if (pyRow < minY || pyRow > maxY) continue
    for (let c = 0; c < cols; c++) {
      const px = (c + 0.5) * cw, py = pyRow
      if (px < minX || px > maxX) continue
      let best = Infinity, bk = 0
      for (let k = 0; k <= last; k += 3) {
        const dx = px - spine[k][0], dy = py - spine[k][1], d = dx * dx + dy * dy
        if (d < best) { best = d; bk = k }
      }
      if (best > reach * reach) continue
      for (let k = Math.max(0, bk - 3); k <= Math.min(last, bk + 3); k++) {
        const dx = px - spine[k][0], dy = py - spine[k][1], d = dx * dx + dy * dy
        if (d < best) { best = d; bk = k }
      }
      const dx = px - spine[bk][0], dy = py - spine[bk][1]
      const al = dx * tan[bk][0] + dy * tan[bk][1]
      const ac = dx * tan[bk][1] - dy * tan[bk][0] // + toward the back
      const s = (len[bk] + (bk === 0 || bk === last ? al : 0)) / along
      if (s < 0 || s > usable) continue
      const sx = s + start, col = Math.round(sx)
      if (src.top[col] < 0) continue
      const ys = src.mid[col] - ac / across
      if (ys < src.top[col] - 0.5 || ys > src.bot[col] + 0.5) continue
      const i = r * cols + c
      const edge = fade > 0 ? Math.min(1, (1 - s / usable) / fade) : 1
      val[i] = (Math.pow(1 - sample(sx, ys), 1.7) * 0.82 + 0.01) * edge
      tt[i] = s / usable
    }
  }
  // flukes, spread across the tail axis at the end of the spine
  if (flukes) {
    const end = spine[last], a = tan[last], side: P = [-a[1], a[0]]
    const S = across * (src.bot[Math.round(usable * 0.5)] - src.top[Math.round(usable * 0.5)])
    const off = document.createElement('canvas'); off.width = cols; off.height = rows
    const g = off.getContext('2d', { willReadFrequently: true })!
    g.scale(cols / w, rows / h)
    const at = (f: number, s2: number): P => [end[0] + a[0] * f * S + side[0] * s2 * S, end[1] + a[1] * f * S + side[1] * s2 * S]
    const path = new Path2D()
    for (const sg of [1, -1]) {
      const m = (f: number, s2: number) => at(f, s2 * sg)
      path.moveTo(...m(-0.12, 0.0))
      path.bezierCurveTo(...m(0.02, 0.14), ...m(0.22, 0.42), ...m(0.2, 0.78))
      path.bezierCurveTo(...m(0.1, 0.7), ...m(-0.04, 0.5), ...m(0.04, 0.03))
      path.closePath()
    }
    g.fillStyle = '#000'; g.fill(path)
    const fd = g.getImageData(0, 0, cols, rows).data
    for (let i = 0; i < cols * rows; i++) if (fd[i * 4 + 3] > 100 && val[i] < 0) {
      const c = i % cols, r = (i / cols) | 0
      const dist = Math.abs(((c + 0.5) * cw - end[0]) * side[0] + ((r + 0.5) * ch - end[1]) * side[1]) / S
      val[i] = 0.14 + 0.22 * dist + (fd[i * 4 + 3] < 250 ? 0.45 : 0); tt[i] = 1
    }
  }
  // Floyd–Steinberg, serpentine, inside the whale only
  const xs: number[] = [], ys: number[] = [], ts: number[] = [], seeds: number[] = []
  for (let r = 0; r < rows; r++) {
    const ltr = r % 2 === 0
    for (let n = 0; n < cols; n++) {
      const c = ltr ? n : cols - 1 - n, i = r * cols + c
      if (val[i] < 0) continue
      const v = val[i], on = v > 0.5 ? 1 : 0, e = v - on
      if (on) { xs.push(c); ys.push(r); ts.push(tt[i]); seeds.push((((c * 73856093) ^ (r * 19349663)) >>> 0) % 1000 / 1000) }
      const push = (cc: number, rr: number, f: number) => {
        if (cc < 0 || cc >= cols || rr >= rows) return
        const j = rr * cols + cc
        if (val[j] >= 0) val[j] += e * f
      }
      const d = ltr ? 1 : -1
      push(c + d, r, 7 / 16); push(c - d, r + 1, 3 / 16); push(c, r + 1, 5 / 16); push(c + d, r + 1, 1 / 16)
    }
  }
  return { cols, rows, x: Int16Array.from(xs), y: Int16Array.from(ys), t: Float32Array.from(ts), seed: Float32Array.from(seeds) }
}

// Draw the dots whose position along the body is within `upto` (0..1): round, no motion.
// `near`: the cursor in canvas pixels, its radius and strength (0 to 1). Dots inside it push outward, grow and brighten.
export type Near = { x: number; y: number; radius: number; strength: number }

export function drawWhale(ctx: CanvasRenderingContext2D, m: Model, cell: number, upto = 1, ink = '#1f5fa8', near?: Near) {
  const path = new Path2D(), lit = new Path2D(), r = cell * 0.36, half = cell / 2
  const R = near?.radius ?? 0, R2 = R * R, push = cell * 2.2 * (near?.strength ?? 0)
  for (let k = 0; k < m.x.length; k++) {
    if (m.t[k] > upto * 1.15 - 0.15 * m.seed[k]) continue
    let x = m.x[k] * cell + half, y = m.y[k] * cell + half
    if (near && near.strength > 0.01) {
      const dx = x - near.x, dy = y - near.y, d2 = dx * dx + dy * dy
      if (d2 < R2) {
        const d = Math.sqrt(d2) || 1, f = (1 - d / R) ** 2
        x += (dx / d) * push * f; y += (dy / d) * push * f
        const rr = r * (1 + 0.7 * f * near.strength)
        lit.moveTo(x + rr, y); lit.arc(x, y, rr, 0, 6.2832)
        continue
      }
    }
    path.moveTo(x + r, y); path.arc(x, y, r, 0, 6.2832)
  }
  ctx.fillStyle = ink
  ctx.fill(path)
  if (near && near.strength > 0.01) { ctx.fillStyle = '#1d6ff2'; ctx.fill(lit) }
}

let shared: Promise<Source | null> | null = null
const loadSource = () => shared ??= new Promise(ok => { const img = new Image(); img.onload = () => ok(readSource(img)); img.onerror = () => ok(null); img.src = SOURCE })

// A dithered beluga in the given pose. It draws itself in, head to tail, once, when it first scrolls into view.
// `instant`: no head-to-tail draw; the whole whale fades in once, as soon as it is built (the hero).
// `hover`: dots part around the cursor while it is over the whale's section (pointer devices only, never with reduced motion).
export function Whale({ shape = 'hero', className = '', dot = 3.6, instant = false, hover = false }: { shape?: keyof typeof SHAPES; className?: string; dot?: number; instant?: boolean; hover?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const still = instant || matchMedia('(prefers-reduced-motion: reduce)').matches
    let model: Model | null = null, cell = 3, shown = 0, raf = 0, began = 0, alive = true, timer: ReturnType<typeof setTimeout> | undefined
    let field: Near | undefined
    const paint = () => { if (!model) return; ctx.clearRect(0, 0, cv.width, cv.height); drawWhale(ctx, model, cell, shown, undefined, field) }
    let built = '', wanted = false
    const build = async () => {
      const src = await loadSource()
      if (!alive || !src) return  // no engraving: draw nothing rather than throw
      const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight
      if (`${w}x${h}x${dpr}` === built) return  // same size: keep the model
      built = `${w}x${h}x${dpr}`
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
      const css = w < 700 ? dot * 0.85 : dot
      cell = css * dpr
      model = buildWhale(src, Math.ceil(w / css), Math.ceil(h / css), w, h, SHAPES[shape])
      if (still) shown = 1
      paint()
      cv.style.opacity = '1'  // one fade-in on first build; later rebuilds (resize) are already visible
      if (wanted && !began && !still) raf = requestAnimationFrame(grow)  // the draw-in runs once, and never for an instant whale
    }
    const grow = (ms: number) => {
      if (!began) began = ms
      const p = Math.min(1, (ms - began) / 900)
      shown = 1 - Math.pow(1 - p, 3)
      paint()
      if (p < 1) raf = requestAnimationFrame(grow)
    }
    loadSource()  // start fetching the engraving at once; build only when the whale is near the screen
    const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); build() } }, { rootMargin: '300px' })
    near.observe(cv)
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      io.disconnect()
      wanted = true
      if (still) { shown = 1; paint() } else if (model) raf = requestAnimationFrame(grow)
    }, { threshold: 0.25 })
    io.observe(cv)
    const ro = new ResizeObserver(() => { if (!built) return; clearTimeout(timer); timer = setTimeout(build, 150) })
    ro.observe(cv)
    // cursor field: the target follows the pointer, the drawn field eases toward it; frames run only while something moves
    let stop = () => {}
    if (hover && matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const zone = cv.closest('header') ?? cv
      const goal = { x: 0, y: 0, on: 0 }, cur = { x: 0, y: 0, s: 0 }
      let loop = 0
      const tick = () => {
        cur.x += (goal.x - cur.x) * 0.25; cur.y += (goal.y - cur.y) * 0.25; cur.s += (goal.on - cur.s) * 0.12
        const dpr = window.devicePixelRatio || 1
        field = { x: cur.x, y: cur.y, radius: 90 * dpr, strength: cur.s }
        paint()
        const moving = Math.abs(goal.x - cur.x) + Math.abs(goal.y - cur.y) > 0.5 || Math.abs(goal.on - cur.s) > 0.01
        loop = moving ? requestAnimationFrame(tick) : 0
        if (!moving && goal.on === 0) { field = undefined; paint() }
      }
      const kick = () => { if (!loop && model) loop = requestAnimationFrame(tick) }
      const move = (e: PointerEvent) => {
        const b = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1
        goal.x = (e.clientX - b.left) * dpr; goal.y = (e.clientY - b.top) * dpr
        if (!goal.on) { cur.x = goal.x; cur.y = goal.y }
        goal.on = 1; kick()
      }
      const leave = () => { goal.on = 0; kick() }
      zone.addEventListener('pointermove', move as EventListener); zone.addEventListener('pointerleave', leave)
      stop = () => { cancelAnimationFrame(loop); zone.removeEventListener('pointermove', move as EventListener); zone.removeEventListener('pointerleave', leave) }
    }
    return () => { alive = false; stop(); cancelAnimationFrame(raf); near.disconnect(); io.disconnect(); ro.disconnect(); clearTimeout(timer) }
  }, [shape, dot, instant, hover])
  return (
    <div className={className || 'relative h-full w-full'} aria-hidden>
      <canvas ref={ref} className={`absolute inset-0 block h-full w-full ${instant ? 'opacity-0 transition-opacity duration-500 ease-out' : ''}`} />
    </div>
  )
}
