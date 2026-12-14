'use client'

import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { api } from '../../lib/api'
import type { Product, Watched } from '../../lib/api'
import { Nav } from '../nav'
import { GROUPS, Legend, PathsChart, byBuyer, colouring, label, summarise, useHidden } from '../paths'
import type { Run } from '../paths'
import { ENDED, PlayView, Transcript, Why } from './parts'

const PRESETS: [string, (all: string[]) => string[]][] = [
  ['LLM-style', all => all.filter(GROUPS[0].test)],
  ['Reference kit', all => all.filter(GROUPS[1].test)],
  ['Hostile', () => ['domain.FakeFloor', 'domain.FallingBluffer', 'domain.GatedLiar', 'domain.JunkSender', 'domain.DeepLowballer', 'domain.SteelDeal']],
  ['Everything', all => all],
]

export default function Demo() {
  const [tab, setTab] = useState<'bench' | 'play'>('bench')
  const [catalog, setCatalog] = useState<Product[]>([])
  const [buyers, setBuyers] = useState<string[]>([])
  const [offline, setOffline] = useState(false)
  const list = useMemo(() => Object.fromEntries(catalog.map(p => [p.sku, p.price])), [catalog])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the tab comes from the URL, known only in the browser
    if (new URLSearchParams(window.location.search).get('tab') === 'play') setTab('play')
    Promise.all([api.catalog(), api.buyers()]).then(([c, b]) => { setCatalog(c); setBuyers(b) }).catch(() => setOffline(true))
  }, [])

  return (
    <div className="flex min-h-[100svh] flex-col">
      <Nav />
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 pb-10 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 pt-4 pb-6">
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.03em]">Live demo</h1>
            <p className="mt-1 text-muted">The real seller, running on this machine.</p>
          </div>
          <div className="inline-flex rounded-xl border border-line bg-white p-1 text-sm">
            {([['bench', 'Run a bench'], ['play', 'Negotiate yourself']] as const).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-4 py-1.5 font-medium transition ${tab === k ? 'bg-primary text-white shadow-sm' : 'text-muted hover:text-ink'}`}>{l}</button>
            ))}
          </div>
        </div>
        {offline && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">The Beluga API is not reachable. Start it with <code className="font-mono">python3 api.py</code>.</p>}
        {tab === 'bench' ? <Bench buyers={buyers} list={list} /> : <div className="lg:h-[calc(100svh-13rem)]"><PlayView catalog={catalog} list={list} /></div>}
      </main>
    </div>
  )
}

/* ------------------------------------------------------------------ bench */

function Bench({ buyers, list }: { buyers: string[]; list: Record<string, number> }) {
  const [picked, setPicked] = useState<string[]>(['domain.LlmTough', 'domain.LlmLiar', 'domain.LlmFriendly', 'domain.LlmBusy'])
  const [seeds, setSeeds] = useState(10)
  const [runs, setRuns] = useState<Run[]>([])
  const [busy, setBusy] = useState(false)
  const [took, setTook] = useState<{ s: number; cached: number } | null>(null)
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'offers' | 'bids'>('offers')
  const [hidden, toggle] = useHidden()
  const [focus, setFocus] = useState<string | null>(null)
  const [open, setOpen] = useState<Run | null>(null)

  const run = async () => {
    if (!picked.length) return
    setBusy(true); setError('')
    const t = performance.now()
    try {
      const r = await api.bench(picked, seeds)
      setRuns(r.runs); setTook({ s: (performance.now() - t) / 1000, cached: r.cached })
    } catch (e) { setError(String(e)) } finally { setBusy(false) }
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- one bench on first load
  useEffect(() => { run() }, [])

  const all = summarise(runs)
  const { perBuyer } = useMemo(() => colouring(runs), [runs])

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <Picker buyers={buyers} picked={picked} setPicked={setPicked} seeds={seeds} setSeeds={setSeeds} run={run} busy={busy} />

      <div className="min-w-0 space-y-6">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-3 xl:grid-cols-5">
          <Kpi value={all.n.toLocaleString()} label="negotiations" sub={took ? `${took.s.toFixed(1)} s, ${took.cached} cached` : ''} />
          <Kpi value={all.n ? `${Math.round((all.deals / all.n) * 100)}%` : '—'} label="ended in a deal" />
          <Kpi value={all.n ? `${(all.share * 100).toFixed(1)}%` : '—'} label="of the best possible score" />
          <Kpi value={String(all.violations)} label="policy or truth violations" />
          <Kpi value={all.n ? String(all.rounds) : '—'} label="median rounds" />
        </div>
        {error && <p className="text-sm text-bad">{error}</p>}

        <section className="rounded-2xl border border-line bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">How Beluga&apos;s price moves</h2>
              <p className="mt-1 max-w-2xl text-sm text-muted">
                {mode === 'offers' ? "Beluga's asking price" : "The buyers' bids"} as a share of list, round by round. Each faint line is one negotiation; each bold line is the typical path{perBuyer ? ' for one buyer' : ' for one group of buyers'}. A line ends when its negotiation ends.
              </p>
            </div>
            <Segmented value={mode} set={setMode} options={[['offers', "Beluga's offers"], ['bids', "Buyers' bids"]]} />
          </div>
          <div className={`mt-4 transition-opacity ${busy ? 'opacity-40' : ''}`}>
            <PathsChart runs={runs} mode={mode} hidden={hidden} focus={focus} height={500} notes />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Legend runs={runs} hidden={hidden} toggle={toggle} />
            <span className="text-xs text-faint">{focus ? `Showing ${label(focus)}` : 'Hover a buyer below to isolate it'}</span>
          </div>
        </section>

        <Results runs={runs} setFocus={setFocus} openRun={setOpen} />
      </div>

      {open && <Drawer run={open} list={list} close={() => setOpen(null)} />}
    </div>
  )
}

function Picker({ buyers, picked, setPicked, seeds, setSeeds, run, busy }: {
  buyers: string[]; picked: string[]; setPicked: (p: string[]) => void; seeds: number; setSeeds: (n: number) => void; run: () => void; busy: boolean
}) {
  const [openGroup, setOpenGroup] = useState<string | null>('llm')
  const has = new Set(picked)
  const set = (names: string[], on: boolean) => setPicked(on ? [...new Set([...picked, ...names])] : picked.filter(p => !names.includes(p)))
  return (
    <aside className="h-fit space-y-5 rounded-2xl border border-line bg-white p-5 lg:sticky lg:top-20">
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold tracking-tight">Buyers</h2>
        <span className="text-xs text-muted tabular">{picked.length} of {buyers.length}</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {PRESETS.map(([name, pick]) => (
          <button key={name} onClick={() => setPicked(pick(buyers))} className="rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-muted transition hover:border-primary/40 hover:text-primary">{name}</button>
        ))}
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
                <button onClick={() => setOpenGroup(expanded ? null : g.key)} className="flex flex-1 items-center justify-between text-sm">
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
        <button onClick={run} disabled={busy || !picked.length} className="btn-primary h-11 w-full">
          {busy ? 'Running…' : `Run ${(picked.length * seeds).toLocaleString()} negotiations`}
        </button>
        <button onClick={() => setPicked([])} disabled={!picked.length} className="mt-2 w-full text-xs text-muted hover:text-ink disabled:opacity-40">Clear selection</button>
      </div>
    </aside>
  )
}

function Results({ runs, setFocus, openRun }: { runs: Run[]; setFocus: (b: string | null) => void; openRun: (r: Run) => void }) {
  const [expanded, setExpanded] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const { colour } = useMemo(() => colouring(runs), [runs])
  const rows = [...byBuyer(runs).entries()].map(([b, rs]) => ({ b, rs, ...summarise(rs) })).sort((a, z) => z.share - a.share)
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="flex items-baseline justify-between px-6 pt-5 pb-3">
        <h2 className="text-lg font-semibold tracking-tight">Results by buyer</h2>
        <span className="text-xs text-faint">Open a row to see its negotiations</span>
      </div>
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_70px_70px_24px] gap-4 border-y border-line bg-quiet/60 px-6 py-2 text-xs font-medium text-muted">
        <span>Buyer</span><span>Share of the best possible score</span><span className="text-right">Deals</span><span className="text-right">Rounds</span><span />
      </div>
      <div className="divide-y divide-line" onMouseLeave={() => setFocus(null)}>
        {(all ? rows : rows.slice(0, 10)).map(r => (
          <div key={r.b} onMouseEnter={() => setFocus(r.b)}>
            <button onClick={() => setExpanded(expanded === r.b ? null : r.b)} className="grid w-full grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_70px_70px_24px] items-center gap-4 px-6 py-3 text-left text-sm hover:bg-quiet/60">
              <span className="flex min-w-0 items-center gap-2.5"><i className="h-2 w-2 shrink-0 rounded-full" style={{ background: colour.get(r.b) }} /><span className="truncate">{label(r.b)}</span></span>
              <span className="flex items-center gap-3">
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-quiet"><span className="block h-full rounded-full" style={{ width: `${r.share * 100}%`, background: colour.get(r.b) }} /></span>
                <b className="w-12 text-right font-semibold tabular">{(r.share * 100).toFixed(1)}%</b>
              </span>
              <span className="text-right text-muted tabular">{r.deals}/{r.n}</span>
              <span className="text-right text-muted tabular">{r.rounds}</span>
              <Chevron open={expanded === r.b} />
            </button>
            {expanded === r.b && (
              <div className="grid grid-cols-2 gap-1.5 bg-quiet/40 px-6 py-3 sm:grid-cols-4 lg:grid-cols-5">
                {r.rs.map(n => (
                  <button key={n.seed} onClick={() => openRun(n)} className="flex items-center justify-between rounded-lg border border-line bg-white px-3 py-2 text-xs transition hover:border-primary/40">
                    <span className="text-muted">#{n.seed}</span>
                    <span className={n.ended === 'deal' ? 'font-medium tabular' : 'text-faint'}>{n.ended === 'deal' ? `${Math.round((n.deal ?? 0) * 100)}% of list` : SHORT[n.ended] ?? n.ended}</span>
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
}

const SHORT: Record<string, string> = { buyer_walked: 'buyer left', seller_walked: 'no sale', deadlock: 'deadlock' }

function Drawer({ run, list, close }: { run: Run; list: Record<string, number>; close: () => void }) {
  const [w, setW] = useState<Watched | null>(null)
  useEffect(() => { api.watch(run.buyer, run.seed).then(setW).catch(() => setW(null)) }, [run])
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [close])
  return (
    <div className="fixed inset-0 z-30 flex justify-end bg-ink/20 backdrop-blur-[2px]" onClick={close}>
      <div className="flex h-full w-full max-w-xl flex-col border-l border-line bg-canvas shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 border-b border-line bg-white p-5">
          <div>
            <p className="text-lg font-semibold tracking-tight">{label(run.buyer)}, scenario {run.seed}</p>
            <p className="text-sm text-muted">{ENDED[run.ended] ?? run.ended}{run.best > 0 ? `. Score ${run.score.toFixed(1)} of ${run.best.toFixed(1)} possible.` : '.'}</p>
          </div>
          <button onClick={close} className="btn h-9 px-3">Close</button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
          {!w ? <p className="text-sm text-muted">Loading…</p> : (
            <>
              <div className="flex flex-col rounded-2xl border border-line bg-white p-4"><Transcript messages={w.transcript} turns={w.turns ?? []} list={list} buyerName="Buyer" empty="" /></div>
              <Why turn={w.turns?.at(-1)} messages={w.transcript} list={list} audience="spectator" explainNow={false} />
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
      <div className="text-3xl font-semibold tracking-tight text-primary tabular">{value}</div>
      <div className="mt-0.5 text-sm text-muted">{l}</div>
      {sub && <div className="text-xs text-faint">{sub}</div>}
    </div>
  )
}

function Segmented<T extends string | number>({ value, set, options }: { value: T; set: (v: T) => void; options: [T, ReactNode][] }) {
  return (
    <div className="inline-flex rounded-lg bg-quiet p-0.5 text-xs">
      {options.map(([v, l]) => <button key={String(v)} onClick={() => set(v)} className={`rounded-md px-3 py-1 font-medium transition ${value === v ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>{l}</button>)}
    </div>
  )
}

function Chevron({ open }: { open: boolean }) {
  return <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden className={`text-faint transition-transform ${open ? 'rotate-180' : ''}`}><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
}
