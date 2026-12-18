import { NextResponse } from "next/server"

import { backendInternalUrl } from "@/lib/env"
import { DeskIdentityError, deskAssertion } from "@/lib/desk/assertion"

export async function desk(
  path: string,
  method: "GET" | "POST" | "PUT" | "DELETE" = "GET",
  body?: unknown,
) {
  let token: string
  try {
    token = deskAssertion()
  } catch (error) {
    if (error instanceof DeskIdentityError) {
      return NextResponse.json({ error: "OWNER_IDENTITY_UNAVAILABLE" }, { status: 503 })
    }
    throw error
  }

  const response = await fetch(`${backendInternalUrl()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  })

  if (response.status === 204) return new NextResponse(null, { status: 204 })
  const text = await response.text()
  return new NextResponse(text || "{}", {
    status: response.status,
    headers: { "content-type": response.headers.get("content-type") ?? "application/json" },
  })
}
