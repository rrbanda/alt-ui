"use client"

import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useMemo, useRef, useState } from "react"

import { ApiError } from "@/lib/api/client"
import { AnalysisPanel } from "@/components/session/analysis-panel"
import { usePipelineStream } from "@/lib/api/hooks/use-pipeline-stream"
import {
  useAccount,
  useCurrentSession,
  usePipelineStatus,
  usePositionQuotes,
  usePositions,
  useSessionBook,
  useSessionIntel,
  useSessions,
  useTriggerPipeline,
  useWorkerStatus,
} from "@/lib/api/hooks/use-session-day"
import { overlayIntel, type PipelineRun, type PipelineStatus, type PipelineTrigger, type SymbolRow } from "@/lib/api/session-day"
import { formatCurrency, formatPnl, pnlClass } from "@/lib/format"
import { activeBook } from "@/lib/books"

const PHASE_LABEL: Record<string, string> = {
  pre_market: "Pre-market",
  or_collection: "Opening range",
  awaiting_breakout: "Awaiting breakout",
  monitoring: "Monitoring",
  eod_liquidation: "EOD liquidation",
  session_closed: "Session closed",
}

function didNotStart(reason: string | null): string {
  if (!reason) return "Analysis did not start."
  const session = reason.match(/^no CANDIDATES snapshots for session=(.+)$/)
  if (session) return `No candidate scan for ${session[1]}.`
  if (reason.startsWith("snapshots list")) return "The scan list could not be read."
  return reason
}

function runningLine(status: PipelineStatus): string {
  if (status.latest?.marketRegime || status.latest?.catalystResearch) {
    if (!status.latest.opportunityRanking) return "Ranking the names."
  }
  if (!status.latest?.marketRegime && !status.latest?.catalystResearch) {
    return "Reading the regime and the catalysts."
  }
  return "Analysis is running."
}

function finishedLine(run: PipelineRun): string {
  const day = run.sessionDate ? ` for ${run.sessionDate}` : ""
  if (run.status === "complete") return `Analysis finished${day}.`
  if (run.status === "timeout") return "Analysis stopped. It ran too long."
  if (run.status === "skipped") return "No eligible names in that scan."
  if (run.status === "error") {
    if (run.error?.includes("422")) return "The rank was rejected and was not stored."
    return "The rank failed."
  }
  return "Analysis is running."
}

function analysisLine(
  trigger: PipelineTrigger | undefined,
  status: PipelineStatus | undefined,
  liveEvent: string | null,
  baselineStartedAt: string | null,
  settled: boolean,
): string | null {
  if (!trigger) {
    if (status?.running) return runningLine(status)
    if (status?.latest && (status.latest.status === "error" || status.latest.status === "timeout")) {
      return finishedLine(status.latest)
    }
    return null
  }
  if (!trigger.triggered) return didNotStart(trigger.reason)
  if (liveEvent) return liveEvent
  if (status?.running) return runningLine(status)
  const latest = status?.latest
  const fresh = Boolean(latest?.startedAt && latest.startedAt !== baselineStartedAt)
  if (fresh && latest) return finishedLine(latest)
  if (settled) return "No new analysis. This session is already ranked."
  return "Checking the run."
}

function message(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return "Request failed"
}

function formatCountdown(seconds: number | undefined): string | null {
  if (seconds == null || seconds < 0) return null
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

function formatChangePct(value: number): string {
  const body = `${Math.abs(value).toFixed(2)}%`
  if (value > 0) return `+${body}`
  if (value < 0) return `-${body}`
  return body
}

function Cell({ value }: { value?: string | number }) {
  return <td className="px-3 py-2 text-muted-foreground">{value ?? "—"}</td>
}

function SymbolTable({ rows, loading, empty }: { rows: SymbolRow[]; loading: boolean; empty: string }) {
  if (loading) {
    return <p className="px-4 py-8 text-sm text-muted-foreground">Loading the session book…</p>
  }
  if (rows.length === 0) {
    return <p className="px-4 py-8 text-sm text-muted-foreground">{empty}</p>
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[880px] text-left text-sm">
        <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
          <tr className="border-b border-border">
            <th className="px-3 py-2 font-medium">Symbol</th>
            <th className="px-3 py-2 font-medium">Rank</th>
            <th className="px-3 py-2 font-medium">Tier</th>
            <th className="px-3 py-2 font-medium">Gap</th>
            <th className="px-3 py-2 font-medium">Opening range</th>
            <th className="px-3 py-2 font-medium">Signal</th>
            <th className="px-3 py-2 font-medium">Gate</th>
            <th className="px-3 py-2 font-medium">Fill</th>
            <th className="px-3 py-2 font-medium">P&L</th>
            <th className="px-3 py-2 font-medium">Catalyst</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.symbol} className="border-b border-border/60">
              <td className="px-3 py-2 font-mono">
                <Link
                  href={`/names?symbol=${encodeURIComponent(row.symbol)}`}
                  className="text-foreground hover:underline"
                >
                  {row.symbol}
                </Link>
              </td>
              <Cell value={row.rank} />
              <Cell value={row.tier} />
              <Cell value={row.gapPct} />
              <Cell value={row.openingRange} />
              <td className="px-3 py-2 text-muted-foreground">
                {row.signal ?? "—"}
                {row.rejection ? <span className="block text-xs">{row.rejection}</span> : null}
              </td>
              <Cell value={row.gate} />
              <Cell value={row.fill} />
              <td className="px-3 py-2 font-mono text-foreground">{row.pnl ?? "—"}</td>
              <Cell value={row.catalyst} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function SessionPage() {
  const queryClient = useQueryClient()
  const [selection, setSelection] = useState("today")
  const worker = useWorkerStatus(activeBook)
  const account = useAccount(activeBook)
  const positions = usePositions(activeBook)
  const sessions = useSessions(activeBook)
  const current = useCurrentSession(activeBook)
  const pipeline = usePipelineStatus(activeBook)
  const trigger = useTriggerPipeline(activeBook)

  const selected = sessions.data?.find((item) => item.session_id === selection)
  const viewingToday = selection === "today"
  const sessionId = viewingToday ? current.data?.sessionId : selected?.session_id
  const sessionDate = viewingToday ? current.data?.sessionDate : selected?.session_date
  const book = useSessionBook(activeBook, sessionId, sessionDate)
  const intel = useSessionIntel(activeBook, viewingToday ? null : sessionDate ?? null)
  const rows = useMemo(
    () => overlayIntel(book.data ?? [], intel.data ?? null),
    [book.data, intel.data],
  )

  const phase = worker.data?.phase
  const countdown = formatCountdown(worker.data?.next_event_in_seconds)
  const openPositions = positions.data?.positions ?? []
  const heldSymbols = useMemo(() => {
    const symbols = openPositions.flatMap((position) => (position.symbol ? [position.symbol] : []))
    return [...new Set(symbols)].sort()
  }, [openPositions])
  const quotes = usePositionQuotes(activeBook, heldSymbols)
  const quoteBySymbol = useMemo(() => {
    const map = new Map<string, NonNullable<typeof quotes.data>[number]>()
    for (const quote of quotes.data ?? []) {
      if (quote.symbol) map.set(quote.symbol, quote)
    }
    return map
  }, [quotes.data])
  const running = pipeline.data?.running === true || intel.data?.pipelineRunning === true
  const stream = usePipelineStream(activeBook)
  const baselineStartedAt = useRef<string | null>(null)
  const streamAtClick = useRef<string | null>(null)
  const [runSettled, setRunSettled] = useState(false)
  const statusRef = useRef(pipeline.data)
  statusRef.current = pipeline.data
  const refetchStatus = useRef(pipeline.refetch)
  refetchStatus.current = pipeline.refetch
  const liveEvent = stream.latest && stream.latest !== streamAtClick.current ? stream.latest : null
  const runLine = analysisLine(trigger.data, pipeline.data, liveEvent, baselineStartedAt.current, runSettled)
  const runFailed =
    (trigger.data != null && !trigger.data.triggered) ||
    runLine === "Analysis stopped. It ran too long." ||
    Boolean(runLine?.startsWith("Analysis failed"))

  useEffect(() => {
    if (!trigger.isSuccess || !trigger.data?.triggered) return
    let ticks = 0
    const timer = setInterval(() => {
      const current = statusRef.current
      if (current?.running) {
        clearInterval(timer)
        return
      }
      ticks += 1
      void refetchStatus.current()
      const fresh = Boolean(current?.latest?.startedAt && current.latest.startedAt !== baselineStartedAt.current)
      if (fresh || ticks >= 4) {
        if (fresh) {
          void queryClient.invalidateQueries({ queryKey: ["book", activeBook.id, "intel"] })
          void queryClient.invalidateQueries({ queryKey: ["book", activeBook.id, "rows"] })
        }
        setRunSettled(true)
        clearInterval(timer)
      }
    }, 1500)
    return () => clearInterval(timer)
  }, [queryClient, trigger.data, trigger.isSuccess, trigger.submittedAt])

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Session</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeBook.label}
            {worker.data?.session_date ? ` · ${worker.data.session_date}` : ""}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Day
          <select
            className="h-8 rounded-md border border-border bg-background px-2 text-foreground"
            value={selection}
            onChange={(event) => setSelection(event.target.value)}
          >
            <option value="today">Today</option>
            {(sessions.data ?? []).map((item) =>
              item.session_id && item.session_date ? (
                <option key={item.session_id} value={item.session_id}>
                  {item.session_date}
                  {item.phase ? ` · ${item.phase}` : ""}
                </option>
              ) : null,
            )}
          </select>
        </label>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Phase"
          value={phase ? PHASE_LABEL[phase] ?? phase : worker.isLoading ? "Loading" : "Unavailable"}
          detail={
            worker.isError
              ? message(worker.error)
              : [worker.data?.next_event, countdown].filter(Boolean).join(" · ") || undefined
          }
        />
        <Stat
          label="Equity"
          value={account.data?.equity != null ? formatCurrency(account.data.equity) : account.isLoading ? "Loading" : "—"}
          detail={account.isError ? message(account.error) : account.data?.status}
        />
        <Stat
          label="Day P&L"
          value={account.data?.day_pnl != null ? formatPnl(account.data.day_pnl) : "—"}
          valueClass={account.data?.day_pnl != null ? pnlClass(account.data.day_pnl) : undefined}
          detail={
            positions.data?.total_unrealized_pnl != null
              ? `Unrealized ${formatPnl(positions.data.total_unrealized_pnl)}`
              : undefined
          }
        />
        <Stat
          label="Buying power"
          value={
            account.data?.buying_power != null ? formatCurrency(account.data.buying_power) : "—"
          }
          detail={worker.data?.worker_alive === false ? "Worker idle" : undefined}
        />
      </section>

      <section className="rounded-lg border border-border bg-card">
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-medium text-foreground">Open positions</h2>
          <span className="text-xs text-muted-foreground">
            {openPositions.length}
            {quotes.isError ? ` · ${message(quotes.error)}` : ""}
          </span>
        </header>
        {positions.isError ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{message(positions.error)}</p>
        ) : positions.isLoading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading positions…</p>
        ) : openPositions.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">No open positions.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2 font-medium">Symbol</th>
                  <th className="px-4 py-2 font-medium">Qty</th>
                  <th className="px-4 py-2 font-medium">Price</th>
                  <th className="px-4 py-2 font-medium">Prev close</th>
                  <th className="px-4 py-2 font-medium">Since close</th>
                  <th className="px-4 py-2 font-medium">Unrealized</th>
                  <th className="px-4 py-2 font-medium">ORB</th>
                </tr>
              </thead>
              <tbody>
                {openPositions.map((position) => {
                  const quote = position.symbol ? quoteBySymbol.get(position.symbol) : undefined
                  const sinceClose = quote?.changeUsd
                  return (
                  <tr key={position.symbol} className="border-b border-border/60">
                    <td className="px-4 py-2 font-mono">{position.symbol}</td>
                    <td className="px-4 py-2">{position.qty}</td>
                    <td className="px-4 py-2 font-mono">
                      {position.current_price != null ? formatCurrency(position.current_price) : "—"}
                    </td>
                    <td className="px-4 py-2 font-mono text-muted-foreground">
                      {quote?.prevClose != null ? formatCurrency(quote.prevClose) : quotes.isLoading ? "…" : "—"}
                    </td>
                    <td className={`px-4 py-2 font-mono ${sinceClose != null ? pnlClass(sinceClose) : "text-muted-foreground"}`}>
                      {sinceClose != null
                        ? `${formatPnl(sinceClose)}${quote?.changePct != null ? ` · ${formatChangePct(quote.changePct)}` : ""}`
                        : quotes.isLoading
                          ? "…"
                          : "—"}
                    </td>
                    <td className={`px-4 py-2 font-mono ${position.unrealized_pnl != null ? pnlClass(position.unrealized_pnl) : ""}`}>
                      {position.unrealized_pnl != null ? formatPnl(position.unrealized_pnl) : "—"}
                    </td>
                    <td className="px-4 py-2 text-muted-foreground">
                      {position.is_orb_position ? position.orb_state ?? "ORB" : "Account"}
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AnalysisPanel
        viewingToday={viewingToday}
        morning={intel.data?.morning ?? null}
        rows={rows}
        loading={intel.isLoading}
        error={intel.isError ? message(intel.error) : trigger.isError ? message(trigger.error) : null}
        running={running}
        runLine={runLine}
        runFailed={runFailed}
        pending={trigger.isPending}
        updatesPaused={viewingToday && stream.phase === "paused"}
        onRun={() => {
          baselineStartedAt.current = pipeline.data?.latest?.startedAt ?? null
          streamAtClick.current = stream.latest
          setRunSettled(false)
          const day = viewingToday
            ? current.data?.sessionDate ?? worker.data?.session_date ?? null
            : sessionDate ?? null
          trigger.mutate(day)
        }}
      />

      <section className="rounded-lg border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-medium text-foreground">Session book</h2>
        </header>
        {current.isError && viewingToday ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{message(current.error)}</p>
        ) : book.isError ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{message(book.error)}</p>
        ) : (
          <SymbolTable
            rows={sessionId ? rows : []}
            loading={Boolean(sessionId) && book.isLoading}
            empty={
              sessionId
                ? "This session has no premarket names, signals, or fills."
                : "No ORB session for this day. Premarket names, signals, and fills appear here once a session exists."
            }
          />
        )}
      </section>
    </div>
  )
}

function Stat({
  label,
  value,
  detail,
  valueClass,
}: {
  label: string
  value: string
  detail?: string
  valueClass?: string
}) {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1 font-mono text-lg text-foreground ${valueClass ?? ""}`}>{value}</p>
      {detail ? <p className="mt-1 truncate text-xs text-muted-foreground">{detail}</p> : null}
    </div>
  )
}
