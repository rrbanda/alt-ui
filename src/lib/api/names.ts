import { ApiError } from "@/lib/api/client"

export type InstrumentDetails = {
  symbol?: string
  name?: string | null
  exchange?: string | null
  tradable?: boolean | null
  shortable?: boolean | null
  fractionable?: boolean | null
  marginable?: boolean | null
}

export type LatestBar = {
  closeUsd?: string | null
  highUsd?: string | null
  lowUsd?: string | null
  volume?: string | null
  vwap?: string | null
  session?: string | null
}

export type CorporateAction = {
  caType?: string | null
  caSubType?: string | null
  exDate?: string | null
  cashRateUsd?: string | null
  oldRate?: string | null
  newRate?: string | null
}

export type Watchlist = {
  watchlistId?: string
  name?: string
  symbols?: string[]
  updatedAt?: string
}

async function readDesk<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init)
  if (response.status === 204) return undefined as T
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const code =
      body && typeof body === "object" && "error" in body && typeof body.error === "string"
        ? body.error
        : "Request failed"
    throw new ApiError(response.status, response.statusText, body, code)
  }
  return body as T
}

export function fetchInstrument(symbol: string) {
  return readDesk<InstrumentDetails>(`/api/desk/instrument?symbol=${encodeURIComponent(symbol)}`)
}

export function fetchLatestBar(symbol: string) {
  return readDesk<LatestBar>(`/api/desk/bar?symbol=${encodeURIComponent(symbol)}`)
}

export function fetchCorporateActions(symbol: string) {
  return readDesk<{ items?: CorporateAction[] }>(`/api/desk/actions?symbol=${encodeURIComponent(symbol)}`)
}

export function fetchWatchlists() {
  return readDesk<{ items?: Watchlist[] }>("/api/desk/watchlists")
}

export function syncWatchlist(name: string, symbols: string[]) {
  return readDesk<Watchlist>("/api/desk/watchlists", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, symbols }),
  })
}

export function updateWatchlist(watchlistId: string, name: string, symbols: string[]) {
  return readDesk<Watchlist>("/api/desk/watchlists", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ watchlistId, name, symbols }),
  })
}

export function deleteWatchlist(watchlistId: string) {
  return readDesk<void>(`/api/desk/watchlists?id=${encodeURIComponent(watchlistId)}`, { method: "DELETE" })
}
