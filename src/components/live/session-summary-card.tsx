"use client"

import { AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatPnl, pnlClass, formatPercent } from "@/lib/format"
import type { OrbSession } from "@/lib/api/schemas/live-session"
import type { WorkerPhase } from "@/lib/api/schemas/live-session"
import { useQueryClient } from "@tanstack/react-query"
import { orbSessionQueryKey } from "@/lib/api/hooks/use-live-session"

interface SessionSummaryCardProps {
  sessionData: OrbSession | null | undefined
  isLoading: boolean
  isError: boolean
  phase: WorkerPhase | null
}

export function SessionSummaryCard({
  sessionData,
  isLoading,
  isError,
  phase,
}: SessionSummaryCardProps) {
  const queryClient = useQueryClient()

  const handleRetry = () => {
    queryClient.invalidateQueries({ queryKey: orbSessionQueryKey })
  }

  const isEarly = phase === "pre_market" || phase === "or_collection"

  return (
    <div
      className="rounded-md border border-[#2a2a30] p-4"
      style={{ background: "var(--card)" }}
    >
      <div className="mb-3 text-[11px] font-medium text-zinc-500">Session Summary</div>

      {isError && (
        <div className="flex flex-col items-center py-4 text-center">
          <AlertCircle className="mb-2 h-6 w-6 text-red-500/60" aria-hidden="true" />
          <p className="text-[13px] text-zinc-400">Summary unavailable</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={handleRetry}>
            Retry
          </Button>
        </div>
      )}

      {!isError && isEarly && (
        <p className="text-[12px] text-zinc-600">
          Session summary will be available after the first trade closes.
        </p>
      )}

      {!isError && !isEarly && sessionData && (
        <div className="space-y-3">
          {/* Gross P&L */}
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-500">Gross P&L</span>
            <span
              className={`font-mono text-[15px] font-semibold ${pnlClass(sessionData.stats.gross_pnl_usd)}`}
              style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
            >
              {formatPnl(sessionData.stats.gross_pnl_usd)}
            </span>
          </div>

          {/* Win rate — derived from stats (target_hit / filled) */}
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-500">Win rate</span>
            <span
              className="font-mono text-[13px] text-zinc-200"
              style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
            >
              {sessionData.stats.filled > 0
                ? formatPercent(sessionData.stats.target_hit / sessionData.stats.filled)
                : "—"}
            </span>
          </div>

          {/* Stats bar */}
          <div className="border-t border-[#2a2a30] pt-2">
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
              {[
                { label: "Attempted", value: sessionData.stats.attempted, color: undefined },
                { label: "Filled", value: sessionData.stats.filled, color: undefined },
                { label: "Stopped", value: sessionData.stats.stopped, color: undefined },
                { label: "Target", value: sessionData.stats.target_hit, color: undefined },
                {
                  label: "EOD",
                  value: sessionData.stats.eod,
                  color: sessionData.stats.eod > 0 ? "#d97706" : undefined,
                },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex items-center gap-1">
                  <span
                    className="font-mono font-semibold"
                    style={{
                      fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace",
                      color: color ?? "#d4d4d8",
                    }}
                  >
                    {value}
                  </span>
                  <span className="text-zinc-600">{label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
