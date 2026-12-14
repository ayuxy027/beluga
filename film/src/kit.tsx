import type { CSSProperties, ReactNode } from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AbsoluteFill, continueRender, delayRender, Easing, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { C, mono, sans } from './theme'
import { buildWhale, drawWhale, readSource } from './whale'
import type { Model } from './whale'

export const ease = Easing.bezier(0.65, 0, 0.35, 1)
export const out = Easing.bezier(0.2, 0.7, 0.2, 1)

// value at frame f from keyframes [[frame, value], ...]
export function track(f: number, keys: [number, number][], e = ease) {
  return interpolate(f, keys.map(k => k[0]), keys.map(k => k[1]), { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: e })
}
export const fade = (f: number, a: number, b = a + 14) => interpolate(f, [a, b], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: out })

// Camera: keys are [frame, centreX, centreY, scale] in 1920×1080 scene space.
export function Camera({ keys, children }: { keys: [number, number, number, number][]; children: ReactNode }) {
  const f = useCurrentFrame()
  const cx = track(f, keys.map(k => [k[0], k[1]])), cy = track(f, keys.map(k => [k[0], k[2]])), s = track(f, keys.map(k => [k[0], k[3]]))
  return (
    <AbsoluteFill style={{ transformOrigin: '0 0', transform: `translate(${960 - cx * s}px, ${540 - cy * s}px) scale(${s})` }}>
      {children}
    </AbsoluteFill>
  )
}

// Cursor: keys [frame, x, y]; clicks at frames.
export function Cursor({ keys, clicks = [] }: { keys: [number, number, number][]; clicks?: number[] }) {
  const f = useCurrentFrame()
  const x = track(f, keys.map(k => [k[0], k[1]])), y = track(f, keys.map(k => [k[0], k[2]]))
  const press = clicks.some(c => f >= c && f < c + 6)
  return (
    <>
      {clicks.map(c => {
        const p = interpolate(f, [c, c + 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
        if (f < c || p >= 1) return null
        return <div key={c} style={{ position: 'absolute', left: x - 30 * p, top: y - 30 * p, width: 60 * p, height: 60 * p, borderRadius: '50%', border: `2px solid ${C.accent}`, opacity: 1 - p }} />
      })}
      <svg width="30" height="30" viewBox="0 0 24 24" style={{ position: 'absolute', left: x - 4, top: y - 2, transform: `scale(${press ? 0.85 : 1})`, filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.25))' }}>
        <path d="M4 2l15 11-7 1.2L8.6 21z" fill={C.ink} stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </>
  )
}

export function WhaleCanvas({ w, h, cell, style, }: { w: number; h: number; cell: number; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [model, setModel] = useState<Model | null>(null)
  const [handle] = useState(() => delayRender('whale'))
  useEffect(() => {
    const img = new Image()
    img.onload = () => { setModel(buildWhale(readSource(img), Math.ceil(w / cell), Math.ceil(h / cell), w, h)); continueRender(handle) }
    img.src = staticFile('beluga-engraving.png')
  }, [w, h, cell, handle])
  useLayoutEffect(() => {
    if (!model) return
    const ctx = ref.current!.getContext('2d')!
    ctx.clearRect(0, 0, w, h)
    drawWhale(ctx, model, cell)
  }, [model, w, h, cell])
  return <canvas ref={ref} width={w} height={h} style={{ position: 'absolute', ...style }} />
}

export function Words({ text, start, size, weight = 600, color = C.ink, stagger = 4, style }: { text: string; start: number; size: number; weight?: number; color?: string; stagger?: number; style?: CSSProperties }) {
  const f = useCurrentFrame()
  return (
    <div style={{ fontFamily: sans, fontSize: size, fontWeight: weight, letterSpacing: '-0.05em', lineHeight: 0.95, color, ...style }}>
      {text.split(' ').map((w, k) => {
        const p = fade(f, start + k * stagger, start + k * stagger + 16)
        return <span key={k} style={{ display: 'inline-block', marginRight: '0.22em', opacity: p, transform: `translateY(${(1 - p) * 0.35}em)` }}>{w}</span>
      })}
    </div>
  )
}

export const Eyebrow = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <div style={{ fontSize: 24, fontWeight: 500, color: C.muted, ...style }}>{children}</div>
)

export function Scene({ dur, children }: { dur: number; children: ReactNode }) {
  const f = useCurrentFrame()
  const o = Math.min(fade(f, 0, 10), 1 - fade(f, dur - 10, dur))
  return <AbsoluteFill style={{ background: C.paper, opacity: o, fontFamily: sans, color: C.ink }}>{children}</AbsoluteFill>
}
