import { Suspense } from "react"
import type { Metadata } from "next"

import { RecordPage } from "@/components/record/record-page"

export const metadata: Metadata = { title: "Record" }
export const instant = false

export default function RecordRoute() {
  return (
    <Suspense>
      <RecordPage />
    </Suspense>
  )
}
