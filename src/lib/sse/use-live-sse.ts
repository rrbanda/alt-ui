"use client"

/**
 * Typed SSE hook wrappers for the Live Session Monitor feature.
 *
 * Both hooks wrap useSSEStream (src/lib/sse/use-sse-stream.ts) and add:
 *   - Zod-validated event payloads
 *   - Named callbacks matching the Live Session Monitor spec
 *   - Correct URLs and event-type filtering per docs/specs/live-session.md §2.2–2.3
 *
 * Auth note:
 *   Live stream (/api/v1/live/stream): Reader API Key — backendReaderApi.sseUrl()
 *     The key is passed as ?api_key=<key> query param for EventSource compatibility.
 *     Auth query-param injection is handled by the backend client's sseUrl() method.
 *   Intel stream (/v1/session/stream): AGI Bearer token — agiApi.sseHeaders()
 *     Authorization: Bearer is passed via fetch-event-source custom headers.
 */

import { useCallback } from "react"
import { useQueryClient } from "@tanstack/react-query"

import { useSSEStream } from "@/lib/sse/use-sse-stream"
import { backendReaderApi, agiApi } from "@/lib/api/client"
import { cfg } from "@/lib/env"
import { useSessionStore } from "@/lib/stores/session-store"
import { useIntelStore } from "@/lib/stores/intel-store"
import {
  LiveUpdateDataSchema,
  type LiveUpdateData,
} from "@/lib/api/schemas/live-session"
import {
  orbTradesQueryKey,
} from "@/lib/api/hooks/use-live-session"

// ─── Live Stream (Primary SSE) ────────────────────────────────────────────────
// GET /api/v1/live/stream — Reader API Key
//
// Backend emits a single "update" event with a combined account + positions payload.
// The hook dispatches internally to onAccountUpdate / onPositionUpdate callbacks.

const LIVE_STREAM_EVENT_TYPES = ["update", "heartbeat"] as const

export interface UseLiveStreamCallbacks {
  /**
   * Called on every "update" event with the account block.
   * Write values to DOM refs (Tier 1) — do not trigger React state here.
   */
  onAccountUpdate?: (data: LiveUpdateData["account"]) => void

  /**
   * Called on every "update" event for each position in the positions array.
   * Write unrealized_pnl to DOM refs (Tier 1).
   * When a position transitions to CLOSED (detected by comparing orb_state from
   * the trades poll), invalidate orbTradesQueryKey for a Tier 3 refresh.
   */
  onPositionUpdate?: (positions: LiveUpdateData["positions"], totalUnrealized: number) => void
}

export interface UseLiveStreamOptions extends UseLiveStreamCallbacks {
  enabled?: boolean
}

/**
 * Typed wrapper for the live SSE stream (/api/v1/live/stream).
 *
 * Backend emits one "update" event type combining account state and all open
 * positions. This hook parses it, updates Zustand liveStreamStatus, and
 * dispatches to the provided callbacks for DOM ref updates.
 */
export function useLiveStream({
  onAccountUpdate,
  onPositionUpdate,
  enabled = true,
}: UseLiveStreamOptions = {}) {
  const queryClient = useQueryClient()
  const { setLiveStreamStatus } = useSessionStore()

  const handleEvent = useCallback(
    (event: { type: string; data: unknown }) => {
      const now = new Date().toISOString()

      if (event.type === "heartbeat") {
        setLiveStreamStatus("OPEN", now)
        return
      }

      if (event.type === "update") {
        const result = LiveUpdateDataSchema.safeParse(event.data)
        if (!result.success) return

        setLiveStreamStatus("OPEN", now)
        const { account, positions, total_unrealized_pnl } = result.data

        // Dispatch account block to caller for DOM ref updates
        onAccountUpdate?.(account)

        // Dispatch positions array; caller writes unrealized_pnl to per-position DOM refs
        onPositionUpdate?.(positions, total_unrealized_pnl)

        // Invalidate trades cache so closed positions appear in the blotter.
        // The Zod-validated positions list is ground truth for open state;
        // if a symbol that was open is no longer in positions, it closed.
        queryClient.invalidateQueries({ queryKey: orbTradesQueryKey })
      }
    },
    [onAccountUpdate, onPositionUpdate, queryClient, setLiveStreamStatus]
  )

  const result = useSSEStream({
    url: backendReaderApi.sseUrl("/api/v1/live/stream"),
    headers: backendReaderApi.sseHeaders(),
    eventTypes: [...LIVE_STREAM_EVENT_TYPES],
    onEvent: handleEvent,
    onOpen: () => {
      setLiveStreamStatus("OPEN", new Date().toISOString())
    },
    onError: () => {
      setLiveStreamStatus("ERROR")
    },
    enabled,
    initialRetryMs: 1_000,
    maxRetryMs: 30_000,
  })

  return result
}

// ─── Intel Stream (Intelligence SSE) ─────────────────────────────────────────
// GET /v1/session/stream?strategy_id=<id> (alt-agi — AGI Bearer token)
//
// AGI emits: intelligence_published, pipeline_started, pipeline_step_started,
// pipeline_step_complete, pipeline_complete, pipeline_error,
// generation_started, generation_complete, heartbeat.
//
// No signal_event or phase_change — signals come from the backend stream;
// phase changes come from worker-status polling.

const INTEL_STREAM_EVENT_TYPES = [
  "intelligence_published",
  "pipeline_complete",
  "pipeline_error",
  "heartbeat",
] as const

export interface UseIntelStreamCallbacks {
  /**
   * Called on "intelligence_published" — a pipeline finished and new intelligence
   * data is available. Invalidates intel-export query cache (Tier 3).
   */
  onIntelligencePublished?: () => void

  /** Called on "pipeline_error" — the AGI pipeline failed for this session. */
  onPipelineError?: () => void
}

export interface UseIntelStreamOptions extends UseIntelStreamCallbacks {
  /** strategy_id passed as ?strategy_id=<id>. Sourced from useIntelCurrentSession or cfg. */
  strategyId?: string
  enabled?: boolean
}

/**
 * Typed wrapper for the AGI intelligence SSE stream (/v1/session/stream).
 *
 * Connection drop is non-urgent: signals remain available via 10s polling of
 * /api/v1/intelligence-export/signals. Status drives a compact chip in the
 * status bar, not a full-width banner.
 */
export function useIntelStream({
  strategyId = cfg.strategyId,
  onIntelligencePublished,
  onPipelineError,
  enabled = true,
}: UseIntelStreamOptions = {}) {
  const queryClient = useQueryClient()
  const { setSseStatus } = useIntelStore()

  const streamUrl = `${agiApi.sseUrl("/v1/session/stream")}?strategy_id=${encodeURIComponent(strategyId)}`

  const handleEvent = useCallback(
    (event: { type: string; data: unknown }) => {
      if (event.type === "heartbeat") {
        return
      }

      if (event.type === "intelligence_published" || event.type === "pipeline_complete") {
        // New intelligence data available — invalidate intel-export cache (Tier 3).
        queryClient.invalidateQueries({ queryKey: ["intel-export"] })
        onIntelligencePublished?.()
        return
      }

      if (event.type === "pipeline_error") {
        onPipelineError?.()
        return
      }
    },
    [onIntelligencePublished, onPipelineError, queryClient]
  )

  const result = useSSEStream({
    url: streamUrl,
    headers: agiApi.sseHeaders(),
    eventTypes: [...INTEL_STREAM_EVENT_TYPES],
    onEvent: handleEvent,
    onOpen: () => {
      setSseStatus("OPEN", new Date().toISOString())
    },
    onError: () => {
      setSseStatus("ERROR")
    },
    enabled: enabled && Boolean(strategyId),
    initialRetryMs: cfg.sseIntervalS * 1_000,
    maxRetryMs: 30_000,
  })

  return result
}
