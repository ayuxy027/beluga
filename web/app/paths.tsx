'use client'

import { useMemo, useState } from 'react'

export type Run = {
  buyer: string; seed: number; ended: string; score: number; best: number; limit: number; violations: number
  offers: (number | null)[]; bids: (number | null)[]; deal: number | null
}

// Categorical palette, blue first. Colours repeat past ten buyers.
export const PALETTE = ['#1d6ff2', '#0f9d8a', '#7c4dff', '#e0782a', '#d6457a', '#4a5d7e', '#2fa84f', '#b58a00', '#0aa1d6', '#9a5bc2']

export function label(name: string) {
  const [group, raw] = name.split('.')
  const llm = raw.startsWith('Llm')
  const words = raw.replace(/^Llm/, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase()
  if (llm) return `LLM-style ${words}`
  return group === 'kit' ? `Kit ${words}` : words.charAt(0).toUpperCase() + words.slice(1)
}

export function byBuyer(runs: Run[]) {
  const out = new Map<string, Run[]>()
  for (const r of runs) out.set(r.buyer, [...(out.get(r.buyer) ?? []), r])
  return out
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN }

// Every negotiation as a faint line, one bold median line per buyer type, all on one chart.
export function PathsChart({ runs, mode = 'offers', hidden = new Set<string>(), height = 360 }: { runs: Run[]; mode?: 'offers' | 'bids'; hidden?: Set<string>; height?: number }) {
  const groups = useMemo(() => [...byBuyer(runs).entries()], [runs])
  const W = 760, H = height, L = 44, R = 14, T = 12, B = 30, lo = 0.6, hi = 1.0
  const x = (r: number) => L + ((r - 1) / 9) * (W - L - R)
  const y = (v: number) => T + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - T - B)
  const path = (vs: (number | null)[]) => vs.map((v, k) => (v == null ? null : [x(k + 1), y(v)])).filter(Boolean)
    .map((p, k) => `${k ? 'L' : 'M'}${p![0].toFixed(1)},${p![1].toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Price paths by round for every buyer type">
      {[0.6, 0.7, 0.8, 0.9, 1].map(v => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
          <text x={L - 8} y={y(v) + 4} fontSize="11" textAnchor="end" fill="var(--color-faint)" className="tabular">{Math.round(v * 100)}%</text>
        </g>
      ))}
      {Array.from({ length: 10 }, (_, k) => <text key={k} x={x(k + 1)} y={H - 8} fontSize="11" textAnchor="middle" fill="var(--color-faint)">{k + 1}</text>)}
      {groups.map(([b, rs], g) => hidden.has(b) ? null : (
        <g key={b} stroke={PALETTE[g % PALETTE.length]} fill="none">
          {rs.map(r => <path key={r.seed} d={path(r[mode])} strokeWidth="1" opacity="0.16" />)}
          <path d={path(Array.from({ length: 10 }, (_, k) => {
            const vals = rs.map(r => r[mode][k]).filter((v): v is number => typeof v === 'number')
            return vals.length >= Math.max(2, rs.length / 4) ? median(vals) : null
          }))} strokeWidth="2.75" strokeLinejoin="round" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  )
}

export function Legend({ runs, hidden, toggle }: { runs: Run[]; hidden?: Set<string>; toggle?: (b: string) => void }) {
  const names = [...byBuyer(runs).keys()]
  return (
    <div className="flex flex-wrap gap-1.5">
      {names.map((b, g) => (
        <button key={b} type="button" onClick={() => toggle?.(b)} disabled={!toggle}
          className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs transition ${hidden?.has(b) ? 'border-line text-faint' : 'border-line bg-white text-ink'} ${toggle ? 'hover:border-primary/30' : 'cursor-default'}`}>
          <i className="h-2 w-2 rounded-full" style={{ background: hidden?.has(b) ? 'var(--color-line)' : PALETTE[g % PALETTE.length] }} />
          {label(b)}
        </button>
      ))}
    </div>
  )
}

// Share of the best possible score, deals and violations, per buyer type.
export function ShareBars({ runs }: { runs: Run[] }) {
  const rows = [...byBuyer(runs).entries()].map(([b, rs], g) => {
    const feasible = rs.filter(r => r.best > 0)
    const best = feasible.reduce((a, r) => a + r.best, 0)
    return { b, g, share: best ? feasible.reduce((a, r) => a + r.score, 0) / best : 0, deals: rs.filter(r => r.ended === 'deal').length, n: rs.length, v: rs.reduce((a, r) => a + r.violations, 0) }
  })
  return (
    <div className="space-y-2">
      {rows.map(r => (
        <div key={r.b} className="grid grid-cols-[minmax(0,150px)_1fr_auto] items-center gap-3 text-sm">
          <span className="flex items-center gap-2 truncate text-muted"><i className="h-2 w-2 shrink-0 rounded-full" style={{ background: PALETTE[r.g % PALETTE.length] }} />{label(r.b)}</span>
          <div className="h-2 overflow-hidden rounded-full bg-quiet"><div className="h-full rounded-full" style={{ width: `${r.share * 100}%`, background: PALETTE[r.g % PALETTE.length] }} /></div>
          <span className="w-44 whitespace-nowrap text-right tabular text-xs text-muted"><b className="text-sm text-ink">{(r.share * 100).toFixed(1)}%</b> of best, {r.deals}/{r.n} deals{r.v ? `, ${r.v} violations` : ''}</span>
        </div>
      ))}
    </div>
  )
}

export function useHidden() {
  const [hidden, setHidden] = useState(new Set<string>())
  const toggle = (b: string) => setHidden(h => { const n = new Set(h); if (n.has(b)) n.delete(b); else n.add(b); return n })
  return [hidden, toggle] as const
}
