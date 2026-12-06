"use client"

import { useState } from "react"
import { useTriggerPipeline } from "@/lib/api/hooks/use-intelligence-hub"
import { cfg } from "@/lib/env"

// ─── Types ────────────────────────────────────────────────────────────────────

interface PipelineTriggerModalProps {
  isOpen: boolean
  onClose: () => void
  isAfterOpen: boolean
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getTodayEt(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })
}

// ─── Component ────────────────────────────────────────────────────────────────

/**
 * 2-step pipeline trigger modal.
 *
 * Step 1: Confirm intent (shows warning if after 9:30 AM ET).
 * Step 2: Shows "Pipeline started" running state after successful POST.
 *
 * The POST /v1/pipeline/trigger call sends NO body — only an optional
 * session_date query param (the endpoint defaults to today).
 */
function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (msg.toLowerCase().includes("no candidates") || msg.toLowerCase().includes("snapshot"))
    return "No pre-market candidate data is available for today yet. Candidate snapshots are loaded automatically before market open by the trading system."
  if (msg.toLowerCase().includes("already running"))
    return "Analysis is already running. Watch progress in the bar above."
  return msg
}

export function PipelineTriggerModal({
  isOpen,
  onClose,
  isAfterOpen,
}: PipelineTriggerModalProps) {
  const [step, setStep] = useState<"confirm" | "running" | "error">("confirm")
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const { mutateAsync, isPending } = useTriggerPipeline()

  if (!isOpen) return null

  const today = getTodayEt()

  async function handleConfirm() {
    try {
      // Pass onError: () => {} to suppress TanStack Query's internal console logging —
      // we surface the error ourselves in the modal's error step.
      await mutateAsync(undefined, { onError: () => {} })
      setStep("running")
    } catch (err) {
      setErrorMsg(friendlyError(err))
      setStep("error")
    }
  }

  function handleClose() {
    setStep("confirm")
    setErrorMsg(null)
    onClose()
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-50"
        style={{ background: "rgba(0,0,0,0.6)" }}
        onClick={step === "running" ? handleClose : undefined}
        aria-hidden="true"
      />

      {/* Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={step === "confirm" ? "Run analysis?" : "Analysis started"}
        className="fixed left-1/2 top-1/2 z-50 w-full max-w-[480px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg"
        style={{ background: "var(--card)" }}
      >
        <div className="p-6">
          {step === "error" ? (
            <>
              <h2 className="text-[16px] font-semibold text-foreground">Analysis couldn't start</h2>
              <p className="mt-3 text-[13px] leading-relaxed text-zinc-400">
                {errorMsg}
              </p>
              <div className="mt-5 flex justify-end">
                <button
                  onClick={handleClose}
                  className="rounded px-4 py-1.5 text-[13px] font-medium text-white"
                  style={{ background: "var(--primary)" }}
                >
                  Close
                </button>
              </div>
            </>
          ) : step === "confirm" ? (
            <>
              <h2 className="text-[16px] font-semibold text-foreground">
                Run analysis?
              </h2>

              <div className="mt-3 space-y-2 text-[13px] text-zinc-400">
                {isAfterOpen ? (
                  <p>
                    Analysis is designed to run pre-market. Running now will use current
                    market data, which may be incomplete for ORB preparation.
                  </p>
                ) : (
                  <p>
                    This will re-analyze today&apos;s candidate universe across all analysis modules.
                    If analysis is already running, it will be queued.
                  </p>
                )}
                <p className="text-zinc-500">
                  Session: <span className="font-mono text-zinc-400">{today}</span>
                </p>
              </div>

              <div className="mt-5 flex items-center justify-end gap-3">
                <button
                  onClick={handleClose}
                  className="rounded px-3 py-1.5 text-[13px] text-zinc-400 hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirm}
                  disabled={isPending}
                  className={`rounded px-4 py-1.5 text-[13px] font-medium text-white disabled:opacity-50 ${
                    isAfterOpen
                      ? "bg-amber-600 hover:bg-amber-700"
                      : "bg-primary hover:opacity-90"
                  }`}
                >
                  {isPending
                    ? "Starting..."
                    : isAfterOpen
                      ? "Run anyway"
                      : "Run analysis →"}
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 className="text-[16px] font-semibold text-foreground">Analysis started</h2>
              <p className="mt-3 text-[13px] text-zinc-400">
                Analyzing today&apos;s session:{" "}
                <span className="font-mono text-zinc-300">{today}</span>
              </p>
              <p className="mt-1 text-[13px] text-zinc-500">
                Watch progress in the analysis bar above.
              </p>
              <div className="mt-5 flex justify-end">
                <button
                  onClick={handleClose}
                  className="rounded px-4 py-1.5 text-[13px] font-medium text-white"
                  style={{ background: "var(--primary)" }}
                >
                  Close
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
