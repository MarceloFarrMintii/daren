import { describe, expect, it, vi } from "vitest"
import { TikTokApiError, TikTokShopClient } from "@/lib/tiktok/client"
import { signRequest } from "@/lib/tiktok/sign"

// Expected values were computed independently in Python (hmac/hashlib) from the documented algorithm.
describe("signRequest", () => {
  it("signs path + sorted query + body, ignoring sign and access_token", () => {
    const sig = signRequest({
      path: "/affiliate_seller/202412/conversations",
      query: { timestamp: "1765500000", shop_cipher: "ROW_xyz", app_key: "abc123", access_token: "IGNORED", sign: "IGNORED" },
      body: JSON.stringify({ creator_id: "7012", text: "hi" }),
      appSecret: "test_secret_123",
    })
    expect(sig).toBe("530063336373beade48b712090a957f4388c08bb521f99030c14d02faa045dbf")
  })

  it("signs GET requests without a body", () => {
    const sig = signRequest({ path: "/authorization/202309/shops", query: { app_key: "abc123", timestamp: 1765500000 }, appSecret: "test_secret_123" })
    expect(sig).toBe("86ade64fe820488b5a516e003c9ebb7ea9a3abfd01dd694fcb69a3c47d8029ef")
  })
})

describe("TikTokShopClient", () => {
  it("sends the signed request with token header and shop cipher, and unwraps data", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ code: 0, message: "Success", data: { remaining_quota: 10 } }))
    const client = new TikTokShopClient({ appKey: "k", appSecret: "s", accessToken: "tok", shopCipher: "ROW_1", fetchImpl: fetchImpl as unknown as typeof fetch })
    const data = await client.request<{ remaining_quota: number }>({ method: "GET", path: "/affiliate_seller/202607/creator_outreach/quota" })
    expect(data.remaining_quota).toBe(10)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit]
    expect(url.pathname).toBe("/affiliate_seller/202607/creator_outreach/quota")
    expect(url.searchParams.get("shop_cipher")).toBe("ROW_1")
    expect(url.searchParams.get("sign")).toMatch(/^[0-9a-f]{64}$/)
    expect((init.headers as Record<string, string>)["x-tts-access-token"]).toBe("tok")
  })

  it("throws TikTokApiError on a non-zero code", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ code: 36009004, message: "Invalid credentials", request_id: "r1" }))
    const client = new TikTokShopClient({ appKey: "k", appSecret: "s", accessToken: "tok", fetchImpl: fetchImpl as unknown as typeof fetch })
    await expect(client.request({ method: "GET", path: "/x" })).rejects.toBeInstanceOf(TikTokApiError)
  })

  it("retries on 429", async () => {
    let n = 0
    const fetchImpl = vi.fn(async () => (++n === 1 ? new Response("slow down", { status: 429 }) : Response.json({ code: 0, message: "ok", data: 1 })))
    const client = new TikTokShopClient({ appKey: "k", appSecret: "s", accessToken: "t", fetchImpl: fetchImpl as unknown as typeof fetch, retries: 2 })
    expect(await client.request({ method: "GET", path: "/x" })).toBe(1)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
})
