"use client"

import { useState } from "react"

import { ApiError } from "@/lib/api/client"
import { useAccuracy, useAggregate, useRejections } from "@/lib/api/hooks/use-record"
import { reasonLabel } from "@/lib/api/record"
import { activeBook } from "@/lib/books"
import { formatPnl, pnlClass } from "@/lib/format"

const WINDOWS = [30, 90, 365] as const

function message(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return "Request failed"
}

function tierLabel(tier: string): string {
  if (tier === "approved") return "Approved"
  if (tier === "doubtful") return "Doubtful"
  if (tier === "unranked") return "Unranked"
  return tier.charAt(0).toUpperCase() + tier.slice(1)
}

function percent(value: number): string {
  return `${value.toFixed(1)}%`
}

export function RecordPage() {
  const [days, setDays] = useState<(typeof WINDOWS)[number]>(30)
  const aggregate = useAggregate(activeBook, days)
  const rejections = useRejections(activeBook, days)
  const accuracy = useAccuracy(activeBook)
  const totals = aggregate.data
  const profitFactor =
    totals == null
      ? null
      : totals.profitFactor != null
        ? totals.profitFactor.toFixed(2)
        : totals.totalTrades > 0 && totals.totalLosses === 0
          ? "No losses"
          : "—"

  return (
    <div className="flex w-full min-w-0 flex-col gap-6 p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Record</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeBook.label}. Closed trades only. Open positions stay on Session.
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lookback">
          {WINDOWS.map((window) => (
            <button
              key={window}
              type="button"
              aria-pressed={days === window}
              onClick={() => setDays(window)}
              className={
                days === window
                  ? "rounded-full bg-foreground px-3 py-1 text-sm text-background"
                  : "rounded-full border border-border px-3 py-1 text-sm text-muted-foreground hover:text-foreground"
              }
            >
              {window} days
            </button>
          ))}
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-border bg-card px-4 py-3">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Gross P&L</p>
          {aggregate.isLoading ? (
            <p className="mt-1 text-sm text-muted-foreground">Loading the record…</p>
          ) : aggregate.isError ? (
            <p className="mt-1 text-sm text-muted-foreground">{message(aggregate.error)}</p>
          ) : (
            <>
              <p className={`mt-1 font-mono text-3xl ${pnlClass(totals?.grossPnl ?? 0)}`}>
                {totals ? formatPnl(totals.grossPnl) : "—"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {totals?.limitations.length ? "Gross. Commissions are not stored." : "Gross."}
              </p>
            </>
          )}
        </div>
        <Score
          label="Win rate"
          value={totals && totals.totalTrades > 0 ? percent(totals.winRatePct) : aggregate.isLoading ? "…" : "—"}
        />
        <Score
          label="Profit factor"
          value={totals && totals.totalTrades > 0 ? profitFactor ?? "—" : aggregate.isLoading ? "…" : "—"}
        />
        <Score
          label="Closed trades"
          value={totals ? String(totals.totalTrades) : aggregate.isLoading ? "…" : "—"}
          detail={totals && totals.totalTrades > 0 ? `${totals.totalWins} wins, ${totals.totalLosses} losses` : undefined}
        />
      </section>

      <section className="rounded-lg border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-medium text-foreground">By session</h2>
        </header>
        {aggregate.isError ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{message(aggregate.error)}</p>
        ) : aggregate.isLoading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading sessions…</p>
        ) : (totals?.sessions.length ?? 0) === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">No closed trades in the past {days} days.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2 font-medium">Session</th>
                  <th className="px-4 py-2 font-medium">Trades</th>
                  <th className="px-4 py-2 font-medium">Wins</th>
                  <th className="px-4 py-2 font-medium">Losses</th>
                  <th className="px-4 py-2 font-medium">Win rate</th>
                  <th className="px-4 py-2 font-medium">Gross P&L</th>
                </tr>
              </thead>
              <tbody>
                {totals?.sessions.map((session) => (
                  <tr key={session.sessionDate} className="border-b border-border/60">
                    <td className="px-4 py-2 font-mono">{session.sessionDate}</td>
                    <td className="px-4 py-2">{session.trades}</td>
                    <td className="px-4 py-2">{session.wins}</td>
                    <td className="px-4 py-2">{session.losses}</td>
                    <td className="px-4 py-2 font-mono">{percent(session.winRate)}</td>
                    <td className={`px-4 py-2 font-mono ${pnlClass(session.grossPnl)}`}>{formatPnl(session.grossPnl)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-medium text-foreground">Signals</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {rejections.data && rejections.data.totalSignals > 0
              ? `${rejections.data.totalSignals} signals in the past ${rejections.data.days} days.`
              : "Eligible names, and the reasons the book passed."}
          </p>
        </header>
        {rejections.isError ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{message(rejections.error)}</p>
        ) : rejections.isLoading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading signals…</p>
        ) : (rejections.data?.breakdown.length ?? 0) === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">No signals in the past {days} days.</p>
        ) : (
          <ul className="flex flex-col">
            {rejections.data?.breakdown.map((row) => (
              <li key={row.reason} className="flex items-baseline justify-between gap-4 border-b border-border/60 px-4 py-2 text-sm">
                <span className="text-foreground">{reasonLabel(row.reason)}</span>
                <span className="font-mono text-muted-foreground">
                  {row.count}, {percent(row.pct)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-border bg-card">
        <header className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-medium text-foreground">Intelligence gate</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Realized P&L of closed trades, grouped by the tier the gate assigned. A tier under 20 trades is a thin read.
          </p>
        </header>
        {accuracy.isError ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">{message(accuracy.error)}</p>
        ) : accuracy.isLoading ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Loading tiers…</p>
        ) : (accuracy.data?.byTier.length ?? 0) === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">No closed trades to compare.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="px-4 py-2 font-medium">Tier</th>
                  <th className="px-4 py-2 font-medium">Trades</th>
                  <th className="px-4 py-2 font-medium">Win rate</th>
                  <th className="px-4 py-2 font-medium">Average</th>
                  <th className="px-4 py-2 font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {accuracy.data?.byTier.map((tier) => (
                  <tr key={tier.tier} className="border-b border-border/60">
                    <td className="px-4 py-2">{tierLabel(tier.tier)}</td>
                    <td className="px-4 py-2">
                      {tier.trades}
                      {tier.trades < 20 ? <span className="ml-2 text-xs text-muted-foreground">Thin</span> : null}
                    </td>
                    <td className="px-4 py-2 font-mono">{percent(tier.winRate)}</td>
                    <td className={`px-4 py-2 font-mono ${tier.avgPnl != null ? pnlClass(tier.avgPnl) : ""}`}>
                      {tier.avgPnl != null ? formatPnl(tier.avgPnl) : "—"}
                    </td>
                    <td className={`px-4 py-2 font-mono ${tier.totalPnl != null ? pnlClass(tier.totalPnl) : ""}`}>
                      {tier.totalPnl != null ? formatPnl(tier.totalPnl) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

function Score({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-lg text-foreground">{value}</p>
      {detail ? <p className="mt-1 text-xs text-muted-foreground">{detail}</p> : null}
    </div>
  )
}
