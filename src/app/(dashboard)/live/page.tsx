import { Suspense } from "react"
import type { Metadata } from "next"
import { LiveSessionPage } from "@/components/live/live-session-page"

export const metadata: Metadata = { title: "Live Session" }
export const instant = false

export default function LivePage() {
  return (
    <Suspense>
      <LiveSessionPage />
    </Suspense>
  )
}
