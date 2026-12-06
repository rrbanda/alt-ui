"use client"

import { useRef, useState } from "react"
import { Zap } from "lucide-react"
import { motion, AnimatePresence } from "framer-motion"
import { useVirtualizer } from "@tanstack/react-virtual"
import { useQueryState, parseAsStringEnum } from "nuqs"
import { formatMarketTime } from "@/lib/format"
import type { IntelSignalsPayload, WorkerPhase } from "@/lib/api/schemas/live-session"
import type { IntelStreamStatus } from "@/lib/stores/session-store"
import { IntelStreamChip } from "./sse-connection-banner"

type SignalFilter = "all" | "approved" | "rejected"

// ─── Signal Row ───────────────────────────────────────────────────────────────

function SignalRow({
  signal,
}: {
  signal: IntelSignalsPayload["signals"][number]
}) {
  const isApproved = signal.decision === "ENTRY_SUBMITTED"
  const dotColor = isApproved ? "#22c55e" : "#ef4444"
  const timeLabel = formatMarketTime(signal.trigger_time)

  return (
    <div className="flex items-center gap-3 border-b border-[#2a2a30] px-4" style={{ height: "32px" }}>
      {/* Timestamp */}
      <span
        className="shrink-0 text-[11px]"
        style={{
          fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace",
          color: "#52525b",
        }}
      >
        {timeLabel}
      </span>

      {/* Approval dot */}
      <span
        className="h-[5px] w-[5px] shrink-0 rounded-full"
        style={{ background: dotColor }}
        aria-hidden="true"
      />

      {/* Symbol */}
      <span
        className="shrink-0 text-[12px] font-semibold text-zinc-50"
        style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
      >
        {signal.symbol}
      </span>

      {/* Event text */}
      <span className="flex-1 truncate text-[12px] text-zinc-400" style={{ fontFamily: "Inter, sans-serif" }}>
        {isApproved
          ? `Breakout signal approved`
          : `Rejected${signal.rejection_reason ? ` · ${signal.rejection_reason}` : ""}`}
      </span>

      {/* Trigger price */}
      {signal.trigger_price != null && (
        <span
          className="shrink-0 text-[12px] text-zinc-200"
          style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
        >
          ${signal.trigger_price.toFixed(2)}
        </span>
      )}
    </div>
  )
}

// ─── Empty States ─────────────────────────────────────────────────────────────

function SignalFeedEmpty({ phase }: { phase: WorkerPhase | null }) {
  const body =
    phase === "pre_market" || !phase
      ? "Market opens at 9:30 ET. Breakout signals will appear here during the session."
      : "Breakout signals will appear here when candidates trigger."
  const heading =
    phase === "pre_market" || !phase ? "No signals yet" : "No signals generated yet"

  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <Zap className="mb-3 h-7 w-7 text-zinc-700" aria-hidden="true" />
      <p className="text-[13px] text-zinc-500">{heading}</p>
      <p className="mt-1 max-w-xs text-[12px] text-zinc-600">{body}</p>
    </div>
  )
}

function SignalFeedErrorChip({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex items-center gap-2 border-b border-[#2a2a30] px-4 py-2 text-[12px] text-red-400">
      Signal data unavailable ·{" "}
      <button type="button" onClick={onRetry} className="underline hover:no-underline">
        Retry
      </button>
    </div>
  )
}

// ─── Signal Feed Panel ────────────────────────────────────────────────────────

interface SignalFeedPanelProps {
  signalsData: IntelSignalsPayload | undefined
  isLoading: boolean
  isError: boolean
  phase: WorkerPhase | null
  intelStreamStatus: IntelStreamStatus
  onRetry: () => void
}

const FEED_HEIGHT = 240 // px for expanded feed list

export function SignalFeedPanel({
  signalsData,
  isLoading,
  isError,
  phase,
  intelStreamStatus,
  onRetry,
}: SignalFeedPanelProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const parentRef = useRef<HTMLDivElement>(null)

  const [signalFilter, setSignalFilter] = useQueryState(
    "signal_filter",
    parseAsStringEnum<SignalFilter>(["all", "approved", "rejected"]).withDefault("all")
  )

  const allSignals = signalsData?.signals ?? []
  const filteredSignals = allSignals.filter((s: IntelSignalsPayload["signals"][number]) => {
    const isApproved = s.decision === "ENTRY_SUBMITTED"
    if (signalFilter === "approved") return isApproved
    if (signalFilter === "rejected") return !isApproved
    return true
  })

  const rowVirtualizer = useVirtualizer({
    count: filteredSignals.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 32,
    overscan: 5,
    enabled: isExpanded,
  })

  const toggleExpanded = () => setIsExpanded((v) => !v)

  return (
    <div
      className="w-full border-t border-[#2a2a30]"
      style={{ background: "var(--background)" }}
    >
      {/* Header — full-width click target */}
      <button
        type="button"
        onClick={toggleExpanded}
        className="flex w-full items-center gap-3 px-4 py-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#818cf8]"
        aria-expanded={isExpanded}
        aria-controls="signal-feed-content"
      >
        <span className="flex-1 text-[12px] font-medium text-zinc-400">
          Signal feed {isExpanded ? "▴" : "▾"}
        </span>
        <span className="text-[11px] text-zinc-600">{allSignals.length} signals</span>
        {/* Intel stream status chip (non-urgent) */}
        <IntelStreamChip status={intelStreamStatus} />
      </button>

      {/* Filter tabs — only visible when expanded */}
      {isExpanded && (
        <div className="flex gap-1 border-b border-[#2a2a30] px-4 pb-1.5">
          {(["all", "approved", "rejected"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setSignalFilter(f)}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                signalFilter === f
                  ? "bg-[#818cf8]/15 text-[#818cf8]"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      )}

      {/* Collapsible content */}
      <AnimatePresence initial={false} mode="sync">
        {isExpanded && (
          <motion.div
            id="signal-feed-content"
            key="signal-feed"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: FEED_HEIGHT, opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            style={{ overflow: "hidden" }}
          >
            {/* Error chip */}
            {isError && <SignalFeedErrorChip onRetry={onRetry} />}

            {/* Empty state */}
            {!isError && filteredSignals.length === 0 && (
              <SignalFeedEmpty phase={phase} />
            )}

            {/* Virtualized signal list */}
            {!isError && filteredSignals.length > 0 && (
              <div
                ref={parentRef}
                style={{ height: FEED_HEIGHT, overflowY: "auto" }}
              >
                <div
                  style={{
                    height: `${rowVirtualizer.getTotalSize()}px`,
                    width: "100%",
                    position: "relative",
                  }}
                >
                  {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                    const signal = filteredSignals[virtualRow.index]
                    return (
                      <div
                        key={virtualRow.key}
                        style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "100%",
                          height: `${virtualRow.size}px`,
                          transform: `translateY(${virtualRow.start}px)`,
                        }}
                      >
                        <SignalRow signal={signal} />
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
