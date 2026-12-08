"use client"

import { useEffect, useRef, useState } from "react"
import { ChevronRight, Sun, Moon } from "lucide-react"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { cn } from "@/lib/utils"
import { cfg } from "@/lib/env"

type MarketStatus = "open" | "closed"

function MarketClock() {
  const [time, setTime] = useState("")
  const [status, setStatus] = useState<MarketStatus>("closed")
  const [nextEvent, setNextEvent] = useState<string | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    function update() {
      const now = new Date()
      const etTime = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }))
      const totalMinutes = etTime.getHours() * 60 + etTime.getMinutes()

      setTime(
        etTime.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
        })
      )

      const [openH, openM] = cfg.marketOpenEt.split(":").map(Number)
      const [closeH, closeM] = cfg.marketCloseEt.split(":").map(Number)
      const isWeekday = etTime.getDay() >= 1 && etTime.getDay() <= 5
      const marketOpen = openH * 60 + openM
      const marketClose = closeH * 60 + closeM

      if (!isWeekday || totalMinutes < marketOpen || totalMinutes >= marketClose) {
        setStatus("closed")
        setNextEvent(null)
        return
      }

      setStatus("open")
      const msToClose =
        new Date(etTime.getFullYear(), etTime.getMonth(), etTime.getDate(), closeH, closeM, 0).getTime() -
        etTime.getTime()
      const secsToClose = Math.max(0, Math.floor(msToClose / 1000))
      const hours = Math.floor(secsToClose / 3600)
      const minutes = Math.floor((secsToClose % 3600) / 60)
      const seconds = secsToClose % 60
      setNextEvent(
        `closes in ${hours > 0 ? `${hours}:` : ""}${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
      )
    }

    update()
    intervalRef.current = setInterval(update, 1000)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [])

  return (
    <div className="flex items-center gap-2 rounded-md border border-border/50 bg-background px-2.5 py-1">
      <span className={cn("h-1.5 w-1.5 rounded-full", status === "open" ? "live-dot" : "bg-zinc-600")} />
      <span className="mono text-xs text-foreground">{time}</span>
      {nextEvent && <span className="text-xs text-muted-foreground">{nextEvent}</span>}
      {status === "closed" && <span className="text-xs text-muted-foreground">ET · closed</span>}
    </div>
  )
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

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

export function TopBar() {
  const pathname = usePathname()
  const page = pathname.startsWith("/names") ? "Names" : "Session"
  return (
    <header className="flex h-12 items-center justify-between border-b border-border bg-background px-4">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-sm">
        <span className="font-medium text-muted-foreground/60">ALT</span>
        <ChevronRight className="h-3 w-3 text-muted-foreground/40" />
        <span className="font-medium text-foreground">{page}</span>
      </nav>
      <MarketClock />
      <ThemeToggle />
    </header>
  )
}
