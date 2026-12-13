import { beforeEach, expect, it } from "vitest"
import { freshDataDir } from "./setup"
import * as svc from "@/lib/core/service"
import { mutate, load } from "@/lib/core/store"

beforeEach(() => {
  freshDataDir()
  mutate(s => { delete s.connection })
  svc.resetDemo()
  mutate(s => { s.outreach = []; s.guardrails.dailyCap = 2 })
})

it.each(["ui", "mcp"] as const)("counts sent invites once for %s batches", async source => {
  const plan = await svc.planOutreach({ campaignId: "cmp_vitc", limit: 3 }, source)
  const items = plan.items.map(i => ({ creatorId: i.creator.id, message: i.message }))
  const sent = await svc.sendOutreach({ items }, source)
  const result = source === "ui" ? sent : await svc.decideApprovals(sent.map(r => r.recordId!), true, "ui")
  expect(result.map(r => r.status)).toEqual(["sent", "sent", "blocked"])
})

it("preserves a stored connection even in forced demo mode", () => {
  mutate(s => { s.connection = { appKey:"", appSecret:"", accessToken:"", refreshToken:"", accessTokenExpiresAt:0, shopCipher:"", shopName:"test", region:"" } })
  expect(() => svc.resetDemo()).toThrow(/connected/)
  expect(load().connection?.shopName).toBe("test")
})
