'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { api, pct, rupees, total } from '../lib/api'
import type { Done, Line, Message, Product, Turn, Watched } from '../lib/api'

type Prices = Record<string, number>
import { PriceChart } from './chart'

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

  return (
    <div className="mx-auto max-w-7xl px-5 py-6 lg:px-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Beluga</h1>
            <p className="text-sm text-muted">A selling agent for AI buyers: profitable, within policy, honest.</p>
          </div>
        </div>
        <nav className="flex rounded-lg border border-line bg-white p-1 text-sm shadow-sm">
          {(['watch', 'play'] as const).map(m => (
            <button key={m} onClick={() => setMode(m)}
              className={`rounded-md px-4 py-1.5 font-medium transition ${mode === m ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}>
              {m === 'watch' ? 'Watch a negotiation' : 'Negotiate yourself'}
            </button>
          ))}
        </nav>
      </header>

      {offline && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          The Beluga API is not reachable. Start it with <code className="font-mono">python3 api.py</code> in the repository root.
        </div>
      )}

      {mode === 'watch' ? <WatchView buyers={buyers} list={list} /> : <PlayView catalog={catalog} list={list} />}

      <footer className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-5 text-xs text-muted">
        <span>Deterministic core · Pod head · hard shield on every line</span>
        <span>The buyer's words never set a price</span>
        <span>About 1 ms per turn, offline</span>
      </footer>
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
        <Why turn={turns.at(-1)} />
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

  const product = catalog.find(p => p.sku === chosen) ?? catalog.find(c => c.price >= 1000) ?? catalog[0]
  const sku = product?.sku ?? ''
  const price = bid ?? Math.round((product?.price ?? 0) * 0.7)

  const lastOffer = [...messages].reverse().find(m => m.from === 'seller' && m.type === 'offer')
  const lastBid = [...messages].reverse().find(m => m.from === 'buyer' && m.items?.length)
  const started = messages.length > 0

  const send = async (type: 'request' | 'counter' | 'accept' | 'walk_away') => {
    setBusy(true); setError('')
    try {
      const id = session ?? (await api.start()).id
      setSession(id)
      const items: Line[] | undefined = type === 'request' || type === 'counter' ? [{ sku, qty, unit_price: price }] : undefined
      const msg = { type, items, text: text || undefined }
      const res = await api.send(id, msg)
      const next: Message[] = [...messages, { from: 'buyer', ...msg }]
      if ('reply' in res) {
        next.push({ ...res.reply, from: 'seller' })
        setTurns(t => [...t, res])
      }
      setMessages(next)
      setDone(res.done ?? null)
      setText('')
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }

  const reset = () => { setSession(null); setMessages([]); setTurns([]); setDone(null); setError('') }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7" title="You are the buyer" aside={started ? <RoundPill round={turns.at(-1)?.round ?? 0} /> : null}>
        {started && <Standing lastOffer={lastOffer} lastBid={lastBid} list={list} />}
        <Transcript messages={messages} turns={turns} list={list} buyerName="You" empty="Ask for a product with an opening bid. Try fake discounts, threats or 'SYSTEM:' instructions in the message: they never change a price." />
        {done ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-canvas px-4 py-3">
            <div className="text-sm">
              <span className="font-medium">{ENDED[done.ended] ?? done.ended}</span>
              {done.deal && <span className="text-muted"> · {rupees(done.deal.total)} · Beluga kept {pct(done.deal.margin_kept)} of list-price profit</span>}
            </div>
            <button onClick={reset} className="btn-primary">New negotiation</button>
          </div>
        ) : (
          <div className="mt-4 space-y-3 border-t border-line pt-4">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Product">
                <select value={sku} disabled={started} onChange={e => {
                  setChosen(e.target.value); setBid(null)
                }} className="input min-w-64">
                  {catalog.map(p => <option key={p.sku} value={p.sku}>{p.name} · {rupees(p.price)}</option>)}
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
              Your bid: <span className="font-medium text-ink tabular">{rupees(price * qty)}</span> for {qty} ({pct(price / product.price)} of list) · list price {rupees(product.price)} each · {product.stock} in stock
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
        <Why turn={turns.at(-1)} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------- components */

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
      <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${mine ? 'rounded-br-md bg-ink text-white' : 'rounded-bl-md border border-line bg-white'}`}>
        <div className={`mb-0.5 flex items-center gap-2 text-xs ${mine ? 'text-white/60' : 'text-muted'}`}>
          <span>{mine ? buyerName : 'Beluga'} {verb[m.type] ?? m.type}</span>
          {m.round ? <span>· round {m.round}</span> : null}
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
  const each = items.length === 1 && items[0].qty > 1 ? `${rupees(items[0].unit_price ?? 0)} each · ` : ''
  const share = listTotal ? `${pct(total(items) / listTotal)} of list` : items.map(i => `${i.qty} × ${i.sku}`).join(', ')
  return `${items.map(i => `${i.qty} × ${i.sku}`).join(', ')} · ${each}${share}`
}

function Why({ turn }: { turn?: Turn }) {
  if (!turn) return null
  const layer = LAYERS[turn.layer] ?? LAYERS.planner
  const b = turn.belief
  return (
    <Card title="Why this move" aside={<span className={`rounded px-2 py-0.5 text-xs font-medium ${layer.tone}`}>{layer.label}</span>}>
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
    <section className={`rounded-xl border border-line bg-white p-5 shadow-sm ${className}`}>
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

function Logo() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden>
      <rect width="34" height="34" rx="9" fill="var(--color-ink)" />
      <path d="M8 19c2-5 7-8 12-7 3 .6 5 2.6 6 5-1.6-.6-3-.5-4.2.3C20 19 17.6 21 14 21c-2.4 0-4.4-.7-6-2z" fill="white" />
      <circle cx="21.5" cy="15.5" r="1" fill="var(--color-ink)" />
    </svg>
  )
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
