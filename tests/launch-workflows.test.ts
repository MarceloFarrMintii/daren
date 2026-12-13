import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as svc from "@/lib/core/service"
import { markMilestone, queueExample, reviewedExample } from "@/lib/core/demo-workflows"
import { sampleMetrics } from "@/lib/core/sample-metrics"
import { load, mutate } from "@/lib/core/store"
import type { SampleApplication } from "@/lib/core/types"
import { csv } from "@/lib/csv"

const DAY = 86_400_000
const ENV_KEYS = [
  "AFILIA_DATA_DIR", "AFILIA_MODE", "AFILIA_API_KEY", "POSTSPRIG_ADMIN_PASSWORD", "VERCEL",
  "TIKTOK_APP_KEY", "TIKTOK_APP_SECRET", "TIKTOK_ACCESS_TOKEN", "TIKTOK_SHOP_CIPHER", "TIKTOK_SHOP_NAME",
] as const

let savedEnv: Record<string, string | undefined>
let dir: string
let fetchSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]))
  for (const k of ENV_KEYS) delete process.env[k]
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "afilia-launch-wf-"))
  process.env.AFILIA_DATA_DIR = dir
  process.env.AFILIA_MODE = "demo"
  fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
    throw new Error("Network access is not allowed in tests")
  })
})

afterEach(() => {
  expect(fetchSpy).not.toHaveBeenCalled()
  vi.restoreAllMocks()
  vi.useRealTimers()
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k]
    else process.env[k] = savedEnv[k]
  }
  fs.rmSync(dir, { recursive: true, force: true })
})

const dataFile = () => path.join(dir, "afilia.json")
const pending = () => load().outreach.filter((o) => o.status === "pending_approval")
const quotaUsed = async () => (await svc.provider().getQuota()).used

/* ------------------------------------------------------------ queueExample */

describe("queueExample", () => {
  it("distinguishes a real demo decision from seeded activity, pending drafts and a reset", async () => {
    expect(reviewedExample()).toBe(false)
    await queueExample()
    expect(reviewedExample()).toBe(false)
    await svc.decideApprovals(pending().map((row) => row.id), false, "ui")
    expect(reviewedExample()).toBe(true)
    await svc.resetDemo()
    expect(reviewedExample()).toBe(false)
  })

  it("queues drafts from the system for human approval without spending quota", async () => {
    const before = await quotaUsed()
    const count = await queueExample()
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThanOrEqual(3)
    const queued = pending()
    expect(queued.length).toBe(count)
    for (const o of queued) {
      expect(o).toMatchObject({ source: "system", campaignId: "cmp_vitc", productId: "pr_vitc", status: "pending_approval" })
      expect(o.text).not.toMatch(/\{\{/)
    }
    expect(await quotaUsed()).toBe(before)
  })

  it("returns the existing queue instead of queueing again", async () => {
    const first = await queueExample()
    const ids = pending().map((o) => o.id)
    const outreachBefore = load().outreach.length
    expect(await queueExample()).toBe(first)
    expect(load().outreach.length).toBe(outreachBefore)
    expect(pending().map((o) => o.id)).toEqual(ids)
  })

  it("reports drafts an agent already queued without adding its own", async () => {
    const plan = await svc.planOutreach({ campaignId: "cmp_vitc", limit: 2 }, "mcp")
    const items = plan.items.filter((i) => !i.blocked.length).map((i) => ({ creatorId: i.creator.id, message: i.message }))
    await svc.sendOutreach({ campaignId: "cmp_vitc", items }, "mcp")
    const n = pending().length
    expect(n).toBeGreaterThan(0)
    expect(await queueExample()).toBe(n)
    expect(pending().every((o) => o.source === "mcp")).toBe(true)
  })

  it("refuses to run when human approval is off and sends nothing", async () => {
    svc.updateGuardrails({ requireApproval: false }, "ui")
    const before = await quotaUsed()
    const outreachBefore = load().outreach.length
    await expect(queueExample()).rejects.toThrow(/Enable human approval/)
    expect(load().outreach.length).toBe(outreachBefore)
    expect(await quotaUsed()).toBe(before)
  })

  it("explains when no creator is eligible and queues nothing", async () => {
    svc.updateGuardrails({ minFollowers: Number.MAX_SAFE_INTEGER }, "ui")
    await expect(queueExample()).rejects.toThrow(/No eligible creators/)
    expect(pending().length).toBe(0)
  })

  it("is refused in live mode and for a connected shop", async () => {
    load()
    process.env.AFILIA_MODE = "live"
    await expect(queueExample()).rejects.toThrow(/only available in the simulated shop/)
    process.env.AFILIA_MODE = "demo"
    mutate((s) => {
      s.connection = {
        appKey: "k", appSecret: "s", accessToken: "t", refreshToken: "r", accessTokenExpiresAt: 0,
        shopCipher: "c", shopName: "Fake", region: "US",
      }
    })
    await expect(queueExample()).rejects.toThrow(/only available in the simulated shop/)
    expect(pending().length).toBe(0)
  })
})

/* ------------------------------------------------------------ markMilestone */

describe("markMilestone", () => {
  const sample = (id: string) => load().demo.samples.find((x) => x.id === id)!
  const pick = (pred: (x: SampleApplication) => boolean) => {
    const found = load().demo.samples.find(pred)
    expect(found, "seed has a matching sample").toBeDefined()
    return found!.id
  }
  const kinds = {
    pending: (x: SampleApplication) => x.status === "PENDING",
    rejected: (x: SampleApplication) => x.status === "REJECTED",
    approved: (x: SampleApplication) => x.status === "APPROVED",
    inTransit: (x: SampleApplication) => x.status === "SHIPPED" && !x.deliveredAt,
    delivered: (x: SampleApplication) => x.status === "SHIPPED" && !!x.deliveredAt,
    posted: (x: SampleApplication) => x.status === "CONTENT_POSTED",
  }

  it("walks an approved sample through ship, delivery and post with matching activity", () => {
    const id = pick(kinds.approved)
    const t0 = Date.now()
    expect(markMilestone(id, "ship", t0)).toBe("SHIPPED")
    expect(sample(id)).toMatchObject({ status: "SHIPPED", shippedAt: t0 })
    expect(svc.activity(1)[0]).toMatchObject({ source: "ui", action: "sample.ship", at: t0, summary: `Marked sample as shipped · ${id}` })

    const t1 = t0 + DAY
    expect(markMilestone(id, "deliver", t1)).toBe("SHIPPED")
    expect(sample(id).deliveredAt).toBe(t1)
    expect(svc.activity(1)[0]).toMatchObject({ action: "sample.deliver", at: t1, summary: `Recorded sample delivery · ${id}` })

    const t2 = t1 + 3 * DAY
    expect(markMilestone(id, "post", t2)).toBe("CONTENT_POSTED")
    expect(sample(id)).toMatchObject({ status: "CONTENT_POSTED", postedAt: t2, shippedAt: t0, deliveredAt: t1 })
    expect(svc.activity(1)[0]).toMatchObject({ action: "sample.post", at: t2, summary: `Recorded creator post · ${id}` })

    // The recorded milestones feed the 21-day metric once the window closes.
    const m = sampleMetrics([sample(id)], t1 + 21 * DAY)
    expect(m).toMatchObject({ shipped: 1, delivered: 1, mature: 1, posted: 1, rate: 1, open: 0, missing: 0 })
  })

  it("accepts delivery and post at exactly the previous milestone time", () => {
    const id = pick(kinds.approved)
    const t0 = Date.now()
    markMilestone(id, "ship", t0)
    markMilestone(id, "deliver", t0)
    expect(markMilestone(id, "post", t0)).toBe("CONTENT_POSTED")
  })

  it.each([
    ["ship a pending request", "pending", "ship"],
    ["ship a rejected request", "rejected", "ship"],
    ["ship an already shipped sample", "inTransit", "ship"],
    ["deliver a sample that is not shipped", "approved", "deliver"],
    ["record a post before any delivery", "inTransit", "post"],
    ["deliver a sample twice", "delivered", "deliver"],
    ["post a sample that is already posted", "posted", "post"],
    ["deliver a sample that is already posted", "posted", "deliver"],
  ] as const)("refuses to %s and leaves the file untouched", (_label, kind, step) => {
    const id = pick(kinds[kind])
    const before = fs.readFileSync(dataFile(), "utf8")
    expect(() => markMilestone(id, step, Date.now())).toThrow(/no longer available/)
    expect(fs.readFileSync(dataFile(), "utf8")).toBe(before)
  })

  it("refuses dates earlier than the previous milestone", () => {
    const id = pick(kinds.approved)
    const t0 = Date.now()
    markMilestone(id, "ship", t0)
    expect(() => markMilestone(id, "deliver", t0 - 1)).toThrow(/no longer available/)
    expect(sample(id).deliveredAt).toBeUndefined()
    markMilestone(id, "deliver", t0 + DAY)
    expect(() => markMilestone(id, "post", t0 + DAY - 1)).toThrow(/no longer available/)
    expect(sample(id).status).toBe("SHIPPED")
    expect(sample(id).postedAt).toBeUndefined()
  })

  it("refuses a delivery dated before a seeded shipment", () => {
    const id = pick(kinds.inTransit)
    const shippedAt = sample(id).shippedAt!
    expect(() => markMilestone(id, "deliver", shippedAt - 1)).toThrow(/no longer available/)
    expect(markMilestone(id, "deliver", shippedAt)).toBe("SHIPPED")
  })

  it("rejects unknown samples", () => {
    expect(() => markMilestone("sa_missing", "ship")).toThrow(/Unknown sample/)
  })

  it("is refused outside the simulated shop without touching either file", () => {
    const id = pick(kinds.approved)
    const demoBefore = fs.readFileSync(dataFile(), "utf8")
    process.env.AFILIA_MODE = "live"
    expect(() => markMilestone(id, "ship")).toThrow(/only available in the simulated shop/)
    expect(fs.existsSync(path.join(dir, "live.json"))).toBe(false)
    process.env.AFILIA_MODE = "demo"
    expect(fs.readFileSync(dataFile(), "utf8")).toBe(demoBefore)
    expect(sample(id).status).toBe("APPROVED")
  })
})

/* ------------------------------------------------------------ sampleMetrics */

describe("sampleMetrics windows", () => {
  const NOW = Date.UTC(2026, 11, 12, 12)
  let n = 0
  const s = (status: SampleApplication["status"], extra: Partial<SampleApplication> = {}): SampleApplication => ({
    id: `x_${++n}`, creatorId: "cr", productId: "pr", status, appliedAt: NOW - 60 * DAY, ...extra,
  })

  it("matures a delivery at exactly 21 days and not a millisecond earlier", () => {
    const exact = s("SHIPPED", { deliveredAt: NOW - 21 * DAY })
    const early = s("SHIPPED", { deliveredAt: NOW - 21 * DAY + 1 })
    expect(sampleMetrics([exact, early], NOW)).toMatchObject({ delivered: 2, mature: 1, open: 1, posted: 0, rate: 0 })
  })

  it("counts a post at exactly 21 days after delivery but not one millisecond later", () => {
    const d = NOW - 30 * DAY
    const onTime = s("CONTENT_POSTED", { deliveredAt: d, postedAt: d + 21 * DAY })
    const late = s("CONTENT_POSTED", { deliveredAt: d, postedAt: d + 21 * DAY + 1 })
    const sameMoment = s("CONTENT_POSTED", { deliveredAt: d, postedAt: d })
    const beforeDelivery = s("CONTENT_POSTED", { deliveredAt: d, postedAt: d - 1 })
    const m = sampleMetrics([onTime, late, sameMoment, beforeDelivery], NOW)
    expect(m).toMatchObject({ mature: 4, posted: 2, rate: 0.5 })
  })

  it("keeps deliveries without a date out of the rate and the follow-up list", () => {
    const noDateShipped = s("SHIPPED", { shippedAt: NOW - 40 * DAY })
    const noDatePosted = s("CONTENT_POSTED", { shippedAt: NOW - 40 * DAY, postedAt: NOW - 30 * DAY })
    const m = sampleMetrics([noDateShipped, noDatePosted], NOW)
    expect(m).toEqual({ shipped: 2, delivered: 0, missing: 2, open: 0, mature: 0, posted: 0, rate: null, due: [] })
  })

  it("treats a delivery dated in the future as not yet delivered", () => {
    const future = s("SHIPPED", { deliveredAt: NOW + 1 })
    expect(sampleMetrics([future], NOW)).toMatchObject({ shipped: 1, delivered: 0, missing: 1, due: [] })
  })

  it("ignores delivery dates on samples that were never shipped", () => {
    const list = (["PENDING", "APPROVED", "REJECTED"] as const).map((st) =>
      s(st, { deliveredAt: NOW - 40 * DAY, postedAt: NOW - 35 * DAY }))
    expect(sampleMetrics(list, NOW)).toEqual({ shipped: 0, delivered: 0, missing: 0, open: 0, mature: 0, posted: 0, rate: null, due: [] })
  })

  it("flags follow-up at exactly 7 days, oldest first, and never for posted samples", () => {
    const exact = s("SHIPPED", { deliveredAt: NOW - 7 * DAY })
    const early = s("SHIPPED", { deliveredAt: NOW - 7 * DAY + 1 })
    const older = s("SHIPPED", { deliveredAt: NOW - 20 * DAY })
    const posted = s("CONTENT_POSTED", { deliveredAt: NOW - 20 * DAY, postedAt: NOW - 19 * DAY })
    const m = sampleMetrics([exact, early, posted, older], NOW)
    expect(m.due).toEqual([older.id, exact.id])
  })

  it("returns a null rate rather than zero when nothing has matured", () => {
    const m = sampleMetrics([s("SHIPPED", { deliveredAt: NOW - DAY })], NOW)
    expect(m.rate).toBeNull()
    expect(m.open).toBe(1)
  })
})

/* ------------------------------------------------------------ CSV export */

/** Minimal RFC 4180 reader, to check what a spreadsheet would see. */
function parseCsv(text: string) {
  expect(text.startsWith("﻿")).toBe(true)
  const body = text.slice(1)
  const rows: string[][] = []
  let row: string[] = []
  let i = 0
  while (i < body.length) {
    expect(body[i]).toBe('"')
    let cell = ""
    i++
    for (;;) {
      if (body[i] === '"' && body[i + 1] === '"') { cell += '"'; i += 2 }
      else if (body[i] === '"') { i++; break }
      else if (i >= body.length) throw new Error("Unterminated quoted cell")
      else cell += body[i++]
    }
    row.push(cell)
    if (body[i] === ",") i++
    else if (body.startsWith("\r\n", i)) { rows.push(row); row = []; i += 2 }
    else throw new Error(`Unexpected character after cell at ${i}`)
  }
  expect(row).toEqual([])
  return rows
}

describe("CSV export is safe to open in spreadsheets", () => {
  it.each([
    "=HYPERLINK(\"http://evil.example\",\"click\")",
    "+1+1",
    "-2+3",
    "@SUM(A1:A2)",
    "  =1+1",
    "\t=1+1",
    "\r=1+1",
    "\n@cmd",
  ])("neutralizes formula text %j", (value) => {
    const [[cell]] = parseCsv(csv([[value]]))
    expect(cell).toBe("'" + value)
  })

  it("keeps ordinary text, dates and numbers unchanged", () => {
    const rows = parseCsv(csv([["maya.glows", "2026-12-12T15:00:00.000Z", 42, -5, 0, "a=b", "50% off"]]))
    expect(rows).toEqual([["maya.glows", "2026-12-12T15:00:00.000Z", "42", "-5", "0", "a=b", "50% off"]])
  })

  it("quotes every cell, doubles quotes and keeps embedded line breaks inside the cell", () => {
    const text = csv([["He said \"hi\"", "line 1\r\nline 2", "a,b"], [null, undefined, ""]])
    expect(text).toBe("﻿\"He said \"\"hi\"\"\",\"line 1\r\nline 2\",\"a,b\"\r\n\"\",\"\",\"\"\r\n")
    expect(parseCsv(text)).toEqual([["He said \"hi\"", "line 1\r\nline 2", "a,b"], ["", "", ""]])
  })

  it("protects a hostile handle in the real samples export shape", async () => {
    mutate((s) => {
      s.demo.samples[0].note = "=cmd|' /C calc'!A0"
    })
    const all = await svc.samples()
    const rows = [
      ["sample_id", "creator", "note"],
      ...all.map((x) => [x.id, "@" + (x.creator?.handle ?? ""), x.note]),
    ]
    const parsed = parseCsv(csv(rows))
    expect(parsed.length).toBe(all.length + 1)
    for (const r of parsed.slice(1)) {
      expect(r[1].startsWith("'@")).toBe(true)
      if (r[2]) expect(r[2]).not.toMatch(/^\s*[=+@-]/)
    }
    expect(parsed.some((r) => r[2] === "'=cmd|' /C calc'!A0")).toBe(true)
  })
})

/* ------------------------------------------------------------ approvals keep the product */

describe("approving an invitation without a campaign", () => {
  async function queueForProduct(productId: string, n = 2) {
    const plan = await svc.planOutreach({ productId, limit: n }, "mcp")
    const items = plan.items.filter((i) => !i.blocked.length).map((i) => ({ creatorId: i.creator.id, message: i.message }))
    expect(items.length).toBeGreaterThan(0)
    const res = await svc.sendOutreach({ productId, items }, "mcp")
    expect(res.every((r) => r.status === "pending_approval")).toBe(true)
    return res
  }

  it("sends the product card the agent chose", async () => {
    const res = await queueForProduct("pr_lip")
    const queued = pending()
    expect(queued.every((o) => o.productId === "pr_lip" && o.campaignId === undefined)).toBe(true)
    const decided = await svc.decideApprovals(res.map((r) => r.recordId), true, "ui")
    expect(decided.every((d) => d.status === "sent")).toBe(true)
    for (const d of decided) {
      const rec = load().outreach.find((o) => o.id === d.recordId)!
      expect(rec).toMatchObject({ status: "sent", productId: "pr_lip", conversationId: d.conversationId })
      const conv = (await svc.provider().getConversation(d.conversationId!))!
      const text = conv.messages.findIndex((m) => m.type === "TEXT" && m.from === "seller" && m.text === rec.text)
      expect(text).toBeGreaterThanOrEqual(0)
      expect(conv.messages[text + 1]).toMatchObject({ type: "TARGET_COLLABORATION_CARD", productId: "pr_lip" })
    }
  })

  it("keeps the product after the store round-trips between queueing and approval", async () => {
    const res = await queueForProduct("pr_barrier", 1)
    // Simulate a restart: re-read and re-save the file as-is.
    mutate(() => undefined)
    const [d] = await svc.decideApprovals([res[0].recordId], true, "ui")
    const conv = (await svc.provider().getConversation(d.conversationId!))!
    expect(conv.messages.filter((m) => m.type === "TARGET_COLLABORATION_CARD").map((m) => m.productId)).toEqual(["pr_barrier"])
  })

  it("sends no card when neither a campaign nor a product was given", async () => {
    const plan = await svc.planOutreach({ productId: "pr_lip", limit: 1 }, "mcp")
    const item = { creatorId: plan.items[0].creator.id, message: plan.items[0].message }
    const [r] = await svc.sendOutreach({ items: [item] }, "mcp")
    expect(r.status).toBe("pending_approval")
    const [d] = await svc.decideApprovals([r.recordId], true, "ui")
    const conv = (await svc.provider().getConversation(d.conversationId!))!
    expect(conv.messages.some((m) => m.type === "TARGET_COLLABORATION_CARD")).toBe(false)
  })

  it("rejects an unknown product or one that contradicts the campaign before queueing", async () => {
    const plan = await svc.planOutreach({ productId: "pr_lip", limit: 1 }, "mcp")
    const items = [{ creatorId: plan.items[0].creator.id, message: plan.items[0].message }]
    const before = load().outreach.length
    await expect(svc.sendOutreach({ productId: "pr_nope", items }, "mcp")).rejects.toThrow(/Unknown product/)
    await expect(svc.sendOutreach({ campaignId: "cmp_vitc", productId: "pr_lip", items }, "mcp")).rejects.toThrow(/must match this campaign/)
    expect(load().outreach.length).toBe(before)
  })

  it("rejecting a product-only invitation sends nothing", async () => {
    const res = await queueForProduct("pr_lip", 1)
    const before = await quotaUsed()
    const [d] = await svc.decideApprovals([res[0].recordId], false, "ui")
    expect(d.status).toBe("rejected")
    expect(await quotaUsed()).toBe(before)
    expect(load().outreach.find((o) => o.id === res[0].recordId)).toMatchObject({ status: "rejected", productId: "pr_lip" })
  })
})

/* ------------------------------------------------------------ sales totals */

describe("sales totals agree between the overview and reports", () => {
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

  it.each([
    ["midday", Date.UTC(2026, 11, 12, 15)],
    ["one millisecond before UTC midnight", Date.UTC(2026, 11, 12, 23, 59, 59, 999)],
    ["exactly at UTC midnight", Date.UTC(2026, 11, 13)],
  ])("at %s", async (_label, at) => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(at)
    const today = new Date(at).toISOString().slice(0, 10)
    const o = await svc.overview()
    const r30 = await svc.report(30)
    const r60 = await svc.report(60)
    const r7 = await svc.report(7)

    expect(o.sales).toEqual(r30.sales)
    expect(o.kpis.gmv30).toBe(r30.gmv)
    expect(o.kpis.orders30).toBe(r30.orders)
    expect(r30.gmv).toBe(sum(r30.sales.map((d) => d.gmv)))
    expect(r30.orders).toBe(sum(r30.sales.map((d) => d.orders)))

    expect(r30.sales.length).toBe(30)
    expect(r30.sales.at(-1)!.date).toBe(today)
    expect(r60.sales.slice(-30)).toEqual(r30.sales)
    expect(r30.sales.slice(-7)).toEqual(r7.sales)
    for (let i = 1; i < r60.sales.length; i++) {
      expect(Date.parse(r60.sales[i].date) - Date.parse(r60.sales[i - 1].date)).toBe(DAY)
    }

    const prev = sum(r60.sales.slice(0, 30).map((d) => d.gmv))
    expect(o.kpis.gmvChange).toBeCloseTo((r30.gmv - prev) / prev, 12)
  })
})
