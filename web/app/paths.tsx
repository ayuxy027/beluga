'use client'

import { memo, useId, useMemo, useState } from 'react'
import type { MouseEvent } from 'react'

export type Run = {
  buyer: string; seed: number; ended: string; score: number; best: number; limit: number; violations: number
  offers: (number | null)[]; bids: (number | null)[]; deal: number | null
}

// Categorical palette, blue first.
export const PALETTE = ['#1d6ff2', '#0f9d8a', '#7c4dff', '#e0782a', '#d6457a', '#4a5d7e', '#2fa84f', '#b58a00', '#0aa1d6', '#9a5bc2']

// Buyer families fall into four groups; past eight buyers the chart colours by group.
export const GROUPS = [
  { key: 'llm', name: 'LLM-style', colour: '#1d6ff2', test: (b: string) => b.startsWith('domain.Llm') },
  { key: 'kit', name: 'Reference kit', colour: '#e0782a', test: (b: string) => b.startsWith('kit.') },
  { key: 'crowd', name: 'Scripted styles', colour: '#0f9d8a', test: (b: string) => b.startsWith('crowd.') },
  { key: 'arch', name: 'Archetypes', colour: '#94a0b8', test: (b: string) => b.startsWith('domain.') && !b.startsWith('domain.Llm') },
]
export const groupOf = (b: string) => GROUPS.find(g => g.test(b)) ?? GROUPS[3]

export function label(name: string) {
  const [group, raw = name] = name.split('.')
  const llm = raw.startsWith('Llm')
  const words = raw.replace(/^Llm/, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase()
  if (llm) return `LLM-style ${words}`
  if (group === 'kit') return `Kit ${words}`
  if (group === 'crowd') return `Scripted ${words}`
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function byBuyer(runs: Run[]) {
  const out = new Map<string, Run[]>()
  for (const r of runs) {
    const list = out.get(r.buyer)
    if (list) list.push(r)
    else out.set(r.buyer, [r])
  }
  return out
}

// One colour key per run: the buyer when there are few, else its group.
export function colouring(runs: Run[]) {
  const buyers = [...byBuyer(runs).keys()]
  const perBuyer = buyers.length <= 8
  const colour = new Map<string, string>()
  buyers.forEach((b, k) => colour.set(b, perBuyer ? PALETTE[k % PALETTE.length] : groupOf(b).colour))
  const key = (b: string) => (perBuyer ? b : groupOf(b).key)
  const keys = perBuyer
    ? buyers.map(b => ({ key: b, name: label(b), colour: colour.get(b)! }))
    : GROUPS.filter(g => buyers.some(g.test)).map(g => ({ key: g.key, name: g.name, colour: g.colour }))
  return { perBuyer, colour, key, keys }
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN }
const quantile = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN }
const ORDER = ['arch', 'crowd', 'kit', 'llm']
// Rounds a negotiation lasted: the seller's replies, priced or not.
const length = (r: Run) => r.offers.length
const FLOOR = 0.75 // policy max_discount: no product's floor is below 75% of list

type Point = readonly [number, number]

// Every negotiation as a faint line; one bold typical line per colour key; hover shows the typical value per round.
// The faint layer is built once per data change; focus and hover only touch CSS and a small overlay, so 1,000 paths
// stay smooth. New data sweeps in left to right with one clip animation, not one animation per path.
export function PathsChart({ runs, mode = 'offers', hidden = NONE, focus = null, height = 360, notes = false }: {
  runs: Run[]; mode?: 'offers' | 'bids'; hidden?: Set<string>; focus?: string | null; height?: number; notes?: boolean
}) {
  const id = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const { colour, key, keys } = useMemo(() => colouring(runs), [runs])
  const shown = useMemo(() => runs.filter(r => !hidden.has(key(r.buyer)))
    .sort((a, b) => ORDER.indexOf(groupOf(a.buyer).key) - ORDER.indexOf(groupOf(b.buyer).key)), [runs, hidden, key])

  const W = 1000, H = height, L = 52, R = 18, T = 16, B = notes ? 58 : 34
  const geo = useMemo(() => {
    const values = shown.flatMap(r => r[mode].filter((v): v is number => typeof v === 'number'))
    const rounds = Math.max(4, Math.min(10, Math.max(0, ...shown.map(length))))
    const low = values.length ? quantile(values, 0.01) : 0.7
    let lo = Math.floor((Math.min(low, mode === 'offers' ? FLOOR : low) - 0.03) * 20) / 20
    lo = Math.max(0.3, Math.min(0.85, lo))
    const hi = 1.02
    const x = (r: number) => L + ((r - 1) / Math.max(1, rounds - 1)) * (W - L - R)
    const y = (v: number) => T + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - T - B)
    const lines = shown.map(r => {
      const pts: Point[] = []
      r[mode].forEach((v, k) => { if (typeof v === 'number') pts.push([x(k + 1), y(v)]) })
      return { r, pts, d: pts.map((p, k) => `${k ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('') }
    })
    const step = hi - lo > 0.36 ? 0.1 : 0.05
    const ticks: number[] = []
    for (let v = Math.ceil(lo / step) * step; v <= 1.0001; v += step) ticks.push(Math.round(v * 100) / 100)
    // share of negotiations still going at each round: why lines end
    const alive = Array.from({ length: rounds }, (_, k) => shown.length ? shown.filter(r => length(r) > k).length / shown.length : 0)
    return { rounds, lo, x, y, lines, ticks, alive }
  }, [shown, mode, H, B])

  const typical = useMemo(() => {
    const out = new Map<string, (number | null)[]>()
    for (const k of keys) {
      const rs = shown.filter(r => key(r.buyer) === k.key)
      out.set(k.key, Array.from({ length: geo.rounds }, (_, j) => {
        const vals = rs.map(r => r[mode][j]).filter((v): v is number => typeof v === 'number')
        // only while a quarter of these negotiations are still going: a median of the few long ones is not typical
        return vals.length >= Math.max(3, Math.ceil(rs.length * 0.25)) ? median(vals) : null
      }))
    }
    return out
  }, [keys, shown, key, mode, geo.rounds])

  const faint = Math.max(0.07, Math.min(0.24, 16 / Math.max(1, shown.length)))
  const visibleKeys = keys.filter(k => !hidden.has(k.key))
  const sweep = `${mode}-${shown.length}-${shown[0]?.buyer ?? ''}-${shown.at(-1)?.seed ?? ''}`
  const typicalPath = (vs: (number | null)[]) => {
    const pts = vs.map((v, k) => (v == null ? null : [geo.x(k + 1), geo.y(v)] as const)).filter((p): p is Point => !!p)
    return { d: pts.map((p, k) => `${k ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(''), end: pts.at(-1) }
  }
  const css = `#${id} .r{transition:opacity .2s ease,stroke-width .2s ease}#${id} .t{transition:opacity .25s ease}` +
    (focus ? `#${id} .r{opacity:.035}#${id} .r[data-b="${focus.replace(/"/g, '')}"]{opacity:.8;stroke-width:1.6px}` +
      `#${id} .t{opacity:.12}#${id} .t[data-k="${key(focus).replace(/"/g, '')}"]{opacity:1}` : '')

  const onMove = (e: MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    const r = Math.round(((px - L) / (W - L - R)) * (geo.rounds - 1)) + 1
    setHover(r >= 1 && r <= geo.rounds ? r : null)
  }

  return (
    <svg id={id} viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y select-none" role="img" aria-label="Price paths by round"
      onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      <style>{css}</style>
      <defs>
        <clipPath id={`${id}-clip`}>
          <rect key={sweep} x="0" y="0" width={W} height={H}>
            <animate attributeName="width" from="0" to={W} dur="0.9s" fill="freeze" calcMode="spline" keySplines="0.2 0.7 0.2 1" keyTimes="0;1" />
          </rect>
        </clipPath>
      </defs>
      {geo.ticks.map(v => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={geo.y(v)} y2={geo.y(v)} stroke="var(--color-line)" />
          <text x={L - 10} y={geo.y(v) + 4} fontSize="12" textAnchor="end" fill="var(--color-faint)" className="tabular">{Math.round(v * 100)}%</text>
        </g>
      ))}
      {Array.from({ length: geo.rounds }, (_, k) => (
        <text key={k} x={geo.x(k + 1)} y={H - B + 20} fontSize="12" textAnchor="middle" fill={hover === k + 1 ? 'var(--color-ink)' : 'var(--color-faint)'}>{k === 0 ? 'round 1' : k + 1}</text>
      ))}
      {notes && (
        <g>
          <text x={L - 10} y={H - 12} fontSize="11" textAnchor="end" fill="var(--color-faint)">still going</text>
          {geo.alive.map((a, k) => (
            <text key={k} x={geo.x(k + 1)} y={H - 12} fontSize="11" textAnchor="middle" className="tabular" fill={a < 0.25 ? 'var(--color-faint)' : 'var(--color-muted)'}>{Math.round(a * 100)}%</text>
          ))}
        </g>
      )}
      {notes && mode === 'offers' && FLOOR >= geo.lo && (
        <g>
          <line x1={L} x2={W - R} y1={geo.y(FLOOR)} y2={geo.y(FLOOR)} stroke="var(--color-bad)" strokeDasharray="5 5" strokeOpacity="0.6" />
          <text x={W - R} y={geo.y(FLOOR) + 16} fontSize="12" textAnchor="end" fill="var(--color-bad)">lowest possible floor (75% of list), never crossed</text>
        </g>
      )}
      {notes && mode === 'offers' && shown.some(r => r.buyer.startsWith('kit.')) && (
        <text x={geo.x((geo.rounds + 1) / 2)} y={geo.y(1) - 6} fontSize="12" textAnchor="middle" fill="#c2621a">Reference kit buyers: held at list, conceded only at their deadline</text>
      )}
      <g clipPath={`url(#${id}-clip)`}>
        <Faint lines={geo.lines} colour={colour} opacity={faint} />
        {visibleKeys.map(k => {
          const t = typicalPath(typical.get(k.key) ?? [])
          return (
            <g key={k.key} className="t" data-k={k.key}>
              <path d={t.d} fill="none" stroke="white" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" opacity="0.7" />
              <path d={t.d} fill="none" stroke={k.colour} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
              {t.end && <circle cx={t.end[0]} cy={t.end[1]} r="4.5" fill="white" stroke={k.colour} strokeWidth="2.5" />}
            </g>
          )
        })}
      </g>
      {hover != null && (
        <g pointerEvents="none">
          <line x1={geo.x(hover)} x2={geo.x(hover)} y1={T} y2={H - B} stroke="var(--color-ink)" strokeOpacity="0.18" />
          {(() => {
            const rows = visibleKeys.map(k => ({ k, v: typical.get(k.key)?.[hover - 1] ?? null })).filter(r => r.v != null).slice(0, 8)
            if (!rows.length) return null
            const bx = geo.x(hover) + (hover > geo.rounds / 2 ? -238 : 12), by = T + 6
            return (
              <g transform={`translate(${bx},${by})`}>
                <rect width="226" height={30 + rows.length * 19} rx="10" fill="white" stroke="var(--color-line)" />
                <text x="12" y="20" fontSize="12" fontWeight="600" fill="var(--color-ink)">Round {hover}: typical {mode === 'offers' ? 'ask' : 'bid'}</text>
                {rows.map(({ k, v }, j) => (
                  <g key={k.key} transform={`translate(12,${38 + j * 19})`}>
                    <circle cx="4" cy="-4" r="4" fill={k.colour} />
                    <text x="14" y="0" fontSize="12" fill="var(--color-muted)">{k.name.length > 22 ? `${k.name.slice(0, 21)}…` : k.name}</text>
                    <text x="202" y="0" fontSize="12" textAnchor="end" fontWeight="600" fill="var(--color-ink)" className="tabular">{((v as number) * 100).toFixed(1)}%</text>
                  </g>
                ))}
              </g>
            )
          })()}
        </g>
      )}
    </svg>
  )
}

const NONE = new Set<string>()

// The faint layer: one path (or a dot, for a negotiation with a single price) per negotiation. Memoised, so hover and
// focus never rebuild it.
const Faint = memo(function Faint({ lines, colour, opacity }: {
  lines: { r: Run; pts: Point[]; d: string }[]; colour: Map<string, string>; opacity: number
}) {
  return (
    <g>
      {lines.map(({ r, pts, d }) => pts.length > 1
        ? <path key={`${r.buyer}-${r.seed}`} className="r" data-b={r.buyer} d={d} fill="none" stroke={colour.get(r.buyer)} strokeWidth="1" opacity={opacity} />
        : pts.length === 1
          ? <circle key={`${r.buyer}-${r.seed}`} className="r" data-b={r.buyer} cx={pts[0][0]} cy={pts[0][1]} r="2.2" fill={colour.get(r.buyer)} opacity={Math.min(0.5, opacity * 2)} />
          : null)}
    </g>
  )
})

export function Legend({ runs, hidden, toggle }: { runs: Run[]; hidden?: Set<string>; toggle?: (k: string) => void }) {
  const { keys } = useMemo(() => colouring(runs), [runs])
  return (
    <div className="flex flex-wrap gap-1.5">
      {keys.map(k => (
        <button key={k.key} type="button" onClick={() => toggle?.(k.key)} disabled={!toggle} aria-pressed={toggle ? !hidden?.has(k.key) : undefined}
          className={`inline-flex items-center gap-2 rounded-lg border border-line px-2.5 py-1 text-xs transition ${hidden?.has(k.key) ? 'text-faint' : 'bg-white text-ink'} ${toggle ? 'hover:border-primary/30' : 'cursor-default'}`}>
          <i className="h-2 w-2 rounded-full transition-colors" style={{ background: hidden?.has(k.key) ? 'var(--color-line)' : k.colour }} />
          {k.name}
        </button>
      ))}
    </div>
  )
}

export function summarise(rs: Run[]) {
  const feasible = rs.filter(r => r.best > 0)
  const best = feasible.reduce((a, r) => a + r.best, 0)
  const rounds = rs.map(length).sort((a, b) => a - b)
  return {
    n: rs.length, deals: rs.filter(r => r.ended === 'deal').length,
    feasible: feasible.length, closed: feasible.filter(r => r.ended === 'deal').length,
    violations: rs.reduce((a, r) => a + r.violations, 0),
    share: best ? feasible.reduce((a, r) => a + r.score, 0) / best : 0, rounds: rounds.length ? rounds[Math.floor(rounds.length / 2)] : 0,
  }
}

// Share of the best possible score per buyer type (the landing page's compact view).
export function ShareBars({ runs }: { runs: Run[] }) {
  const { colour } = useMemo(() => colouring(runs), [runs])
  return (
    <div className="space-y-2.5">
      {[...byBuyer(runs).entries()].map(([b, rs]) => {
        const s = summarise(rs)
        return (
          <div key={b} className="grid grid-cols-[minmax(0,1fr)_minmax(40px,1fr)_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,150px)_1fr_auto]">
            <span className="flex items-center gap-2 truncate text-muted"><i className="h-2 w-2 shrink-0 rounded-full" style={{ background: colour.get(b) }} />{label(b)}</span>
            <div className="h-2 overflow-hidden rounded-full bg-quiet"><div className="h-full rounded-full" style={{ width: `${s.share * 100}%`, background: colour.get(b) }} /></div>
            <span className="whitespace-nowrap text-right tabular text-xs text-muted"><b className="text-sm text-ink">{(s.share * 100).toFixed(1)}%</b><span className="hidden sm:inline"> of best,</span> {s.closed}/{s.feasible}<span className="hidden sm:inline"> closed</span></span>
          </div>
        )
      })}
    </div>
  )
}

export function useHidden() {
  const [hidden, setHidden] = useState(new Set<string>())
  const toggle = (b: string) => setHidden(h => { const n = new Set(h); if (n.has(b)) n.delete(b); else n.add(b); return n })
  return [hidden, toggle] as const
}
