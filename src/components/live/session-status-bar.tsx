"use client"

/**
 * Session Status Bar — sticky 68px bar at the top of the Live Session Monitor.
 *
 * Layout (two rows):
 *   Top 24px:  Worker phase timeline (track + nodes + labels + countdown)
 *   Bottom 44px: Session P&L hero + stats chips + live indicator + gate badge
 *
 * P&L Update Tiers:
 *   session_pnl_usd   → TQ polling (15s) → DOM ref via useEffect (no React state)
 *   equity/unrealized → SSE account_update → DOM ref via StatusBarHandle (Tier 1)
 *
 * Uses forwardRef + useImperativeHandle to expose DOM update functions to parent.
 * Parent (LiveSessionPage) calls these from the SSE callback.
 */

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useSessionStore } from "@/lib/stores/session-store"
import { formatPnl, pnlClass, formatCountdown, formatCurrency } from "@/lib/format"
import type { LiveUpdateData, WorkerStatus, LiveAccount } from "@/lib/api/schemas/live-session"

/** Account portion of the SSE "update" event, dispatched by useLiveStream.onAccountUpdate. */
type AccountPayload = LiveUpdateData["account"]

// ─── Public handle type ───────────────────────────────────────────────────────

export interface StatusBarHandle {
  /** Called from useLiveStream onAccountUpdate — writes directly to DOM refs. */
  updateAccount: (data: AccountPayload) => void
}

// ─── Phase config ─────────────────────────────────────────────────────────────

const PHASES = [
  { key: "pre_market", label: "Pre-market" },
  { key: "or_collection", label: "OR collection" },
  { key: "monitoring", label: "Monitoring" },
  { key: "eod_liquidation", label: "EOD liq." },
  { key: "session_closed", label: "Closed" },
] as const

type PhaseKey = (typeof PHASES)[number]["key"]

function phaseIndex(phase: string | null): number {
  return PHASES.findIndex((p) => p.key === phase)
}

// ─── Phase node dot ───────────────────────────────────────────────────────────

function PhaseNode({
  phase,
  currentPhase,
  currentIndex,
  nodeIndex,
}: {
  phase: (typeof PHASES)[number]
  currentPhase: string | null
  currentIndex: number
  nodeIndex: number
}) {
  const isCompleted = nodeIndex < currentIndex
  const isCurrent = nodeIndex === currentIndex
  const tooltipLabel = isCompleted ? "completed" : isCurrent ? "current" : "upcoming"

  return (
    <Tooltip>
      <TooltipTrigger>
        <div
          role="listitem"
          tabIndex={0}
          aria-label={`${phase.label}: ${tooltipLabel}`}
          className="flex flex-col items-center gap-[2px]"
        >
          <div
            className="rounded-full"
            style={{
              width: 7,
              height: 7,
              background: isCompleted || isCurrent ? "#818cf8" : "#2a2a30",
              border: `1px solid ${isCompleted || isCurrent ? "#818cf8" : "#3a3a42"}`,
              animationName: isCurrent ? "live-pulse" : "none",
              animationDuration: "2s",
              animationIterationCount: "infinite",
              animationTimingFunction: "ease-in-out",
            }}
          />
          <span
            className="hidden text-[9px] font-medium leading-none sm:block"
            style={{ color: isCurrent ? "#a1a1aa" : "#52525b" }}
          >
            {phase.label}
          </span>
        </div>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {phase.label} · {tooltipLabel}
      </TooltipContent>
    </Tooltip>
  )
}

// ─── Phase timeline row ───────────────────────────────────────────────────────

function PhaseTimeline({
  phase,
  phaseStartedAt,
  nextPhaseAt,
}: {
  phase: string | null
  phaseStartedAt: string | null
  nextPhaseAt: string | null
}) {
  const [segmentFillPct, setSegmentFillPct] = useState(0)
  const currentIndex = phaseIndex(phase)

  useEffect(() => {
    if (!phaseStartedAt) {
      setSegmentFillPct(0)
      return
    }
    if (!nextPhaseAt) {
      setSegmentFillPct(phase === "session_closed" ? 100 : 0)
      return
    }

    const compute = () => {
      const start = new Date(phaseStartedAt).getTime()
      const end = new Date(nextPhaseAt).getTime()
      const now = Date.now()
      const pct = Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100))
      setSegmentFillPct(pct)
    }

    compute()
    const id = setInterval(compute, 1_000)
    return () => clearInterval(id)
  }, [phaseStartedAt, nextPhaseAt, phase])

  const totalPhases = PHASES.length - 1
  // Fill = completed segments + partial current segment
  const totalFillPct =
    currentIndex < 0
      ? 0
      : ((currentIndex + segmentFillPct / 100) / totalPhases) * 100

  return (
    <div className="relative h-6 w-full" role="list" aria-label="Worker phase timeline">
      {/* Background track */}
      <div
        className="absolute left-0 right-0 top-[9px] h-0.5 rounded-sm"
        style={{ background: "#2a2a30" }}
      >
        {/* Filled portion */}
        <div
          className="absolute inset-y-0 left-0 rounded-sm transition-[width] duration-1000 ease-linear"
          style={{
            width: `${totalFillPct}%`,
            background: "#818cf8",
          }}
        />
      </div>

      {/* Nodes */}
      <div className="absolute inset-x-0 top-[2px] flex justify-between">
        {PHASES.map((p, i) => (
          <PhaseNode
            key={p.key}
            phase={p}
            currentPhase={phase}
            currentIndex={currentIndex}
            nodeIndex={i}
          />
        ))}
      </div>
    </div>
  )
}

// ─── Countdown display ────────────────────────────────────────────────────────

function PhaseCountdown({ nextPhaseAt }: { nextPhaseAt: string | null }) {
  const [countdown, setCountdown] = useState<string | null>(null)

  useEffect(() => {
    if (!nextPhaseAt) {
      setCountdown(null)
      return
    }

    const tick = () => {
      setCountdown(formatCountdown(nextPhaseAt))
    }
    tick()
    const id = setInterval(tick, 1_000)
    return () => clearInterval(id)
  }, [nextPhaseAt])

  if (!countdown) return null

  return (
    <span
      className="font-mono text-[10px] font-medium"
      style={{ color: "#818cf8" }}
    >
      {countdown}
    </span>
  )
}

// ─── Worker phase badge ───────────────────────────────────────────────────────

function WorkerPhaseBadge({ phase }: { phase: string | null }) {
  const def = PHASES.find((p) => p.key === phase)
  const label = def?.label ?? "Unknown"

  const badgeClass: string = (() => {
    switch (phase as PhaseKey | null) {
      case "pre_market":
        return "bg-indigo-500/15 border-indigo-500/25 text-indigo-400"
      case "or_collection":
        return "bg-sky-500/15 border-sky-500/25 text-sky-400"
      case "monitoring":
        return "bg-green-500/15 border-green-500/25 text-green-400"
      case "eod_liquidation":
        return "bg-amber-500/15 border-amber-500/25 text-amber-400"
      case "session_closed":
        return "bg-zinc-800 border-zinc-700 text-zinc-400"
      default:
        return "bg-zinc-800 border-zinc-700 text-zinc-400"
    }
  })()

  const hasPulse =
    phase === "or_collection" ||
    phase === "monitoring" ||
    phase === "eod_liquidation"

  return (
    <span
      role="status"
      aria-label={`Worker phase: ${label}`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badgeClass}`}
    >
      {hasPulse && (
        <span
          style={{
            display: "inline-block",
            width: 5,
            height: 5,
            borderRadius: 9999,
            background: "currentColor",
            animationName: "live-pulse",
            animationDuration: "2s",
            animationIterationCount: "infinite",
            animationTimingFunction: "ease-in-out",
          }}
        />
      )}
      {label}
    </span>
  )
}

// ─── Gate status badge (navigation link) ─────────────────────────────────────

function GateStatusBadge({ status }: { status: "OPEN" | "FROZEN" | "CLOSED" }) {
  const router = useRouter()

  const badgeClass: string = {
    OPEN: "bg-green-500/20 border-green-500/30 text-green-400",
    FROZEN: "bg-amber-500/20 border-amber-500/30 text-amber-400",
    CLOSED: "bg-red-500/20 border-red-500/30 text-red-400",
  }[status]

  const label = `Gate ${status.charAt(0)}${status.slice(1).toLowerCase()}`

  return (
    <Tooltip>
      <TooltipTrigger>
        <button
          type="button"
          role="link"
          aria-label={`Gate status: ${status} — click to manage controls`}
          onClick={() => router.push("/controls")}
          className={`inline-flex cursor-pointer items-center rounded-full border px-2 py-0.5 text-[11px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 ${badgeClass}`}
        >
          {label}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">
        Manage gate controls on the Risk & Controls page
      </TooltipContent>
    </Tooltip>
  )
}

// ─── Session stats chips ──────────────────────────────────────────────────────

interface SessionStats {
  attempted: number
  filled: number
  stopped: number
  target_hit: number
  eod: number
}

function SessionStatsChips({ stats }: { stats: SessionStats | null }) {
  if (!stats) {
    return (
      <span className="text-[12px] text-zinc-600">
        -- attempted · -- filled · -- stopped · -- target · -- eod
      </span>
    )
  }

  const eodColor = stats.eod > 0 ? "#d97706" : "#52525b"

  return (
    <span className="flex items-center gap-0 text-[12px]">
      <StatChip value={stats.attempted} label="attempted" />
      <Sep />
      <StatChip value={stats.filled} label="filled" />
      <Sep />
      <StatChip value={stats.stopped} label="stopped" />
      <Sep />
      <StatChip value={stats.target_hit} label="target" />
      <Sep />
      <span>
        <span className="font-mono font-semibold" style={{ color: eodColor }}>
          {stats.eod}
        </span>{" "}
        <span style={{ color: eodColor }}>eod</span>
      </span>
    </span>
  )
}

function StatChip({ value, label }: { value: number; label: string }) {
  return (
    <span>
      <span className="font-mono font-semibold text-zinc-200">{value}</span>{" "}
      <span style={{ color: "#52525b" }}>{label}</span>
    </span>
  )
}

function Sep() {
  return (
    <span className="mx-1.5" style={{ color: "#3a3a42" }}>
      ·
    </span>
  )
}

// ─── Live indicator ───────────────────────────────────────────────────────────

function LiveIndicator({
  streamStatus,
}: {
  streamStatus: "CONNECTING" | "OPEN" | "STALE" | "RECONNECTING" | "ERROR" | "terminal"
}) {
  if (streamStatus === "OPEN") {
    return (
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-green-400">
        <span className="live-dot" />
        live
      </span>
    )
  }

  return null
}

// ─── Main component ───────────────────────────────────────────────────────────

interface SessionStatusBarProps {
  workerStatus: WorkerStatus | null
  accountData: LiveAccount | null
  isLoading?: boolean
}

export const SessionStatusBar = forwardRef<StatusBarHandle, SessionStatusBarProps>(
  function SessionStatusBar({ workerStatus, accountData, isLoading }, ref) {
    // DOM refs — Tier 1 (SSE-driven account updates)
    const equityRef = useRef<HTMLSpanElement>(null)
    const buyingPowerRef = useRef<HTMLSpanElement>(null)
    const unrealizedPnlRef = useRef<HTMLSpanElement>(null)

    // DOM ref — Tier 3 (TQ polling for session P&L)
    const sessionPnlRef = useRef<HTMLSpanElement>(null)

    const { liveStreamStatus } = useSessionStore()

    // Expose DOM update functions to parent via ref
    useImperativeHandle(
      ref,
      () => ({
        updateAccount: (data: AccountPayload) => {
          if (equityRef.current) {
            equityRef.current.textContent = formatCurrency(data.equity)
          }
          if (buyingPowerRef.current) {
            buyingPowerRef.current.textContent = formatCurrency(data.buying_power)
          }
          if (unrealizedPnlRef.current) {
            const val = data.day_pnl
            unrealizedPnlRef.current.textContent = formatPnl(val)
            unrealizedPnlRef.current.className = `font-mono text-[11px] tabular-nums ${pnlClass(val)}`
          }
        },
      }),
      []
    )

    // Seed equity + buying power from TQ poll data (off-market baseline; SSE overrides when live)
    useEffect(() => {
      if (!accountData) return
      if (equityRef.current) {
        equityRef.current.textContent = formatCurrency(accountData.equity)
      }
      if (buyingPowerRef.current) {
        buyingPowerRef.current.textContent = formatCurrency(accountData.buying_power)
      }
      if (unrealizedPnlRef.current) {
        const val = accountData.day_pnl
        unrealizedPnlRef.current.textContent = formatPnl(val)
        unrealizedPnlRef.current.className = `font-mono text-[11px] tabular-nums ${pnlClass(val)}`
      }
    }, [accountData])

    // Update session P&L DOM ref when TQ polling returns new data (Tier 3 → DOM ref)
    useEffect(() => {
      if (workerStatus && sessionPnlRef.current) {
        const val = workerStatus.session_pnl_usd
        sessionPnlRef.current.textContent = formatPnl(val)
        const el = sessionPnlRef.current
        el.classList.remove("pnl-positive", "pnl-negative", "pnl-zero")
        el.classList.add(pnlClass(val))
      }
    }, [workerStatus?.session_pnl_usd])

    const phase = workerStatus?.phase ?? null
    // Corrected field names per backend audit:
    //   next_event_at (not next_phase_at)
    //   gate_status does NOT come from worker-status
    //   worker_id, trading_mode do NOT exist on this endpoint
    const nextPhaseAt = workerStatus?.next_event_at ?? null
    const phaseStartedAt: string | null = null // Not provided by /api/v1/live/worker-status
    const stats = workerStatus?.session_stats ?? null
    const gateStatus: "OPEN" | "FROZEN" | "CLOSED" | null = null // not from worker-status per audit
    const isFinalPhase = phase === "session_closed"

    const pnlLabel = isFinalPhase ? "Final P&L" : "Session P&L"
    const initialPnlValue = workerStatus ? formatPnl(workerStatus.session_pnl_usd) : "$0.00"
    const initialPnlClass = workerStatus
      ? pnlClass(workerStatus.session_pnl_usd)
      : "pnl-zero"

    return (
      <header
        className="sticky top-0 z-30 w-full"
        style={{ background: "#111115", height: 68 }}
      >
        {/* Row 1: Phase timeline (24px) */}
        <div className="flex items-center gap-3 px-4" style={{ height: 24 }}>
          <div className="flex-1">
            <PhaseTimeline
              phase={phase}
              phaseStartedAt={phaseStartedAt}
              nextPhaseAt={nextPhaseAt}
            />
          </div>
          <PhaseCountdown nextPhaseAt={nextPhaseAt} />
        </div>

        {/* Row 2: P&L hero + stats + indicators (44px) */}
        <div
          className="flex items-center gap-4 px-4"
          style={{ height: 44 }}
        >
          {/* Phase badge */}
          <WorkerPhaseBadge phase={phase} />

          {/* Session P&L (main hero) */}
          <div className="flex flex-col leading-none">
            <span className="text-[10px] font-medium" style={{ color: "#52525b" }}>
              {pnlLabel}
            </span>
            <span
              ref={sessionPnlRef}
              className={`font-mono text-2xl font-semibold tracking-tight tabular-nums ${initialPnlClass}`}
              aria-live="polite"
              aria-atomic="true"
              aria-label="Session P&L"
            >
              {initialPnlValue}
            </span>
          </div>

          {/* Unrealized P&L (SSE-driven) */}
          <div className="hidden flex-col leading-none lg:flex">
            <span className="text-[10px] font-medium" style={{ color: "#52525b" }}>
              Unrealized
            </span>
            <span
              ref={unrealizedPnlRef}
              className="font-mono text-[13px] tabular-nums pnl-zero"
              aria-live="polite"
              aria-atomic="true"
              aria-label="Unrealized P&L"
            >
              $0.00
            </span>
          </div>

          {/* Stats chips (center) */}
          <div className="hidden flex-1 md:flex">
            <SessionStatsChips stats={stats} />
          </div>

          {/* Right side: account figures + gate badge + live indicator */}
          <div className="ml-auto flex items-center gap-4">
            <div className="hidden flex-col items-end leading-none sm:flex">
              <span className="text-[10px] font-medium" style={{ color: "#52525b" }}>
                Equity
              </span>
              <span
                ref={equityRef}
                className="font-mono text-[13px] font-semibold tabular-nums text-zinc-200"
                aria-label="Account equity"
              >
                —
              </span>
            </div>
            <div className="hidden flex-col items-end leading-none lg:flex">
              <span className="text-[10px] font-medium" style={{ color: "#52525b" }}>
                Buying power
              </span>
              <span
                ref={buyingPowerRef}
                className="font-mono text-[13px] tabular-nums text-zinc-400"
                aria-label="Buying power"
              >
                —
              </span>
            </div>
            {gateStatus && <GateStatusBadge status={gateStatus} />}
            <LiveIndicator streamStatus={liveStreamStatus} />
          </div>
        </div>
      </header>
    )
  }
)
