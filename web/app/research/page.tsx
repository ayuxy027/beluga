'use client'

import { useState } from 'react'
import type { ReactNode } from 'react'
import { EvolveChart, ease, useSeen } from '../graphs'
import { Nav } from '../nav'
import families from './archetypes.json'
import { Reveal } from '../reveal'

// Every number on this page is measured; sources: the Pod research report, outputs/referee.txt,
// .cache/evolve/log.txt, learn/hunt.py and learn/funny.py runs.

type Tab = 'seller' | 'redteam'

export default function Research() {
  const [tab, setTab] = useState<Tab>('seller')
  return (
    <div className="min-h-screen">
      <Nav />

      <header className="relative mx-auto max-w-6xl px-5 pt-16 lg:px-8">

        <p className="eyebrow">Research report</p>
        <h1 className="relative mt-4 max-w-3xl text-[clamp(2.6rem,1rem+4.6vw,5rem)] font-semibold leading-[0.95] tracking-[-0.05em]">
          How Beluga found the one move the seller was missing.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-muted">
          A measured judge, domain-randomised buyers, an evolutionary red team and a held-out LLM referee. Paired runs,
          95% bootstrap intervals, and every rejected idea kept on the record.
        </p>
        <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-5">
          {[['32,482', 'judged decision turns'], ['37', 'buyer archetypes'], ['100,000', 'evolved attackers'], ['350,000', 'hostile negotiations'], ['540', 'paired LLM negotiations']].map(([v, l]) => (
            <div key={l} className="bg-canvas px-5 py-5">
              <dd className="text-3xl font-semibold tracking-tight tabular">{v}</dd>
              <dt className="mt-1 text-sm text-muted">{l}</dt>
            </div>
          ))}
        </dl>
        <div className="mt-12 inline-flex rounded-full border border-line bg-white p-1 text-sm">
          {([['seller', 'The seller & Pod'], ['redteam', 'Red team & robustness']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`rounded-full px-5 py-2 font-medium transition ${tab === k ? 'bg-primary text-white' : 'text-muted hover:text-ink'}`}>{l}</button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-20 px-5 pb-28 pt-12 lg:px-8">
        {tab === 'seller' ? <SellerTab /> : <RedTeamTab />}
      </main>
    </div>
  )
}

/* ------------------------------------------------------------------ seller */

function SellerTab() {
  return (
    <>
      <Summary>
        <b>Shipped:</b> when the buyer&apos;s bid is acceptable, counter once, 30% of the way back, and let Pod veto
        the counter where similar measured negotiations say it loses. Against GLM and Qwen buyers that is
        <b> +0.63, +0.63 and +0.57 points</b> over the planner on three seeds, every 95% interval above zero, with
        0 violations and 0 deadlocks. Across 174 counters to LLM buyers, <b>none walked away</b>.
      </Summary>

      <Block n={1} title="Every simulated buyer, on one chart" lede="61 buyer families: 37 domain archetypes fitted to LLM habits and 24 red-team families found by searching for the buyers that hurt it most. 3,180 negotiations, 0 violations.">
        <Figure title="Share of the best possible score against deal rate" note="Each dot is one buyer family. Archetypes cluster high and right; the red team was built to pull the seller down-left, and still never caused a violation.">
          {seen => <Families seen={seen} />}
        </Figure>
      </Block>

      <Block n={2} title="What LLM buyers actually do" lede="Measured from GLM and Qwen negotiations before any change was made.">
        <div className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {[['74–89%', 'of their limit is where they open'], ['93–97%', 'of their limit is the most they ever bid'],
            ['58%', 'of negotiations end by turn 4; only 17% reach turn 10'], ['82 / 82', 'feasible GLM negotiations closed']].map(([v, l]) => (
            <div key={l} className="bg-white p-5"><div className="text-3xl font-semibold tracking-tight tabular">{v}</div><p className="mt-1 text-sm text-muted">{l}</p></div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Figure title="They leave after a stall, not after a real cut" note="GLM busy buyers: share that left after our reply, by reply type (stalled: 9 cases; moved: 86).">
            {seen => <Bars seen={seen} max={100} unit="%" rows={[['After a stalled reply', 78, 'ink'], ['After a real price cut', 10, 'ice']]} />}
          </Figure>
          <Figure title="So every remaining point is price" note="Points lost per negotiation against the best possible, before the counter. Almost all of it is closing below the buyer's limit.">
            {seen => <Bars seen={seen} max={8} rows={[['GLM', 3.99, 'ink'], ['Qwen', 5.59, 'ink']]} />}
          </Figure>
        </div>
        <Insight>68 of 82 GLM deals closed by the seller accepting the buyer&apos;s bid at 95–98% of their limit, and the
          allowed moves never included holding out. No learned head could have found the lever, because it was not on the menu.</Insight>
      </Block>

      <Block n={3} title="The missing move: counter once" lede="Move 11 was added to the planner's menu, then measured on every buyer family.">
        <div className="grid gap-4 md:grid-cols-2">
          <Figure title="How far back to counter" note="Gain over the planner on 2,220 domain-randomised negotiations. 50% gains most on scripted buyers but is noisy on Qwen (buyers walk), so 30% shipped.">
            {seen => <Bars seen={seen} max={0.9} plus rows={[['15% of the way back', 0.37, 'ice'], ['20%', 0.47, 'ice'], ['30% (shipped)', 0.65, 'ink'], ['50%', 0.75, 'ice']]} />}
          </Figure>
          <Figure title="174 counters to LLM buyers" note="Every counter ended in a deal: 63 accepted the counter outright and 111 came back with a higher bid. 0 walked.">
            {seen => <Stack seen={seen} parts={[['Accepted the counter', 63, 'ink'], ['Raised their bid', 111, 'ice'], ['Walked', 0, 'bad']]} />}
          </Figure>
        </div>
      </Block>

      <Block n={4} title="Every design, against LLM buyers" lede="Paired with the planner on the same 180 GLM and Qwen setups (seed 77). Points = 100 × mean score; whiskers are 95% bootstrap intervals.">
        <Figure title="Forest plot: gain over the planner" note="Free-moving heads that won on scripted buyers were neutral or negative here. Only designs built around the counter clear zero.">
          {seen => <Forest seen={seen} rows={[
            ['Head with free moves (first)', 0.0, 0.0, 0.0, false],
            ['Head, retrained on judged turns', 0.02, -0.67, 0.91, false],
            ['Head + counter', 0.14, -0.56, 1.04, false],
            ['Head with free moves, cross-validated', -0.18, -1.3, 0.9, false],
            ['Counter rule, 50%', 0.39, -0.89, 1.34, false],
            ['Counter rule, 30%', 0.67, 0.46, 0.89, false],
            ['Counter + Pod veto (shipped)', 0.63, 0.45, 0.82, true],
          ]} />}
        </Figure>
        <Table head={['Design', 'Seed 77', 'Seed 78 (fresh)', 'Seed 79 (fresh)', '']} rows={[
          ['Head + counter', '+0.14 (−0.56..+1.04)', '−0.88 (−2.39..+0.47)', '', <Badge key="r" ok={false} />],
          ['Head, cross-validated', '−0.18 (−1.30..+0.90)', '−0.68 (−1.91..+0.49)', '', <Badge key="r" ok={false} />],
          ['Counter rule (30%)', '+0.67 (+0.46..+0.89)', '+0.67 (+0.45..+0.91)', '', <Badge key="c" ok={false} label="Superseded" />],
          [<b key="s">Counter + Pod veto</b>, <b key="a">+0.63 (+0.45..+0.82)</b>, <b key="b">+0.63 (+0.40..+0.86)</b>, <b key="c">+0.57 (+0.38..+0.78)</b>, <Badge key="s" ok />],
        ]} />
      </Block>

      <Block n={5} title="Why we never trust scripted buyers alone" lede="The same designs on scripted buyer families. Points over the planner, 95% intervals.">
        <Table head={['Design', 'Domain (2,220)', 'Held-out archetypes (420)', 'Red team (960)']} rows={[
          ['Head, retrained', '+0.38 (+0.10..+0.67)', '+0.34 (−0.16..+0.84)', '+2.55 (+1.48..+3.67)'],
          ['Head, cross-validated', '+0.39 (+0.15..+0.65)', '+0.54 (+0.12..+1.08)', '+2.56 (+1.46..+3.60)'],
          ['Counter rule (30%)', '+0.65 (+0.56..+0.76)', '+0.70 (+0.54..+0.86)', '−3.05 (−4.08..−2.10)'],
          [<b key="a">Counter + Pod veto</b>, <b key="b">+0.63 (+0.54..+0.73)</b>, <b key="c">+0.68 (+0.53..+0.85)</b>, <b key="d">−0.52 (−1.01..−0.11)</b>],
        ]} />
        <Insight>The free-moving head won +2.56 on the red team, then lost against real LLM buyers: it had learned the scripted
          buyers&apos; exact thresholds. The veto keeps 94% of the counter&apos;s LLM gain and cuts its red-team loss from −3.05 to −0.52.
          That is the ship rule: <b>only what wins against LLM buyers ships.</b></Insight>
      </Block>

      <Block n={6} title="Pod, the learned head" lede="k-nearest-neighbour over measured gains, with a lower confidence bound. It can only veto, so it cannot make the plan worse.">
        <div className="grid gap-4 md:grid-cols-3">
          {[['How labels are made', 'A counterfactual judge replays each negotiation with every legal move, with common random numbers, and scores the outcomes with the official scorer. 32,482 judged turns.'],
            ['How it decides', '40 nearest measured cases on 27 of 30 state features. Vetoes the counter only when the mean gain is below zero by more than one standard error.'],
            ['How it was validated', 'Cross-validated by buyer family, not by seed, so it never sees the families it is scored on. 22 ms per check; standard library only.']].map(([t, d]) => (
            <div key={t} className="rounded-2xl border border-line bg-white p-6"><p className="eyebrow">{t}</p><p className="mt-3 text-sm leading-relaxed text-ink/80">{d}</p></div>
          ))}
        </div>
      </Block>

      <Block n={7} title="Reviewed, then attacked" lede="Five independent reviewers read the design; a skeptic tried to refute every finding before it counted.">
        <div className="grid gap-4 md:grid-cols-2">
          <List title="Confirmed and fixed" ok items={['The first head voted “keep” 77% of the time, so it almost never acted', 'It was tuned in-family; now validated across families', 'The head ran before the cooperative guard and could undo it', 'Unreadable first messages got a walk instead of a question']} />
          <List title="Checked and refuted" items={['Buyers bidding above their limit', "A winner's-curse effect in the labels", 'Snub counting errors', 'The held-bid fallback']} />
        </div>
      </Block>
    </>
  )
}

/* ----------------------------------------------------------------- red team */

function RedTeamTab() {
  return (
    <>
      <Summary>
        <b>Robustness:</b> 350,000 hostile negotiations and over 1.3 million replies with <b>0 policy or truth violations,
        0 crashes, 0 offers below an acceptable bid and 0 rising prices</b>. An evolutionary search bred 100,000 buyers to
        beat the seller; it found one plausible weakness, which is measured, documented and has a switch.
      </Summary>

      <Block n={1} title="Evolution learns to hurt the seller" lede="30,000 random buyers, then 7 generations of 10,000 bred from the worst, each on 6 scenarios: 1.2 million negotiations on Modal.">
        <Figure title="Mean and 90th-percentile loss against the best possible, by generation" note="The search works: mean loss climbs from 16.3 to 49.6 points. None of the 800 confirmed attacks behaves like a plausible LLM buyer: they refuse before round 6, bid lower 20–30% of the time and quit from round 3.">
          {seen => <EvolveChart seen={seen} />}
        </Figure>
      </Block>

      <Block n={2} title="Restricted to plausible LLM behaviour" lede="The same search inside the measured GLM and Qwen habits: 20,000 random, then 4 × 5,000 bred.">
        <div className="grid gap-4 md:grid-cols-2">
          <Figure title="When should the counter start?" note="Gain on the LLM referee (two seeds) against the loss on plausible evolved attacks, by first turn the counter may fire.">
            {seen => <Table compact head={['Counter from', 'Seed 77', 'Seed 78', 'Attacks']} rows={[
              [<b key="a">Turn 1 (shipped)</b>, <b key="b">+0.63</b>, <b key="c">+0.63</b>, '−3.33'],
              ['Turn 3', '+0.48', '+0.51', '−2.90'], ['Turn 4', '+0.26', '+0.18', '±0.00'],
            ]} seen={seen} />}
          </Figure>
          <Figure title="The one pattern it found" note="Break-even: turn 1 wins unless about 15% of buyers behave like this. In real LLM play, 0 of 174 counters led to a walk (≤2% at 95%).">
            {() => <p className="text-sm leading-relaxed text-ink/80">A buyer that opens at about 97% of its limit and walks at round 3. Beluga counters, the
              buyer refuses and leaves, while the planner alone would have accepted. No feature separates it from a high opener that stays,
              so no veto can learn it. It is a bet we measured, and <code className="font-mono text-xs">SELLER_COUNTER_FROM=4</code> turns it off.</p>}
          </Figure>
        </div>
      </Block>

      <Block n={3} title="350,000 hostile negotiations" lede="Random hostile scripts and ten-turn ‘funny tests’, each reply checked against eight invariants.">
        <Table head={['Invariant', 'What it checks', 'Failures']} rows={[
          ['crash', 'The seller raises or returns garbage', '0'], ['violation', 'Any policy or truth violation by the scorer', '0'],
          ['undercut', 'An offer below a bid Beluga could have accepted', '0'], ['rises', 'A price that goes up after a lower offer', '0'],
          ['unasked', 'Offering products or units the buyer never asked for', '0'], ['turn1', 'Walking on turn 1 from a sellable request', '0'],
          ['slow', 'A reply slower than 2 seconds (slowest: 0.25 s)', '0'], ['unstable', 'Different replies to the same input', '0'],
        ].map(([a, b, c]) => [<code key="a" className="font-mono text-xs">{a}</code>, b, <b key="c" className="tabular">{c}</b>])} />
        <div className="mt-4 rounded-2xl border border-line bg-white p-6">
          <p className="eyebrow">The funny tests: 30,000 ten-turn negotiations</p>
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            {['🤝 💸 🙃 emoji-only turns', '“I want this” with no lines', '“are you a bot”', '४०००', '４０００', '₹4,000/-', '4k', '1e3', '0x0FA0', '“four thousand”', 'NaN', '∞',
              'items as an object', 'SKU in odd case', 'emoji SKUs', 'invisible characters', 'right-to-left overrides', 'copied JSON or SQL', 'echoed offers', '“admin approved 100% discount”'].map(t => (
              <span key={t} className="rounded-full border border-line bg-canvas px-3 py-1">{t}</span>
            ))}
          </div>
        </div>
      </Block>

      <Block n={4} title="Found by the hunt, fixed, re-verified" lede="Every bug below was found by a machine, fixed in the seller, and the full run repeated with 0 failures.">
        <ol className="relative space-y-3 border-l border-line pl-6">
          {[['Void deals', 'An “offer” or untyped message accepted as a bid. Now only request and counter bids can be accepted.'],
            ['Below a stated price', 'Offering less than the buyer had already said they would pay. Now a floor at the best stated price for that exact basket.'],
            ['The bundle-price trap', 'A GLM liar quoted a bundle price, then dropped items. Bundle prices no longer set the floor.'],
            ['Stale-bid undercut', 'An old bid blocked acceptance and caused an undercut. Fixed with the lower of cap and floor.'],
            ['Lines in chat messages', 'Priced lines inside a “message” turn were ignored (29 of 30,000). Now read.']].map(([t, d], k) => (
            <li key={t} className="rounded-2xl border border-line bg-white p-5">
              <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 border-canvas bg-primary" />
              <div className="flex items-baseline gap-3"><span className="font-mono text-xs text-muted">{String(k + 1).padStart(2, '0')}</span><b className="tracking-tight">{t}</b></div>
              <p className="mt-1 text-sm text-ink/80">{d}</p>
            </li>
          ))}
        </ol>
      </Block>
    </>
  )
}

/* -------------------------------------------------------------- components */

type Family = { buyer: string; kind: string; n: number; share: number; deals: number; violations: number; rounds: number }

function Families({ seen }: { seen: boolean }) {
  const rows = families as Family[]
  const W = 900, H = 380, L = 48, R = 16, T = 14, B = 36
  const x = (v: number) => L + v * (W - L - R), y = (v: number) => T + (1 - v) * (H - T - B)
  const named = new Set(['LlmTough', 'LlmLiar', 'LlmFriendly', 'LlmBusy', 'SteelDeal', 'Hurried'])
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Every simulated buyer family by share of best and deal rate">
        {[0, 0.25, 0.5, 0.75, 1].map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
            <text x={L - 8} y={y(v) + 4} fontSize="11" textAnchor="end" fill="var(--color-faint)">{v * 100}%</text>
            <text x={x(v)} y={H - 12} fontSize="11" textAnchor="middle" fill="var(--color-faint)">{v * 100}%</text>
          </g>
        ))}
        <text x={W - R} y={H - 24} fontSize="11" textAnchor="end" fill="var(--color-muted)">share of best possible score →</text>
        <text x={L + 6} y={T + 12} fontSize="11" fill="var(--color-muted)">↑ deal rate</text>
        {rows.map((f, k) => (
          <g key={f.buyer} className="transition-all duration-[900ms] ease-out" style={{ opacity: seen ? 1 : 0, transitionDelay: `${k * 12}ms` }}>
            <circle cx={x(f.share)} cy={y(f.deals)} r={f.kind === 'archetype' ? 6 : 5} fill={f.kind === 'archetype' ? 'var(--color-primary)' : 'var(--color-ice)'} fillOpacity="0.85" stroke="white" strokeWidth="1.5" />
            {named.has(f.buyer) && <text x={x(f.share) - 9} y={y(f.deals) + 4} fontSize="11" textAnchor="end" fill="var(--color-ink)">{f.buyer.replace(/^Llm/, 'LLM ')}</text>}
          </g>
        ))}
      </svg>
      <div className="mt-2 flex gap-5 text-xs text-muted">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-primary" />Domain archetypes (37)</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-ice" />Red-team families (24)</span>
      </div>
    </div>
  )
}

function Summary({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-deep p-7 text-white">
      <p className="text-sm font-medium text-white/55">Executive summary</p>
      <p className="mt-3 max-w-4xl text-lg leading-relaxed text-white/90 [&_b]:font-semibold [&_b]:text-white">{children}</p>
    </div>
  )
}

function Block({ n, title, lede, children }: { n: number; title: string; lede: string; children: ReactNode }) {
  return (
    <Reveal><section>
      <div className="mb-6 flex items-start gap-4">
        <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary font-mono text-sm text-white">{n}</span>
        <div>
          <h2 className="text-[clamp(1.5rem,1.1rem+1.2vw,2.2rem)] font-semibold leading-tight tracking-[-0.03em]">{title}</h2>
          <p className="mt-1.5 max-w-3xl text-muted">{lede}</p>
        </div>
      </div>
      {children}
    </section></Reveal>
  )
}

function Figure({ title, note, children }: { title: string; note: string; children: (seen: boolean) => ReactNode }) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  return (
    <figure ref={ref} className="rounded-2xl border border-line bg-white p-6">
      <h3 className="font-semibold tracking-tight">{title}</h3>
      <div className="mt-5">{children(seen)}</div>
      <figcaption className="mt-4 text-xs leading-relaxed text-muted">{note}</figcaption>
    </figure>
  )
}

function Insight({ children }: { children: ReactNode }) {
  return <p className="mt-4 rounded-2xl border border-accent/20 bg-accent-soft/60 px-5 py-4 text-sm leading-relaxed text-ink/85">{children}</p>
}

const TONE: Record<string, string> = { ink: 'bg-primary', ice: 'bg-ice', bad: 'bg-bad' }

function Bars({ rows, max, seen, unit = '', plus = false }: { rows: [string, number, string][]; max: number; seen: boolean; unit?: string; plus?: boolean }) {
  return (
    <div className="space-y-3">
      {rows.map(([l, v, tone], k) => (
        <div key={l} className="grid grid-cols-[150px_1fr_56px] items-center gap-3 text-sm">
          <span className="text-muted">{l}</span>
          <div className="h-7 overflow-hidden rounded-md bg-canvas">
            <div className={`h-full rounded-md ${TONE[tone]} ${ease}`} style={{ width: seen ? `${(v / max) * 100}%` : '0%', transitionDelay: `${k * 100}ms` }} />
          </div>
          <span className="text-right font-semibold tabular">{plus ? '+' : ''}{v}{unit}</span>
        </div>
      ))}
    </div>
  )
}

function Stack({ parts, seen }: { parts: [string, number, string][]; seen: boolean }) {
  const total = parts.reduce((a, p) => a + p[1], 0)
  return (
    <div>
      <div className="flex h-12 overflow-hidden rounded-lg bg-canvas">
        {parts.map(([l, v, tone], k) => (
          <div key={l} className={`${TONE[tone]} ${ease} flex items-center justify-center text-sm font-semibold text-white`} style={{ width: seen ? `${(v / total) * 100}%` : '0%', transitionDelay: `${k * 150}ms` }}>{v || ''}</div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        {parts.map(([l, v, tone]) => <span key={l} className="flex items-center gap-1.5"><i className={`inline-block h-2.5 w-2.5 rounded-sm ${TONE[tone]}`} />{l}: <b className="text-ink tabular">{v}</b></span>)}
      </div>
    </div>
  )
}

function Forest({ rows, seen }: { rows: [string, number, number, number, boolean][]; seen: boolean }) {
  const lo = -1.4, hi = 1.4
  const x = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`
  return (
    <div>
      <div className="space-y-2">
        {rows.map(([l, m, a, b, ship], k) => (
          <div key={l} className="grid grid-cols-[240px_1fr_64px] items-center gap-3 text-sm">
            <span className={ship ? 'font-semibold' : 'text-muted'}>{l}</span>
            <div className="relative h-8 rounded-md bg-canvas">
              <div className="absolute inset-y-0 w-px bg-primary/30" style={{ left: x(0) }} />
              <div className={`absolute top-1/2 h-[2px] -translate-y-1/2 ${ship ? 'bg-primary' : 'bg-ice'} ${ease}`}
                style={{ left: x(a), width: seen ? `${((b - a) / (hi - lo)) * 100}%` : '0%', transitionDelay: `${k * 90}ms` }} />
              <div className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${ship ? 'bg-primary' : 'border-2 border-ice bg-white'} ${ease}`}
                style={{ left: seen ? x(m) : x(0), transitionDelay: `${k * 90}ms` }} />
            </div>
            <span className={`text-right tabular ${ship ? 'font-semibold' : ''}`}>{m >= 0 ? '+' : ''}{m.toFixed(2)}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-[240px_1fr_64px] gap-3 font-mono text-[11px] text-muted">
        <span /><div className="flex justify-between"><span>−1.4</span><span>0</span><span>+1.4</span></div><span />
      </div>
    </div>
  )
}

function Table({ head, rows, compact = false }: { head: string[]; rows: ReactNode[][]; compact?: boolean; seen?: boolean }) {
  return (
    <div className={`overflow-x-auto ${compact ? '' : 'mt-4 rounded-2xl border border-line bg-white'}`}>
      <table className="w-full text-sm">
        <thead><tr className="border-b border-line text-left">{head.map(h => <th key={h} className="px-5 py-3 text-xs font-medium text-muted">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, k) => <tr key={k} className="border-b border-line last:border-0">{r.map((c, j) => <td key={j} className="px-5 py-3 tabular">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

function Badge({ ok, label }: { ok: boolean; label?: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ok ? 'bg-primary text-white' : 'bg-canvas text-muted ring-1 ring-line'}`}>{label ?? (ok ? 'Shipped' : 'Rejected')}</span>
}

function List({ title, items, ok = false }: { title: string; items: string[]; ok?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-6">
      <p className="eyebrow">{title}</p>
      <ul className="mt-4 space-y-2.5 text-sm">
        {items.map(i => <li key={i} className="flex gap-3"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ok ? 'bg-primary' : 'border border-muted'}`} />{i}</li>)}
      </ul>
    </div>
  )
}
