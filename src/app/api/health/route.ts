import { connection } from "next/server"

/** Liveness for the container probe. */
export async function GET(): Promise<Response> {
  await connection()
  return Response.json({ status: "ok" })
}
