"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  fetchAccount,
  fetchCurrentSession,
  fetchHistoryIntel,
  fetchPipelineStatus,
  fetchPositionQuotes,
  fetchPositions,
  fetchSessionBook,
  fetchSessions,
  fetchTodayIntel,
  fetchWorkerStatus,
  triggerPipeline,
} from "@/lib/api/session-day"
import type { Book } from "@/lib/books"

export function useWorkerStatus(book: Book) {
  return useQuery({
    queryKey: ["book", book.id, "worker-status"],
    queryFn: () => fetchWorkerStatus(book),
    refetchInterval: 30_000,
  })
}

export function useAccount(book: Book) {
  return useQuery({
    queryKey: ["book", book.id, "account"],
    queryFn: () => fetchAccount(book),
    refetchInterval: 10_000,
  })
}

export function usePositions(book: Book) {
  return useQuery({
    queryKey: ["book", book.id, "positions"],
    queryFn: () => fetchPositions(book),
    refetchInterval: 5_000,
  })
}

export function usePositionQuotes(book: Book, symbols: string[]) {
  return useQuery({
    queryKey: ["book", book.id, "quotes", symbols.join(",")],
    queryFn: () => fetchPositionQuotes(book, symbols),
    enabled: symbols.length > 0,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  })
}

export function useSessions(book: Book) {
  return useQuery({
    queryKey: ["book", book.id, "list"],
    queryFn: () => fetchSessions(book),
    staleTime: 60_000,
  })
}

export function useCurrentSession(book: Book) {
  return useQuery({
    queryKey: ["book", book.id, "current"],
    queryFn: () => fetchCurrentSession(book),
    staleTime: 30_000,
  })
}

export function useSessionBook(book: Book, sessionId: string | undefined, sessionDate: string | undefined) {
  return useQuery({
    queryKey: ["book", book.id, "rows", sessionId, sessionDate],
    queryFn: () => fetchSessionBook(book, sessionId!, sessionDate!),
    enabled: Boolean(sessionId && sessionDate),
    staleTime: 30_000,
  })
}

export function useSessionIntel(book: Book, sessionDate: string | null) {
  return useQuery({
    queryKey: ["book", book.id, "intel", sessionDate ?? "today"],
    queryFn: () => (sessionDate ? fetchHistoryIntel(book, sessionDate) : fetchTodayIntel(book)),
    staleTime: 30_000,
  })
}

export function usePipelineStatus(book: Book) {
  return useQuery({
    queryKey: ["book", book.id, "pipeline"],
    queryFn: () => fetchPipelineStatus(book),
    staleTime: 15_000,
    refetchInterval: (query) => (query.state.data?.running ? 2000 : false),
  })
}

export function useTriggerPipeline(book: Book) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (sessionDate: string | null) => triggerPipeline(book, sessionDate),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["book", book.id, "intel"] })
      await queryClient.invalidateQueries({ queryKey: ["book", book.id, "pipeline"] })
    },
  })
}
