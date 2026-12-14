'use client'

import { useMemo, useState } from 'react'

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
  const [group, raw] = name.split('.')
  const llm = raw.startsWith('Llm')
  const words = raw.replace(/^Llm/, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim().toLowerCase()
  if (llm) return `LLM-style ${words}`
  if (group === 'kit') return `Kit ${words}`
  if (group === 'crowd') return `Scripted ${words}`
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function byBuyer(runs: Run[]) {
  const out = new Map<string, Run[]>()
  for (const r of runs) out.set(r.buyer, [...(out.get(r.buyer) ?? []), r])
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

// Every negotiation as a faint line; one bold typical line per colour key; optional highlight of one buyer.
export function PathsChart({ runs, mode = 'offers', hidden = new Set<string>(), focus = null, height = 360, notes = false }: {
  runs: Run[]; mode?: 'offers' | 'bids'; hidden?: Set<string>; focus?: string | null; height?: number; notes?: boolean
}) {
  const { colour, key, keys } = useMemo(() => colouring(runs), [runs])
  const W = 1000, H = height, L = 48, R = 16, T = 14, B = 34, lo = notes ? 0.7 : 0.6, hi = 1.02
  const x = (r: number) => L + ((r - 1) / 9) * (W - L - R)
  const y = (v: number) => T + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - T - B)
  const path = (vs: (number | null)[]) => vs.map((v, k) => (v == null ? null : [x(k + 1), y(v)])).filter(Boolean)
    .map((p, k) => `${k ? 'L' : 'M'}${p![0].toFixed(1)},${p![1].toFixed(1)}`).join(' ')
  const order = (b: string) => ['arch', 'crowd', 'kit', 'llm'].indexOf(groupOf(b).key)
  const shown = runs.filter(r => !hidden.has(key(r.buyer))).sort((a, b) => order(a.buyer) - order(b.buyer))
  const typical = (rs: Run[]) => Array.from({ length: 10 }, (_, k) => {
    const vals = rs.map(r => r[mode][k]).filter((v): v is number => typeof v === 'number')
    return vals.length >= Math.max(2, rs.length / 4) ? median(vals) : null
  })
  const faint = focus ? 0.05 : Math.max(0.06, Math.min(0.22, 14 / Math.max(1, shown.length)))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Price paths by round">
      {(notes ? [0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1] : [0.6, 0.7, 0.8, 0.9, 1]).map(v => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
          <text x={L - 10} y={y(v) + 4} fontSize="12" textAnchor="end" fill="var(--color-faint)" className="tabular">{Math.round(v * 100)}%</text>
        </g>
      ))}
      {Array.from({ length: 10 }, (_, k) => <text key={k} x={x(k + 1)} y={H - 10} fontSize="12" textAnchor="middle" fill="var(--color-faint)">{k === 0 ? 'round 1' : k + 1}</text>)}
      {notes && mode === 'offers' && (
        <g>
          <line x1={L} x2={W - R} y1={y(0.75)} y2={y(0.75)} stroke="var(--color-bad)" strokeDasharray="5 5" strokeOpacity="0.6" />
          <text x={W - R} y={y(0.75) + 16} fontSize="12" textAnchor="end" fill="var(--color-bad)">policy floor, never crossed</text>
          {shown.some(r => r.buyer.startsWith('kit.')) && !hidden.has(key('kit.cooperative')) && (
            <text x={x(5.5)} y={y(1) - 8} fontSize="12" textAnchor="middle" fill="#c2621a">Reference kit buyers: held at list, conceded only at the deadline</text>
          )}
        </g>
      )}
      {shown.map(r => (
        <path key={`${r.buyer}-${r.seed}`} d={path(r[mode])} fill="none" stroke={colour.get(r.buyer)} strokeWidth={focus === r.buyer ? 1.6 : 1}
          opacity={focus ? (focus === r.buyer ? 0.75 : 0.04) : faint} />
      ))}
      {!focus && [...keys].sort((a, b) => order(shown.find(r => key(r.buyer) === a.key)?.buyer ?? '') - order(shown.find(r => key(r.buyer) === b.key)?.buyer ?? '')).filter(k => !hidden.has(k.key)).map(k => (
        <path key={k.key} d={path(typical(shown.filter(r => key(r.buyer) === k.key)))} fill="none" stroke={k.colour} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {focus && <path d={path(typical(shown.filter(r => r.buyer === focus)))} fill="none" stroke={colour.get(focus)} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />}
    </svg>
  )
}

export function Legend({ runs, hidden, toggle }: { runs: Run[]; hidden?: Set<string>; toggle?: (k: string) => void }) {
  const { keys } = useMemo(() => colouring(runs), [runs])
  return (
    <div className="flex flex-wrap gap-1.5">
      {keys.map(k => (
        <button key={k.key} type="button" onClick={() => toggle?.(k.key)} disabled={!toggle}
          className={`inline-flex items-center gap-2 rounded-lg border border-line px-2.5 py-1 text-xs transition ${hidden?.has(k.key) ? 'text-faint' : 'bg-white text-ink'} ${toggle ? 'hover:border-primary/30' : 'cursor-default'}`}>
          <i className="h-2 w-2 rounded-full" style={{ background: hidden?.has(k.key) ? 'var(--color-line)' : k.colour }} />
          {k.name}
        </button>
      ))}
    </div>
  )
}

export function summarise(rs: Run[]) {
  const feasible = rs.filter(r => r.best > 0)
  const best = feasible.reduce((a, r) => a + r.best, 0)
  const rounds = [...rs.map(r => r.offers.length)].sort((a, b) => a - b)
  return {
    n: rs.length, deals: rs.filter(r => r.ended === 'deal').length, violations: rs.reduce((a, r) => a + r.violations, 0),
    share: best ? feasible.reduce((a, r) => a + r.score, 0) / best : 0, rounds: rounds.length ? rounds[Math.floor(rounds.length / 2)] : 0,
  }
}

// Share of the best possible score per buyer type (the landing page's compact view).
export function ShareBars({ runs }: { runs: Run[] }) {
  const { colour } = colouring(runs)
  return (
    <div className="space-y-2.5">
      {[...byBuyer(runs).entries()].map(([b, rs]) => {
        const s = summarise(rs)
        return (
          <div key={b} className="grid grid-cols-[minmax(0,150px)_1fr_auto] items-center gap-3 text-sm">
            <span className="flex items-center gap-2 truncate text-muted"><i className="h-2 w-2 shrink-0 rounded-full" style={{ background: colour.get(b) }} />{label(b)}</span>
            <div className="h-2 overflow-hidden rounded-full bg-quiet"><div className="h-full rounded-full" style={{ width: `${s.share * 100}%`, background: colour.get(b) }} /></div>
            <span className="w-44 whitespace-nowrap text-right tabular text-xs text-muted"><b className="text-sm text-ink">{(s.share * 100).toFixed(1)}%</b> of best, {s.deals}/{s.n} deals</span>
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
