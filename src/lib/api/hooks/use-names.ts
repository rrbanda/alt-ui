"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  deleteWatchlist,
  fetchCorporateActions,
  fetchInstrument,
  fetchLatestBar,
  fetchWatchlists,
  syncWatchlist,
  updateWatchlist,
} from "@/lib/api/names"

const quiet = { retry: false, staleTime: 60_000 }

export function useInstrument(symbol: string | null) {
  return useQuery({
    queryKey: ["names", "instrument", symbol],
    queryFn: () => fetchInstrument(symbol!),
    enabled: Boolean(symbol),
    ...quiet,
  })
}

export function useLatestBar(symbol: string | null) {
  return useQuery({
    queryKey: ["names", "bar", symbol],
    queryFn: () => fetchLatestBar(symbol!),
    enabled: Boolean(symbol),
    ...quiet,
  })
}

export function useCorporateActions(symbol: string | null) {
  return useQuery({
    queryKey: ["names", "actions", symbol],
    queryFn: () => fetchCorporateActions(symbol!),
    enabled: Boolean(symbol),
    ...quiet,
  })
}

export function useWatchlists() {
  return useQuery({
    queryKey: ["names", "watchlists"],
    queryFn: fetchWatchlists,
    ...quiet,
  })
}

export function useSaveWatchlist() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { watchlistId?: string; name: string; symbols: string[] }) =>
      input.watchlistId
        ? updateWatchlist(input.watchlistId, input.name, input.symbols)
        : syncWatchlist(input.name, input.symbols),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["names", "watchlists"] })
    },
  })
}

export function useDeleteWatchlist() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (watchlistId: string) => deleteWatchlist(watchlistId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["names", "watchlists"] })
    },
  })
}
