/**
 * Zod schemas and inferred TypeScript types for the Intelligence Hub feature.
 *
 * All schemas verified against the actual alt-agi routes (audit: 2026-12-05).
 *
 * Key mismatches vs spec (spec was written before backend audit):
 *
 * 1. Session today/history return a "skills" dict keyed by skill name —
 *    NOT flat market_regime / catalyst_assessments / opportunity_ranking fields.
 *    Each skill has: { has_record, status, typed_output, ... }
 *
 * 2. Pipeline state lives at session.pipeline.running (not pipeline_status.is_running).
 *    There is no has_run_today field — derive it from last_run_session == today.
 *    There is no skill_statuses array — use readiness.complete_skills/missing_skills.
 *
 * 3. CatalystCategory actual values: EARNINGS, GUIDANCE, SEC_FILING, REGULATORY, MACRO,
 *    INDUSTRY, OTHER. Spec assumed ANALYST_UPGRADE/DOWNGRADE/NEWS — those don't exist.
 *
 * 4. RankingEntry has NO intel_tier field. Intel tier comes from alt-backend ORB candidates.
 *
 * 5. PortfolioContext field names differ from spec:
 *    - strategy_exposure_pct (spec said exposure_pct)
 *    - max_concentration_pct (spec said max_concentration)
 *    - account_equity, strategy_exposure, pending_commitments, position_count added
 *
 * 6. POST /v1/pipeline/trigger takes NO body (just optional session_date query param).
 *    Spec incorrectly described a {strategy_id, environment} body.
 *
 * 7. Generating entries have typed_output_type (not skill_name) and no ttl_remaining_s.
 *
 * 8. Pipeline runs use snapshot_id (not run_id); steps is a dict (not an array).
 *
 * 9. ExperimentSpecification.acceptance_criteria is string[] (not string).
 *
 * 10. MarketDirection/Structure/Volatility include an "UNKNOWN" value not in spec.
 */

import { z } from "zod"

// ─── Market Regime ─────────────────────────────────────────────────────────────
// Typed output for skill "market-regime" (typed_output_type: MarketRegimeAssessment)
// Source: alt_agi/contracts/core.py MarketRegimeAssessment

export const MarketDirectionSchema = z.enum(["BULLISH", "BEARISH", "NEUTRAL", "UNKNOWN"])
export type MarketDirection = z.infer<typeof MarketDirectionSchema>

export const MarketStructureSchema = z.enum(["TRENDING", "RANGING", "UNKNOWN"])
export type MarketStructure = z.infer<typeof MarketStructureSchema>

export const VolatilityLevelSchema = z.enum(["LOW", "NORMAL", "HIGH", "UNKNOWN"])
export type VolatilityLevel = z.infer<typeof VolatilityLevelSchema>

export const MarketRegimeSchema = z.object({
  direction: MarketDirectionSchema,
  structure: MarketStructureSchema,
  volatility: VolatilityLevelSchema,
  methodology_id: z.string(),
  methodology_version: z.string(),
  observation_window_days: z.number(),
  /** Free-form dict: spy_realized_vol, qqq_relative_strength, advance_decline_ratio, etc. */
  quantitative_features: z.record(z.string(), z.unknown()),
  evidence_ids: z.array(z.string()),
})
export type MarketRegime = z.infer<typeof MarketRegimeSchema>

// ─── Catalyst Assessment ───────────────────────────────────────────────────────
// Typed output for skill "catalyst-research" (typed_output_type: CatalystAssessment)
// Source: alt_agi/contracts/core.py CatalystAssessment + CatalystItem
//
// NOTE: Category values differ from spec.
// Actual: EARNINGS, GUIDANCE, SEC_FILING, REGULATORY, MACRO, INDUSTRY, OTHER
// Spec assumed: EARNINGS, SEC_FILING, REGULATORY, ANALYST_UPGRADE, ANALYST_DOWNGRADE, NEWS, OTHER

export const CatalystStatusSchema = z.enum([
  "CONFIRMED",
  "UNVERIFIED",
  "CONFLICTING",
  "NONE_FOUND",
  "UNKNOWN",
])
export type CatalystStatus = z.infer<typeof CatalystStatusSchema>

export const CatalystCategorySchema = z.enum([
  "EARNINGS",
  "GUIDANCE",
  "SEC_FILING",
  "REGULATORY",
  "MACRO",
  "INDUSTRY",
  "OTHER",
])
export type CatalystCategory = z.infer<typeof CatalystCategorySchema>

export const CatalystItemSchema = z.object({
  symbol: z.string(),
  status: CatalystStatusSchema,
  category: CatalystCategorySchema.nullable(),
  publication_time: z.string().nullable(),
  availability_time: z.string().nullable(),
  source_reference: z.string(),
  factual_summary: z.string(),
  evidence_ids: z.array(z.string()),
})
export type CatalystItem = z.infer<typeof CatalystItemSchema>

/** CatalystAssessment wraps all per-symbol catalysts in a "catalysts" list. */
export const CatalystAssessmentSchema = z.object({
  catalysts: z.array(CatalystItemSchema),
})
export type CatalystAssessment = z.infer<typeof CatalystAssessmentSchema>

// ─── Opportunity Ranking ───────────────────────────────────────────────────────
// Typed output for skill "opportunity-ranking" (typed_output_type: CandidateRanking)
// Source: alt_agi/contracts/core.py CandidateRanking + RankingEntry
//
// NOTE: RankingEntry has NO intel_tier field. That field comes from alt-backend
// ORB candidate data, not from the intelligence ranking.
// feature_contributions is a free-form Record<string, number> (rvol, catalyst_boost, etc.)

export const RankingCompletenessSchema = z.enum(["COMPLETE", "PARTIAL", "INSUFFICIENT"])
export type RankingCompleteness = z.infer<typeof RankingCompletenessSchema>

export const RankingEntrySchema = z.object({
  symbol: z.string(),
  baseline_rank: z.number(),
  contextual_rank: z.number(),
  /** Keys include: rvol, catalyst_boost, atr_inverted, or_volume (strategy-defined). */
  feature_contributions: z.record(z.string(), z.number()),
  evidence_ids: z.array(z.string()),
})
export type RankingEntry = z.infer<typeof RankingEntrySchema>

export const CandidateRankingSchema = z.object({
  candidate_snapshot_id: z.string(),
  candidate_content_digest: z.string(),
  ranking_method_id: z.string(),
  ranking_method_version: z.string(),
  feature_definition_version: z.string(),
  completeness: RankingCompletenessSchema,
  rankings: z.array(RankingEntrySchema),
})
export type CandidateRanking = z.infer<typeof CandidateRankingSchema>

// ─── Portfolio Context ─────────────────────────────────────────────────────────
// Typed output for skill "portfolio-analysis" (typed_output_type: PortfolioContext)
// Source: alt_agi/contracts/core.py PortfolioContext
//
// NOTE: Field names differ significantly from what the spec assumed:
// - strategy_exposure_pct (spec said exposure_pct)
// - max_concentration_pct (spec said max_concentration)
// - Additional fields: account_equity, strategy_exposure, pending_commitments, position_count

export const DataQualitySchema = z.enum(["COMPLETE", "PARTIAL", "UNAVAILABLE"])
export type DataQuality = z.infer<typeof DataQualitySchema>

export const PortfolioContextSchema = z.object({
  account_equity: z.number().nullable(),
  strategy_exposure: z.number().nullable(),
  strategy_exposure_pct: z.number().nullable(),
  cash_available: z.number().nullable(),
  pending_commitments: z.number().nullable(),
  position_count: z.number(),
  max_concentration_pct: z.number().nullable(),
  sector_weights: z.record(z.string(), z.number()),
  completeness: DataQualitySchema,
})
export type PortfolioContext = z.infer<typeof PortfolioContextSchema>

// ─── Performance Evaluation ────────────────────────────────────────────────────
// Typed output for skill "performance-evaluation" (typed_output_type: PerformanceEvaluation)
// Source: alt_agi/api/intelligence.py _VALID_TYPED_OUTPUT_TYPES — no Pydantic model in contracts/core.py
//
// Fields are as described in the spec; schema is intentionally loose (all optional)
// since there is no formal contract model for this type.

export const PerformanceEvaluationSchema = z.object({
  win_rate: z.number().optional(),
  expectancy: z.number().optional(),
  profit_factor: z.number().optional(),
  sortino_ratio: z.number().optional(),
  calmar_ratio: z.number().optional(),
  var_95: z.number().optional(),
  max_drawdown: z.number().optional(),
  garch_vol_forecast: z.array(z.number()).optional(),
})
export type PerformanceEvaluation = z.infer<typeof PerformanceEvaluationSchema>

// ─── Experiment Specification ──────────────────────────────────────────────────
// Typed output for skill "strategy-optimization" (typed_output_type: ExperimentSpecification)
// Source: alt_agi/contracts/core.py ExperimentSpecification
//
// NOTE: acceptance_criteria is string[] (a list), NOT a single string as spec assumed.
// Supporting fields (supporting_evidence, required_datasets, etc.) are also string[].

export const ExperimentSpecificationSchema = z.object({
  experiment_id: z.string(),
  hypothesis: z.string(),
  baseline_strategy_id: z.string(),
  baseline_strategy_version: z.string(),
  baseline_config_digest: z.string(),
  observed_problem: z.string(),
  supporting_evidence: z.array(z.string()),
  proposed_change: z.string(),
  expected_mechanism: z.string(),
  required_datasets: z.array(z.string()),
  evaluation_metrics: z.array(z.string()),
  evaluation_periods: z.array(z.string()),
  transaction_cost_assumptions: z.string(),
  acceptance_criteria: z.array(z.string()),
  out_of_sample_methodology: z.string(),
  created_at: z.string(),
})
export type ExperimentSpecification = z.infer<typeof ExperimentSpecificationSchema>

// ─── Experiment Result ─────────────────────────────────────────────────────────
// Typed output for skill "quantitative-research" (typed_output_type: ExperimentResult)
// Source: alt_agi/contracts/core.py ExperimentResult

export const ExperimentResultSchema = z.object({
  result_id: z.string(),
  experiment_id: z.string(),
  source_type: z.string(),
  baseline_metrics: z.record(z.string(), z.unknown()),
  variant_metrics: z.record(z.string(), z.unknown()),
  comparison: z.record(z.string(), z.unknown()),
  limitations: z.array(z.string()),
  acceptance_met: z.boolean().nullable(),
  recorded_at: z.string(),
})
export type ExperimentResult = z.infer<typeof ExperimentResultSchema>

// ─── Skill Record (session response wrapper per skill) ─────────────────────────
// Each entry in session_today.skills is a SkillRecord.
// The typed_output field holds the skill-specific payload above.
// Schema is permissive for fields that may be absent in has_record=false entries.

export const SkillRecordStatusSchema = z.enum(["COMPLETE", "INSUFFICIENT_DATA"])
export type SkillRecordStatus = z.infer<typeof SkillRecordStatusSchema>

export const SkillRecordSchema = z.object({
  has_record: z.boolean(),
  status: SkillRecordStatusSchema.nullable(),
  intelligence_id: z.string().optional(),
  model_id: z.string().optional(),
  as_of: z.string().optional(),
  valid_until: z.string().optional(),
  recorded_at: z.string().optional(),
  summary: z.string().optional(),
  typed_output_type: z.string().optional(),
  typed_output: z.unknown().optional(),
  supersedes_id: z.string().nullable().optional(),
  metrics: z.record(z.string(), z.unknown()).optional(),
  limitations: z.array(z.string()).optional(),
})
export type SkillRecord = z.infer<typeof SkillRecordSchema>

// ─── Session Readiness ─────────────────────────────────────────────────────────

export const SessionReadinessSchema = z.object({
  ranking_ready: z.boolean(),
  complete_skills: z.array(z.string()),
  missing_skills: z.array(z.string()),
  skills_complete: z.number(),
  skills_total: z.number(),
})
export type SessionReadiness = z.infer<typeof SessionReadinessSchema>

// ─── Candidates Summary ────────────────────────────────────────────────────────

export const CandidatesSummarySchema = z.object({
  available: z.boolean(),
  snapshot_id: z.string().optional(),
  candidate_count: z.number().optional(),
  content_digest: z.string().optional(),
  observed_at: z.string().optional(),
  quality: z.string().optional(),
  top_symbols: z.array(z.string()).optional(),
})
export type CandidatesSummary = z.infer<typeof CandidatesSummarySchema>

// ─── Pipeline Summary (embedded in session/today) ─────────────────────────────
// Source: alt_agi/api/session.py pipeline_summary dict
// NOTE: "running" (not "is_running"), no "has_run_today" (derive from last_run_session)

export const SessionPipelineSchema = z.object({
  enabled: z.boolean().nullable(),
  running: z.boolean().nullable(),
  last_run_session: z.string().nullable(),
  last_run_result: z.string().nullable(),
  last_error: z.string().nullable(),
  total_runs: z.number().nullable(),
  total_errors: z.number().nullable(),
  last_run: z.unknown().nullable(),
})
export type SessionPipeline = z.infer<typeof SessionPipelineSchema>

// ─── Generating Entries ────────────────────────────────────────────────────────
// Source: GET /v1/intelligence/generating and embedded in session/today "generating" key
//
// NOTE: Entries have typed_output_type (not skill_name) and no ttl_remaining_s.
// Map typed_output_type to skill name for display:
//   MarketRegimeAssessment → market-regime
//   CatalystAssessment     → catalyst-research
//   CandidateRanking       → opportunity-ranking

export const GeneratingEntrySchema = z.object({
  strategy_id: z.string(),
  session_date: z.string(),
  typed_output_type: z.string(),
  producer: z.string(),
  started_at: z.string(),
})
export type GeneratingEntry = z.infer<typeof GeneratingEntrySchema>

export const GeneratingStatusSchema = z.object({
  generating: z.array(GeneratingEntrySchema),
  count: z.number(),
})
export type GeneratingStatus = z.infer<typeof GeneratingStatusSchema>

// ─── Session Today Response ────────────────────────────────────────────────────
// Source: GET /v1/session/today (and /v1/session/history which has the same shape
// minus pipeline, generating, and db fields — handled via optional)

export const SessionTodaySchema = z.object({
  session_date: z.string(),
  strategy_id: z.string(),
  environment: z.string(),
  as_of: z.string(),
  readiness: SessionReadinessSchema,
  candidates: CandidatesSummarySchema,
  skills: z.record(z.string(), SkillRecordSchema),
  /** Present in /today; absent in /history. */
  pipeline: SessionPipelineSchema.optional(),
  /** Active generation entries — present in /today only. */
  generating: z.array(GeneratingEntrySchema).optional(),
  /** DB health — present in /today only. */
  db: z.object({
    intelligence_records: z.number(),
    snapshot_records: z.number(),
    file_size_mb: z.number().nullable(),
  }).optional(),
})
export type SessionToday = z.infer<typeof SessionTodaySchema>

/** Session history has the same shape as today but without pipeline/generating/db. */
export const SessionHistorySchema = z.object({
  session_date: z.string(),
  strategy_id: z.string(),
  environment: z.string(),
  as_of: z.string(),
  readiness: SessionReadinessSchema,
  candidates: CandidatesSummarySchema,
  skills: z.record(z.string(), SkillRecordSchema),
})
export type SessionHistory = z.infer<typeof SessionHistorySchema>

// ─── Session Dates ─────────────────────────────────────────────────────────────
// Source: GET /v1/session/dates

export const SessionDatesResponseSchema = z.object({
  strategy_id: z.string(),
  environment: z.string(),
  dates: z.array(z.string()),
  count: z.number(),
})
export type SessionDatesResponse = z.infer<typeof SessionDatesResponseSchema>

// ─── Pipeline Status ───────────────────────────────────────────────────────────
// Source: GET /v1/pipeline/status
//
// NOTE: Actual fields differ substantially from spec:
// - "running" (not "is_running")
// - No "has_run_today" (derive from last_run_session == today)
// - No "last_run_at" (use last_run_session or last_check)
// - Config has poll_interval_seconds/max_runtime_seconds (not schedule_cron/strategy_id)

export const PipelineConfigSchema = z.object({
  pipeline_enabled: z.boolean(),
  poll_interval_seconds: z.number(),
  max_runtime_seconds: z.number(),
  hermes_enhancement: z.boolean(),
  installation_id: z.string(),
})
export type PipelineConfig = z.infer<typeof PipelineConfigSchema>

export const PipelineStatusSchema = z.object({
  enabled: z.boolean(),
  running: z.boolean(),
  last_check: z.string().nullable(),
  last_run_session: z.string().nullable(),
  last_run_result: z.string().nullable(),
  last_error: z.string().nullable(),
  total_runs: z.number(),
  total_errors: z.number(),
  recent_runs: z.array(z.unknown()),
  config: PipelineConfigSchema,
})
export type PipelineStatus = z.infer<typeof PipelineStatusSchema>

// ─── Pipeline Run ──────────────────────────────────────────────────────────────
// Source: GET /v1/pipeline/runs (each entry in the in-memory run log)
//
// NOTE: Spec assumed run_id and steps as an array — actual uses snapshot_id and steps as a dict.
// Steps dict is keyed by underscore names: market_regime, catalyst_research, opportunity_ranking.

export const PipelineRunStepSchema = z.object({
  status: z.string(),
  created: z.boolean().nullable().optional(),
  error: z.string().optional(),
  completeness: z.string().optional(),
})
export type PipelineRunStep = z.infer<typeof PipelineRunStepSchema>

export const PipelineRunSchema = z.object({
  session_date: z.string(),
  snapshot_id: z.string(),
  strategy_id: z.string(),
  started_at: z.string(),
  status: z.string(),
  /** Dict keyed by underscore skill names (market_regime, catalyst_research, etc.) */
  steps: z.record(z.string(), PipelineRunStepSchema),
  elapsed_seconds: z.number().optional(),
  completed_at: z.string().optional(),
  reason: z.string().optional(),
  error: z.string().optional(),
})
export type PipelineRun = z.infer<typeof PipelineRunSchema>

export const PipelineRunsResponseSchema = z.object({
  runs: z.array(PipelineRunSchema),
  total_recorded: z.number(),
  showing: z.number(),
})
export type PipelineRunsResponse = z.infer<typeof PipelineRunsResponseSchema>

// ─── Pipeline Trigger ─────────────────────────────────────────────────────────
// Source: POST /v1/pipeline/trigger
//
// NOTE: Spec described a JSON body {strategy_id, environment} — the actual endpoint
// takes NO body, only an optional session_date query param.
// Response is {triggered, session_date?, snapshots_found?, message?} on success
// or {triggered: false, reason} on failure.

export const PipelineTriggerResponseSchema = z.object({
  triggered: z.boolean(),
  session_date: z.string().optional(),
  snapshots_found: z.number().optional(),
  message: z.string().optional(),
  reason: z.string().optional(),
})
export type PipelineTriggerResponse = z.infer<typeof PipelineTriggerResponseSchema>

// ─── Intelligence Record ───────────────────────────────────────────────────────
// Source: GET /v1/intelligence/{intelligence_id}

export const IntelligenceRecordSchema = z.object({
  intelligence_id: z.string(),
  skill_name: z.string(),
  strategy_id: z.string().optional(),
  session_date: z.string().optional(),
  typed_output_type: z.string().optional(),
  typed_output: z.unknown().optional(),
  summary: z.string().optional(),
  as_of: z.string().optional(),
  valid_until: z.string().optional(),
  recorded_at: z.string().optional(),
  status: z.string().optional(),
  model_id: z.string().optional(),
  metrics: z.record(z.string(), z.unknown()).optional(),
  evidence: z.array(z.unknown()).optional(),
  limitations: z.array(z.string()).optional(),
})
export type IntelligenceRecord = z.infer<typeof IntelligenceRecordSchema>

// ─── SSE Event Envelopes ───────────────────────────────────────────────────────
// Source: GET /v1/session/stream event shapes (from session.py openapi_extra docstring)
// All SSE events are wrapped in this envelope: {id, type, strategy_id, ts, data: {...}}

export const SseIntelligencePublishedDataSchema = z.object({
  intelligence_id: z.string().optional(),
  skill_name: z.string().optional(),
  typed_output_type: z.string().optional(),
  status: z.string().optional(),
  model_id: z.string().optional(),
  summary: z.string().optional(),
  session_date: z.string().optional(),
  strategy_id: z.string().optional(),
})
export type SseIntelligencePublishedData = z.infer<typeof SseIntelligencePublishedDataSchema>

export const SsePipelineStepDataSchema = z.object({
  /** Skill name (hyphenated): market-regime, catalyst-research, opportunity-ranking */
  step: z.string().optional(),
  snapshot_id: z.string().optional(),
  strategy_id: z.string().optional(),
  status: z.string().optional(),
  completeness: z.string().optional(),
  symbol_count: z.number().optional(),
})
export type SsePipelineStepData = z.infer<typeof SsePipelineStepDataSchema>

export const SsePipelineCompleteDataSchema = z.object({
  snapshot_id: z.string().optional(),
  session_date: z.string().optional(),
  elapsed_seconds: z.number().optional(),
  steps: z.record(z.string(), z.unknown()).optional(),
  strategy_id: z.string().optional(),
})
export type SsePipelineCompleteData = z.infer<typeof SsePipelineCompleteDataSchema>

export const SsePipelineErrorDataSchema = z.object({
  snapshot_id: z.string().optional(),
  error: z.string().optional(),
  elapsed_seconds: z.number().optional(),
  strategy_id: z.string().optional(),
})
export type SsePipelineErrorData = z.infer<typeof SsePipelineErrorDataSchema>
