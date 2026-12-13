import { cookies } from "next/headers"
import * as svc from "@/lib/core/service"
import { mutate } from "@/lib/core/store"
import { exchangeToken, TikTokShopClient } from "@/lib/tiktok/client"
import { PATHS } from "@/lib/tiktok/live-shop"

export const dynamic = "force-dynamic"

type Shop = { id: string; name: string; region: string; cipher: string; code: string }

export async function GET(req: Request) {
  if (process.env.AFILIA_MODE !== "live") return Response.json({ error: "Shop connections are disabled in demo mode." }, { status: 403 })
  const url = new URL(req.url)
  const code = url.searchParams.get("code")
  const state = url.searchParams.get("state")
  const jar = await cookies()
  if (!code || !state || state !== jar.get("tts_state")?.value) return Response.redirect(new URL("/settings?error=state", url), 302)
  jar.delete("tts_state")

  const appKey = process.env.TIKTOK_APP_KEY!
  const appSecret = process.env.TIKTOK_APP_SECRET!
  try {
    const token = await exchangeToken({ appKey, appSecret, authCode: code })
    const client = new TikTokShopClient({ appKey, appSecret, accessToken: token.access_token })
    const data = await client.request<{ shops: Shop[] }>({ method: "GET", path: PATHS.shops, shopScoped: false })
    const shop = data.shops[0]
    mutate((s) => {
      s.connection = {
        appKey,
        appSecret,
        accessToken: token.access_token,
        refreshToken: token.refresh_token,
        accessTokenExpiresAt: token.access_token_expire_in * 1000,
        shopCipher: shop.cipher,
        shopName: shop.name,
        region: shop.region,
      }
    })
    svc.log("ui", "shop.connect", `Connected TikTok Shop “${shop.name}” (${shop.region})`)
    return Response.redirect(new URL("/settings?connected=1", url), 302)
  } catch (e) {
    return Response.redirect(new URL(`/settings?error=${encodeURIComponent((e as Error).message)}`, url), 302)
  }
}
