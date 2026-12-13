import { handle } from "@/lib/api/router"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

async function route(req: Request, ctx: RouteContext<"/api/v1/[[...path]]">) {
  const { path } = await ctx.params
  return handle(req, path ?? [])
}

export { route as GET, route as POST, route as PATCH }
