import { execFile } from "node:child_process"
import path from "node:path"
import { promisify } from "node:util"
import { beforeAll, describe, expect, it } from "vitest"
import { freshDataDir } from "./setup"

/**
 * The CLI runs in-process against the REST router on a fresh simulated demo shop:
 * no server, no network, no TikTok. Two tests also spawn the real binary.
 */
const BIN = path.resolve(import.meta.dirname, "../bin/afilia.mjs")
const URL_BASE = "http://cli.test"

type Main = (argv: string[], io: { env: Record<string, string | undefined>; fetch: typeof fetch; out: (s: string) => void; err: (s: string) => void }) => Promise<number>
let main: Main
let handle: typeof import("@/lib/api/router").handle

beforeAll(async () => {
  freshDataDir()
  handle = (await import("@/lib/api/router")).handle
  main = (await import(BIN)).main
})

/** Routes the CLI's fetch straight into the REST handler. */
const routerFetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const req = new Request(input, init)
  const segments = new URL(req.url).pathname.replace(/^\/api\/v1\/?/, "").split("/").filter(Boolean).map(decodeURIComponent)
  return handle(req, segments)
}) as typeof fetch

async function cli(argv: string[], fetchImpl: typeof fetch = routerFetch) {
  const out: string[] = []
  const err: string[] = []
  const code = await main(argv, { env: { AFILIA_URL: URL_BASE }, fetch: fetchImpl, out: (s) => out.push(s), err: (s) => err.push(s) })
  return { code, stdout: out.join("\n"), stderr: err.join("\n") }
}

const jsonOf = (stdout: string) => JSON.parse(stdout)

describe("CLI help", () => {
  it("prints help with every command and exits 0", async () => {
    const r = await cli([])
    expect(r.code).toBe(0)
    for (const c of ["status", "creators", "campaigns", "plan", "send", "inbox", "reply", "samples", "approve", "reject", "report", "help"]) expect(r.stdout).toMatch(new RegExp(`^  ${c}\\b`, "m"))
    expect(r.stdout).toMatch(/dashboard-only/)
  })

  it("prints one command's help via help <cmd>, --help and -h", async () => {
    for (const argv of [["help", "reject"], ["reject", "--help"], ["reject", "-h"], ["help", "decline"]]) {
      const r = await cli(argv)
      expect(r.code).toBe(0)
      expect(r.stdout).toMatch(/^Usage: afilia reject <sampleId…>/)
      expect(r.stdout).toMatch(/Alias: decline/)
    }
  })

  it("suggests the closest command for a typo", async () => {
    const r = await cli(["aprove", "sa_1"])
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(/Unknown command "aprove"\. Did you mean "approve"\?/)
  })
})

describe("CLI argument parsing", () => {
  it("--json does not consume the next argument", async () => {
    const r = await cli(["approve", "--json", "sa_1"])
    expect(r.code).toBe(0)
    const data = jsonOf(r.stdout)
    expect(data.map((s: { id: string; status: string }) => [s.id, s.status])).toEqual([["sa_1", "APPROVED"]])
  })

  it("accepts --json before the command and --flag=value", async () => {
    const r = await cli(["--json", "creators", "--limit=2"])
    expect(r.code).toBe(0)
    expect(jsonOf(r.stdout)).toHaveLength(2)
  })

  it("treats words after -- as arguments", async () => {
    const r = await cli(["reply", "cv_1", "--", "--thanks", "for", "the", "video"])
    expect(r.code).toBe(0)
    expect(r.stdout).toMatch(/^✓ sent m_/)
  })

  it.each([
    [["plan"], /Missing <campaignId>/],
    [["approve"], /Missing <sampleId…>/],
    [["reply", "cv_1"], /Missing <text…>/],
    [["reply", "cv_1", "   "], /Reply text is required/],
    [["status", "--foo"], /Unknown option --foo for "status"/],
    [["status", "extra"], /Unexpected argument: extra/],
    [["plan", "cmp_vitc", "--limit"], /--limit needs a value/],
    [["plan", "cmp_vitc", "--limit", "ten"], /--limit must be a whole number/],
    [["plan", "cmp_vitc", "--limit", "1", "--limit", "2"], /--limit was given more than once/],
    [["creators", "--min-gmv", "-5"], /--min-gmv must be a number of 0 or more/],
    [["samples", "--status", "LOST"], /--status must be one of PENDING/],
    [["inbox", "--unread=yes"], /--unread does not take a value/],
  ])("rejects %j before calling the server", async (argv, message) => {
    let called = false
    const r = await cli(argv, (async () => {
      called = true
      return Response.json({ data: [] })
    }) as typeof fetch)
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(message)
    expect(called).toBe(false)
  })
})

describe("CLI commands against the demo shop", () => {
  it("status, campaigns and report print one-line summaries", async () => {
    expect((await cli(["status"])).stdout).toMatch(/quota \d+\/300/)
    expect((await cli(["campaigns"])).stdout).toMatch(/^cmp_vitc/m)
    expect((await cli(["report", "--days", "7"])).stdout).toMatch(/^7d · GMV/)
  })

  it("samples accepts a lower-case status", async () => {
    const r = await cli(["samples", "--status", "pending", "--json"])
    expect(r.code).toBe(0)
    expect(jsonOf(r.stdout).every((s: { status: string }) => s.status === "PENDING")).toBe(true)
  })

  it("reject declines samples with a reason; decline is an alias", async () => {
    const r = await cli(["reject", "sa_2", "--reason", "Outside our category"])
    expect(r).toMatchObject({ code: 0 })
    expect(r.stdout).toBe("✓ declined 1 sample request: sa_2")
    const alias = await cli(["decline", "sa_3", "--json"])
    expect(jsonOf(alias.stdout)[0]).toMatchObject({ id: "sa_3", status: "REJECTED" })
  })

  it("approve lists ids it skipped because they were already decided", async () => {
    const r = await cli(["approve", "sa_2", "sa_4"])
    expect(r.code).toBe(0)
    expect(r.stdout).toBe("✓ approved 1 sample request: sa_4\n  skipped (already decided): sa_2")
  })

  it("reports a refused review as an API error", async () => {
    const r = await cli(["approve", "sa_4"])
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(/^✗ Already decided: sa_4 is APPROVED \(HTTP 422\)/)
  })

  it("prints validation issues as field: message", async () => {
    const r = await cli(["plan", "cmp_vitc", "--limit", "500"])
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(/^✗ Invalid request \(HTTP 400\)/)
    expect(r.stderr).toMatch(/• limit: /)
  })

  it("tags its calls as cli in the audit log", async () => {
    await cli(["plan", "cmp_vitc", "--limit", "1"])
    const r = await cli(["--json", "status"])
    const activity = jsonOf(r.stdout).activity as { source: string; summary: string }[]
    expect(activity.find((a) => /Planned outreach/.test(a.summary))?.source).toBe("cli")
  })
})

describe("CLI error handling", () => {
  it("shows plain-text proxy errors with a hint", async () => {
    const r = await cli(["status"], (async () => new Response("This demo requires localhost or configured authentication.", { status: 403 })) as typeof fetch)
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(/^✗ This demo requires localhost or configured authentication\. \(HTTP 403\)/)
    expect(r.stderr).toMatch(/Use http:\/\/127\.0\.0\.1:3000/)
  })

  it("hints at AFILIA_API_KEY on 401", async () => {
    const r = await cli(["status"], (async () => Response.json({ error: "Missing or invalid API key" }, { status: 401 })) as typeof fetch)
    expect(r.stderr).toMatch(/Missing or invalid API key \(HTTP 401\)\n  Set AFILIA_API_KEY/)
  })

  it("says when the response is not the PostSprig API", async () => {
    const r = await cli(["status"], (async () => new Response("<html>hello</html>", { status: 200 })) as typeof fetch)
    expect(r.code).toBe(1)
    expect(r.stderr).toMatch(/Unexpected response from http:\/\/cli\.test/)
  })
})

describe("CLI binary", () => {
  const run = promisify(execFile)
  const env = { ...process.env, AFILIA_URL: "http://127.0.0.1:9", AFILIA_API_KEY: "" }

  it("prints help and exits 0", async () => {
    const { stdout } = await run(process.execPath, [BIN, "--help"], { env })
    expect(stdout).toMatch(/^afilia — /)
  })

  it("exits 1 with a clear message when the server is unreachable", async () => {
    const error = await run(process.execPath, [BIN, "status"], { env }).then(
      () => null,
      (e: { code: number; stderr: string }) => e
    )
    expect(error?.code).toBe(1)
    expect(error?.stderr).toMatch(/Cannot reach PostSprig at http:\/\/127\.0\.0\.1:9\. Check AFILIA_URL/)
  })
})
