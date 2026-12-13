import type { Category, Creator, Product } from "./types"

export const DEFAULT_TEMPLATE =
  "Hi {{first_name}}! Loved your recent {{category}} videos. We'd like to send you our {{product}} for free and offer {{commission}}% commission on every sale. Interested in a sample?"

/** 0–100 fit score with human-readable reasons. */
export function scoreCreator(c: Creator, target: { categories?: Category[]; product?: Product }, pool: Creator[]) {
  const reasons: string[] = []
  let score = 0

  const wanted = target.categories?.length ? target.categories : target.product ? [target.product.category] : []
  if (!wanted.length || c.categories.some((x) => wanted.includes(x))) {
    score += 35
    if (wanted.length) reasons.push(`Posts in ${c.categories.find((x) => wanted.includes(x))}`)
  }

  const gmvRank = percentile(pool.map((x) => x.gmv30d), c.gmv30d)
  score += Math.round(gmvRank * 30)
  if (gmvRank > 0.75) reasons.push(`Top ${Math.max(1, Math.round((1 - gmvRank) * 100))}% GMV ($${compact(c.gmv30d)}/30d)`)

  const eng = Math.min(1, c.engagementRate / 0.1)
  score += Math.round(eng * 20)
  if (c.engagementRate >= 0.06) reasons.push(`${(c.engagementRate * 100).toFixed(1)}% engagement`)

  const reach = Math.min(1, c.avgViews / Math.max(1, c.followers) / 0.3)
  score += Math.round(reach * 15)
  if (reach > 0.7) reasons.push(`${compact(c.avgViews)} avg views`)

  if (!c.eligible) reasons.push("Not outreach-eligible this week")
  return { score: Math.min(100, score), reasons }
}

export function renderTemplate(template: string, c: Creator, product?: Product, commission?: number, wanted?: Category[]) {
  const category = (c.categories.find((x) => wanted?.includes(x)) ?? c.categories[0] ?? "").toLowerCase().replace(" & ", " and ")
  const rate = commission ?? product?.commissionRate
  const vars: Record<string, string | undefined> = {
    first_name: c.name.split(" ")[0],
    name: c.name,
    handle: "@" + c.handle,
    category,
    product: product?.title ?? "our product",
    // Unknown commission stays a {{placeholder}} so the guardrails flag it instead of sending "offer % commission".
    commission: rate === undefined ? undefined : String(rate),
    gmv: "$" + compact(c.gmv30d),
    followers: compact(c.followers),
  }
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => Object.hasOwn(vars, k) ? vars[k] ?? m : m)
}

function percentile(values: number[], v: number) {
  if (!values.length) return 0
  return values.filter((x) => x <= v).length / values.length
}

export function compact(n: number) {
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n)
}
