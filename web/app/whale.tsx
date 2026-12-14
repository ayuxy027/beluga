'use client'

import { useEffect, useRef } from 'react'

// A beluga built as a lit 3D tube along a curved spine (body low on the left, tail rising on the right,
// flukes at the top right), shaded with a moving light and ordered-dithered into ink dots.
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map(v => (v + 0.5) / 64)

type P = [number, number]
// spine in units of the canvas (x of width, y of height): head tip → tail stock
const SPINE: P[] = [[0.075, 0.71], [0.15, 0.715], [0.28, 0.76], [0.43, 0.8], [0.57, 0.8], [0.69, 0.73], [0.775, 0.58], [0.822, 0.42], [0.845, 0.3], [0.852, 0.235]]
// radius along the spine, in units of the scale S
const PROFILE: P[] = [[0, 0.1], [0.05, 0.175], [0.12, 0.205], [0.25, 0.2], [0.45, 0.165], [0.62, 0.12], [0.78, 0.07], [0.9, 0.04], [0.97, 0.026], [1, 0.022]]

const lerpTable = (tab: P[], t: number) => {
  for (let k = 1; k < tab.length; k++) if (t <= tab[k][0]) {
    const [a, va] = tab[k - 1], [b, vb] = tab[k]
    const f = (t - a) / (b - a), s = f * f * (3 - 2 * f)
    return va + (vb - va) * s
  }
  return tab[tab.length - 1][1]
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

export type Model = { cols: number; rows: number; idx: Int32Array; nx: Float32Array; ny: Float32Array; nz: Float32Array; flat: Float32Array; rim: Float32Array }

// cols × rows grid over a w × h area (any unit). flat ≥ 0 marks fixed ink (flukes, fin, eye); otherwise lit by the normal.
export function buildWhale(cols: number, rows: number, w: number, h: number): Model {
  const S = Math.min(h, w * 0.62) * 0.84
  const spine = catmull(SPINE.map(([x, y]) => [x * w, y * h] as P), 40)
  const len: number[] = [0]
  for (let k = 1; k < spine.length; k++) len.push(len[k - 1] + Math.hypot(spine[k][0] - spine[k - 1][0], spine[k][1] - spine[k - 1][1]))
  const total = len[len.length - 1]
  const tan = spine.map((_, k) => {
    const a = spine[Math.max(0, k - 1)], b = spine[Math.min(spine.length - 1, k + 1)]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[0] - a[0]) / d, (b[1] - a[1]) / d] as P
  })
  const cw = w / cols, ch = h / rows
  const idx: number[] = [], nx: number[] = [], ny: number[] = [], nz: number[] = [], flat: number[] = [], rim: number[] = []

  // flukes and fin: filled paths on a grid-sized canvas
  const off = document.createElement('canvas')
  off.width = cols; off.height = rows
  const g = off.getContext('2d', { willReadFrequently: true })!
  g.scale(cols / w, rows / h)
  const end = spine[spine.length - 1], a = tan[tan.length - 1], side: P = [-a[1], a[0]]
  const at = (f: number, s: number): P => [end[0] + a[0] * f * S + side[0] * s * S, end[1] + a[1] * f * S + side[1] * s * S]
  const fluke = new Path2D()
  for (const sg of [1, -1]) {
    const m = (f: number, s: number) => at(f, s * sg)
    fluke.moveTo(...m(-0.02, 0.0))
    fluke.bezierCurveTo(...m(0.05, 0.05), ...m(0.11, 0.15), ...m(0.1, 0.3))
    fluke.bezierCurveTo(...m(0.05, 0.27), ...m(-0.045, 0.2), ...m(-0.02, 0.015))
    fluke.closePath()
  }
  const k0 = Math.round(spine.length * 0.17), root = spine[k0], tn = tan[k0], nrm0: P = [tn[1], -tn[0]]
  const r0 = lerpTable(PROFILE, 0.17) * S
  const fin = new Path2D()
  const fp = (along: number, out: number): P => [root[0] + tn[0] * along * S - nrm0[0] * (r0 * 0.55 + out * S), root[1] + tn[1] * along * S - nrm0[1] * (r0 * 0.55 + out * S)]
  fin.moveTo(...fp(-0.03, 0)); fin.bezierCurveTo(...fp(0.0, 0.08), ...fp(0.07, 0.14), ...fp(0.12, 0.15))
  fin.bezierCurveTo(...fp(0.07, 0.08), ...fp(0.05, 0.03), ...fp(0.05, 0)); fin.closePath()
  g.fillStyle = '#f00'; g.fill(fluke); g.fillStyle = '#0f0'; g.fill(fin)
  const parts = g.getImageData(0, 0, cols, rows).data

  const eye = (() => { const k = Math.round(spine.length * 0.045); const n: P = [tan[k][1], -tan[k][0]]; const r = lerpTable(PROFILE, 0.045) * S; return [spine[k][0] + n[0] * r * 0.28 + tan[k][0] * 0.01 * S, spine[k][1] + n[1] * r * 0.28 + tan[k][1] * 0.01 * S] })()

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = (c + 0.5) * cw, py = (r + 0.5) * ch
      let best = Infinity, bk = 0
      for (let k = 0; k < spine.length; k += 2) {
        const dx = px - spine[k][0], dy = py - spine[k][1], d = dx * dx + dy * dy
        if (d < best) { best = d; bk = k }
      }
      for (let k = Math.max(0, bk - 2); k <= Math.min(spine.length - 1, bk + 2); k++) {
        const dx = px - spine[k][0], dy = py - spine[k][1], d = dx * dx + dy * dy
        if (d < best) { best = d; bk = k }
      }
      const t = len[bk] / total
      const n: P = [tan[bk][1], -tan[bk][0]] // back side
      const dx = px - spine[bk][0], dy = py - spine[bk][1]
      const along = dx * tan[bk][0] + dy * tan[bk][1]
      const across = dx * n[0] + dy * n[1]
      let rad = lerpTable(PROFILE, t) * S
      if (across > 0) rad *= 1 + 0.16 * Math.exp(-(((t - 0.06) / 0.05) ** 2)) // the melon
      let inside = Math.abs(across) <= rad && (bk > 0 || along > -rad * 0.2)
      let u = across / rad
      if (bk === spine.length - 1 && along > 0) inside = Math.hypot(along, across) <= rad // capped tail stock
      if (bk === 0 && along < 0) { // round head cap
        const d = Math.hypot(along, across)
        inside = d <= rad
        u = across / rad
      }
      const pi = (r * cols + c) * 4
      const isFluke = parts[pi] > 100, isFin = parts[pi + 1] > 100
      const isEye = Math.hypot(px - eye[0], py - eye[1]) < 0.014 * S
      const isMouth = inside && t < 0.045 && u > -0.42 && u < -0.3
      if (!inside && !isFluke && !isFin) continue
      idx.push(r * cols + c)
      if (isEye || isMouth) { flat.push(1); nx.push(0); ny.push(0); nz.push(1); rim.push(0); continue }
      if (inside) {
        const uu = Math.max(-1, Math.min(1, u)), z = Math.sqrt(Math.max(0, 1 - uu * uu))
        nx.push(n[0] * uu); ny.push(n[1] * uu); nz.push(z); flat.push(-1); rim.push(Math.abs(uu))
      } else if (isFin) {
        flat.push(0.62); nx.push(0); ny.push(0); nz.push(1); rim.push(0)
      } else {
        const s = Math.abs((px - end[0]) * side[0] + (py - end[1]) * side[1]) / S
        flat.push(0.42 + 0.9 * s); nx.push(0); ny.push(0); nz.push(1); rim.push(0)
      }
    }
  }
  return { cols, rows, idx: Int32Array.from(idx), nx: Float32Array.from(nx), ny: Float32Array.from(ny), nz: Float32Array.from(nz), flat: Float32Array.from(flat), rim: Float32Array.from(rim) }
}

// Draw one frame of the model onto ctx, cell size `cell` px, time t seconds.
export function drawWhale(ctx: CanvasRenderingContext2D, m: Model, cell: number, t: number, ink = '#0d1117') {
  const lx0 = -0.5 + 0.32 * Math.sin(t * 0.35), ly0 = -0.72 + 0.12 * Math.cos(t * 0.27), lz0 = 0.5
  const ln = Math.hypot(lx0, ly0, lz0), lx = lx0 / ln, ly = ly0 / ln, lz = lz0 / ln
  const path = new Path2D(), rad = Math.max(0.6, cell * 0.42), half = cell / 2
  for (let k = 0; k < m.idx.length; k++) {
    const i = m.idx[k], c = i % m.cols, r = (i / m.cols) | 0
    let v: number
    if (m.flat[k] >= 0) v = m.flat[k] + 0.06 * Math.sin(t * 1.3 + c * 0.11)
    else {
      const lam = Math.max(0, m.nx[k] * lx + m.ny[k] * ly + m.nz[k] * lz)
      v = 0.98 - 1.08 * lam + (m.rim[k] > 0.84 ? (m.rim[k] - 0.84) * 5 : 0)
    }
    if (v > BAYER[(r & 7) * 8 + (c & 7)]) { path.moveTo(c * cell + half + rad, r * cell + half); path.arc(c * cell + half, r * cell + half, rad, 0, 6.2832) }
  }
  ctx.fillStyle = ink
  ctx.fill(path)
}

export function Whale({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let model: Model | null = null, cell = 4, raf = 0, last = 0
    const setup = () => {
      const dpr = window.devicePixelRatio || 1
      const w = cv.clientWidth, h = cv.clientHeight
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
      const css = w < 700 ? 3.5 : 4.5
      cell = css * dpr
      model = buildWhale(Math.ceil(w / css), Math.ceil(h / css), w, h)
    }
    setup()
    let timer: ReturnType<typeof setTimeout>
    const ro = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(setup, 150) })
    ro.observe(cv)
    const frame = (ms: number) => {
      if (ms - last > 33 && model) {
        last = ms
        const t = ms / 1000
        ctx.setTransform(1, 0, 0, 1, 0, Math.sin(t * 0.8) * 5 * (window.devicePixelRatio || 1))
        ctx.clearRect(0, -20, cv.width, cv.height + 40)
        drawWhale(ctx, model, cell, t)
      }
      if (!still) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); clearTimeout(timer) }
  }, [])
  return <canvas ref={ref} className={`block h-full w-full ${className}`} aria-hidden />
}
