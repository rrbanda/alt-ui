import { NextResponse } from "next/server"

import { desk } from "@/lib/desk/proxy"
import { parseListName, parseSymbols } from "@/lib/desk/symbols"

async function listBody(request: Request): Promise<{ name: string; symbols: string[] } | null> {
  const body = (await request.json().catch(() => null)) as { name?: unknown; symbols?: unknown } | null
  if (!body || typeof body.name !== "string" || !Array.isArray(body.symbols)) return null
  const name = parseListName(body.name)
  const symbols = parseSymbols(body.symbols.join(","))
  if (!name || !symbols) return null
  return { name, symbols }
}

export async function GET() {
  return desk("/api/v1/market/watchlists")
}

export async function POST(request: Request) {
  const body = await listBody(request)
  if (!body) return NextResponse.json({ error: "INVALID_WATCHLIST" }, { status: 400 })
  return desk("/api/v1/market/watchlists/sync", "POST", body)
}

export async function PUT(request: Request) {
  const raw = (await request.json().catch(() => null)) as { watchlistId?: unknown; name?: unknown; symbols?: unknown } | null
  const watchlistId = typeof raw?.watchlistId === "string" ? raw.watchlistId : ""
  if (!/^[\w-]{1,64}$/.test(watchlistId) || !raw || typeof raw.name !== "string" || !Array.isArray(raw.symbols)) {
    return NextResponse.json({ error: "INVALID_WATCHLIST" }, { status: 400 })
  }
  const name = parseListName(raw.name)
  const symbols = parseSymbols(raw.symbols.join(","))
  if (!name || !symbols) return NextResponse.json({ error: "INVALID_WATCHLIST" }, { status: 400 })
  return desk(`/api/v1/market/watchlists/${encodeURIComponent(watchlistId)}`, "PUT", { name, symbols })
}

export async function DELETE(request: Request) {
  const watchlistId = new URL(request.url).searchParams.get("id") ?? ""
  if (!/^[\w-]{1,64}$/.test(watchlistId)) {
    return NextResponse.json({ error: "INVALID_WATCHLIST" }, { status: 400 })
  }
  return desk(`/api/v1/market/watchlists/${encodeURIComponent(watchlistId)}`, "DELETE")
}
