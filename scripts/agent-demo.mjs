// Scripted MCP demo. No generative model, real shop or TikTok credentials needed.
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"

const base = (process.env.AFILIA_URL || "http://127.0.0.1:3000").replace(/\/$/, "")
const headers = process.env.AFILIA_API_KEY ? { authorization: "Bearer " + process.env.AFILIA_API_KEY } : {}
const client = new Client({ name: "afilia-agent-demo", version: "1.0.0" })

async function call(name, args = {}) {
  const result = await client.callTool({ name, arguments: args })
  const text = result.content[0].text
  if (result.isError) throw new Error(name + ": " + text)
  return JSON.parse(text)
}

async function requireApproval() {
  const rules = await call("get_guardrails")
  if (rules.requireApproval !== true) {
    throw new Error(
      "Enable Review agent invitations in Agent & API before running this walkthrough. No invitations submitted."
    )
  }
}

async function walkthrough() {
  await client.connect(new StreamableHTTPClientTransport(new URL(base + "/api/mcp"), { requestInit: { headers } }))
  const { tools } = await client.listTools()
  console.log("✓ connected · " + tools.length + " tools")
  const o = await call("shop_overview")
  if (o.mode !== "demo") throw new Error("This walkthrough only runs in the simulated shop.")
  await requireApproval()
  console.log(
    `✓ ${o.shopName}: quota ${o.quota.used}/${o.quota.weeklyLimit}, ${o.kpis.unread} unread, ${o.kpis.pendingSamples} samples pending`
  )

  const campaign = o.campaigns.find((c) => c.id === "cmp_vitc")
  if (!campaign) throw new Error("The example campaign is missing. Check the demo shop in Shop settings.")
  const plan = await call("plan_outreach", { campaignId: campaign.id, limit: 3 })
  const items = plan.items
    .filter((i) => !i.blocked?.length)
    .map((i) => {
      const first = i.creator.name.split(" ")[0]
      const niche = i.creator.categories[0].toLowerCase().replace(" & ", " and ")
      return {
        creatorId: i.creator.id,
        message: `Hi ${first}! Would the ${plan.product} fit your ${niche} content? We can offer a free sample and ${campaign.commissionRate}% commission on eligible sales. Interested?`,
      }
    })
  console.log(`✓ planned ${plan.items.length}, personalized ${items.length}`)
  if (!items.length) throw new Error("No eligible drafts. Check existing approvals, guardrails and quota.")
  await requireApproval()
  const results = await call("send_outreach", { campaignId: campaign.id, items })
  for (const s of results)
    console.log(`  → ${s.creatorId}: ${s.status}${s.reasons ? " (" + s.reasons.join(", ") + ")" : ""}`)
  if (!results.some((r) => r.status === "pending_approval"))
    throw new Error("No drafts entered the queue. Check the results above.")
  const inbox = await call("list_inbox", { unreadOnly: false })
  const waiting = inbox.find((c) => c.awaitingUs)
  if (waiting) {
    const conv = await call("read_conversation", { conversationId: waiting.id })
    const last = conv.messages.filter((m) => m.from === "creator").at(-1)
    console.log(`✓ ${waiting.creator} said: “${last?.text}”`)
  }
  console.log(`\nOpen ${base}/approvals to approve the agent's messages.`)
}

try {
  await walkthrough()
} catch (error) {
  console.error("Demo stopped. " + error.message)
  process.exitCode = 1
} finally {
  await client.close()
}
