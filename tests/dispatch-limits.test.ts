import { beforeEach, expect, it, vi } from "vitest"
import { freshDataDir } from "./setup"
import { load, mutate } from "@/lib/core/store"
import {
  provider,
  resetDemo,
  sendOutreach,
  decideApprovals,
  planOutreach,
  getGuardrails,
  updateGuardrails,
} from "@/lib/core/service"
import { followUpSample, markMilestone } from "@/lib/core/demo-workflows"
import { sampleMetrics } from "@/lib/core/sample-metrics"

beforeEach(() => {
  freshDataDir()
})

const campaignId = "cmp_vitc"

async function candidates() {
  const plan = await planOutreach({ campaignId, limit: 3 }, "ui")
  expect(plan.items).toHaveLength(3)
  return plan.items.map(({ creator, message }) => ({ creatorId: creator.id, message }))
}

function leaveOneSlot(kind: "weekly" | "daily") {
  mutate((s) => {
    if (kind === "weekly") s.demo.quotaUsed = 269
    else
      s.guardrails.dailyCap = 1 + s.outreach.filter((o) => o.status === "sent" && Date.now() - o.at < 86400000).length
  })
}

for (const kind of ["weekly", "daily"] as const) {
  it("respects the last " + kind + " slot across distinct concurrent sends", async () => {
    const items = await candidates()
    leaveOneSlot(kind)
    const before = load().demo.quotaUsed
    const results = (await Promise.all(items.map((item) => sendOutreach({ campaignId, items: [item] }, "ui")))).flat()
    expect(results.filter((r) => r.status === "sent")).toHaveLength(1)
    expect(load().demo.quotaUsed).toBe(before + 1)
    expect(results.filter((r) => r.reasons?.some((reason) => reason.toLowerCase().includes(kind)))).toHaveLength(2)
  })

  it("rechecks the last " + kind + " slot across separate approval actions", async () => {
    const items = await candidates()
    const queued = await sendOutreach({ campaignId, items }, "mcp")
    leaveOneSlot(kind)
    const before = load().demo.quotaUsed
    const results = (await Promise.all(queued.map((item) => decideApprovals([item.recordId], true, "ui")))).flat()
    expect(results.filter((r) => r.status === "sent")).toHaveLength(1)
    expect(results.filter((r) => r.status === "blocked")).toHaveLength(2)
    expect(load().demo.quotaUsed).toBe(before + 1)
  })
}

it("keeps samples from being marked posted while their follow-up is being sent", async () => {
  const [id] = sampleMetrics(load().demo.samples).due
  const followUp = followUpSample(id, "Have you tried the sample?")
  const post = () => markMilestone(id, "post")
  expect(post).toThrow(/in progress/i)
  await followUp
  expect(post()).toBe("CONTENT_POSTED")
})

it("keeps the invitation approval setting in force when it is enabled during planning", async () => {
  const items = await candidates()
  updateGuardrails({ requireApproval: false }, "ui")
  const operation = sendOutreach({ campaignId, items }, "mcp")
  updateGuardrails({ requireApproval: true }, "ui")
  expect(getGuardrails().requireApproval).toBe(true)
  expect((await operation).every((r) => r.status === "pending_approval")).toBe(true)
})
it("preserves the review requested when a batch started", async () => {
  const items = await candidates()
  const operation = sendOutreach({ campaignId, items }, "cli")
  updateGuardrails({ requireApproval: false }, "ui")
  expect((await operation).every((r) => r.status === "pending_approval")).toBe(true)
})

it("releases the invitation turn after a failed provider read", async () => {
  const [first, second] = await candidates()
  const mock = vi.spyOn(provider(), "getQuota").mockRejectedValueOnce(new Error("shop busy"))
  try {
    await expect(sendOutreach({ campaignId, items: [first] }, "ui")).rejects.toThrow(/shop busy/)
    const [r] = await sendOutreach({ campaignId, items: [second] }, "ui")
    expect(r.status).toBe("sent")
  } finally {
    mock.mockRestore()
  }
})

it("shares the last slot between a dashboard send and approval", async () => {
  const [first, second] = await candidates()
  const [draft] = await sendOutreach({ campaignId, items: [first] }, "api")
  leaveOneSlot("weekly")
  const attempts = await Promise.all([
    decideApprovals([draft.recordId], true, "ui"),
    sendOutreach({ campaignId, items: [second] }, "ui"),
  ])
  expect(
    attempts
      .flat()
      .map((r) => r.status)
      .sort()
  ).toEqual(["blocked", "sent"])
  expect(load().demo.quotaUsed).toBe(270)
})

it("does not reset a store halfway through a sample follow-up", async () => {
  const [id] = sampleMetrics(load().demo.samples).due
  const operation = followUpSample(id, "Is there anything I can help with?")
  expect(() => resetDemo()).toThrow(/in progress/i)
  await operation
  expect(() => resetDemo()).not.toThrow()
})
