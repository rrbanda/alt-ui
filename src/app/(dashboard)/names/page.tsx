import { Suspense } from "react"
import type { Metadata } from "next"

import { NamesPage } from "@/components/names/names-page"

export const metadata: Metadata = { title: "Names" }
export const instant = false

export default function NamesRoute() {
  return (
    <Suspense>
      <NamesPage />
    </Suspense>
  )
}
