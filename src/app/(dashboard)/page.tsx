import { Suspense } from "react"
import type { Metadata } from "next"

import { SessionPage } from "@/components/session/session-page"

export const metadata: Metadata = { title: "Session" }
export const instant = false

export default function HomePage() {
  return (
    <Suspense>
      <SessionPage />
    </Suspense>
  )
}
