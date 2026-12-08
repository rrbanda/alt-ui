import type { operations, components } from "@/lib/api/generated/dashboard"
import { ApiError, agiApi, backendReaderApi } from "@/lib/api/client"
import { requireRunningWorker, type Book } from "@/lib/books"
import { formatPnl } from "@/lib/format"

type Account = operations["getLiveAccount"]["responses"][200]["content"]["application/json"]
type Positions = operations["getLivePositions"]["responses"][200]["content"]["application/json"]
type Worker = operations["getWorkerStatus"]["responses"][200]["content"]["application/json"] & {
  worker_alive?: boolean
  session_pnl_usd?: number
}
type SessionList = operations["listSessions"]["responses"][200]["content"]["application/json"]
type QuoteSnapshot = operations["getMarketSnapshots"]["responses"][200]["content"]["application/json"]
export type PositionQuote = NonNullable<QuoteSnapshot["items"]>[number]
type SessionListItem = components["schemas"]["SessionListItem"]
type LiveAccount = Account
type LivePositions = Positions
type WorkerStatus = Worker

interface CurrentSession {
  sessionId: string
  sessionDate: string
  phase: string
}

export interface SymbolRow {
  symbol: string
  gapPct?: string
  openingRange?: string
  relativeVolume?: string
  rank?: number
  tier?: string
  catalyst?: string
  signal?: string
  rejection?: string
  gate?: string
  fill?: string
  pnl?: string
}

export interface RegimeRead {
  status: string | null
  direction: string | null
  structure: string | null
  volatility: string | null
}

export interface CatalystRead {
  symbol: string
  status: string
  category: string | null
}

export interface RankingRead {
  symbol: string
  rank: number | null
  baselineRank: number | null
  tier: string | null
  catalystBoost: number | null
}

/** The three reads the morning run publishes. The other skills are not this chain. */
export interface MorningRead {
  sessionDate: string | null
  rankingReady: boolean
  scanAvailable: boolean
  scanCount: number | null
  regime: RegimeRead | null
  catalysts: CatalystRead[]
  catalystStatus: string | null
  rankings: RankingRead[]
  completeness: string | null
  rankingStatus: string | null
  gateUntil: string | null
}

interface SessionIntel {
  skillsComplete: number
  skillsTotal: number
  regime: string | null
  pipelineRunning: boolean
  rankings: Map<string, { rank?: number; tier?: string }>
  catalysts: Map<string, string>
  morning: MorningRead
}

function record(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function text(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value
  if (typeof value === "number" && Number.isFinite(value)) return String(value)
  return undefined
}

function money(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return formatPnl(value)
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return formatPnl(Number(value))
  }
  return undefined
}

async function readOptional(path: string): Promise<unknown | null> {
  try {
    return await backendReaderApi.get<unknown>(path)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

function readCurrentSession(body: unknown): CurrentSession | null {
  const root = record(body)
  if (!root || root.session === null) return null
  const payload = record(root.payload)
  const sessionId = text(payload?.session_id)
  const sessionDate = text(payload?.session_date)
  if (!sessionId || !sessionDate) return null
  return {
    sessionId,
    sessionDate,
    phase: text(payload?.phase) ?? "UNKNOWN",
  }
}

function readSessionIntel(body: unknown): SessionIntel {
  const root = record(body)
  const readiness = record(root?.readiness)
  const skills = record(root?.skills)
  const pipeline = record(root?.pipeline)
  const regimeSkill = record(skills?.["market-regime"])
  const regimeOutput = record(regimeSkill?.typed_output)
  const rankingSkill = record(skills?.["opportunity-ranking"])
  const rankingOutput = record(rankingSkill?.typed_output)
  const catalystSkill = record(skills?.["catalyst-research"])
  const catalystOutput = record(catalystSkill?.typed_output)

  const rankings = new Map<string, { rank?: number; tier?: string }>()
  for (const item of list(rankingOutput?.rankings)) {
    const row = record(item)
    const symbol = text(row?.symbol)
    if (!symbol) continue
    const rank = typeof row?.contextual_rank === "number" ? row.contextual_rank : undefined
    rankings.set(symbol, { rank, tier: text(row?.tier) })
  }

  const catalysts = new Map<string, string>()
  for (const item of list(catalystOutput?.catalysts)) {
    const row = record(item)
    const symbol = text(row?.symbol)
    const status = text(row?.status)
    if (symbol && status) catalysts.set(symbol, status)
  }

  const candidates = record(root?.candidates)
  const regimeRecord = regimeSkill?.has_record === true
  const catalystRecord = catalystSkill?.has_record === true
  const rankingRecord = rankingSkill?.has_record === true
  const morningCatalysts: CatalystRead[] = []
  for (const item of list(catalystOutput?.catalysts)) {
    const row = record(item)
    const symbol = text(row?.symbol)
    const status = text(row?.status)
    if (!symbol || !status) continue
    morningCatalysts.push({ symbol, status, category: text(row?.category) ?? null })
  }
  const morningRankings: RankingRead[] = []
  for (const item of list(rankingOutput?.rankings)) {
    const row = record(item)
    const symbol = text(row?.symbol)
    if (!symbol) continue
    const contributions = record(row?.feature_contributions)
    const boost = contributions?.catalyst_boost
    morningRankings.push({
      symbol,
      rank: typeof row?.contextual_rank === "number" ? row.contextual_rank : null,
      baselineRank: typeof row?.baseline_rank === "number" ? row.baseline_rank : null,
      tier: text(row?.tier) ?? null,
      catalystBoost: typeof boost === "number" && Number.isFinite(boost) && boost !== 0 ? boost : null,
    })
  }
  morningRankings.sort((a, b) => {
    if (a.rank != null && b.rank != null && a.rank !== b.rank) return a.rank - b.rank
    return a.symbol.localeCompare(b.symbol)
  })

  return {
    skillsComplete: typeof readiness?.skills_complete === "number" ? readiness.skills_complete : 0,
    skillsTotal: typeof readiness?.skills_total === "number" ? readiness.skills_total : 0,
    regime: text(regimeOutput?.direction) ?? null,
    pipelineRunning: pipeline?.running === true,
    rankings,
    catalysts,
    morning: {
      sessionDate: text(root?.session_date) ?? null,
      rankingReady: readiness?.ranking_ready === true,
      scanAvailable: candidates?.available === true,
      scanCount: typeof candidates?.candidate_count === "number" ? candidates.candidate_count : null,
      regime: regimeRecord
        ? {
            status: text(regimeSkill?.status) ?? null,
            direction: text(regimeOutput?.direction) ?? null,
            structure: text(regimeOutput?.structure) ?? null,
            volatility: text(regimeOutput?.volatility) ?? null,
          }
        : null,
      catalysts: catalystRecord ? morningCatalysts : [],
      catalystStatus: catalystRecord ? text(catalystSkill?.status) ?? null : null,
      rankings: rankingRecord ? morningRankings : [],
      completeness: rankingRecord ? text(rankingOutput?.completeness) ?? null : null,
      rankingStatus: rankingRecord ? text(rankingSkill?.status) ?? null : null,
      gateUntil: rankingRecord ? text(rankingSkill?.valid_until) ?? null : null,
    },
  }
}

function payload(body: unknown): Record<string, unknown> | null {
  return record(record(body)?.payload)
}

function mergeSessionBook(
  scan: unknown | null,
  snapshots: unknown | null,
  signals: unknown | null,
  executions: unknown | null,
  performance: unknown | null,
  decisions: unknown | null,
): SymbolRow[] {
  const rows = new Map<string, SymbolRow>()
  const ensure = (symbol: string) => {
    const existing = rows.get(symbol)
    if (existing) return existing
    const created: SymbolRow = { symbol }
    rows.set(symbol, created)
    return created
  }

  for (const item of list(payload(scan)?.candidates)) {
    const row = record(item)
    const symbol = text(row?.symbol)
    if (!symbol || !row) continue
    const target = ensure(symbol)
    target.gapPct = text(row.gap_pct)
    target.relativeVolume = text(row.relative_volume)
  }

  const snapshotItems = list(record(snapshots)?.items)
  const candidatePayload = payload(snapshotItems[0])
  for (const item of list(candidatePayload?.candidates)) {
    const row = record(item)
    const symbol = text(row?.symbol)
    if (!symbol || !row) continue
    const target = ensure(symbol)
    const low = text(row.or_low)
    const high = text(row.or_high)
    if (low && high) target.openingRange = `${low}–${high}`
    target.relativeVolume = target.relativeVolume ?? text(row.relative_volume)
    if (typeof row.baseline_rank === "number") target.rank = row.baseline_rank
  }

  for (const item of list(payload(signals)?.signals)) {
    const row = record(item)
    const symbol = text(row?.symbol)
    if (!symbol || !row) continue
    const target = ensure(symbol)
    target.signal = text(row.decision)
    const reason = text(row.rejection_reason)
    if (reason) target.rejection = reason
  }

  for (const item of list(payload(executions)?.orders)) {
    const row = record(item)
    const symbol = text(row?.symbol)
    if (!symbol || !row) continue
    ensure(symbol).fill = text(row.status)
  }

  for (const item of list(payload(performance)?.trades)) {
    const row = record(item)
    const symbol = text(row?.symbol)
    if (!symbol || !row) continue
    const pnl = money(row.gross_pnl)
    if (pnl) ensure(symbol).pnl = pnl
  }

  for (const item of list(payload(decisions)?.decisions)) {
    const row = record(item)
    const symbol = text(row?.symbol)
    if (!symbol || !row) continue
    const target = ensure(symbol)
    target.tier = text(row.intelligence_tier) ?? target.tier
    target.gate = text(row.consumption_result)
  }

  return [...rows.values()].sort((a, b) => {
    if (a.rank != null && b.rank != null && a.rank !== b.rank) return a.rank - b.rank
    if (a.rank != null) return -1
    if (b.rank != null) return 1
    return a.symbol.localeCompare(b.symbol)
  })
}

export function overlayIntel(rows: SymbolRow[], intel: SessionIntel | null): SymbolRow[] {
  if (!intel) return rows
  const merged = new Map(rows.map((row) => [row.symbol, { ...row }]))
  for (const [symbol, ranking] of intel.rankings) {
    const row = merged.get(symbol) ?? { symbol }
    row.rank = ranking.rank ?? row.rank
    row.tier = ranking.tier ?? row.tier
    merged.set(symbol, row)
  }
  for (const [symbol, status] of intel.catalysts) {
    const row = merged.get(symbol) ?? { symbol }
    row.catalyst = status
    merged.set(symbol, row)
  }
  return [...merged.values()].sort((a, b) => {
    if (a.rank != null && b.rank != null && a.rank !== b.rank) return a.rank - b.rank
    if (a.rank != null) return -1
    if (b.rank != null) return 1
    return a.symbol.localeCompare(b.symbol)
  })
}

export interface DayName {
  symbol: string
  source: "scan" | "held"
  rank?: number
}

/** Today's scan first, in session-book order, then open positions the scan did not include. */
export function dayNames(rows: SymbolRow[], held: string[]): DayName[] {
  const names: DayName[] = rows.map((row) => ({
    symbol: row.symbol,
    source: "scan",
    rank: row.rank,
  }))
  const seen = new Set(names.map((name) => name.symbol))
  for (const symbol of held) {
    if (seen.has(symbol)) continue
    seen.add(symbol)
    names.push({ symbol, source: "held" })
  }
  return names
}

export async function fetchWorkerStatus(book: Book): Promise<WorkerStatus> {
  requireRunningWorker(book)
  return backendReaderApi.get<WorkerStatus>("/api/v1/live/worker-status")
}

export async function fetchAccount(book: Book): Promise<LiveAccount> {
  requireRunningWorker(book)
  return backendReaderApi.get<LiveAccount>("/api/v1/live/account")
}

export async function fetchPositions(book: Book): Promise<LivePositions> {
  requireRunningWorker(book)
  return backendReaderApi.get<LivePositions>("/api/v1/live/positions")
}

export async function fetchPositionQuotes(book: Book, symbols: string[]): Promise<PositionQuote[]> {
  requireRunningWorker(book)
  const held = symbols.slice(0, 50)
  if (held.length === 0) return []
  const params = new URLSearchParams({ symbols: held.join(",") })
  const body = await backendReaderApi.get<QuoteSnapshot>(`/api/v1/live/market/snapshots?${params.toString()}`)
  return body.items ?? []
}

export async function fetchSessions(book: Book): Promise<SessionListItem[]> {
  requireRunningWorker(book)
  const body = await backendReaderApi.get<SessionList>("/api/v1/intelligence-export/sessions?limit=30")
  return body.sessions ?? []
}

export async function fetchCurrentSession(book: Book): Promise<CurrentSession | null> {
  requireRunningWorker(book)
  const body = await backendReaderApi.get<unknown>("/api/v1/intelligence-export/sessions/current")
  return readCurrentSession(body)
}

export async function fetchSessionBook(book: Book, sessionId: string, sessionDate: string): Promise<SymbolRow[]> {
  requireRunningWorker(book)
  const id = encodeURIComponent(sessionId)
  const date = encodeURIComponent(sessionDate)
  const [scan, snapshots, signals, executions, performance, decisions] = await Promise.all([
    readOptional(`/api/v1/intelligence-export/premarket-scan?session_id=${id}`),
    readOptional(`/api/v1/intelligence-export/snapshots?snapshot_type=CANDIDATES&session_date=${date}&limit=1`),
    readOptional(`/api/v1/intelligence-export/signals?session_id=${id}`),
    readOptional(`/api/v1/intelligence-export/executions?session_id=${id}`),
    readOptional(`/api/v1/intelligence-export/performance?session_id=${id}`),
    readOptional(`/api/v1/intelligence-export/decisions?session_id=${id}`),
  ])
  return mergeSessionBook(scan, snapshots, signals, executions, performance, decisions)
}

export async function fetchTodayIntel(book: Book): Promise<SessionIntel> {
  const params = new URLSearchParams({ strategy_id: book.strategyId, environment: book.venue })
  const body = await agiApi.get<unknown>(`/v1/session/today?${params.toString()}`)
  return readSessionIntel(body)
}

export async function fetchHistoryIntel(book: Book, sessionDate: string): Promise<SessionIntel> {
  const params = new URLSearchParams({
    strategy_id: book.strategyId,
    environment: book.venue,
    session_date: sessionDate,
  })
  const body = await agiApi.get<unknown>(`/v1/session/history?${params.toString()}`)
  return readSessionIntel(body)
}

export interface PipelineRun {
  status: string | null
  sessionDate: string | null
  startedAt: string | null
  reason: string | null
  error: string | null
  marketRegime: string | null
  catalystResearch: string | null
  opportunityRanking: string | null
}

export interface PipelineStatus {
  running: boolean
  lastError: string | null
  lastRunResult: string | null
  latest: PipelineRun | null
}

function stepStatus(steps: Record<string, unknown> | null, key: string): string | null {
  return text(record(steps?.[key])?.status) ?? null
}

function parseRun(value: unknown): PipelineRun | null {
  const row = record(value)
  if (!row) return null
  const steps = record(row.steps)
  return {
    status: text(row.status) ?? null,
    sessionDate: text(row.session_date) ?? null,
    startedAt: text(row.started_at) ?? null,
    reason: text(row.reason) ?? null,
    error: text(row.error) ?? null,
    marketRegime: stepStatus(steps, "market_regime"),
    catalystResearch: stepStatus(steps, "catalyst_research"),
    opportunityRanking: stepStatus(steps, "opportunity_ranking"),
  }
}

export async function fetchPipelineStatus(book: Book): Promise<PipelineStatus> {
  requireRunningWorker(book)
  const body = record(await agiApi.get<unknown>("/v1/pipeline/status"))
  const runs = list(body?.recent_runs)
  return {
    running: body?.running === true,
    lastError: text(body?.last_error) ?? null,
    lastRunResult: text(body?.last_run_result) ?? null,
    latest: parseRun(runs[runs.length - 1]),
  }
}

export interface PipelineTrigger {
  triggered: boolean
  reason: string | null
  message: string | null
  sessionDate: string | null
  snapshotsFound: number | null
}

export async function triggerPipeline(book: Book, sessionDate: string | null): Promise<PipelineTrigger> {
  requireRunningWorker(book)
  const query = sessionDate ? `?session_date=${encodeURIComponent(sessionDate)}` : ""
  const body = record(await agiApi.post<unknown>(`/v1/pipeline/trigger${query}`))
  return {
    triggered: body?.triggered === true,
    reason: text(body?.reason) ?? null,
    message: text(body?.message) ?? null,
    sessionDate: text(body?.session_date) ?? null,
    snapshotsFound: typeof body?.snapshots_found === "number" ? body.snapshots_found : null,
  }
}
