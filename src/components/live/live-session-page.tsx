"use client"

import { useRef, useCallback, useEffect } from "react"
import { motion } from "framer-motion"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { useQueryClient } from "@tanstack/react-query"

import {
  useWorkerStatus,
  useLiveAccount,
  useOrbSession,
  useOrbTrades,
  useOrbCandidates,
  useLivePositions,
  useIntelCurrentSession,
  useIntelSignals,
  intelSignalsQueryKey,
} from "@/lib/api/hooks/use-live-session"
import { useLiveStream, useIntelStream } from "@/lib/sse/use-live-sse"
import { useSessionStore } from "@/lib/stores/session-store"
import { formatPnl, pnlClass } from "@/lib/format"
import type { LiveUpdateData } from "@/lib/api/schemas/live-session"

import { SessionStatusBar, type StatusBarHandle } from "./session-status-bar"
import { SSEConnectionBanner } from "./sse-connection-banner"
import { CandidatePanel } from "./candidate-panel"
import { PositionsPanel, type RegisterPnlRef } from "./positions-panel"
import { BlotterPanel } from "./blotter-panel"
import { SignalFeedPanel } from "./signal-feed-panel"
import { SessionSummaryCard } from "./session-summary-card"

// ─── Main Page Component ──────────────────────────────────────────────────────

export function LiveSessionPage() {
  const queryClient = useQueryClient()

  // Check prefers-reduced-motion (safe on client only)
  const prefersReduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches

  // ─── Zustand store ──────────────────────────────────────────────────────────
  const {
    phase,
    nextPhaseAt,
    liveStreamStatus,
    liveStreamLastEventAt,
    intelStreamStatus,
    positions,
    setPhase,
  } = useSessionStore()

  // ─── TanStack Query hooks ───────────────────────────────────────────────────
  const { data: workerStatus, isLoading: workerLoading } = useWorkerStatus()
  const { data: accountData } = useLiveAccount()
  const {
    data: orbSession,
    isLoading: sessionLoading,
    isError: sessionError,
  } = useOrbSession()
  const {
    data: tradesData,
    isLoading: tradesLoading,
    isError: tradesError,
  } = useOrbTrades()
  const {
    data: candidatesData,
    isLoading: candidatesLoading,
    isError: candidatesError,
  } = useOrbCandidates()
  const { data: alpacaPositionsData } = useLivePositions()
  const { data: intelSession } = useIntelCurrentSession()
  const {
    data: signalsData,
    isLoading: signalsLoading,
    isError: signalsError,
  } = useIntelSignals(intelSession?.session_id)

  // ─── Sync workerStatus → Zustand ───────────────────────────────────────────
  useEffect(() => {
    if (workerStatus) {
      setPhase(workerStatus.phase, workerStatus.next_event_at ?? null)
    }
  }, [workerStatus, setPhase])

  // ─── Tier 1 DOM refs ────────────────────────────────────────────────────────

  const statusBarRef = useRef<StatusBarHandle>(null)
  const positionPnlRefsMap = useRef<Map<string, HTMLSpanElement>>(new Map())

  const registerPnlRef: RegisterPnlRef = useCallback(
    (symbol: string, el: HTMLSpanElement | null) => {
      if (el) {
        positionPnlRefsMap.current.set(symbol, el)
      } else {
        positionPnlRefsMap.current.delete(symbol)
      }
    },
    []
  )

  // ─── SSE position update handler ────────────────────────────────────────────

  const handlePositionUpdate = useCallback(
    (positions: LiveUpdateData["positions"], _totalUnrealized: number) => {
      for (const pos of positions) {
        const el = positionPnlRefsMap.current.get(pos.symbol)
        if (el) {
          const prevPnl = parseFloat(el.dataset.prevPnl ?? "0")
          const newPnl = pos.unrealized_pnl
          el.textContent = formatPnl(newPnl)
          el.className = `font-mono text-[13px] font-semibold ${pnlClass(newPnl)}`
          el.dataset.prevPnl = String(newPnl)
          el.classList.remove("flash-up", "flash-down")
          void el.offsetWidth
          if (newPnl > prevPnl) el.classList.add("flash-up")
          else if (newPnl < prevPnl) el.classList.add("flash-down")
        }
      }
    },
    []
  )

  // ─── SSE hooks ──────────────────────────────────────────────────────────────
  const { reconnect: reconnectLive } = useLiveStream({
    onAccountUpdate: (data) => {
      statusBarRef.current?.updateAccount(data)
    },
    onPositionUpdate: handlePositionUpdate,
    enabled: phase !== "session_closed",
  })

  useIntelStream({
    strategyId: intelSession?.strategy_id,
    enabled: Boolean(intelSession?.strategy_id) && phase !== "session_closed",
  })

  // ─── Derived values ──────────────────────────────────────────────────────────
  const handleSignalRetry = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: intelSignalsQueryKey })
  }, [queryClient])

  const signals = signalsData?.signals ?? []
  const signalCount = signals.length

  // ─── Entrance animation config ──────────────────────────────────────────────
  const statusBarAnimation = prefersReduced
    ? {}
    : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.2 } }

  const panelsAnimation = prefersReduced
    ? {}
    : {
        initial: { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.35, delay: 0.1 },
      }

  const feedAnimation = prefersReduced
    ? {}
    : {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        transition: { duration: 0.2, delay: 0.5 },
      }

  return (
    <div className="flex h-full flex-col">
      {/* Status bar */}
      <motion.div {...statusBarAnimation}>
        <SessionStatusBar
          ref={statusBarRef}
          workerStatus={workerStatus ?? null}
          accountData={accountData ?? null}
          isLoading={workerLoading}
        />
      </motion.div>

      {/* SSE connection banners */}
      <SSEConnectionBanner
        status={liveStreamStatus}
        lastEventAt={liveStreamLastEventAt}
        onRetry={reconnectLive}
      />

      {/* Main content — responsive layout */}
      <motion.div className="flex flex-1 flex-col overflow-hidden" {...panelsAnimation}>
        {/* Desktop: 3-column layout (≥1280px) */}
        <div className="hidden h-full xl:flex xl:flex-row xl:overflow-hidden">
          <div className="flex-[38] overflow-hidden">
            <CandidatePanel
              candidatesData={candidatesData}
              isLoading={candidatesLoading}
              isError={candidatesError}
              phase={phase}
              nextPhaseAt={nextPhaseAt}
              signals={signals}
            />
          </div>
          <div className="flex-[26] overflow-hidden">
            <PositionsPanel
              tradesData={tradesData}
              isLoading={tradesLoading}
              isError={tradesError}
              phase={phase}
              positions={positions}
              onRegisterPnlRef={registerPnlRef}
            />
          </div>
          <div className="flex-[36] overflow-hidden">
            <BlotterPanel
              tradesData={tradesData}
              isLoading={tradesLoading}
              isError={tradesError}
              signalCount={signalCount}
            />
          </div>
        </div>

        {/* Tablet: Tabs layout (768px–1279px) */}
        <div className="hidden h-full md:flex md:flex-col xl:hidden">
          <Tabs defaultValue="candidates" className="flex h-full flex-col">
            <TabsList variant="line" className="shrink-0 px-4">
              <TabsTrigger value="candidates">Candidates</TabsTrigger>
              <TabsTrigger value="positions">Positions</TabsTrigger>
              <TabsTrigger value="blotter">Blotter</TabsTrigger>
            </TabsList>
            <TabsContent value="candidates" className="flex-1 overflow-hidden">
              <CandidatePanel
                candidatesData={candidatesData}
                isLoading={candidatesLoading}
                isError={candidatesError}
                phase={phase}
                nextPhaseAt={nextPhaseAt}
                signals={signals}
              />
            </TabsContent>
            <TabsContent value="positions" className="flex-1 overflow-y-auto">
              <PositionsPanel
                tradesData={tradesData}
                isLoading={tradesLoading}
                isError={tradesError}
                phase={phase}
                positions={positions}
                onRegisterPnlRef={registerPnlRef}
                alpacaPositions={alpacaPositionsData?.positions}
              />
              <div className="p-4">
                <SessionSummaryCard
                  sessionData={orbSession}
                  isLoading={sessionLoading}
                  isError={sessionError}
                  phase={phase}
                />
              </div>
            </TabsContent>
            <TabsContent value="blotter" className="flex-1 overflow-hidden">
              <BlotterPanel
                tradesData={tradesData}
                isLoading={tradesLoading}
                isError={tradesError}
                signalCount={signalCount}
              />
            </TabsContent>
          </Tabs>
        </div>

        {/* Mobile: Stacked (<768px) */}
        <div className="flex flex-col overflow-y-auto md:hidden">
          <div className="p-3">
            <SessionSummaryCard
              sessionData={orbSession}
              isLoading={sessionLoading}
              isError={sessionError}
              phase={phase}
            />
          </div>
          <div className="border-t border-[#2a2a30]">
            <PositionsPanel
              tradesData={tradesData}
              isLoading={tradesLoading}
              isError={tradesError}
              phase={phase}
              positions={positions}
              onRegisterPnlRef={registerPnlRef}
            />
          </div>
        </div>
      </motion.div>

      {/* Below-fold: Session summary + Signal feed (desktop) */}
      <motion.div {...feedAnimation}>
        <div className="hidden border-t border-[#2a2a30] xl:flex">
          <div className="w-80 shrink-0 p-4">
            <SessionSummaryCard
              sessionData={orbSession}
              isLoading={sessionLoading}
              isError={sessionError}
              phase={phase}
            />
          </div>
          <div className="flex-1">
            <SignalFeedPanel
              signalsData={signalsData}
              isLoading={signalsLoading}
              isError={signalsError}
              phase={phase}
              intelStreamStatus={intelStreamStatus}
              onRetry={handleSignalRetry}
            />
          </div>
        </div>

        {/* Signal feed — tablet */}
        <div className="hidden md:block xl:hidden">
          <SignalFeedPanel
            signalsData={signalsData}
            isLoading={signalsLoading}
            isError={signalsError}
            phase={phase}
            intelStreamStatus={intelStreamStatus}
            onRetry={handleSignalRetry}
          />
        </div>
      </motion.div>
    </div>
  )
}
