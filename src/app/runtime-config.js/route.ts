import { connection } from "next/server"

import { publicRuntimeConfig } from "@/lib/env"

/** Browser runtime configuration, read from the server's environment on every request. */
export async function GET(): Promise<Response> {
  await connection()
  const json = JSON.stringify(publicRuntimeConfig()).replace(/</g, "\\u003c")
  return new Response(`window.__ALT_UI_CONFIG__=${json};\n`, {
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "no-store",
    },
  })
}
