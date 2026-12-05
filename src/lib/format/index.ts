/**
 * Formatting utilities for trading data.
 * All monetary values are USD. All percentages are decimal fractions unless noted.
 */

/** Format a dollar amount: "$1,234.56" */
export function formatCurrency(value: number, decimals = 2): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

/** Format P&L with explicit sign: "+$1,234.56" or "-$45.67" */
export function formatPnl(value: number, decimals = 2): string {
  const abs = formatCurrency(Math.abs(value), decimals)
  if (value > 0) return `+${abs}`
  if (value < 0) return `-${abs.slice(1)}`
  return abs
}

/** CSS class for a P&L value */
export function pnlClass(value: number): string {
  if (value > 0) return "pnl-positive"
  if (value < 0) return "pnl-negative"
  return "pnl-zero"
}

/** Format a percentage: "12.34%" — input is a decimal fraction (0.1234) */
export function formatPercent(value: number, decimals = 2): string {
  return new Intl.NumberFormat("en-US", {
    style: "percent",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

/** Format a percentage from a whole number: "12.34%" — input is 12.34 */
export function formatPct(value: number, decimals = 2): string {
  return `${value >= 0 ? "" : ""}${value.toFixed(decimals)}%`
}

/** Format a price: "123.45" (no currency symbol, tabular-ready) */
export function formatPrice(value: number, decimals = 2): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

/** Format R multiple: "2.4R" */
export function formatR(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}R`
}

/** CSS class for an R multiple */
export function rClass(value: number): string {
  if (value >= 2.0) return "pnl-positive"
  if (value >= 1.0) return "text-blue-400"
  if (value >= 0) return "text-amber-400"
  return "pnl-negative"
}

/** Format volume with compact notation: "1.2M", "340K" */
export function formatVolume(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value)
}

/** Format hold duration in minutes: "12m", "1h 23m" */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)}m`
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

/** Format a countdown to a future time in HH:MM:SS */
export function formatCountdown(targetIso: string): string {
  const diff = Math.max(0, new Date(targetIso).getTime() - Date.now())
  const totalSeconds = Math.floor(diff / 1000)
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
  return `${m}:${String(s).padStart(2, "0")}`
}

/** Format a market time HH:MM ET from an ISO timestamp */
export function formatMarketTime(isoString: string): string {
  return new Date(isoString).toLocaleTimeString("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
}

/** Relative time: "2 minutes ago", "just now" */
export function formatRelativeTime(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime()
  const seconds = Math.floor(diff / 1000)
  if (seconds < 10) return "just now"
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

/** Gap percentage with sign: "+3.4%" */
export function formatGap(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`
}

/** RVOL display: "2.3×" */
export function formatRvol(value: number): string {
  return `${value.toFixed(1)}×`
}
