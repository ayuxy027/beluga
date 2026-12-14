import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'
import { Graphs } from './graphs'
import { Nav } from './nav'
import { Legend, PathsChart, ShareBars } from './paths'
import type { Run } from './paths'
import { Reveal } from './reveal'
import { Whale } from './whale'
import snapshot from './buyers.json'

const RUNS = snapshot as Run[]
const HEAD = 'The AI seller that never gets talked down.'.split(' ')
const d = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

export default function Page() {
  return (
    <div>
      <Nav />

      <header id="top" className="relative h-[calc(100svh-4rem)] min-h-[700px] overflow-hidden">
        <Whale className="absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute left-0 top-0 h-[60%] w-[64%] bg-[radial-gradient(ellipse_at_30%_40%,var(--color-canvas)_40%,transparent_70%)]" />
        <div className="relative mx-auto max-w-6xl px-5 pt-[9vh] lg:px-8">
          <h1 className="max-w-[15ch] text-[clamp(2.8rem,1rem+5.2vw,6rem)] font-semibold leading-[0.93] tracking-[-0.055em]">
            {HEAD.map((w, k) => <span key={k}><span className="rise inline-block" style={d(60 + k * 45)}>{w}</span>{k < HEAD.length - 1 ? ' ' : ''}</span>)}
          </h1>
          <p className="rise mt-7 max-w-xl text-[clamp(1.15rem,0.9rem+0.6vw,1.45rem)] font-medium leading-snug tracking-[-0.015em]" style={d(420)}>
            Negotiates with AI shopping agents, sees through every bluff, and closes near the most each buyer will really pay.
          </p>
          <p className="rise mt-3 max-w-xl text-[15px] text-muted" style={d(470)}>
            A drop-in seller agent for stores that sell to AI buyers. One HTTP endpoint, plain JSON bids, about a millisecond a turn.
          </p>
          <div className="rise mt-8 flex flex-wrap gap-3" style={d(520)}>
            <Link href="/demo" className="btn-primary h-11 px-6">Open the live demo</Link>
            <a href="#film" className="btn h-11 px-5">Watch the film</a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 lg:px-8">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
          {[['350,000', 'hostile negotiations, 0 violations'], ['+0.73', 'points over the planner, real LLM buyers'], ['59.1', 'reference score, kit example 48.5'], ['~1 ms', 'per turn, offline']].map(([v, l]) => (
            <div key={l} className="bg-white px-5 py-6">
              <dd className="text-4xl font-semibold tracking-tight text-primary tabular">{v}</dd>
              <dt className="mt-1 text-sm text-muted">{l}</dt>
            </div>
          ))}
        </dl>
      </section>

      <Section id="film" title="One real negotiation, in sixty seconds." lede="A GLM buyer bluffs about competitors and a manager's cap. Beluga ignores the words, counters once, and closes at ₹626 against a hidden limit of ₹636.">
        <video className="w-full rounded-3xl border border-line bg-white" src="/film/beluga.mp4" poster="/film/beluga-poster.jpg" muted loop playsInline controls preload="metadata" />
      </Section>

      <Section id="results" title="Measured where it counts: against real LLM buyers." lede="Paired, repeated runs with the official scorer. No hand-picked negotiations.">
        <Graphs />
      </Section>

      <Section id="buyers" title="Four kinds of LLM buyer, one chart." lede="Tough, liar, friendly and busy, twenty negotiations each. Faint lines are single negotiations; bold lines are the typical price Beluga asks, round by round.">
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <figure className="rounded-2xl border border-line bg-white p-6">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h3 className="font-semibold tracking-tight">Beluga&apos;s offer, as a share of list price</h3>
              <span className="text-xs text-faint">round 1 to 10</span>
            </div>
            <PathsChart runs={RUNS} height={320} />
            <div className="mt-4"><Legend runs={RUNS} /></div>
          </figure>
          <figure className="flex flex-col rounded-2xl border border-line bg-white p-6">
            <h3 className="font-semibold tracking-tight">Share of the best possible score</h3>
            <p className="mt-1 mb-5 text-xs text-muted">Best possible: selling at each buyer&apos;s hidden limit.</p>
            <ShareBars runs={RUNS} />
            <Link href="/demo" className="btn mt-auto self-start">Run your own bench</Link>
          </figure>
        </div>
      </Section>

      <Section id="how" title="How it decides." lede="Deterministic where it must be. Learned only where measurement says the plan is wrong.">
        <div className="grid gap-4 md:grid-cols-3">
          {STAGES.map(([stage, line, steps]) => (
            <div key={stage} className="rounded-2xl border border-line bg-white p-6">
              <h3 className="text-lg font-semibold tracking-tight">{stage}</h3>
              <p className="mt-1 text-sm text-muted">{line}</p>
              <ul className="mt-5 space-y-3">
                {steps.map(([name, what]) => (
                  <li key={name} className="flex gap-3 text-sm">
                    <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    <span><b className="font-medium">{name}.</b> <span className="text-muted">{what}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section id="research" title="Every claim is measured." lede="Changes ship only if they win against LLM buyers.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[['32,482', 'judged decision turns teach Pod'], ['100,000', 'evolved attackers bred to beat it'], ['350,000', 'hostile negotiations, 0 violations'], ['3 of 3', 'LLM referee runs above zero']].map(([v, l]) => (
            <div key={l} className="rounded-2xl border border-line bg-white p-5">
              <div className="text-3xl font-semibold tracking-tight text-primary tabular">{v}</div>
              <p className="mt-1 text-sm text-muted">{l}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white">
          {LEDGER.map(([change, result, shipped]) => (
            <div key={change} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b border-line px-5 py-3.5 text-sm last:border-0 sm:grid-cols-[1fr_220px_auto]">
              <span>{change}</span>
              <span className="hidden text-muted tabular sm:block">{result}</span>
              <span className={`rounded-lg px-2.5 py-0.5 text-xs font-medium ${shipped ? 'bg-accent-soft text-primary' : 'bg-quiet text-faint'}`}>{shipped ? 'Shipped' : 'Rejected'}</span>
            </div>
          ))}
        </div>
        <Link href="/research" className="btn mt-6">Read the research report</Link>
      </Section>

      <section className="relative mx-auto mt-24 h-[620px] max-w-6xl overflow-hidden px-5 lg:px-8">
        <div aria-hidden className="absolute inset-0"><Whale shape="rise" dot={3.4} /></div>
        <Reveal className="relative ml-auto max-w-md pt-24 text-right">
          <h2 className="text-[clamp(2.2rem,1.4rem+2.6vw,3.6rem)] font-semibold leading-[1] tracking-[-0.04em]">Think you can talk it down?</h2>
          <p className="mt-5 text-muted">Bluff, threaten, claim a competitor or paste a fake system prompt. The price only moves for a better bid.</p>
          <Link href="/demo?tab=play" className="btn-primary mt-8 h-11 px-6">Try to talk it down</Link>
        </Reveal>
      </section>

      <footer className="mx-auto mt-8 flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-line px-5 py-8 text-sm text-muted lg:px-8">
        <span className="text-base font-semibold tracking-[-0.03em] text-ink">beluga</span>
        <span>Standard-library Python, offline, no cost per negotiation</span>
      </footer>
    </div>
  )
}

const STAGES: [string, string, [string, string][]][] = [
  ['Understand', 'What is the buyer really offering?', [
    ['Read', 'bids as shares of list, sloppy input read as meant'],
    ['Belief', "a posterior over the buyer's limit and deadline"],
  ]],
  ['Decide', 'What price scores best?', [
    ['Planner', 'sell now, wait, or risk the walk'],
    ['Rules', 'never below a price the buyer stated'],
    ['Counter', 'an acceptable bid is countered once'],
    ['Pod', 'vetoes the counter where it measurably loses'],
  ]],
  ['Guard', 'Can this line be sent?', [
    ['Shield', 'every line checked against policy and stock'],
    ['Words', 'fixed templates, only true numbers'],
  ]],
]

const LEDGER: [string, string, boolean][] = [
  ['Counter once, 30% of the way back', '+0.63, +0.63, +0.57', true],
  ["Never ask below the buyer's stated price", '+0.10', true],
  ['Belief calibrated to LLM habits', '−1.0, −1.2', false],
  ['Pod retrained on archetypes', '−0.10, −0.11', false],
]

function Section({ id, title, lede, children }: { id: string; title: string; lede: string; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-28 lg:px-8">
      <Reveal>
        <h2 className="max-w-3xl text-[clamp(1.9rem,1.3rem+2vw,3rem)] font-semibold leading-[1.05] tracking-[-0.035em]">{title}</h2>
        <p className="mt-4 mb-10 max-w-xl text-muted">{lede}</p>
      </Reveal>
      <Reveal delay={120}>{children}</Reveal>
    </section>
  )
}
