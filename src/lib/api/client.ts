/**
 * API clients for the Session screen.
 *
 * alt-backend intelligence-export and live reads: Reader API Key (X-API-Key)
 * alt-agi: Bearer token (Authorization: Bearer <token>)
 */

import { cfg } from "@/lib/env"

const BACKEND_URL = cfg.backendUrl
const AGI_URL = cfg.agiUrl

type TokenResolver = () => string | null | Promise<string | null>

let readerKeyResolver: TokenResolver = () => null
let agiTokenResolver: TokenResolver = () => null

export function configureAuth(resolvers: {
  readerKey: TokenResolver
  agiToken: TokenResolver
}) {
  readerKeyResolver = resolvers.readerKey
  agiTokenResolver = resolvers.agiToken
}

interface ApiCallOptions {
  headers?: Record<string, string>
  signal?: AbortSignal
}

class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly statusText: string,
    public readonly body: unknown,
    message: string
  ) {
    super(message)
    this.name = "ApiError"
  }
}

async function request<T>(
  baseUrl: string,
  path: string,
  authHeaders: Record<string, string>,
  method: "GET" | "POST",
  body?: unknown,
  options: ApiCallOptions = {}
): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...authHeaders,
      ...options.headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: options.signal,
  })

  if (!response.ok) {
    let errorBody: unknown
    try {
      errorBody = await response.json()
    } catch {
      errorBody = await response.text()
    }
    throw new ApiError(
      response.status,
      response.statusText,
      errorBody,
      `${method} ${path} → ${response.status} ${response.statusText}`
    )
  }

  if (response.status === 204) return undefined as T

  return response.json() as Promise<T>
}

/** alt-backend reader endpoints used by Session. */
export const backendReaderApi = {
  async get<T>(path: string, options?: ApiCallOptions): Promise<T> {
    const key = await readerKeyResolver()
    return request<T>(BACKEND_URL, path, key ? { "X-API-Key": key } : {}, "GET", undefined, options)
  },
}

/** alt-agi endpoints used by Session. */
export const agiApi = {
  async get<T>(path: string, options?: ApiCallOptions): Promise<T> {
    const token = await agiTokenResolver()
    return request<T>(AGI_URL, path, token ? { Authorization: `Bearer ${token}` } : {}, "GET", undefined, options)
  },
  async post<T>(path: string, body?: unknown, options?: ApiCallOptions): Promise<T> {
    const token = await agiTokenResolver()
    return request<T>(AGI_URL, path, token ? { Authorization: `Bearer ${token}` } : {}, "POST", body, options)
  },
}

export { ApiError }
