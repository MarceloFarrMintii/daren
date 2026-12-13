import { timingSafeEqual } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"

export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname
  const api = /^\/api\/(v1|mcp)(\/|$)/.test(path)
  const origin = req.headers.get("origin")
  if (api && origin) {
    try {
      const from = new URL(origin)
      if (from.host !== req.headers.get("host") || from.protocol !== req.nextUrl.protocol) throw new Error()
    } catch {
      return new Response("API requests from another browser origin are not accepted.", { status: 403 })
    }
  }
  const password = process.env.POSTSPRIG_ADMIN_PASSWORD
  const key = process.env.AFILIA_API_KEY
  const live = process.env.AFILIA_MODE === "live"
  if (!live && !key && !password) {
    const host = req.headers.get("host") ?? ""
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/i.test(host)) {
      return new Response("This demo requires localhost or configured authentication.", { status: 403 })
    }
    return NextResponse.next()
  }
  if (!password || !key || password === key) {
    return new Response("Configure separate POSTSPRIG_ADMIN_PASSWORD and AFILIA_API_KEY values.", { status: 503 })
  }
  if (api) return NextResponse.next() // Route handlers check the bearer key.
  const expected = Buffer.from("Basic " + Buffer.from("admin:" + password).toString("base64"))
  const actual = Buffer.from(req.headers.get("authorization") ?? "")
  if (actual.length === expected.length && timingSafeEqual(actual, expected)) return NextResponse.next()
  return new Response("Sign in to PostSprig", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="PostSprig", charset="UTF-8"' } })
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] }
