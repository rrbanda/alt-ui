"use client"

import { useState } from "react"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { AnimatePresence, motion } from "framer-motion"
import type {
  PerformanceEvaluation,
  ExperimentSpecification,
  ExperimentResult,
} from "@/lib/api/schemas/intelligence-hub"
import { formatPercent, formatR, formatPnl } from "@/lib/format"

// ─── Types ────────────────────────────────────────────────────────────────────

interface PostSessionPanelProps {
  performance: PerformanceEvaluation | null
  strategyOptimization: ExperimentSpecification[] | null
  quantResearch: ExperimentResult | null
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function metricColor(value: number, thresholds: [number, number]): string {
  if (value >= thresholds[0]) return "text-green-400"
  if (value >= thresholds[1]) return "text-zinc-300"
  return "text-red-400"
}

// ─── Metric Card ──────────────────────────────────────────────────────────────

function MetricCard({
  label,
  value,
  colorClass,
  tooltip,
}: {
  label: string
  value: string
  colorClass: string
  tooltip?: string
}) {
  return (
    <div className="flex flex-col gap-1" title={tooltip}>
      <span className={`font-mono text-[20px] font-semibold ${colorClass}`}>{value}</span>
      <span className="text-[11px] font-normal text-zinc-500">{label}</span>
    </div>
  )
}

// ─── GARCH forecast strip ─────────────────────────────────────────────────────

function GarchForecastStrip({ forecast }: { forecast: number[] | undefined }) {
  if (!forecast || forecast.length === 0) return null

  return (
    <div
      className="mt-4 flex items-center justify-center rounded px-4 py-6"
      style={{ background: "rgba(129,140,248,0.04)", border: "1px dashed rgba(129,140,248,0.2)" }}
    >
      <div className="text-center">
        <p className="text-[13px] text-zinc-500">GARCH volatility forecast</p>
        <p className="mt-1 text-[11px] text-zinc-600">
          {forecast.map((v, i) => (
            <span key={i} className="font-mono">
              Day {i + 1}: {(v * 100).toFixed(1)}%{i < forecast.length - 1 ? " · " : ""}
            </span>
          ))}
        </p>
      </div>
    </div>
  )
}

// ─── Performance Tab ──────────────────────────────────────────────────────────

function PerformanceTab({ performance }: { performance: PerformanceEvaluation | null }) {
  if (!performance) {
    return <p className="py-8 text-center text-[13px] text-zinc-500">Performance data not yet available.</p>
  }

  const metrics = [
    {
      label: "Win Rate",
      value: performance.win_rate !== undefined ? formatPercent(performance.win_rate, 1) : "—",
      colorClass:
        performance.win_rate !== undefined
          ? performance.win_rate > 0.6 ? "text-green-400"
          : performance.win_rate >= 0.4 ? "text-zinc-300" : "text-red-400"
          : "text-zinc-500",
    },
    {
      label: "Expectancy (avg R)",
      value: performance.expectancy !== undefined ? formatR(performance.expectancy) : "—",
      colorClass:
        performance.expectancy !== undefined
          ? performance.expectancy > 0 ? "text-green-400"
          : performance.expectancy < 0 ? "text-red-400" : "text-zinc-400"
          : "text-zinc-500",
    },
    {
      label: "Profit Factor",
      value: performance.profit_factor !== undefined ? performance.profit_factor.toFixed(2) : "—",
      colorClass:
        performance.profit_factor !== undefined
          ? metricColor(performance.profit_factor, [1.5, 1.0]) : "text-zinc-500",
    },
    {
      label: "Sortino Ratio",
      value: performance.sortino_ratio !== undefined ? performance.sortino_ratio.toFixed(2) : "—",
      colorClass:
        performance.sortino_ratio !== undefined
          ? metricColor(performance.sortino_ratio, [1.0, 0]) : "text-zinc-500",
    },
    {
      label: "Calmar Ratio",
      value: performance.calmar_ratio !== undefined ? performance.calmar_ratio.toFixed(2) : "—",
      colorClass:
        performance.calmar_ratio !== undefined
          ? metricColor(performance.calmar_ratio, [1.0, 0]) : "text-zinc-500",
    },
    {
      label: "Value at Risk (95%)",
      value: performance.var_95 !== undefined ? formatPnl(performance.var_95) : "—",
      colorClass: "text-red-400",
      tooltip: "95% of trading days should experience a loss no worse than this amount",
    },
    {
      label: "Max Drawdown",
      value:
        performance.max_drawdown !== undefined
          ? `-${formatPercent(performance.max_drawdown, 1)}` : "—",
      colorClass: "text-red-400",
      tooltip: "Largest peak-to-trough decline in portfolio value",
    },
    {
      label: "GARCH Vol (next day)",
      value:
        performance.garch_vol_forecast?.[0] !== undefined
          ? formatPercent(performance.garch_vol_forecast[0], 1) : "—",
      colorClass:
        performance.garch_vol_forecast?.[0] !== undefined
          ? performance.garch_vol_forecast[0] < 0.15 ? "text-green-400"
          : performance.garch_vol_forecast[0] <= 0.25 ? "text-zinc-300" : "text-amber-400"
          : "text-zinc-500",
    },
  ]

  return (
    <div>
      <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
        {metrics.map((m) => (
          <MetricCard key={m.label} label={m.label} value={m.value} colorClass={m.colorClass} tooltip={m.tooltip} />
        ))}
      </div>
      <GarchForecastStrip forecast={performance.garch_vol_forecast} />
    </div>
  )
}

// ─── Strategy Insights Tab ────────────────────────────────────────────────────

function InsightCard({
  spec,
  onDismiss,
}: {
  spec: ExperimentSpecification
  onDismiss: () => void
}) {
  return (
    <div
      className="rounded-sm"
      style={{ borderLeft: "2px solid var(--primary, #4f46e5)", background: "var(--card)" }}
    >
      <div className="p-4 space-y-3">
        <div>
          <span className="text-[10px] font-medium text-zinc-500">Hypothesis</span>
          <p className="mt-1 text-[13px] leading-relaxed text-foreground">{spec.hypothesis}</p>
        </div>
        <div>
          <span className="text-[10px] font-medium text-zinc-500">Observed problem</span>
          <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">{spec.observed_problem}</p>
        </div>
        <div>
          <span className="text-[10px] font-medium text-zinc-500">Proposed change</span>
          <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">{spec.proposed_change}</p>
        </div>
        {spec.expected_mechanism && (
          <div>
            <span className="text-[10px] font-medium text-zinc-500">Expected mechanism</span>
            <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">{spec.expected_mechanism}</p>
          </div>
        )}
        {spec.acceptance_criteria.length > 0 && (
          <div>
            <span className="text-[10px] font-medium text-zinc-500">Acceptance criteria</span>
            <ul className="mt-1 space-y-0.5">
              {spec.acceptance_criteria.map((c, i) => (
                <li key={i} className="font-mono text-[12px] font-medium text-primary">{c}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex items-center gap-3 pt-1">
          <button
            onClick={onDismiss}
            className="text-[12px] text-zinc-500 underline underline-offset-2 hover:text-foreground"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  )
}

function StrategyInsightsTab({ specs }: { specs: ExperimentSpecification[] | null }) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())

  if (!specs) {
    return <p className="py-8 text-center text-[13px] text-zinc-500">Strategy insights not yet available.</p>
  }

  const visible = specs.filter((s) => !dismissed.has(s.experiment_id))

  if (visible.length === 0) {
    return (
      <p className="py-8 text-center text-[13px] text-zinc-500">
        All insights dismissed. Reload to restore.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <AnimatePresence>
        {visible.map((spec) => (
          <motion.div
            key={spec.experiment_id}
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <InsightCard
              spec={spec}
              onDismiss={() => setDismissed((prev) => new Set([...prev, spec.experiment_id]))}
            />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

// ─── Research Tab ─────────────────────────────────────────────────────────────

function ResearchTab({ result }: { result: ExperimentResult | null }) {
  if (!result) {
    return <p className="py-8 text-center text-[13px] text-zinc-500">Research results not yet available.</p>
  }

  const baselineKeys = Object.keys(result.baseline_metrics)
  const hasVariant = Object.keys(result.variant_metrics).length > 0

  return (
    <div>
      {result.limitations.length > 0 && (
        <div className="mb-4">
          <span className="text-[10px] font-medium text-zinc-500">Notes</span>
          <ul className="mt-1 space-y-1 text-[13px] text-zinc-400">
            {result.limitations.map((l, i) => (
              <li key={i}>• {l}</li>
            ))}
          </ul>
        </div>
      )}

      {baselineKeys.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="border-b border-border/30">
                <th className="py-2 pr-4 text-left text-[10px] font-medium text-zinc-500">Metric</th>
                <th className="py-2 pr-4 text-right text-[10px] font-medium text-zinc-500">Baseline</th>
                {hasVariant && (
                  <>
                    <th className="py-2 pr-4 text-right text-[10px] font-medium text-zinc-500">Variant</th>
                    <th className="py-2 text-right text-[10px] font-medium text-zinc-500">Δ</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {baselineKeys.map((metric) => {
                const baseline = result.baseline_metrics[metric]
                const variant = hasVariant ? result.variant_metrics[metric] : undefined
                const baselineNum = typeof baseline === "number" ? baseline : NaN
                const variantNum = typeof variant === "number" ? variant : NaN
                const diff = !isNaN(baselineNum) && !isNaN(variantNum) ? variantNum - baselineNum : null
                const diffColor =
                  diff === null ? "text-zinc-500"
                  : diff > 0 ? "text-green-400"
                  : diff < 0 ? "text-red-400" : "text-zinc-500"
                const diffPct =
                  diff !== null && !isNaN(baselineNum) && baselineNum !== 0
                    ? ((diff / baselineNum) * 100).toFixed(1) : null

                return (
                  <tr key={metric} className="border-b border-border/10">
                    <td className="py-1.5 pr-4 text-zinc-400">{metric}</td>
                    <td className="py-1.5 pr-4 text-right font-mono text-zinc-300">
                      {typeof baseline === "number" ? baseline.toFixed(3) : String(baseline ?? "—")}
                    </td>
                    {hasVariant && (
                      <>
                        <td className="py-1.5 pr-4 text-right font-mono text-zinc-300">
                          {typeof variant === "number" ? variant.toFixed(3) : String(variant ?? "—")}
                        </td>
                        <td
                          className={`py-1.5 text-right font-mono ${diffColor}`}
                          title={diffPct ? `${diffPct}% vs baseline` : undefined}
                        >
                          {diff !== null ? `${diff >= 0 ? "+" : ""}${diff.toFixed(3)}` : "—"}
                        </td>
                      </>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-[13px] text-zinc-500">No research data available.</p>
      )}

      {result.acceptance_met !== null && result.acceptance_met !== undefined && (
        <p className="mt-3 text-[12px]">
          Acceptance criteria:{" "}
          <span className={result.acceptance_met ? "text-green-400" : "text-red-400"}>
            {result.acceptance_met ? "Met" : "Not met"}
          </span>
        </p>
      )}
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function PostSessionPanel({
  performance,
  strategyOptimization,
  quantResearch,
}: PostSessionPanelProps) {
  return (
    <Tabs defaultValue="performance" className="w-full">
      <TabsList className="border-b border-border/30 bg-transparent">
        <TabsTrigger value="performance" className="text-[13px]">
          Performance
        </TabsTrigger>
        <TabsTrigger value="strategy-insights" className="text-[13px]">
          Strategy Insights
        </TabsTrigger>
        <TabsTrigger value="research" className="text-[13px]">
          Research
        </TabsTrigger>
      </TabsList>

      <TabsContent value="performance" className="mt-4">
        <PerformanceTab performance={performance} />
      </TabsContent>

      <TabsContent value="strategy-insights" className="mt-4">
        <StrategyInsightsTab specs={strategyOptimization} />
      </TabsContent>

      <TabsContent value="research" className="mt-4">
        <ResearchTab result={quantResearch} />
      </TabsContent>
    </Tabs>
  )
}
