import { beforeEach, describe, expect, it } from "vitest"
import { freshDataDir } from "./setup"
import * as svc from "@/lib/core/service"
import { load, mutate } from "@/lib/core/store"
import { checkOutreach, DEFAULT_GUARDRAILS } from "@/lib/core/guardrails"
import { renderTemplate } from "@/lib/core/outreach"
import { demoCreators } from "@/lib/demo/seed"

beforeEach(() => {
  freshDataDir()
})

async function queue(n: number) {
  const plan = await svc.planOutreach({ campaignId: "cmp_vitc", limit: n }, "mcp")
  const items = plan.items.filter((i) => !i.blocked.length).map((i) => ({ creatorId: i.creator.id, message: i.message }))
  const res = await svc.sendOutreach({ campaignId: "cmp_vitc", items }, "mcp")
  return { items, res }
}

const pending = () => load().outreach.filter((o) => o.status === "pending_approval")
const quotaUsed = async () => (await svc.provider().getQuota()).used

describe("repeated agent sends", () => {
  it("does not queue the same creator twice", async () => {
    const { items, res } = await queue(3)
    expect(res.every((r) => r.status === "pending_approval")).toBe(true)
    const again = await svc.sendOutreach({ campaignId: "cmp_vitc", items }, "mcp")
    expect(again.every((r) => r.status === "blocked" && /awaiting approval/.test(r.reasons![0]))).toBe(true)
    expect(pending().length).toBe(3)
  })

  it("re-planning skips creators already in the queue", async () => {
    const { items } = await queue(3)
    const plan = await svc.planOutreach({ campaignId: "cmp_vitc", limit: 10 }, "mcp")
    const queued = new Set(items.map((i) => i.creatorId))
    expect(plan.items.some((i) => queued.has(i.creator.id))).toBe(false)
  })

  it("blocks a creator listed twice in one batch", async () => {
    const plan = await svc.planOutreach({ campaignId: "cmp_vitc", limit: 1 }, "ui")
    const item = { creatorId: plan.items[0].creator.id, message: plan.items[0].message }
    const before = await quotaUsed()
    const res = await svc.sendOutreach({ campaignId: "cmp_vitc", items: [item, item] }, "ui")
    expect(res.map((r) => r.status)).toEqual(["sent", "blocked"])
    expect(res[1].reasons![0]).toMatch(/more than once/)
    expect(await quotaUsed()).toBe(before + 1)
  })

  it("sends once when the same dashboard batch is submitted twice at the same time", async () => {
    const plan = await svc.planOutreach({ campaignId: "cmp_vitc", limit: 2 }, "ui")
    const items = plan.items.map((i) => ({ creatorId: i.creator.id, message: i.message }))
    const before = await quotaUsed()
    const [a, b] = await Promise.all([svc.sendOutreach({ campaignId: "cmp_vitc", items }, "ui"), svc.sendOutreach({ campaignId: "cmp_vitc", items }, "ui")])
    const sent = [...a, ...b].filter((r) => r.status === "sent")
    expect(sent.length).toBe(2)
    expect(await quotaUsed()).toBe(before + 2)
    for (const { creatorId } of items) {
      const conv = load().demo.conversations.find((c) => c.creatorId === creatorId)!
      expect(conv.messages.filter((m) => m.type === "TEXT").length).toBe(1)
    }
  })

  it("rejects an unknown campaign instead of sending without one", async () => {
    await expect(svc.sendOutreach({ campaignId: "cmp_nope", items: [{ creatorId: "x", message: "hi" }] }, "mcp")).rejects.toThrow(/Unknown campaign/)
  })
})

describe("repeated approvals", () => {
  it("approving the same batch twice sends once and refuses the repeat", async () => {
    await queue(3)
    const ids = pending().map((o) => o.id)
    const before = await quotaUsed()
    const start = Date.now()
    const first = await svc.decideApprovals([...ids, ids[0]], true, "ui")
    expect(first.map((r) => r.status)).toEqual(["sent", "sent", "sent"])
    await expect(svc.decideApprovals(ids, true, "ui")).rejects.toThrow(/already approved or rejected/)
    expect(await quotaUsed()).toBe(before + 3)
    expect(svc.activity(10).filter((a) => a.action === "approval.approve" && a.at >= start).length).toBe(1)
  })

  it("a double click on approve sends each message once", async () => {
    await queue(2)
    const ids = pending().map((o) => o.id)
    const before = await quotaUsed()
    const results = await Promise.allSettled([svc.decideApprovals(ids, true, "ui"), svc.decideApprovals(ids, true, "ui")])
    const sent = results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])).filter((r) => r.status === "sent")
    expect(sent.length).toBe(2)
    expect(await quotaUsed()).toBe(before + 2)
    expect(load().outreach.filter((o) => ids.includes(o.id)).every((o) => o.status === "sent")).toBe(true)
  })

  it("does not send a queued invitation after a human already contacted the creator", async () => {
    await queue(1)
    const rec = pending()[0]
    mutate((s) => {
      s.outreach.unshift({ id: "or_manual", creatorId: rec.creatorId, text: "hi", status: "sent", source: "ui", at: Date.now() })
    })
    const [res] = await svc.decideApprovals([rec.id], true, "ui")
    expect(res.status).toBe("blocked")
    expect(res.reasons![0]).toMatch(/already contacted/)
  })

  it("logs blocked approvals honestly", async () => {
    await queue(3)
    mutate((s) => {
      s.guardrails.dailyCap = s.outreach.filter((o) => o.status === "sent" && Date.now() - o.at < 86_400_000).length + 1
    })
    const out = await svc.decideApprovals(pending().map((o) => o.id), true, "ui")
    expect(out.map((r) => r.status)).toEqual(["sent", "blocked", "blocked"])
    expect(svc.activity(1)[0].summary).toBe("Approved 3 agent messages (1 sent, 2 blocked by guardrails)")
  })
})

describe("repeated sample reviews", () => {
  it("decides each request once and refuses a repeated batch", async () => {
    const ids = (await svc.samples("PENDING")).slice(0, 2).map((x) => x.id)
    const out = await svc.reviewSamples([...ids, ids[0]], "APPROVE", undefined, "mcp")
    expect(out.map((x) => x.id)).toEqual(ids)
    expect(svc.activity(1)[0].summary).toBe("Approved 2 sample requests")
    await expect(svc.reviewSamples(ids, "REJECT", undefined, "ui")).rejects.toThrow(/Already decided: sa_\d+ is APPROVED/)
    expect((await svc.samples()).filter((x) => ids.includes(x.id)).every((x) => x.status === "APPROVED")).toBe(true)
  })

  it("skips requests decided since the page loaded and reports the rest", async () => {
    const ids = (await svc.samples("PENDING")).slice(0, 3).map((x) => x.id)
    await svc.reviewSamples([ids[0]], "APPROVE", undefined, "mcp")
    const out = await svc.reviewSamples(ids, "APPROVE", undefined, "ui")
    expect(out.map((x) => x.id)).toEqual(ids.slice(1))
    expect(svc.activity(1)[0].summary).toBe("Approved 2 sample requests")
  })
})

describe("inbox replies", () => {
  it("shows the same unanswered limit that replies enforce", async () => {
    const conv = (await svc.inbox()).find((c) => !c.awaitingUs)!
    const before = await svc.conversation(conv.id)
    let sent = 0
    try {
      for (let i = 0; i < 6; i++) {
        await svc.replyTo(conv.id, `Follow-up ${i}`, "ui")
        sent++
      }
    } catch (e) {
      expect((e as Error).message).toMatch(/Wait for the creator/)
    }
    expect(sent).toBe(before!.remainingBeforeReply)
    expect((await svc.conversation(conv.id))!.remainingBeforeReply).toBe(0)
  })

  it("refuses empty, templated and do-not-contact replies", async () => {
    const conv = (await svc.inbox()).find((c) => c.awaitingUs)!
    await expect(svc.replyTo(conv.id, "   ", "mcp")).rejects.toThrow(/empty/)
    await expect(svc.replyTo(conv.id, "Hi {{first_name}}!", "mcp")).rejects.toThrow(/placeholder/)
    svc.setDoNotContact(conv.creatorId, true, "ui")
    await expect(svc.replyTo(conv.id, "Thanks!", "mcp")).rejects.toThrow(/do-not-contact/)
  })

  it("suggestions quote the invited campaign and only claim real sample state", async () => {
    mutate((s) => {
      // Make the SPF campaign first so a naive "first campaign" lookup would quote 22%.
      s.campaigns.reverse()
    })
    const inbox = await svc.inbox()
    const asksCommission = inbox.find((c) => c.awaitingUs && /commission/i.test(c.lastMessage?.text ?? "") && c.id !== "cv_4")!
    expect(await svc.suggestReply(asksCommission.id)).toMatch(/20% commission/)
    const withPending = (await svc.samples("PENDING")).find((x) => inbox.some((c) => c.creatorId === x.creatorId && c.awaitingUs))!
    const conv = inbox.find((c) => c.creatorId === withPending.creatorId)!
    const text = await svc.suggestReply(conv.id)
    expect(text).not.toMatch(/just approved/)
    if (/sample/i.test(conv.lastMessage?.text ?? "")) expect(text).toMatch(/sample request/)
  })
})

describe("drafts and the demo shop", () => {
  it("leaves an unknown commission as a placeholder so guardrails block it", () => {
    const c = demoCreators()[0]
    const text = renderTemplate("Hi {{first_name}}, {{commission}}% on {{product}}", c)
    expect(text).toContain("{{commission}}")
    const reasons = checkOutreach({
      creator: c, text, now: Date.now(), settings: DEFAULT_GUARDRAILS, quota: { weeklyLimit: 300, used: 0, resetsAt: 0 },
      history: [], doNotContact: [], unansweredInThread: 0, existingRelationship: true,
    })
    expect(reasons.join(" ")).toMatch(/placeholder/)
  })

  it("delivers late creator replies in chronological order", async () => {
    const conv = load().demo.conversations.find((c) => c.id === "cv_3")!
    const lastAt = conv.messages.at(-1)!.at
    mutate((s) => {
      s.demo.pendingReplies.push({ conversationId: "cv_3", at: lastAt - 1000, text: "Late hello" })
    })
    const after = (await svc.provider().getConversation("cv_3"))!
    const times = after.messages.map((m) => m.at)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(after.messages.some((m) => m.text === "Late hello")).toBe(true)
  })
})
