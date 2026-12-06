"use client"

import { useState, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { Calendar, AlertCircle, AlertTriangle } from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip"
import { formatPct, formatRvol, formatCountdown, formatMarketTime } from "@/lib/format"
import type { OrbCandidates, OrbCandidate, IntelSignalsPayload, WorkerPhase, OrbState } from "@/lib/api/schemas/live-session"
import { useQueryClient } from "@tanstack/react-query"
import { orbCandidatesQueryKey } from "@/lib/api/hooks/use-live-session"

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getTierStripeColor(tier: OrbCandidate["intel_tier"]): string {
  if (tier === "approved") return "#22c55e"
  if (tier === "doubtful") return "#ef4444"
  return "#2a2a30"
}

function getTierTextColor(tier: OrbCandidate["intel_tier"]): string {
  if (tier === "approved") return "#22c55e"
  if (tier === "doubtful") return "#ef4444"
  return "#52525b"
}

function getTierLabel(tier: OrbCandidate["intel_tier"]): string {
  if (tier === "approved") return "Approved"
  if (tier === "doubtful") return "Doubtful"
  return "Unranked"
}

// ─── Position State Badge ─────────────────────────────────────────────────────

function PositionStateBadge({ state }: { state: OrbState | null }) {
  if (!state || state === "CANDIDATE") return <span className="text-zinc-600">—</span>

  const stateMap: Record<OrbState, { className: string; label: string; pulse: boolean }> = {
    CANDIDATE: { className: "border border-zinc-600 text-zinc-400", label: "Candidate", pulse: false },
    SUBMITTED: {
      className: "bg-amber-500/15 text-amber-400 border border-amber-500/25",
      label: "Submitted",
      pulse: true,
    },
    FILLED: {
      className: "bg-blue-500/15 text-blue-400 border border-blue-500/25",
      label: "Filled",
      pulse: false,
    },
    PROTECTED: {
      className: "bg-green-500/15 text-green-400 border border-green-500/25",
      label: "Protected",
      pulse: false,
    },
    EXITING: {
      className: "bg-amber-500/15 text-amber-400 border border-amber-500/25",
      label: "Exiting",
      pulse: true,
    },
    CLOSED: {
      className: "border border-zinc-700/50 text-zinc-500",
      label: "Closed",
      pulse: false,
    },
  }

  const { className, label, pulse } = stateMap[state]

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[10px] font-medium ${className}`}
      aria-label={`Position state: ${label}`}
    >
      {pulse && <span className="live-dot" style={{ width: 4, height: 4 }} aria-hidden="true" />}
      {label}
    </span>
  )
}

// ─── Candidate Detail Panel (Dialog) ─────────────────────────────────────────

interface CandidateDetailPanelProps {
  candidate: OrbCandidate | null
  signals: IntelSignalsPayload["signals"]
  open: boolean
  onClose: () => void
}

function CandidateDetailPanel({
  candidate,
  signals,
  open,
  onClose,
}: CandidateDetailPanelProps) {
  const router = useRouter()

  if (!candidate) return null

  const candidateSignals = signals.filter((s: IntelSignalsPayload["signals"][number]) => s.symbol === candidate.symbol)
  const tierColor = getTierTextColor(candidate.intel_tier)

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onClose() }}>
      <DialogContent
        className="max-w-sm sm:max-w-[480px]"
        aria-label={`Candidate details: ${candidate.symbol}`}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span
              className="font-mono text-2xl font-semibold text-zinc-50"
              style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
            >
              {candidate.symbol}
            </span>
            <span
              className="text-sm font-normal"
              style={{ color: tierColor }}
            >
              {getTierLabel(candidate.intel_tier)}
            </span>
          </DialogTitle>
        </DialogHeader>

        {/* OR data */}
        <div className="grid grid-cols-3 gap-3 rounded-md border border-[#2a2a30] p-3">
          <div>
            <p className="text-[10px] text-zinc-500">OR High</p>
            <p className="font-mono text-sm font-medium text-zinc-200">
              {candidate.or_high != null ? `$${candidate.or_high.toFixed(2)}` : "—"}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-zinc-500">OR Low</p>
            <p className="font-mono text-sm font-medium text-zinc-200">
              {candidate.or_low != null ? `$${candidate.or_low.toFixed(2)}` : "—"}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-zinc-500">OR Width</p>
            <p className="font-mono text-sm font-medium text-zinc-200">
              {candidate.or_high != null && candidate.or_low != null && candidate.or_low > 0
                ? formatPct(((candidate.or_high - candidate.or_low) / candidate.or_low) * 100)
                : "—"}
            </p>
          </div>
        </div>

        {/* RVOL */}
        <div className="flex items-center gap-4 rounded-md border border-[#2a2a30] p-3">
          <div>
            <p className="text-[10px] text-zinc-500">RVOL</p>
            <p className="font-mono text-sm font-medium text-zinc-200">
              {candidate.rvol != null ? formatRvol(candidate.rvol) : "—"}
            </p>
          </div>
          {candidate.orb_state && (
            <div className="ml-auto">
              <PositionStateBadge state={candidate.orb_state} />
            </div>
          )}
        </div>

        {/* Signals for this candidate */}
        {candidateSignals.length > 0 && (
          <div>
            <p className="mb-2 text-[10px] font-medium text-zinc-500">Signals</p>
            <div className="space-y-1.5">
              {candidateSignals.map((s) => {
                const sigApproved = s.decision === "ENTRY_SUBMITTED"
                return (
                <div
                  key={s.id}
                  className="flex items-center gap-2 rounded border border-[#2a2a30] p-2 text-[12px]"
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: sigApproved ? "#22c55e" : "#ef4444" }}
                    aria-hidden="true"
                  />
                  <span className="text-zinc-400">
                    {sigApproved ? "Approved" : `Rejected: ${s.rejection_reason ?? "unknown"}`}
                  </span>
                  {s.trigger_price != null && (
                    <span className="ml-auto font-mono text-zinc-300">
                      ${s.trigger_price.toFixed(2)}
                    </span>
                  )}
                </div>
              )})}
            </div>
          </div>
        )}

        {/* Ask about this candidate */}
        <div className="flex justify-end pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onClose()
              router.push(`/chat?context=candidate&symbol=${candidate.symbol}`)
            }}
          >
            Ask about this candidate
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// ─── Skeleton Loading ─────────────────────────────────────────────────────────

function CandidateSkeleton() {
  return (
    <div className="space-y-0">
      {Array.from({ length: 20 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-2 border-b border-[#2a2a30]"
          style={{ height: "36px" }}
        >
          <Skeleton className="h-9 w-0.5 rounded-none" style={{ background: "#2a2a30" }} />
          <Skeleton className="h-4 w-12 rounded" style={{ background: "rgba(113,113,122,0.3)" }} />
          <Skeleton className="h-4 w-10 rounded" style={{ background: "rgba(113,113,122,0.3)" }} />
          <Skeleton className="h-4 w-14 rounded" style={{ background: "rgba(113,113,122,0.3)" }} />
          <Skeleton className="h-5 w-16 rounded-full" style={{ background: "rgba(113,113,122,0.3)" }} />
        </div>
      ))}
    </div>
  )
}

// ─── Empty States ─────────────────────────────────────────────────────────────

function CandidatesPreMarketEmpty() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <Calendar className="mb-3 h-8 w-8 text-zinc-700" aria-hidden="true" />
      <p className="text-[13px] text-zinc-500">OR collection begins at 9:30 ET</p>
      <p className="mt-1.5 max-w-xs text-[12px] text-zinc-600">
        The 20 candidates will appear once the opening range window opens. Pre-market data loads automatically.
      </p>
    </div>
  )
}

function CandidatesErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <AlertCircle className="mb-3 h-8 w-8 text-red-500/60" aria-hidden="true" />
      <p className="text-[13px] text-zinc-400">Candidate data unavailable</p>
      <p className="mt-1.5 text-[12px] text-zinc-600">The session worker is not responding.</p>
      <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
        Retry
      </Button>
    </div>
  )
}

function CandidatesUnexpectedEmpty() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <AlertTriangle className="mb-3 h-8 w-8 text-amber-500/60" aria-hidden="true" />
      <p className="text-[13px] text-zinc-400">No candidates found</p>
      <p className="mt-1.5 max-w-xs text-[12px] text-zinc-600">
        This may indicate a worker configuration issue. Check the Activity Feed for errors.
      </p>
    </div>
  )
}

// ─── OR Collection Note ───────────────────────────────────────────────────────

function OrCollectionNote({ nextPhaseAt }: { nextPhaseAt: string | null }) {
  const countdown = nextPhaseAt ? formatCountdown(nextPhaseAt) : null
  return (
    <div className="border-b border-[#2a2a30] px-3 py-1.5 text-[11px] text-zinc-500">
      Candidates not yet frozen · freezes at 9:35 ET
      {countdown && (
        <span
          className="ml-1 font-mono"
          style={{ color: "#818cf8" }}
        >
          · {countdown} remaining
        </span>
      )}
    </div>
  )
}

// ─── Main Candidate Panel ─────────────────────────────────────────────────────

interface CandidatePanelProps {
  candidatesData: OrbCandidates | undefined
  isLoading: boolean
  isError: boolean
  phase: WorkerPhase | null
  nextPhaseAt: string | null
  signals: IntelSignalsPayload["signals"]
}

export function CandidatePanel({
  candidatesData,
  isLoading,
  isError,
  phase,
  nextPhaseAt,
  signals,
}: CandidatePanelProps) {
  const queryClient = useQueryClient()
  const [selectedCandidate, setSelectedCandidate] = useState<OrbCandidate | null>(null)

  const handleRetry = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: orbCandidatesQueryKey })
  }, [queryClient])

  const candidates = candidatesData?.candidates ?? []
  const count = candidatesData?.count ?? candidates.length

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      style={{ borderRight: "1px solid #2a2a30" }}
    >
      {/* Panel header */}
      <div className="flex items-center justify-between px-3 py-2">
        <span className="text-[11px] font-medium text-zinc-500">Candidates</span>
        {count > 0 && (
          <span className="text-[11px] font-medium text-zinc-500">{count}</span>
        )}
      </div>

      {/* OR collection note */}
      {phase === "or_collection" && <OrCollectionNote nextPhaseAt={nextPhaseAt} />}

      {/* Column sub-header */}
      <div
        className="flex items-center px-3 text-[10px] font-medium text-zinc-600"
        style={{ height: "28px", background: "#111115", borderBottom: "1px solid #2a2a30" }}
      >
        <div style={{ width: "2px" }} />
        <div className="ml-2 flex-1">Symbol</div>
        <div style={{ width: "60px" }}>OR width</div>
        <div style={{ width: "52px" }}>RVOL</div>
        <div style={{ width: "80px" }}>Tier</div>
        <div style={{ width: "80px" }}>State</div>
      </div>

      {/* Content area */}
      <div className="flex-1 overflow-y-auto">
        {/* Error state */}
        {isError && <CandidatesErrorState onRetry={handleRetry} />}

        {/* Pre-market empty */}
        {!isError && !isLoading && phase === "pre_market" && candidates.length === 0 && (
          <CandidatesPreMarketEmpty />
        )}

        {/* Loading skeleton */}
        {!isError && isLoading && <CandidateSkeleton />}

        {/* Unexpected empty in monitoring */}
        {!isError && !isLoading && phase === "monitoring" && candidates.length === 0 && (
          <CandidatesUnexpectedEmpty />
        )}

        {/* Candidate rows */}
        {!isError && !isLoading && candidates.length > 0 && (
          <TooltipProvider>
            <div role="table" aria-label="Candidate watchlist">
              {candidates.map((candidate) => {
                const stripeColor = getTierStripeColor(candidate.intel_tier)
                const tierColor = getTierTextColor(candidate.intel_tier)
                const tierLabel = getTierLabel(candidate.intel_tier)
                const rowBg = candidate.breakout_occurred
                  ? "rgba(129, 140, 248, 0.04)"
                  : "transparent"

                return (
                  <div
                    key={candidate.symbol}
                    role="row"
                    tabIndex={0}
                    onClick={() => setSelectedCandidate(candidate)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") setSelectedCandidate(candidate)
                    }}
                    className="flex cursor-pointer items-center border-b border-[#2a2a30] px-3 focus:outline-none focus-visible:bg-[#1f1f24]"
                    style={{
                      height: "36px",
                      background: rowBg,
                    }}
                    onMouseEnter={(e) => {
                      ;(e.currentTarget as HTMLDivElement).style.background = "#1f1f24"
                    }}
                    onMouseLeave={(e) => {
                      ;(e.currentTarget as HTMLDivElement).style.background = rowBg
                    }}
                  >
                    {/* Intel tier stripe */}
                    <div
                      style={{ width: "2px", height: "100%", background: stripeColor, alignSelf: "stretch" }}
                      aria-label={`Intelligence tier: ${tierLabel}`}
                    />

                    {/* Symbol */}
                    <div
                      className="ml-2 flex-1 text-[13px] font-semibold text-zinc-50"
                      style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
                    >
                      {candidate.symbol}
                    </div>

                    {/* OR Width — computed from or_high and or_low */}
                    <div
                      className="text-[12px] text-zinc-400"
                      style={{ width: "60px", fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
                    >
                      {candidate.or_high != null && candidate.or_low != null && candidate.or_low > 0 ? (
                        formatPct(((candidate.or_high - candidate.or_low) / candidate.or_low) * 100)
                      ) : phase === "or_collection" ? (
                        <span className="inline-block h-4 w-10 animate-pulse rounded bg-zinc-700/50" />
                      ) : (
                        "—"
                      )}
                    </div>

                    {/* RVOL */}
                    <Tooltip>
                      <TooltipTrigger
                        className="text-[12px] text-zinc-400"
                        style={{ width: "52px", fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace", background: "none", border: "none", padding: 0, cursor: "default" }}
                      >
                        {candidate.rvol != null ? (
                          `${candidate.rvol.toFixed(1)}×`
                        ) : phase === "or_collection" ? (
                          <span className="inline-block h-4 w-14 animate-pulse rounded bg-zinc-700/50" />
                        ) : (
                          "—"
                        )}
                      </TooltipTrigger>
                      {candidate.rvol != null && (
                        <TooltipContent>
                          Relative Volume: {formatRvol(candidate.rvol)}
                        </TooltipContent>
                      )}
                    </Tooltip>

                    {/* Intel tier text (secondary to stripe) */}
                    <div
                      style={{ width: "80px", color: tierColor }}
                      className="text-[10px] font-medium"
                      aria-label={`Intelligence tier: ${tierLabel}`}
                    >
                      {tierLabel}
                    </div>

                    {/* Position state */}
                    <div style={{ width: "80px" }}>
                      <PositionStateBadge state={candidate.orb_state} />
                    </div>
                  </div>
                )
              })}
            </div>
          </TooltipProvider>
        )}
      </div>

      {/* Candidate detail dialog */}
      <CandidateDetailPanel
        candidate={selectedCandidate}
        signals={signals}
        open={selectedCandidate !== null}
        onClose={() => setSelectedCandidate(null)}
      />
    </div>
  )
}
