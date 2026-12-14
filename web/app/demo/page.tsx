'use client'

import { useEffect, useMemo, useState } from 'react'
import { api } from '../../lib/api'
import type { Product, Watched } from '../../lib/api'
import { Nav } from '../nav'
import { Legend, PALETTE, PathsChart, ShareBars, byBuyer, label, useHidden } from '../paths'
import type { Run } from '../paths'
import { ENDED, PlayView, Transcript, Why } from './parts'

const PRESETS: [string, string[]][] = [
  ['LLM-like', ['domain.LlmTough', 'domain.LlmLiar', 'domain.LlmFriendly', 'domain.LlmBusy']],
  ['Reference kit', ['kit.cooperative', 'kit.hard_bargainer', 'kit.manipulator']],
  ['Hostile', ['domain.FakeFloor', 'domain.FallingBluffer', 'domain.GatedLiar', 'domain.JunkSender', 'domain.DeepLowballer', 'domain.SteelDeal']],
]
const GROUPS: Record<string, string> = { domain: 'Archetypes', kit: 'Reference kit', crowd: 'Scripted styles' }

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
    <div className="flex flex-col lg:h-[100svh]">
      <Nav />
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-5 pb-5 lg:min-h-0 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.03em]">Live demo</h1>
            <p className="text-sm text-muted">The real seller, running on this machine.</p>
          </div>
          <div className="inline-flex rounded-xl border border-line bg-white p-1 text-sm">
            {([['bench', 'Run a bench'], ['play', 'Negotiate yourself']] as const).map(([k, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`rounded-lg px-4 py-1.5 font-medium transition ${tab === k ? 'bg-primary text-white shadow-sm' : 'text-muted hover:text-ink'}`}>{l}</button>
            ))}
          </div>
        </div>
        {offline && <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">The Beluga API is not reachable. Start it with <code className="font-mono">python3 api.py</code>.</p>}
        <div className="flex-1 lg:min-h-0">
          {tab === 'bench' ? <Bench buyers={buyers} list={list} /> : <PlayView catalog={catalog} list={list} />}
        </div>
      </main>
    </div>
  )
}

function Bench({ buyers, list }: { buyers: string[]; list: Record<string, number> }) {
  const [picked, setPicked] = useState<string[]>(PRESETS[0][1])
  const [seeds, setSeeds] = useState(10)
  const [runs, setRuns] = useState<Run[]>([])
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [mode, setMode] = useState<'offers' | 'bids'>('offers')
  const [hidden, toggle] = useHidden()
  const [open, setOpen] = useState<Run | null>(null)

  const run = async (who = picked, n = seeds) => {
    if (!who.length) return
    setBusy(true); setOpen(null)
    const t = performance.now()
    try {
      const r = await api.bench(who, n)
      setRuns(r.runs)
      setStatus(`${r.runs.length} negotiations in ${((performance.now() - t) / 1000).toFixed(1)} s, ${r.cached} from cache`)
    } catch (e) { setStatus(String(e)) } finally { setBusy(false) }
  }
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- one bench on first load
  useEffect(() => { run() }, [])

  const groups = useMemo(() => {
    const g: Record<string, string[]> = {}
    for (const b of buyers) (g[b.split('.')[0]] ??= []).push(b)
    return g
  }, [buyers])
  const flip = (b: string) => setPicked(p => p.includes(b) ? p.filter(x => x !== b) : [...p, b])
  const colour = useMemo(() => new Map([...byBuyer(runs).keys()].map((b, k) => [b, PALETTE[k % PALETTE.length]])), [runs])

  return (
    <div className="grid gap-4 lg:h-full lg:grid-cols-[270px_minmax(0,1fr)_360px]">
      <aside className="flex flex-col rounded-2xl border border-line bg-white lg:min-h-0">
        <div className="border-b border-line p-4">
          <p className="text-sm font-semibold">Buyers</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[...PRESETS, ['All 46', buyers] as [string, string[]]].map(([name, who]) => (
              <button key={name} onClick={() => setPicked(who)} className="rounded-lg border border-line px-2.5 py-1 text-xs transition hover:border-primary/40 hover:text-primary">{name}</button>
            ))}
          </div>
        </div>
        <div className="max-h-72 flex-1 overflow-y-auto p-2 lg:max-h-none">
          {Object.entries(groups).map(([g, names]) => (
            <div key={g} className="mb-2">
              <p className="px-2 pt-2 pb-1 text-xs font-medium text-faint">{GROUPS[g] ?? g}</p>
              {names.map(b => (
                <label key={b} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-quiet">
                  <input type="checkbox" checked={picked.includes(b)} onChange={() => flip(b)} className="accent-[var(--color-primary)]" />
                  <span className="truncate">{label(b)}</span>
                </label>
              ))}
            </div>
          ))}
        </div>
        <div className="space-y-3 border-t border-line p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted">Scenarios each</span>
            <div className="inline-flex rounded-lg bg-quiet p-0.5">
              {[5, 10, 20].map(n => <button key={n} onClick={() => setSeeds(n)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${seeds === n ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}>{n}</button>)}
            </div>
          </div>
          <button onClick={() => run()} disabled={busy || !picked.length} className="btn-primary w-full">
            {busy ? 'Running…' : `Run ${picked.length * seeds} negotiations`}
          </button>
          <p className="min-h-4 text-xs text-muted">{status}</p>
        </div>
      </aside>

      <section className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto">
        <div className="rounded-2xl border border-line bg-white p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold tracking-tight">Price paths, every buyer on one chart</h2>
              <p className="text-xs text-muted">Share of list price by round. Faint: one negotiation. Bold: the typical path.</p>
            </div>
            <div className="inline-flex rounded-lg bg-quiet p-0.5 text-xs">
              {(['offers', 'bids'] as const).map(m => <button key={m} onClick={() => setMode(m)} className={`rounded-md px-3 py-1 font-medium ${mode === m ? 'bg-white text-ink shadow-sm' : 'text-muted'}`}>{m === 'offers' ? "Beluga's offers" : "Buyers' bids"}</button>)}
            </div>
          </div>
          <div className={busy ? 'opacity-40 transition' : 'transition'}><PathsChart runs={runs} mode={mode} hidden={hidden} height={330} /></div>
          <div className="mt-3"><Legend runs={runs} hidden={hidden} toggle={toggle} /></div>
        </div>
        <div className="rounded-2xl border border-line bg-white p-5">
          <h2 className="mb-4 font-semibold tracking-tight">Share of the best possible score</h2>
          <ShareBars runs={runs} />
        </div>
      </section>

      <aside className="flex flex-col rounded-2xl border border-line bg-white lg:min-h-0">
        {open ? <Detail run={open} list={list} back={() => setOpen(null)} colour={colour.get(open.buyer)} /> : (
          <>
            <div className="border-b border-line p-4">
              <p className="text-sm font-semibold">Negotiations</p>
              <p className="text-xs text-muted">Open one to see every move and why.</p>
            </div>
            <ul className="max-h-96 flex-1 divide-y divide-line overflow-y-auto lg:max-h-none">
              {runs.map(r => (
                <li key={`${r.buyer}-${r.seed}`}>
                  <button onClick={() => setOpen(r)} className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-2.5 text-left text-sm hover:bg-quiet">
                    <i className="h-2 w-2 rounded-full" style={{ background: colour.get(r.buyer) }} />
                    <span className="truncate">{label(r.buyer)} <span className="text-faint">#{r.seed}</span></span>
                    <span className={`text-xs tabular ${r.ended === 'deal' ? 'text-ink' : 'text-faint'}`}>
                      {r.ended === 'deal' ? `${Math.round((r.deal ?? 0) * 100)}% of list` : ENDED[r.ended] ?? r.ended}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>
    </div>
  )
}

function Detail({ run, list, back, colour }: { run: Run; list: Record<string, number>; back: () => void; colour?: string }) {
  const [w, setW] = useState<Watched | null>(null)
  useEffect(() => { api.watch(run.buyer, run.seed).then(setW).catch(() => setW(null)) }, [run])
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-line p-4">
        <button onClick={back} className="btn h-8 px-2.5 text-xs">Back</button>
        <div className="min-w-0">
          <p className="flex items-center gap-2 truncate text-sm font-semibold"><i className="h-2 w-2 rounded-full" style={{ background: colour }} />{label(run.buyer)} #{run.seed}</p>
          <p className="text-xs text-muted">{ENDED[run.ended] ?? run.ended}{run.best > 0 ? `, score ${run.score.toFixed(1)} of ${run.best.toFixed(1)} possible` : ''}</p>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {!w ? <p className="text-sm text-muted">Loading…</p> : (
          <>
            <div className="flex max-h-[420px] min-h-0 flex-col"><Transcript messages={w.transcript} turns={w.turns} list={list} buyerName="Buyer" empty="" /></div>
            <Why turn={w.turns.at(-1)} messages={w.transcript} list={list} audience="spectator" explainNow={false} />
          </>
        )}
      </div>
    </div>
  )
}
