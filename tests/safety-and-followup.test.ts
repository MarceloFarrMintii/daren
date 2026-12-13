import { beforeEach, expect, it, vi } from "vitest"
import { freshDataDir } from "./setup"
import { load, mutate } from "@/lib/core/store"
import * as svc from "@/lib/core/service"
import { sampleMetrics } from "@/lib/core/sample-metrics"
import { markMilestone, followUpSample } from "@/lib/core/demo-workflows"
import { commissionReply, sampleReply } from "@/lib/core/replies"
import { TikTokShopClient } from "@/lib/tiktok/client"

beforeEach(() => {
  freshDataDir()
})

it("refuses a mixed sample batch before deciding the first valid id", async () => {
  const before = load()
  await expect(svc.reviewSamples(["sa_1", "missing"], "APPROVE", undefined, "ui")).rejects.toThrow(/Unknown sample/)
  expect(load()).toEqual(before)
})

it("does not let a shipping event precede the decision", () => {
  const approved = load().demo.samples.find((x) => x.status === "APPROVED")!
  expect(() => markMilestone(approved.id, "ship", approved.decidedAt! - 1)).toThrow(/no longer available/)
})

it("starts only one follow-up even under concurrent attempts", async () => {
  const before = load()
  const [id] = sampleMetrics(before.demo.samples).due
  const results = await Promise.allSettled([
    followUpSample(id, "How was the sample?"),
    followUpSample(id, "How was it?"),
  ])
  expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1)
  expect(load().demo.quotaUsed).toBe(before.demo.quotaUsed + 1)
  expect(sampleMetrics(load().demo.samples).due).not.toContain(id)
  await expect(followUpSample(id, "One more?")).rejects.toThrow(/not due/)
})

it("keeps blocked check-ins due and refuses follow-up after a recorded post", async () => {
  const [id] = sampleMetrics(load().demo.samples).due
  await expect(followUpSample(id, "Contact me on Telegram")).rejects.toThrow(/blocked phrase/i)
  expect(sampleMetrics(load().demo.samples).due).toContain(id)
  markMilestone(id, "post")
  await expect(followUpSample(id, "How was the sample?")).rejects.toThrow(/not due/)
})

it("honors do-not-contact in an existing sample conversation and never spends another invite", async () => {
  const before = load()
  const thread = before.demo.conversations.find((c) => c.id === "cv_1")!
  const [id] = sampleMetrics(before.demo.samples).due
  mutate((s) => {
    s.demo.samples.find((sample) => sample.id === id)!.creatorId = thread.creatorId
  })
  svc.setDoNotContact(thread.creatorId, true, "ui")
  await expect(followUpSample(id, "Checking in")).rejects.toThrow(/do-not-contact/)
  svc.setDoNotContact(thread.creatorId, false, "ui")
  expect(await followUpSample(id, "Checking in")).toBe(thread.id)
  expect(load().demo.quotaUsed).toBe(before.demo.quotaUsed)
})

it("does not invent a commission, promise expedited shipping or assume delivery", () => {
  expect(commissionReply("Alex")).not.toMatch(/%/)
  expect(commissionReply("Alex", 22)).toContain("22% commission")
  expect(sampleReply("Alex", "the serum", { status: "REJECTED" })).toContain("couldn't approve")
  expect(sampleReply("Alex", "the serum", { status: "PENDING" })).not.toMatch(/ships in|approved/)
  expect(sampleReply("Alex", "the serum", { status: "SHIPPED", deliveredAt: 155 })).toContain("delivered")
})

it("never retries an ambiguous write or follows a redirect", async () => {
  const mock = vi.fn(async () => new Response("try later", { status: 503 }))
  const client = new TikTokShopClient({
    appKey: "k",
    appSecret: "s",
    accessToken: "x",
    fetchImpl: mock as typeof fetch,
    retries: 3,
  })
  await expect(client.request({ method: "POST", path: "/test", body: {} })).rejects.toThrow()
  expect(mock).toHaveBeenCalledTimes(1)
  expect(mock).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ redirect: "error", method: "POST" }))
})

it("does not let a plan silently swap the product attached to a campaign", async () => {
  await expect(svc.planOutreach({ campaignId: "cmp_vitc", productId: "pr_lip" }, "mcp")).rejects.toThrow(/must match/)
  await expect(svc.planOutreach({ productId: "missing" }, "mcp")).rejects.toThrow(/Unknown product/)
})
it.each(["{{达人姓名}}", "{{custom.field}}", "{{ }}", "{{constructor}}", "{{first_name"])(
  "blocks incomplete or unknown template field %s in drafts and replies",
  async (field) => {
    const plan = await svc.planOutreach({ campaignId: "cmp_vitc", template: "Hi " + field + "!", limit: 1 }, "ui")
    expect(plan.items[0].message).toContain(field)
    expect(plan.items[0].blocked.join(" ")).toMatch(/placeholder/)
    await expect(svc.replyTo("cv_1", "Hi " + field + "!", "api")).rejects.toThrow(/placeholder/)
  }
)
