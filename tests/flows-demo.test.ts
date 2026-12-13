import { beforeEach, describe, expect, it } from "vitest"
import { freshDataDir } from "./setup"
import * as svc from "@/lib/core/service"
import { load, mutate } from "@/lib/core/store"
import { sampleMetrics } from "@/lib/core/sample-metrics"
import { seedState } from "@/lib/demo/demo-shop"
import { demoCreators } from "@/lib/demo/seed"

beforeEach(() => {
  freshDataDir()
})

describe("demo seed tells one consistent story", () => {
  it("is deterministic for a given clock and keeps the stable ids", () => {
    const now = Date.UTC(2026, 11, 12, 15)
    expect(JSON.stringify(seedState(now))).toBe(JSON.stringify(seedState(now)))
    const s = seedState(now)
    expect(s.campaigns.map((c) => [c.id, c.name])).toEqual([
      ["cmp_vitc", "Vitamin C Serum launch"],
      ["cmp_spf", "SPF summer push"],
    ])
    expect(s.demo.samples.map((x) => x.id)).toEqual(Array.from({ length: 12 }, (_, i) => `sa_${i + 1}`))
    for (let i = 1; i <= 12; i++) expect(s.demo.conversations.some((c) => c.id === `cv_${i}`)).toBe(true)
    for (let i = 0; i < 12; i++) expect(s.outreach.some((o) => o.id === `or_${i}`)).toBe(true)
  })

  it("keeps every thread chronological and every creator in one conversation", () => {
    const s = seedState()
    for (const c of s.demo.conversations) {
      const times = c.messages.map((m) => m.at)
      expect(times).toEqual([...times].sort((a, b) => a - b))
      expect(c.updatedAt).toBe(c.messages.filter((m) => m.type === "TEXT").at(-1)!.at)
    }
    const creators = s.demo.conversations.map((c) => c.creatorId)
    expect(new Set(creators).size).toBe(creators.length)
  })

  it("logs exactly what the records show", () => {
    const s = seedState()
    const agentSent = s.outreach.filter((o) => o.campaignId === "cmp_vitc" && o.source === "mcp" && o.status === "sent")
    const approvals = s.activity.filter((a) => a.action === "approval.approve")
    expect(approvals.length).toBe(agentSent.length)
    const queued = s.activity.filter((a) => a.action === "outreach.send" && a.source === "mcp")
    expect(queued.reduce((n, a) => n + Number(/(\d+) awaiting/.exec(a.summary)![1]), 0)).toBe(agentSent.length)
    // Each message was queued before a human approved it.
    for (const o of agentSent) expect(queued.some((q) => q.at < o.at)).toBe(true)

    for (const a of s.activity.filter((x) => x.action === "inbox.reply")) {
      const handle = a.summary.replace("Replied to @", "")
      const creator = demoCreators().find((c) => c.handle === handle)!
      const conv = s.demo.conversations.find((c) => c.creatorId === creator.id)!
      expect(conv.messages.some((m) => m.from === "seller" && m.type === "TEXT" && m.at === a.at)).toBe(true)
    }
    const times = s.activity.map((a) => a.at)
    expect(times).toEqual([...times].sort((a, b) => b - a))
  })

  it("funnel stages are nested and come from invited creators", async () => {
    const o = await svc.overview()
    const values = o.funnel.map((f) => f.value)
    expect(values).toEqual([16, 11, 3, 2])
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeLessThanOrEqual(values[i - 1])
    expect(o.kpis.pendingSamples).toBe(6)
    expect(o.kpis.unread).toBe(3)
    expect(o.kpis.contactedWeek).toBe(12)
    expect(sampleMetrics(load().demo.samples)).toMatchObject({ shipped: 4, mature: 2, posted: 2, rate: 1 })
  })

  it("campaign stats match the conversations", async () => {
    const list = await svc.listCampaigns()
    const stats = Object.fromEntries(list.map((c) => [c.id, c.stats]))
    expect(stats.cmp_vitc).toEqual({ sent: 12, pending: 0, replied: 8 })
    expect(stats.cmp_spf).toEqual({ sent: 4, pending: 0, replied: 3 })
  })

  it("the seeded agent answer matches what the reply suggester drafts", async () => {
    const answered = load().demo.conversations.find((c) => c.id === "cv_4")!
    const asked = answered.messages.find((m) => m.from === "creator")!
    expect(asked.text).toMatch(/commission/)
    // Draft the same reply by looking at the thread before the agent answered.
    mutate((s) => {
      const c = s.demo.conversations.find((x) => x.id === "cv_4")!
      c.messages = c.messages.slice(0, -1)
    })
    const draft = await svc.suggestReply("cv_4")
    expect(answered.messages.at(-1)!.text).toBe(draft)
  })

  it("report covers only its window", async () => {
    const r30 = await svc.report(30)
    expect(r30.outreach.total).toBe(12)
    expect(r30.conversations).toBe(12)
    const r60 = await svc.report(60)
    expect(r60.outreach.total).toBe(16)
    expect(r60.replied).toBe(11)
  })
})
