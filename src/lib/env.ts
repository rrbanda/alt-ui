/**
 * Centralized, Zod-validated environment configuration.
 * All configurable values live here — nothing is hardcoded in components.
 *
 * Client-side values use NEXT_PUBLIC_ prefix.
 * Server-side secrets use no prefix (never sent to browser).
 */
import { z } from "zod"

const clientEnvSchema = z.object({
  /* Backend service URLs */
  NEXT_PUBLIC_ALT_BACKEND_URL: z.string().url().default("http://localhost:18849"),
  NEXT_PUBLIC_ALT_AGI_URL:     z.string().url().default("http://localhost:8090"),

  /* Auth tokens — NEXT_PUBLIC_ so the browser client can include them in API requests.
     These protect localhost services; they are not production secrets. */
  NEXT_PUBLIC_ALT_AGI_TOKEN:    z.string().default(""),
  NEXT_PUBLIC_ALT_READER_KEY:   z.string().default(""),

  /* Strategy / session context (shown in UI chrome) */
  NEXT_PUBLIC_STRATEGY_ID:     z.string().default("ALT-ORB-01"),
  NEXT_PUBLIC_ENVIRONMENT:     z.enum(["paper", "live"]).default("paper"),
  NEXT_PUBLIC_INSTALLATION_ID: z.string().default("local"),

  /* App identity */
  NEXT_PUBLIC_APP_NAME:        z.string().default("Altoguarda"),
  NEXT_PUBLIC_APP_VERSION:     z.string().default("0.1.0"),

  /* Market hours in ET (24h, HH:MM) — overridden by /api/v1/market/clock when available */
  NEXT_PUBLIC_MARKET_OPEN_ET:  z.string().regex(/^\d{2}:\d{2}$/).default("09:30"),
  NEXT_PUBLIC_MARKET_CLOSE_ET: z.string().regex(/^\d{2}:\d{2}$/).default("16:00"),

  /* SSE polling interval for live stream (seconds, 2–30) */
  NEXT_PUBLIC_SSE_INTERVAL_S:  z.coerce.number().min(2).max(30).default(5),

  /* TanStack Query defaults (ms) */
  NEXT_PUBLIC_QUERY_STALE_MS:  z.coerce.number().default(30_000),
})

function parseClientEnv() {
  const result = clientEnvSchema.safeParse({
    NEXT_PUBLIC_ALT_BACKEND_URL: process.env.NEXT_PUBLIC_ALT_BACKEND_URL,
    NEXT_PUBLIC_ALT_AGI_URL:     process.env.NEXT_PUBLIC_ALT_AGI_URL,
    NEXT_PUBLIC_ALT_AGI_TOKEN:   process.env.NEXT_PUBLIC_ALT_AGI_TOKEN,
    NEXT_PUBLIC_ALT_READER_KEY:  process.env.NEXT_PUBLIC_ALT_READER_KEY,
    NEXT_PUBLIC_STRATEGY_ID:     process.env.NEXT_PUBLIC_STRATEGY_ID,
    NEXT_PUBLIC_ENVIRONMENT:     process.env.NEXT_PUBLIC_ENVIRONMENT,
    NEXT_PUBLIC_INSTALLATION_ID: process.env.NEXT_PUBLIC_INSTALLATION_ID,
    NEXT_PUBLIC_APP_NAME:        process.env.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_APP_VERSION:     process.env.NEXT_PUBLIC_APP_VERSION,
    NEXT_PUBLIC_MARKET_OPEN_ET:  process.env.NEXT_PUBLIC_MARKET_OPEN_ET,
    NEXT_PUBLIC_MARKET_CLOSE_ET: process.env.NEXT_PUBLIC_MARKET_CLOSE_ET,
    NEXT_PUBLIC_SSE_INTERVAL_S:  process.env.NEXT_PUBLIC_SSE_INTERVAL_S,
    NEXT_PUBLIC_QUERY_STALE_MS:  process.env.NEXT_PUBLIC_QUERY_STALE_MS,
  })

  if (!result.success) {
    console.error("❌ Invalid environment configuration:", result.error.flatten())
    // In development, log and continue with defaults; in production, throw.
    if (process.env.NODE_ENV === "production") {
      throw new Error("Invalid environment configuration. Check .env.local.")
    }
  }

  return result.data ?? clientEnvSchema.parse({})
}

export const env = parseClientEnv()

/** Convenience shortcuts — use these in components, not raw process.env */
export const cfg = {
  backendUrl:      env.NEXT_PUBLIC_ALT_BACKEND_URL,
  agiUrl:          env.NEXT_PUBLIC_ALT_AGI_URL,
  agiToken:        env.NEXT_PUBLIC_ALT_AGI_TOKEN,
  readerKey:       env.NEXT_PUBLIC_ALT_READER_KEY,
  strategyId:      env.NEXT_PUBLIC_STRATEGY_ID,
  environment:     env.NEXT_PUBLIC_ENVIRONMENT,
  installationId:  env.NEXT_PUBLIC_INSTALLATION_ID,
  appName:         env.NEXT_PUBLIC_APP_NAME,
  appVersion:      env.NEXT_PUBLIC_APP_VERSION,
  marketOpenEt:    env.NEXT_PUBLIC_MARKET_OPEN_ET,   // "09:30"
  marketCloseEt:   env.NEXT_PUBLIC_MARKET_CLOSE_ET,  // "16:00"
  sseIntervalS:    env.NEXT_PUBLIC_SSE_INTERVAL_S,
  queryStaleMs:    env.NEXT_PUBLIC_QUERY_STALE_MS,

  /** Scope string used in API calls: "{environment}:{installationId}" */
  get scope(): string {
    return `${this.environment}:${this.installationId}`
  },
} as const
