'use client'

import { useState } from 'react'
import type { ReactNode } from 'react'
import { EvolveChart, ease, useSeen } from '../graphs'
import { Nav } from '../nav'
import { Reveal } from '../reveal'
import counterCases from './counter-cases.json'

// Every number on this page is measured: the Pod research report, outputs/referee.txt, .cache/evolve/log.txt,
// .cache/domainbench-*.json, and the learn/hunt.py and learn/funny.py runs.

export default function Research() {
  return (
    <div className="min-h-screen">
      <Nav />
      <header className="mx-auto max-w-6xl px-5 pt-14 lg:px-8">
        <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-medium shadow-sm sm:text-sm"><span aria-hidden>🏆</span> Beluga won first place at Techfest IIT Bombay 30th Edition</p>
        <p className="eyebrow mt-8">Research report, December 2026</p>
        <h1 className="mt-3 max-w-4xl text-[clamp(2.4rem,1rem+4.2vw,4.6rem)] font-semibold leading-[0.97] tracking-[-0.05em]">How Beluga found the one move the seller was missing.</h1>
        <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-3 lg:grid-cols-6">
          {[['+0.73', 'gain over the planner, LLM buyers'], ['32,482', 'counterfactually judged turns'], ['1,360', 'buyer hypotheses per turn'], ['920', 'bench negotiations, 89.2% of best'], ['140,000', 'evolved attackers'], ['350,000', 'hostile negotiations, 0 violations']].map(([v, l]) => (
            <div key={l} className="flex flex-col-reverse justify-end bg-white px-5 py-4">
              <dt className="mt-0.5 text-sm text-muted">{l}</dt>
              <dd className="text-3xl font-semibold tracking-tight text-primary tabular">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="mx-auto max-w-6xl px-5 pb-28 pt-16 lg:px-8">

        <main className="min-w-0 space-y-20">

          <Section id="system" kicker="The research loop" title="A closed loop: measure, simulate, judge, learn, referee, attack.">
            <Loop />
          </Section>

          <Section id="journey" kicker="Timeline" title="Nineteen days from a planner to first place.">
            <Timeline />
          </Section>

          <Section id="model" kicker="Belief and planner" title="A posterior over 1,360 buyers, and a planner that prices against all of them.">
            <div className="grid gap-4 md:grid-cols-3">
              {[['Hypotheses', 'Limit L × deadline D (3 to 12 rounds) × concession shape s (11 curvatures): 1,320 curves, plus 40 buyers with no deadline.'],
                ['Likelihood', 'A Gaussian likelihood of each bid’s rise over the opening bid. Refusals re-weight; a weighted least-squares fit narrows the limit window.'],
                ['Planner', '61 price levels plus the belief’s ceilings, each scored by expected score with look-ahead to round 10. A deadlock costs 0.25.']].map(([t, d]) => (
                <div key={t} className="rounded-2xl border border-line bg-white p-5"><p className="text-sm font-semibold text-primary">{t}</p><p className="mt-2 text-sm leading-relaxed text-ink/80">{d}</p></div>
              ))}
            </div>
            <Figure title="One limit, one deadline, all 11 concession shapes" note="Illustration of c_h(t) for an opening bid at 75% of list, a limit of 95% and a deadline of round 6. Each curve is one shape s; the belief holds these at 12 limits and 10 deadlines, and re-weights all 1,360 hypotheses after every bid.">
              {seen => <Curves seen={seen} />}
            </Figure>
            <Equations rows={[
              [<>c<sub>h</sub>(t) = b<sub>0</sub> + (L − b<sub>0</sub>) · min(1, t/D)<sup>s</sup></>, 'The buyer’s highest acceptable price at round t, under hypothesis h = (L, D, s); b₀ is the opening bid.'],
              [<>w<sub>h</sub> ∝ prior(L) · exp(−½ Σ<sub>t</sub> r<sub>t</sub><sup>2</sup>)</>, 'Each hypothesis’ weight: r is how far each bid misses the curve, in units of noise. Refused offers re-weight it further.'],
              [<>x* = argmax<sub>x</sub> E[score | ask x]</>, 'Over 61 price levels plus the belief’s ceilings: sell now, or keep the buyer alive to round 10. A deadlock costs 0.25.'],
            ]} />
          </Section>

          <Section id="habits" kicker="What LLM buyers do" title="They leave after a stall, not after a cut.">
            <div className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
              {[['74–89%', 'of their limit is where they open'], ['93–97%', 'of their limit is their highest bid'], ['58%', 'of negotiations end by turn 4'], ['82 / 82', 'feasible GLM negotiations closed']].map(([v, l]) => (
                <div key={l} className="bg-white p-5"><div className="text-2xl font-semibold tracking-tight tabular">{v}</div><p className="mt-1 text-sm text-muted">{l}</p></div>
              ))}
            </div>
            <Figure title="Share of GLM busy buyers who left after Beluga's reply" note="Stalled replies: 9 cases. Real price cuts: 86 cases.">
              {seen => <Bars seen={seen} max={100} unit="%" rows={[['After a stalled reply', 78, 'blue'], ['After a real cut', 10, 'ice']]} />}
            </Figure>
            <Takeaway>Every remaining point was price: 68 of 82 GLM deals closed with the seller accepting a bid at 95–98% of the buyer&apos;s limit. Holding out was not among the planner's moves until the judge measured it.</Takeaway>
          </Section>

          <Section id="counter" kicker="The missing move" title="174 counters to LLM buyers; none walked away.">
            <div className="grid gap-4 md:grid-cols-2">
              <Figure title="174 counters to LLM buyers" note="Every one ended in a deal.">
                {seen => <Stack seen={seen} parts={[['Accepted the counter', 63, 'blue'], ['Raised their bid', 111, 'ice'], ['Walked away', 0, 'bad']]} />}
              </Figure>
              <Figure title="How far back to counter" note="Gain over the planner on 2,220 archetype negotiations. 50% is noisier on Qwen, so 30% shipped.">
                {seen => <Bars seen={seen} max={0.9} plus rows={[['15%', 0.37, 'ice'], ['20%', 0.47, 'ice'], ['30% (shipped)', 0.65, 'blue'], ['50%', 0.75, 'ice']]} />}
              </Figure>
            </div>
          </Section>

          <Section id="designs" kicker="Every design, tested" title="Only designs built on the counter clear zero.">
            <Figure title="Gain over the planner against GLM and Qwen buyers, 95% intervals" note="Paired on the same 180 buyer setups (seed 77). Points are 100 × mean score.">
              {seen => <Forest seen={seen} rows={[
                ['Free-moving head', 0.0, 0.0, 0.0, false],
                ['Head, retrained', 0.02, -0.67, 0.91, false],
                ['Head + counter', 0.14, -0.56, 1.04, false],
                ['Head, cross-validated', -0.18, -1.3, 0.9, false],
                ['Counter at 50%', 0.39, -0.89, 1.34, false],
                ['Counter at 30%', 0.67, 0.46, 0.89, false],
                ['Counter + Pod veto', 0.63, 0.45, 0.82, true],
              ]} />}
            </Figure>
            <Details>
              <Table head={['Design', 'Seed 77', 'Seed 78', 'Seed 79', '']} rows={[
                ['Head + counter', '+0.14 (−0.56..+1.04)', '−0.88 (−2.39..+0.47)', '', <Badge key="r" ok={false} />],
                ['Head, cross-validated', '−0.18 (−1.30..+0.90)', '−0.68 (−1.91..+0.49)', '', <Badge key="r" ok={false} />],
                ['Counter at 30%', '+0.67 (+0.46..+0.89)', '+0.67 (+0.45..+0.91)', '', <Badge key="c" ok={false} label="Superseded" />],
                ['Counter + Pod veto', '+0.63 (+0.45..+0.82)', '+0.63 (+0.40..+0.86)', '+0.57 (+0.38..+0.78)', <Badge key="s" ok />],
              ]} />
            </Details>
          </Section>

          <Section id="scripted" kicker="Scripted vs real buyers" title="What beats scripted buyers can lose to real ones.">
            <Figure title="The same designs, on the red team and on LLM buyers" note="Gain over the planner. Red team: 960 scripted negotiations. LLM: the paired referee, seed 77.">
              {seen => <Dumbbell seen={seen} />}
            </Figure>
            <Takeaway>The free-moving head learned the scripted buyers&apos; exact thresholds. The veto keeps 94% of the counter&apos;s LLM gain and cuts its red-team loss from −3.05 to −0.52. So the rule is: ship only what wins against LLM buyers.</Takeaway>
          </Section>

          <Section id="pod" kicker="Pod, the learned head" title="A 40-nearest-neighbour veto over 32,482 judged turns.">
            <div className="grid gap-4 md:grid-cols-3">
              {[['Labels', 'Every turn replayed with each of 12 legal moves on the same random futures, scored by the official scorer. The label is the gain over the planner.'],
                ['Embedding', '27 features: round, bids, bid speed and acceleration, the belief’s mean and spread, its chance of a yes and of a walk, the offer-to-bid gap.'],
                ['Why not a network', 'The measured cases are the model: no training, no weights to drift. Every veto names its 40 neighbours. 22 ms a check, standard library only.']].map(([t, d]) => (
                <div key={t} className="rounded-2xl border border-line bg-white p-5"><p className="text-sm font-semibold text-primary">{t}</p><p className="mt-2 text-sm leading-relaxed text-ink/80">{d}</p></div>
              ))}
            </div>
            <Equations rows={[
              [<>d(x, c) = Σ<sub>j</sub> w<sub>j</sub> (z<sub>j</sub>(x) − z<sub>j</sub>(c))<sup>2</sup></>, 'Weighted squared Euclidean distance over 27 features, each z-scored and clipped at ±5σ.'],
              [<>N(x) = the 40 cases nearest to x</>, 'Exact search on every counter decision; a case is dropped as soon as its partial distance passes the 40th best.'],
              [<>veto ⇔ μ + 1 · SE &lt; 0</>, 'μ and SE: mean and standard error of the counter’s judged gain over N(x). It vetoes only when even the optimistic estimate loses.'],
            ]} />
            <Figure title="Every judged turn where countering was legal: 697 cases" note="Each dot is one judged turn: the round and the buyer’s best bid as a share of list price. Blue: countering measurably gained over the planner (420). Red: it lost (160). Grey: no difference (117). Countering loses in round 1, when the bid already sits near list price, and pays from round 2 on against lower bids. Pod reads this same map in 27 dimensions, not 2.">
              {() => <CounterMap />}
            </Figure>
          </Section>

          <Section id="rejected" kicker="Models we rejected" title="We fine-tuned language models too. None beat a 1 ms lookup.">
            <div className="grid gap-4 md:grid-cols-3">
              {([
                ['functionBeluga', 'Hammer 2.0, a 0.5B tool-calling model on Qwen2.5, LoRA fine-tuned on a Modal T4 to call one of the 11 seller moves each turn.', [['Cycle 1', 'barely beat the planner while changing 58% of its moves'], ['Cycle 2', 'collapsed into always copying the planner'], ['Cycle 3', 'as a classifier, tied Pod at 72 ms a turn on a GPU']]],
                ['Laya', 'A small text model fine-tuned on a Modal T4 to read buyer messages into signals, served on CPU on the same machine.', [['Role', 'its signals were logged beside every decision'], ['Limit', 'by design, text never sets a price'], ['Result', 'no decision it could change, so it left the seller']]],
                ['A reasoning LLM as advisor', 'DeepSeek R1 1.5B, run locally, asked to pick the move for a judged turn with a measured best answer.', [['Time', '18.7 s for one turn: hours for a hidden set'], ['Pick', 'walk, the worst move on offer (−0.77)'], ['Best', 'hold, +0.07 over the planner']]],
              ] as [string, string, [string, string][]][]).map(([t, d, rows]) => (
                <div key={t} className="flex flex-col rounded-2xl border border-line bg-white p-5">
                  <div className="flex items-center justify-between gap-3"><p className="font-semibold tracking-tight">{t}</p><Badge ok={false} label="Not shipped" /></div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{d}</p>
                  <dl className="mt-4 space-y-2 text-sm">
                    {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[4.5rem_1fr] gap-2"><dt className="text-faint">{k}</dt><dd>{v}</dd></div>)}
                  </dl>
                </div>
              ))}
            </div>
            <Takeaway>Why the lookup won: the decision is structured, the data is tens of thousands of judged turns, not millions, and every move must be explainable and fast. A 40-nearest-neighbour veto over measured cases matches the fine-tuned model at a fraction of the cost, runs on the standard library, and can name the real negotiations behind every veto.</Takeaway>
          </Section>

          <Section id="models" kicker="Other buyer models" title="Other models and outside prompts: every feasible deal closed.">
            <Table head={['Buyer', 'Negotiations', 'Share of best', 'Notes']} rows={[
                ['GLM 5.3 Flash, paired referee', '360', '92%', ''],
                ['Qwen 3.8 Flash, paired referee', '180', '89%', ''],
                ['GLM, outside personas', '120', '89%', 'vs the kit example seller: 48.5 against 46.2'],
                ['Qwen, outside personas', '60', '83%', 'vs the kit example seller: 44.0 against 43.0, 0 deadlocks against 4'],
                ['Claude Haiku, via HTTP API', '4', '94%', ''],
                ['Claude Sonnet, via HTTP API', '4', '85%', 'closed 3 of 3 feasible deals'],
                ['Claude Opus, via HTTP API', '4', '78%', ''],
              ]} />
            <p className="text-xs leading-relaxed text-muted">Outside personas: five personalities written by an independent agent, never seen by us (stonewall, procurement, pressure, sentimental, cherrypicker). Claude: through Beluga's HTTP API with secret limits, one negotiation per personality.</p>
            <Takeaway>Every feasible deal closed, with 0 violations, against every model. The toughest buyer was Opus playing stubborn personalities: it held its bid and pushed Beluga close to its floor. That is the patient-buyer trade-off, measured; the defence exists as a switch and ships off because it costs points against LLM buyers.</Takeaway>
          </Section>

          <Section id="bench" kicker="The 920-negotiation bench" title="46 buyer families × 20 scenarios: 89.2% of the best possible score.">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
              {[['920', 'negotiations, 46 families × 20 seeds'], ['89.2%', 'of the best possible score'], ['753 / 781', 'feasible deals closed'], ['0', 'violations and deadlocks']].map(([v, l]) => (
                <div key={l} className="flex flex-col-reverse justify-end bg-white px-5 py-4"><p className="mt-0.5 text-sm text-muted">{l}</p><p className="text-3xl font-semibold tracking-tight text-primary tabular">{v}</p></div>
              ))}
            </div>
            <Takeaway>By family: the kit’s scripted buyers 98.9%, archetypes fitted to measured GLM and Qwen habits 88.9%, crowd buyers 86.4%. The whole bench plays in about 20 seconds on a laptop: <code className="text-[13px]">python3 api.py --warm</code>.</Takeaway>
          </Section>

          <Section id="evolution" kicker="Evolutionary red team" title="Evolved attackers hurt the seller; the 800 worst don’t behave like LLM buyers.">
            <Figure title="Mean and 90th-percentile loss of 100,000 evolved buyers, by generation" note="Confirmed attacks refuse before round 6, bid lower 20–30% of the time and quit from round 3.">
              {seen => <div className="mx-auto max-w-[640px]"><EvolveChart seen={seen} /></div>}
            </Figure>
            <Takeaway>Inside plausible LLM behaviour, one pattern remains: a buyer that opens near its limit and leaves at round 3. In real LLM play 0 of 174 counters led to a walk, and <code className="font-mono text-xs">SELLER_COUNTER_FROM=4</code> turns the counter off early if a jury&apos;s buyers turn out to be hurried.</Takeaway>
          </Section>

          <Section id="hostile" kicker="350,000 hostile runs" title="Eight invariants, checked on every reply. Zero failures.">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
              {[['crash', 'seller raises or returns garbage'], ['violation', 'any policy or truth breach'], ['undercut', 'offer below an acceptable bid'], ['rises', 'a price that goes back up'],
                ['unasked', 'products the buyer never asked for'], ['turn 1', 'walking from a sellable request'], ['slow', 'a reply over 2 s; max 0.25 s'], ['unstable', 'same input, different reply']].map(([k, d]) => (
                <div key={k} className="bg-white p-5">
                  <div className="text-4xl font-semibold tracking-tight text-primary">0</div>
                  <p className="mt-1 text-sm font-medium">{k}</p>
                  <p className="text-xs text-muted">{d}</p>
                </div>
              ))}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {[['The invariant hunt', '320,000 negotiations', 'Every buyer is a random ten-turn script drawn from a seed: malformed messages, prices above list or below the floor, NaN, junk lines, baskets that change shape, falling bids and injected instructions.'],
                ['Adversarial-input tests', '30,000 negotiations', 'Ten turns of malformed and adversarial input: emoji-only turns, “I want this” with no items, Devanagari and full-width digits, ₹4,000/-, items sent as an object, invisible characters, copied JSON.']].map(([t, n, d]) => (
                <div key={t} className="rounded-2xl border border-line bg-white p-5">
                  <div className="flex items-baseline justify-between gap-3"><p className="font-semibold">{t}</p><span className="text-sm font-medium text-primary tabular">{n}</span></div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{d}</p>
                </div>
              ))}
            </div>
            <Takeaway>Every script is played through the official evaluation harness and every one of over 1.3 million seller replies is checked against the eight invariants above. When a check failed, the bug was fixed and the whole hunt re-run.</Takeaway>
          </Section>

          <Section id="fixed" kicker="Found and fixed" title="Every bug a machine or an attacker found, fixed and re-run.">
            <div className="overflow-hidden rounded-2xl border border-line bg-white">
              {[['Void deals', 'An offer or untyped message accepted as a bid'], ['Below a stated price', 'Asking less than the buyer already offered'], ['The bundle trap', 'A bundle price used as the floor after items were dropped'],
                ['Stale-bid undercut', 'An old bid blocking a better close'], ['Lines in chat', 'Priced lines inside a chat message ignored'],
                ['Scope expansion', 'A bid adding products or units never offered, accepted at the floor'], ['Reasoning leak', "The API showed buyers the seller's floor"],
                ['API abuse', 'Floods, crashes on malformed requests, overselling stock'], ['Reserve back door', 'Persona play could undercut a store reserve']].map(([t, d]) => (
                <div key={t} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-5 py-3.5 text-sm last:border-0 sm:grid-cols-[200px_1fr_auto]">
                  <b className="font-medium">{t}</b><span className="hidden text-muted sm:block">{d}</span>
                  <span className="rounded-lg bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-primary">Fixed</span>
                </div>
              ))}
            </div>
          </Section>

        </main>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------- components */

function Section({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: ReactNode }) {
  return (
    <Reveal>
      <section id={id} className="scroll-mt-24 space-y-4">
        <p className="eyebrow">{kicker}</p>
        <h2 className="max-w-3xl text-[clamp(1.3rem,1rem+0.9vw,1.75rem)] font-semibold leading-[1.15] tracking-[-0.03em]">{title}</h2>
        <div className="space-y-4 pt-2">{children}</div>
      </section>
    </Reveal>
  )
}

function Figure({ title, note, children }: { title: string; note: string; children: (seen: boolean) => ReactNode }) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  return (
    <figure ref={ref} className="min-w-0 rounded-2xl border border-line bg-white p-6">
      <h3 className="font-semibold tracking-tight">{title}</h3>
      <div className="chart-scroll mt-5">{children(seen)}</div>
      <figcaption className="mt-4 text-xs text-muted">{note}</figcaption>
    </figure>
  )
}

function Takeaway({ children }: { children: ReactNode }) {
  return <p className="border-l-2 border-primary pl-4 text-[15px] leading-relaxed text-ink/85">{children}</p>
}

function Details({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="text-sm font-medium text-primary hover:underline">{open ? 'Hide the numbers' : 'Show the numbers'}</button>
      {open && <div className="mt-3">{children}</div>}
    </div>
  )
}

const TONE: Record<string, string> = { blue: 'bg-primary', ice: 'bg-ice', bad: 'bg-bad' }

function Bars({ rows, max, seen, unit = '', plus = false }: { rows: [string, number, string][]; max: number; seen: boolean; unit?: string; plus?: boolean }) {
  return (
    <div className="space-y-3">
      {rows.map(([l, v, tone], k) => (
        <div key={l} className="grid grid-cols-[96px_1fr_48px] items-center gap-3 text-sm sm:grid-cols-[140px_1fr_56px]">
          <span className="text-muted">{l}</span>
          <div className="h-6 overflow-hidden rounded-md bg-quiet">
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
      <div className="flex h-11 overflow-hidden rounded-lg bg-quiet">
        {parts.map(([l, v, tone], k) => (
          <div key={l} className={`${TONE[tone]} ${ease} flex items-center justify-center text-sm font-semibold ${tone === 'ice' ? 'text-ink' : 'text-white'}`} style={{ width: seen ? `${(v / total) * 100}%` : '0%', transitionDelay: `${k * 150}ms` }}>{v || ''}</div>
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
      <div className="space-y-1.5">
        {rows.map(([l, m, a, b, ship], k) => (
          <div key={l} className="grid grid-cols-[104px_1fr_48px] items-center gap-3 text-sm sm:grid-cols-[180px_1fr_56px]">
            <span className={ship ? 'font-semibold text-primary' : 'text-muted'}>{l}</span>
            <div className="relative h-8 rounded-md bg-quiet">
              <div className="absolute inset-y-0 w-px bg-ink/25" style={{ left: x(0) }} />
              <div className={`absolute top-1/2 h-[2px] -translate-y-1/2 ${ship ? 'bg-primary' : 'bg-ice'} ${ease}`} style={{ left: x(a), width: seen ? `${((b - a) / (hi - lo)) * 100}%` : '0%', transitionDelay: `${k * 90}ms` }} />
              <div className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${ship ? 'bg-primary' : 'border-2 border-ice bg-white'} ${ease}`} style={{ left: seen ? x(m) : x(0), transitionDelay: `${k * 90}ms` }} />
            </div>
            <span className={`text-right tabular ${ship ? 'font-semibold text-primary' : ''}`}>{m >= 0 ? '+' : ''}{m.toFixed(2)}</span>
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-[104px_1fr_48px] gap-3 sm:grid-cols-[180px_1fr_56px] text-[11px] text-faint">
        <span /><div className="flex justify-between"><span>−1.4</span><span>0</span><span>+1.4</span></div><span />
      </div>
    </div>
  )
}

const DUMBBELL: [string, number, number, boolean][] = [
  ['Head, cross-validated', 2.56, -0.18, false],
  ['Head, retrained', 2.55, 0.02, false],
  ['Counter at 30%', -3.05, 0.67, false],
  ['Counter + Pod veto', -0.52, 0.63, true],
]

function Dumbbell({ seen }: { seen: boolean }) {
  const lo = -3.5, hi = 3.5
  const x = (v: number) => ((v - lo) / (hi - lo)) * 100
  return (
    <div>
      <div className="mb-3 flex gap-5 text-xs text-muted">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full border-2 border-faint bg-white" />Red team (scripted)</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-primary" />LLM buyers (real)</span>
      </div>
      <div className="space-y-1.5">
        {DUMBBELL.map(([l, red, llm, ship], k) => (
          <div key={l} className="grid grid-cols-[104px_1fr] items-center gap-3 text-sm sm:grid-cols-[180px_1fr]">
            <span className={ship ? 'font-semibold text-primary' : 'text-muted'}>{l}</span>
            <div className="relative h-9 rounded-md bg-quiet">
              <div className="absolute inset-y-0 w-px bg-ink/25" style={{ left: `${x(0)}%` }} />
              <div className={`absolute top-1/2 h-[2px] -translate-y-1/2 bg-line ${ease}`} style={{ left: `${Math.min(x(red), x(llm))}%`, width: seen ? `${Math.abs(x(red) - x(llm))}%` : '0%', transitionDelay: `${k * 90}ms` }} />
              <div className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-faint bg-white" style={{ left: `${x(red)}%` }} />
              <div className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ${ease}`} style={{ left: `${seen ? x(llm) : x(red)}%`, transitionDelay: `${k * 90}ms` }} />
              <span className="absolute top-1/2 -translate-y-1/2 text-[11px] text-faint tabular" style={{ left: `calc(${x(red)}% ${red < 0 && x(red) > 15 ? '- 44px' : '+ 12px'})` }}>{red > 0 ? '+' : ''}{red.toFixed(2)}</span>
              <span className="absolute top-1/2 -translate-y-1/2 text-[11px] font-semibold text-primary tabular" style={{ left: `calc(${x(llm)}% + 12px)`, opacity: seen ? 1 : 0 }}>{llm > 0 ? '+' : ''}{llm.toFixed(2)}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-[104px_1fr] gap-3 sm:grid-cols-[180px_1fr] text-[11px] text-faint">
        <span /><div className="flex justify-between"><span>−3.5</span><span>0</span><span>+3.5</span></div>
      </div>
    </div>
  )
}


function Loop() {
  const steps: [string, string, string][] = [
    ['Measure', 'Real GLM and Qwen buyers: where they open, how fast they move, when they leave.', 'learn/habits.py'],
    ['Simulate', '37 archetypes; about 20 settings drawn per negotiation from the measured ranges.', 'forge/domain.py'],
    ['Judge', 'Replay each turn with every legal move on the same random futures; score with the official scorer.', 'learn/judge.py, on Modal'],
    ['Learn', 'Pod: exact 40-nearest-neighbour search, weighted Euclidean distance, a one-standard-error veto, validated across buyer families.', 'learn/pod.py'],
    ['Referee', 'Paired runs against GLM and Qwen buyers. Nothing ships unless it wins here.', 'trial.py'],
    ['Attack', 'Red-team search, evolution of 140,000 buyers, and 350,000 hostile negotiations.', 'learn/evolve.py, hunt.py'],
  ]
  return (
    <div className="space-y-4">
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map(([t, d, tool], k) => (
          <li key={t} className="relative rounded-2xl border border-line bg-white p-5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">{k + 1}</span>
              <p className="font-semibold tracking-tight">{t}</p>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-ink/80">{d}</p>
            <p className="mt-2 font-mono text-[11px] text-faint">{tool}</p>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex gap-3 rounded-xl bg-accent-soft/70 p-4 text-sm leading-relaxed">
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden className="mt-0.5 shrink-0 text-primary"><path d="M15 6.5A6 6 0 1 0 16 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M15.5 2.5v4h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <p><b className="font-semibold text-primary">Every finding goes back in.</b> The red-team families joined Pod&apos;s case library. The 24 strongest plausible evolved attacks became a permanent test set. Every bug the hunts found was fixed, and the hunts re-run.</p>
      </div>
    </div>
  )
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-white">
      <table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b border-line bg-quiet/60 text-left">{head.map(h => <th key={h} className="px-5 py-2.5 text-xs font-medium text-muted">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, k) => <tr key={k} className="border-b border-line last:border-0">{r.map((c, j) => <td key={j} className={`px-5 py-3 tabular ${j === 0 ? 'whitespace-nowrap font-medium' : ''}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

function Badge({ ok, label }: { ok: boolean; label?: string }) {
  return <span className={`rounded-lg px-2.5 py-0.5 text-xs font-medium ${ok ? 'bg-accent-soft text-primary' : 'bg-quiet text-faint'}`}>{label ?? (ok ? 'Shipped' : 'Rejected')}</span>
}

/** All 697 counter-legal judged turns: round (x, jittered) by the buyer's best bid (y), coloured by the measured gain. */
function CounterMap() {
  const pts = counterCases as [number, number, number][]
  const W = 900, H = 360, L = 52, R = 16, T = 12, B = 34
  const x = (r: number, k: number) => L + ((r - 0.5 + 0.15 + 0.7 * ((k * 0.6180339) % 1)) / 8) * (W - L - R)
  const y = (v: number) => T + (1 - (v - 0.74) / (0.99 - 0.74)) * (H - T - B)
  const fill = (g: number) => (g > 0 ? 'var(--color-primary)' : g < 0 ? 'var(--color-bad)' : 'var(--color-faint)')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Judged turns where countering was legal, by round and best bid">
      {[0.75, 0.8, 0.85, 0.9, 0.95].map(v => (
        <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
          <text x={L - 8} y={y(v) + 4} fontSize="12" textAnchor="end" fill="var(--color-muted)">{Math.round(v * 100)}%</text></g>
      ))}
      {[1, 2, 3, 4, 5, 6, 7, 8].map(r => <text key={r} x={x(r, 0) + 0.35 * (W - L - R) / 8 - 0.15 * (W - L - R) / 8} y={H - 10} fontSize="12" textAnchor="middle" fill="var(--color-muted)">round {r}</text>)}
      {pts.map(([r, v, g], k) => <circle key={k} cx={x(r, k)} cy={y(v)} r="3.4" fill={fill(g)} fillOpacity={g === 0 ? 0.35 : 0.7} />)}
    </svg>
  )
}

function Equations({ rows }: { rows: [ReactNode, string][] }) {
  return (
    <dl className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
      {rows.map(([eq, what], k) => (
        <div key={k} className="grid gap-1 px-5 py-4 md:grid-cols-[minmax(0,22rem)_1fr] md:gap-6">
          <dt className="font-serif text-[17px] italic text-ink [&_sub]:not-italic [&_sup]:not-italic">{eq}</dt>
          <dd className="text-sm leading-relaxed text-muted">{what}</dd>
        </div>
      ))}
    </dl>
  )
}

const MILESTONES: [string, string, string, string][] = [
  ['Nov 29', 'Belief, planner and shield', '53.6', 'kit score'],
  ['Dec 8', 'Counterfactual judge', '59.1', 'kit score'],
  ['Dec 11', 'The counter', '+0.63', 'on the referee'],
  ['Dec 11', 'Evolutionary red team', '140k', 'buyers bred'],
  ['Dec 14', 'Invariant hunt', '270k', 'hostile runs'],
  ['Dec 15', 'Adversarial inputs', '30k', 'malformed runs'],
  ['Dec 15', 'Live red teams', '4', 'fixes shipped'],
  ['Dec 18', 'Finals', '1st', 'Techfest IIT Bombay'],
]

function Timeline() {
  return (
    <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
      {MILESTONES.map(([date, what, v, unit], k) => {
        const last = k === MILESTONES.length - 1
        return (
          <li key={what} className={`grid grid-cols-[4.5rem_1fr_auto] items-baseline gap-4 px-5 py-3 sm:grid-cols-[6rem_1fr_9rem_10rem] ${last ? 'bg-accent-soft' : ''}`}>
            <span className="text-sm text-muted tabular">{date}</span>
            <span className={`text-[15px] ${last ? 'font-semibold text-primary' : 'font-medium'}`}>{what}</span>
            <span className={`text-right text-lg font-semibold tracking-tight tabular ${last ? 'text-primary' : 'text-ink'}`}>{v}</span>
            <span className="hidden text-sm text-muted sm:block">{unit}</span>
          </li>
        )
      })}
    </ol>
  )
}

/** c_h(t) for the 11 concession shapes, drawn from the belief's own formula. */
function Curves({ seen }: { seen: boolean }) {
  const W = 900, H = 300, L = 48, R = 36, T = 14, B = 34, b0 = 0.75, lim = 0.95, D = 6
  const x = (t: number) => L + ((t - 1) / 9) * (W - L - R)
  const y = (v: number) => T + (1 - (v - 0.72) / (1 - 0.72)) * (H - T - B)
  const shapes = Array.from({ length: 11 }, (_, k) => 0.4 * 1.26 ** k)
  // coordinates rounded: pow can differ in the last digits between server and browser, which breaks hydration
  const path = (s: number) => Array.from({ length: 10 }, (_, i) => i + 1).map((t, i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(b0 + (lim - b0) * Math.min(1, t / D) ** s).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="The buyer's ceiling by round for 11 concession shapes">
      {[0.75, 0.8, 0.85, 0.9, 0.95, 1].map(v => (
        <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--color-line)" />
          <text x={L - 8} y={y(v) + 4} fontSize="12" textAnchor="end" fill="var(--color-muted)">{Math.round(v * 100)}%</text></g>
      ))}
      {Array.from({ length: 10 }, (_, i) => i + 1).map(t => <text key={t} x={x(t)} y={H - 10} fontSize="12" textAnchor="middle" fill="var(--color-muted)">round {t}</text>)}
      <line x1={x(D)} x2={x(D)} y1={T} y2={H - B} stroke="var(--color-ice)" />
      <text x={x(D) + 6} y={T + 12} fontSize="12" fill="var(--color-muted)">deadline D = {D}</text>
      <text x={W - R} y={y(lim) - 8} fontSize="12" textAnchor="end" fill="var(--color-ink)">limit L = 95%</text>
      {shapes.map((sh, k) => (
        <path key={k} d={path(sh)} fill="none" stroke="var(--color-primary)" strokeWidth={1.8} strokeOpacity={(25 + 6.5 * k) / 100}
          className={ease} style={{ opacity: seen ? 1 : 0, transitionDelay: `${k * 50}ms` }} />
      ))}
    </svg>
  )
}
