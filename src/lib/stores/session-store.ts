/**
 * Zustand store for Live Session Monitor cross-component state.
 *
 * Defined in docs/specs/live-session.md Appendix A.
 * This file owns the minimum shape required by the API hooks layer
 * (phase-aware polling). The full store — including actions, SSE status,
 * and position updates — will be expanded when the LiveSessionPage
 * component tree is built.
 *
 * Data update tiers (spec §7):
 *   Tier 1 — DOM refs   : equity, unrealized_pnl (no React re-render)
 *   Tier 2 — Zustand    : phase, position state badges, SSE connection state
 *   Tier 3 — TanStack Q : polling & cache invalidation for structural data
 */

import { create } from "zustand"
import type { WorkerPhase, OrbState } from "@/lib/api/schemas/live-session"

// ─── Types ────────────────────────────────────────────────────────────────────

/** SSE connection lifecycle states (spec §4.1). */
export type LiveStreamStatus =
  | "CONNECTING"
  | "OPEN"
  | "STALE"
  | "RECONNECTING"
  | "ERROR"
  | "terminal"

export type IntelStreamStatus =
  | "CONNECTING"
  | "OPEN"
  | "RECONNECTING"
  | "ERROR"
  | "terminal"

/** A live position record — holds the state badge value updated via SSE (Tier 2). */
export interface LivePositionRecord {
  symbol: string
  state: OrbState
}

// ─── Store Interface ──────────────────────────────────────────────────────────

interface SessionStore {
  // Worker phase (from worker-status polling — stored for phase badges + polling intervals)
  phase: WorkerPhase | null
  nextPhaseAt: string | null
  workerId: string | null
  tradingMode: "paper" | "live" | null

  // SSE connection states (drive SSEConnectionBanner visibility)
  liveStreamStatus: LiveStreamStatus
  liveStreamLastEventAt: string | null
  intelStreamStatus: IntelStreamStatus

  // Open position states (Tier 2 — P&L values stay in DOM refs)
  positions: LivePositionRecord[]

  // ─── Actions ───────────────────────────────────────────────────────────────

  setPhase: (phase: WorkerPhase, nextPhaseAt: string | null) => void
  setWorkerMeta: (workerId: string, tradingMode: "paper" | "live") => void
  setLiveStreamStatus: (status: LiveStreamStatus, lastEventAt?: string) => void
  setIntelStreamStatus: (status: IntelStreamStatus) => void
  updatePositionState: (symbol: string, state: OrbState) => void
  setPositions: (positions: LivePositionRecord[]) => void
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useSessionStore = create<SessionStore>()((set) => ({
  phase: null,
  nextPhaseAt: null,
  workerId: null,
  tradingMode: null,

  liveStreamStatus: "CONNECTING",
  liveStreamLastEventAt: null,
  intelStreamStatus: "CONNECTING",

  positions: [],

  setPhase: (phase, nextPhaseAt) => set({ phase, nextPhaseAt }),

  setWorkerMeta: (workerId, tradingMode) => set({ workerId, tradingMode }),

  setLiveStreamStatus: (status, lastEventAt) =>
    set((s) => ({
      liveStreamStatus: status,
      liveStreamLastEventAt: lastEventAt ?? s.liveStreamLastEventAt,
    })),

  setIntelStreamStatus: (status) => set({ intelStreamStatus: status }),

  updatePositionState: (symbol, state: OrbState) =>
    set((s) => ({
      positions: s.positions.map((p) =>
        p.symbol === symbol ? { ...p, state } : p
      ),
    })),

  setPositions: (positions) => set({ positions }),
}))
