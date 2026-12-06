"use client"

import { useEffect, useRef } from "react"
import { Briefcase, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatPnl, pnlClass, formatPrice } from "@/lib/format"
import type { OpenPosition, AlpacaPosition, WorkerPhase, OrbState } from "@/lib/api/schemas/live-session"
import type { LivePositionRecord } from "@/lib/stores/session-store"
import { useQueryClient } from "@tanstack/react-query"
import { orbTradesQueryKey } from "@/lib/api/hooks/use-live-session"
import type { OrbTrades } from "@/lib/api/schemas/live-session"

// ─── Position State Badge ─────────────────────────────────────────────────────

function OrbStateBadge({ state }: { state: OrbState }) {
  const stateMap: Record<OrbState, { className: string; label: string; pulse: boolean }> = {
    CANDIDATE: { className: "border border-zinc-600 text-zinc-400", label: "Candidate", pulse: false },
    SUBMITTED: {
      className: "bg-amber-500/20 text-amber-400 border border-amber-500/30",
      label: "Submitted",
      pulse: true,
    },
    FILLED: {
      className: "bg-sky-500/20 text-sky-400 border border-sky-500/30",
      label: "Filled",
      pulse: false,
    },
    PROTECTED: {
      className: "bg-green-500/20 text-green-400 border border-green-500/30",
      label: "Protected",
      pulse: false,
    },
    EXITING: {
      className: "bg-amber-500/20 text-amber-400 border border-amber-500/30",
      label: "Exiting",
      pulse: true,
    },
    CLOSED: {
      className: "border border-zinc-700 text-zinc-500",
      label: "Closed",
      pulse: false,
    },
  }

  const { className, label, pulse } = stateMap[state] ?? stateMap.FILLED
  const showDot = state === "FILLED" || state === "PROTECTED"

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[10px] font-medium ${className}`}
      aria-label={`Position state: ${label}`}
    >
      {(pulse || showDot) && (
        <span
          className="live-dot"
          style={{
            width: 5,
            height: 5,
            background: showDot ? "#22c55e" : undefined,
          }}
          aria-hidden="true"
        />
      )}
      {label}
    </span>
  )
}

// ─── Position Card ────────────────────────────────────────────────────────────

interface PositionCardProps {
  position: OpenPosition
  stateOverride?: OrbState
  onRegisterPnlRef: (symbol: string, el: HTMLSpanElement | null) => void
  initialPnl: number
}

function PositionCard({ position, stateOverride, onRegisterPnlRef, initialPnl }: PositionCardProps) {
  const displayState = stateOverride ?? position.orb_state
  const pnlRef = useRef<HTMLSpanElement>(null)

  // Register/unregister the pnl ref with the parent
  useEffect(() => {
    const el = pnlRef.current
    if (el) {
      // Initialize the textContent and className
      el.textContent = formatPnl(initialPnl)
      el.className = `${pnlClass(initialPnl)} font-mono text-[13px] font-semibold`
      onRegisterPnlRef(position.symbol, el)
    }
    return () => {
      onRegisterPnlRef(position.symbol, null)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position.symbol])

  return (
    <div
      className="border-b border-[#2a2a30] px-4"
      style={{ minHeight: "72px", paddingTop: "8px", paddingBottom: "8px" }}
    >
      {/* Row 1: Symbol + State + qty */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="text-[14px] font-semibold text-zinc-50"
            style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
          >
            {position.symbol}
          </span>
          <span className="text-[11px] text-zinc-500">{position.qty} sh</span>
        </div>
        <div className="flex items-center gap-2">
          <OrbStateBadge state={displayState} />
        </div>
      </div>

      {/* Row 2: Entry / Stop */}
      <div className="mt-1 flex items-center gap-3 text-[12px] text-zinc-500">
        <span>
          Entry{" "}
          <span
            className="font-mono text-zinc-300"
            style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
          >
            ${formatPrice(position.avg_entry)}
          </span>
        </span>
        <span className="text-zinc-700">·</span>
        <span>
          Stop{" "}
          <span
            className="font-mono text-zinc-300"
            style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
          >
            {position.stop_price != null ? `$${formatPrice(position.stop_price)}` : "—"}
          </span>
        </span>
      </div>

      {/* Row 3: Unrealized P&L (Tier 1 DOM ref) */}
      <div className="mt-1">
        <span
          ref={pnlRef}
          data-pnl={position.symbol}
          aria-live="polite"
          aria-atomic="true"
          aria-label={`Unrealized P&L for ${position.symbol}`}
          className={`font-mono text-[13px] font-semibold ${pnlClass(initialPnl)}`}
          style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
        >
          {formatPnl(initialPnl)}
        </span>
        <span className="ml-2 text-[11px] text-zinc-600">unrealized</span>
      </div>
    </div>
  )
}

// ─── Alpaca Position Card (non-ORB fallback) ──────────────────────────────────

function AlpacaPositionCard({ position }: { position: AlpacaPosition }) {
  const pnl = position.unrealized_pnl
  const pnlPct = position.unrealized_pnl_pct * 100

  return (
    <div
      className="border-b border-[#2a2a30] px-4"
      style={{ minHeight: "72px", paddingTop: "8px", paddingBottom: "8px" }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="text-[14px] font-semibold text-zinc-50"
            style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
          >
            {position.symbol}
          </span>
          <span className="text-[11px] text-zinc-500">{position.qty} sh</span>
        </div>
        <span className="inline-flex items-center rounded-sm border border-zinc-700 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">
          Alpaca
        </span>
      </div>

      <div className="mt-1 flex items-center gap-3 text-[12px] text-zinc-500">
        <span>
          Avg{" "}
          <span
            className="font-mono text-zinc-300"
            style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
          >
            ${formatPrice(position.avg_entry_price)}
          </span>
        </span>
        <span className="text-zinc-700">·</span>
        <span>
          Last{" "}
          <span
            className="font-mono text-zinc-300"
            style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
          >
            ${formatPrice(position.current_price)}
          </span>
        </span>
      </div>

      <div className="mt-1 flex items-center gap-2">
        <span
          className={`font-mono text-[13px] font-semibold ${pnlClass(pnl)}`}
          style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
        >
          {formatPnl(pnl)}
        </span>
        <span className={`text-[11px] font-mono ${pnlClass(pnl)}`}>
          ({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(2)}%)
        </span>
        <span className="text-[11px] text-zinc-600">unrealized</span>
      </div>
    </div>
  )
}

// ─── Empty States ─────────────────────────────────────────────────────────────

function PositionsEmpty({ phase }: { phase: WorkerPhase | null }) {
  const bodyText =
    phase === "pre_market" || phase === "or_collection"
      ? "Positions will appear here when breakouts are filled."
      : phase === "session_closed"
        ? "All positions closed for this session."
        : "No positions currently open."

  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Briefcase className="mb-3 h-7 w-7 text-zinc-700" aria-hidden="true" />
      <p className="text-[13px] text-zinc-500">No open positions</p>
      <p className="mt-1 text-[12px] text-zinc-600">{bodyText}</p>
    </div>
  )
}

function PositionsError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <AlertCircle className="mb-3 h-7 w-7 text-red-500/60" aria-hidden="true" />
      <p className="text-[13px] text-zinc-400">Position data unavailable</p>
      <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
        Retry
      </Button>
    </div>
  )
}

// ─── Main Positions Panel ─────────────────────────────────────────────────────

export type RegisterPnlRef = (symbol: string, el: HTMLSpanElement | null) => void

interface PositionsPanelProps {
  tradesData: OrbTrades | undefined
  isLoading: boolean
  isError: boolean
  phase: WorkerPhase | null
  positions: LivePositionRecord[]
  onRegisterPnlRef: RegisterPnlRef
  /** Alpaca positions from /api/v1/live/positions — shown when no ORB positions are open */
  alpacaPositions?: AlpacaPosition[]
}

export function PositionsPanel({
  tradesData,
  isLoading,
  isError,
  phase,
  positions,
  onRegisterPnlRef,
  alpacaPositions,
}: PositionsPanelProps) {
  const queryClient = useQueryClient()
  const openPositions = tradesData?.open_positions ?? []
  const showAlpacaFallback = !isError && !isLoading && openPositions.length === 0 && (alpacaPositions?.length ?? 0) > 0
  const displayCount = openPositions.length > 0 ? openPositions.length : (showAlpacaFallback ? alpacaPositions!.length : 0)

  const handleRetry = () => {
    queryClient.invalidateQueries({ queryKey: orbTradesQueryKey })
  }

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      style={{ borderRight: "1px solid #2a2a30" }}
    >
      {/* Panel header */}
      <div className="flex items-center justify-between px-4 py-2">
        <span className="text-[11px] font-medium text-zinc-500">
          {showAlpacaFallback ? "Alpaca Positions" : "Open Positions"}
        </span>
        {displayCount > 0 && (
          <span className="text-[11px] font-medium text-zinc-500">{displayCount}</span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto" aria-busy={isLoading}>
        {isError && <PositionsError onRetry={handleRetry} />}

        {!isError && !isLoading && openPositions.length === 0 && !showAlpacaFallback && (
          <PositionsEmpty phase={phase} />
        )}

        {showAlpacaFallback && alpacaPositions!.map((position) => (
          <AlpacaPositionCard key={position.symbol} position={position} />
        ))}

        {!isError && openPositions.map((position) => {
          const zustandRecord = positions.find((p) => p.symbol === position.symbol)
          return (
            <PositionCard
              key={position.symbol}
              position={position}
              stateOverride={zustandRecord?.state}
              onRegisterPnlRef={onRegisterPnlRef}
              initialPnl={0}
            />
          )
        })}
      </div>
    </div>
  )
}
