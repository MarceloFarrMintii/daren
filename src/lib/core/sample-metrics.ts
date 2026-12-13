import type { SampleApplication } from "./types"

const DAY = 86400000

/** One row per sample. Unknown deliveries and open observation windows stay out of the denominator. */
export function sampleMetrics(samples: SampleApplication[], now = Date.now()) {
  const shipped = samples.filter(s => s.status === "SHIPPED" || s.status === "CONTENT_POSTED")
  const delivered = shipped.filter(s => s.deliveredAt && s.deliveredAt <= now)
  const mature = delivered.filter(s => now - s.deliveredAt! >= 21 * DAY)
  const posted = mature.filter(s => s.status === "CONTENT_POSTED" && s.postedAt &&
    s.postedAt >= s.deliveredAt! && s.postedAt <= s.deliveredAt! + 21 * DAY)
  const due = delivered.filter(s => s.status === "SHIPPED" && !s.followedUpAt && now - s.deliveredAt! >= 7 * DAY)
  return {
    shipped: shipped.length, delivered: delivered.length, missing: shipped.length - delivered.length,
    open: delivered.length - mature.length, mature: mature.length, posted: posted.length,
    rate: mature.length ? posted.length / mature.length : null,
    due: due.sort((a,b) => a.deliveredAt! - b.deliveredAt!).map(s => s.id),
  }
}
