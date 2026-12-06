"use client"

import { useEffect, useRef, useState } from "react"
import { Bell, ChevronRight, Sun, Moon } from "lucide-react"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { cn } from "@/lib/utils"
import { cfg } from "@/lib/env"

type GateStatus = "OPEN" | "FROZEN" | "CLOSED"
type MarketStatus = "open" | "closed" | "pre" | "after"

const GATE_CONFIG: Record<GateStatus, { label: string; dotClass: string; textClass: string }> = {
  OPEN:   { label: "Open",   dotClass: "bg-green-500",  textClass: "gate-open" },
  FROZEN: { label: "Frozen", dotClass: "bg-amber-500",  textClass: "gate-frozen" },
  CLOSED: { label: "Closed", dotClass: "bg-red-500",    textClass: "gate-closed" },
}

function GateBadge({ status }: { status: GateStatus }) {
  const cfg = GATE_CONFIG[status]
  return (
    <div className="flex items-center gap-1.5 rounded-md border border-border/50 bg-background px-2.5 py-1">
      <span className={cn("h-1.5 w-1.5 rounded-full", cfg.dotClass)} />
      <span className={cn("text-xs font-medium", cfg.textClass)}>Gate {cfg.label}</span>
    </div>
  )
}

function MarketClock() {
  const [time, setTime] = useState("")
  const [status, setStatus] = useState<MarketStatus>("closed")
  const [nextEvent, setNextEvent] = useState<string | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    function update() {
      const now = new Date()
      const etTime = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }))
      const h = etTime.getHours()
      const m = etTime.getMinutes()
      const totalMinutes = h * 60 + m

      setTime(
        etTime.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        })
      )

      // Market hours from cfg (configurable via env — overridden by /api/v1/market/clock when available)
      const [openH, openM] = cfg.marketOpenEt.split(":").map(Number)
      const [closeH, closeM] = cfg.marketCloseEt.split(":").map(Number)
      const isWeekday = etTime.getDay() >= 1 && etTime.getDay() <= 5
      const marketOpen = openH * 60 + openM
      const marketClose = closeH * 60 + closeM

      if (!isWeekday || totalMinutes < marketOpen || totalMinutes >= marketClose) {
        setStatus("closed")
        setNextEvent(null)
      } else {
        setStatus("open")
        // Countdown to close
        const msToClose =
          new Date(etTime.getFullYear(), etTime.getMonth(), etTime.getDate(), closeH, closeM, 0).getTime() -
          etTime.getTime()
        const secsToClose = Math.max(0, Math.floor(msToClose / 1000))
        const h2 = Math.floor(secsToClose / 3600)
        const m2 = Math.floor((secsToClose % 3600) / 60)
        const s2 = secsToClose % 60
        setNextEvent(
          `closes in ${h2 > 0 ? `${h2}:` : ""}${String(m2).padStart(2, "0")}:${String(s2).padStart(2, "0")}`
        )
      }
    }

    update()
    intervalRef.current = setInterval(update, 1000)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [])

  return (
    <div className="flex items-center gap-2 rounded-md border border-border/50 bg-background px-2.5 py-1">
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "open" ? "live-dot" : "bg-zinc-600"
        )}
      />
      <span className="mono text-xs text-foreground">{time}</span>
      {nextEvent && (
        <span className="text-xs text-muted-foreground">{nextEvent}</span>
      )}
      {status === "closed" && (
        <span className="text-xs text-muted-foreground">ET · closed</span>
      )}
    </div>
  )
}

function Breadcrumb() {
  const pathname = usePathname()
  const segments = pathname.split("/").filter(Boolean)

  const labels: Record<string, string> = {
    live: "Live",
    intel: "Intelligence",
    intelligence: "Intelligence",
    market: "Market",
    portfolio: "Portfolio",
    performance: "Performance",
    wealth: "Wealth",
    controls: "Controls",
    tickets: "Tickets",
    audit: "Audit",
    chat: "Chat",
  }

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm">
      <span className="font-medium text-muted-foreground/60">ALT</span>
      {segments.map((seg, i) => (
        <span key={i} className="flex items-center gap-1">
          <ChevronRight className="h-3 w-3 text-muted-foreground/40" />
          <span
            className={cn(
              "font-medium",
              i === segments.length - 1 ? "text-foreground" : "text-muted-foreground"
            )}
          >
            {labels[seg] ?? seg}
          </span>
        </span>
      ))}
      {segments.length === 0 && (
        <span className="flex items-center gap-1">
          <ChevronRight className="h-3 w-3 text-muted-foreground/40" />
          <span className="font-medium text-foreground">Home</span>
        </span>
      )}
    </nav>
  )
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  // Avoid hydration mismatch — render after mount
  useEffect(() => setMounted(true), [])
  if (!mounted) return <div className="h-7 w-7" />

  const isDark = resolvedTheme === "dark"
  return (
    <button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Light mode" : "Dark mode"}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  )
}

interface TopBarProps {
  gateStatus?: GateStatus
  alertCount?: number
  sessionPnl?: number | null
}

export function TopBar({ gateStatus = "OPEN", alertCount = 0, sessionPnl = null }: TopBarProps) {
  return (
    <header className="flex h-12 items-center justify-between border-b border-border bg-background px-4">
      {/* Left — breadcrumb */}
      <Breadcrumb />

      {/* Center — market clock + gate */}
      <div className="flex items-center gap-2">
        <MarketClock />
        <GateBadge status={gateStatus} />
        {sessionPnl !== null && (
          <div
            className={cn(
              "mono rounded-md border border-border/50 bg-background px-2.5 py-1 text-xs font-semibold",
              sessionPnl >= 0 ? "pnl-positive" : "pnl-negative"
            )}
            title="Today's realized P&L"
          >
            {sessionPnl >= 0 ? "+" : ""}
            {sessionPnl.toFixed(2)}
          </div>
        )}
      </div>

      {/* Right — theme toggle + alerts */}
      <div className="flex items-center gap-1">
        <ThemeToggle />
        <button
          className="relative flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          aria-label={`${alertCount} alerts`}
        >
          <Bell className="h-4 w-4" />
          {alertCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-red-500 text-[9px] font-bold text-white">
              {alertCount > 9 ? "9+" : alertCount}
            </span>
          )}
        </button>
      </div>
    </header>
  )
}
