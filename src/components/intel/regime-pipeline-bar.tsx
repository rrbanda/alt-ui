"use client"

import { useState, useEffect, useCallback } from "react"
import {
  TrendingUp, TrendingDown, Minus, ChevronDown, ChevronUp,
  CheckCircle2, Clock, XCircle, Play, AlertTriangle,
} from "lucide-react"
import { Skeleton } from "@/components/ui/skeleton"
import { formatMarketTime } from "@/lib/format"
import type { MarketRegime, SessionReadiness, GeneratingEntry } from "@/lib/api/schemas/intelligence-hub"
import type { SkillStatus } from "@/lib/stores/intel-store"

// ─── Constants ────────────────────────────────────────────────────────────────

const SKILL_ORDER = [
  "market-regime",
  "catalyst-research",
  "opportunity-ranking",
  "portfolio-analysis",
  "execution-analysis",
  "performance-evaluation",
  "strategy-optimization",
  "quantitative-research",
] as const

const SKILL_LABELS: Record<string, string> = {
  "market-regime":          "Market",
  "catalyst-research":      "Catalysts",
  "opportunity-ranking":    "Rankings",
  "portfolio-analysis":     "Portfolio",
  "execution-analysis":     "Execution",
  "performance-evaluation": "Performance",
  "strategy-optimization":  "Strategy",
  "quantitative-research":  "Research",
}

const TYPED_OUTPUT_TO_SKILL: Record<string, string> = {
  MarketRegimeAssessment:          "market-regime",
  CatalystAssessment:              "catalyst-research",
  CandidateRanking:                "opportunity-ranking",
  PortfolioContext:                 "portfolio-analysis",
  ExecutionProfileRecommendation:  "execution-analysis",
  PerformanceEvaluation:           "performance-evaluation",
  ExperimentSpecification:         "strategy-optimization",
  ExperimentResult:                "quantitative-research",
}

const FEATURE_LABELS: Record<string, string> = {
  spy_realized_vol:       "SPY vol",
  qqq_relative_strength:  "QQQ RS",
  advance_decline_ratio:  "A/D",
  distribution_days:      "Dist. days",
  follow_through_day:     "Follow-through",
  opening_gap:            "Gap",
}

// ─── Props ────────────────────────────────────────────────────────────────────

interface RegimePipelineBarProps {
  regime: MarketRegime | null
  isLoading: boolean
  readiness: SessionReadiness | null
  isRunning: boolean
  skillRecordedAt: Record<string, string | undefined>
  generating: GeneratingEntry[]
  skillOverrides: Record<string, { status: SkillStatus }>
  onRunPipeline: () => void
  isHistorical: boolean
}

// ─── Elapsed counter ──────────────────────────────────────────────────────────

function useElapsed(startedAt: string | null): number {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!startedAt) { setElapsed(0); return }
    const start = new Date(startedAt).getTime()
    const tick = () => setElapsed(Math.floor((Date.now() - start) / 1000))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [startedAt])
  return elapsed
}

// ─── Skill chip ───────────────────────────────────────────────────────────────

interface SkillChipProps {
  skillName: string
  status: SkillStatus
  recordedAt: string | undefined
  generatingStartedAt: string | null
}

function SkillChip({ skillName, status, recordedAt, generatingStartedAt }: SkillChipProps) {
  const elapsed = useElapsed(status === "running" ? generatingStartedAt : null)
  const label = SKILL_LABELS[skillName] ?? skillName

  if (status === "complete") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-600 dark:border-indigo-500/25 dark:bg-indigo-500/15 dark:text-indigo-300"
        title={recordedAt ? `Completed at ${formatMarketTime(recordedAt)}` : label}
      >
        <CheckCircle2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
        {label}
        {recordedAt && (
          <span className="text-indigo-500/70 dark:text-indigo-400/70">{formatMarketTime(recordedAt)}</span>
        )}
      </span>
    )
  }

  if (status === "running") {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:bg-amber-500/15 dark:text-amber-300"
        aria-live="polite"
      >
        <span className="pipeline-spinner" aria-hidden="true" style={{ width: 8, height: 8, borderTopColor: "#d97706" }} />
        {label}
        <span className="tabular-nums text-amber-500/80 dark:text-amber-400/80">{elapsed}s</span>
      </span>
    )
  }

  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-500/25 bg-red-500/10 px-2 py-0.5 text-[10px] font-medium text-red-600 dark:bg-red-500/15 dark:text-red-400">
        <XCircle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
        {label}
      </span>
    )
  }

  // pending
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
      <Clock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
      {label}
    </span>
  )
}

// ─── Regime side ──────────────────────────────────────────────────────────────

function formatFeatureValue(key: string, value: unknown): string {
  if (typeof value !== "number") return String(value ?? "—")
  if (key === "spy_realized_vol") return `${(value * 100).toFixed(1)}%`
  if (key === "opening_gap") return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(2)}%`
  if (key === "follow_through_day") return value ? "Yes" : "No"
  if (key === "distribution_days") return String(value)
  return value.toFixed(2)
}

// ─── Main component ───────────────────────────────────────────────────────────

export function RegimePipelineBar({
  regime,
  isLoading,
  readiness,
  isRunning,
  skillRecordedAt,
  generating,
  skillOverrides,
  onRunPipeline,
  isHistorical,
}: RegimePipelineBarProps) {
  const [featuresOpen, setFeaturesOpen] = useState(false)

  // Build generating map: skill name → started_at
  const generatingMap: Record<string, string> = {}
  for (const entry of generating) {
    const skill = TYPED_OUTPUT_TO_SKILL[entry.typed_output_type] ?? entry.typed_output_type
    generatingMap[skill] = entry.started_at
  }

  function getSkillStatus(skillName: string): SkillStatus {
    if (skillOverrides[skillName]) return skillOverrides[skillName].status
    if (readiness?.complete_skills.includes(skillName)) return "complete"
    if (isRunning && generatingMap[skillName]) return "running"
    return "pending"
  }

  const complete = readiness?.skills_complete ?? 0
  const total = readiness?.skills_total ?? 8

  const countColor =
    complete === total ? "text-indigo-400"
    : complete >= 5   ? "text-zinc-300"
    : complete > 0    ? "text-amber-400"
    :                   "text-zinc-500"

  const isBearishRanging = regime?.direction === "BEARISH" && regime?.structure === "RANGING"

  const directionLabel =
    regime?.direction === "BULLISH" ? "Bullish"
    : regime?.direction === "BEARISH" ? "Bearish"
    : regime?.direction === "NEUTRAL" ? "Neutral"
    : regime?.direction === "UNKNOWN" ? "Unknown"
    : null

  const directionColor =
    regime?.direction === "BULLISH" ? "#22c55e"
    : regime?.direction === "BEARISH" ? "#ef4444"
    : "#71717a"

  const DirectionIcon =
    regime?.direction === "BULLISH" ? TrendingUp
    : regime?.direction === "BEARISH" ? TrendingDown
    : Minus

  const structureLabel =
    regime?.structure === "TRENDING" ? "Trending"
    : regime?.structure === "RANGING" ? "Ranging"
    : null

  const volLabel =
    regime?.volatility === "HIGH" ? "High Vol"
    : regime?.volatility === "LOW" ? "Low Vol"
    : regime?.volatility === "NORMAL" ? "Normal Vol"
    : null

  const volColor =
    regime?.volatility === "HIGH" ? "#d97706"
    : regime?.volatility === "LOW" ? "#22c55e"
    : "#71717a"

  const quantFeatures = regime?.quantitative_features ?? {}
  const featureKeys = Object.keys(quantFeatures).filter((k) => k in FEATURE_LABELS)

  return (
    <div
      style={{ background: "var(--regime-bar-bg, #0d0d11)" }}
      className="w-full border-b border-border/20"
    >
      {/* Main row */}
      <div className="flex min-h-[44px] items-center gap-0 divide-x divide-border/20">
        {/* Left: regime */}
        <div className="flex shrink-0 items-center gap-2 px-4 py-2" style={{ minWidth: 220 }}>
          {isLoading ? (
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-16 rounded-full" />
              <Skeleton className="h-3 w-14 rounded" />
              <Skeleton className="h-3 w-14 rounded" />
            </div>
          ) : !regime ? (
            <span className="text-[12px] text-zinc-600">— Regime pending</span>
          ) : (
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center gap-1">
                <DirectionIcon className="h-3.5 w-3.5 shrink-0" style={{ color: directionColor }} aria-hidden="true" />
                <span className="text-[13px] font-semibold leading-none" style={{ color: directionColor }}>
                  {directionLabel}
                </span>
              </div>
              {structureLabel && (
                <>
                  <span className="text-[10px] text-zinc-700">•</span>
                  <span className="text-[12px] text-zinc-300">{structureLabel}</span>
                </>
              )}
              {volLabel && (
                <>
                  <span className="text-[10px] text-zinc-700">•</span>
                  <span className="text-[12px] font-medium" style={{ color: volColor }}>{volLabel}</span>
                </>
              )}
              {featureKeys.length > 0 && (
                <button
                  onClick={() => setFeaturesOpen((o) => !o)}
                  className="ml-1 inline-flex items-center gap-0.5 text-[10px] text-zinc-600 hover:text-zinc-400"
                  aria-expanded={featuresOpen}
                >
                  {featuresOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: pipeline chips */}
        <div className="flex flex-1 items-center gap-1.5 overflow-x-auto px-3 py-2 scrollbar-none">
          {SKILL_ORDER.map((name) => (
            <SkillChip
              key={name}
              skillName={name}
              status={getSkillStatus(name)}
              recordedAt={skillRecordedAt[name]}
              generatingStartedAt={generatingMap[name] ?? null}
            />
          ))}
        </div>

        {/* Count + run button */}
        <div className="flex shrink-0 items-center gap-3 px-3 py-2">
          <span className={`text-[11px] font-medium ${countColor}`} aria-live="polite">
            <span className="font-mono">{complete}</span>
            <span className="text-zinc-600"> of {total} ready</span>
          </span>
          {!isHistorical && (
            <button
              onClick={onRunPipeline}
              disabled={isRunning}
              className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Run pre-session analysis"
            >
              <Play className="h-2.5 w-2.5" aria-hidden="true" />
              Re-analyze
            </button>
          )}
        </div>
      </div>

      {/* Expandable quant features */}
      {featuresOpen && featureKeys.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border/15 px-4 py-1.5">
          {featureKeys.map((key) => (
            <span key={key} className="text-[11px] text-zinc-500">
              {FEATURE_LABELS[key]}{" "}
              <span className="font-mono font-medium text-zinc-300">
                {formatFeatureValue(key, quantFeatures[key])}
              </span>
            </span>
          ))}
          <span className="text-[11px] text-zinc-600">
            {regime?.observation_window_days}d window
          </span>
        </div>
      )}

      {/* Bearish + Ranging warning */}
      {isBearishRanging && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 border-t border-amber-500/20 bg-amber-500/8 px-4 py-1.5 text-[11px] text-amber-400"
        >
          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
          Bearish + Ranging: poor ORB conditions. Review catalysts carefully before entries.
        </div>
      )}
    </div>
  )
}
