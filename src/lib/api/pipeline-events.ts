const STEP_LABEL: Record<string, string> = {
  "market-regime": "Market regime",
  "catalyst-research": "Catalyst research",
  "opportunity-ranking": "Opportunity ranking",
}

export interface PipelineEvent {
  id: number | null
  type: string
  data: Record<string, unknown>
}

export function parseSseFrame(frame: string): PipelineEvent | null {
  let id: number | null = null
  let type = ""
  const dataLines: string[] = []
  for (const line of frame.split("\n")) {
    if (!line || line.startsWith(":")) continue
    const separator = line.indexOf(":")
    const field = separator === -1 ? line : line.slice(0, separator)
    const raw = separator === -1 ? "" : line.slice(separator + 1).replace(/^ /, "")
    if (field === "id") {
      const parsed = Number(raw)
      id = Number.isInteger(parsed) ? parsed : null
    } else if (field === "event") {
      type = raw
    } else if (field === "data") {
      dataLines.push(raw)
    }
  }
  if (dataLines.length === 0 && !type) return null
  let payload: Record<string, unknown> = {}
  if (dataLines.length > 0) {
    try {
      const parsed = JSON.parse(dataLines.join("\n")) as unknown
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        payload = parsed as Record<string, unknown>
      }
    } catch {
      return null
    }
  }
  const nested = payload.data
  const data =
    nested && typeof nested === "object" && !Array.isArray(nested)
      ? (nested as Record<string, unknown>)
      : payload
  return {
    id: typeof payload.id === "number" ? payload.id : id,
    type: type || (typeof payload.type === "string" ? payload.type : ""),
    data,
  }
}

export function pipelineEventLabel(event: PipelineEvent): string | null {
  const stepName = typeof event.data.step === "string" ? event.data.step : ""
  const step = STEP_LABEL[stepName] ?? (stepName || "Step")
  const skill = typeof event.data.skill_name === "string" ? event.data.skill_name : ""
  switch (event.type) {
    case "pipeline_started":
      return "Run started"
    case "pipeline_step_started":
      return `${step} started`
    case "pipeline_step_complete":
      return `${step} finished`
    case "pipeline_complete":
      return "Run finished"
    case "pipeline_error":
      return typeof event.data.error === "string" && event.data.error ? event.data.error : "Run failed"
    case "intelligence_published":
      return `${STEP_LABEL[skill] ?? (skill || "Intelligence")} published`
    default:
      return null
  }
}
