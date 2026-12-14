export type Line = { sku: string; qty: number; unit_price?: number; read_as?: string }
export type Product = { sku: string; name: string; category: string; price: number; stock: number }
export type Belief = { mean: number; low: number; high: number; floor: number; best_bid: number }
export type Message = { from: 'buyer' | 'seller'; type: string; items?: Line[]; text?: string; round?: number }
export type Deal = { total: number; margin_kept: number; share_of_list: number | null }
export type Done = { ended: string; deal?: Deal | null }

export type Turn = {
  round: number
  bid_share?: number | null
  offer_share?: number | null
  layer?: string
  why?: string[]
  belief?: Belief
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

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
  return data as T
}

export const api = {
  catalog: () => call<Product[]>('/api/catalog'),
  buyers: () => call<string[]>('/api/buyers'),
  start: () => call<{ id: string }>('/api/session', {}),
  send: (id: string, msg: { type: string; items?: Line[]; text?: string }) => call<Reply | { done: Done }>(`/api/session/${id}/message?explain=1`, msg),
  watch: (buyer: string, seed: number) => call<Watched>('/api/watch', { buyer, seed }),
  bench: (buyers: string[], seeds: number) => call<{ runs: import('../app/paths').Run[]; cached: number; played: number }>('/api/bench', { buyers, seeds }),
  read: (text: string, on_table: Record<string, number>) => call<ReadResult>('/api/read', { text, on_table }),
  explain: (facts: Record<string, unknown>) => call<Explanation>('/api/explain', { facts }),
}

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
export const pct = (x: number) => `${(x * 100).toFixed(1)}%`
export const total = (items?: Line[]) => (items ?? []).reduce((s, i) => s + i.qty * (i.unit_price ?? 0), 0)
