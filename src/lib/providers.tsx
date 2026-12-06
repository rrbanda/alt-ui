"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ReactQueryDevtools } from "@tanstack/react-query-devtools"
import { NuqsAdapter } from "nuqs/adapters/next/app"
import { ThemeProvider } from "next-themes"
import { useState } from "react"
import { cfg } from "@/lib/env"
import { configureAuth } from "@/lib/api/client"

// Wire auth tokens from env — called once at module load so all API clients are ready
// before the first query fires. Tokens are NEXT_PUBLIC_ because this runs in the browser.
configureAuth({
  ownerJwt:   () => null,
  readerKey:  () => cfg.readerKey || null,
  agiToken:   () => cfg.agiToken || null,
})

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: cfg.queryStaleMs,
            gcTime: 5 * 60_000,
            retry: 2,
            refetchOnWindowFocus: false,
          },
          mutations: {
            retry: 0,
          },
        },
      })
  )

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      disableTransitionOnChange
    >
      <NuqsAdapter>
        <QueryClientProvider client={queryClient}>
          {children}
          <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
        </QueryClientProvider>
      </NuqsAdapter>
    </ThemeProvider>
  )
}
