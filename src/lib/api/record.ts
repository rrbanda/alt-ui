import { backendReaderApi } from "@/lib/api/client"
import { requireRunningWorker, type Book } from "@/lib/books"

export interface RecordSession {
  sessionDate: string
  trades: number
  wins: number
  losses: number
  grossPnl: number
  winRate: number
}

export interface AggregateRecord {
  days: number
  totalTrades: number
  totalWins: number
  totalLosses: number
  winRatePct: number
  grossPnl: number
  profitFactor: number | null
  sessions: RecordSession[]
  limitations: string[]
}

export interface RejectionRow {
  reason: string
  count: number
  pct: number
}

export interface RejectionRecord {
  days: number
  totalSignals: number
  breakdown: RejectionRow[]
}

export interface TierRow {
  tier: string
  trades: number
  wins: number
  winRate: number
  avgPnl: number | null
  totalPnl: number | null
}

export interface AccuracyRecord {
  byTier: TierRow[]
  limitations: string[]
}

const REASONS: Record<string, string> = {
  ELIGIBLE: "Eligible",
  NO_ENTRY_LIMIT: "No entry limit",
  PRICE_EXCEEDS_LIMIT: "Price ran past the limit",
  DAILY_LOSS_LIMIT_REACHED: "Daily loss limit reached",
  BEARISH_OR_DOJI: "Bearish opening range",
  BEFORE_FINALIZATION: "Before the range froze",
  ENTRY_WINDOW_CLOSED: "Entry window closed",
  INVALID_OR_BOUNDARIES: "Opening range invalid",
  RANGE_TOO_NARROW: "Range too narrow",
  RANGE_TOO_WIDE: "Range too wide",
}

export function reasonLabel(reason: string): string {
  const known = REASONS[reason]
  if (known) return known
  const words = reason.split("_").join(" ").toLowerCase()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : reason
}

function record(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function texts(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === "string" && item.trim() !== "")
}

function required(value: number | null, field: string): number {
  if (value == null) throw new Error(`Record is missing ${field}`)
  return value
}

export function parseAggregate(value: unknown): AggregateRecord {
  const body = record(value)
  if (!body) throw new Error("Record is missing the performance totals")
  const sessions = Array.isArray(body.sessions) ? body.sessions : []
  return {
    days: required(num(body.days), "the window"),
    totalTrades: required(num(body.total_trades), "closed trades"),
    totalWins: required(num(body.total_wins), "wins"),
    totalLosses: required(num(body.total_losses), "losses"),
    winRatePct: required(num(body.win_rate_pct), "win rate"),
    grossPnl: required(num(body.gross_pnl), "gross P&L"),
    profitFactor: num(body.profit_factor),
    sessions: sessions.map((item) => {
      const row = record(item)
      if (!row || typeof row.session_date !== "string") throw new Error("A session row is missing its date")
      return {
        sessionDate: row.session_date,
        trades: required(num(row.trades), "session trades"),
        wins: required(num(row.wins), "session wins"),
        losses: required(num(row.losses), "session losses"),
        grossPnl: required(num(row.gross_pnl), "session P&L"),
        winRate: required(num(row.win_rate), "session win rate"),
      }
    }),
    limitations: texts(body.limitations),
  }
}

export function parseRejections(value: unknown): RejectionRecord {
  const body = record(value)
  if (!body) throw new Error("Record is missing the signal breakdown")
  const breakdown = Array.isArray(body.breakdown) ? body.breakdown : []
  return {
    days: required(num(body.days), "the window"),
    totalSignals: required(num(body.total_signals), "signals"),
    breakdown: breakdown.map((item) => {
      const row = record(item)
      if (!row || typeof row.reason !== "string") throw new Error("A signal row is missing its reason")
      return {
        reason: row.reason,
        count: required(num(row.count), "signal count"),
        pct: required(num(row.pct), "signal share"),
      }
    }),
  }
}

export function parseAccuracy(value: unknown): AccuracyRecord {
  const body = record(value)
  if (!body) throw new Error("Record is missing the intelligence tiers")
  const tiers = Array.isArray(body.by_tier) ? body.by_tier : []
  return {
    byTier: tiers.map((item) => {
      const row = record(item)
      if (!row || typeof row.tier !== "string") throw new Error("A tier row is missing its name")
      return {
        tier: row.tier,
        trades: required(num(row.trades), "tier trades"),
        wins: required(num(row.wins), "tier wins"),
        winRate: required(num(row.win_rate), "tier win rate"),
        avgPnl: num(row.avg_pnl),
        totalPnl: num(row.total_pnl),
      }
    }),
    limitations: texts(body.limitations),
  }
}

export async function fetchAggregate(book: Book, days: number): Promise<AggregateRecord> {
  requireRunningWorker(book)
  return parseAggregate(
    await backendReaderApi.get<unknown>(`/api/v1/intelligence-export/aggregate-performance?days=${days}`),
  )
}

export async function fetchRejections(book: Book, days: number): Promise<RejectionRecord> {
  requireRunningWorker(book)
  return parseRejections(
    await backendReaderApi.get<unknown>(`/api/v1/intelligence-export/rejection-stats?days=${days}`),
  )
}

export async function fetchAccuracy(book: Book): Promise<AccuracyRecord> {
  requireRunningWorker(book)
  return parseAccuracy(await backendReaderApi.get<unknown>("/api/v1/intelligence-export/intelligence-accuracy"))
}
