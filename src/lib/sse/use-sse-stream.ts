"use client"

import { fetchEventSource } from "@microsoft/fetch-event-source"
import { useCallback, useEffect, useRef, useState } from "react"

export type SSEStatus = "connecting" | "open" | "closed" | "error"

export interface SSEEvent<T = unknown> {
  type: string
  data: T
  id?: string
}

export interface UseSSEStreamOptions<T = unknown> {
  url: string
  headers?: Record<string, string>
  eventTypes?: string[]
  onEvent?: (event: SSEEvent<T>) => void
  onOpen?: () => void
  onError?: (err: unknown) => void
  enabled?: boolean
  /** Reconnect delay in ms. Doubles on each failure, capped at maxRetryMs. Default 1000. */
  initialRetryMs?: number
  maxRetryMs?: number
}

export interface UseSSEStreamResult {
  status: SSEStatus
  error: string | null
  reconnect: () => void
}

export function useSSEStream<T = unknown>({
  url,
  headers = {},
  eventTypes,
  onEvent,
  onOpen,
  onError,
  enabled = true,
  initialRetryMs = 1_000,
  maxRetryMs = 30_000,
}: UseSSEStreamOptions<T>): UseSSEStreamResult {
  const [status, setStatus] = useState<SSEStatus>("connecting")
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const retryRef = useRef(initialRetryMs)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isMountedRef = useRef(true)

  const connect = useCallback(() => {
    if (!enabled || !isMountedRef.current) return

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setStatus("connecting")
    setError(null)

    fetchEventSource(url, {
      headers: {
        Accept: "text/event-stream",
        ...headers,
      },
      signal: controller.signal,
      openWhenHidden: true,

      onopen: async (response) => {
        if (!isMountedRef.current) return
        if (response.ok) {
          setStatus("open")
          setError(null)
          retryRef.current = initialRetryMs
          onOpen?.()
        } else {
          throw new Error(`SSE open failed: ${response.status}`)
        }
      },

      onmessage: (msg) => {
        if (!isMountedRef.current) return
        const eventType = msg.event || "message"
        if (eventTypes && !eventTypes.includes(eventType)) return

        let parsed: T
        try {
          parsed = JSON.parse(msg.data) as T
        } catch {
          return
        }

        onEvent?.({ type: eventType, data: parsed, id: msg.id })
      },

      onerror: (err) => {
        if (!isMountedRef.current) return
        if (controller.signal.aborted) return

        const message = err instanceof Error ? err.message : "SSE error"
        setStatus("error")
        setError(message)
        onError?.(err)

        // Exponential backoff reconnect
        const delay = Math.min(retryRef.current, maxRetryMs)
        retryRef.current = Math.min(retryRef.current * 2, maxRetryMs)

        retryTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) connect()
        }, delay)

        // Return true to tell fetchEventSource NOT to retry internally — we handle it
        throw err
      },

      onclose: () => {
        if (!isMountedRef.current) return
        if (controller.signal.aborted) {
          setStatus("closed")
          return
        }
        // Unexpected close — reconnect
        setStatus("error")
        const delay = Math.min(retryRef.current, maxRetryMs)
        retryRef.current = Math.min(retryRef.current * 2, maxRetryMs)
        retryTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) connect()
        }, delay)
      },
    }).catch(() => {
      // Errors are handled in onerror above
    })
  }, [url, enabled, initialRetryMs, maxRetryMs, eventTypes]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    isMountedRef.current = true
    if (enabled) connect()
    return () => {
      isMountedRef.current = false
      abortRef.current?.abort()
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
    }
  }, [connect, enabled])

  const reconnect = useCallback(() => {
    retryRef.current = initialRetryMs
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
    connect()
  }, [connect, initialRetryMs])

  return { status, error, reconnect }
}
