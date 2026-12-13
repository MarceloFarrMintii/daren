import { beforeAll, describe, expect, it } from "vitest"
import { freshDataDir } from "./setup"

let svc: typeof import("@/lib/core/service")
beforeAll(async () => {
  freshDataDir()
  svc = await import("@/lib/core/service")
})

describe("outreach flow on the demo shop", () => {
  it("plans fresh, ranked creators with rendered messages", async () => {
    const plan = await svc.planOutreach({ campaignId: "cmp_vitc", limit: 10 }, "mcp")
    expect(plan.items.length).toBe(10)
    expect(plan.items[0].score).toBeGreaterThanOrEqual(plan.items[9].score)
    for (const i of plan.items) {
      expect(i.message).not.toMatch(/\{\{/)
      expect(i.message).toContain(i.creator.name.split(" ")[0])
    }
  })

  it("queues agent messages for approval, then sends on approval", async () => {
    const plan = await svc.planOutreach({ campaignId: "cmp_vitc", limit: 5 }, "mcp")
    const ok = plan.items.filter((i) => !i.blocked.length).slice(0, 3)
    const res = await svc.sendOutreach({ campaignId: "cmp_vitc", items: ok.map((i) => ({ creatorId: i.creator.id, message: i.message })) }, "mcp")
    expect(res.every((r) => r.status === "pending_approval")).toBe(true)

    const before = (await svc.provider().getQuota()).used
    const approvals = await svc.listApprovals()
    expect(approvals.length).toBe(3)
    const decided = await svc.decideApprovals(approvals.map((a) => a.id), true, "ui")
    expect(decided.every((d) => d.status === "sent")).toBe(true)
    expect((await svc.provider().getQuota()).used).toBe(before + 3)
  })

  it("never plans creators the shop already talks to", async () => {
    const plan = await svc.planOutreach({ campaignId: "cmp_vitc", limit: 50 }, "mcp")
    const contacted = new Set((await svc.inbox()).map((c) => c.creatorId))
    expect(contacted.size).toBeGreaterThan(12)
    expect(plan.items.some((i) => contacted.has(i.creator.id))).toBe(false)
  })

  it("blocks off-platform messages from humans too", async () => {
    const plan = await svc.planOutreach({ campaignId: "cmp_vitc", limit: 1 }, "ui")
    const res = await svc.sendOutreach({ items: [{ creatorId: plan.items[0].creator.id, message: "DM me on whatsapp" }] }, "ui")
    expect(res[0].status).toBe("blocked")
  })

  it("reviews samples and logs activity", async () => {
    const pending = await svc.samples("PENDING")
    expect(pending.length).toBeGreaterThan(0)
    await svc.reviewSamples([pending[0].id], "APPROVE", undefined, "mcp")
    expect((await svc.samples("PENDING")).length).toBe(pending.length - 1)
    expect(svc.activity(5).some((a) => a.action === "sample.review" && a.source === "mcp")).toBe(true)
  })

  it("replies respect the unanswered-message limit", async () => {
    const conv = (await svc.inbox()).find((c) => !c.awaitingUs)!
    await expect(async () => {
      for (let i = 0; i < 6; i++) await svc.replyTo(conv.id, `Follow-up ${i}`, "mcp")
    }).rejects.toThrow(/reply/)
  })
})
