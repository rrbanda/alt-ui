"use client"

import { useQuery } from "@tanstack/react-query"

import { fetchAccuracy, fetchAggregate, fetchRejections } from "@/lib/api/record"
import type { Book } from "@/lib/books"

export function useAggregate(book: Book, days: number) {
  return useQuery({
    queryKey: ["book", book.id, "record", "aggregate", days],
    queryFn: () => fetchAggregate(book, days),
    staleTime: 60_000,
  })
}

export function useRejections(book: Book, days: number) {
  return useQuery({
    queryKey: ["book", book.id, "record", "rejections", days],
    queryFn: () => fetchRejections(book, days),
    staleTime: 60_000,
  })
}

export function useAccuracy(book: Book) {
  return useQuery({
    queryKey: ["book", book.id, "record", "accuracy"],
    queryFn: () => fetchAccuracy(book),
    staleTime: 60_000,
  })
}
