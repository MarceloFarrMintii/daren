import { beforeEach, describe, expect, it } from "vitest"
import { freshDataDir } from "./setup"
import * as svc from "@/lib/core/service"
import { load, mutate } from "@/lib/core/store"
import type { Campaign } from "@/lib/core/types"

beforeEach(() => {
  freshDataDir()
})

async function firstDraft() {
  const { items } = await svc.planOutreach({ campaignId: "cmp_vitc", limit: 1 }, "mcp")
  return { creatorId: items[0].creator.id, message: items[0].message }
}

function changeCampaign(status: Campaign["status"] | "remove" | "replace-product") {
  mutate((s) => {
    const campaign = s.campaigns.find((c) => c.id === "cmp_vitc")!
    if (status === "remove") s.campaigns = s.campaigns.filter((c) => c.id !== campaign.id)
    else if (status === "replace-product") campaign.productId = "pr_lip"
    else campaign.status = status
  })
}

describe("outreach campaign state", () => {
  it("keeps ended campaigns in history but refuses to plan or draft for them", async () => {
    const historical = (await svc.listCampaigns()).find((c) => c.id === "cmp_spf")
    expect(historical?.stats.sent).toBe(4)
    await expect(svc.planOutreach({ campaignId: "cmp_spf" }, "api")).rejects.toThrow(/not active/)
    await expect(svc.draftFor({ campaignId: "cmp_spf", creatorIds: ["cr_1"] })).rejects.toThrow(/not active/)
  })

  it.each(["api", "mcp", "cli", "ui"] as const)(
    "refuses a closed campaign from %s before writing",
    async (source) => {
      const item = await firstDraft()
      const before = load()
      await expect(svc.sendOutreach({ campaignId: "cmp_spf", items: [item] }, source)).rejects.toThrow(/not active/)
      expect(load()).toEqual(before)
    }
  )

  it("does not silently drop an empty campaign id", async () => {
    const item = await firstDraft()
    await expect(svc.sendOutreach({ campaignId: "", items: [item] }, "ui")).rejects.toThrow(/Unknown campaign/)
    await expect(svc.planOutreach({ campaignId: "" }, "mcp")).rejects.toThrow(/Unknown campaign/)
  })

  it.each(["done", "draft", "remove", "replace-product"] as const)(
    "checks %s again when approving a draft",
    async (status) => {
      const item = await firstDraft()
      const [queued] = await svc.sendOutreach({ campaignId: "cmp_vitc", items: [item] }, "api")
      const before = load().demo
      changeCampaign(status)
      const [result] = await svc.decideApprovals([queued.recordId], true, "ui")
      expect(result.status).toBe("blocked")
      expect(result.reasons?.join(" ")).toMatch(/campaign/i)
      expect(load().demo.quotaUsed).toBe(before.quotaUsed)
      expect(load().demo.conversations).toEqual(before.conversations)
      expect((await svc.listApprovals()).length).toBe(0)
    }
  )

  it("catches a campaign ending while a direct send is waiting for its turn", async () => {
    const item = await firstDraft()
    const before = load().demo.quotaUsed
    const sending = svc.sendOutreach({ campaignId: "cmp_vitc", items: [item] }, "ui")
    changeCampaign("done")
    const [result] = await sending
    expect(result.status).toBe("blocked")
    expect(result.reasons).toContain("Campaign cmp_vitc is not active")
    expect(load().demo.quotaUsed).toBe(before)
  })

  it("still allows rejection of a stale invitation", async () => {
    const item = await firstDraft()
    const [queued] = await svc.sendOutreach({ campaignId: "cmp_vitc", items: [item] }, "cli")
    changeCampaign("done")
    const [result] = await svc.decideApprovals([queued.recordId], false, "ui")
    expect(result.status).toBe("rejected")
  })
})
