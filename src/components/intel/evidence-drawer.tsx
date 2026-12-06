"use client"

import { X } from "lucide-react"
import { AnimatePresence, motion } from "framer-motion"
import { formatMarketTime } from "@/lib/format"
import type { RankingEntry, CatalystItem } from "@/lib/api/schemas/intelligence-hub"

// ─── Types ────────────────────────────────────────────────────────────────────

interface EvidenceDrawerProps {
  symbol: string | null
  rankingEntry: RankingEntry | null
  catalyst: CatalystItem | null
  rankingSkillRecord: { recorded_at?: string; intelligence_id?: string } | null
  catalystSkillRecord: { recorded_at?: string; intelligence_id?: string } | null
  isOpen: boolean
  onClose: () => void
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const FEATURE_LABELS: Record<string, string> = {
  rvol:            "Relative Volume",
  catalyst_boost:  "Catalyst",
  atr_inverted:    "ATR Range",
  or_volume:       "Opening Volume",
}

function featureLabel(key: string): string {
  return FEATURE_LABELS[key] ?? key
}

function truncateId(id: string | undefined): string {
  if (!id) return "—"
  return id.length > 20 ? id.slice(0, 8) + "…" + id.slice(-8) : id
}

type CatalystStatus = "CONFIRMED" | "UNVERIFIED" | "CONFLICTING" | "NONE_FOUND" | "UNKNOWN"

function catalystStatusConfig(status: CatalystStatus) {
  const configs: Record<CatalystStatus, { label: string; classes: string }> = {
    CONFIRMED:  { label: "✓ Confirmed",  classes: "border-green-500/25 bg-green-500/15 text-green-400" },
    CONFLICTING:{ label: "⚠ Conflicting",classes: "border-amber-500/30 bg-amber-500/15 text-amber-400" },
    UNVERIFIED: { label: "? Unverified", classes: "border-yellow-500/30 bg-yellow-500/15 text-yellow-400" },
    NONE_FOUND: { label: "— None found", classes: "border-zinc-700 bg-zinc-800 text-zinc-500" },
    UNKNOWN:    { label: "? Unknown",    classes: "border-zinc-700 bg-zinc-800 text-zinc-600" },
  }
  return configs[status]
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-border/20 px-5 py-4">
      <h3 className="mb-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500">{title}</h3>
      {children}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

export function EvidenceDrawer({
  symbol,
  rankingEntry,
  catalyst,
  rankingSkillRecord,
  catalystSkillRecord,
  isOpen,
  onClose,
}: EvidenceDrawerProps) {
  const rankDelta = rankingEntry
    ? rankingEntry.baseline_rank - rankingEntry.contextual_rank
    : 0

  // Feature contributions sorted by absolute value desc
  const features = rankingEntry
    ? Object.entries(rankingEntry.feature_contributions)
        .sort(([, a], [, b]) => Math.abs(b) - Math.abs(a))
    : []

  const maxAbsFeature = features.reduce((m, [, v]) => Math.max(m, Math.abs(v)), 0) || 1

  return (
    <AnimatePresence>
      {isOpen && symbol && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-40 bg-black/50"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Panel */}
          <motion.div
            key="panel"
            initial={{ x: 420 }}
            animate={{ x: 0 }}
            exit={{ x: 420 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-[420px] flex-col overflow-hidden border-l border-border/30 bg-card shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label={`Evidence details for ${symbol}`}
          >
            {/* Header */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border/20 bg-card px-5 py-4">
              <div className="flex items-center gap-3">
                <span className="mono text-xl font-bold text-foreground">{symbol}</span>
                {rankingEntry && (
                  <span className="rounded-full border border-indigo-500/25 bg-indigo-500/15 px-2 py-0.5 text-[11px] font-medium text-indigo-300">
                    Rank #{rankingEntry.contextual_rank}
                  </span>
                )}
              </div>
              <button
                onClick={onClose}
                className="rounded p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-foreground"
                aria-label="Close evidence drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable content */}
            <div className="flex-1 overflow-y-auto">
              {/* Ranking section */}
              {rankingEntry && (
                <Section title="Why It's Ranked Here">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[11px] text-zinc-500">Analysis rank</p>
                      <p className="font-mono text-2xl font-bold text-foreground">
                        #{rankingEntry.contextual_rank}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-zinc-500">Initial screening</p>
                      <p className="font-mono text-lg font-semibold text-zinc-400">
                        #{rankingEntry.baseline_rank}
                      </p>
                    </div>
                  </div>
                  {rankDelta !== 0 && (
                    <p className="mt-2 text-[12px]">
                      {rankDelta > 0 ? (
                        <span className="text-green-400">↑{rankDelta} spots above initial screening</span>
                      ) : (
                        <span className="text-red-400">↓{Math.abs(rankDelta)} spots below initial screening</span>
                      )}
                    </p>
                  )}
                </Section>
              )}

              {/* Catalyst section */}
              {catalyst ? (
                <Section title="Catalyst Assessment">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      {(() => {
                        const cfg = catalystStatusConfig(catalyst.status)
                        return (
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${cfg.classes}`}>
                            {cfg.label}
                          </span>
                        )
                      })()}
                      {catalyst.category && (
                        <span className="rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400">
                          {catalyst.category}
                        </span>
                      )}
                    </div>
                    {catalyst.factual_summary && (
                      <p className="text-[13px] leading-relaxed text-zinc-300">
                        {catalyst.factual_summary}
                      </p>
                    )}
                    <div className="space-y-1 text-[11px] text-zinc-500">
                      {catalyst.source_reference && (
                        <p>
                          <span className="text-zinc-600">Source: </span>
                          {catalyst.source_reference}
                        </p>
                      )}
                      <p>
                        <span className="text-zinc-600">Published: </span>
                        {catalyst.publication_time
                          ? formatMarketTime(catalyst.publication_time)
                          : "—"}
                      </p>
                    </div>
                  </div>
                </Section>
              ) : (
                <Section title="Catalyst Assessment">
                  <p className="text-[13px] text-zinc-500">No catalyst data for this symbol.</p>
                </Section>
              )}

              {/* Feature contributions */}
              {features.length > 0 && (
                <Section title="Key Factors">
                  <div className="space-y-2.5">
                    {features.map(([key, value]) => {
                      const barWidth = Math.abs(value) / maxAbsFeature
                      const isPositive = value >= 0
                      return (
                        <div key={key} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-zinc-400">{featureLabel(key)}</span>
                            <span className={`font-mono font-medium ${isPositive ? "text-indigo-400" : "text-red-400"}`}>
                              {isPositive ? "+" : ""}{value.toFixed(2)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-zinc-800">
                            <div
                              className="h-1.5 rounded-full"
                              style={{
                                width: `${(barWidth * 100).toFixed(1)}%`,
                                background: isPositive ? "#818cf8" : "#ef4444",
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Section>
              )}

              {/* Analysis timestamps */}
              <Section title="Analysis Details">
                <div className="space-y-3">
                  {rankingSkillRecord && (
                    <div>
                      <p className="text-[11px] font-medium text-zinc-400">Opportunity Rankings</p>
                      <p className="text-[11px] text-zinc-600">
                        Analyzed {rankingSkillRecord.recorded_at
                          ? formatMarketTime(rankingSkillRecord.recorded_at)
                          : "—"}
                      </p>
                    </div>
                  )}
                  {catalystSkillRecord && (
                    <div>
                      <p className="text-[11px] font-medium text-zinc-400">Catalyst Analysis</p>
                      <p className="text-[11px] text-zinc-600">
                        Analyzed {catalystSkillRecord.recorded_at
                          ? formatMarketTime(catalystSkillRecord.recorded_at)
                          : "—"}
                      </p>
                    </div>
                  )}
                  {!rankingSkillRecord && !catalystSkillRecord && (
                    <p className="text-[13px] text-zinc-500">Analysis details not available.</p>
                  )}
                </div>
              </Section>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
