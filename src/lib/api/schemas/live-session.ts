/**
 * Zod schemas and inferred TypeScript types for the Live Session Monitor feature.
 *
 * All schemas verified against the actual alt-backend routes (audit: 2026-12-05).
 * Monetary values are z.number() unless the backend returns decimal strings.
 * Fields the backend may return as null use .nullable().
 */

import { z } from "zod"

// ─── Shared Enums ─────────────────────────────────────────────────────────────

export const WorkerPhaseSchema = z.enum([
  "pre_market",
  "or_collection",
  "monitoring",
  "awaiting_breakout",
  "eod_liquidation",
  "session_closed",
])
export type WorkerPhase = z.infer<typeof WorkerPhaseSchema>

/** Used for display only — sourced from /api/v1/controls (Owner JWT), not worker-status. */
export const GateStatusSchema = z.enum(["OPEN", "FROZEN", "CLOSED"])
export type GateStatus = z.infer<typeof GateStatusSchema>

/** ORB-specific position lifecycle state (backend field: orb_state). */
export const OrbStateSchema = z.enum([
  "CANDIDATE",
  "SUBMITTED",
  "FILLED",
  "PROTECTED",
  "EXITING",
  "CLOSED",
])
export type OrbState = z.infer<typeof OrbStateSchema>

export const IntelTierSchema = z.enum(["approved", "doubtful", "unranked"])
export type IntelTier = z.infer<typeof IntelTierSchema>

/** "unknown" included — backend may emit it for unusual exit paths. */
export const ExitReasonSchema = z.enum(["stopped", "target_hit", "eod", "unknown"])
export type ExitReason = z.infer<typeof ExitReasonSchema>

// ─── 2.1 Worker Status ────────────────────────────────────────────────────────
// GET /api/v1/live/worker-status (Reader API Key)

export const WorkerStatusSchema = z.object({
  phase: WorkerPhaseSchema,
  session_id: z.string().nullable(),
  session_date: z.string().nullable(),
  /** Readable label for the next phase event, e.g. "or_complete". */
  next_event: z.string().nullable(),
  /** ISO timestamp of the next event. Null when session_closed. */
  next_event_at: z.string().datetime().nullable(),
  /** Seconds until the next event. Null when session_closed. */
  next_event_in_seconds: z.number().nullable(),
  candidate_count: z.number(),
  positions_open: z.number(),
  positions_total: z.number(),
  market_open: z.boolean(),
  worker_alive: z.boolean(),
  last_active_at: z.string().datetime().nullable(),
  /** Realized session P&L in USD (signed). Updated by the backend worker. */
  session_pnl_usd: z.number(),
  session_stats: z.object({
    attempted: z.number(),
    filled: z.number(),
    stopped: z.number(),
    target_hit: z.number(),
    eod: z.number(),
  }),
})
export type WorkerStatus = z.infer<typeof WorkerStatusSchema>

// ─── 2.2 SSE — Live Stream ─────────────────────────────────────────────────
// GET /api/v1/live/stream (Reader API Key)
//
// Backend emits a single "update" event type (not separate per-entity events).
// Payload shape: { account: {...}, positions: [...], total_unrealized_pnl, as_of }

export const LiveStreamPositionSchema = z.object({
  symbol: z.string(),
  qty: z.number(),
  current_price: z.number(),
  unrealized_pnl: z.number(),
  unrealized_pnl_pct: z.number(),
})
export type LiveStreamPosition = z.infer<typeof LiveStreamPositionSchema>

export const LiveUpdateDataSchema = z.object({
  account: z.object({
    equity: z.number(),
    cash: z.number(),
    buying_power: z.number(),
    day_pnl: z.number(),
  }),
  positions: z.array(LiveStreamPositionSchema),
  total_unrealized_pnl: z.number(),
  as_of: z.string().datetime(),
})
export type LiveUpdateData = z.infer<typeof LiveUpdateDataSchema>

// ─── 2.3 SSE — Intelligence Stream (alt-agi) ──────────────────────────────
// GET /v1/session/stream?strategy_id=<id> (AGI Bearer token)
//
// AGI emits: intelligence_published, pipeline_started, pipeline_step_started,
// pipeline_step_complete, pipeline_complete, pipeline_error,
// generation_started, generation_complete, heartbeat.
// No signal_event or phase_change — those come from the backend stream.

export const IntelPublishedDataSchema = z.object({
  session_id: z.string().optional(),
  strategy_id: z.string().optional(),
})
export type IntelPublishedData = z.infer<typeof IntelPublishedDataSchema>

// ─── 2.4 Account ──────────────────────────────────────────────────────────────
// GET /api/v1/live/account (Reader API Key)

export const LiveAccountSchema = z.object({
  equity: z.number(),
  cash: z.number(),
  buying_power: z.number(),
  /** Day realized P&L in USD. */
  day_pnl: z.number(),
  portfolio_value: z.number().optional(),
  day_pnl_pct: z.number().optional(),
  daytrade_count: z.number().optional(),
  pattern_day_trader: z.boolean().optional(),
  account_number: z.string().optional(),
  status: z.string().optional(),
  as_of: z.string().datetime().optional(),
})
export type LiveAccount = z.infer<typeof LiveAccountSchema>

// ─── 2.5 ORB Session ──────────────────────────────────────────────────────────
// GET /api/v1/live/orb/session (Reader API Key)

export const OrbSessionStatsSchema = z.object({
  attempted: z.number(),
  filled: z.number(),
  stopped: z.number(),
  target_hit: z.number(),
  eod: z.number(),
  /** Realized session gross P&L in USD. */
  gross_pnl_usd: z.number(),
})
export type OrbSessionStats = z.infer<typeof OrbSessionStatsSchema>

export const OrbSessionSchema = z.object({
  session_id: z.string(),
  session_date: z.string(),
  /** ISO timestamp when the candidate list was frozen (null before freeze). */
  frozen_at: z.string().datetime().nullable(),
  universe_count: z.number(),
  candidate_count: z.number(),
  stats: OrbSessionStatsSchema,
  as_of: z.string().datetime(),
})
export type OrbSession = z.infer<typeof OrbSessionSchema>

// ─── 2.6 ORB Trades ───────────────────────────────────────────────────────────
// GET /api/v1/live/orb/trades (Reader API Key)

/** Currently open ORB position. unrealized_pnl comes from the SSE stream, not this endpoint. */
export const OpenPositionSchema = z.object({
  symbol: z.string(),
  /** ORB lifecycle state (backend field: orb_state). */
  orb_state: OrbStateSchema,
  avg_entry: z.number(),
  /** Null when no stop has been placed yet (e.g. SUBMITTED state). */
  stop_price: z.number().nullable(),
  qty: z.number(),
  submitted_at: z.string().nullable().optional(),
  filled_at: z.string().nullable().optional(),
})
export type OpenPosition = z.infer<typeof OpenPositionSchema>

export const ClosedTradeSchema = z.object({
  symbol: z.string(),
  state: z.string().optional(),
  qty: z.number(),
  avg_entry: z.number(),
  /** Null if the position was never fully exited (edge case). */
  avg_exit: z.number().nullable(),
  stop_price: z.number().nullable(),
  /** Null for CANCELED/REJECTED positions that never generated P&L. */
  realized_pnl_usd: z.number().nullable(),
  planned_risk_usd: z.number().optional(),
  /** realized_pnl_usd ÷ planned_risk_usd. Null when either value is missing. */
  risk_multiple: z.number().nullable(),
  hold_duration_minutes: z.number().nullable(),
  exit_reason: ExitReasonSchema,
  submitted_at: z.string().nullable().optional(),
  filled_at: z.string().nullable().optional(),
  closed_at: z.string().nullable(),
})
export type ClosedTrade = z.infer<typeof ClosedTradeSchema>

export const OrbTradesSchema = z.object({
  open_positions: z.array(OpenPositionSchema),
  /** Backend key is "trades", not "closed_trades". */
  trades: z.array(ClosedTradeSchema),
  /** Running sum of all closed trade realized_pnl_usd for this session. */
  session_pnl_usd: z.number(),
  count_closed: z.number().optional(),
  count_open: z.number().optional(),
  session_date: z.string().nullable().optional(),
  as_of: z.string().datetime().optional(),
})
export type OrbTrades = z.infer<typeof OrbTradesSchema>

// ─── 2.6b Alpaca Positions ────────────────────────────────────────────────────
// GET /api/v1/live/positions (Reader API Key)
// Returns ALL Alpaca positions, including non-ORB residuals.

export const AlpacaPositionSchema = z.object({
  symbol: z.string(),
  qty: z.number(),
  side: z.string(),
  avg_entry_price: z.number(),
  current_price: z.number(),
  unrealized_pnl: z.number(),
  unrealized_pnl_pct: z.number(),
  market_value: z.number(),
  cost_basis: z.number(),
  orb_state: z.string().nullable(),
  stop_price: z.number().nullable(),
  risk_to_stop: z.number().nullable(),
  session_date: z.string().nullable(),
  is_orb_position: z.boolean(),
})
export type AlpacaPosition = z.infer<typeof AlpacaPositionSchema>

export const AlpacaPositionsSchema = z.object({
  positions: z.array(AlpacaPositionSchema),
  count: z.number(),
  total_unrealized_pnl: z.number(),
  as_of: z.string().optional(),
})
export type AlpacaPositions = z.infer<typeof AlpacaPositionsSchema>

// ─── 2.7 ORB Candidates ───────────────────────────────────────────────────────
// GET /api/v1/live/orb/candidates (Reader API Key)

export const OrbCandidateSchema = z.object({
  symbol: z.string(),
  or_high: z.number().nullable(),
  or_low: z.number().nullable(),
  or_close: z.number().nullable(),
  /** Relative volume multiplier (backend field: rvol). Null until computed. */
  rvol: z.number().nullable(),
  or_volume: z.number().nullable(),
  atr14: z.number().nullable(),
  intel_tier: IntelTierSchema,
  breakout_occurred: z.boolean(),
  /** Null when no associated position exists. */
  orb_state: OrbStateSchema.nullable(),
  is_bullish: z.boolean().nullable(),
  entry_limit: z.number().nullable(),
  stop_reference: z.number().nullable(),
  stop_price: z.number().nullable(),
  watchlist_included: z.boolean(),
})
export type OrbCandidate = z.infer<typeof OrbCandidateSchema>

export const OrbCandidatesSchema = z.object({
  candidates: z.array(OrbCandidateSchema),
  /** Absent when no session is active; null before candidates are frozen. */
  frozen_at: z.string().datetime().nullable().optional(),
  /** Backend key is "count". */
  count: z.number(),
  session_date: z.string().nullable().optional(),
  as_of: z.string().datetime().optional(),
})
export type OrbCandidates = z.infer<typeof OrbCandidatesSchema>

// ─── 2.8 Intelligence Export — Current Session ────────────────────────────────
// GET /api/v1/intelligence-export/sessions/current (Reader API Key)
//
// Backend wraps response in a snapshot envelope.
// Parsed fields extracted by the hook's queryFn.

/** Raw snapshot envelope — parsed in the hook, not used directly in components. */
export const IntelSnapshotEnvelopeSchema = z.object({
  snapshot_id: z.string(),
  snapshot_type: z.string(),
  context: z.object({
    strategy_id: z.string(),
  }),
  payload: z.record(z.string(), z.unknown()),
  observed_at: z.string().datetime(),
  quality: z.string().optional(),
  limitations: z.array(z.string()).optional(),
})

/** Flattened shape exposed to components after envelope parsing. */
export const IntelCurrentSessionSchema = z.object({
  session_id: z.string(),
  session_date: z.string(),
  strategy_id: z.string(),
  phase: z.string(),
  observed_at: z.string().datetime(),
})
export type IntelCurrentSession = z.infer<typeof IntelCurrentSessionSchema>

// ─── 2.9 Intelligence Export — Signals ────────────────────────────────────────
// GET /api/v1/intelligence-export/signals?session_id=<uuid> (Reader API Key)
//
// session_id is REQUIRED. Response is wrapped in a snapshot envelope.
// bid/ask are decimal strings from the backend.

export const IntelSignalSchema = z.object({
  id: z.string(),
  symbol: z.string(),
  /** "ENTRY_SUBMITTED" = approved, "REJECTED" = not approved. */
  decision: z.string(),
  trigger_price: z.number().nullable(),
  /** Decimal string from backend (e.g. "234.80"). */
  bid: z.string().nullable(),
  ask: z.string().nullable(),
  rejection_reason: z.string().nullable(),
  trigger_time: z.string().datetime(),
})
export type IntelSignal = z.infer<typeof IntelSignalSchema>

/** Payload block inside the snapshot envelope for signals. */
export const IntelSignalsPayloadSchema = z.object({
  signals: z.array(IntelSignalSchema),
  total: z.number(),
  submitted: z.number(),
  rejected: z.number(),
})
export type IntelSignalsPayload = z.infer<typeof IntelSignalsPayloadSchema>
