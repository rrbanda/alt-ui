import { createHmac } from "crypto"

class DeskIdentityError extends Error {
  constructor() {
    super("OWNER_IDENTITY_UNAVAILABLE")
    this.name = "DeskIdentityError"
  }
}

function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new DeskIdentityError()
  return value
}

/** Short-lived owner assertion. The signing secret stays on the server. */
export function deskAssertion(): string {
  const now = Math.floor(Date.now() / 1000)
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url")
  const payload = Buffer.from(
    JSON.stringify({
      sub: required("OWNER_SUBJECT"),
      scope: `${required("DESK_ENVIRONMENT")}:${required("INSTALLATION_ID")}`,
      mode: process.env.TRADING_MODE?.trim() || "PAPER",
      iss: process.env.DESK_ISSUER?.trim() || "alpharadar-desk",
      aud: process.env.DESK_AUDIENCE?.trim() || "alt-backend",
      iat: now,
      exp: now + 180,
    }),
  ).toString("base64url")
  const body = `${header}.${payload}`
  const signature = createHmac("sha256", required("DESK_ASSERTION_SECRET")).update(body).digest("base64url")
  return `${body}.${signature}`
}

export { DeskIdentityError }
