import Link from "next/link"

import { Button } from "@/components/ui/button"
import type { MorningRead, RankingRead, SymbolRow } from "@/lib/api/session-day"

const DIRECTION: Record<string, string> = {
  BULLISH: "bullish",
  BEARISH: "bearish",
  NEUTRAL: "neutral",
  UNKNOWN: "unclear",
}

const STRUCTURE: Record<string, string> = {
  TRENDING: "trending",
  RANGING: "ranging",
}

const VOLATILITY: Record<string, string> = {
  LOW: "low volatility",
  NORMAL: "normal volatility",
  HIGH: "high volatility",
}

function clock(iso: string): string | null {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date)
}

function bookMark(gate: string | undefined): string | null {
  if (gate === "GATE_APPROVED") return "Book marked approved"
  if (gate === "GATE_DOUBTFUL") return "Book marked doubtful"
  if (gate === "GATE_UNRANKED") return "Book had no rank"
  return null
}

function tierWord(tier: string | null): string {
  if (tier === "approved") return "Approved"
  if (tier === "doubtful") return "Doubtful"
  return "Ranked"
}

function move(row: RankingRead): string | null {
  if (row.rank == null || row.baselineRank == null || row.rank === row.baselineRank) return null
  return row.rank < row.baselineRank ? `Up from ${row.baselineRank}` : `Down from ${row.baselineRank}`
}

function catalystNote(row: RankingRead, conflicts: Set<string>): string | null {
  if (conflicts.has(row.symbol)) return "Earnings conflict"
  if (row.catalystBoost != null && row.catalystBoost > 0) return "Catalyst lifted it"
  if (row.catalystBoost != null && row.catalystBoost < 0) return "Catalyst cut it"
  return null
}

function headline(morning: MorningRead, rows: SymbolRow[], viewingToday: boolean): string {
  const marks = new Map(rows.map((row) => [row.symbol, row.gate]))
  if (morning.rankings.length === 0) {
    const marked = rows.filter((row) => row.gate === "GATE_APPROVED").map((row) => row.symbol)
    const frozen =
      morning.scanAvailable && morning.scanCount != null ? `${morning.scanCount} names are frozen.` : null
    const rank = morning.scanAvailable ? "No rank is current." : viewingToday ? "The opening range has not frozen." : "No rank for this session."
    const book = marked.length > 0 ? `The book marked ${marked.join(", ")} approved.` : null
    return [frozen, rank, book].filter((part): part is string => Boolean(part)).join(" ")
  }
  const approved = morning.rankings.filter((row) => row.tier === "approved")
  const doubtful = morning.rankings.filter((row) => row.tier === "doubtful")
  const bookApproved = approved.filter((row) => marks.get(row.symbol) === "GATE_APPROVED").length
  const doubtfulUnranked = doubtful.filter((row) => marks.get(row.symbol) === "GATE_UNRANKED").length
  const lead =
    approved.length > 0
      ? `${approved.length} of ${morning.rankings.length} approved for the watch.`
      : `${morning.rankings.length} names ranked.`
  const followed =
    bookApproved > 0 ? ` The book marked ${bookApproved} of them approved.` : ""
  const late =
    doubtfulUnranked > 0
      ? ` ${doubtfulUnranked} doubtful ${doubtfulUnranked === 1 ? "name was" : "names were"} still unranked when the book chose.`
      : ""
  return `${lead}${followed}${late}`
}

function contextLine(morning: MorningRead): string | null {
  const regime = morning.regime
  const parts = regime
    ? [DIRECTION[regime.direction ?? ""], STRUCTURE[regime.structure ?? ""], VOLATILITY[regime.volatility ?? ""]]
        .filter((part): part is string => Boolean(part))
    : []
  const market = parts.length > 0 ? `Market was ${parts.join(", ")}.` : null
  const until = morning.gateUntil ? clock(morning.gateUntil) : null
  const expired = morning.gateUntil ? new Date(morning.gateUntil).getTime() < Date.now() : false
  const life = until ? (expired ? `This rank expired at ${until}.` : `This rank is current until ${until}.`) : null
  return [market, life].filter((part): part is string => Boolean(part)).join(" ") || null
}

export function AnalysisPanel({
  viewingToday,
  morning,
  rows,
  loading,
  error,
  running,
  runLine,
  runFailed,
  pending,
  onRun,
  updatesPaused,
}: {
  viewingToday: boolean
  morning: MorningRead | null
  rows: SymbolRow[]
  loading: boolean
  error: string | null
  running: boolean
  runLine: string | null
  runFailed: boolean
  pending: boolean
  onRun: () => void
  updatesPaused: boolean
}) {
  const marks = new Map(rows.map((row) => [row.symbol, row.gate]))
  const conflicts = new Set(
    (morning?.catalysts ?? []).filter((item) => item.status === "CONFLICTING").map((item) => item.symbol),
  )

  return (
    <section className="rounded-lg border border-border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3">
        <div className="max-w-xl">
          <h2 className="text-sm font-medium text-foreground">Analysis</h2>
          <p className="mt-1 text-sm text-foreground">
            {running
              ? "Ranking the frozen names."
              : morning
                ? headline(morning, rows, viewingToday)
                : "Waiting for the rank."}
          </p>
          {morning && !running && contextLine(morning) ? (
            <p className="mt-1 text-sm text-muted-foreground">{contextLine(morning)}</p>
          ) : null}
        </div>
        {viewingToday ? (
          <Button size="sm" variant="outline" disabled={running || pending} onClick={onRun}>
            {pending ? "Starting…" : morning && morning.rankings.length > 0 ? "Run again" : "Run analysis"}
          </Button>
        ) : null}
      </header>
      {loading ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">Reading the rank…</p>
      ) : error ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">{error}</p>
      ) : morning && morning.rankings.length > 0 ? (
        <ol className="flex flex-col">
          {morning.rankings.map((row) => {
            const notes = [move(row), catalystNote(row, conflicts), bookMark(marks.get(row.symbol))].filter(
              (part): part is string => Boolean(part),
            )
            return (
              <li key={row.symbol} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border/60 px-4 py-2">
                <span className="w-6 font-mono text-sm text-muted-foreground">{row.rank ?? "—"}</span>
                <Link
                  href={`/names?symbol=${encodeURIComponent(row.symbol)}`}
                  className="w-16 font-mono text-sm text-foreground hover:underline"
                >
                  {row.symbol}
                </Link>
                <span className="w-20 text-sm text-foreground">{tierWord(row.tier)}</span>
                {notes.map((note) => (
                  <span key={note} className="text-sm text-muted-foreground">
                    {note}
                  </span>
                ))}
              </li>
            )
          })}
        </ol>
      ) : null}
      {runLine ? (
        <p className={`px-4 py-3 text-sm ${runFailed ? "text-destructive" : "text-muted-foreground"}`}>{runLine}</p>
      ) : null}
      {updatesPaused ? <p className="px-4 py-3 text-sm text-muted-foreground">Live updates paused.</p> : null}
    </section>
  )
}
