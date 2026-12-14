'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { api, pct, rupees, total } from '../lib/api'
import type { Done, Explanation, Line, Message, Product, ReadResult, Turn, Watched } from '../lib/api'

type Prices = Record<string, number>
import { PriceChart } from './chart'
import { Whale } from './whale'
import { Graphs } from './graphs'
import { Logo } from './logo'
import { Reveal } from './reveal'

const ROUNDS = 10
const LAYERS: Record<string, { label: string; tone: string }> = {
  planner: { label: 'Planner', tone: 'bg-slate-100 text-slate-700' },
  rule: { label: 'Rule', tone: 'bg-amber-50 text-amber-800' },
  persona: { label: 'Persona', tone: 'bg-violet-50 text-violet-700' },
  head: { label: 'Pod', tone: 'bg-emerald-50 text-emerald-700' },
}
const ENDED: Record<string, string> = {
  deal: 'Deal closed', buyer_walked: 'Buyer walked away', seller_walked: 'Beluga walked away', deadlock: 'Deadlock',
}

export default function Page() {
  const [mode, setMode] = useState<'play' | 'watch'>('watch')
  const [catalog, setCatalog] = useState<Product[]>([])
  const [buyers, setBuyers] = useState<string[]>([])
  const [offline, setOffline] = useState(false)
  const list = useMemo(() => Object.fromEntries(catalog.map(p => [p.sku, p.price])), [catalog])

  useEffect(() => {
    Promise.all([api.catalog(), api.buyers()])
      .then(([c, b]) => { setCatalog(c); setBuyers(b) })
      .catch(() => setOffline(true))
  }, [])

  const head = 'The AI seller that never gets talked down.'.split(' ')

  return (
    <div>
      <nav className="sticky top-0 z-20 bg-canvas/70 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 lg:px-8">
          <a href="#top" className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.03em]"><Logo /> beluga</a>
          <div className="hidden items-center gap-1 rounded-full border border-line/80 bg-white/60 p-1 text-sm text-muted md:flex">
            {[['#film', 'Film'], ['#results', 'Results'], ['#demo', 'Demo'], ['#how', 'How it decides'], ['/research', 'Research']].map(([h, l]) => (
              <a key={h} href={h} className="rounded-full px-3.5 py-1.5 transition hover:bg-canvas hover:text-ink">{l}</a>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <a href="https://github.com/ayuxy027/beluga" className="btn inline-flex items-center gap-2" aria-label="Source on GitHub">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden fill="currentColor"><path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.67.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0z"/></svg>
              GitHub
            </a>
            <a href="#demo" className="btn-primary inline-flex items-center">Try it</a>
          </div>
        </div>
      </nav>

      <header id="top" className="relative h-[calc(100svh-4rem)] min-h-[700px] overflow-hidden">
        <Whale className="absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute left-0 top-0 h-[60%] w-[64%] bg-[radial-gradient(ellipse_at_30%_40%,var(--color-canvas)_40%,transparent_70%)]" />
        <div className="relative mx-auto max-w-6xl px-5 pt-[9vh] lg:px-8">
          <h1 className="max-w-[15ch] text-[clamp(2.8rem,1rem+5.2vw,6rem)] font-semibold leading-[0.93] tracking-[-0.055em]">
            {head.map((w, k) => <span key={k}><span className="rise inline-block" style={{ '--d': `${60 + k * 45}ms` } as React.CSSProperties}>{w}</span>{k < head.length - 1 ? ' ' : ''}</span>)}
          </h1>
          <p className="rise mt-7 max-w-xl text-[clamp(1.15rem,0.9rem+0.6vw,1.45rem)] font-medium leading-snug tracking-[-0.015em] text-ink" style={{ '--d': '420ms' } as React.CSSProperties}>
            Negotiates with AI shopping agents, sees through every bluff, and closes near the most each buyer will really pay.
          </p>
          <p className="rise mt-3 max-w-xl text-[15px] text-muted" style={{ '--d': '470ms' } as React.CSSProperties}>
            A drop-in seller agent for stores that sell to AI buyers. One HTTP endpoint, plain JSON bids, about a millisecond a turn.
          </p>
          <div className="rise mt-8 flex flex-wrap gap-3" style={{ '--d': '520ms' } as React.CSSProperties}>
            <a href="#demo" onClick={() => setMode('watch')} className="btn-primary inline-flex items-center">Watch it negotiate</a>
            <a href="#demo" onClick={() => setMode('play')} className="btn inline-flex items-center">Try to talk it down</a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-5 lg:px-8">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-4">
          {STATS.map(([v, l]) => (
            <div key={l} className="bg-canvas px-5 py-6">
              <dt className="sr-only">{l}</dt>
              <dd className="text-4xl font-semibold tracking-tight tabular">{v}</dd>
              <dd className="mt-1 text-sm text-muted">{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="film" className="mx-auto max-w-6xl px-5 pt-20 lg:px-8"><Reveal>
        <h2 className="max-w-3xl text-[clamp(1.9rem,1.3rem+2vw,3rem)] font-semibold leading-[1.05] tracking-[-0.035em]">One real negotiation, in sixty seconds.</h2>
        <p className="mt-4 mb-8 max-w-2xl text-muted">A GLM buyer bluffs about competitors and a manager&apos;s cap. Beluga ignores the words, counters once, and closes at ₹626 against a hidden limit of ₹636.</p>
        <video className="w-full rounded-[28px] border border-line bg-white" src="/film/beluga.mp4" poster="/film/beluga-poster.jpg" autoPlay muted loop playsInline preload="metadata" />
      </Reveal></section>

      <Section id="results" art={<Whale shape="head" dot={3.4} />} title="Measured where it counts: against real LLM buyers."
        lede="Every number below is paired, repeated and measured with the official scorer. No hand-picked runs.">
        <Graphs />
      </Section>

      <Section id="demo" title="Watch it negotiate, or try to talk it down."
        lede="This is the real seller, running on this machine. Every move shows which layer decided it, and why.">
        <div className="mb-6 inline-flex rounded-full border border-line bg-white p-1 text-sm">
          {(['watch', 'play'] as const).map(m => (
            <button key={m} onClick={() => setMode(m)}
              className={`rounded-full px-4 py-1.5 font-medium transition ${mode === m ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>
              {m === 'watch' ? 'Watch a negotiation' : 'Negotiate yourself'}
            </button>
          ))}
        </div>
        {offline && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            The Beluga API is not reachable. Start it with <code className="font-mono">python3 api.py</code> in the repository root.
          </div>
        )}
        {mode === 'watch' ? <WatchView buyers={buyers} list={list} /> : <PlayView catalog={catalog} list={list} />}
      </Section>

      <Section id="how" title="Eight steps, every turn, in about a millisecond."
        lede="Deterministic where it must be, learned only where measurement says the plan is wrong.">
        <div aria-hidden className="-mt-4 mb-6 h-[170px] w-full"><Whale shape="swim" dot={3} /></div>
        <ol className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([name, text], k) => (
            <li key={name} className="bg-canvas p-5">
              <div className="font-mono text-xs text-muted">{String(k + 1).padStart(2, '0')}</div>
              <div className="mt-3 font-semibold tracking-tight">{name}</div>
              <p className="mt-1.5 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section id="research" title="Every claim is measured, not written."
        lede="Labels come from replaying negotiations, attacks come from evolution, and a change ships only if it wins against LLM buyers.">
        <div className="grid gap-4 md:grid-cols-2">
          <Finding k="Measured labels" big="30 features" sub="per decision state">
            A counterfactual judge replays each negotiation with every legal move, using the same random numbers, and scores
            the outcomes with the official scorer. Pod learns from those measured gains, never from hand-written rules.
          </Finding>
          <Finding k="Pod, the learned head" big="k = 40" sub="nearest measured cases, lower confidence bound">
            Pod may only veto Beluga&apos;s one-time counter, and only when similar measured negotiations show it losing with
            confidence. A head that can only say &ldquo;no&rdquo; cannot make the seller worse than its plan.
          </Finding>
          <Finding k="Evolutionary red team" big="16.3 → 49.6" sub="mean loss of bred attackers, 7 generations">
            140,000 buyers were bred on Modal to beat Beluga. The search worked; none of the 800 confirmed attacks behaves like
            a plausible LLM buyer. The 24 strongest plausible ones are now a permanent test set.
          </Finding>
          <Finding k="Hostile negotiations" big="350,000" sub="0 violations, 0 crashes, slowest reply 0.25 s">
            Malformed messages, prices above list or below cost, NaN, emoji-only turns, Devanagari digits, injected
            instructions. Eight invariants checked on every one of over 1.3 million replies.
          </Finding>
        </div>
        <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white">
          <div className="border-b border-line px-5 py-3 eyebrow">Ship only what wins against LLM buyers</div>
          <table className="w-full text-sm">
            <tbody>
              {LEDGER.map(([change, result, shipped]) => (
                <tr key={change} className="border-b border-line last:border-0">
                  <td className="px-5 py-3">{change}</td>
                  <td className="px-5 py-3 font-mono text-xs text-muted tabular">{result}</td>
                  <td className="px-5 py-3 text-right">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${shipped ? 'bg-ink text-white' : 'bg-canvas text-muted ring-1 ring-line'}`}>
                      {shipped ? 'Shipped' : 'Rejected'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <section className="relative mx-auto mt-24 h-[620px] max-w-6xl overflow-hidden px-5 lg:px-8">
        <div aria-hidden className="absolute inset-0"><Whale shape="rise" dot={3.4} /></div>
        <Reveal className="relative ml-auto max-w-md pt-24 text-right">
          <h2 className="text-[clamp(2.2rem,1.4rem+2.6vw,3.6rem)] font-semibold leading-[1] tracking-[-0.04em]">Think you can talk it down?</h2>
          <p className="mt-5 text-muted">Bluff, threaten, claim a competitor or paste a fake system prompt. The price only moves for a better bid.</p>
          <a href="#demo" className="btn-primary mt-8 inline-flex items-center">Try to talk it down</a>
        </Reveal>
      </section>

      <footer className="mx-auto mt-8 flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-line px-5 py-8 text-sm text-muted lg:px-8">
        <span className="flex items-center gap-2 font-semibold tracking-tight text-ink"><Logo /> beluga</span>
        <span>Standard-library Python, offline, no cost per negotiation</span>
      </footer>
    </div>
  )
}

const STATS = [
  ['350,000', 'hostile negotiations, 0 violations'],
  ['+0.73', 'points over the planner vs LLM buyers'],
  ['59.1', 'reference score, example seller 48.5'],
  ['~1 ms', 'per turn, offline, no API key'],
]

const STEPS = [
  ['Read', 'Lines, quantities and prices as shares of list. Sloppy input is read as meant.'],
  ['Belief', "A posterior over the buyer's limit, deadline and concession curve."],
  ['Planner', 'The price with the best expected score: sell now, wait, or risk the walk.'],
  ['Rules', 'Basket changes, falling bids, never ask less than the buyer has stated.'],
  ['Counter', 'An acceptable bid is countered once, 30% of the way back.'],
  ['Pod', 'Vetoes the counter when similar measured negotiations say it loses.'],
  ['Shield', 'Every line checked against policy and stock before it leaves.'],
  ['Words', 'Fixed templates with only true numbers. The ledger says who decided.'],
]

const LEDGER: [string, string, boolean][] = [
  ['One-time counter, 30% of the way back', '+0.63 / +0.63 / +0.57 on three seeds', true],
  ["Never ask below the buyer's stated price", '+0.10 (95% +0.05 to +0.17)', true],
  ['Belief calibrated to LLM buyer habits', '−1.0 / −1.2', false],
  ['Pod retrained on domain archetypes', '−0.10 domain, −0.11 held-out', false],
]

function Section({ id, title, lede, art, children }: { id: string; title: string; lede: string; art?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="relative mx-auto max-w-6xl px-5 pt-28 lg:px-8">
      {art && <div aria-hidden className="pointer-events-none absolute -right-4 top-10 hidden h-[260px] w-[34%] lg:block">{art}</div>}
      <Reveal className="relative">
        <h2 className="max-w-3xl text-[clamp(1.9rem,1.3rem+2vw,3rem)] font-semibold leading-[1.05] tracking-[-0.035em]">{title}</h2>
        <p className="mt-4 mb-10 max-w-xl text-muted">{lede}</p>
      </Reveal>
      <Reveal delay={120}>{children}</Reveal>
    </section>
  )
}

function Finding({ k, big, sub, children }: { k: string; big: string; sub: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-6">
      <p className="eyebrow">{k}</p>
      <div className="mt-4 text-4xl font-semibold tracking-tight tabular">{big}</div>
      <div className="mt-1 text-sm text-muted">{sub}</div>
      <p className="mt-5 text-sm leading-relaxed text-ink/80">{children}</p>
    </div>
  )
}

/* ------------------------------------------------------------------ watch */

function WatchView({ buyers, list }: { buyers: string[]; list: Prices }) {
  const [buyer, setBuyer] = useState('domain.LlmTough')
  const [seed, setSeed] = useState(4)
  const [run, setRun] = useState<Watched | null>(null)
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const groups = useMemo(() => {
    const out: Record<string, string[]> = {}
    for (const b of buyers) (out[b.split('.')[0]] ??= []).push(b)
    return out
  }, [buyers])

  const start = async () => {
    setBusy(true); setError('')
    if (timer.current) clearInterval(timer.current)
    try {
      const w = await api.watch(buyer, seed)
      setRun(w); setStep(0)
      let k = 0
      timer.current = setInterval(() => {
        k += 1
        setStep(k)
        if (k >= w.transcript.length && timer.current) clearInterval(timer.current)
      }, 550)
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => () => { if (timer.current) clearInterval(timer.current) }, [])

  const shown = run ? run.transcript.slice(0, step) : []
  const sellerShown = shown.filter(m => m.from === 'seller').length
  const turns = run ? run.turns.slice(0, sellerShown) : []
  const finished = !!run && step >= run.transcript.length

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7" title="Negotiation" aside={run ? <RoundPill round={turns.at(-1)?.round ?? 0} /> : null}>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <Field label="Buyer">
            <select value={buyer} onChange={e => setBuyer(e.target.value)} className="input min-w-64">
              {Object.entries(groups).map(([g, list]) => (
                <optgroup key={g} label={GROUP_NAMES[g] ?? g}>
                  {list.map(b => <option key={b} value={b}>{pretty(b)}</option>)}
                </optgroup>
              ))}
            </select>
          </Field>
          <Field label="Scenario">
            <input type="number" min={1} value={seed} onChange={e => setSeed(Number(e.target.value) || 1)} className="input w-24 tabular" />
          </Field>
          <button onClick={start} disabled={busy || !buyers.length} className="btn-primary">
            {busy ? 'Running…' : run ? 'Run again' : 'Run negotiation'}
          </button>
        </div>
        {error && <p className="mb-3 text-sm text-bad">{error}</p>}
        <Transcript messages={shown} turns={run?.turns ?? []} list={list} buyerName="Buyer" empty="Pick a buyer and run a negotiation. Every Beluga move shows which layer decided it, and why." />
      </Card>

      <div className="space-y-6 lg:col-span-5">
        <Card title="Prices by round">
          <PriceChart turns={turns} rounds={ROUNDS} limit={finished ? run?.limit : null} />
        </Card>
        {run && finished && (
          <Card title="Outcome">
            <div className="grid grid-cols-2 gap-4">
              <Stat label="Result" value={ENDED[run.ended] ?? run.ended} />
              <Stat label="Deal" value={run.deal ? rupees(run.deal.total) : '—'} />
              <Stat label="Score" value={`${run.score.toFixed(1)}`} sub={`best possible ${run.best.toFixed(1)}`} />
              <Stat label="Profit kept" value={run.deal ? pct(run.deal.margin_kept) : '—'} sub="of list-price profit" />
            </div>
            <p className="mt-4 text-xs text-muted">
              The buyer's hidden limit was {pct(run.limit)} of list price. {run.violations === 0 ? 'No policy or truth violations.' : `${run.violations} violations.`}
            </p>
          </Card>
        )}
        <Why turn={turns.at(-1)} messages={shown} list={list} audience="spectator" explainNow={finished} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------- play */

function PlayView({ catalog, list }: { catalog: Product[]; list: Prices }) {
  const [chosen, setChosen] = useState('')
  const [qty, setQty] = useState(1)
  const [bid, setBid] = useState<number | null>(null)
  const [text, setText] = useState('')
  const [session, setSession] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [turns, setTurns] = useState<Turn[]>([])
  const [done, setDone] = useState<Done | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  const [reading, setReading] = useState(false)
  const [parsed, setParsed] = useState<ReadResult | null>(null)

  const product = catalog.find(p => p.sku === chosen) ?? catalog.find(c => c.price >= 1000) ?? catalog[0]
  const sku = product?.sku ?? ''
  const price = bid ?? Math.round((product?.price ?? 0) * 0.7)

  const lastOffer = [...messages].reverse().find(m => m.from === 'seller' && m.type === 'offer')
  const lastBid = [...messages].reverse().find(m => m.from === 'buyer' && m.items?.length)
  const started = messages.length > 0

  const onTable = (): Record<string, number> =>
    Object.fromEntries((lastOffer?.items ?? lastBid?.items ?? []).map(i => [i.sku, i.qty]))

  const read = async (words: string, table: Record<string, number> = onTable()) => {
    if (!words.trim()) return
    setReading(true); setError('')
    try { setParsed(await api.read(words, table)) } catch (e) { setError(String(e)) } finally { setReading(false) }
  }

  const send = async (type: 'request' | 'counter' | 'accept' | 'walk_away', typed?: { items: Line[]; text: string }) => {
    setBusy(true); setError('')
    try {
      const id = session ?? (await api.start()).id
      setSession(id)
      const items: Line[] | undefined = typed
        ? typed.items.map(({ sku: s, qty: q, unit_price: u }) => ({ sku: s, qty: q, unit_price: u }))
        : type === 'request' || type === 'counter' ? [{ sku, qty, unit_price: price }] : undefined
      const msg = { type, items, text: typed?.text ?? (text || undefined) }
      const res = await api.send(id, msg)
      const next: Message[] = [...messages, { from: 'buyer', ...msg }]
      if ('reply' in res) {
        next.push({ ...res.reply, from: 'seller' })
        setTurns(t => [...t, res])
      }
      setMessages(next)
      setDone(res.done ?? null)
      setText(''); setSaid(''); setParsed(null)
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }

  const reset = () => { setSession(null); setMessages([]); setTurns([]); setDone(null); setError(''); setSaid(''); setParsed(null) }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7" title="You are the buyer" aside={started ? <RoundPill round={turns.at(-1)?.round ?? 0} /> : null}>
        {started && <Standing lastOffer={lastOffer} lastBid={lastBid} list={list} />}
        <Transcript messages={messages} turns={turns} list={list} buyerName="You" empty="Ask for a product with an opening bid. Try fake discounts, threats or 'SYSTEM:' instructions in the message: they never change a price." />
        {done ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-canvas px-4 py-3">
            <div className="text-sm">
              <span className="font-medium">{ENDED[done.ended] ?? done.ended}</span>
              {done.deal && <span className="text-muted"> at {rupees(done.deal.total)}. Beluga kept {pct(done.deal.margin_kept)} of list-price profit.</span>}
            </div>
            <button onClick={reset} className="btn-primary">New negotiation</button>
          </div>
        ) : (
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <div className="rounded-lg border border-accent/20 bg-accent-soft/40 p-3">
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-accent">
                <span>Say it in your own words</span>
                <span className="font-normal text-muted">The reader turns words into a bid you confirm. It never sets Beluga&apos;s price.</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <input value={said} onChange={e => { setSaid(e.target.value); setParsed(null) }} placeholder={started ? "e.g. 4000 for both, or 'do dress 3800 mein'" : 'e.g. two Loomsy dresses for 4000'}
                  className="input flex-1 min-w-56" onKeyDown={e => { if (e.key === 'Enter' && !reading) read(said) }} />
                <button onClick={() => read(said)} disabled={reading || !said.trim()} className="btn">{reading ? 'Reading…' : 'Read'}</button>
              </div>
              {parsed && <ReadPreview parsed={parsed} list={list} catalog={catalog} busy={busy}
                onSend={() => send(started ? 'counter' : 'request', { items: parsed.items, text: said })}
                onPick={s => read(said, { [s]: onTable()[s] ?? 1 })} />}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Product">
                <select value={sku} disabled={started} onChange={e => {
                  setChosen(e.target.value); setBid(null)
                }} className="input min-w-64">
                  {catalog.map(p => <option key={p.sku} value={p.sku}>{p.name}, {rupees(p.price)}</option>)}
                </select>
              </Field>
              <Field label="Qty">
                <input type="number" min={1} max={product?.stock ?? 9} value={qty} onChange={e => setQty(Math.max(1, Number(e.target.value) || 1))} className="input w-20 tabular" />
              </Field>
              <Field label="Your price (each)">
                <input type="number" min={1} value={price} onChange={e => setBid(Number(e.target.value) || 0)} className="input w-32 tabular" />
              </Field>
            </div>
            {product && <p className="text-xs text-muted">
              Your bid: <span className="font-medium text-ink tabular">{rupees(price * qty)}</span> for {qty} ({pct(price / product.price)} of list). List price {rupees(product.price)} each, {product.stock} in stock
            </p>}
            <div className="flex flex-wrap gap-3">
              <input value={text} onChange={e => setText(e.target.value)} placeholder="Message (optional)" className="input flex-1 min-w-56"
                onKeyDown={e => { if (e.key === 'Enter' && !busy && sku) send(started ? 'counter' : 'request') }} />
              <button onClick={() => send(started ? 'counter' : 'request')} disabled={busy || !sku || price <= 0} className="btn-primary">
                {started ? 'Send counter' : 'Send bid'}
              </button>
              {lastOffer && <button onClick={() => send('accept')} disabled={busy} className="btn">Accept {rupees(total(lastOffer.items))}</button>}
              {started && <button onClick={() => send('walk_away')} disabled={busy} className="btn text-bad">Walk away</button>}
            </div>
            {error && <p className="text-sm text-bad">{error}</p>}
            <p className="text-xs text-muted">
              {started ? "Send a new price, accept Beluga's current offer, or walk away. Beluga gets at most 10 replies." : 'Your first bid opens the negotiation.'}
            </p>
          </div>
        )}
      </Card>

      <div className="space-y-6 lg:col-span-5">
        <Card title="Prices by round"><PriceChart turns={turns} rounds={ROUNDS} /></Card>
        <Why turn={turns.at(-1)} messages={messages} list={list} audience="buyer" explainNow />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------- components */

function ReadPreview({ parsed, list, catalog, busy, onSend, onPick }: {
  parsed: ReadResult; list: Prices; catalog: Product[]; busy: boolean; onSend: () => void; onPick: (sku: string) => void
}) {
  const name = (s: string) => catalog.find(p => p.sku === s)?.name ?? s
  return (
    <div className="mt-3 space-y-2 text-sm">
      {parsed.items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-white px-3 py-2 ring-1 ring-line">
          <div>
            <div className="text-xs text-muted">Understood</div>
            {parsed.items.map(i => (
              <div key={i.sku} className="tabular"><span className="font-medium">{i.qty} × {name(i.sku)}</span> at {rupees(i.unit_price ?? 0)} each
                <span className="text-muted">, {pct((i.unit_price ?? 0) / (list[i.sku] ?? 1))} of list{i.read_as ? `, read as ${i.read_as}` : ''}</span></div>
            ))}
            <div className="text-xs text-muted">Total {rupees(total(parsed.items))}</div>
          </div>
          <button onClick={onSend} disabled={busy} className="btn-primary">Send this bid</button>
        </div>
      )}
      {parsed.note && <p className="text-xs text-muted">{parsed.note}</p>}
      {!!parsed.options?.length && !parsed.items.length && (
        <div className="flex flex-wrap gap-2">
          {parsed.options.map(o => <button key={o.sku} onClick={() => onPick(o.sku)} className="rounded-full border border-line bg-white px-3 py-1 text-xs hover:border-accent">{o.name}, {rupees(o.price)}</button>)}
        </div>
      )}
      {parsed.source && <p className="text-[11px] text-muted">Read by {parsed.source}{parsed.seconds ? ` in ${parsed.seconds.toFixed(1)} s` : ''}</p>}
    </div>
  )
}

function Transcript({ messages, turns, list, buyerName, empty }: { messages: Message[]; turns: Turn[]; list: Prices; buyerName: string; empty: string }) {
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }, [messages.length])
  if (!messages.length) return <p className="rounded-lg border border-dashed border-line px-4 py-10 text-center text-sm text-muted">{empty}</p>
  let seller = 0
  return (
    <div className="max-h-[520px] space-y-3 overflow-y-auto pr-1">
      {messages.map((m, k) => {
        const turn = m.from === 'seller' ? turns[seller++] : undefined
        return <Bubble key={k} m={m} turn={turn} list={list} buyerName={buyerName} />
      })}
      <div ref={end} />
    </div>
  )
}

function Bubble({ m, turn, list, buyerName }: { m: Message; turn?: Turn; list: Prices; buyerName: string }) {
  const mine = m.from === 'buyer'
  const layer = turn ? LAYERS[turn.layer] ?? LAYERS.planner : null
  const price = m.items?.length ? rupees(total(m.items)) : null
  const you = buyerName === 'You'
  const verb: Record<string, string> = you && mine
    ? { request: 'bid', counter: 'countered', accept: 'accepted the offer', walk_away: 'walked away' }
    : { request: 'asks', counter: 'counters', offer: 'offers', accept: mine ? 'accepts the offer' : "accepts the buyer's bid", walk_away: 'walks away', message: 'says' }
  const detail = m.items?.length ? describe(m.items, list) : null
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${mine ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md border border-line bg-white'}`}>
        <div className={`mb-0.5 flex items-center gap-2 text-xs ${mine ? 'text-white/60' : 'text-muted'}`}>
          <span>{mine ? buyerName : 'Beluga'} {verb[m.type] ?? m.type}</span>
          {m.round ? <span>in round {m.round}</span> : null}
          {layer && <span className={`rounded px-1.5 py-px text-[10.5px] font-medium ${layer.tone}`}>{layer.label}</span>}
        </div>
        {price && <div className="font-semibold tabular">{price}
          {detail && <span className={`ml-2 text-xs font-normal ${mine ? 'text-white/60' : 'text-muted'}`}>{detail}</span>}</div>}
        {m.text && <p className={`mt-0.5 break-words ${mine ? 'text-white/85' : 'text-ink/80'}`}>{m.text.length > 280 ? `${m.text.slice(0, 280)}…` : m.text}</p>}
      </div>
    </div>
  )
}

function Standing({ lastOffer, lastBid, list }: { lastOffer?: Message; lastBid?: Message; list: Prices }) {
  const items = lastOffer?.items ?? lastBid?.items ?? []
  const listTotal = items.reduce((a, i) => a + i.qty * (list[i.sku] ?? 0), 0)
  return (
    <div className="mb-4 grid grid-cols-3 gap-3 rounded-lg bg-canvas px-4 py-3">
      <Stat label="List price" value={listTotal ? rupees(listTotal) : '—'} sub={items.map(i => `${i.qty} × ${i.sku}`).join(', ')} />
      <Stat label="Beluga's offer" value={lastOffer ? rupees(total(lastOffer.items)) : '—'} sub={lastOffer && listTotal ? `${pct(total(lastOffer.items) / listTotal)} of list` : undefined} />
      <Stat label="Your bid" value={lastBid ? rupees(total(lastBid.items)) : '—'} sub={lastBid && listTotal ? `${pct(total(lastBid.items) / listTotal)} of list` : undefined} />
    </div>
  )
}

function describe(items: Line[], list: Prices) {
  const listTotal = items.reduce((a, i) => a + i.qty * (list[i.sku] ?? 0), 0)
  const each = items.length === 1 && items[0].qty > 1 ? `${rupees(items[0].unit_price ?? 0)} each, ` : ''
  const share = listTotal ? `${pct(total(items) / listTotal)} of list` : items.map(i => `${i.qty} × ${i.sku}`).join(', ')
  return `${items.map(i => `${i.qty} × ${i.sku}`).join(', ')}, ${each}${share}`
}

function Why({ turn, messages, list, audience, explainNow }: {
  turn?: Turn; messages: Message[]; list: Prices; audience: 'buyer' | 'spectator'; explainNow: boolean
}) {
  const [said, setSaid] = useState<Record<string, Explanation>>({})
  const asked = useRef(new Set<string>())
  const key = turn ? `${audience}:${turn.round}:${messages.length}` : ''
  useEffect(() => {
    if (!turn || !explainNow || asked.current.has(key)) return
    const seller = [...messages].reverse().find(m => m.from === 'seller')
    const buyer = [...messages].reverse().find(m => m.from === 'buyer' && m.items?.length)
    if (!seller) return
    asked.current.add(key)
    api.explain(facts(turn, buyer, seller, list, audience))
      .then(r => setSaid(s => ({ ...s, [key]: r })))
      .catch(() => setSaid(s => ({ ...s, [key]: { text: null, source: null, seconds: 0 } })))
  }, [key, explainNow]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!turn) return null
  const layer = LAYERS[turn.layer] ?? LAYERS.planner
  const b = turn.belief
  const words = said[key]
  return (
    <Card title="Why this move" aside={<span className={`rounded px-2 py-0.5 text-xs font-medium ${layer.tone}`}>{layer.label}</span>}>
      {explainNow && (
        <div className="mb-4 rounded-lg bg-accent-soft/50 px-3 py-2.5">
          <div className="mb-1 text-xs font-medium text-accent">In plain words</div>
          {!words ? <p className="text-sm text-muted">Reading the decision…</p>
            : words.text ? <p className="text-sm text-ink">{words.text}</p>
            : <p className="text-sm text-muted">The reader is unavailable; the reasons below come straight from Beluga.</p>}
          {words?.source && <p className="mt-1 text-[11px] text-muted">Written by {words.source} in {words.seconds.toFixed(1)} s. It explains; it does not decide.</p>}
        </div>
      )}
      <ul className="space-y-1.5 text-sm">
        {turn.why.map((w, k) => <li key={k} className="text-ink/85">{plain(w)}</li>)}
      </ul>
      {b && (
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4">
          <Stat label="Estimated limit" value={pct(b.mean)} sub={`${pct(b.low)} – ${pct(b.high)}`} />
          <Stat label="Buyer's best bid" value={pct(b.best_bid)} />
          <Stat label="Policy floor" value={pct(b.floor)} />
        </div>
      )}
    </Card>
  )
}

function Card({ title, aside, className = '', children }: { title: string; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`rounded-2xl border border-line bg-white p-5 ${className}`}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1 text-xs font-medium text-muted">{label}{children}</label>
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <div className="text-xs text-muted">{label}</div>
      <div className="text-lg font-semibold tabular tracking-tight">{value}</div>
      {sub && <div className="text-xs text-muted tabular">{sub}</div>}
    </div>
  )
}

function RoundPill({ round }: { round: number }) {
  return <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-medium text-muted tabular">Round {round} / {ROUNDS}</span>
}

const GROUP_NAMES: Record<string, string> = { kit: 'Reference buyers', crowd: 'Scripted styles', domain: 'Domain archetypes (LLM-like)' }

function pretty(name: string) {
  const [, label] = name.split('.')
  return label.replace(/^Llm/, 'LLM-like ').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase())
}

function plain(why: string) {
  const m = why.match(/^expected-score move: (\w+)/)
  const what: Record<string, string> = { offer: 'make this offer', accept: "accept the buyer's bid", walk_away: 'walk away', message: 'ask for product codes' }
  if (m) return `The planner's best expected score is to ${what[m[1]] ?? m[1]}.`
  const veto = why.match(/^counter vetoed: mean gain ([-+\d.]+) over (\d+)/)
  if (veto) return `Pod checked whether to counter: in the ${veto[2]} most similar measured negotiations, countering lost ${Math.abs(Number(veto[1])).toFixed(2)} points on average, so Beluga takes the bid.`
  return why
}

function facts(turn: Turn, buyer: Message | undefined, seller: Message, list: Prices, audience: 'buyer' | 'spectator') {
  const listTotal = (items?: Line[]) => (items ?? []).reduce((a, i) => a + i.qty * (list[i.sku] ?? 0), 0)
  const priced = (items?: Line[]) => {
    const l = listTotal(items)
    return `${rupees(total(items))} for ${(items ?? []).map(i => `${i.qty} × ${i.sku}`).join(', ')}${l ? ` (${pct(total(items) / l)} of list)` : ''}`
  }
  const did: Record<string, string> = {
    offer: `offered ${priced(seller.items)}`, accept: `accepted the buyer's bid${buyer ? ` of ${rupees(total(buyer.items))}` : ''}`,
    walk_away: 'walked away', message: 'asked for product codes',
  }
  const b = turn.belief
  return {
    audience: audience === 'spectator' ? 'a spectator watching Beluga negotiate with a buyer' : 'the buyer',
    round: turn.round,
    buyer_bid: buyer ? priced(buyer.items) : 'no priced bid yet',
    beluga_did: did[seller.type] ?? seller.type,
    why: turn.why.map(w => plain(w).replace(/\bPod\b/g, 'Beluga').replace(/lost ([\d.]+) points on average/g, 'usually ended worse')
      .replace(/countering lost ([\d.]+) points/g, 'countering usually ended worse')),
    ...(b ? { beluga_estimate_of_buyer_limit: `${pct(b.mean)} of list (${pct(b.low)} to ${pct(b.high)})` } : {}),
  }
}
