import { signRequest } from "./sign"

export const OPEN_API_BASE = "https://open-api.tiktokglobalshop.com"
export const AUTH_BASE = "https://auth.tiktok-shops.com"

export type TikTokEnvelope<T> = {
  code: number
  message: string
  request_id?: string
  data?: T
}

export class TikTokApiError extends Error {
  constructor(
    public code: number,
    message: string,
    public requestId?: string,
    public status?: number
  ) {
    super(`TikTok Shop API ${code}: ${message}`)
  }
}

export type ClientConfig = {
  appKey: string
  appSecret: string
  accessToken: string
  shopCipher?: string
  baseUrl?: string
  fetchImpl?: typeof fetch
  /** Max retries on 429 / 5xx. */
  retries?: number
}

export type RequestOptions = {
  method: "GET" | "POST" | "PUT" | "DELETE"
  path: string
  query?: Record<string, string | number | undefined>
  body?: unknown
  /** Shop-scoped APIs need shop_cipher; authorization APIs do not. */
  shopScoped?: boolean
}

/** Minimal signed client for the TikTok Shop Open API. */
export class TikTokShopClient {
  constructor(private cfg: ClientConfig) {}

  async request<T>(opts: RequestOptions): Promise<T> {
    const fetchImpl = this.cfg.fetchImpl ?? fetch
    const body = opts.body === undefined ? undefined : JSON.stringify(opts.body)
    // Never replay a write after an ambiguous upstream failure.
    const retries = opts.method === "GET" ? (this.cfg.retries ?? 3) : 0

    for (let attempt = 0; ; attempt++) {
      const query: Record<string, string | number | undefined> = {
        ...opts.query,
        app_key: this.cfg.appKey,
        timestamp: Math.floor(Date.now() / 1000),
      }
      if (opts.shopScoped !== false && this.cfg.shopCipher) query.shop_cipher = this.cfg.shopCipher
      query.sign = signRequest({ path: opts.path, query, body, appSecret: this.cfg.appSecret })

      const url = new URL(opts.path, this.cfg.baseUrl ?? OPEN_API_BASE)
      for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v))

      const res = await fetchImpl(url, {
        method: opts.method,
        signal: AbortSignal.timeout(15000),
        redirect: "error",
        headers: {
          "content-type": "application/json",
          "x-tts-access-token": this.cfg.accessToken,
        },
        body,
      })

      if ((res.status === 429 || res.status >= 500) && attempt < retries) {
        await sleep(2 ** attempt * 500 + Math.random() * 250)
        continue
      }

      const json = (await res.json().catch(() => ({ code: -1, message: res.statusText }))) as TikTokEnvelope<T>
      if (!res.ok || json.code !== 0) throw new TikTokApiError(json.code, json.message, json.request_id, res.status)
      return json.data as T
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** OAuth helpers: authorize URL, token exchange, refresh. */
export function authorizeUrl(serviceId: string, state: string, region: "global" | "us" = "global") {
  const host = region === "us" ? "https://services.us.tiktokshop.com" : "https://services.tiktokshop.com"
  return `${host}/open/authorize?service_id=${encodeURIComponent(serviceId)}&state=${encodeURIComponent(state)}`
}

export type TokenResponse = {
  access_token: string
  access_token_expire_in: number
  refresh_token: string
  refresh_token_expire_in: number
  open_id: string
  seller_name: string
  seller_base_region: string
  granted_scopes: string[]
}

export async function exchangeToken(
  params: { appKey: string; appSecret: string } & ({ authCode: string } | { refreshToken: string }),
  fetchImpl: typeof fetch = fetch
): Promise<TokenResponse> {
  const url = new URL("/api/v2/token/" + ("authCode" in params ? "get" : "refresh"), AUTH_BASE)
  url.searchParams.set("app_key", params.appKey)
  url.searchParams.set("app_secret", params.appSecret)
  if ("authCode" in params) {
    url.searchParams.set("auth_code", params.authCode)
    url.searchParams.set("grant_type", "authorized_code")
  } else {
    url.searchParams.set("refresh_token", params.refreshToken)
    url.searchParams.set("grant_type", "refresh_token")
  }
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(15000), redirect: "error" })
  const json = (await res.json()) as TikTokEnvelope<TokenResponse>
  if (json.code !== 0 || !json.data) throw new TikTokApiError(json.code, json.message, json.request_id, res.status)
  return json.data
}
