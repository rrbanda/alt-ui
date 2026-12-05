# ALT-UI Design System

## Philosophy

Inspired by the best-in-class trading platforms:
- **Robinhood**: Emotional clarity — green means growing, red means losing, never ambiguous
- **Schwab**: Information density — data-first, every column earns its place
- **Fidelity**: Research depth — context and evidence make you smarter
- **Bloomberg Terminal**: Real-time density — nothing stale, nothing hidden

The Altoguarda UI is a **command interface** for a system that acts autonomously. The user's job is to monitor, intervene when needed, and extract intelligence. The UI's job is to make all three effortless.

---

## Color Tokens

```css
/* Base surfaces */
--bg-base:        #09090b;  /* zinc-950 — page background */
--bg-surface:     #18181b;  /* zinc-900 — cards, panels */
--bg-elevated:    #27272a;  /* zinc-800 — dropdowns, popovers, hover */
--bg-input:       #1f1f23;  /* slightly lighter than surface for inputs */

/* Borders */
--border-subtle:  #27272a;  /* zinc-800 — most borders */
--border-strong:  #3f3f46;  /* zinc-700 — focused/active borders */

/* Text */
--text-primary:   #fafafa;  /* zinc-50 — primary content */
--text-secondary: #d4d4d8;  /* zinc-300 — secondary content */
--text-muted:     #71717a;  /* zinc-500 — placeholders, metadata */
--text-disabled:  #3f3f46;  /* zinc-700 — disabled states */

/* Trading colors (colorblind-safe with icons) */
--color-long:     #22c55e;  /* green-500 — positive P&L, bullish */
--color-short:    #ef4444;  /* red-500 — negative P&L, bearish */
--color-neutral:  #71717a;  /* zinc-500 — zero P&L, neutral */

/* Alert severity */
--color-critical: #dc2626;  /* red-600 */
--color-warning:  #d97706;  /* amber-600 */
--color-info:     #0284c7;  /* sky-600 */

/* Interactive accent */
--color-accent:   #818cf8;  /* indigo-400 — primary buttons, focus rings */
--color-accent-hover: #6366f1; /* indigo-500 */

/* Intelligence */
--color-intel:    #a78bfa;  /* violet-400 — AGI intelligence outputs */
--color-intel-bg: rgba(167, 139, 250, 0.08); /* very subtle intel highlight */

/* Gate states */
--color-gate-open:   #22c55e;  /* green */
--color-gate-frozen: #d97706;  /* amber */
--color-gate-closed: #ef4444;  /* red */

/* Worker phases */
--color-phase-premarket:    #818cf8;  /* indigo */
--color-phase-or:           #0ea5e9;  /* sky */
--color-phase-monitoring:   #22c55e;  /* green */
--color-phase-eod:          #d97706;  /* amber */
--color-phase-closed:       #71717a;  /* zinc */
```

---

## Typography

Base font: **Inter** (system-ui fallback)
Monospace: **JetBrains Mono** (all prices, quantities, ticker symbols)

```css
/* Ticker symbols — always monospace, always uppercase */
.ticker { font-family: "JetBrains Mono", monospace; font-weight: 600; letter-spacing: 0.05em; }

/* Prices and monetary values — monospace, tabular nums */
.price  { font-family: "JetBrains Mono", monospace; font-variant-numeric: tabular-nums; }

/* Page headings */
h1 { font-size: 1.5rem; font-weight: 600; }   /* 24px */
h2 { font-size: 1.25rem; font-weight: 600; }  /* 20px */
h3 { font-size: 1rem; font-weight: 600; }     /* 16px */

/* Body */
body { font-size: 0.875rem; }   /* 14px — trading UIs are dense */
small { font-size: 0.75rem; }   /* 12px — metadata */
```

---

## Component Patterns

### Cards
```
Surface: --bg-surface
Border: 1px solid --border-subtle
Border radius: 8px (rounded-lg)
Padding: 16px (p-4) for content cards, 12px (p-3) for compact list items
Shadow: none (borders define hierarchy in dark UIs)
```

### Data Tables
```
Header: --bg-elevated, text-xs uppercase tracking-wider text-muted
Row: transparent background, border-b --border-subtle
Row hover: --bg-elevated (subtle)
Row selected: --color-accent/10 background, --color-accent border-l-2
Cell padding: py-3 px-4
Sticky header: always (for scrollable tables)
```

### Badges / Status Chips
```
Structure: rounded-full px-2 py-0.5 text-xs font-medium
Gate OPEN:   bg-green-500/20  border border-green-500/30  text-green-400
Gate FROZEN: bg-amber-500/20  border border-amber-500/30  text-amber-400
Gate CLOSED: bg-red-500/20    border border-red-500/30    text-red-400
Neutral:     bg-zinc-800      border border-zinc-700      text-zinc-400
Intel:       bg-violet-500/15 border border-violet-500/25 text-violet-400
```

### Pulsing Indicator (live / generating / active)
```css
@keyframes pulse-dot {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}
.pulse-dot {
  width: 6px; height: 6px; border-radius: 50%;
  animation: pulse-dot 1.5s ease-in-out infinite;
}
```

### Numbers & P&L
- Always use monospace / tabular nums for prices and quantities
- P&L always shows sign: `+$123.45` or `-$45.67` (never just `$45.67`)
- Color is always paired with a sign — never color alone
- Zero P&L: `$0.00` in --text-muted

### Market Regime Badges
```
BULLISH:  ↑ indigo/green  "Bullish"
BEARISH:  ↓ red           "Bearish"
NEUTRAL:  — zinc          "Neutral"
UNKNOWN:  ? zinc-500      "Unknown"

TRENDING: wave icon        "Trending"
RANGING:  horizontal bars  "Ranging"

LOW vol:    calm icon   "Low Vol"
NORMAL vol: dash        "Normal Vol"
HIGH vol:   flame icon  "High Vol"
```

### Intelligence Skill Cards
8 cards in a 4×2 grid on desktop, 2×4 on tablet, 1×8 on mobile.

Each card:
```
┌────────────────────────────────┐
│ ⚡ market-regime      COMPLETE │  ← skill name + status badge
│ Bullish / Trending / Normal   │  ← typed output summary (1 line)
│ Last run: 9:34 AM · 2.1s      │  ← timestamp + duration
│ [Evidence 3]                  │  ← evidence count chip
└────────────────────────────────┘
```

Generating state:
```
┌────────────────────────────────┐
│ 🧠 catalyst-research  ● 1m23s │  ← pulsing violet dot + elapsed
│ Analyzing 7 symbols...        │  ← from generating entry
│ [—]                           │  ← no evidence yet
└────────────────────────────────┘
```

### Worker Phase Timeline
Horizontal on desktop, compact vertical on mobile.

```
[pre_market] ──●── [or_collection] ──○── [monitoring] ──○── [eod] ──○── [closed]
                        ↑ CURRENT
                   "OR Collection — 9:32 ET"
                   "2:48 until OR close"
```

Completed phases: filled dot + solid line
Current phase: pulsing filled dot
Upcoming phases: empty dot + dashed line

---

## Layout Shell

```
┌──────────────────────────────────────────────────────────────┐
│ [ALT] [Market status] [Gate: OPEN ●] [Session: live]  [Chat]│  ← top bar (48px)
├──────────┬───────────────────────────────────────────────────┤
│ [Home]   │                                                   │
│ [Live ●] │                  CONTENT AREA                    │
│ [Intel]  │                                                   │
│ [Market] │                                                   │
│ [Port.]  │                                                   │
│ [Perf.]  │                                                   │
│ [Wealth] │                                                   │
│ ──────── │                                                   │
│ [Risk]   │                                                   │
│ [Audit]  │                                                   │
│ [Chat]   │                                                   │
└──────────┴───────────────────────────────────────────────────┘
  sidebar      content
  240px wide   flex-1
```

**Top bar always shows:**
- Market clock (open/closed + countdown)
- Gate status badge (OPEN/FROZEN/CLOSED) with one-click quick-freeze
- Session badge (live/paper + strategy ID)
- Unread alert count

**Live indicator on sidebar:**
- "Live" nav item gets a pulsing green dot when market is open + SSE connected

---

## Charting Patterns

### TradingView Lightweight Charts v5 — OHLCV, Equity Area, Volume

**Always use the imperative API — never drive chart data through React state.**

```tsx
"use client"
import { useEffect, useRef } from "react"
import { createChart, ColorType, CrosshairMode } from "lightweight-charts"

export function CandlestickChart({ initialData }: { initialData: OHLCVBar[] }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<ReturnType<typeof createChart> | null>(null)
  const seriesRef = useRef<ReturnType<typeof chartRef.current.addCandlestickSeries> | null>(null)

  useEffect(() => {
    if (!containerRef.current) return
    
    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: "#09090b" },
        textColor: "#71717a",
      },
      grid: {
        vertLines: { color: "#27272a" },
        horzLines: { color: "#27272a" },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: "#27272a" },
      timeScale: { borderColor: "#27272a" },
    })

    const series = chart.addCandlestickSeries({
      upColor: "#22c55e",
      downColor: "#ef4444",
      borderUpColor: "#22c55e",
      borderDownColor: "#ef4444",
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
    })

    series.setData(initialData)
    chart.timeScale().fitContent()
    
    chartRef.current = chart
    seriesRef.current = series

    const handleResize = () => {
      chart.applyOptions({ width: containerRef.current!.clientWidth })
    }
    window.addEventListener("resize", handleResize)
    return () => {
      window.removeEventListener("resize", handleResize)
      chart.remove()
    }
  }, []) // ← intentionally empty: chart instance is imperative, not reactive

  // ✅ Update pattern — called from SSE hook, never re-renders React
  // seriesRef.current?.update(newBar)

  return <div ref={containerRef} className="w-full h-64" />
}
```

**Live update from SSE (Tier 1 pattern):**
```tsx
useEffect(() => {
  const unsubscribe = useLiveStream.subscribe((event) => {
    if (event.type === "bar_update" && seriesRef.current) {
      seriesRef.current.update(event.bar) // ← zero React re-render
    }
  })
  return unsubscribe
}, [])
```

---

### uPlot — Dense Time-Series (Equity Curve, Rolling Stats)

**Used for performance analytics charts where data points number in the thousands.**

```tsx
"use client"
import { useEffect, useRef } from "react"
import uPlot from "uplot"
import "uplot/dist/uPlot.min.css"

export function EquityCurveChart({ timestamps, equityValues }: {
  timestamps: number[]  // Unix timestamps
  equityValues: number[]
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const plotRef = useRef<uPlot | null>(null)

  useEffect(() => {
    if (!containerRef.current) return
    
    const opts: uPlot.Options = {
      width: containerRef.current.clientWidth,
      height: 240,
      series: [
        {}, // x-axis (time)
        {
          label: "Equity",
          stroke: "#818cf8",   // indigo-400 accent
          fill: "rgba(129, 140, 248, 0.08)",
          width: 2,
        },
      ],
      axes: [
        { stroke: "#71717a", grid: { stroke: "#27272a" } },
        { stroke: "#71717a", grid: { stroke: "#27272a" } },
      ],
      cursor: { drag: { x: true } },
    }

    plotRef.current = new uPlot(opts, [timestamps, equityValues], containerRef.current)
    
    return () => plotRef.current?.destroy()
  }, [])

  // Stream new data: plotRef.current?.setData([timestamps, equityValues])
  
  return <div ref={containerRef} className="w-full" />
}
```

---

### Live Price / P&L Ticker — DOM Ref Pattern (Tier 1)

**For values updating every 1–2 seconds: skip React entirely.**

```tsx
"use client"
import { useRef, useEffect } from "react"
import { useLiveStream } from "@/lib/sse/use-live-stream"
import { formatPnl, pnlClass } from "@/lib/format/pnl"

export function LiveEquityTicker() {
  const equityRef = useRef<HTMLSpanElement>(null)
  const pnlRef = useRef<HTMLSpanElement>(null)
  const prevEquity = useRef<number>(0)

  const { status } = useLiveStream({
    onEvent: (type, data) => {
      if (type !== "account_update") return
      const { equity, unrealized_pl } = data as AccountUpdate
      
      // ✅ Direct DOM write — zero React re-render
      if (equityRef.current) {
        equityRef.current.textContent = formatCurrency(equity)
        // Flash animation on change
        const dir = equity > prevEquity.current ? "up" : "down"
        equityRef.current.dataset.flash = dir
        setTimeout(() => { if (equityRef.current) delete equityRef.current.dataset.flash }, 300)
        prevEquity.current = equity
      }
      
      if (pnlRef.current) {
        pnlRef.current.textContent = formatPnl(unrealized_pl)
        pnlRef.current.className = pnlClass(unrealized_pl)
      }
    }
  })

  return (
    <div className="flex items-center gap-4">
      <span ref={equityRef} className="font-mono text-2xl font-semibold text-zinc-50">—</span>
      <span ref={pnlRef} className="font-mono text-sm">—</span>
    </div>
  )
}
```

---

### Recharts — Static Analytics Only

Use Recharts for charts that update **at most once per session** (computed after session close):

```tsx
// ✅ OK use cases for Recharts:
// - Rejection reason donut (computed once after session)
// - Sector exposure donut (from portfolio analytics)  
// - Intelligence accuracy bar chart (cross-session summary)
// - Win/loss distribution histogram (historical data)

// ❌ Never use Recharts for:
// - Equity curves (use uPlot)
// - Live P&L over time (use TradingView Lightweight Charts)
// - Any chart that updates during a live session
```

---

## Motion & Animation

**Principles:**
- Motion communicates state changes (not decoration)
- P&L updates flash briefly (200ms) to draw attention
- Position state transitions animate (badge slides from one state to next)
- Intelligence arrival animates into the skill card
- Never animate on reduced motion preference

```css
/* P&L flash on update */
@keyframes pnl-flash-green { 0%, 100% { background: transparent; } 50% { background: rgba(34,197,94,0.15); } }
@keyframes pnl-flash-red   { 0%, 100% { background: transparent; } 50% { background: rgba(239,68,68,0.15); } }
```

**Framer Motion defaults:**
```js
const springConfig = { type: "spring", stiffness: 300, damping: 30 }
const fadeIn = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.15 } }
```

---

## Accessibility

- Minimum contrast: 4.5:1 for body text, 3:1 for large text and UI components
- Never use color alone to convey meaning — always pair with icon or text label
- All interactive elements: visible focus ring (--color-accent, 2px offset)
- SSE-updated values: `aria-live="polite"` on container
- P&L cells: `aria-atomic="true"` so screen readers read the whole updated value
- Modals: trap focus, Escape closes
- Keyboard navigation: all actions reachable via Tab + Enter/Space
