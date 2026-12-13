import { createHmac } from "node:crypto"

/**
 * TikTok Shop Open API request signature (API versions 202309+).
 *
 * 1. Take every query parameter except `sign` and `access_token`, sorted by key.
 * 2. Concatenate them as `{key}{value}`.
 * 3. Prepend the request path (e.g. `/affiliate_seller/202412/conversations`).
 * 4. Append the raw JSON body unless the request is multipart/form-data.
 * 5. Wrap the string with the app secret on both sides.
 * 6. HMAC-SHA256 it with the app secret as key, hex encoded.
 */
export function signRequest(input: {
  path: string
  query: Record<string, string | number | undefined>
  body?: string
  appSecret: string
  multipart?: boolean
}): string {
  const keys = Object.keys(input.query)
    .filter((k) => k !== "sign" && k !== "access_token" && input.query[k] !== undefined)
    .sort()
  let base = input.path + keys.map((k) => `${k}${input.query[k]}`).join("")
  if (!input.multipart && input.body) base += input.body
  const wrapped = input.appSecret + base + input.appSecret
  return createHmac("sha256", input.appSecret).update(wrapped).digest("hex")
}
