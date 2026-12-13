import { timingSafeEqual } from "node:crypto"
import type { Source } from "../core/types"

/**
 * When AFILIA_API_KEY is set, API and MCP calls need `Authorization: Bearer <key>`.
 * Without it (local development) the endpoints are open.
 */
export function authorize(req: Request): Response | null {
  const key = process.env.AFILIA_API_KEY
  if (!key) return process.env.AFILIA_MODE === "live" ? Response.json({ error: "API credentials required" }, { status: 503 }) : null
  const got = /^Bearer +(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1] ?? ""
  const a = Buffer.from(got)
  const b = Buffer.from(key)
  if (a.length === b.length && timingSafeEqual(a, b)) return null
  return Response.json({ error: "Missing or invalid API key" }, { status: 401, headers: { "www-authenticate": "Bearer" } })
}

export function sourceOf(req: Request, fallback: Source = "api"): Source {
  const s = req.headers.get("x-afilia-source")
  return s === "cli" || s === "mcp" ? s : fallback
}
