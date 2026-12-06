"use client"

import { formatCurrency } from "@/lib/format"
import type { PortfolioContext, CandidatesSummary } from "@/lib/api/schemas/intelligence-hub"

// ─── Types ────────────────────────────────────────────────────────────────────

interface PortfolioContextCardProps {
  portfolio: PortfolioContext | null
  candidates: CandidatesSummary | null
  isLoading: boolean
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function completenessLabel(c: string | undefined): { text: string; classes: string } {
  if (c === "COMPLETE")     return { text: "Full data",        classes: "text-green-400" }
  if (c === "PARTIAL")      return { text: "Partial data",     classes: "text-amber-400" }
  if (c === "UNAVAILABLE")  return { text: "Data unavailable", classes: "text-zinc-500" }
  return                           { text: "Unknown",          classes: "text-zinc-600" }
}

function pct(v: number | null | undefined): string {
  if (v == null) return "—"
  return `${(v * 100).toFixed(1)}%`
}

function money(v: number | null | undefined): string {
  if (v == null) return "—"
  return formatCurrency(v)
}

// ─── Stat cell ────────────────────────────────────────────────────────────────

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wider text-zinc-600">{label}</p>
      <p className="font-mono text-[14px] font-semibold text-foreground leading-tight">{value}</p>
      {sub && <p className="text-[10px] text-zinc-500">{sub}</p>}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function PortfolioContextCard({
  portfolio,
  candidates,
  isLoading,
}: PortfolioContextCardProps) {
  if (isLoading) {
    return (
      <div className="rounded-lg border border-border/20 bg-card p-4">
        <div className="mb-3 h-4 w-32 animate-pulse rounded bg-zinc-800" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-1">
              <div className="h-2.5 w-16 animate-pulse rounded bg-zinc-800" />
              <div className="h-4 w-20 animate-pulse rounded bg-zinc-800" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  // If no portfolio data, show candidate snapshot summary as fallback
  if (!portfolio) {
    if (!candidates?.available) return null
    return (
      <div className="rounded-lg border border-border/20 bg-card p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-[12px] font-medium uppercase tracking-wider text-zinc-500">
            Portfolio Context
          </h2>
          <span className="text-[11px] text-zinc-600">Candidate data only</span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat
            label="Candidates"
            value={String(candidates.candidate_count ?? "—")}
          />
          {candidates.top_symbols && candidates.top_symbols.length > 0 && (
            <div className="col-span-2">
              <p className="text-[10px] uppercase tracking-wider text-zinc-600">Top picks</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {candidates.top_symbols.slice(0, 6).map((s) => (
                  <span key={s} className="mono rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] font-medium text-zinc-300">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  const { text: compText, classes: compClasses } = completenessLabel(portfolio.completeness)

  const topSectors = Object.entries(portfolio.sector_weights)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3)

  return (
    <div className="rounded-lg border border-border/20 bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[12px] font-medium uppercase tracking-wider text-zinc-500">
          Portfolio Context
        </h2>
        <span className={`text-[11px] ${compClasses}`}>{compText}</span>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <Stat
          label="Account equity"
          value={money(portfolio.account_equity)}
        />
        <Stat
          label="Strategy exposure"
          value={money(portfolio.strategy_exposure)}
          sub={pct(portfolio.strategy_exposure_pct) + " of equity"}
        />
        <Stat
          label="Cash available"
          value={money(portfolio.cash_available)}
        />
        <Stat
          label="Open positions"
          value={String(portfolio.position_count)}
          sub={portfolio.max_concentration_pct != null
            ? `Max ${pct(portfolio.max_concentration_pct)} concentration`
            : undefined}
        />
      </div>

      {topSectors.length > 0 && (
        <div className="mt-3 border-t border-border/15 pt-3">
          <p className="mb-2 text-[10px] uppercase tracking-wider text-zinc-600">Sector exposure</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {topSectors.map(([sector, weight]) => (
              <span key={sector} className="text-[11px] text-zinc-500">
                {sector}{" "}
                <span className="font-mono font-medium text-zinc-300">{pct(weight)}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {portfolio.pending_commitments != null && portfolio.pending_commitments > 0 && (
        <p className="mt-2 text-[11px] text-amber-400/80">
          {money(portfolio.pending_commitments)} in pending orders
        </p>
      )}
    </div>
  )
}
