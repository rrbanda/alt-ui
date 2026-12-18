/**
 * Runtime configuration.
 *
 * The image is built once in CI and configured at deploy time, so nothing here is baked into
 * the bundle (no NEXT_PUBLIC_* values: Next.js inlines those at build time, which would put
 * URLs and keys inside the image).
 *
 * - Server (route handlers, SSR): read from process.env at runtime — `ALT_UI_<KEY>`, falling
 *   back to the legacy `NEXT_PUBLIC_ALT_<KEY>` names so `npm run dev` with .env.local works.
 * - Browser: `/runtime-config.js` (a blocking script in the root layout's <head>, served by
 *   src/app/runtime-config.js/route.ts) sets `window.__ALT_UI_CONFIG__` before any bundle runs.
 */
import { z } from "zod"

const publicSchema = z.object({
  BACKEND_URL: z.string().url().default("http://localhost:18849"),
  AGI_URL: z.string().url().default("http://localhost:8090"),
  AGI_TOKEN: z.string().default(""),
  READER_KEY: z.string().default(""),
  STRATEGY_ID: z.string().default("ALT-ORB-01"),
  ENVIRONMENT: z.enum(["paper", "live"]).default("paper"),
  APP_VERSION: z.string().default("0.1.0"),
  MARKET_OPEN_ET: z.string().regex(/^\d{2}:\d{2}$/).default("09:30"),
  MARKET_CLOSE_ET: z.string().regex(/^\d{2}:\d{2}$/).default("16:00"),
  QUERY_STALE_MS: z.coerce.number().default(30_000),
})

export type PublicRuntimeConfig = z.infer<typeof publicSchema>
type PublicKey = keyof PublicRuntimeConfig

const PUBLIC_KEYS = Object.keys(publicSchema.shape) as PublicKey[]

// Legacy build-time names (local development with .env.local).
const LEGACY: Record<PublicKey, string> = {
  BACKEND_URL: "NEXT_PUBLIC_ALT_BACKEND_URL",
  AGI_URL: "NEXT_PUBLIC_ALT_AGI_URL",
  AGI_TOKEN: "NEXT_PUBLIC_ALT_AGI_TOKEN",
  READER_KEY: "NEXT_PUBLIC_ALT_READER_KEY",
  STRATEGY_ID: "NEXT_PUBLIC_STRATEGY_ID",
  ENVIRONMENT: "NEXT_PUBLIC_ENVIRONMENT",
  APP_VERSION: "NEXT_PUBLIC_APP_VERSION",
  MARKET_OPEN_ET: "NEXT_PUBLIC_MARKET_OPEN_ET",
  MARKET_CLOSE_ET: "NEXT_PUBLIC_MARKET_CLOSE_ET",
  QUERY_STALE_MS: "NEXT_PUBLIC_QUERY_STALE_MS",
}

declare global {
  interface Window {
    __ALT_UI_CONFIG__?: Partial<Record<PublicKey, string>>
  }
}

/** Computed-key reads: Next.js only inlines literal `process.env.NEXT_PUBLIC_X` accesses. */
function serverValue(name: string): string | undefined {
  const value = process.env[name]
  return value === undefined || value === "" ? undefined : value
}

function rawPublicValues(): Partial<Record<PublicKey, string>> {
  if (typeof window !== "undefined") return window.__ALT_UI_CONFIG__ ?? {}
  const out: Partial<Record<PublicKey, string>> = {}
  for (const key of PUBLIC_KEYS) {
    const value = serverValue(`ALT_UI_${key}`) ?? serverValue(LEGACY[key])
    if (value !== undefined) out[key] = value
  }
  return out
}

function parsePublic(): PublicRuntimeConfig {
  const result = publicSchema.safeParse(rawPublicValues())
  if (result.success) return result.data
  console.error("Invalid runtime configuration:", result.error.flatten())
  if (typeof window === "undefined" && process.env.NODE_ENV === "production") {
    throw new Error("Invalid runtime configuration (ALT_UI_* environment).")
  }
  return publicSchema.parse({})
}

/** Values the browser receives (served by /runtime-config.js). Read fresh on each call. */
export function publicRuntimeConfig(): PublicRuntimeConfig {
  return parsePublic()
}

const env = parsePublic()

export const cfg = {
  backendUrl: env.BACKEND_URL,
  agiUrl: env.AGI_URL,
  agiToken: env.AGI_TOKEN,
  readerKey: env.READER_KEY,
  strategyId: env.STRATEGY_ID,
  environment: env.ENVIRONMENT,
  appVersion: env.APP_VERSION,
  marketOpenEt: env.MARKET_OPEN_ET,
  marketCloseEt: env.MARKET_CLOSE_ET,
  queryStaleMs: env.QUERY_STALE_MS,
} as const

/**
 * Server-only: the backend URL for server-side calls (the desk proxy). In the container this
 * is the in-network address (e.g. http://api:8000); the browser uses cfg.backendUrl.
 */
export function backendInternalUrl(): string {
  return serverValue("ALT_UI_BACKEND_INTERNAL_URL") ?? cfg.backendUrl
}
