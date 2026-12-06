"use client"

import { useMemo } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { AlertTriangle, TrendingUp, TrendingDown, Minus } from "lucide-react"
import type { RankingEntry, CatalystItem } from "@/lib/api/schemas/intelligence-hub"

// ─── Feature label map (domain language only) ─────────────────────────────────

const FEATURE_LABELS: Record<string, string> = {
  rvol:            "Rel. Vol",
  catalyst_boost:  "Catalyst",
  atr_inverted:    "ATR Range",
  or_volume:       "Open Vol",
}

function topDriver(c: Record<string, number>): { label: string; value: number } | null {
  const entries = Object.entries(c)
  if (!entries.length) return null
  const [key, value] = entries.reduce(
    (best, cur) => Math.abs(cur[1]) > Math.abs(best[1]) ? cur : best
  )
  return { label: FEATURE_LABELS[key] ?? key, value }
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n) + "…" : s
}

// ─── Catalyst badge ───────────────────────────────────────────────────────────

type CStatus = "CONFIRMED" | "UNVERIFIED" | "CONFLICTING" | "NONE_FOUND" | "UNKNOWN"

const CATALYST_CFG: Record<CStatus, { label: string; dot: string; text: string; bg: string; border: string }> = {
  CONFIRMED:  { label: "Confirmed",   dot: "bg-green-500",  text: "text-green-400",  bg: "bg-green-500/10",  border: "border-green-500/20" },
  CONFLICTING:{ label: "Conflict",    dot: "bg-amber-500",  text: "text-amber-400",  bg: "bg-amber-500/10",  border: "border-amber-500/25" },
  UNVERIFIED: { label: "Unverified",  dot: "bg-yellow-500", text: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/25" },
  NONE_FOUND: { label: "None found",  dot: "bg-zinc-600",   text: "text-zinc-500",   bg: "bg-zinc-800/60",   border: "border-zinc-700/50"  },
  UNKNOWN:    { label: "Unknown",     dot: "bg-zinc-700",   text: "text-zinc-600",   bg: "bg-zinc-800/40",   border: "border-zinc-700/40"  },
}

function CatalystSignal({ catalyst }: { catalyst: CatalystItem | undefined }) {
  if (!catalyst) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded border border-zinc-700/40 bg-zinc-800/40 px-2 py-0.5 text-[11px] text-zinc-600">
        <span className="h-1.5 w-1.5 rounded-full bg-zinc-700" />
        No data
      </span>
    )
  }
  const cfg = CATALYST_CFG[catalyst.status as CStatus] ?? CATALYST_CFG.UNKNOWN
  return (
    <span className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium ${cfg.text} ${cfg.bg} ${cfg.border}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {cfg.label}
    </span>
  )
}

// ─── AI Adjustment cell ───────────────────────────────────────────────────────

function AiAdjustment({ baseline, contextual }: { baseline: number; contextual: number }) {
  const delta = baseline - contextual // positive = promoted (baseline was lower rank = higher number)
  if (delta > 0) return (
    <span className="inline-flex items-center gap-0.5 font-mono text-[12px] font-semibold text-green-400">
      <TrendingUp className="h-3 w-3" aria-hidden="true" />
      {delta}
    </span>
  )
  if (delta < 0) return (
    <span className="inline-flex items-center gap-0.5 font-mono text-[12px] font-semibold text-red-400">
      <TrendingDown className="h-3 w-3" aria-hidden="true" />
      {Math.abs(delta)}
    </span>
  )
  return <span className="font-mono text-[12px] text-zinc-600">—</span>
}

// ─── Rank number ──────────────────────────────────────────────────────────────

function RankNum({ rank }: { rank: number }) {
  const color = rank === 1 ? "text-indigo-400" : rank <= 3 ? "text-zinc-200" : "text-zinc-500"
  return (
    <span className={`font-mono text-[16px] font-bold tabular-nums ${color}`} aria-label={`Rank ${rank}`}>
      {rank}
    </span>
  )
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface IntelTableProps {
  rankings: RankingEntry[] | null
  catalystBySymbol: Record<string, CatalystItem>
  isLoading: boolean
  rankingCompleteness: string | null
  onRowClick: (symbol: string, entry: RankingEntry) => void
  onRunAnalysis?: () => void
}

// ─── Main component ───────────────────────────────────────────────────────────

export function IntelTable({
  rankings,
  catalystBySymbol,
  isLoading,
  rankingCompleteness,
  onRowClick,
  onRunAnalysis,
}: IntelTableProps) {
  const sorted = useMemo(
    () => rankings ? [...rankings].sort((a, b) => a.contextual_rank - b.contextual_rank) : null,
    [rankings]
  )

  if (isLoading) {
    return (
      <div className="px-4 py-3 space-y-2" aria-label="Loading opportunity rankings" aria-busy="true">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full rounded" style={{ opacity: 1 - i * 0.1 }} />
        ))}
      </div>
    )
  }

  if (!sorted || sorted.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="mb-3 h-10 w-10 rounded-full bg-muted flex items-center justify-center">
          <Minus className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
        </div>
        <p className="text-[13px] text-muted-foreground">No rankings yet for today.</p>
        {onRunAnalysis && (
          <button
            onClick={onRunAnalysis}
            className="mt-3 rounded-md border border-border bg-muted px-4 py-1.5 text-[12px] font-medium text-foreground hover:bg-accent transition-colors"
          >
            Run Analysis
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      {/* Completeness warning */}
      {rankingCompleteness && rankingCompleteness !== "COMPLETE" && (
        <div
          role="status"
          className="flex items-center gap-2 border-b border-amber-500/15 bg-amber-500/8 px-4 py-1.5 text-[11px] text-amber-400"
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Some stocks may have incomplete analysis data — rankings are based on partial information.
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]" aria-label="Today's opportunity rankings">
          <thead>
            <tr className="border-b border-border/30 bg-card">
              <th scope="col" className="w-10 py-2 pl-4 pr-2 text-left text-[10px] font-medium uppercase tracking-wider text-zinc-500">#</th>
              <th scope="col" className="w-20 px-2 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-zinc-500">Stock</th>
              <th scope="col" className="px-2 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-zinc-500">Catalyst Signal</th>
              <th scope="col" className="w-20 px-2 py-2 text-center text-[10px] font-medium uppercase tracking-wider text-zinc-500">AI Adj.</th>
              <th scope="col" className="w-28 px-2 py-2 pr-4 text-right text-[10px] font-medium uppercase tracking-wider text-zinc-500">Key Driver</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((entry) => {
              const catalyst = catalystBySymbol[entry.symbol]
              const driver = topDriver(entry.feature_contributions)
              const isConflict = catalyst?.status === "CONFLICTING"

              return (
                <tr
                  key={entry.symbol}
                  onClick={() => onRowClick(entry.symbol, entry)}
                  className={[
                    "group cursor-pointer border-b border-border/20 transition-colors hover:bg-zinc-800/40",
                    isConflict ? "border-l-2 border-l-amber-500/50" : "border-l-2 border-l-transparent",
                  ].join(" ")}
                >
                  {/* Rank */}
                  <td className="py-3 pl-4 pr-2 align-middle">
                    <RankNum rank={entry.contextual_rank} />
                  </td>

                  {/* Symbol */}
                  <td className="px-2 py-3 align-middle">
                    <span className="mono text-[14px] font-semibold tracking-wide text-foreground group-hover:text-indigo-300 transition-colors">
                      {entry.symbol}
                    </span>
                  </td>

                  {/* Catalyst signal + summary */}
                  <td className="px-2 py-3 align-middle">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <CatalystSignal catalyst={catalyst} />
                        {catalyst?.category && (
                          <span className="text-[10px] text-zinc-600 uppercase tracking-wide">
                            {catalyst.category.replace("_", " ")}
                          </span>
                        )}
                      </div>
                      {catalyst?.factual_summary && (
                        <p className="text-[12px] text-zinc-400 leading-snug">
                          {truncate(catalyst.factual_summary, 72)}
                        </p>
                      )}
                    </div>
                  </td>

                  {/* AI adjustment */}
                  <td className="px-2 py-3 text-center align-middle">
                    <AiAdjustment baseline={entry.baseline_rank} contextual={entry.contextual_rank} />
                  </td>

                  {/* Key driver */}
                  <td className="px-2 py-3 pr-4 text-right align-middle">
                    {driver ? (
                      <span className="font-mono text-[12px] text-zinc-400">
                        {driver.label}{" "}
                        <span className={driver.value >= 0 ? "text-zinc-300" : "text-zinc-500"}>
                          {driver.value >= 0 ? "+" : ""}{driver.value.toFixed(1)}
                        </span>
                      </span>
                    ) : (
                      <span className="text-[12px] text-zinc-700">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Footer note */}
      <p className="border-t border-border/20 px-4 py-2 text-[11px] text-zinc-700">
        AI Adj. = how many spots the intelligence moved a stock from the initial screening. Click any row for the full analysis.
      </p>
    </div>
  )
}
