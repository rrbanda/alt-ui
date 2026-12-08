"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import { parseSseFrame, pipelineEventLabel } from "@/lib/api/pipeline-events"
import type { Book } from "@/lib/books"
import { cfg } from "@/lib/env"

const REFRESH = [
  "pipeline_started",
  "pipeline_step_started",
  "pipeline_step_complete",
  "pipeline_complete",
  "pipeline_error",
  "intelligence_published",
]

export type PipelineStreamPhase = "connecting" | "live" | "paused"

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    const abort = () => {
      clearTimeout(timer)
      reject(new DOMException("Aborted", "AbortError"))
    }
    if (signal.aborted) abort()
    else signal.addEventListener("abort", abort, { once: true })
  })
}

export function usePipelineStream(book: Book): { phase: PipelineStreamPhase; latest: string | null } {
  const queryClient = useQueryClient()
  const [phase, setPhase] = useState<PipelineStreamPhase>("connecting")
  const [latest, setLatest] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let stopped = false
    let lastId: number | null = null

    async function connect() {
      while (!stopped) {
        setPhase((current) => (current === "live" ? current : "connecting"))
        try {
          const params = new URLSearchParams({
            strategy_id: book.strategyId,
            event_types: REFRESH.join(","),
          })
          if (lastId != null) params.set("Last-Event-ID", String(lastId))
          const response = await fetch(`${cfg.agiUrl}/v1/session/stream?${params.toString()}`, {
            headers: {
              Accept: "text/event-stream",
              ...(cfg.agiToken ? { Authorization: `Bearer ${cfg.agiToken}` } : {}),
            },
            signal: controller.signal,
            cache: "no-store",
          })
          if (!response.ok || !response.body) {
            setPhase("paused")
            await wait(3000, controller.signal)
            continue
          }
          setPhase("live")
          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ""
          while (!stopped) {
            const { value, done } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const frames = buffer.split(/\n\n/)
            buffer = frames.pop() ?? ""
            for (const frame of frames) {
              const event = parseSseFrame(frame)
              if (!event || event.type === "heartbeat") continue
              if (event.id != null) lastId = event.id
              const label = pipelineEventLabel(event)
              if (label) setLatest(label)
              if (REFRESH.includes(event.type)) {
                void queryClient.invalidateQueries({ queryKey: ["book", book.id, "intel"] })
                void queryClient.invalidateQueries({ queryKey: ["book", book.id, "rows"] })
                void queryClient.invalidateQueries({ queryKey: ["book", book.id, "pipeline"] })
              }
            }
          }
          if (!stopped) setPhase("paused")
        } catch (error) {
          if (stopped || (error instanceof DOMException && error.name === "AbortError")) return
          setPhase("paused")
          try {
            await wait(3000, controller.signal)
          } catch {
            return
          }
        }
      }
    }

    void connect()
    return () => {
      stopped = true
      controller.abort()
    }
  }, [book.id, book.strategyId, queryClient])

  return { phase, latest }
}
