"use client"

/**
 * TanStack Query v5 hooks for the Intelligence Hub feature.
 *
 * All hooks use agiApi (Bearer token auth — alt-agi at http://localhost:8090).
 * Schemas verified against actual alt-agi routes (audit: 2026-12-05).
 *
 * Query key hierarchy (Appendix B):
 *   ["agi", "session-today", strategyId, environment]
 *   ["agi", "session-history", strategyId, sessionDate]
 *   ["agi", "session-dates", strategyId]
 *   ["agi", "intelligence", recordId]
 *   ["agi", "intelligence-generating"]
 *   ["agi", "pipeline-status"]
 *   ["agi", "pipeline-runs"]
 *
 * Important: The token cache for agiApi populates after the first API call.
 * useSessionToday (or usePipelineStatus) should mount first so the SSE
 * sseHeaders() call that follows has a cached token available.
 *
 * Pipeline trigger note: POST /v1/pipeline/trigger takes NO request body.
 * The spec described a {strategy_id, environment} body — that was incorrect.
 * The endpoint accepts an optional session_date query param only.
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { agiApi, type ApiError } from "@/lib/api/client"
import { cfg } from "@/lib/env"
import { useIntelStore } from "@/lib/stores/intel-store"
import {
  SessionTodaySchema,
  SessionHistorySchema,
  SessionDatesResponseSchema,
  PipelineStatusSchema,
  PipelineRunsResponseSchema,
  GeneratingStatusSchema,
  PipelineTriggerResponseSchema,
  IntelligenceRecordSchema,
  type SessionToday,
  type SessionHistory,
  type SessionDatesResponse,
  type PipelineStatus,
  type PipelineRunsResponse,
  type GeneratingStatus,
  type PipelineTriggerResponse,
  type IntelligenceRecord,
} from "@/lib/api/schemas/intelligence-hub"

// ─── Query Key Constants ───────────────────────────────────────────────────────

export const sessionTodayQueryKey = (strategyId: string, environment: string) =>
  ["agi", "session-today", strategyId, environment] as const

export const sessionHistoryQueryKey = (strategyId: string, sessionDate: string) =>
  ["agi", "session-history", strategyId, sessionDate] as const

export const sessionDatesQueryKey = (strategyId: string) =>
  ["agi", "session-dates", strategyId] as const

export const intelligenceRecordQueryKey = (recordId: string) =>
  ["agi", "intelligence", recordId] as const

export const generatingStatusQueryKey = ["agi", "intelligence-generating"] as const

export const pipelineStatusQueryKey = ["agi", "pipeline-status"] as const

export const pipelineRunsQueryKey = ["agi", "pipeline-runs"] as const

// ─── 2.1 Session Today ────────────────────────────────────────────────────────

/**
 * Primary hook for the Intelligence Hub page.
 * Fetches /v1/session/today on mount and after SSE-triggered invalidation.
 * No refetchInterval — SSE events trigger query invalidation (Tier 2 updates).
 *
 * Response structure note: data lives under data.skills[skillName].typed_output,
 * not as flat top-level keys. See schema for the actual response shape.
 */
export function useSessionToday() {
  const strategyId = cfg.strategyId
  const environment = cfg.environment

  return useQuery<SessionToday, ApiError>({
    queryKey: sessionTodayQueryKey(strategyId, environment),
    queryFn: async () => {
      const params = new URLSearchParams({
        strategy_id: strategyId,
        environment: environment,
      })
      const data = await agiApi.get(`/v1/session/today?${params.toString()}`)
      return SessionTodaySchema.parse(data)
    },
    staleTime: 60_000,
    retry: 3,
  })
}

// ─── 2.2 Session History ──────────────────────────────────────────────────────

/**
 * Fetches /v1/session/history for a past session date.
 * Only active when pageMode = "historical" and a date is selected.
 * staleTime is Infinity because historical intelligence records never change.
 */
export function useSessionHistory(sessionDate: string | null) {
  const strategyId = cfg.strategyId
  const environment = cfg.environment

  return useQuery<SessionHistory, ApiError>({
    queryKey: sessionHistoryQueryKey(strategyId, sessionDate ?? ""),
    queryFn: async () => {
      const params = new URLSearchParams({
        session_date: sessionDate!,
        strategy_id: strategyId,
        environment: environment,
      })
      const data = await agiApi.get(`/v1/session/history?${params.toString()}`)
      return SessionHistorySchema.parse(data)
    },
    enabled: Boolean(sessionDate),
    staleTime: Infinity,
    retry: 2,
  })
}

// ─── 2.3 Session Dates ────────────────────────────────────────────────────────

/**
 * Fetches available session dates for the date picker.
 * staleTime 5 minutes — new session dates appear infrequently.
 */
export function useSessionDates() {
  const strategyId = cfg.strategyId
  const environment = cfg.environment

  return useQuery<SessionDatesResponse, ApiError>({
    queryKey: sessionDatesQueryKey(strategyId),
    queryFn: async () => {
      const params = new URLSearchParams({
        strategy_id: strategyId,
        environment: environment,
      })
      const data = await agiApi.get(`/v1/session/dates?${params.toString()}`)
      return SessionDatesResponseSchema.parse(data)
    },
    staleTime: 5 * 60_000,
    retry: 1,
  })
}

// ─── 2.5 Intelligence Record (Evidence Drawer) ────────────────────────────────

/**
 * Fetches a single intelligence record by ID for the evidence drawer.
 * Only active when a record ID is provided (user opens the drawer).
 * staleTime 10 minutes — intelligence records are immutable once published.
 */
export function useIntelligenceRecord(recordId: string | null) {
  return useQuery<IntelligenceRecord, ApiError>({
    queryKey: intelligenceRecordQueryKey(recordId ?? ""),
    queryFn: async () => {
      const data = await agiApi.get(`/v1/intelligence/${encodeURIComponent(recordId!)}`)
      return IntelligenceRecordSchema.parse(data)
    },
    enabled: Boolean(recordId),
    staleTime: 10 * 60_000,
    retry: 1,
  })
}

// ─── 2.6 Generating Status ────────────────────────────────────────────────────

/**
 * Polls /v1/intelligence/generating every 5 seconds while pipeline is running.
 * Stops polling when is_running = false to avoid unnecessary AGI calls.
 *
 * NOTE: Generating entries use typed_output_type (not skill_name).
 * Map to skill name: MarketRegimeAssessment→market-regime, CandidateRanking→opportunity-ranking
 */
export function useGeneratingStatus() {
  const pipelineIsRunning = useIntelStore((s) => s.pipelineIsRunning)

  return useQuery<GeneratingStatus, ApiError>({
    queryKey: generatingStatusQueryKey,
    queryFn: async () => {
      const data = await agiApi.get("/v1/intelligence/generating")
      return GeneratingStatusSchema.parse(data)
    },
    staleTime: 3_000,
    refetchInterval: pipelineIsRunning ? 5_000 : false,
    retry: 0, // non-critical — elapsed time gracefully degrades if this fails
  })
}

// ─── 2.7 Pipeline Status ──────────────────────────────────────────────────────

/**
 * Fetches /v1/pipeline/status on mount.
 * Also invalidated by SSE pipeline_started / pipeline_complete events.
 * No continuous polling — SSE events are the primary update mechanism.
 *
 * NOTE: Response uses "running" (not "is_running") and has no "has_run_today".
 * Derive has_run_today by checking pipeline.last_run_session == today's date.
 */
export function usePipelineStatus() {
  return useQuery<PipelineStatus, ApiError>({
    queryKey: pipelineStatusQueryKey,
    queryFn: async () => {
      const data = await agiApi.get("/v1/pipeline/status")
      return PipelineStatusSchema.parse(data)
    },
    staleTime: 15_000,
    retry: 1,
  })
}

// ─── 2.9 Pipeline Runs ────────────────────────────────────────────────────────

/**
 * Polls /v1/pipeline/runs every 5 seconds while pipeline is running.
 * Stops polling when is_running = false (Tier 3 fallback for SSE).
 *
 * NOTE: Actual run entries use snapshot_id (not run_id) and steps is a dict
 * (not an array). The UI uses runs[0] for the most recent active run.
 */
export function usePipelineRuns() {
  const pipelineIsRunning = useIntelStore((s) => s.pipelineIsRunning)

  return useQuery<PipelineRunsResponse, ApiError>({
    queryKey: pipelineRunsQueryKey,
    queryFn: async () => {
      const data = await agiApi.get("/v1/pipeline/runs?limit=20")
      return PipelineRunsResponseSchema.parse(data)
    },
    staleTime: 3_000,
    refetchInterval: pipelineIsRunning ? 5_000 : false,
    retry: 0, // non-critical — per-step timeline shows "updating..." on failure
  })
}

// ─── 2.8 Pipeline Trigger ─────────────────────────────────────────────────────

/**
 * Mutation for POST /v1/pipeline/trigger.
 *
 * IMPORTANT: The actual endpoint takes NO request body — only an optional
 * session_date query param (defaults to today). The spec described a
 * {strategy_id, environment} body which was incorrect.
 *
 * On success (triggered: true): invalidates pipeline-status and starts polling.
 * On failure (triggered: false): throws an error with the reason from the response.
 * HTTP 409 (already running): caught and re-thrown with a user-visible message.
 *
 * Usage: const { mutateAsync, isPending } = useTriggerPipeline()
 *        await mutateAsync()  // call after user confirms the modal
 */
export function useTriggerPipeline() {
  const queryClient = useQueryClient()
  const setPipelineRunning = useIntelStore((s) => s.setPipelineRunning)

  return useMutation<PipelineTriggerResponse, ApiError, void>({
    mutationFn: async () => {
      // No body — the trigger endpoint uses today's UTC date by default.
      // Pass no session_date query param so the backend derives it from UTC now.
      const data = await agiApi.post<PipelineTriggerResponse>("/v1/pipeline/trigger")
      const result = PipelineTriggerResponseSchema.parse(data)

      if (!result.triggered) {
        // Backend returned 200 but reported not triggered (e.g. no snapshots found)
        const err = new Error(result.reason ?? "Pipeline could not be triggered") as ApiError
        throw err
      }

      return result
    },
    onSuccess: () => {
      // Transition pipeline state to running — drives polling hooks
      setPipelineRunning(true)
      queryClient.invalidateQueries({ queryKey: pipelineStatusQueryKey })
    },
  })
}

// ─── Cache Invalidation Helpers ───────────────────────────────────────────────

/**
 * Invalidates the session-today cache — called by SSE handlers on
 * intelligence_published and pipeline_complete events (Tier 2 updates).
 */
export function useInvalidateSessionToday() {
  const queryClient = useQueryClient()
  const strategyId = cfg.strategyId
  const environment = cfg.environment
  return () =>
    queryClient.invalidateQueries({
      queryKey: sessionTodayQueryKey(strategyId, environment),
    })
}

/**
 * Invalidates pipeline-status — called by SSE pipeline_started / pipeline_complete.
 */
export function useInvalidatePipelineStatus() {
  const queryClient = useQueryClient()
  return () =>
    queryClient.invalidateQueries({ queryKey: pipelineStatusQueryKey })
}
