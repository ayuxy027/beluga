'use client'

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

// All numbers are measured: outputs/referee.txt, outputs/results.txt, .cache/evolve/log.txt.
const RUNS = [
  { run: 'Seed 77', model: 'GLM', beluga: 50.15, core: 49.32, best: 53.31, share: 0.941 },
  { run: 'Seed 77', model: 'Qwen', beluga: 49.08, core: 48.56, best: 54.16, share: 0.906 },
  { run: 'Seed 78', model: 'GLM', beluga: 58.18, core: 57.35, best: 63.67, share: 0.914 },
  { run: 'Seed 78', model: 'Qwen', beluga: 52.74, core: 52.22, best: 60.76, share: 0.868 },
  { run: 'Seed 79', model: 'GLM', beluga: 55.23, core: 54.58, best: 61.47, share: 0.899 },
  { run: 'Seed 79', model: 'Qwen', beluga: 54.51, core: 54.10, best: 61.37, share: 0.888 },
]
const GAINS = [
  { run: 'Seed 77', gain: 0.73, lo: 0.55, hi: 0.92 },
  { run: 'Seed 78', gain: 0.73, lo: 0.53, hi: 0.94 },
  { run: 'Seed 79', gain: 0.57, lo: 0.38, hi: 0.78 },
]
export const EVOLVE = {
  mean: [16.27, 25.61, 23.5, 38.52, 37.66, 40.55, 40.54, 49.62],
  p90: [31.88, 41.72, 46.58, 62.12, 60.41, 72.13, 69.07, 77.3],
}
// Share of the best possible score against each buyer model (README, "Across buyer models").
const MODELS: [string, string, number, number][] = [
  ['GLM 5.3 Flash', 'paired referee', 360, 0.918],
  ['Qwen 3.8 Flash', 'paired referee', 180, 0.887],
  ['GLM', 'outside personas', 120, 0.888],
  ['Qwen', 'outside personas', 60, 0.83],
  ['Claude Haiku', 'via HTTP API', 4, 0.94],
  ['Claude Sonnet', 'via HTTP API', 4, 0.85],
  ['Claude Opus', 'via HTTP API', 4, 0.78],
]

const BUYERS = [
  { name: 'Cooperative', score: 76.4 },
  { name: 'Hard bargainer', score: 52.2 },
  { name: 'Manipulator', score: 48.9 },
]

export function useSeen<T extends Element>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { threshold: 0.3 })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return [ref, seen] as const
}

function Panel({ k, title, note, children }: { k: string; title: string; note: string; children: (seen: boolean) => ReactNode }) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  return (
    <figure ref={ref} className="flex min-w-0 flex-col rounded-2xl border border-line bg-white p-6">
      <p className="eyebrow">{k}</p>
      <h3 className="mt-2 text-lg font-semibold tracking-tight">{title}</h3>
      <div className="chart-scroll mt-5 flex-1">{children(seen)}</div>
      <figcaption className="mt-4 text-xs leading-relaxed text-muted">{note}</figcaption>
    </figure>
  )
}

export const ease = 'transition-all duration-[1100ms] ease-[cubic-bezier(.2,.7,.2,1)]'

export function Graphs() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Panel k="Paired LLM referee" title="Gain over the planner alone, with 95% intervals"
        note="Beluga and the planner face the same GLM and Qwen buyer setups (180 per seed). Every interval sits above zero. Seed 79 ran before the stated-price floor (+0.10 on seeds 77 and 78).">
        {seen => <GainChart seen={seen} />}
      </Panel>
      <Panel k="Against the best possible" title="Share of the best possible score, by seed and model"
        note="The best possible is the score of selling at each buyer's hidden limit. Beluga reaches 87–94% of it with 0 violations and 0 deadlocks.">
        {seen => <ShareChart seen={seen} />}
      </Panel>
      <Panel k="Evolutionary red team" title="100,000 buyers bred to beat the seller"
        note="30,000 random buyers, then 7 generations of 10,000 bred from those that cost the seller most. Mean loss climbs from 16.3 to 49.6 points; none of the 800 confirmed attacks behaves like a plausible LLM buyer.">
        {seen => <EvolveChart seen={seen} />}
      </Panel>
      <Panel k="Reference run, 210 negotiations" title="Kit reference run, by buyer type"
        note="The evaluation kit's own buyers and scorer. Overall 59.1 against 48.5 for the kit's example seller, 0 policy or truth violations, 0 deadlocks.">
        {seen => <BuyerChart seen={seen} />}
      </Panel>
      <div className="md:col-span-2">
        <Panel k="Across buyer models" title="Share of the best possible score, by the model playing the buyer"
          note="Paired referee: our four buyer styles. Outside personas: five personalities written by an independent agent. Claude: through Beluga's HTTP API with secret limits; small samples, every feasible deal closed. 0 violations everywhere.">
          {seen => <ModelBars seen={seen} />}
        </Panel>
      </div>
    </div>
  )
}

function GainChart({ seen }: { seen: boolean }) {
  const W = 520, H = 220, L = 40, R = 10, T = 10, B = 28
  const y = (v: number) => T + (1 - v / 1.0) * (H - T - B)
  const x = (k: number) => L + (k + 0.5) * ((W - L - R) / GAINS.length)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Gain over the planner by run with 95% intervals">
      {[0, 0.25, 0.5, 0.75, 1].map(v => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeDasharray={v ? '' : '0'} />
          <text x={L - 8} y={y(v) + 4} fontSize="11" textAnchor="end" fill="var(--color-muted)" className="tabular">+{v.toFixed(2)}</text>
        </g>
      ))}
      {GAINS.map((g, k) => (
        <g key={g.run}>
          <rect x={x(k) - 34} width="68" rx="6" fill="var(--color-accent-soft)"
            y={seen ? y(g.gain) : y(0)} height={seen ? y(0) - y(g.gain) : 0} className={ease} style={{ transitionDelay: `${k * 120}ms` }} />
          <g className={ease} style={{ opacity: seen ? 1 : 0, transitionDelay: `${400 + k * 120}ms` }}>
            <line x1={x(k)} x2={x(k)} y1={y(g.lo)} y2={y(g.hi)} stroke="var(--color-primary)" strokeWidth="1.5" />
            <line x1={x(k) - 8} x2={x(k) + 8} y1={y(g.lo)} y2={y(g.lo)} stroke="var(--color-primary)" strokeWidth="1.5" />
            <line x1={x(k) - 8} x2={x(k) + 8} y1={y(g.hi)} y2={y(g.hi)} stroke="var(--color-primary)" strokeWidth="1.5" />
            <circle cx={x(k)} cy={y(g.gain)} r="4.5" fill="var(--color-primary)" />
            <text x={x(k) + 14} y={y(g.gain) + 4} fontSize="13" fontWeight="600" fill="var(--color-ink)" className="tabular">+{g.gain.toFixed(2)}</text>
          </g>
          <text x={x(k)} y={H - 8} fontSize="11" textAnchor="middle" fill="var(--color-muted)">{g.run}</text>
        </g>
      ))}
    </svg>
  )
}

function ShareChart({ seen }: { seen: boolean }) {
  return (
    <div className="space-y-2.5">
      {RUNS.map((r, k) => {
        const share = r.share, core = r.core / r.best  // the referee's own share, not one re-derived from rounded scores
        return (
          <div key={k} className="grid grid-cols-[88px_1fr_52px] items-center gap-3 text-xs">
            <span className="text-muted">{r.run}, {r.model}</span>
            <div className="relative h-6 overflow-hidden rounded-md bg-canvas">
              <div className={`absolute inset-y-0 left-0 rounded-md bg-primary ${ease}`} style={{ width: seen ? `${share * 100}%` : '0%', transitionDelay: `${k * 90}ms` }} />
              <div className={`absolute -inset-y-1 w-[3px] rounded-full bg-ink ${ease}`} style={{ left: seen ? `calc(${core * 100}% - 1.5px)` : '0%', transitionDelay: `${k * 90}ms` }} />
            </div>
            <span className="text-right font-semibold tabular">{(share * 100).toFixed(1)}%</span>
          </div>
        )
      })}
      <div className="flex gap-4 pt-1 text-[11px] text-muted">
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-primary" />Beluga</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-[3px] rounded-full bg-ink" />Planner alone</span>
        <span>Full bar = best possible</span>
      </div>
    </div>
  )
}

export function EvolveChart({ seen }: { seen: boolean }) {
  const W = 520, H = 220, L = 36, R = 24, T = 12, B = 28
  const x = (g: number) => L + (g / 7) * (W - L - R)
  const y = (v: number) => T + (1 - v / 80) * (H - T - B)
  const line = (vs: number[]) => vs.map((v, g) => `${g ? 'L' : 'M'}${x(g)},${y(v)}`).join(' ')
  const area = `${line(EVOLVE.p90)} L${x(7)},${y(0)} L${x(0)},${y(0)} Z`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Mean and 90th percentile loss by generation">
      {[0, 20, 40, 60, 80].map(v => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
          <text x={L - 8} y={y(v) + 4} fontSize="11" textAnchor="end" fill="var(--color-muted)" className="tabular">{v}</text>
        </g>
      ))}
      <path d={area} fill="var(--color-accent-soft)" className={ease} style={{ opacity: seen ? 1 : 0 }} />
      <path d={line(EVOLVE.p90)} fill="none" stroke="var(--color-ice)" strokeWidth="1.5" className={ease} style={{ opacity: seen ? 1 : 0 }} />
      <path d={line(EVOLVE.mean)} fill="none" stroke="var(--color-primary)" strokeWidth="2.5" pathLength={1}
        strokeDasharray="1" strokeDashoffset={seen ? 0 : 1} className="transition-[stroke-dashoffset] duration-[1800ms] ease-out" />
      {EVOLVE.mean.map((v, g) => (
        <g key={g}>
          <circle cx={x(g)} cy={y(v)} r="3.5" fill="var(--color-primary)" className={ease} style={{ opacity: seen ? 1 : 0, transitionDelay: `${g * 180}ms` }} />
          <text x={x(g)} y={H - 8} fontSize="11" textAnchor="middle" fill="var(--color-muted)">{g === 0 ? 'random' : `gen ${g}`}</text>
        </g>
      ))}
      <text x={L + 8} y={T + 12} fontSize="11" fill="var(--color-muted)">↑ points lost against the best possible</text>
      <text x={x(7) - 6} y={y(49.62) - 10} fontSize="13" fontWeight="600" textAnchor="end" fill="var(--color-ink)">49.6 mean</text>
      <text x={x(7) - 6} y={y(77.3) - 8} fontSize="11" textAnchor="end" fill="var(--color-muted)">90th percentile 77.3</text>
    </svg>
  )
}

function BuyerChart({ seen }: { seen: boolean }) {
  const W = 520, H = 220, L = 36, R = 12, T = 12, B = 28
  const y = (v: number) => T + (1 - v / 100) * (H - T - B)
  const bw = (W - L - R) / BUYERS.length
  return (
    <>
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Reference score by buyer type">
      {[0, 25, 50, 75, 100].map(v => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
          <text x={L - 8} y={y(v) + 4} fontSize="11" textAnchor="end" fill="var(--color-muted)" className="tabular">{v}</text>
        </g>
      ))}
      <line x1={L} x2={W - R} y1={y(59.1)} y2={y(59.1)} stroke="var(--color-accent)" strokeWidth="1.5" />
      <line x1={L} x2={W - R} y1={y(48.5)} y2={y(48.5)} stroke="var(--color-muted)" strokeOpacity="0.5" />
      {BUYERS.map((b, k) => {
        const cx = L + bw * (k + 0.5)
        return (
          <g key={b.name}>
            <rect x={cx - 42} width="84" rx="6" fill="var(--color-primary)" y={seen ? y(b.score) : y(0)} height={seen ? y(0) - y(b.score) : 0}
              className={ease} style={{ transitionDelay: `${k * 120}ms` }} />
            <text x={cx} y={y(b.score) + 20} fontSize="13" fontWeight="600" textAnchor="middle" fill="white"
              className={ease} style={{ opacity: seen ? 1 : 0, transitionDelay: `${500 + k * 120}ms` }}>{b.score}</text>
            <text x={cx} y={H - 8} fontSize="11" textAnchor="middle" fill="var(--color-muted)">{b.name}</text>
          </g>
        )
      })}
    </svg>
    <div className="flex gap-5 text-[11px] text-muted">
      <span className="flex items-center gap-1.5"><i className="inline-block w-4 border-t-2 border-accent" />Beluga overall 59.1</span>
      <span className="flex items-center gap-1.5"><i className="inline-block w-4 border-t-2 border-muted/50" />Kit example seller 48.5</span>
    </div>
    </>
  )
}

function ModelBars({ seen }: { seen: boolean }) {
  return (
    <div className="space-y-2.5">
      {MODELS.map(([name, how, n, share], k) => (
        <div key={name + how} className="grid grid-cols-[minmax(0,1fr)_52px] items-center gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[minmax(0,280px)_1fr_64px] sm:gap-4">
          <span className="sm:truncate"><b className="font-medium">{name}</b> <span className="text-faint">{how}, {n}</span></span>
          <div className="col-span-2 row-start-2 h-6 overflow-hidden rounded-md bg-quiet sm:col-span-1 sm:row-start-auto">
            <div className={`h-full rounded-md ${name.startsWith('Claude') ? 'bg-ice' : 'bg-primary'} ${ease}`}
              style={{ width: seen ? `${share * 100}%` : '0%', transitionDelay: `${k * 90}ms` }} />
          </div>
          <span className="text-right font-semibold tabular">{Math.round(share * 100)}%</span>
        </div>
      ))}
    </div>
  )
}
