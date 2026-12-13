import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { beforeAll, describe, expect, it } from "vitest"
import { freshDataDir } from "./setup"

let client: Client

beforeAll(async () => {
  freshDataDir()
  const { createMcpHandler } = await import("mcp-handler")
  const { registerTools, INSTRUCTIONS } = await import("@/lib/mcp/server")
  const handler = createMcpHandler(registerTools, { serverInfo: { name: "afilia", version: "test" }, instructions: INSTRUCTIONS })
  const transport = new StreamableHTTPClientTransport(new URL("http://afilia.test/api/mcp"), {
    fetch: (url: string | URL, init?: RequestInit) => handler(new Request(url, init)),
  })
  client = new Client({ name: "vitest-agent", version: "1.0.0" })
  await client.connect(transport)
})

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const res = await client.callTool({ name, arguments: args })
  const text = (res.content as { type: string; text: string }[])[0].text
  return { isError: !!res.isError, data: res.isError ? text : JSON.parse(text) }
}

describe("MCP server", () => {
  it("lists the affiliate tools and the routine prompt", async () => {
    const { tools } = await client.listTools()
    const names = tools.map((t) => t.name)
    for (const n of ["shop_overview", "search_creators", "plan_outreach", "send_outreach", "reply_to_creator", "review_sample_requests"]) expect(names).toContain(n)
    expect(names).not.toContain("update_guardrails")
    const { prompts } = await client.listPrompts()
    expect(prompts.map((p) => p.name)).toContain("weekly_affiliate_routine")
  })

  it("runs the agent loop: overview → plan → personalize → send (queued for approval)", async () => {
    const overview = await call("shop_overview")
    expect(overview.data.quota.weeklyLimit).toBe(300)

    const plan = await call("plan_outreach", { campaignId: "cmp_vitc", limit: 4 })
    expect(plan.data.items).toHaveLength(4)
    const items = plan.data.items
      .filter((i: { blocked?: string[] }) => !i.blocked)
      .map((i: { creator: { id: string; handle: string }; draft: string }) => ({ creatorId: i.creator.id, message: `${i.draft} (saw your ${i.creator.handle} routine video!)` }))

    const sent = await call("send_outreach", { campaignId: "cmp_vitc", items })
    expect(sent.data.every((r: { status: string }) => r.status === "pending_approval")).toBe(true)

    const after = await call("shop_overview")
    expect(after.data.kpis.pendingApprovals).toBe(items.length)
  })

  it("returns guardrail reasons instead of sending bad messages", async () => {
    const found = await call("search_creators", { categories: ["Fashion"], limit: 1 })
    const res = await call("send_outreach", { items: [{ creatorId: found.data[0].id, message: "Let's talk on WhatsApp" }] })
    expect(res.data[0].status).toBe("blocked")
    expect(res.data[0].reasons.join(" ")).toMatch(/whatsapp/i)
  })

  it("answers the inbox and reviews samples", async () => {
    const inbox = await call("list_inbox", { unreadOnly: false })
    const waiting = inbox.data.find((c: { awaitingUs: boolean }) => c.awaitingUs)
    const conv = await call("read_conversation", { conversationId: waiting.id })
    expect(conv.data.messages.length).toBeGreaterThan(1)
    const reply = await call("reply_to_creator", { conversationId: waiting.id, text: "Yay! Sample approved, ships in 2 days 💛" })
    expect(reply.isError).toBe(false)

    const pending = await call("list_sample_requests", { status: "PENDING" })
    const reviewed = await call("review_sample_requests", { ids: [pending.data[0].id], decision: "APPROVE" })
    expect(reviewed.data[0].status).toBe("APPROVED")
  })
})
