"use client"

import { useState } from "react"
import { BarChart2, AlertCircle } from "lucide-react"
import {
  createColumnHelper,
  tableFeatures,
  useTable,
  rowSortingFeature,
  createSortedRowModel,
  flexRender,
  sortFn_text,
  sortFn_basic,
  type SortingState,
} from "@tanstack/react-table"
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip"
import { Button } from "@/components/ui/button"
import { formatPnl, pnlClass, formatR, rClass, formatDuration } from "@/lib/format"
import type { ClosedTrade, ExitReason, OrbTrades } from "@/lib/api/schemas/live-session"
import { useQueryClient } from "@tanstack/react-query"
import { orbTradesQueryKey } from "@/lib/api/hooks/use-live-session"
import { useQueryState, parseAsStringEnum } from "nuqs"

// ─── R multiple color scale (spec §design) ───────────────────────────────────

function rColorSpec(value: number | null): string {
  if (value == null) return "#71717a"
  if (value >= 2.0) return "#22c55e"
  if (value >= 1.0) return "#60a5fa"
  if (value >= 0.1) return "#d97706"
  return "#ef4444"
}

// ─── Exit reason config ───────────────────────────────────────────────────────

function exitConfig(reason: ExitReason): { color: string; label: string } {
  if (reason === "stopped") return { color: "#ef4444", label: "Stopped out" }
  if (reason === "target_hit") return { color: "#22c55e", label: "Target hit" }
  return { color: "#d97706", label: "EOD liquidation" }
}

// ─── TanStack Table v9 setup (module scope — stable) ─────────────────────────

const blotterFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    text: sortFn_text,
    numeric: sortFn_basic,
  },
})

const helper = createColumnHelper<typeof blotterFeatures, ClosedTrade>()

const blotterColumns = helper.columns([
  helper.accessor("symbol", {
    id: "symbol",
    header: "Symbol",
    sortFn: "text" as const,
    cell: (info) => (
      <span
        className="text-[13px] font-normal text-zinc-200"
        style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
      >
        {info.getValue()}
      </span>
    ),
  }),
  helper.accessor((row) => `${row.avg_entry}→${row.avg_exit ?? "—"}`, {
    id: "entry_exit",
    header: "Entry → Exit",
    enableSorting: false,
    cell: (info) => {
      const row = info.row.original
      return (
        <span
          className="text-[13px] font-normal text-zinc-400"
          style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
        >
          ${row.avg_entry.toFixed(2)} → {row.avg_exit != null ? `$${row.avg_exit.toFixed(2)}` : "—"}
        </span>
      )
    },
  }),
  helper.accessor("realized_pnl_usd", {
    id: "pnl",
    header: "P&L",
    cell: (info) => {
      const v = info.getValue() ?? 0
      return (
        <span
          className={`text-[13px] font-normal ${pnlClass(v)}`}
          style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
        >
          {formatPnl(v)}
        </span>
      )
    },
  }),
  helper.accessor("risk_multiple", {
    id: "risk_multiple",
    header: "R",
    sortFn: "numeric" as const,
    cell: (info) => {
      const v = info.getValue()
      return (
        <span
          className="text-[15px] font-semibold"
          style={{
            fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace",
            color: rColorSpec(v),
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {v != null ? formatR(v) : "—"}
        </span>
      )
    },
  }),
  helper.accessor("hold_duration_minutes", {
    id: "duration",
    header: "Duration",
    enableSorting: false,
    cell: (info) => {
      const v = info.getValue()
      return (
        <span className="text-[13px] font-normal text-zinc-500" style={{ fontVariantNumeric: "tabular-nums" }}>
          {v != null ? formatDuration(v) : "—"}
        </span>
      )
    },
  }),
  helper.accessor("exit_reason", {
    id: "exit",
    header: "Exit",
    enableSorting: false,
    cell: (info) => {
      const reason = info.getValue()
      const { color, label } = exitConfig(reason)
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger className="inline-flex cursor-default items-center justify-center">
              <span
                aria-label={`Exit reason: ${label}`}
                className="h-2 w-2 rounded-full"
                style={{ background: color }}
              />
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )
    },
  }),
])

// Column widths
const colWidths: Record<string, number | undefined> = {
  symbol: 70,
  entry_exit: 140,
  pnl: 80,
  risk_multiple: 90,
  duration: 60,
  exit: 70,
}

// ─── Empty States ─────────────────────────────────────────────────────────────

function BlotterEmpty({ signalCount }: { signalCount: number }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <BarChart2 className="mb-3 h-7 w-7 text-zinc-700" aria-hidden="true" />
      <p className="text-[13px] text-zinc-500">No trades executed today</p>
      <p className="mt-1 text-[12px] text-zinc-600">
        {signalCount} signal{signalCount !== 1 ? "s" : ""} generated — view Signal Feed for rejection details.
      </p>
    </div>
  )
}

function BlotterError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <AlertCircle className="mb-3 h-7 w-7 text-red-500/60" aria-hidden="true" />
      <p className="text-[13px] text-zinc-400">Trade data unavailable</p>
      <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
        Retry
      </Button>
    </div>
  )
}

// ─── Blotter Panel ────────────────────────────────────────────────────────────

interface BlotterPanelProps {
  tradesData: OrbTrades | undefined
  isLoading: boolean
  isError: boolean
  signalCount: number
}

export function BlotterPanel({ tradesData, isLoading, isError, signalCount }: BlotterPanelProps) {
  const queryClient = useQueryClient()
  const [sorting, setSorting] = useState<SortingState>([{ id: "risk_multiple", desc: true }])

  // URL-persist sort state
  const [blotterSort, setBlotterSort] = useQueryState(
    "blotter_sort",
    parseAsStringEnum(["risk_multiple", "time", "symbol"]).withDefault("risk_multiple")
  )
  const [blotterDir, setBlotterDir] = useQueryState(
    "blotter_dir",
    parseAsStringEnum(["asc", "desc"]).withDefault("desc")
  )

  const closedTrades = tradesData?.trades ?? []
  const runningPnl = tradesData?.session_pnl_usd ?? 0

  const table = useTable(
    {
      features: blotterFeatures,
      columns: blotterColumns,
      data: closedTrades,
      state: { sorting },
      onSortingChange: (updater) => {
        const next = typeof updater === "function" ? updater(sorting) : updater
        setSorting(next)
        if (next.length > 0) {
          setBlotterSort(next[0].id as "risk_multiple" | "time" | "symbol")
          setBlotterDir(next[0].desc ? "desc" : "asc")
        }
      },
    },
    (state) => ({ sorting: state.sorting })
  )

  const handleRetry = () => {
    queryClient.invalidateQueries({ queryKey: orbTradesQueryKey })
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Panel header */}
      <div className="flex items-center justify-between px-4 py-2">
        <span className="text-[11px] font-medium text-zinc-500">Trade Blotter</span>
        {closedTrades.length > 0 && (
          <span className="text-[11px] font-medium text-zinc-500">{closedTrades.length} trades</span>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto" aria-busy={isLoading}>
        {isError && <BlotterError onRetry={handleRetry} />}

        {!isError && !isLoading && closedTrades.length === 0 && (
          <BlotterEmpty signalCount={signalCount} />
        )}

        {!isError && closedTrades.length > 0 && (
          <table className="w-full table-fixed border-collapse text-left">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr
                  key={headerGroup.id}
                  className="text-[10px] font-medium text-zinc-600"
                  style={{ background: "#111115", height: "28px" }}
                >
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort?.()
                    const sortDir = header.column.getIsSorted?.()
                    const width = colWidths[header.id]

                    return (
                      <th
                        key={header.id}
                        style={{ width: width ?? "auto", padding: "0 8px" }}
                        className={`border-b border-[#2a2a30] ${canSort ? "cursor-pointer select-none" : ""}`}
                        onClick={canSort ? header.column.getToggleSortingHandler?.() : undefined}
                        tabIndex={canSort ? 0 : undefined}
                        onKeyDown={
                          canSort
                            ? (e) => {
                                if (e.key === " " || e.key === "Enter") {
                                  header.column.getToggleSortingHandler()?.(e)
                                }
                              }
                            : undefined
                        }
                      >
                        {header.isPlaceholder ? null : (
                          <span className="flex items-center gap-1">
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {sortDir === "asc" && " ↑"}
                            {sortDir === "desc" && " ↓"}
                            {header.id === "risk_multiple" && !sortDir && (
                              <span className="text-zinc-700" title="R Multiple = Realized P&L ÷ Planned Risk">
                                ⓘ
                              </span>
                            )}
                          </span>
                        )}
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-[#2a2a30]"
                  style={{ height: "36px" }}
                  onMouseEnter={(e) => {
                    ;(e.currentTarget as HTMLTableRowElement).style.background = "#1f1f24"
                  }}
                  onMouseLeave={(e) => {
                    ;(e.currentTarget as HTMLTableRowElement).style.background = ""
                  }}
                >
                  {row.getAllCells().map((cell) => {
                    const width = colWidths[cell.column.id]
                    return (
                      <td
                        key={cell.id}
                        style={{ width: width ?? "auto", padding: "0 8px" }}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Running total row */}
      {closedTrades.length > 0 && (
        <div
          className="flex items-center justify-end gap-2 border-t border-[#2a2a30] px-4 py-2 text-[11px] font-medium text-zinc-500"
          style={{ background: "#111115" }}
        >
          <span>Gross:</span>
          <span
            className={`font-mono font-semibold ${pnlClass(runningPnl)}`}
            style={{ fontFamily: "var(--font-mono-custom), 'JetBrains Mono', monospace" }}
          >
            {formatPnl(runningPnl)}
          </span>
          {tradesData && (
            <>
              <span className="text-zinc-700">·</span>
              <span>
                avg{" "}
                <span
                  className="font-mono font-semibold"
                  style={{ color: rColorSpec(closedTrades.reduce((s: number, t) => s + (t.risk_multiple ?? 0), 0) / (closedTrades.length || 1)) }}
                >
                  {formatR(closedTrades.reduce((s: number, t) => s + (t.risk_multiple ?? 0), 0) / (closedTrades.length || 1))}
                </span>
              </span>
            </>
          )}
        </div>
      )}
    </div>
  )
}
