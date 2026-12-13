import type { Creator, CreatorFilters } from "./types"

export function matchesFilters(c: Creator, f: CreatorFilters) {
  if (f.query) {
    const q = f.query.trim().replace(/^@/, "").toLowerCase()
    if (!c.handle.includes(q) && !c.name.toLowerCase().includes(q) && !c.bio.toLowerCase().includes(q) && !c.categories.some((x) => x.toLowerCase().includes(q))) return false
  }
  if (f.categories?.length && !c.categories.some((x) => f.categories!.includes(x))) return false
  if (f.minFollowers && c.followers < f.minFollowers) return false
  if (f.maxFollowers && c.followers > f.maxFollowers) return false
  if (f.minGmv && c.gmv30d < f.minGmv) return false
  if (f.minEngagement && c.engagementRate < f.minEngagement) return false
  return true
}
