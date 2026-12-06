"use client"

/**
 * TanStack Query hooks for the Live Session Monitor feature.
 *
 * All hooks use backendReaderApi (X-API-Key auth).
 * Schemas verified against actual alt-backend routes (audit: 2026-12-05).
 *
 * Note on gate_status: sourced from /api/v1/controls (Owner JWT) — not in
 * any of these hooks. Add a separate useGateStatus hook using backendApi
 * when the controls endpoint shape is confirmed.
 */

import { useQuery, useQueryClient } from "@tanstack/react-query"

import { backendReaderApi, type ApiError } from "@/lib/api/client"
import { useSessionStore } from "@/lib/stores/session-store"
import {
  WorkerStatusSchema,
  LiveAccountSchema,
  OrbSessionSchema,
  OrbTradesSchema,
  OrbCandidatesSchema,
  AlpacaPositionsSchema,
  IntelSnapshotEnvelopeSchema,
  IntelCurrentSessionSchema,
  IntelSignalsPayloadSchema,
  type WorkerStatus,
  type LiveAccount,
  type OrbSession,
  type OrbTrades,
  type OrbCandidates,
  type AlpacaPositions,
  type IntelCurrentSession,
  type IntelSignalsPayload,
} from "@/lib/api/schemas/live-session"

// ─── Query Key Constants ───────────────────────────────────────────────────────

export const workerStatusQueryKey = ["live", "worker-status"] as const
export const liveAccountQueryKey = ["live", "account"] as const
export const orbSessionQueryKey = ["live", "orb-session"] as const
export const orbTradesQueryKey = ["live", "orb-trades"] as const
export const orbCandidatesQueryKey = ["live", "orb-candidates"] as const
export const alpacaPositionsQueryKey = ["live", "positions"] as const
export const intelCurrentSessionQueryKey = ["intel-export", "current-session"] as const
export const intelSignalsQueryKey = ["intel-export", "signals"] as const

// ─── 2.1 Worker Status ────────────────────────────────────────────────────────

/**
 * Polls /api/v1/live/worker-status every 15 seconds.
 * Drives the phase badge, countdown, session P&L, and session stats chips.
 */
export function useWorkerStatus() {
  return useQuery<WorkerStatus, ApiError>({
    queryKey: workerStatusQueryKey,
    queryFn: async () => {
      const data = await backendReaderApi.get("/api/v1/live/worker-status")
      return WorkerStatusSchema.parse(data)
    },
    staleTime: 10_000,
    refetchInterval: 15_000,
    retry: 1,
  })
}

// ─── 2.4 Account ──────────────────────────────────────────────────────────────

/**
 * Fetches /api/v1/live/account on mount only.
 * Provides the initial equity snapshot; subsequent updates arrive via SSE.
 */
export function useLiveAccount() {
  return useQuery<LiveAccount, ApiError>({
    queryKey: liveAccountQueryKey,
    queryFn: async () => {
      const data = await backendReaderApi.get("/api/v1/live/account")
      return LiveAccountSchema.parse(data)
    },
    staleTime: 30_000,
    retry: 1,
  })
}

// ─── 2.5 ORB Session ──────────────────────────────────────────────────────────

/**
 * Polls /api/v1/live/orb/session every 15 seconds.
 * Drives session summary: stats.gross_pnl_usd, attempted/filled/stopped counts.
 */
export function useOrbSession() {
  return useQuery<OrbSession | null, ApiError>({
    queryKey: orbSessionQueryKey,
    queryFn: async () => {
      const data = await backendReaderApi.get("/api/v1/live/orb/session")
      // Backend returns {session: null, as_of} when no session is active
      if (!(data as Record<string, unknown>).session_id) return null
      return OrbSessionSchema.parse(data)
    },
    staleTime: 10_000,
    refetchInterval: 15_000,
    retry: 1,
  })
}

// ─── 2.6 ORB Trades ───────────────────────────────────────────────────────────

/**
 * Polls /api/v1/live/orb/trades every 15 seconds.
 * Also invalidated by the SSE "update" event when a position transitions to CLOSED.
 * Polling stops when phase is session_closed.
 */
export function useOrbTrades() {
  return useQuery<OrbTrades, ApiError>({
    queryKey: orbTradesQueryKey,
    queryFn: async () => {
      const data = await backendReaderApi.get("/api/v1/live/orb/trades")
      return OrbTradesSchema.parse(data)
    },
    staleTime: 10_000,
    refetchInterval: () => {
      const phase = useSessionStore.getState().phase
      if (phase === "session_closed") return false
      return 15_000
    },
    retry: 1,
  })
}

// ─── 2.6b Alpaca Positions ────────────────────────────────────────────────────

/**
 * Fetches /api/v1/live/positions every 30 seconds.
 * Returns ALL Alpaca positions (ORB + non-ORB residuals).
 * Used as off-market fallback when no ORB positions are open.
 */
export function useLivePositions() {
  return useQuery<AlpacaPositions, ApiError>({
    queryKey: alpacaPositionsQueryKey,
    queryFn: async () => {
      const data = await backendReaderApi.get("/api/v1/live/positions")
      return AlpacaPositionsSchema.parse(data)
    },
    staleTime: 20_000,
    refetchInterval: 30_000,
    retry: 1,
  })
}

// ─── 2.7 ORB Candidates ───────────────────────────────────────────────────────

/**
 * Polls /api/v1/live/orb/candidates with phase-aware interval.
 * - or_collection: 10s (data still arriving)
 * - monitoring:    30s (candidates frozen, infrequent changes)
 * - session_closed: polling stops
 */
export function useOrbCandidates() {
  return useQuery<OrbCandidates, ApiError>({
    queryKey: orbCandidatesQueryKey,
    queryFn: async () => {
      const data = await backendReaderApi.get("/api/v1/live/orb/candidates")
      return OrbCandidatesSchema.parse(data)
    },
    staleTime: 20_000,
    refetchInterval: () => {
      const phase = useSessionStore.getState().phase
      if (phase === "session_closed") return false
      if (phase === "or_collection") return 10_000
      return 30_000
    },
    retry: 1,
  })
}

// ─── 2.8 Intelligence Export — Current Session ────────────────────────────────

/**
 * Fetches /api/v1/intelligence-export/sessions/current on mount.
 * Response is a snapshot envelope — the queryFn unwraps context and payload.
 * Provides session_id (for signals query param) and strategy_id (for AGI SSE).
 */
export function useIntelCurrentSession() {
  return useQuery<IntelCurrentSession | null, ApiError>({
    queryKey: intelCurrentSessionQueryKey,
    queryFn: async () => {
      const raw = await backendReaderApi.get(
        "/api/v1/intelligence-export/sessions/current"
      )
      // Backend returns {session: null, phase, limitations} when no active session
      if (!(raw as Record<string, unknown>).snapshot_id) return null
      const envelope = IntelSnapshotEnvelopeSchema.parse(raw)
      const payload = envelope.payload as Record<string, unknown>
      return IntelCurrentSessionSchema.parse({
        session_id: payload.session_id,
        session_date: payload.session_date,
        strategy_id: envelope.context.strategy_id,
        phase: payload.phase,
        observed_at: envelope.observed_at,
      })
    },
    staleTime: 60_000,
    retry: 1,
  })
}

// ─── 2.9 Intelligence Export — Signals ────────────────────────────────────────

/**
 * Polls /api/v1/intelligence-export/signals every 10 seconds.
 * Requires session_id — sourced from useIntelCurrentSession().data?.session_id.
 * Response is a snapshot envelope — the queryFn unwraps payload.signals.
 * Polling stops when phase is session_closed.
 */
export function useIntelSignals(sessionId: string | undefined) {
  return useQuery<IntelSignalsPayload, ApiError>({
    queryKey: [...intelSignalsQueryKey, sessionId],
    queryFn: async () => {
      const raw = await backendReaderApi.get(
        `/api/v1/intelligence-export/signals?session_id=${encodeURIComponent(sessionId!)}`
      )
      const envelope = IntelSnapshotEnvelopeSchema.parse(raw)
      return IntelSignalsPayloadSchema.parse(envelope.payload)
    },
    enabled: Boolean(sessionId),
    staleTime: 8_000,
    refetchInterval: () => {
      const phase = useSessionStore.getState().phase
      if (phase === "session_closed") return false
      return 10_000
    },
    retry: 1,
  })
}

// ─── Cache Invalidation Helpers ───────────────────────────────────────────────

export function useInvalidateOrbTrades() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: orbTradesQueryKey })
}

export function useInvalidateIntelSignals() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: intelSignalsQueryKey })
}

export function useInvalidateWorkerStatus() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: workerStatusQueryKey })
}
