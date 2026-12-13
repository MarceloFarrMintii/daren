import { createMcpHandler } from "mcp-handler"
import { authorize } from "@/lib/api/auth"
import { INSTRUCTIONS, registerTools } from "@/lib/mcp/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const mcp = createMcpHandler(registerTools, {
  serverInfo: { name: "afilia", version: "0.1.0" },
  instructions: INSTRUCTIONS,
  // In-page agents (WebMCP) only get read-only tools.
  experimental_webMcp: { tools: ["shop_overview", "search_creators", "list_inbox", "list_sample_requests", "get_report"] },
})

async function handler(req: Request) {
  const denied = authorize(req)
  return denied ?? mcp(req)
}

export { handler as GET, handler as POST, handler as DELETE }
