import { cfg } from "@/lib/env"

/** Where orders settle. This is alt-agi's `environment`, not a screen mode. */
export type Venue = "paper" | "live"

/**
 * One strategy running in one venue.
 * The Session screen is shared. Account, positions, fills, and intelligence records are not.
 * A live strategy is a second book, added when its worker and account exist.
 */
export type Book = {
  id: string
  strategyId: string
  venue: Venue
  label: string
}

/** The only book this deployment executes. */
export const activeBook: Book = {
  get id() { return `${cfg.strategyId}:${cfg.environment}` },
  get strategyId() { return cfg.strategyId },
  get venue() { return cfg.environment },
  get label() { return `${cfg.strategyId} · ${cfg.environment}` },
}

/**
 * Account, positions, and the session export describe the running worker.
 * They have no strategy or venue parameter, so they must not answer for another book.
 */
export function requireRunningWorker(book: Book): void {
  if (book.id !== activeBook.id) {
    throw new Error(`Book ${book.id} has no execution worker in this deployment`)
  }
}
