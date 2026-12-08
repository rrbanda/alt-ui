import { NextResponse } from "next/server"

import { desk } from "@/lib/desk/proxy"
import { parseSymbol } from "@/lib/desk/symbols"

export async function GET(request: Request) {
  const symbol = parseSymbol(new URL(request.url).searchParams.get("symbol") ?? "")
  if (!symbol) return NextResponse.json({ error: "INVALID_SYMBOL" }, { status: 400 })
  return desk(`/api/v1/market/instruments/${encodeURIComponent(symbol)}/bars/latest`)
}
