import fs from "node:fs"
import path from "node:path"
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { beforeAll, describe, expect, it } from "vitest"
import { z } from "zod"
import * as S from "@/lib/api/schemas"
import { freshDataDir } from "./setup"

/**
 * Contract tests: the integration docs must describe the code as it is.
 * When one of these fails after a change, update docs/integrations (or the code) in the same change.
 */
const ROOT = path.resolve(import.meta.dirname, "..")
const DOCS = path.join(ROOT, "docs/integrations")
const read = (f: string) => fs.readFileSync(path.join(DOCS, f), "utf8")

type Json = Record<string, unknown>
const openapi = JSON.parse(read("openapi.json")) as { paths: Record<string, Record<string, Json>>; components: { schemas: Record<string, Json> } }
const md = { readme: read("README.md"), rest: read("rest-api.md"), mcp: read("mcp.md"), cli: read("cli.md"), zh: read("README.zh-CN.md") }

/** Rows of the first Markdown table whose header row matches `header`, as trimmed cells. */
function table(doc: string, header: RegExp): string[][] {
  const lines = doc.split("\n")
  const start = lines.findIndex((l) => l.startsWith("|") && header.test(l))
  if (start === -1) throw new Error(`No table with header ${header}`)
  const rows: string[][] = []
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith("|")) break
    rows.push(line.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim()))
  }
  return rows
}
const code = (cell: string) => cell.match(/`([^`]+)`/)?.[1] ?? cell

let routes: typeof import("@/lib/api/router").routes
let tools: { name: string; inputSchema: Json; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean } }[]
let COMMANDS: Record<string, { usage: string; aliases?: string[] }>
let client: Client

beforeAll(async () => {
  freshDataDir()
  routes = (await import("@/lib/api/router")).routes
  COMMANDS = (await import(path.join(ROOT, "bin/afilia.mjs"))).COMMANDS
  const { createMcpHandler } = await import("mcp-handler")
  const { registerTools, INSTRUCTIONS } = await import("@/lib/mcp/server")
  const handler = createMcpHandler(registerTools, { serverInfo: { name: "afilia", version: "contract" }, instructions: INSTRUCTIONS })
  client = new Client({ name: "contract-test", version: "1.0.0" })
  await client.connect(new StreamableHTTPClientTransport(new URL("http://afilia.test/api/mcp"), { fetch: (url: string | URL, init?: RequestInit) => handler(new Request(url, init)) }))
  tools = (await client.listTools()).tools as typeof tools
})

/* ------------------------------------------------------------------ REST */

const restOps = () => ["GET /api/v1", ...routes.map((r) => `${r.method} /api/v1/${r.pattern.replace(/:(\w+)/g, "{$1}")}`)].sort()
const openapiOps = () =>
  Object.entries(openapi.paths)
    .flatMap(([p, ops]) => Object.keys(ops).filter((m) => m !== "parameters").map((m) => `${m.toUpperCase()} ${p}`))
    .sort()
const effectOf = (op: string) => {
  const [method, p] = op.split(" ")
  return openapi.paths[p]?.[method.toLowerCase()]?.["x-postsprig-effect"] as string | undefined
}

describe("REST contract", () => {
  it("openapi.json has exactly the router's operations", () => {
    expect(openapiOps()).toEqual(restOps())
  })

  it("rest-api.md endpoint table lists every operation with the openapi effect", () => {
    const rows = table(md.rest, /^\| Method \| Path \| Effect/)
    expect(rows.map((r) => `${r[0]} ${code(r[1])}`).sort()).toEqual(restOps())
    for (const [method, p, effect] of rows) expect(effect, `${method} ${p}`).toMatch(new RegExp(`^${effectOf(`${method} ${code(p)}`)}\\b`))
  })

  it("the Chinese REST table lists every operation with the same effect", () => {
    const zhEffect: Record<string, string> = { 只读: "read", 仅审计: "audit-only", 本地写入: "write-local", 外部写入: "write-external" }
    const rows = table(md.zh, /^\| 方法 \| 路径 \| 作用/)
    expect(rows.map((r) => `${r[0]} ${code(r[1])}`).sort()).toEqual(restOps())
    for (const [method, p, effect] of rows) expect(zhEffect[effect.split(/[，（]/)[0]], `${method} ${p}`).toBe(effectOf(`${method} ${code(p)}`))
  })

  it("documents the query parameters each route reads", () => {
    for (const r of routes.filter((x) => /Query: /.test(x.summary))) {
      const names = r.summary.split("Query: ")[1].split(",").map((q) => q.trim().split(/[ =(]/)[0])
      const params = (openapi.paths[`/api/v1/${r.pattern}`][r.method.toLowerCase()].parameters as { in: string; name: string }[]) ?? []
      expect(params.filter((p) => p.in === "query").map((p) => p.name).sort(), r.pattern).toEqual(names.sort())
    }
  })
})

/* --------------------------------------------------------- JSON schemas */

const SAFE = Number.MAX_SAFE_INTEGER
const KEEP = ["type", "enum", "minLength", "maxLength", "minimum", "maximum", "exclusiveMinimum", "minItems", "maxItems"] as const

/** The validation-relevant part of a JSON schema: types, bounds, enums, required and nested properties. */
function shape(schema: Json): Json {
  if (typeof schema.$ref === "string") return shape(openapi.components.schemas[schema.$ref.split("/").pop()!])
  const out: Json = {}
  for (const k of KEEP) if (schema[k] !== undefined && !(k === "maximum" && schema[k] === SAFE) && !(k === "minimum" && schema[k] === -SAFE)) out[k] = schema[k]
  if (schema.items) out.items = shape(schema.items as Json)
  if (schema.properties) {
    out.properties = Object.fromEntries(Object.entries(schema.properties as Record<string, Json>).map(([k, v]) => [k, shape(v)]))
    out.required = [...((schema.required as string[]) ?? [])].sort()
  }
  return out
}
const component = (name: string) => shape({ $ref: `#/components/schemas/${name}` })
const zodShape = (schema: z.ZodType) => shape(z.toJSONSchema(schema, { io: "input" }) as Json)
const without = (s: Json, prop: string) => {
  const { [prop]: _drop, ...properties } = s.properties as Json
  void _drop
  return { ...s, properties, required: (s.required as string[]).filter((r) => r !== prop) }
}

describe("request body contract (schemas.ts ↔ openapi.json)", () => {
  it.each([
    ["CreateCampaignRequest", S.createCampaign],
    ["PlanOutreachRequest", S.planOutreach],
    ["SendOutreachRequest", S.sendOutreach],
    ["ReplyRequest", S.reply],
    ["ReviewSamplesRequest", S.reviewSamples],
    ["CreatorFilters", S.creatorFilters],
  ] as const)("%s matches its zod schema", (name, schema) => {
    expect(component(name)).toEqual(zodShape(schema))
  })

  it("enums match", () => {
    expect(component("SampleStatus")).toEqual(zodShape(S.sampleStatus))
    expect(component("Category")).toEqual(zodShape(S.category))
  })
})

/* ------------------------------------------------------------------ MCP */

const toolRows = () => table(md.mcp, /^\| # \| Tool \| Annotation/)

describe("MCP contract", () => {
  it("serves the 15 tools that mcp.md lists, in order", () => {
    expect(tools).toHaveLength(15)
    expect(toolRows().map((r) => code(r[1]))).toEqual(tools.map((t) => t.name))
    expect(toolRows().map((r) => Number(r[0]))).toEqual(tools.map((_, i) => i + 1))
  })

  it("states the tool count wherever the docs give one", () => {
    expect(md.mcp).toContain(`| Contents | ${tools.length} tools, 1 prompt, server instructions |`)
    expect(md.mcp).toContain(`directly see all ${tools.length}`)
    expect(md.readme).toContain(`the ${tools.length} tools`)
    expect(md.zh).toContain(`${tools.length} 个工具`)
  })

  it("has one ### section per tool, numbered as in the table", () => {
    const headings = [...md.mcp.matchAll(/^### (\d+)\. (\w+)$/gm)].map((m) => `${m[1]}. ${m[2]}`)
    expect(headings).toEqual(tools.map((t, i) => `${i + 1}. ${t.name}`))
  })

  it("documents each tool's annotations and effect", () => {
    for (const [, name, annotation, effect, rest] of toolRows()) {
      const t = tools.find((x) => x.name === code(name))!
      const a = t.annotations ?? {}
      const group = annotation.split(",")[0]
      expect(group, t.name).toBe(a.readOnlyHint ? "read" : a.destructiveHint ? "immediate" : "write")
      if (/idempotent/.test(annotation)) expect(a.idempotentHint, t.name).toBe(!/not idempotent/.test(annotation))
      // Immediate, irreversible tools are exactly the ones flagged destructive.
      expect(/\*\*immediate\*\*/.test(effect), t.name).toBe(!!a.destructiveHint)
      // The tool's effect is the effect of its REST equivalent.
      const op = code(rest).replace(/^(GET|POST|PATCH) \//, "$1 /api/v1/")
      expect(openapiOps(), t.name).toContain(op)
      expect(effect.replace(/\*/g, ""), t.name).toMatch(new RegExp(`^${effectOf(op)}\\b`))
    }
  })

  it("lists the same tools and annotation groups in the Chinese companion", () => {
    const zhGroup: Record<string, string> = { 只读: "read", 写入: "write", 立即: "immediate" }
    const rows = table(md.zh, /^\| # \| 工具 \| 标注/)
    expect(rows.map((r) => code(r[1]))).toEqual(tools.map((t) => t.name))
    for (const [, name, annotation] of rows) {
      const own = toolRows().find((r) => code(r[1]) === code(name))!
      expect(zhGroup[annotation.split("，")[0]], code(name)).toBe(own[2].split(",")[0])
    }
  })

  it("shares input schemas with the REST request bodies", () => {
    const input = (name: string) => shape(tools.find((t) => t.name === name)!.inputSchema)
    expect(input("create_campaign")).toEqual(component("CreateCampaignRequest"))
    expect(input("plan_outreach")).toEqual(component("PlanOutreachRequest"))
    expect(input("send_outreach")).toEqual(component("SendOutreachRequest"))
    expect(input("review_sample_requests")).toEqual(component("ReviewSamplesRequest"))
    expect(without(input("reply_to_creator"), "conversationId")).toEqual(component("ReplyRequest"))
    expect(without(input("search_creators"), "productId")).toEqual(component("CreatorFilters"))
  })

  it("trims reply text exactly like REST POST /inbox/{id}", async () => {
    const call = async (name: string, args: Json) => {
      const res = await client.callTool({ name, arguments: args })
      return { isError: !!res.isError, text: (res.content as { text: string }[])[0].text }
    }
    const inbox = JSON.parse((await call("list_inbox", {})).text) as { id: string; awaitingUs: boolean }[]
    const id = inbox.find((c) => c.awaitingUs)!.id
    expect((await call("reply_to_creator", { conversationId: id, text: "  Thanks, ships Monday!  " })).isError).toBe(false)
    const conv = JSON.parse((await call("read_conversation", { conversationId: id })).text) as { messages: { text: string }[] }
    expect(conv.messages.at(-1)!.text).toBe("Thanks, ships Monday!")
    const blank = await call("reply_to_creator", { conversationId: id, text: "   " })
    expect(blank.isError).toBe(true)
    expect(blank.text).toMatch(/^Input validation error/)
  })

  it("asks for explicit confirmation before every immediate tool", async () => {
    const { INSTRUCTIONS } = await import("@/lib/mcp/server")
    const immediate = tools.filter((t) => t.annotations?.destructiveHint).map((t) => t.name)
    expect(immediate.sort()).toEqual(["reply_to_creator", "review_sample_requests"])
    const prompt = await client.getPrompt({ name: "weekly_affiliate_routine", arguments: {} })
    const text = (prompt.messages[0].content as { text: string }).text
    for (const name of [...immediate, "send_outreach"]) {
      const line = text.split("\n").find((l) => l.includes(name))
      expect(line, name).toMatch(/only .*(I explicitly approve|after I approve)/)
      if (immediate.includes(name)) expect(INSTRUCTIONS, name).toContain(name)
    }
    expect(INSTRUCTIONS).toMatch(/explicit confirmation/)
  })

  it("lists the WebMCP tools that route.ts exposes, all read-only", () => {
    const route = fs.readFileSync(path.join(ROOT, "src/app/api/mcp/route.ts"), "utf8")
    const exposed = [...route.match(/experimental_webMcp:\s*\{\s*tools:\s*\[([^\]]*)\]/)![1].matchAll(/"(\w+)"/g)].map((m) => m[1])
    const documented = [...md.mcp.split("## In-page agents (WebMCP)")[1].match(/read-only tools: ([^\n]*?)\. /)![1].matchAll(/`(\w+)`/g)].map((m) => m[1])
    expect(documented).toEqual(exposed)
    for (const name of exposed) expect(tools.find((t) => t.name === name)?.annotations?.readOnlyHint, name).toBe(true)
  })
})

/* ------------------------------------------------------------------ CLI */

describe("CLI contract", () => {
  const documented = (doc: string, header: RegExp) => table(doc, header).map((r) => code(r[0]).split(" ")[0])

  it("cli.md and the Chinese companion list every CLI command", () => {
    const commands = [...Object.keys(COMMANDS), "help"]
    expect(documented(md.cli, /^\| Command \| REST calls/)).toEqual(commands)
    expect(documented(md.zh, /^\| 命令 \| 调用/)).toEqual(commands)
  })

  it("documents each command's arguments as its usage line does", () => {
    for (const [cmd, rest] of table(md.cli, /^\| Command \| REST calls/).map((r) => [code(r[0]), r[1]])) {
      const name = cmd.split(" ")[0]
      if (name === "help") continue
      const usageArgs = COMMANDS[name].usage.match(/<[^>]+>/g) ?? []
      expect(cmd.match(/<[^>]+>/g) ?? [], name).toEqual(usageArgs)
      for (const call of rest.matchAll(/`(GET|POST) (\/[^`?]+)/g)) expect(openapiOps(), name).toContain(`${call[1]} /api/v1${call[2]}`)
    }
  })

  it("documents command aliases", () => {
    for (const [name, c] of Object.entries(COMMANDS)) for (const alias of c.aliases ?? []) expect(md.cli, `${name} alias`).toContain(`Alias \`${alias}\``)
  })
})
