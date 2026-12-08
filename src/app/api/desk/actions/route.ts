import { NextResponse } from "next/server"

import { desk } from "@/lib/desk/proxy"
import { parseSymbol } from "@/lib/desk/symbols"

function etDay(offset: number): string {
  const et = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }))
  et.setDate(et.getDate() + offset)
  const month = String(et.getMonth() + 1).padStart(2, "0")
  const day = String(et.getDate()).padStart(2, "0")
  return `${et.getFullYear()}-${month}-${day}`
}

export async function GET(request: Request) {
  const symbol = parseSymbol(new URL(request.url).searchParams.get("symbol") ?? "")
  if (!symbol) return NextResponse.json({ error: "INVALID_SYMBOL" }, { status: 400 })
  const params = new URLSearchParams({
    symbol,
    since: etDay(-90),
    until: etDay(90),
  })
  return desk(`/api/v1/market/corporate-actions?${params.toString()}`)
}
