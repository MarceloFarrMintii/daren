import { randomBytes } from "node:crypto"
import { cookies } from "next/headers"
import { authorizeUrl } from "@/lib/tiktok/client"

export const dynamic = "force-dynamic"

export async function GET() {
  if (process.env.AFILIA_MODE !== "live") return Response.json({ error: "Shop connections are disabled in demo mode." }, { status: 403 })
  const serviceId = process.env.TIKTOK_SERVICE_ID
  if (!serviceId) return Response.json({ error: "Set TIKTOK_SERVICE_ID (Partner Center → your app → Service ID)" }, { status: 400 })
  const state = randomBytes(16).toString("hex")
  ;(await cookies()).set("tts_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/" })
  const region = process.env.TIKTOK_REGION === "us" ? "us" : "global"
  return Response.redirect(authorizeUrl(serviceId, state, region), 302)
}
