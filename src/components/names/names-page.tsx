"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useState } from "react"

import { Button } from "@/components/ui/button"
import { ApiError } from "@/lib/api/client"
import {
  useCorporateActions,
  useDeleteWatchlist,
  useInstrument,
  useLatestBar,
  useSaveWatchlist,
  useWatchlists,
} from "@/lib/api/hooks/use-names"
import {
  useCurrentSession,
  usePositions,
  useSessionBook,
  useSessionIntel,
} from "@/lib/api/hooks/use-session-day"
import { dayNames, overlayIntel } from "@/lib/api/session-day"
import { activeBook } from "@/lib/books"
import { parseListName, parseSymbol, parseSymbols } from "@/lib/desk/symbols"
import { formatCurrency, formatPnl, pnlClass } from "@/lib/format"

function money(value: string | null | undefined): string {
  if (value == null || value === "") return "—"
  const amount = Number(value)
  return Number.isFinite(amount) ? formatCurrency(amount) : value
}

function ownerIdentity(error: unknown): boolean {
  return error instanceof ApiError && error.message === "OWNER_IDENTITY_UNAVAILABLE"
}

function failure(error: unknown): string {
  if (ownerIdentity(error)) return "Details are not available."
  if (error instanceof ApiError && error.message === "ALPACA_RESOURCE_UNAVAILABLE") {
    return "This feed has no corporate actions for the name."
  }
  if (error instanceof ApiError && error.status === 404) return "This book cannot read that detail."
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return "Request failed"
}

function phrase(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ""
  if (items.length === 2) return `${items[0]} and ${items[1]}`
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`
}

function eligibility(flags: {
  tradable?: boolean | null
  shortable?: boolean | null
  fractionable?: boolean | null
  exchange?: string | null
}): string | null {
  const yes = [
    flags.tradable ? "tradable" : null,
    flags.shortable ? "shortable" : null,
    flags.fractionable ? "fractionable" : null,
  ].filter((item): item is string => Boolean(item))
  const blocked = [
    flags.tradable === false ? "not tradable" : null,
    flags.shortable === false ? "not shortable" : null,
  ].filter((item): item is string => Boolean(item))
  const where = flags.exchange ? ` on ${flags.exchange}` : ""
  const body = phrase(yes.concat(blocked))
  if (!body) return flags.exchange ?? null
  return `${body.charAt(0).toUpperCase()}${body.slice(1)}${where}.`
}

export function NamesPage() {
  const router = useRouter()
  const params = useSearchParams()
  const positions = usePositions(activeBook)
  const current = useCurrentSession(activeBook)
  const book = useSessionBook(activeBook, current.data?.sessionId, current.data?.sessionDate)
  const intel = useSessionIntel(activeBook, null)
  const rows = useMemo(
    () => overlayIntel(book.data ?? [], intel.data ?? null),
    [book.data, intel.data],
  )
  const held = useMemo(() => {
    const symbols = (positions.data?.positions ?? []).flatMap((position) =>
      position.symbol ? [position.symbol] : [],
    )
    return [...new Set(symbols)].sort()
  }, [positions.data?.positions])
  const names = useMemo(() => dayNames(rows, held), [rows, held])
  const scanCount = names.filter((name) => name.source === "scan").length
  const requested = parseSymbol(params.get("symbol") ?? "")
  const symbol = requested ?? names[0]?.symbol ?? null
  const outsideScan = Boolean(requested && !names.some((name) => name.symbol === requested))
  const namesLoading =
    positions.isLoading || current.isLoading || Boolean(current.data && book.isLoading)
  const position = (positions.data?.positions ?? []).find((item) => item.symbol === symbol)

  const [draft, setDraft] = useState("")
  const [symbolError, setSymbolError] = useState<string | null>(null)

  useEffect(() => {
    if (symbol) setDraft(symbol)
  }, [symbol])

  const instrument = useInstrument(symbol)
  const bar = useLatestBar(symbol)
  const actions = useCorporateActions(symbol)
  const lists = useWatchlists()
  const saveList = useSaveWatchlist()
  const removeList = useDeleteWatchlist()

  const [listId, setListId] = useState<string | null>(null)
  const [listName, setListName] = useState("")
  const [listSymbols, setListSymbols] = useState("")
  const [listError, setListError] = useState<string | null>(null)
  const [listsOpen, setListsOpen] = useState(false)

  const marks = eligibility(instrument.data ?? {})

  function lookup(next: string) {
    const parsed = parseSymbol(next)
    if (!parsed) {
      setSymbolError("Use a ticker such as AMZN.")
      return
    }
    setSymbolError(null)
    setDraft(parsed)
    router.replace(`/names?symbol=${encodeURIComponent(parsed)}`)
  }

  function editList(id: string | null, name = "", symbols: string[] = []) {
    setListId(id)
    setListName(name)
    setListSymbols(symbols.join(", "))
    setListError(null)
    setListsOpen(true)
  }

  function save() {
    const name = parseListName(listName)
    const symbols = parseSymbols(listSymbols)
    if (!name || !symbols) {
      setListError("Use a short name and up to 50 tickers.")
      return
    }
    setListError(null)
    saveList.mutate(
      { watchlistId: listId ?? undefined, name, symbols },
      {
        onSuccess: (saved) => editList(saved.watchlistId ?? listId, saved.name ?? name, saved.symbols ?? symbols),
        onError: (error) => setListError(failure(error)),
      },
    )
  }

  const tapeStatus = namesLoading
    ? "Loading the book."
    : scanCount > 0
      ? "Today's scan, then anything still open."
      : held.length > 0
        ? "No scan today. Open names stay on the tape."
        : "No scan today, and nothing is open."

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 p-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Names</h1>
          <p className="mt-1 text-sm text-muted-foreground">{activeBook.label}</p>
        </div>
        <p className="text-sm text-muted-foreground">{tapeStatus}</p>
      </header>

      {names.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Today's names">
          {names.map((item) => {
            const selected = item.symbol === symbol
            return (
              <li key={item.symbol}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => lookup(item.symbol)}
                  className={
                    selected
                      ? "rounded-full bg-foreground px-3 py-1 font-mono text-sm text-background focus-visible:ring-2 focus-visible:ring-ring"
                      : "rounded-full border border-border px-3 py-1 font-mono text-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  }
                >
                  {item.symbol}
                  <span className={`ml-2 font-sans text-xs ${selected ? "text-background/70" : ""}`}>
                    {item.source === "held" ? "Open" : item.rank != null ? `#${item.rank}` : "Scan"}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}

      {symbol ? (
        <article className="flex flex-col gap-6">
          <div>
            <p className="font-mono text-4xl tracking-wide text-foreground">{symbol}</p>
            {instrument.isLoading ? (
              <p className="mt-2 text-sm text-muted-foreground">Reading the name…</p>
            ) : instrument.isError ? (
              <p className="mt-2 text-sm text-muted-foreground">{failure(instrument.error)}</p>
            ) : (
              <>
                <p className="mt-2 max-w-xl text-sm text-foreground">{instrument.data?.name || "Unnamed instrument"}</p>
                {marks ? <p className="mt-1 text-sm text-muted-foreground">{marks}</p> : null}
              </>
            )}
            {position ? (
              <p className="mt-3 text-sm text-foreground">
                {`${position.qty ?? "—"} shares are still open`}
                {position.unrealized_pnl != null ? (
                  <span className={pnlClass(position.unrealized_pnl)}>{`, ${formatPnl(position.unrealized_pnl)}`}</span>
                ) : null}
                {`. ${position.is_orb_position ? "This book opened them." : "This book did not open them."}`}
              </p>
            ) : outsideScan ? (
              <p className="mt-3 text-sm text-muted-foreground">Not in today's scan, and not an open position.</p>
            ) : null}
          </div>

          <div>
            {bar.isLoading ? (
              <p className="text-sm text-muted-foreground">Reading the last close…</p>
            ) : bar.isError ? (
              <p className="text-sm text-muted-foreground">{failure(bar.error)}</p>
            ) : (
              <>
                <p className="font-mono text-3xl tabular-nums text-foreground">{money(bar.data?.closeUsd)}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {`Last close${bar.data?.session ? ` on ${bar.data.session}` : ""}.${
                    bar.data?.lowUsd || bar.data?.highUsd
                      ? ` Range ${money(bar.data?.lowUsd)} to ${money(bar.data?.highUsd)}.`
                      : ""
                  }`}
                </p>
              </>
            )}
          </div>

          <div>
            <h2 className="text-sm font-medium text-foreground">Corporate actions</h2>
            {actions.isLoading ? (
              <p className="mt-2 text-sm text-muted-foreground">Reading actions…</p>
            ) : actions.isError ? (
              <p className="mt-2 text-sm text-muted-foreground">{failure(actions.error)}</p>
            ) : (actions.data?.items ?? []).length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">None in the past 90 days or the next 90.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {(actions.data?.items ?? []).map((action, index) => (
                  <li key={`${action.exDate}-${action.caType}-${index}`} className="text-sm">
                    <span className="font-mono text-foreground">{action.exDate || "—"}</span>
                    <span className="ml-3 text-foreground">{action.caSubType || action.caType || "Action"}</span>
                    <span className="ml-3 font-mono text-muted-foreground">
                      {action.cashRateUsd
                        ? money(action.cashRateUsd)
                        : action.oldRate && action.newRate
                          ? `${action.oldRate} to ${action.newRate}`
                          : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </article>
      ) : null}

      <form
        className="flex flex-wrap items-center gap-2 border-t border-border pt-6"
        onSubmit={(event) => {
          event.preventDefault()
          lookup(draft)
        }}
      >
        <label className="text-sm text-muted-foreground" htmlFor="symbol">
          Open a symbol this book did not name
        </label>
        <input
          id="symbol"
          value={draft}
          onChange={(event) => setDraft(event.target.value.toUpperCase())}
          className="h-8 w-28 rounded-md border border-border bg-background px-2 font-mono text-sm text-foreground"
          autoCapitalize="characters"
        />
        <Button type="submit" size="sm" variant="outline">
          Open
        </Button>
        {symbolError ? <p className="w-full text-sm text-destructive">{symbolError}</p> : null}
      </form>

      <section>
        <button
          type="button"
          className="text-sm text-muted-foreground hover:text-foreground"
          aria-expanded={listsOpen}
          onClick={() => setListsOpen((open) => !open)}
        >
          Account lists
        </button>
        <p className="mt-1 text-sm text-muted-foreground">This book does not trade from these lists.</p>
        {listsOpen ? (
          <div className="mt-4 flex flex-col gap-3">
            {lists.isError ? (
              <p className="text-sm text-muted-foreground">{failure(lists.error)}</p>
            ) : lists.isLoading ? (
              <p className="text-sm text-muted-foreground">Reading lists…</p>
            ) : (lists.data?.items ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No lists on this account.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {(lists.data?.items ?? []).map((list) => (
                  <li key={list.watchlistId ?? list.name}>
                    <button
                      type="button"
                      className="text-left text-sm text-foreground hover:underline"
                      onClick={() => editList(list.watchlistId ?? null, list.name ?? "", list.symbols ?? [])}
                    >
                      <span>{list.name}</span>
                      <span className="ml-2 font-mono text-muted-foreground">
                        {(list.symbols ?? []).join(", ") || "—"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="flex flex-col gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                save()
              }}
            >
              <input
                value={listName}
                onChange={(event) => setListName(event.target.value)}
                placeholder="List name"
                aria-label="List name"
                className="h-8 max-w-xs rounded-md border border-border bg-background px-2 text-sm text-foreground"
              />
              <textarea
                value={listSymbols}
                onChange={(event) => setListSymbols(event.target.value.toUpperCase())}
                placeholder="AMZN, NVDA"
                aria-label="List symbols"
                rows={2}
                className="max-w-md rounded-md border border-border bg-background px-2 py-1.5 font-mono text-sm text-foreground"
              />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" disabled={saveList.isPending}>
                  {listId ? "Update list" : "Save list"}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => editList(null)}>
                  New list
                </Button>
                {listId ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={removeList.isPending}
                    onClick={() => {
                      removeList.mutate(listId, {
                        onSuccess: () => editList(null),
                        onError: (error) => setListError(failure(error)),
                      })
                    }}
                  >
                    Delete list
                  </Button>
                ) : null}
              </div>
              {listError ? <p className="text-sm text-destructive">{listError}</p> : null}
            </form>
          </div>
        ) : null}
      </section>
    </div>
  )
}
