import type { Turn } from '../lib/api'

const W = 640, H = 280, L = 46, R = 14, T = 14, B = 30

type Props = { turns: Turn[]; rounds: number; limit?: number | null; selected?: number | null }

// Offers, bids and Beluga's estimate of the buyer's limit, round by round. The scale only ever widens in coarse
// steps (it starts at 55% to 100% of list), so new turns slide in instead of re-scaling the whole chart.
export function PriceChart({ turns, rounds, limit, selected }: Props) {
  const values = turns.flatMap(t => [t.bid_share, t.offer_share, t.belief?.low, t.belief?.floor])
    .concat(limit ?? null).filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  const lo = Math.max(0, Math.min(0.55, Math.floor(((values.length ? Math.min(...values) : 0.55) - 0.03) * 10) / 10))
  const hi = 1.02
  const x = (r: number) => L + ((r - 1) / Math.max(1, rounds - 1)) * (W - L - R)
  const y = (v: number) => T + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - T - B)
  const pts = (key: 'bid_share' | 'offer_share') =>
    turns.filter(t => typeof t[key] === 'number').map(t => [x(t.round), y(t[key] as number)] as const)
  const band = turns.filter(t => t.belief)
  const floor = [...turns].reverse().find(t => t.belief)?.belief?.floor  // the floor of the basket now on the table
  const step = hi - lo > 0.3 ? 0.1 : 0.05
  const ticks: number[] = []
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= 1.0001; v += step) ticks.push(Math.round(v * 100) / 100)
  const path = (p: readonly (readonly [number, number])[]) => p.map(([a, b], k) => `${k ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join(' ')

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="price-chart w-full" role="img" aria-label="Offers, bids and Beluga's estimate of the buyer's limit, by round">
        {ticks.map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)" className="tabular">{Math.round(v * 100)}%</text>
          </g>
        ))}
        {Array.from({ length: rounds }, (_, k) => k + 1).map(r => (
          <text key={r} x={x(r)} y={H - 10} textAnchor="middle" fontSize="11" fill={selected === r ? 'var(--color-ink)' : 'var(--color-muted)'} fontWeight={selected === r ? 600 : 400}>{r}</text>
        ))}
        {selected != null && turns.length > 1 && (
          <rect x={x(selected) - 12} y={T} width="24" height={H - T - B} rx="6" fill="var(--color-primary)" opacity="0.06" />
        )}
        {band.length > 1 && (
          <path
            d={`${path(band.map(t => [x(t.round), y(t.belief!.high)] as const))} ${band.slice().reverse().map(t => `L${x(t.round).toFixed(1)},${y(t.belief!.low).toFixed(1)}`).join(' ')} Z`}
            fill="var(--color-accent-soft)" opacity="0.9"
          />
        )}
        {band.length > 1 && (
          <path d={path(band.map(t => [x(t.round), y(t.belief!.mean)] as const))} fill="none" stroke="var(--color-accent)" strokeWidth="1.2" strokeDasharray="3 4" opacity="0.7" />
        )}
        {typeof floor === 'number' && (
          <g>
            <line x1={L} x2={W - R} y1={y(floor)} y2={y(floor)} stroke="var(--color-bad)" strokeDasharray="5 5" opacity="0.6" />
            <text x={W - R} y={y(floor) - 5} textAnchor="end" fontSize="10.5" fill="var(--color-bad)">policy floor</text>
          </g>
        )}
        {typeof limit === 'number' && (
          <g className="fade-in">
            <line x1={L} x2={W - R} y1={y(limit)} y2={y(limit)} stroke="var(--color-good)" strokeWidth="1.5" />
            <text x={L + 6} y={y(limit) - 5} fontSize="10.5" fill="var(--color-good)">buyer&apos;s hidden limit</text>
          </g>
        )}
        {(['bid_share', 'offer_share'] as const).map(key => {
          const p = pts(key)
          const color = key === 'bid_share' ? 'var(--color-bid)' : 'var(--color-accent)'
          return (
            <g key={key}>
              <path d={path(p)} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
              {p.map(([a, b], k) => (
                <circle key={k} className={k === p.length - 1 ? 'pop' : undefined} cx={a} cy={b} r={k === p.length - 1 ? 4.4 : 3.6}
                  fill="white" stroke={color} strokeWidth="2" />
              ))}
            </g>
          )
        })}
        {!turns.length && <text x={(L + W - R) / 2} y={(T + H - B) / 2} textAnchor="middle" fontSize="12" fill="var(--color-faint)">Prices appear here as the negotiation goes</text>}
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <Key color="var(--color-accent)">Beluga&apos;s offer</Key>
        <Key color="var(--color-bid)">Buyer&apos;s bid</Key>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-accent-soft ring-1 ring-accent/20" />Estimated buyer limit (10–90%)</span>
        <span className="text-muted/80">Share of list price, by round</span>
      </div>
    </div>
  )
}

function Key({ color, children }: { color: string; children: string }) {
  return <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: color }} />{children}</span>
}
