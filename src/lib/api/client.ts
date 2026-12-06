/**
 * API clients for alt-backend and alt-agi.
 *
 * Authentication:
 *   alt-backend standard endpoints: Owner JWT (Authorization: Bearer <jwt>)
 *   alt-backend live/intelligence-export: Reader API Key (X-API-Key)
 *   alt-agi endpoints: Bearer token (Authorization: Bearer <token>)
 *
 * Both clients use a token resolver so auth tokens can be refreshed
 * without recreating the client instances.
 */

import { cfg } from "@/lib/env"

const BACKEND_URL = cfg.backendUrl
const AGI_URL = cfg.agiUrl

type TokenResolver = () => string | null | Promise<string | null>

let ownerJwtResolver: TokenResolver = () => null
let readerKeyResolver: TokenResolver = () => null
let agiTokenResolver: TokenResolver = () => null

/** Sync cache populated after first agiApi call or configureAuth — used by sseHeaders() */
let _agiTokenCache: string | null = null
/** Sync cache for reader key — used by backendReaderApi.sseHeaders() */
let _readerKeyCache: string | null = null

export function configureAuth(resolvers: {
  ownerJwt: TokenResolver
  readerKey: TokenResolver
  agiToken: TokenResolver
}) {
  ownerJwtResolver = resolvers.ownerJwt
  readerKeyResolver = resolvers.readerKey
  agiTokenResolver = resolvers.agiToken
}

type RequestMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH"

interface ApiCallOptions {
  method?: RequestMethod
  body?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
  idempotencyKey?: string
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
  options: ApiCallOptions = {}
): Promise<T> {
  const { method = "GET", body, headers = {}, signal, idempotencyKey } = options

  const reqHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    ...authHeaders,
    ...headers,
  }

  if (idempotencyKey) {
    reqHeaders["Idempotency-Key"] = idempotencyKey
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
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

/** alt-backend — Owner JWT endpoints (most standard API calls) */
export const backendApi = {
  async get<T>(path: string, options?: Omit<ApiCallOptions, "method" | "body">): Promise<T> {
    const token = await ownerJwtResolver()
    return request<T>(BACKEND_URL, path, token ? { Authorization: `Bearer ${token}` } : {}, {
      ...options,
      method: "GET",
    })
  },
  async post<T>(path: string, body?: unknown, options?: Omit<ApiCallOptions, "method">): Promise<T> {
    const token = await ownerJwtResolver()
    return request<T>(BACKEND_URL, path, token ? { Authorization: `Bearer ${token}` } : {}, {
      ...options,
      method: "POST",
      body,
      idempotencyKey: options?.idempotencyKey ?? crypto.randomUUID(),
    })
  },
  async put<T>(path: string, body?: unknown, options?: Omit<ApiCallOptions, "method">): Promise<T> {
    const token = await ownerJwtResolver()
    return request<T>(BACKEND_URL, path, token ? { Authorization: `Bearer ${token}` } : {}, {
      ...options,
      method: "PUT",
      body,
      idempotencyKey: options?.idempotencyKey ?? crypto.randomUUID(),
    })
  },
}

/** alt-backend — Reader API Key endpoints (live/*, intelligence-export/*) */
export const backendReaderApi = {
  async get<T>(path: string, options?: Omit<ApiCallOptions, "method" | "body">): Promise<T> {
    const key = await readerKeyResolver()
    if (key) _readerKeyCache = key
    return request<T>(BACKEND_URL, path, key ? { "X-API-Key": key } : {}, {
      ...options,
      method: "GET",
    })
  },
  sseUrl(path: string): string {
    return `${BACKEND_URL}${path}`
  },
  /** Returns auth headers for SSE connections using the cached reader key. */
  sseHeaders(): Record<string, string> {
    return _readerKeyCache ? { "X-API-Key": _readerKeyCache } : {}
  },
}

/** alt-agi — Bearer token endpoints */
export const agiApi = {
  async get<T>(path: string, options?: Omit<ApiCallOptions, "method" | "body">): Promise<T> {
    const token = await agiTokenResolver()
    if (token) _agiTokenCache = token
    return request<T>(AGI_URL, path, token ? { Authorization: `Bearer ${token}` } : {}, {
      ...options,
      method: "GET",
    })
  },
  async post<T>(path: string, body?: unknown, options?: Omit<ApiCallOptions, "method">): Promise<T> {
    const token = await agiTokenResolver()
    if (token) _agiTokenCache = token
    return request<T>(AGI_URL, path, token ? { Authorization: `Bearer ${token}` } : {}, {
      ...options,
      method: "POST",
      body,
    })
  },
  sseUrl(path: string): string {
    return `${AGI_URL}${path}`
  },
  /** Returns auth headers for SSE connections using the cached AGI bearer token. */
  sseHeaders(): Record<string, string> {
    return _agiTokenCache ? { Authorization: `Bearer ${_agiTokenCache}` } : {}
  },
}

export { ApiError }
export { BACKEND_URL, AGI_URL }
