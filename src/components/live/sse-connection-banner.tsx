"use client"

/**
 * SSE Connection Banner components for Live Session Monitor.
 *
 * SSEConnectionBanner — Urgent variant for the primary live/stream.
 *   - 3px animated amber top border
 *   - 32px compact strip (not a modal/toast)
 *   - Slides in from top (translateY -28px → 0)
 *   - role="alert" aria-live="assertive" when STALE or ERROR
 *   - On reconnect: turns green for 3s then fades out
 *
 * IntelStreamChip — Non-urgent variant for the intel/session stream.
 *   - Compact inline chip near Signal Feed header
 *   - role="status" aria-live="polite"
 */

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { AlertTriangle } from "lucide-react"
import type { LiveStreamStatus, IntelStreamStatus } from "@/lib/stores/session-store"
import { formatMarketTime } from "@/lib/format"

// ─── Urgent live stream banner ────────────────────────────────────────────────

interface SSEConnectionBannerProps {
  status: LiveStreamStatus
  lastEventAt?: string | null
  onRetry?: () => void
}

type BannerVariant = "amber" | "red" | "green" | "terminal" | "none"

function resolveBannerVariant(
  status: LiveStreamStatus,
  showReconnected: boolean
): BannerVariant {
  if (showReconnected) return "green"
  switch (status) {
    case "OPEN":
      return "none"
    case "CONNECTING":
    case "STALE":
    case "RECONNECTING":
      return "amber"
    case "ERROR":
      return "red"
    case "terminal":
      return "terminal"
  }
}

function buildMessage(status: LiveStreamStatus, lastEventAt?: string | null): string {
  switch (status) {
    case "CONNECTING":
      return "Connecting to live stream..."
    case "STALE": {
      const t = lastEventAt ? `${formatMarketTime(lastEventAt)} ET` : "unknown"
      return `Live data paused · Last update: ${t} · Reconnecting...`
    }
    case "RECONNECTING":
      return "Reconnecting to live stream..."
    case "ERROR": {
      const t = lastEventAt ? `${formatMarketTime(lastEventAt)} ET` : "unknown"
      return `Live stream unavailable · Showing data as of ${t}`
    }
    default:
      return ""
  }
}

export function SSEConnectionBanner({
  status,
  lastEventAt,
  onRetry,
}: SSEConnectionBannerProps) {
  const [showReconnected, setShowReconnected] = useState(false)
  const prevStatusRef = useRef<LiveStreamStatus>("CONNECTING")

  useEffect(() => {
    const prev = prevStatusRef.current
    prevStatusRef.current = status
    // Transition to OPEN from a non-initial non-OPEN state → show "Reconnected"
    if (status === "OPEN" && prev !== "CONNECTING" && prev !== "OPEN") {
      setShowReconnected(true)
      const id = setTimeout(() => setShowReconnected(false), 3_000)
      return () => clearTimeout(id)
    }
  }, [status])

  const variant = resolveBannerVariant(status, showReconnected)

  if (variant === "none") return null

  if (variant === "terminal") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex h-8 items-center gap-2 border-b border-[#2a2a30] px-4 text-[12px] font-medium text-zinc-500"
        style={{ background: "rgba(39,39,42,0.4)" }}
      >
        Session ended
      </div>
    )
  }

  const colorMap = {
    amber: { bg: "rgba(217,119,6,0.08)", text: "#d97706", border: "#d97706" },
    red: { bg: "rgba(239,68,68,0.08)", text: "#ef4444", border: "#ef4444" },
    green: { bg: "rgba(34,197,94,0.08)", text: "#22c55e", border: "#22c55e" },
  } as const

  const { bg, text, border } = colorMap[variant]
  const isUrgent = variant === "amber" || variant === "red"
  const message =
    variant === "green"
      ? "Connected · Live data restored"
      : buildMessage(status, lastEventAt)

  return (
    <AnimatePresence>
      <motion.div
        key="live-sse-banner"
        initial={{ y: -28, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -28, opacity: 0 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        role={isUrgent ? "alert" : "status"}
        aria-live={isUrgent ? "assertive" : "polite"}
        aria-atomic="true"
        className="relative z-20 w-full"
      >
        {/* 3px animated top border */}
        <div
          className="h-[3px] w-full"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${border} 50%, transparent 100%)`,
          }}
        />
        {/* 32px strip */}
        <div
          className="flex h-8 items-center gap-2 px-4 text-[12px] font-medium"
          style={{ background: bg, color: text }}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="flex-1">{message}</span>
          {variant === "red" && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-1"
              style={{ color: text }}
            >
              Retry
            </button>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  )
}

// ─── Compact intel stream chip ────────────────────────────────────────────────

interface IntelStreamChipProps {
  status: IntelStreamStatus
}

export function IntelStreamChip({ status }: IntelStreamChipProps) {
  if (status === "OPEN" || status === "terminal") return null

  const isError = status === "ERROR"
  const bg = isError ? "rgba(239,68,68,0.12)" : "rgba(217,119,6,0.12)"
  const color = isError ? "#ef4444" : "#d97706"
  const message =
    status === "CONNECTING"
      ? "Intel stream connecting..."
      : status === "RECONNECTING"
        ? "Intel stream reconnecting..."
        : "Intel stream unavailable · Signal feed on 10s poll"

  return (
    <span
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] font-medium"
      style={{ background: bg, color }}
    >
      <span
        className="intel-dot"
        style={{
          background: color,
          animationName: isError ? "none" : "live-pulse",
        }}
      />
      {message}
    </span>
  )
}
