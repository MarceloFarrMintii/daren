import { claim, inFlight } from "./dispatch"
import { mutate, load, nextId } from "./store"
import { sampleMetrics } from "./sample-metrics"
import { getGuardrails, planOutreach, provider, sendOutreach, replyTo } from "./service"

function assertDemo() {
  if (process.env.AFILIA_MODE === "live" || provider().mode !== "demo" || load().connection) {
    throw new Error("This walkthrough is only available in the simulated shop.")
  }
}

/** Seeded history and integration traffic must not count as a completed walkthrough. */
export function reviewedExample() {
  return load().outreach.some((record) => record.source === "system" && record.status !== "pending_approval")
}

/** A deterministic preview of the queue. No LLM call or API token required. */
export async function queueExample() {
  assertDemo()
  if (!getGuardrails().requireApproval) throw new Error("Enable human approval in Agent & API first.")
  const existing = load().outreach.filter((x) => x.status === "pending_approval")
  if (existing.length) return existing.length
  const campaignId = "cmp_vitc"
  const plan = await planOutreach({ campaignId, limit: 3 }, "system")
  const items = plan.items
    .filter((x) => !x.blocked.length)
    .map((x) => ({ creatorId: x.creator.id, message: x.message }))
  if (!items.length) throw new Error("No eligible creators. Check the shop limits or reset the demo in Shop settings.")
  assertDemo()
  if (!getGuardrails().requireApproval) throw new Error("Approval was disabled. Nothing queued.")
  const result = await sendOutreach({ campaignId, items }, "system")
  const count = result.filter((x) => x.status === "pending_approval").length
  if (!count) throw new Error(result[0]?.reasons?.[0] ?? "No drafts to review.")
  return count
}

export type Milestone = "ship" | "deliver" | "post"

export function markMilestone(id: string, step: Milestone, now = Date.now()) {
  assertDemo()
  if (inFlight.has("follow-up:" + id)) throw new Error("A follow-up for this sample is in progress.")
  return mutate((state) => {
    const sample = state.demo.samples.find((x) => x.id === id)
    if (!sample) throw new Error("Unknown sample")
    const activity = (summary: string) => {
      state.activity.unshift({
        id: nextId(state, "ac"),
        at: now,
        source: "ui",
        action: "sample." + step,
        summary: summary + " · " + id,
      })
      state.activity = state.activity.slice(0, 300)
    }
    if (step === "ship" && sample.status === "APPROVED" && now >= (sample.decidedAt ?? sample.appliedAt)) {
      sample.shippedAt = now
      sample.status = "SHIPPED"
      activity("Marked sample as shipped")
    } else if (
      step === "deliver" &&
      sample.status === "SHIPPED" &&
      !sample.deliveredAt &&
      now >= (sample.shippedAt ?? 0)
    ) {
      sample.deliveredAt = now
      activity("Recorded sample delivery")
    } else if (step === "post" && sample.status === "SHIPPED" && sample.deliveredAt && now >= sample.deliveredAt) {
      sample.postedAt = now
      sample.status = "CONTENT_POSTED"
      activity("Recorded creator post")
    } else {
      throw new Error("This step is no longer available. Refresh the sample list.")
    }
    return sample.status
  })
}

/** Manual demo check-in. Revalidate immediately before using the appropriate send path. */
export async function followUpSample(id: string, text: string) {
  assertDemo()
  const state = load()
  const sample = state.demo.samples.find((x) => x.id === id)
  if (!sample || !sampleMetrics([sample]).due.includes(id)) throw new Error("This sample is not due for follow-up.")
  const key = "follow-up:" + id
  if (!claim(key)) throw new Error("Follow-up already in progress.")
  try {
    const conversation = state.demo.conversations.find((c) => c.creatorId === sample.creatorId)
    let conversationId = conversation?.id
    if (conversationId) {
      await replyTo(conversationId, text, "ui")
    } else {
      const [result] = await sendOutreach({ items: [{ creatorId: sample.creatorId, message: text }] }, "ui")
      if (result.status !== "sent") throw new Error(result.reasons?.[0] ?? "Could not send follow-up.")
      conversationId = result.conversationId
    }
    mutate((s) => {
      const current = s.demo.samples.find((x) => x.id === id)
      if (!current) throw new Error("Sample unavailable.")
      current.followedUpAt = Date.now()
      s.activity.unshift({
        id: nextId(s, "ac"),
        at: current.followedUpAt,
        source: "ui",
        action: "sample.follow_up",
        summary: "Sent sample follow-up · " + id,
      })
      s.activity = s.activity.slice(0, 300)
    })
    return conversationId
  } finally {
    inFlight.delete(key)
  }
}
