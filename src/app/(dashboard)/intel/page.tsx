import { Suspense } from "react"
import { IntelligenceHubPage } from "@/components/intel/intelligence-hub-page"

export default function IntelPage() {
  return (
    <Suspense>
      <IntelligenceHubPage />
    </Suspense>
  )
}
