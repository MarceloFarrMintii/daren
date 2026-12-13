import { describe, expect, it } from "vitest"
import { checkOutreach, DEFAULT_GUARDRAILS, needsApproval } from "@/lib/core/guardrails"
import type { Creator } from "@/lib/core/types"

const creator: Creator = {
  id: "cr_1", handle: "maya.glows", name: "Maya Reyes", hue: 10, followers: 50_000, gmv30d: 8_000, unitsSold30d: 300,
  avgViews: 12_000, engagementRate: 0.07, categories: ["Beauty & Personal Care"], region: "US", contentMix: { video: 0.8, live: 0.2 }, bio: "", eligible: true,
}
const now = Date.UTC(2026, 11, 12)
const base = {
  creator, text: "Hi Maya! Want a free sample?", now, settings: DEFAULT_GUARDRAILS,
  quota: { weeklyLimit: 300, used: 10, resetsAt: now + 1e8 }, history: [], doNotContact: [], unansweredInThread: 0, existingRelationship: false,
}

describe("checkOutreach", () => {
  it("allows a clean first message", () => {
    expect(checkOutreach(base)).toEqual([])
  })
  it("blocks off-platform contact and unfilled placeholders", () => {
    const r = checkOutreach({ ...base, text: "Text me on WhatsApp {{first_name}}" })
    expect(r.join(" ")).toMatch(/whatsapp/)
    expect(r.join(" ")).toMatch(/placeholder/)
  })
  it("respects the weekly quota reserve", () => {
    const r = checkOutreach({ ...base, quota: { ...base.quota, used: 270 } })
    expect(r.join(" ")).toMatch(/quota/i)
  })
  it("existing relationships do not use quota", () => {
    expect(checkOutreach({ ...base, quota: { ...base.quota, used: 300 }, existingRelationship: true })).toEqual([])
  })
  it("never allows more unanswered messages than the demo limit of 5", () => {
    const r = checkOutreach({ ...base, settings: { ...DEFAULT_GUARDRAILS, maxMessagesBeforeReply: 99 }, unansweredInThread: 5, existingRelationship: true })
    expect(r.join(" ")).toMatch(/limit 5/)
  })
  it("enforces cooldown, do-not-contact, eligibility and follower minimum", () => {
    const history = [{ id: "o", creatorId: "cr_1", text: "x", status: "sent" as const, source: "mcp" as const, at: now - 3 * 86_400_000 }]
    expect(checkOutreach({ ...base, history }).join(" ")).toMatch(/cooldown/)
    expect(checkOutreach({ ...base, doNotContact: ["cr_1"] }).join(" ")).toMatch(/do-not-contact/)
    expect(checkOutreach({ ...base, creator: { ...creator, eligible: false } }).join(" ")).toMatch(/eligible/)
    expect(checkOutreach({ ...base, creator: { ...creator, followers: 200 } }).join(" ")).toMatch(/follower minimum/)
  })
  it("agents need approval, humans in the dashboard do not", () => {
    expect(needsApproval(DEFAULT_GUARDRAILS, "mcp")).toBe(true)
    expect(needsApproval(DEFAULT_GUARDRAILS, "ui")).toBe(false)
  })
})
