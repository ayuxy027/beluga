'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { EvolveChart, ease, useSeen } from '../graphs'
import { Nav } from '../nav'
import { Reveal } from '../reveal'
import families from './archetypes.json'

// Every number on this page is measured: the Pod research report, outputs/referee.txt, .cache/evolve/log.txt,
// .cache/domainbench-*.json, and the learn/hunt.py and learn/funny.py runs.

const TOC: [string, string, string][] = [
  ['build', 'system', 'The research loop'],
  ['build', 'journey', 'Built in three weeks'],
  ['build', 'compute', 'Compute'],
  ['seller', 'habits', 'What LLM buyers do'],
  ['seller', 'counter', 'The missing move'],
  ['seller', 'designs', 'Every design, tested'],
  ['seller', 'scripted', 'Scripted vs real buyers'],
  ['seller', 'pod', 'Pod, the learned head'],
  ['stress', 'models', 'Other buyer models'],
  ['stress', 'buyers', 'Every simulated buyer'],
  ['stress', 'evolution', 'Evolutionary red team'],
  ['stress', 'hostile', '350,000 hostile runs'],
  ['stress', 'fixed', 'Found and fixed'],
  ['stress', 'review', 'Reviewed, then attacked'],
]

export default function Research() {
  const [active, setActive] = useState('system')
  useEffect(() => {
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && setActive(e.target.id)), { rootMargin: '-35% 0px -60% 0px' })
    TOC.forEach(([, id]) => { const el = document.getElementById(id); if (el) io.observe(el) })
    return () => io.disconnect()
  }, [])

  return (
    <div className="min-h-screen">
      <Nav />
      <header className="mx-auto max-w-6xl px-5 pt-14 lg:px-8">
        <p className="eyebrow">Research report</p>
        <h1 className="mt-3 max-w-4xl text-[clamp(2.4rem,1rem+4.2vw,4.6rem)] font-semibold leading-[0.97] tracking-[-0.05em]">How Beluga found the one move the seller was missing.</h1>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[['What shipped', 'Counter an acceptable bid once, 30% of the way back. Pod vetoes it where measured cases say it loses.'],
            ['How we know', 'Paired runs against GLM and Qwen buyers, three seeds, all above zero; checked on outside personas and on Claude Haiku, Sonnet and Opus.'],
            ['What it cost', '0 violations and 0 deadlocks across 350,000 hostile negotiations. About 1 ms a turn.']].map(([t, d]) => (
            <div key={t} className="rounded-2xl border border-line bg-white p-5">
              <p className="text-sm font-semibold text-primary">{t}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-ink/85">{d}</p>
            </div>
          ))}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-5">
          {[['+0.73', 'best gain over the planner'], ['32,482', 'judged decision turns'], ['61', 'simulated buyer families'], ['140,000', 'evolved attackers'], ['350,000', 'hostile negotiations']].map(([v, l]) => (
            <div key={l} className="flex flex-col-reverse bg-white px-5 py-4">
              <dt className="mt-0.5 text-sm text-muted">{l}</dt>
              <dd className="text-3xl font-semibold tracking-tight text-primary tabular">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="mx-auto grid max-w-6xl gap-12 px-5 pb-28 pt-16 lg:grid-cols-[190px_minmax(0,1fr)] lg:px-8">
        <aside className="hidden lg:block">
          <nav className="sticky top-24 space-y-6 text-sm">
            {[['build', 'How it was built'], ['seller', 'The seller'], ['stress', 'Stress testing']].map(([part, name]) => (
              <div key={part}>
                <p className="mb-2 text-xs font-semibold text-faint">{name}</p>
                <ul className="space-y-1 border-l border-line">
                  {TOC.filter(t => t[0] === part).map(([, id, l]) => (
                    <li key={id}><a href={`#${id}`} className={`-ml-px block border-l-2 py-1 pl-3 transition ${active === id ? 'border-primary font-medium text-primary' : 'border-transparent text-muted hover:text-ink'}`}>{l}</a></li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 space-y-24">
          <Part name="How it was built" />

          <Section id="system" kicker="The research loop" title="A closed loop: measure, simulate, judge, learn, referee, attack.">
            <Loop />
          </Section>

          <Section id="journey" kicker="Built in three weeks" title="From a planner to a measured, attacked seller.">
            <Journey />
          </Section>

          <Section id="compute" kicker="Compute" title="The research ran on Modal; the seller runs on plain Python at no cost.">
            <div className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
              {[['2 × 230', 'judging jobs on Modal', 'each about 10 minutes, every turn of 20 negotiations per job'],
                ['1.2 million', 'negotiations of evolution', '100,000 buyers, 6 scenarios, both sellers; up to 120 containers at once'],
                ['350,000', 'hostile negotiations', 'on 32-CPU Modal containers, checked reply by reply'],
                ['under $1', 'of LLM spend on the referee', '540 paired GLM and Qwen negotiations, replies cached']].map(([v, l, d]) => (
                <div key={l} className="bg-white p-5">
                  <div className="text-2xl font-semibold tracking-tight text-primary tabular">{v}</div>
                  <p className="mt-1 text-sm font-medium">{l}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{d}</p>
                </div>
              ))}
            </div>
          </Section>

          <Part name="The seller" />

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

          <Section id="pod" kicker="Pod, the learned head" title="Pod can only veto the counter.">
            <div className="grid gap-4 md:grid-cols-3">
              {[['Labels', 'A judge replays every negotiation with each legal move and scores them with the official scorer. 32,482 judged turns.'],
                ['Decision', 'The 40 nearest measured cases on 27 features. Vetoes the counter only when it loses by more than one standard error.'],
                ['Validation', 'Cross-validated by buyer family, not by seed. 22 ms per check, standard library only.']].map(([t, d]) => (
                <div key={t} className="rounded-2xl border border-line bg-white p-5"><p className="text-sm font-semibold text-primary">{t}</p><p className="mt-2 text-sm leading-relaxed text-ink/80">{d}</p></div>
              ))}
            </div>
          </Section>

          <Part name="Stress testing" />

          <Section id="models" kicker="Other buyer models" title="Other models and outside prompts: every feasible deal closed.">
            <Figure title="Share of the best possible score, by the model playing the buyer" note="Outside personas: five personalities written by an independent agent, never seen by us (stonewall, procurement, pressure, sentimental, cherrypicker). Claude: live through the HTTP API with secret limits, one negotiation per personality.">
              {() => <Table head={['Buyer', 'Negotiations', 'Share of best', 'Notes']} rows={[
                ['GLM 5.3 Flash, paired referee', '360', '92%', ''],
                ['Qwen 3.8 Flash, paired referee', '180', '89%', ''],
                ['GLM, outside personas', '120', '89%', 'vs the kit example seller: 48.5 against 46.2'],
                ['Qwen, outside personas', '60', '83%', 'vs the kit example seller: 44.0 against 43.0, 0 deadlocks against 4'],
                ['Claude Haiku, live API', '4', '94%', ''],
                ['Claude Sonnet, live API', '4', '85%', 'closed 3 of 3 feasible deals'],
                ['Claude Opus, live API', '4', '78%', ''],
              ]} />}
            </Figure>
            <Takeaway>Every feasible deal closed, with 0 violations, against every model. The toughest buyer was Opus playing stubborn personalities: it held its bid and pushed Beluga close to its floor. That is the patient-buyer trade-off, measured; the defence exists as a switch and ships off because it costs points against LLM buyers.</Takeaway>
          </Section>

          <Section id="buyers" kicker="Every simulated buyer" title="61 buyer families, 3,180 negotiations, 0 violations.">
            <Figure title="Share of the best possible score, one dot per buyer family" note="Archetypes are fitted to measured GLM and Qwen habits. Red-team families come from searching 400 random buyers for the 24 that cost the seller most, so they sit low by design.">
              {seen => <Families seen={seen} />}
            </Figure>
          </Section>

          <Section id="evolution" kicker="Evolutionary red team" title="Evolved attackers hurt the seller; none behave like an LLM buyer.">
            <Figure title="Mean and 90th-percentile loss of 100,000 evolved buyers, by generation" note="Confirmed attacks refuse before round 6, bid lower 20–30% of the time and quit from round 3.">
              {seen => <EvolveChart seen={seen} />}
            </Figure>
            <Takeaway>Inside plausible LLM behaviour, one pattern remains: a buyer that opens near its limit and leaves at round 3. In real LLM play 0 of 174 counters led to a walk, and <code className="font-mono text-xs">SELLER_COUNTER_FROM=4</code> turns the counter off early if a jury&apos;s buyers turn out to be hurried.</Takeaway>
          </Section>

          <Section id="hostile" kicker="350,000 hostile runs" title="Eight invariants, checked on every reply. Zero failures.">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
              {[['crash', 'seller raises or returns garbage'], ['violation', 'any policy or truth breach'], ['undercut', 'offer below an acceptable bid'], ['rises', 'a price that goes back up'],
                ['unasked', 'products the buyer never asked for'], ['turn 1', 'walking from a sellable request'], ['slow', 'a reply over 2 s (slowest 0.25 s)'], ['unstable', 'same input, different reply']].map(([k, d]) => (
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

          <Section id="review" kicker="Reviewed, then attacked" title="Five reviewers; every finding checked by a skeptic.">
            <div className="grid gap-4 md:grid-cols-2">
              <List title="Confirmed and fixed" ok items={['The first head voted “keep” 77% of the time', 'It was tuned in-family; now validated across families', 'The head could undo the cooperative guard', 'Unreadable first messages got a walk, not a question']} />
              <List title="Checked and refuted" items={['Buyers bidding above their limit', "A winner's curse in the labels", 'Snub counting errors', 'The held-bid fallback']} />
            </div>
          </Section>
        </main>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------- components */

function Part({ name }: { name: string }) {
  return <div className="flex items-center gap-4 text-sm font-semibold text-faint"><span>{name}</span><span className="h-px flex-1 bg-line" /></div>
}

function Section({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: ReactNode }) {
  return (
    <Reveal>
      <section id={id} className="scroll-mt-24 space-y-4">
        <p className="eyebrow">{kicker}</p>
        <h2 className="max-w-3xl text-[clamp(1.6rem,1.1rem+1.4vw,2.4rem)] font-semibold leading-[1.08] tracking-[-0.035em]">{title}</h2>
        <div className="space-y-4 pt-2">{children}</div>
      </section>
    </Reveal>
  )
}

function Figure({ title, note, children }: { title: string; note: string; children: (seen: boolean) => ReactNode }) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  return (
    <figure ref={ref} className="rounded-2xl border border-line bg-white p-6">
      <h3 className="font-semibold tracking-tight">{title}</h3>
      <div className="mt-5">{children(seen)}</div>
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
      <button onClick={() => setOpen(!open)} className="text-sm font-medium text-primary hover:underline">{open ? 'Hide the numbers' : 'Show the numbers'}</button>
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
              <span className="absolute top-1/2 -translate-y-1/2 text-[11px] text-faint tabular" style={{ left: `calc(${x(red)}% ${red < 0 ? '- 44px' : '+ 12px'})` }}>{red > 0 ? '+' : ''}{red.toFixed(2)}</span>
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

type Family = { buyer: string; kind: string; n: number; share: number; deals: number; violations: number; rounds: number }

function Families({ seen }: { seen: boolean }) {
  const rows = families as Family[]
  const W = 900, L = 120, R = 20, ROW = 160
  const x = (v: number) => L + v * (W - L - R)
  const lanes = [['archetype', 'Archetypes', 'var(--color-primary)'], ['red team', 'Red team', 'var(--color-ice)']] as const
  const H = lanes.length * ROW + 40
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Share of the best possible score for every buyer family">
      {[0, 0.25, 0.5, 0.75, 1].map(v => (
        <g key={v}>
          <line x1={x(v)} x2={x(v)} y1={10} y2={H - 30} stroke="var(--color-line)" />
          <text x={x(v)} y={H - 10} fontSize="12" textAnchor="middle" fill="var(--color-faint)">{v * 100}%</text>
        </g>
      ))}
      {lanes.map(([kind, name, colour], li) => {
        const fam = rows.filter(r => r.kind === kind).sort((a, b) => a.share - b.share)
        const cy = 20 + li * ROW + ROW / 2
        const placed: [number, number][] = []
        const med = fam[Math.floor(fam.length / 2)].share
        return (
          <g key={kind}>
            <text x={0} y={cy + 4} fontSize="13" fontWeight="600" fill="var(--color-ink)">{name}</text>
            <text x={0} y={cy + 20} fontSize="11" fill="var(--color-muted)">{fam.length} families</text>
            <line x1={x(med)} x2={x(med)} y1={cy - 62} y2={cy + 62} stroke={colour} strokeWidth="2" strokeDasharray="3 3" />
            <text x={x(med)} y={cy - 68} fontSize="11" fontWeight="600" textAnchor="middle" fill="var(--color-ink)">median {(med * 100).toFixed(0)}%</text>
            {fam.map((f, k) => {
              const px = x(f.share)
              let dy = 0
              for (let step = 0; step < 12; step++) {
                const c = step === 0 ? 0 : (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 11
                if (!placed.some(([a, b]) => Math.hypot(a - px, b - c) < 11)) { dy = c; break }
              }
              placed.push([px, dy])
              return <circle key={f.buyer} cx={px} cy={cy + dy} r="5.2" fill={colour} stroke="white" strokeWidth="1.2"
                className="transition-opacity duration-700" style={{ opacity: seen ? 1 : 0, transitionDelay: `${k * 15}ms` }}><title>{`${f.buyer}: ${(f.share * 100).toFixed(1)}%`}</title></circle>
            })}
          </g>
        )
      })}
    </svg>
  )
}

function Loop() {
  const steps: [string, string, string][] = [
    ['Measure', 'Real GLM and Qwen buyers: where they open, how fast they move, when they leave.', 'learn/habits.py'],
    ['Simulate', '37 archetypes; about 20 settings drawn per negotiation from the measured ranges.', 'forge/domain.py'],
    ['Judge', 'Replay each turn with every legal move on the same random futures; score with the official scorer.', 'learn/judge.py, on Modal'],
    ['Learn', 'Pod: 40 nearest judged turns, a lower confidence bound, validated across buyer families.', 'learn/pod.py'],
    ['Referee', 'Paired runs against GLM and Qwen buyers. Nothing ships unless it wins here.', 'trial.py'],
    ['Attack', 'Red-team search, evolution of 140,000 buyers, and 350,000 hostile negotiations.', 'learn/evolve.py, hunt.py'],
  ]
  return (
    <div className="rounded-2xl border border-line bg-white p-6">
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map(([t, d, tool], k) => (
          <li key={t} className="relative rounded-xl border border-line bg-canvas/60 p-4">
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

function Journey() {
  const phases: [string, string, string][] = [
    ['Nov 29', 'Belief, planner and shield', 'Belief over the buyer’s limit, an expected-score planner and a shield on every line. 53.6 on the kit, against 48.5 for its example seller.'],
    ['Dec 8', 'Counterfactual judge and the first learned head', 'Counterfactual judging, the first learned head, and recognising the kit’s scripted buyers. 59.1 on the kit.'],
    ['Dec 11', 'The counter, found by the judge, confirmed by the referee', 'Seven designs judged on Modal and refereed against GLM and Qwen; only the counter cleared zero. +0.63 on two seeds.'],
    ['Dec 11', 'Evolutionary red team on Modal', '100,000 evolved attackers, then 40,000 inside plausible LLM behaviour. One pattern found, measured and switchable.'],
    ['Dec 14', 'Invariant hunt', '270,000 hostile negotiations. Four bugs found and fixed; the stated-price floor adds +0.10 on the referee.'],
    ['Dec 15', 'Adversarial inputs and the HTTP API', '30,000 ten-turn negotiations of malformed and adversarial input; the HTTP API and the live demo.'],
    ['Dec 15', 'Live red teams and other models', 'Three attackers, one reading the seller’s reasoning: scope check and API hardening shipped, referee unchanged. Outside personas and Claude buyers: every feasible deal closed.'],
  ]
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <ol className="relative space-y-3 border-l border-line pl-6">
        {phases.map(([d, t, x]) => (
          <li key={t} className="relative">
            <span className="absolute -left-[31px] top-4 h-3 w-3 rounded-full border-2 border-canvas bg-primary" />
            <div className="rounded-xl border border-line bg-white p-4">
              <p className="text-xs font-medium text-primary">{d}</p>
              <p className="mt-0.5 font-semibold tracking-tight">{t}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{x}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="h-fit rounded-2xl border border-line bg-white p-5">
        <p className="text-sm font-semibold">Kit reference score</p>
        <div className="mt-5 space-y-3">
          {[['Kit example seller', 48.5, false], ['Beluga, Nov 29', 53.6, false], ['Beluga, today', 59.1, true]].map(([l, v, now]) => (
            <div key={String(l)}>
              <div className="flex justify-between text-sm"><span className="text-muted">{l}</span><b className={now ? 'text-primary' : ''}>{String(v)}</b></div>
              <div className="mt-1 h-2 rounded-full bg-quiet"><div className={`h-full rounded-full ${now ? 'bg-primary' : 'bg-ice'}`} style={{ width: `${(Number(v) / 70) * 100}%` }} /></div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted">210 negotiations with the kit&apos;s own buyers and scorer, 0 violations.</p>
      </div>
    </div>
  )
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-white">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-line bg-quiet/60 text-left">{head.map(h => <th key={h} className="px-5 py-2.5 text-xs font-medium text-muted">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, k) => <tr key={k} className="border-b border-line last:border-0">{r.map((c, j) => <td key={j} className="px-5 py-3 tabular">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

function Badge({ ok, label }: { ok: boolean; label?: string }) {
  return <span className={`rounded-lg px-2.5 py-0.5 text-xs font-medium ${ok ? 'bg-accent-soft text-primary' : 'bg-quiet text-faint'}`}>{label ?? (ok ? 'Shipped' : 'Rejected')}</span>
}

function List({ title, items, ok = false }: { title: string; items: string[]; ok?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-5">
      <p className="text-sm font-semibold text-primary">{title}</p>
      <ul className="mt-3 space-y-2.5 text-sm">
        {items.map(i => <li key={i} className="flex gap-3"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ok ? 'bg-primary' : 'border border-faint'}`} />{i}</li>)}
      </ul>
    </div>
  )
}
