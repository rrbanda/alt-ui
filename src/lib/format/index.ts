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
  if (value < 0) return `-${abs}`
  return abs
}

/** CSS class for a P&L value */
export function pnlClass(value: number): string {
  if (value > 0) return "pnl-positive"
  if (value < 0) return "pnl-negative"
  return "pnl-zero"
}
