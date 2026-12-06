"use client"

import { useState, useCallback, useMemo } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { AlertCircle, ArrowLeft, Calendar, WifiOff } from "lucide-react"
import { useQueryState } from "nuqs"

import {
  useSessionToday,
  useSessionHistory,
  useSessionDates,
  usePipelineStatus,
  useGeneratingStatus,
  useInvalidateSessionToday,
  useInvalidatePipelineStatus,
  sessionTodayQueryKey,
} from "@/lib/api/hooks/use-intelligence-hub"
import { useIntelStore } from "@/lib/stores/intel-store"
import { useIntelStream } from "@/lib/sse/use-live-sse"
import { cfg } from "@/lib/env"

import type {
  MarketRegime,
  CatalystAssessment,
  CatalystItem,
  CandidateRanking,
  RankingEntry,
  PortfolioContext,
  PerformanceEvaluation,
  ExperimentSpecification,
  ExperimentResult,
  GeneratingEntry,
} from "@/lib/api/schemas/intelligence-hub"

import { RegimePipelineBar } from "./regime-pipeline-bar"
import { IntelTable } from "./intel-table"
import { PortfolioContextCard } from "./portfolio-context-card"
import { PostSessionPanel } from "./post-session-panel"
import { EvidenceDrawer } from "./evidence-drawer"
import { PipelineTriggerModal } from "./pipeline-trigger-modal"

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getTodayEt(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })
}

function isAfterMarketOpen(): boolean {
  const now = new Date()
  const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }))
  return et.getHours() * 60 + et.getMinutes() >= 9 * 60 + 30
}

function isAfter931Et(): boolean {
  const now = new Date()
  const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }))
  return et.getHours() * 60 + et.getMinutes() >= 9 * 60 + 31
}

// ─── SSE Connection Pill ──────────────────────────────────────────────────────

type PillStatus = "CONNECTING" | "OPEN" | "ERROR" | "IDLE"

function SSEConnectionPill({
  status,
  lastEventAt,
  onRetry,
}: {
  status: PillStatus
  lastEventAt: string | null
  onRetry: () => void
}) {
  if (status === "OPEN" || status === "IDLE") return null

  const timeStr = lastEventAt
    ? new Date(lastEventAt).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "America/New_York",
      })
    : null

  const isError = status === "ERROR"

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className="fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-lg px-3 py-2 text-[12px]"
      style={{
        background: isError ? "rgba(239,68,68,0.15)" : "rgba(217,119,6,0.15)",
        border: `1px solid ${isError ? "rgba(239,68,68,0.3)" : "rgba(217,119,6,0.3)"}`,
        color: isError ? "#ef4444" : "#d97706",
      }}
    >
      <span className="animate-pulse h-1.5 w-1.5 rounded-full" style={{ background: "currentColor" }} />
      {status === "CONNECTING" && "Connecting to live analysis..."}
      {status === "ERROR" && (
        <>
          Live updates unavailable
          {timeStr && ` · Last update: ${timeStr}`}
          <button onClick={onRetry} className="ml-1 underline underline-offset-2 hover:opacity-80">
            Retry
          </button>
        </>
      )}
    </div>
  )
}

// ─── Historical Banner ────────────────────────────────────────────────────────

function HistoricalBanner({
  date,
  onBackToToday,
}: {
  date: string
  onBackToToday: () => void
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 border-b border-border/30 bg-amber-500/10 px-4 py-2 text-[13px] text-amber-400"
    >
      <Calendar className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Viewing historical session: <span className="font-mono font-medium">{date}</span></span>
      <button
        onClick={onBackToToday}
        className="ml-auto flex items-center gap-1 text-[12px] text-zinc-400 underline underline-offset-2 hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" aria-hidden="true" />
        Back to today
      </button>
    </div>
  )
}

// ─── Service Unavailable Banner (inline, non-blocking) ───────────────────────

function ServiceUnavailableBanner({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-center gap-3 border-b border-red-500/20 bg-red-500/8 px-4 py-2.5 text-[13px] text-red-500 dark:text-red-400"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="flex-1">Analysis service is not reachable. Make sure alt-agi is running on port 8090.</span>
      <button
        onClick={onRetry}
        className="shrink-0 rounded border border-red-500/30 px-2.5 py-1 text-[12px] hover:bg-red-500/10"
      >
        Retry
      </button>
    </div>
  )
}

// ─── Main Page Component ──────────────────────────────────────────────────────

export function IntelligenceHubPage() {
  const queryClient = useQueryClient()
  const [triggerModalOpen, setTriggerModalOpen] = useState(false)

  const [dateParam, setDateParam] = useQueryState("date")

  const {
    pageMode,
    setPageMode,
    selectedSymbol,
    drawerOpen,
    openDrawer,
    closeDrawer,
    setSelectedSymbol,
    skillOverrides,
    sseStatus: intelStreamStatus,
    sseLastEventAt: intelStreamLastEventAt,
  } = useIntelStore()

  const isHistorical = pageMode === "historical" && Boolean(dateParam)
  const selectedDate = isHistorical ? dateParam : null

  // ── TanStack Query ──────────────────────────────────────────────────────────

  const {
    data: todaySession,
    isLoading: todayLoading,
    isError: todayError,
  } = useSessionToday()

  const { data: historySession, isLoading: historyLoading } = useSessionHistory(selectedDate)

  const { data: sessionDates } = useSessionDates()

  const { data: pipelineStatus } = usePipelineStatus()

  const { data: generatingStatus } = useGeneratingStatus()

  const session = isHistorical ? historySession : todaySession
  const isLoading = isHistorical ? historyLoading : todayLoading

  // ── SSE ─────────────────────────────────────────────────────────────────────

  const invalidateSessionToday = useInvalidateSessionToday()
  const invalidatePipelineStatus = useInvalidatePipelineStatus()

  const { reconnect: reconnectIntelStream } = useIntelStream({
    strategyId: cfg.strategyId,
    enabled: !isHistorical,
    onIntelligencePublished: () => {
      invalidateSessionToday()
    },
    onPipelineError: () => {
      invalidatePipelineStatus()
    },
  })

  // ── Data extraction ─────────────────────────────────────────────────────────

  const marketRegime = useMemo(() => {
    const skill = session?.skills["market-regime"]
    if (!skill?.has_record || !skill.typed_output) return null
    return skill.typed_output as MarketRegime
  }, [session])

  const catalystAssessment = useMemo(() => {
    const skill = session?.skills["catalyst-research"]
    if (!skill?.has_record || !skill.typed_output) return null
    return skill.typed_output as CatalystAssessment
  }, [session])

  const candidateRanking = useMemo(() => {
    const skill = session?.skills["opportunity-ranking"]
    if (!skill?.has_record || !skill.typed_output) return null
    return skill.typed_output as CandidateRanking
  }, [session])

  const portfolioContext = useMemo(() => {
    const skill = session?.skills["portfolio-analysis"]
    if (!skill?.has_record || !skill.typed_output) return null
    return skill.typed_output as PortfolioContext
  }, [session])

  const performanceEval = useMemo(() => {
    const skill = session?.skills["performance-evaluation"]
    if (!skill?.has_record || !skill.typed_output) return null
    return skill.typed_output as PerformanceEvaluation
  }, [session])

  const strategyOpt = useMemo(() => {
    const skill = session?.skills["strategy-optimization"]
    if (!skill?.has_record || !skill.typed_output) return null
    const output = skill.typed_output
    return Array.isArray(output)
      ? (output as ExperimentSpecification[])
      : [output as ExperimentSpecification]
  }, [session])

  const quantResearch = useMemo(() => {
    const skill = session?.skills["quantitative-research"]
    if (!skill?.has_record || !skill.typed_output) return null
    return skill.typed_output as ExperimentResult
  }, [session])

  // ── Derived state ───────────────────────────────────────────────────────────

  const catalystBySymbol = useMemo(() => {
    const map: Record<string, CatalystItem> = {}
    for (const c of catalystAssessment?.catalysts ?? []) {
      map[c.symbol] = c
    }
    return map
  }, [catalystAssessment])

  const skillRecordedAt = useMemo(() => {
    const map: Record<string, string | undefined> = {}
    for (const [name, skill] of Object.entries(session?.skills ?? {})) {
      map[name] = skill.recorded_at
    }
    return map
  }, [session])

  const generatingEntries: GeneratingEntry[] = useMemo(
    () => todaySession?.generating ?? generatingStatus?.generating ?? [],
    [todaySession?.generating, generatingStatus?.generating]
  )

  const isRunning =
    pipelineStatus?.running ??
    todaySession?.pipeline?.running ??
    false

  const todayStr = getTodayEt()

  const hasAnySkillComplete = (session?.readiness?.skills_complete ?? 0) > 0
  const hasAllSkillsComplete =
    (session?.readiness?.skills_complete ?? 0) >= (session?.readiness?.skills_total ?? 8)

  // Skill record metadata for the evidence drawer
  const rankingSkillRecord = useMemo(() => {
    const s = session?.skills["opportunity-ranking"]
    return s ? { recorded_at: s.recorded_at, intelligence_id: s.intelligence_id } : null
  }, [session])

  const catalystSkillRecord = useMemo(() => {
    const s = session?.skills["catalyst-research"]
    return s ? { recorded_at: s.recorded_at, intelligence_id: s.intelligence_id } : null
  }, [session])

  // For the EvidenceDrawer, find the selected entry
  const selectedRankingEntry = useMemo(
    () =>
      selectedSymbol && candidateRanking
        ? (candidateRanking.rankings.find((r) => r.symbol === selectedSymbol) ?? null)
        : null,
    [selectedSymbol, candidateRanking]
  )

  const selectedCatalyst = selectedSymbol ? (catalystBySymbol[selectedSymbol] ?? null) : null

  // ── Handlers ────────────────────────────────────────────────────────────────

  const handleDateSelect = useCallback(
    (date: string) => {
      if (!date || date === todayStr) {
        setPageMode("today")
        setDateParam(null)
      } else {
        setPageMode("historical", date)
        setDateParam(date)
      }
    },
    [todayStr, setPageMode, setDateParam]
  )

  const handleBackToToday = useCallback(() => {
    setPageMode("today")
    setDateParam(null)
  }, [setPageMode, setDateParam])

  const handleRowClick = useCallback(
    (symbol: string, _entry: RankingEntry) => {
      setSelectedSymbol(symbol)
      openDrawer()
    },
    [setSelectedSymbol, openDrawer]
  )

  // ── Render ──────────────────────────────────────────────────────────────────

  const serviceUnavailable = Boolean(todayError && !isHistorical)

  const hasBottomContent =
    portfolioContext !== null ||
    session?.candidates?.available ||
    performanceEval !== null ||
    strategyOpt !== null ||
    quantResearch !== null

  return (
    <div className="relative min-h-screen">
      {/* ── Service unavailable banner ────────────────────────────────────────── */}
      {serviceUnavailable && (
        <ServiceUnavailableBanner
          onRetry={() =>
            queryClient.invalidateQueries({
              queryKey: sessionTodayQueryKey(cfg.strategyId, cfg.environment),
            })
          }
        />
      )}

      {/* ── Historical banner ─────────────────────────────────────────────────── */}
      {isHistorical && selectedDate && (
        <HistoricalBanner date={selectedDate} onBackToToday={handleBackToToday} />
      )}

      {/* ── Page header ───────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3 border-b border-border/30 px-4 py-2.5">
        <h1 className="text-[14px] font-semibold text-foreground">
          Intelligence
        </h1>

        <select
          aria-label="Select session date"
          value={selectedDate ?? ""}
          onChange={(e) => handleDateSelect(e.target.value)}
          className="rounded border border-border/30 bg-card px-2 py-1 text-[12px] text-foreground"
        >
          <option value="">Today — {todayStr}</option>
          {sessionDates?.dates
            .filter((d) => d !== todayStr)
            .map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
        </select>

        {isHistorical && (
          <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-500">
            Historical — live updates paused
          </span>
        )}

        {!isHistorical && isRunning && (
          <span className="ml-auto flex items-center gap-1.5 text-[11px] font-medium text-indigo-400">
            <span
              className="h-1.5 w-1.5 rounded-full bg-indigo-400"
              style={{ animation: "live-pulse 1.5s ease-in-out infinite" }}
              aria-hidden="true"
            />
            Analyzing...
          </span>
        )}
      </div>

      {/* ── Sticky analysis bar ───────────────────────────────────────────────── */}
      <div
        className="sticky z-10 w-full"
        style={{ top: 48, background: "rgba(var(--background)/0.97)", backdropFilter: "blur(4px)" }}
      >
        <RegimePipelineBar
          regime={marketRegime}
          isLoading={isLoading}
          readiness={session?.readiness ?? null}
          isRunning={isRunning}
          skillRecordedAt={skillRecordedAt}
          generating={generatingEntries}
          skillOverrides={skillOverrides}
          onRunPipeline={() => setTriggerModalOpen(true)}
          isHistorical={isHistorical}
        />

        {/* Warn when analyses ran but not all completed */}
        {hasAnySkillComplete && !hasAllSkillsComplete && isAfter931Et() && (
          <div
            role="status"
            aria-live="polite"
            className="border-t border-amber-500/20 bg-amber-500/8 px-4 py-1.5 text-[11px] text-amber-400"
          >
            {(session?.readiness?.skills_total ?? 8) - (session?.readiness?.skills_complete ?? 0)}{" "}
            analyses did not complete before open.
          </div>
        )}
      </div>

      {/* ── Scrollable content ────────────────────────────────────────────────── */}
      <div className="px-4 py-4 space-y-4">
        {/* Analysis error from last run */}
        {!isHistorical && todaySession?.pipeline?.last_error && (
          <div
            role="alert"
            className="flex items-center gap-3 rounded border border-red-500/30 bg-red-500/8 px-4 py-2.5 text-[12px] text-red-400"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Analysis could not complete:{" "}
              <span className="font-mono">{todaySession.pipeline.last_error}</span>
            </span>
          </div>
        )}

        {/* Opportunity Rankings table */}
        <section
          aria-label="Today's opportunity rankings"
          className="rounded-lg border border-border/20 bg-card overflow-hidden"
        >
          <div className="border-b border-border/20 px-4 py-2.5 flex items-center justify-between">
            <h2 className="text-[12px] font-medium uppercase tracking-wider text-zinc-500">
              Today&apos;s Opportunity Rankings
            </h2>
            {candidateRanking?.completeness && (
              <span className={`text-[11px] ${
                candidateRanking.completeness === "COMPLETE" ? "text-green-400" :
                candidateRanking.completeness === "PARTIAL"  ? "text-amber-400" : "text-red-400"
              }`}>
                {candidateRanking.completeness === "COMPLETE" ? "Complete" :
                 candidateRanking.completeness === "PARTIAL"  ? "Partial data" : "Insufficient data"}
              </span>
            )}
          </div>
          <IntelTable
            rankings={candidateRanking?.rankings ?? null}
            catalystBySymbol={catalystBySymbol}
            isLoading={isLoading}
            onRowClick={handleRowClick}
            rankingCompleteness={candidateRanking?.completeness ?? null}
            onRunAnalysis={!isHistorical ? () => setTriggerModalOpen(true) : undefined}
          />
        </section>

        {/* Portfolio context + post-session analysis */}
        {hasBottomContent && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            {(portfolioContext !== null || session?.candidates?.available) && (
              <div className="lg:col-span-2">
                <PortfolioContextCard
                  portfolio={portfolioContext}
                  candidates={session?.candidates ?? null}
                  isLoading={isLoading}
                />
              </div>
            )}
            {(performanceEval !== null || strategyOpt !== null || quantResearch !== null) && (
              <div
                className={
                  portfolioContext !== null || session?.candidates?.available
                    ? "lg:col-span-3"
                    : "lg:col-span-5"
                }
              >
                <div className="rounded-lg border border-border/20 bg-card p-4">
                  <PostSessionPanel
                    performance={performanceEval}
                    strategyOptimization={strategyOpt}
                    quantResearch={quantResearch}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Evidence Drawer ───────────────────────────────────────────────────── */}
      <EvidenceDrawer
        symbol={selectedSymbol}
        rankingEntry={selectedRankingEntry}
        catalyst={selectedCatalyst}
        rankingSkillRecord={rankingSkillRecord}
        catalystSkillRecord={catalystSkillRecord}
        isOpen={drawerOpen}
        onClose={closeDrawer}
      />

      {/* ── Analysis Trigger Modal ────────────────────────────────────────────── */}
      <PipelineTriggerModal
        isOpen={triggerModalOpen}
        onClose={() => setTriggerModalOpen(false)}
        isAfterOpen={isAfterMarketOpen()}
      />

      {/* ── SSE Connection Pill — only shown when in ERROR, not during initial connect ── */}
      {!isHistorical && intelStreamStatus === "ERROR" && (
        <SSEConnectionPill
          status="ERROR"
          lastEventAt={intelStreamLastEventAt}
          onRetry={() => reconnectIntelStream()}
        />
      )}
    </div>
  )
}
