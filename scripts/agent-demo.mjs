// End-to-end check against a running server: connects with the official MCP client
// and runs the same loop an agent would. Usage: AFILIA_URL=http://127.0.0.1:3000 npm run demo:agent
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"

const base = (process.env.AFILIA_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "")
const headers = process.env.AFILIA_API_KEY ? { authorization: `Bearer ${process.env.AFILIA_API_KEY}` } : {}
const client = new Client({ name: "afilia-agent-demo", version: "1.0.0" })
await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), { requestInit: { headers } }))

const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args })
  const text = r.content[0].text
  if (r.isError) throw new Error(`${name}: ${text}`)
  return JSON.parse(text)
}

const { tools } = await client.listTools()
console.log(`✓ connected · ${tools.length} tools`)

const o = await call("shop_overview")
if (o.mode !== "demo") { await client.close(); throw new Error("This walkthrough only runs in the simulated shop.") }
console.log(`✓ ${o.shopName}: quota ${o.quota.used}/${o.quota.weeklyLimit}, ${o.kpis.unread} unread, ${o.kpis.pendingSamples} samples pending`)

const plan = await call("plan_outreach", { campaignId: "cmp_vitc", limit: 3 })
const items = plan.items
  .filter((i) => !i.blocked)
  .map((i) => {
    const first = i.creator.name.split(" ")[0]
    const niche = i.creator.categories[0].toLowerCase().replace(" & ", " and ")
    return {
      creatorId: i.creator.id,
      message: `Hi ${first}! Your ${niche} videos pull ${i.creator.engagement}% engagement, which is exactly who our ${plan.product} is for. Free sample + ${o.campaigns.find(c => c.id === "cmp_vitc").commissionRate}% commission on every sale. Want one?`,
    }
  })
console.log(`✓ planned ${plan.items.length}, personalized ${items.length}`)

if (!items.length) { await client.close(); throw new Error("No eligible drafts. Check existing approvals, guardrails and quota.") }
const sent = await call("send_outreach", { campaignId: "cmp_vitc", items })
for (const s of sent) console.log(`  → ${s.creatorId}: ${s.status}${s.reasons ? " (" + s.reasons[0] + ")" : ""}`)

const inbox = await call("list_inbox", { unreadOnly: false })
const waiting = inbox.find((c) => c.awaitingUs)
if (waiting) {
  const conv = await call("read_conversation", { conversationId: waiting.id })
  const last = conv.messages.filter((m) => m.from === "creator").at(-1)
  console.log(`✓ ${waiting.creator} said: “${last?.text}”`)
}
console.log(`\nOpen ${base}/approvals to approve the agent's messages.`)
await client.close()
