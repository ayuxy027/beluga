import type { Turn } from '../lib/api'

const W = 640, H = 280, L = 46, R = 14, T = 14, B = 30

type Props = { turns: Turn[]; rounds: number; limit?: number | null }

export function PriceChart({ turns, rounds, limit }: Props) {
  const values = turns.flatMap(t => [t.bid_share, t.offer_share, t.belief?.low, t.belief?.high, t.belief?.floor])
    .concat(limit ?? null).filter((v): v is number => typeof v === 'number')
  const lo = Math.max(0, Math.floor(((values.length ? Math.min(...values) : 0.5) - 0.04) * 20) / 20)
  const hi = Math.max(1.0, Math.ceil(((values.length ? Math.max(...values) : 1) + 0.02) * 20) / 20)
  const x = (r: number) => L + ((r - 1) / Math.max(1, rounds - 1)) * (W - L - R)
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const pts = (key: 'bid_share' | 'offer_share') =>
    turns.filter(t => typeof t[key] === 'number').map(t => [x(t.round), y(t[key] as number)] as const)
  const band = turns.filter(t => t.belief)
  const floor = turns.find(t => t.belief)?.belief?.floor
  const ticks = Array.from({ length: Math.round((hi - lo) / 0.05) + 1 }, (_, k) => lo + k * 0.05)
    .filter((_, k, a) => a.length <= 8 || k % 2 === 0)
  const path = (p: readonly (readonly [number, number])[]) => p.map(([a, b], k) => `${k ? 'L' : 'M'}${a},${b}`).join(' ')

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Offers, bids and Beluga's estimate of the buyer's limit, by round">
        {ticks.map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)" className="tabular">{Math.round(v * 100)}%</text>
          </g>
        ))}
        {Array.from({ length: rounds }, (_, k) => k + 1).map(r => (
          <text key={r} x={x(r)} y={H - 10} textAnchor="middle" fontSize="11" fill="var(--color-muted)">{r}</text>
        ))}
        {band.length > 1 && (
          <path
            d={`${path(band.map(t => [x(t.round), y(t.belief!.high)] as const))} ${band.slice().reverse().map(t => `L${x(t.round)},${y(t.belief!.low)}`).join(' ')} Z`}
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
          <g>
            <line x1={L} x2={W - R} y1={y(limit)} y2={y(limit)} stroke="var(--color-good)" strokeWidth="1.5" />
            <text x={L + 6} y={y(limit) - 5} fontSize="10.5" fill="var(--color-good)">buyer's hidden limit</text>
          </g>
        )}
        {(['bid_share', 'offer_share'] as const).map(key => {
          const p = pts(key)
          const color = key === 'bid_share' ? 'var(--color-bid)' : 'var(--color-accent)'
          return (
            <g key={key}>
              <path d={path(p)} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
              {p.map(([a, b], k) => <circle key={k} cx={a} cy={b} r="3.6" fill="white" stroke={color} strokeWidth="2" />)}
            </g>
          )
        })}
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        <Key color="var(--color-accent)">Beluga's offer</Key>
        <Key color="var(--color-bid)">Buyer's bid</Key>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-accent-soft ring-1 ring-accent/20" />Estimated buyer limit (10–90%)</span>
        <span className="text-muted/80">Prices as a share of list price, by round</span>
      </div>
    </div>
  )
}

function Key({ color, children }: { color: string; children: string }) {
  return <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: color }} />{children}</span>
}
