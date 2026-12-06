/**
 * Zustand store for Intelligence Hub cross-component state.
 *
 * Defined in docs/specs/intelligence-hub.md Appendix A.
 *
 * Data update tiers (spec §7):
 *   Tier 1 — Zustand (skillOverrides)  : skill chip status from SSE events (no full refetch)
 *   Tier 2 — TanStack Query invalidation: session-today / pipeline-status after SSE events
 *   Tier 3 — TanStack Query polling    : pipeline-runs and generating (5s, while is_running)
 *
 * Page modes:
 *   "today"      — SSE connected, pipeline trigger visible, session/today query active
 *   "historical" — SSE closed, trigger hidden, session/history query active
 *
 * Evidence drawer:
 *   selectedSymbol / drawerOpen drive the EvidenceDrawer (Radix Sheet).
 *   Closing the drawer does NOT clear selectedSymbol — allows re-open with same context.
 */

import { create } from "zustand"

// ─── Types ────────────────────────────────────────────────────────────────────

export type PageMode = "today" | "historical"

/** SSE connection lifecycle states (spec §4.1). */
export type IntelSSEStatus =
  | "IDLE"
  | "CONNECTING"
  | "OPEN"
  | "STALE"
  | "RECONNECTING"
  | "ERROR"
  | "terminal"

/** Per-skill status as driven by Tier 1 SSE events. */
export type SkillStatus = "complete" | "running" | "pending" | "error"

export interface SkillOverride {
  status: SkillStatus
  completedAt?: string
  errorMessage?: string
}

// ─── Store Interface ──────────────────────────────────────────────────────────

interface IntelStore {
  // ── Page mode ──────────────────────────────────────────────────────────────
  /** "today" = live mode with SSE; "historical" = browsing a past session. */
  pageMode: PageMode
  /** Selected session date in "YYYY-MM-DD" format; null means today. */
  selectedDate: string | null

  // ── SSE connection state ───────────────────────────────────────────────────
  sseStatus: IntelSSEStatus
  /** ISO timestamp of the last SSE event received — drives "Last updated" display. */
  sseLastEventAt: string | null

  // ── Evidence drawer ────────────────────────────────────────────────────────
  /** Ticker symbol currently shown in the EvidenceDrawer; null when no selection. */
  selectedSymbol: string | null
  drawerOpen: boolean

  // ── Pipeline skill statuses (Tier 1 — from SSE events) ────────────────────
  /**
   * Surgical per-skill overrides from SSE events.
   * Keyed by skill name: "market-regime", "catalyst-research", "opportunity-ranking", etc.
   * When an override exists, it takes precedence over the value from session/today.
   * Cleared when the pipeline transitions from running to idle (new session).
   */
  skillOverrides: Record<string, SkillOverride>

  // ── Pipeline run state ─────────────────────────────────────────────────────
  /**
   * Whether the pipeline is actively running.
   * Drives refetchInterval for usePipelineRuns and useGeneratingStatus.
   * Set to true via SSE pipeline_started or POST /v1/pipeline/trigger success.
   * Set to false via SSE pipeline_complete or pipeline_error.
   */
  pipelineIsRunning: boolean

  // ── Actions ────────────────────────────────────────────────────────────────

  /**
   * Switch page mode. When switching to "historical", pass the selected date.
   * When switching to "today", date is undefined and selectedDate is cleared.
   * Side effect: SSE stream must be opened/closed by the page component.
   */
  setPageMode: (mode: PageMode, date?: string) => void

  /** Directly update selected date without changing mode. */
  setSelectedDate: (date: string | null) => void

  /** Update SSE connection state; optionally record the timestamp of the last event. */
  setSseStatus: (status: IntelSSEStatus, lastEventAt?: string) => void

  /** Set the ticker symbol for the evidence drawer. */
  setSelectedSymbol: (symbol: string | null) => void

  /** Open the evidence drawer (use after setSelectedSymbol). */
  openDrawer: () => void

  /** Close the evidence drawer. Does NOT clear selectedSymbol. */
  closeDrawer: () => void

  /**
   * Update a single skill's status from an SSE event (Tier 1 surgical update).
   * @param skillName - Hyphenated skill name: "market-regime", "catalyst-research", etc.
   * @param status    - New status value.
   * @param meta      - Optional completedAt timestamp or errorMessage.
   */
  updateSkillStatus: (
    skillName: string,
    status: SkillStatus,
    meta?: { completedAt?: string; errorMessage?: string }
  ) => void

  /**
   * Clear all skill overrides. Called when a new pipeline run starts
   * so stale per-skill state from the previous run does not persist.
   */
  clearSkillOverrides: () => void

  /** Set pipelineIsRunning — drives polling intervals in hooks. */
  setPipelineRunning: (running: boolean) => void
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useIntelStore = create<IntelStore>()((set) => ({
  // Initial state
  pageMode: "today",
  selectedDate: null,

  sseStatus: "IDLE",
  sseLastEventAt: null,

  selectedSymbol: null,
  drawerOpen: false,

  skillOverrides: {},

  pipelineIsRunning: false,

  // Actions
  setPageMode: (mode, date) =>
    set({
      pageMode: mode,
      selectedDate: mode === "historical" ? (date ?? null) : null,
    }),

  setSelectedDate: (date) => set({ selectedDate: date }),

  setSseStatus: (status, lastEventAt) =>
    set((s) => ({
      sseStatus: status,
      sseLastEventAt: lastEventAt ?? s.sseLastEventAt,
    })),

  setSelectedSymbol: (symbol) => set({ selectedSymbol: symbol }),

  openDrawer: () => set({ drawerOpen: true }),

  closeDrawer: () => set({ drawerOpen: false }),

  updateSkillStatus: (skillName, status, meta) =>
    set((s) => ({
      skillOverrides: {
        ...s.skillOverrides,
        [skillName]: {
          status,
          completedAt: meta?.completedAt ?? s.skillOverrides[skillName]?.completedAt,
          errorMessage: meta?.errorMessage ?? s.skillOverrides[skillName]?.errorMessage,
        },
      },
    })),

  clearSkillOverrides: () => set({ skillOverrides: {} }),

  setPipelineRunning: (running) => set({ pipelineIsRunning: running }),
}))
