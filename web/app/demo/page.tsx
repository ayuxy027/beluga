'use client'

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { api, pct } from '../../lib/api'
import type { Product, Status, Watched } from '../../lib/api'
import { PriceChart } from '../chart'
import { Nav } from '../nav'
import { GROUPS, Legend, PathsChart, byBuyer, colouring, label, summarise, useHidden } from '../paths'
import type { Run } from '../paths'
import { ENDED, PlayView, ROUNDS, Reasoning, Stat, Transcript } from './parts'

const PRESETS: [string, (all: string[]) => string[]][] = [
  ['LLM-style', all => all.filter(GROUPS[0].test)],
  ['Reference kit', all => all.filter(GROUPS[1].test)],
  ['Hostile', all => ['domain.FakeFloor', 'domain.FallingBluffer', 'domain.GatedLiar', 'domain.JunkSender', 'domain.DeepLowballer', 'domain.SteelDeal'].filter(b => all.includes(b))],
  ['Everything', all => all],
]
const DEFAULT = ['domain.LlmTough', 'domain.LlmLiar', 'domain.LlmFriendly', 'domain.LlmBusy']

export default function Demo() {
  // null until the URL is read in the browser, so neither tab flashes (or runs a bench) before the right one shows
  const [tab, setTab] = useState<'bench' | 'play' | null>(null)
  const [opened, setOpened] = useState<Set<'bench' | 'play'>>(new Set())
  const [catalog, setCatalog] = useState<Product[]>([])
  const [prices, setPrices] = useState<Record<string, number>>({})
  const [buyers, setBuyers] = useState<string[]>([])
  const [offline, setOffline] = useState(false)
  // list price of every product, sold out or not: replays of scripted buyers can name products no longer in stock
  const list = useMemo(() => ({ ...prices, ...Object.fromEntries(catalog.map(p => [p.sku, p.price])) }), [prices, catalog])

  useEffect(() => {
    const first = new URLSearchParams(window.location.search).get('tab') === 'play' ? 'play' : 'bench'
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the tab comes from the URL, known only in the browser
    setTab(first); setOpened(new Set([first]))
    let live = true
    Promise.all([api.catalog(), api.buyers(), api.prices()])
      .then(([c, b, p]) => { if (live) { setCatalog(c); setBuyers(b); setPrices(p); setOffline(false) } })
      .catch(() => { if (live) setOffline(true) })
    return () => { live = false }
  }, [])
  const refresh = useCallback(() => { api.catalog().then(setCatalog).catch(() => {}) }, [])  // stock after a deal

  const pick = (k: 'bench' | 'play') => {
    setTab(k)
    setOpened(o => (o.has(k) ? o : new Set([...o, k])))
    const url = new URL(window.location.href)
    if (k === 'play') url.searchParams.set('tab', 'play'); else url.searchParams.delete('tab')
    window.history.replaceState(null, '', url)
  }

  return (
    <div className="flex min-h-[100svh] flex-col">
      <Nav />
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 pb-10 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 pt-4 pb-6">
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.03em]">Live demo</h1>
            <p className="mt-1 text-muted">The real seller, running on this machine.</p>
          </div>
          <div className="inline-flex rounded-xl border border-line bg-white p-1 text-sm" role="tablist">
            {([['bench', 'Run a bench'], ['play', 'Negotiate yourself']] as const).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => pick(k)} className={`rounded-lg px-4 py-1.5 font-medium transition ${tab === k ? 'bg-primary text-white shadow-sm' : 'text-muted hover:text-ink'}`}>{l}</button>
            ))}
          </div>
        </div>
        {offline && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">The Beluga API is not reachable. Start it with <code className="font-mono">BELUGA_EXPLAIN=1 python3 api.py</code>, then reload.</p>}
        {/* Both tabs stay mounted once opened, so switching never loses a live negotiation or a bench */}
        {opened.has('bench') && <div hidden={tab !== 'bench'}><Bench buyers={buyers} list={list} /></div>}
        {opened.has('play') && <div hidden={tab !== 'play'} className="lg:h-[calc(100svh-13rem)]"><PlayView catalog={catalog} list={list} refresh={refresh} /></div>}
      </main>
    </div>
  )
}

/* ------------------------------------------------------------------ bench */

function Bench({ buyers, list }: { buyers: string[]; list: Record<string, number> }) {
  const [picked, setPicked] = useState<string[]>(DEFAULT)
  const [seeds, setSeeds] = useState(10)
  const [runs, setRuns] = useState<Run[]>([])
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [status, setStatus] = useState<Status | null>(null)
  const [took, setTook] = useState<{ s: number; cached: number; played: number } | null>(null)
  const [error, setError] = useState('')
  const [again, setAgain] = useState(0)
  const [mode, setMode] = useState<'offers' | 'bids'>('offers')
  const [hidden, toggle] = useHidden()
  const [focus, setFocus] = useState<string | null>(null)
  const [open, setOpen] = useState<Run | null>(null)

  // The bench follows the selection: every change runs it (debounced); a newer request cancels an older one, so a
  // double-mounted effect or fast clicking never sends two benches.
  useEffect(() => {
    if (!picked.length) return
    const ctl = new AbortController()
    let slowTimer: ReturnType<typeof setTimeout> | undefined
    const timer = setTimeout(async () => {
      setBusy(true); setError('')
      slowTimer = setTimeout(() => setSlow(true), 600)
      const t = performance.now()
      try {
        const r = await api.bench(picked, seeds, ctl.signal)
        setRuns(r.runs); setTook({ s: (performance.now() - t) / 1000, cached: r.cached, played: r.played })
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message)
      } finally {
        clearTimeout(slowTimer)
        if (!ctl.signal.aborted) { setBusy(false); setSlow(false) }
      }
    }, 160)
    return () => { clearTimeout(timer); clearTimeout(slowTimer); ctl.abort(); setBusy(false); setSlow(false) }
  }, [picked, seeds, again])

  // While a bench has to play new negotiations, show how far the precompute has got.
  useEffect(() => {
    if (!slow) return
    let live = true
    const tick = () => api.status().then(s => { if (live) setStatus(s) }).catch(() => {})
    tick()
    const id = setInterval(tick, 500)
    return () => { live = false; clearInterval(id) }
  }, [slow])

  const rerun = useCallback(() => setAgain(a => a + 1), [])
  const shown = useMemo(() => (picked.length ? runs : []), [picked.length, runs])
  const all = useMemo(() => summarise(shown), [shown])
  const { perBuyer } = useMemo(() => colouring(shown), [shown])

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <Picker buyers={buyers} picked={picked} setPicked={setPicked} seeds={seeds} setSeeds={setSeeds} rerun={rerun} busy={busy} />

      <div className="min-w-0 space-y-6">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3 xl:grid-cols-5">
          <Kpi value={all.n.toLocaleString()} label="negotiations"
            sub={took && all.n ? (took.played ? `${took.played} played, ${took.cached} cached, ${took.s.toFixed(1)} s` : `all from cache, ${took.s.toFixed(2)} s`) : ''} />
          <Kpi value={all.feasible ? `${Math.round((all.closed / all.feasible) * 100)}%` : '—'} label="closed, where a deal was possible"
            sub={all.n ? `${all.closed} of ${all.feasible}; in ${all.n - all.feasible} the buyer could not afford the floor` : ''} />
          <Kpi value={all.feasible ? `${(all.share * 100).toFixed(1)}%` : '—'} label="of the best possible score" sub="selling at each buyer's hidden limit" />
          <Kpi value={all.n ? String(all.violations) : '—'} label="policy or truth violations" />
          <Kpi value={all.n ? String(all.rounds) : '—'} label="median rounds" sub="of 10 at most" />
        </div>
        {error && <p className="msg-in rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">{error}</p>}

        <section className="rounded-2xl border border-line bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">How Beluga&apos;s price moves</h2>
              <p className="mt-1 max-w-2xl text-sm text-muted">
                {mode === 'offers' ? "Beluga's asking price" : "The buyers' bids"} as a share of list, round by round. Each faint line is one negotiation; each bold line is the typical path{perBuyer ? ' for one buyer' : ' for one group of buyers'}. Lines end when their negotiation ends: the row under the chart shows how many are still going. Hover the chart for exact values.
              </p>
            </div>
            <Segmented value={mode} set={setMode} options={[['offers', "Beluga's offers"], ['bids', "Buyers' bids"]]} />
          </div>
          <div className="relative mt-4">
            <div className={`transition-opacity duration-300 ${busy && slow ? 'opacity-35' : busy ? 'opacity-80' : ''}`}>
              {shown.length ? <PathsChart runs={shown} mode={mode} hidden={hidden} focus={focus} height={500} notes />
                : <div className="flex h-[300px] items-center justify-center text-sm text-muted">{picked.length ? 'Loading…' : 'Pick at least one buyer.'}</div>}
            </div>
            {busy && slow && (
              <div className="msg-in absolute inset-0 flex items-center justify-center">
                <div className="rounded-xl border border-line bg-white/95 px-5 py-4 text-center shadow-lg">
                  <p className="flex items-center justify-center gap-1.5 text-sm font-medium"><span className="dot" /><span className="dot" style={{ animationDelay: '120ms' }} /><span className="dot" style={{ animationDelay: '240ms' }} /><span className="ml-1">Playing negotiations not cached yet</span></p>
                  {status && status.total > 0 && !status.precomputed && (
                    <>
                      <div className="mt-3 h-1.5 w-56 overflow-hidden rounded-full bg-quiet"><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${(status.done / status.total) * 100}%` }} /></div>
                      <p className="mt-1.5 text-xs text-muted tabular">Precomputing every bench: {status.done} of {status.total}</p>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Legend runs={shown} hidden={hidden} toggle={toggle} />
            {shown.length > 0 && <span className="text-xs text-faint">{focus ? `Showing ${label(focus)}` : 'Hover a buyer below to isolate it; open one to replay its negotiations'}</span>}
          </div>
        </section>

        <Results runs={shown} setFocus={setFocus} openRun={setOpen} />
      </div>

      {open && <Drawer key={`${open.buyer}-${open.seed}`} run={open} list={list} close={() => setOpen(null)} />}
    </div>
  )
}

const Picker = memo(function Picker({ buyers, picked, setPicked, seeds, setSeeds, rerun, busy }: {
  buyers: string[]; picked: string[]; setPicked: (p: string[]) => void; seeds: number; setSeeds: (n: number) => void; rerun: () => void; busy: boolean
}) {
  const [openGroup, setOpenGroup] = useState<string | null>('llm')
  const has = new Set(picked)
  const set = (names: string[], on: boolean) => setPicked(on ? [...new Set([...picked, ...names])] : picked.filter(p => !names.includes(p)))
  return (
    <aside className="h-fit space-y-5 rounded-2xl border border-line bg-white p-5 lg:sticky lg:top-20">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold tracking-tight">Buyers</h2>
        <span className="text-xs text-muted tabular">{picked.length} of {buyers.length || '…'}</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {PRESETS.map(([name, pick]) => {
          const names = pick(buyers)
          const on = names.length > 0 && names.length === picked.length && names.every(n => has.has(n))
          return (
            <button key={name} onClick={() => setPicked(names)} disabled={!buyers.length}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${on ? 'border-primary/50 bg-accent-soft text-primary' : 'border-line text-muted hover:border-primary/40 hover:text-primary'}`}>{name}</button>
          )
        })}
      </div>
      <div className="divide-y divide-line rounded-xl border border-line">
        {GROUPS.map(g => {
          const names = buyers.filter(g.test)
          const on = names.filter(n => has.has(n)).length
          const expanded = openGroup === g.key
          return (
            <div key={g.key}>
              <div className="flex items-center gap-2.5 px-3 py-2.5">
                <input type="checkbox" checked={on === names.length && on > 0} ref={el => { if (el) el.indeterminate = on > 0 && on < names.length }}
                  onChange={e => set(names, e.target.checked)} className="h-4 w-4 accent-[var(--color-primary)]" aria-label={`Select all ${g.name}`} />
                <button onClick={() => setOpenGroup(expanded ? null : g.key)} aria-expanded={expanded} className="flex flex-1 items-center justify-between text-sm">
                  <span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full" style={{ background: g.colour }} />{g.name}</span>
                  <span className="flex items-center gap-2 text-xs text-muted tabular">{on}/{names.length}<Chevron open={expanded} /></span>
                </button>
              </div>
              {expanded && (
                <div className="max-h-56 overflow-y-auto px-2 pb-2">
                  {names.map(b => (
                    <label key={b} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-muted hover:bg-quiet hover:text-ink">
                      <input type="checkbox" checked={has.has(b)} onChange={e => set([b], e.target.checked)} className="h-3.5 w-3.5 accent-[var(--color-primary)]" />
                      <span className="truncate">{label(b)}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted">Scenarios each</span>
        <Segmented value={seeds} set={setSeeds} options={[[5, '5'], [10, '10'], [20, '20']]} />
      </div>
      <div>
        <button onClick={rerun} disabled={busy || !picked.length} className="btn-primary h-11 w-full">
          {busy ? 'Running…' : picked.length ? `Run ${(picked.length * seeds).toLocaleString()} negotiations again` : 'Pick a buyer to run'}
        </button>
        <p className="mt-2 text-center text-[11px] leading-snug text-faint">The bench updates as you pick. Every bench is precomputed when the API starts.</p>
        <button onClick={() => setPicked([])} disabled={!picked.length} className="mt-2 w-full text-xs text-muted hover:text-ink disabled:opacity-40">Clear selection</button>
      </div>
    </aside>
  )
})

const Results = memo(function Results({ runs, setFocus, openRun }: { runs: Run[]; setFocus: (b: string | null) => void; openRun: (r: Run) => void }) {
  const [expanded, setExpanded] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const { colour } = useMemo(() => colouring(runs), [runs])
  const rows = useMemo(() => [...byBuyer(runs).entries()].map(([b, rs]) => ({ b, rs, ...summarise(rs) })).sort((a, z) => z.share - a.share), [runs])
  if (!runs.length) return null
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex items-baseline justify-between px-6 pt-5 pb-3">
        <h2 className="text-lg font-semibold tracking-tight">Results by buyer</h2>
        <span className="text-xs text-faint">Open a row, then a scenario, to replay it with Beluga&apos;s reasoning</span>
      </div>
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_70px_70px_24px] gap-4 border-y border-line bg-quiet/60 px-6 py-2 text-xs font-medium text-muted">
        <span>Buyer</span><span>Share of the best possible score</span><span className="text-right">Closed</span><span className="text-right">Rounds</span><span />
      </div>
      <div className="divide-y divide-line" onMouseLeave={() => setFocus(null)}>
        {(all ? rows : rows.slice(0, 10)).map(r => (
          <div key={r.b} onMouseEnter={() => setFocus(r.b)}>
            <button onClick={() => setExpanded(expanded === r.b ? null : r.b)} aria-expanded={expanded === r.b} className="grid w-full grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_70px_70px_24px] items-center gap-4 px-6 py-3 text-left text-sm transition-colors hover:bg-quiet/60">
              <span className="flex min-w-0 items-center gap-2.5"><i className="h-2 w-2 shrink-0 rounded-full" style={{ background: colour.get(r.b) }} /><span className="truncate">{label(r.b)}</span></span>
              <span className="flex items-center gap-3">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-quiet"><span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${r.share * 100}%`, background: colour.get(r.b) }} /></span>
                <b className="w-12 text-right font-semibold tabular">{r.feasible ? `${(r.share * 100).toFixed(1)}%` : '—'}</b>
              </span>
              <span className="text-right text-muted tabular" title={`In ${r.n - r.feasible} of ${r.n} negotiations the buyer could not afford the floor`}>{r.closed}/{r.feasible}</span>
              <span className="text-right text-muted tabular">{r.rounds}</span>
              <Chevron open={expanded === r.b} />
            </button>
            {expanded === r.b && (
              <div className="msg-in grid grid-cols-2 gap-1.5 bg-quiet/40 px-6 py-3 sm:grid-cols-4 lg:grid-cols-5">
                {r.rs.map(n => (
                  <button key={n.seed} onClick={() => openRun(n)} className="flex items-center justify-between rounded-lg border border-line bg-white px-3 py-2 text-xs transition hover:border-primary/40">
                    <span className="text-muted">#{n.seed}</span>
                    <span className={n.ended === 'deal' ? 'font-medium tabular' : 'text-faint'}>{n.ended === 'deal' ? `${Math.round((n.deal ?? 0) * 100)}% of list` : n.best > 0 ? SHORT[n.ended] ?? n.ended : 'no legal deal'}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {rows.length > 10 && (
        <button onClick={() => setAll(!all)} className="w-full border-t border-line py-3 text-sm font-medium text-primary hover:bg-quiet/60">
          {all ? 'Show the top 10' : `Show all ${rows.length} buyers`}
        </button>
      )}
    </section>
  )
})


const SHORT: Record<string, string> = { buyer_walked: 'buyer left', seller_walked: 'no sale', deadlock: 'deadlock' }

// One negotiation, replayable turn by turn, with Beluga's reasoning for the selected turn.
function Drawer({ run, list, close }: { run: Run; list: Record<string, number>; close: () => void }) {
  const [w, setW] = useState<Watched | null>(null)
  const [error, setError] = useState('')
  const [step, setStep] = useState<number | null>(null)  // selected turn; null = the end
  const [playing, setPlaying] = useState(false)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const ctl = new AbortController()
    api.watch(run.buyer, run.seed, ctl.signal).then(setW).catch(e => { if ((e as Error).name !== 'AbortError') setError((e as Error).message) })
    return () => ctl.abort()
  }, [run])

  const turns = useMemo(() => w?.turns ?? [], [w])
  const last = turns.length - 1
  const at = step ?? last

  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => setStep(s => { const next = (s ?? -1) + 1; return next >= last ? null : next }), 1100)
    return () => clearInterval(id)
  }, [playing, last])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the replay stops itself once it reaches the end
  useEffect(() => { if (playing && step === null) setPlaying(false) }, [playing, step])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight') { setPlaying(false); setStep(s => { const n = (s ?? last) + 1; return n >= last ? null : n }) }
      if (e.key === 'ArrowLeft') { setPlaying(false); setStep(s => Math.max(0, (s ?? last) - 1)) }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [close, last])
  useEffect(() => {  // focus moves into the drawer, stays there, and goes back where it was on close
    const before = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !panel.current) return
      const items = [...panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input, select, [tabindex]:not([tabindex="-1"])')]
      if (!items.length) return
      const [first, last] = [items[0], items[items.length - 1]]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    addEventListener('keydown', trap)
    return () => { removeEventListener('keydown', trap); before?.focus?.() }
  }, [])

  // The conversation up to the selected turn (everything, at the end).
  const messages = useMemo(() => {
    if (!w) return []
    if (step == null) return w.transcript
    let seen = -1
    const cut = w.transcript.findIndex(m => m.from === 'seller' && ++seen === step)
    return cut < 0 ? w.transcript : w.transcript.slice(0, cut + 1)
  }, [w, step])
  const finished = step == null

  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-ink/20 backdrop-blur-[2px]" onClick={close}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`${label(run.buyer)}, scenario ${run.seed}`}
        className="drawer-in flex h-full w-full max-w-3xl flex-col border-l border-line bg-canvas shadow-2xl outline-none" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-line bg-white p-5">
          <div>
            <p className="text-lg font-semibold tracking-tight">{label(run.buyer)}, scenario {run.seed}</p>
            <p className="text-sm text-muted">{ENDED[run.ended] ?? run.ended}{run.best > 0 ? `. Score ${run.score.toFixed(1)} of ${run.best.toFixed(1)} possible.` : '. This buyer could not afford any legal price.'}</p>
          </div>
          <div className="flex items-center gap-2">
            {turns.length > 1 && (
              <>
                <button onClick={() => { setPlaying(false); setStep(Math.max(0, at - 1)) }} disabled={at <= 0} className="btn h-9 px-3" aria-label="Previous turn">←</button>
                <button onClick={() => { if (playing) setPlaying(false); else { setStep(0); setPlaying(true) } }} className="btn h-9 px-3">{playing ? 'Pause' : 'Replay'}</button>
                <button onClick={() => { setPlaying(false); setStep(at + 1 >= last ? null : at + 1) }} disabled={finished} className="btn h-9 px-3" aria-label="Next turn">→</button>
              </>
            )}
            <button onClick={close} className="btn h-9 px-3">Close</button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
          {error ? <p className="text-sm text-bad">{error}</p> : !w ? <p className="flex items-center gap-1.5 text-sm text-muted"><span className="dot" /><span className="dot" style={{ animationDelay: '120ms' }} /><span className="dot" style={{ animationDelay: '240ms' }} /><span className="ml-1">Loading the negotiation</span></p> : (
            <>
              <div className="grid grid-cols-2 gap-3 rounded-2xl border border-line bg-white p-4 sm:grid-cols-4">
                <Stat label="Result" value={ENDED[w.ended] ?? w.ended} />
                <Stat label="Deal" value={w.deal ? `${pct(w.deal.share_of_list ?? NaN)}` : '—'} sub={w.deal ? 'of list price' : undefined} />
                <Stat label="Profit kept" value={w.deal && typeof w.deal.margin_kept === 'number' ? pct(w.deal.margin_kept) : '—'} sub="of list-price profit" />
                <Stat label="Hidden limit" value={pct(w.limit)} sub="revealed after the run" />
              </div>
              <div className="grid gap-4 xl:grid-cols-2">
                <div className="flex max-h-[520px] min-h-[320px] flex-col rounded-2xl border border-line bg-white p-4">
                  <Transcript messages={messages} turns={turns} list={list} buyerName="Buyer" empty=""
                    selected={step} onSelect={k => { setPlaying(false); setStep(k === last ? null : k) }} />
                </div>
                <div className="rounded-2xl border border-line bg-white p-4">
                  <PriceChart turns={turns.slice(0, at + 1)} rounds={ROUNDS} limit={finished ? w.limit : null} selected={turns[at]?.round} />
                </div>
              </div>
              <Reasoning turn={turns[at]} prev={turns[at - 1]} messages={messages} list={list} audience="spectator" explainNow={false} limit={finished ? w.limit : null} />
              <p className="text-center text-[11px] text-faint">← → step through the turns · Esc closes</p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Kpi({ value, label: l, sub }: { value: string; label: string; sub?: string }) {
  return (
    <div className="bg-white px-5 py-4">
      <div className="text-3xl font-semibold tracking-tight text-primary tabular transition-opacity">{value}</div>
      <div className="mt-0.5 text-sm text-muted">{l}</div>
      {sub && <div className="text-xs text-faint">{sub}</div>}
    </div>
  )
}

function Segmented<T extends string | number>({ value, set, options }: { value: T; set: (v: T) => void; options: [T, ReactNode][] }) {
  return (
    <div className="inline-flex rounded-lg bg-quiet p-0.5 text-xs" role="radiogroup">
      {options.map(([v, l]) => <button key={String(v)} role="radio" aria-checked={value === v} onClick={() => set(v)} className={`rounded-md px-3 py-1 font-medium transition ${value === v ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>{l}</button>)}
    </div>
  )
}

function Chevron({ open }: { open: boolean }) {
  return <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden className={`text-faint transition-transform ${open ? 'rotate-180' : ''}`}><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
}
