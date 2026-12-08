/**
 * Client environment for the Session screen.
 * Values use the NEXT_PUBLIC_ prefix because the browser calls the APIs directly.
 */
import { z } from "zod"

const clientEnvSchema = z.object({
  NEXT_PUBLIC_ALT_BACKEND_URL: z.string().url().default("http://localhost:18849"),
  NEXT_PUBLIC_ALT_AGI_URL: z.string().url().default("http://localhost:8090"),
  NEXT_PUBLIC_ALT_AGI_TOKEN: z.string().default(""),
  NEXT_PUBLIC_ALT_READER_KEY: z.string().default(""),
  NEXT_PUBLIC_STRATEGY_ID: z.string().default("ALT-ORB-01"),
  NEXT_PUBLIC_ENVIRONMENT: z.enum(["paper", "live"]).default("paper"),
  NEXT_PUBLIC_APP_VERSION: z.string().default("0.1.0"),
  NEXT_PUBLIC_MARKET_OPEN_ET: z.string().regex(/^\d{2}:\d{2}$/).default("09:30"),
  NEXT_PUBLIC_MARKET_CLOSE_ET: z.string().regex(/^\d{2}:\d{2}$/).default("16:00"),
  NEXT_PUBLIC_QUERY_STALE_MS: z.coerce.number().default(30_000),
})

function parseClientEnv() {
  const result = clientEnvSchema.safeParse({
    NEXT_PUBLIC_ALT_BACKEND_URL: process.env.NEXT_PUBLIC_ALT_BACKEND_URL,
    NEXT_PUBLIC_ALT_AGI_URL: process.env.NEXT_PUBLIC_ALT_AGI_URL,
    NEXT_PUBLIC_ALT_AGI_TOKEN: process.env.NEXT_PUBLIC_ALT_AGI_TOKEN,
    NEXT_PUBLIC_ALT_READER_KEY: process.env.NEXT_PUBLIC_ALT_READER_KEY,
    NEXT_PUBLIC_STRATEGY_ID: process.env.NEXT_PUBLIC_STRATEGY_ID,
    NEXT_PUBLIC_ENVIRONMENT: process.env.NEXT_PUBLIC_ENVIRONMENT,
    NEXT_PUBLIC_APP_VERSION: process.env.NEXT_PUBLIC_APP_VERSION,
    NEXT_PUBLIC_MARKET_OPEN_ET: process.env.NEXT_PUBLIC_MARKET_OPEN_ET,
    NEXT_PUBLIC_MARKET_CLOSE_ET: process.env.NEXT_PUBLIC_MARKET_CLOSE_ET,
    NEXT_PUBLIC_QUERY_STALE_MS: process.env.NEXT_PUBLIC_QUERY_STALE_MS,
  })

  if (!result.success) {
    console.error("Invalid environment configuration:", result.error.flatten())
    if (process.env.NODE_ENV === "production") {
      throw new Error("Invalid environment configuration. Check .env.local.")
    }
  }

  return result.data ?? clientEnvSchema.parse({})
}

export const env = parseClientEnv()

export const cfg = {
  backendUrl: env.NEXT_PUBLIC_ALT_BACKEND_URL,
  agiUrl: env.NEXT_PUBLIC_ALT_AGI_URL,
  agiToken: env.NEXT_PUBLIC_ALT_AGI_TOKEN,
  readerKey: env.NEXT_PUBLIC_ALT_READER_KEY,
  strategyId: env.NEXT_PUBLIC_STRATEGY_ID,
  environment: env.NEXT_PUBLIC_ENVIRONMENT,
  appVersion: env.NEXT_PUBLIC_APP_VERSION,
  marketOpenEt: env.NEXT_PUBLIC_MARKET_OPEN_ET,
  marketCloseEt: env.NEXT_PUBLIC_MARKET_CLOSE_ET,
  queryStaleMs: env.NEXT_PUBLIC_QUERY_STALE_MS,
} as const
