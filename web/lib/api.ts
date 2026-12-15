export type Line = { sku: string; qty: number; unit_price?: number; read_as?: string }
export type Product = { sku: string; name: string; category: string; price: number; stock: number }
export type Belief = { mean: number; low: number; high: number; floor: number; best_bid: number }
export type Message = { from: 'buyer' | 'seller'; type: string; items?: Line[]; text?: string; round?: number; pending?: boolean }
export type Deal = { total: number; margin_kept?: number; share_of_list?: number | null }
export type Done = { ended: string; deal?: Deal | null }

// What the deterministic engine computed on one turn (seller.trace): shares are of list price.
export type Engine = {
  plan_share: number       // the price the planner chose, before rules, counter and Pod
  plan_score: number       // its expected score (share of list-price profit)
  p_yes: number            // chance the buyer says yes to it this turn
  p_leave: number          // chance the buyer leaves this turn
  p_below_floor: number    // chance the buyer cannot afford any legal price
  limit_mean: number; limit_spread: number; loose: number
  trimmed: boolean; bid_ok: boolean; takes: boolean; counter: boolean; guard: boolean
  stated: number | null
  pod?: { mean: number; se: number; n: number; veto: boolean }
}

export type Turn = {
  round: number
  bid_share?: number | null
  offer_share?: number | null
  layer?: string
  why?: string[]
  belief?: Belief
  engine?: Engine
}

export type Reply = Turn & { max_rounds: number; reply: Message; done: Done | null }

export type Watched = {
  buyer: string
  seed: number
  transcript: Message[]
  turns?: Turn[]  // only when the API runs with BELUGA_EXPLAIN=1
  ended: string
  deal: Deal | null
  score: number
  best: number
  limit: number
  violations: number
}

export type ReadResult = {
  items: Line[]
  understood: boolean
  note: string
  options?: { sku: string; name: string; price: number }[]
  prices?: number[]
  source: string | null
  seconds: number
}
export type Explanation = { text: string | null; source: string | null; seconds: number }
export type Status = { version: string; precomputed: boolean; done: number; total: number }

export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}

async function call<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, body === undefined ? { signal } : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new ApiError('The Beluga API is not reachable. Start it with python3 api.py.', 0)
  }
  const raw = await res.text()
  let data: { error?: string } | null = null
  try { data = raw ? JSON.parse(raw) : null } catch { /* a proxy error page, not our JSON */ }
  if (!res.ok || data === null) {
    const fallback = res.status >= 500 ? 'The Beluga API did not answer in time. Is python3 api.py running?' : `HTTP ${res.status}`
    throw new ApiError(data?.error ?? fallback, res.status)
  }
  return data as T
}

export const api = {
  catalog: () => call<Product[]>('/api/catalog'),
  buyers: () => call<string[]>('/api/buyers'),
  prices: () => call<Record<string, number>>('/api/prices'),
  status: () => call<Status>('/api/status'),
  start: () => call<{ id: string }>('/api/session', {}),
  send: (id: string, msg: { type: string; items?: Line[]; text?: string }) => call<Reply | { done: Done }>(`/api/session/${id}/message?explain=1`, msg),
  watch: (buyer: string, seed: number, signal?: AbortSignal) => call<Watched>('/api/watch', { buyer, seed }, signal),
  bench: (buyers: string[], seeds: number, signal?: AbortSignal) =>
    call<{ runs: import('../app/paths').Run[]; cached: number; played: number }>('/api/bench', { buyers, seeds }, signal),
  read: (text: string, on_table: Record<string, number>) => call<ReadResult>('/api/read', { text, on_table }),
  explain: (facts: Record<string, unknown>) => call<Explanation>('/api/explain', { facts }),
}

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
export const pct = (x: number) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : '—')
export const total = (items?: Line[]) => (items ?? []).reduce((s, i) => s + i.qty * (i.unit_price ?? 0), 0)
