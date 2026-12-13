import { beforeAll, describe, expect, it } from "vitest"
import { freshDataDir } from "./setup"

let handle: typeof import("@/lib/api/router").handle
beforeAll(async () => {
  freshDataDir()
  handle = (await import("@/lib/api/router")).handle
})

const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const req = new Request(`http://localhost/api/v1/${path}`, { method, headers: { "content-type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined })
  const res = await handle(req, path.split("?")[0].split("/").filter(Boolean))
  return { status: res.status, json: await res.json() }
}

describe("REST API", () => {
  it("lists endpoints", async () => {
    const r = await call("GET", "")
    expect(r.json.endpoints.length).toBeGreaterThan(15)
  })
  it("searches creators with filters", async () => {
    const r = await call("GET", "creators?category=Beauty%20%26%20Personal%20Care&minFollowers=50000&limit=5")
    expect(r.status).toBe(200)
    expect(r.json.data.length).toBeLessThanOrEqual(5)
    for (const c of r.json.data) expect(c.followers).toBeGreaterThanOrEqual(50000)
  })
  it("validates input", async () => {
    const r = await call("POST", "outreach/send", { items: [] })
    expect(r.status).toBe(400)
  })
  it("tags CLI calls as cli in the audit log", async () => {
    await call("POST", "campaigns", { name: "Lip mask test", productId: "pr_lip" }, { "x-afilia-source": "cli" })
    const r = await call("GET", "activity?limit=1")
    expect(r.json.data[0].source).toBe("cli")
  })
  it("requires the API key when configured", async () => {
    process.env.AFILIA_API_KEY = "secret"
    expect((await call("GET", "overview")).status).toBe(401)
    expect((await call("GET", "overview", undefined, { authorization: "Bearer secret" })).status).toBe(200)
    delete process.env.AFILIA_API_KEY
  })
})

it("keeps approval decisions and policy changes out of the agent API", async () => {
  expect((await call("POST", "approvals", { ids: ["test"], approve: true })).status).toBe(405)
  expect((await call("PATCH", "guardrails", { requireApproval: false })).status).toBe(405)
})
