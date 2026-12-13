import { z } from "zod"
import * as svc from "../core/service"
import { authorize, sourceOf } from "./auth"
import * as S from "./schemas"

type Ctx = { req: Request; params: Record<string, string>; url: URL; body: () => Promise<unknown> }
type Route = { method: "GET" | "POST" | "PATCH"; pattern: string; summary: string; run: (c: Ctx) => Promise<unknown> | unknown }

const num = (v: string | null) => (v == null || v === "" ? undefined : Number(v))

export const routes: Route[] = [
  { method: "GET", pattern: "overview", summary: "Shop KPIs, quota, sales, funnel and recent activity", run: () => svc.overview() },
  {
    method: "GET",
    pattern: "creators",
    summary: "Search and rank marketplace creators. Query: query, category (repeatable), minFollowers, maxFollowers, minGmv, minEngagement, productId, limit",
    run: ({ url }) =>
      svc.searchCreators(S.creatorFilters.extend({ productId: z.string().optional() }).parse({
        query: url.searchParams.get("query") ?? undefined,
        categories: url.searchParams.getAll("category").map((c) => S.category.parse(c)),
        minFollowers: num(url.searchParams.get("minFollowers")),
        maxFollowers: num(url.searchParams.get("maxFollowers")),
        minGmv: num(url.searchParams.get("minGmv")),
        minEngagement: num(url.searchParams.get("minEngagement")),
        productId: url.searchParams.get("productId") ?? undefined,
        limit: num(url.searchParams.get("limit")),
      })),
  },
  { method: "GET", pattern: "creators/:id", summary: "Creator profile, conversation, samples and outreach history", run: async ({ params }) => (await svc.creatorDetail(params.id)) ?? notFound() },
  { method: "GET", pattern: "products", summary: "Shop products available for affiliate campaigns", run: () => svc.provider().listProducts() },
  { method: "GET", pattern: "campaigns", summary: "Campaigns with stats", run: () => svc.listCampaigns() },
  { method: "POST", pattern: "campaigns", summary: "Create a campaign", run: async ({ body, req }) => svc.createCampaign(S.createCampaign.parse(await body()), sourceOf(req)) },
  { method: "POST", pattern: "outreach/plan", summary: "Rank creators and draft one message each, with guardrail checks. Sends nothing.", run: async ({ body, req }) => svc.planOutreach(S.planOutreach.parse(await body()), sourceOf(req)) },
  { method: "POST", pattern: "outreach/send", summary: "Send (or queue for approval) personalized messages", run: async ({ body, req }) => svc.sendOutreach(S.sendOutreach.parse(await body()), sourceOf(req)) },
  { method: "GET", pattern: "approvals", summary: "Agent messages waiting for a human", run: () => svc.listApprovals() },
  { method: "GET", pattern: "inbox", summary: "Conversations. Query: unread=1", run: ({ url }) => svc.inbox({ unreadOnly: url.searchParams.get("unread") === "1" }) },
  { method: "GET", pattern: "inbox/:id", summary: "Full conversation (marks it read)", run: async ({ params }) => (await svc.conversation(params.id, { markRead: true })) ?? notFound() },
  { method: "POST", pattern: "inbox/:id", summary: "Reply in a conversation", run: async ({ params, body, req }) => svc.replyTo(params.id, S.reply.parse(await body()).text, sourceOf(req)) },
  { method: "GET", pattern: "inbox/:id/suggest", summary: "Draft a reply", run: async ({ params }) => ({ text: await svc.suggestReply(params.id) }) },
  { method: "GET", pattern: "samples", summary: "Sample requests. Query: status", run: ({ url }) => svc.samples(url.searchParams.get("status") ? S.sampleStatus.parse(url.searchParams.get("status")) : undefined) },
  { method: "POST", pattern: "samples/review", summary: "Approve or decline sample requests", run: async ({ body, req }) => { const b = S.reviewSamples.parse(await body()); return svc.reviewSamples(b.ids, b.decision, b.reason, sourceOf(req)) } },
  { method: "GET", pattern: "quota", summary: "Weekly creator outreach quota", run: () => svc.provider().getQuota() },
  { method: "GET", pattern: "report", summary: "Affiliate sales and outreach report. Query: days", run: ({ url }) => svc.report(z.number().int().min(1).max(90).parse(num(url.searchParams.get("days")) ?? 30)) },
  { method: "GET", pattern: "guardrails", summary: "Current guardrails", run: () => svc.getGuardrails() },
  { method: "GET", pattern: "activity", summary: "Audit log of what humans and agents did. Query: limit, source", run: ({ url }) => svc.activity(z.number().int().min(1).max(300).parse(num(url.searchParams.get("limit")) ?? 50), z.enum(["ui", "api", "mcp", "cli", "system"]).optional().parse(url.searchParams.get("source") ?? undefined)) },
]

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}
function notFound(): never {
  throw new HttpError(404, "Not found")
}

function match(pattern: string, path: string[]) {
  const parts = pattern.split("/")
  if (parts.length !== path.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].startsWith(":")) params[parts[i].slice(1)] = path[i]
    else if (parts[i] !== path[i]) return null
  }
  return params
}

export async function handle(req: Request, path: string[]) {
  const denied = authorize(req)
  if (denied) return denied
  const url = new URL(req.url)

  if (path.length === 0) {
    if (req.method !== "GET") return Response.json({error:"Method not allowed"}, {status:405})
    try {
      return Response.json({
      name: "PostSprig API",
      version: "v1",
      mode: svc.provider().mode,
      endpoints: routes.map((r) => ({ method: r.method, path: `/api/v1/${r.pattern}`, summary: r.summary })),
      })
    } catch (error) {
      return Response.json({error:(error as Error).message},{status:422})
    }
  }

  const candidates = routes.map((r) => ({ r, params: match(r.pattern, path) })).filter((x) => x.params)
  const hit = candidates.find((x) => x.r.method === req.method)
  if (!hit) return Response.json({ error: candidates.length ? "Method not allowed" : "Not found" }, { status: candidates.length ? 405 : 404 })

  try {
    const data = await hit.r.run({ req, url, params: hit.params!, body: async () => { try { return await req.json() } catch { throw new HttpError(400, "Expected a JSON request body") } } })
    return Response.json({ data })
  } catch (e) {
    if (e instanceof z.ZodError) return Response.json({ error: "Invalid request", issues: e.issues }, { status: 400 })
    if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status })
    return Response.json({ error: (e as Error).message }, { status: 422 })
  }
}
