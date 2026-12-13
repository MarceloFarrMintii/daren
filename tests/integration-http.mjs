#!/usr/bin/env node
// End-to-end HTTP lifecycle test against a real `next start` of the built app.
//
//   npm run build && node tests/integration-http.mjs
//
// Boots its own server on a free loopback port with a fresh temporary AFILIA_DATA_DIR,
// AFILIA_MODE=demo and generated secrets that are never printed. It covers REST, the CLI
// (--json), MCP over HTTP with the official SDK client, anonymous and authenticated
// modes, misconfigured secrets, and persistence across a restart. A network guard in the
// test, server and CLI processes refuses any connection that is not loopback, so the test
// cannot reach TikTok or any other host. Exits non-zero on the first failed check.
import { spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import fs from "node:fs"
import http from "node:http"
import net from "node:net"
import os from "node:os"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const NEXT_BIN = path.join(ROOT, "node_modules", "next", "dist", "bin", "next")
const CLI = path.join(ROOT, "bin", "afilia.mjs")
const READY_TIMEOUT_MS = 60_000
const REQUEST_TIMEOUT_MS = 30_000

const GUARD_MARK = "[integration-net-guard] blocked"
const GUARD_SOURCE = `"use strict"
const net = require("node:net")
const dns = require("node:dns")
const fs = require("node:fs")
const MARK = ${JSON.stringify(GUARD_MARK)}
const loopback = (h) => h == null || h === "" || h === "localhost" || /^127\\./.test(h) || h === "::1" || /^::ffff:127\\./i.test(h)
function refuse(what) {
  try { fs.writeSync(2, MARK + " " + what + "\\n") } catch {}
  const e = new Error(MARK + " " + what + " (the integration test only allows loopback)")
  e.code = "EINTEGRATIONNET"
  return e
}
const connect = net.Socket.prototype.connect
net.Socket.prototype.connect = function (...args) {
  let o = args[0]
  if (Array.isArray(o)) o = o[0]
  let host
  if (o && typeof o === "object") { if (o.path == null) host = o.host }
  else if (typeof o === "number" || (typeof o === "string" && /^[0-9]+$/.test(o))) host = typeof args[1] === "string" ? args[1] : undefined
  if (!loopback(host)) throw refuse("connect " + host)
  return connect.apply(this, args)
}
const lookup = dns.lookup
dns.lookup = function (host, ...rest) {
  if (!loopback(host)) throw refuse("dns " + host)
  return lookup.call(this, host, ...rest)
}
const plookup = dns.promises.lookup
dns.promises.lookup = function (host, ...rest) {
  if (!loopback(host)) return Promise.reject(refuse("dns " + host))
  return plookup.call(this, host, ...rest)
}
`

// Variables that could point the app at a real shop or change auth. Set to "" so they
// override anything in .env files (Next never replaces a variable that already exists).
const SCRUBBED = [
  "AFILIA_API_KEY", "POSTSPRIG_ADMIN_PASSWORD", "AFILIA_URL", "VERCEL",
  "TIKTOK_APP_KEY", "TIKTOK_APP_SECRET", "TIKTOK_SERVICE_ID", "TIKTOK_REGION",
  "TIKTOK_ACCESS_TOKEN", "TIKTOK_SHOP_CIPHER", "TIKTOK_SHOP_NAME",
]
const INHERITED = ["PATH", "HOME", "TMPDIR", "TEMP", "TMP", "LANG", "LC_ALL", "SYSTEMROOT", "CI"]

const secrets = new Set()
const secret = () => {
  const s = randomBytes(24).toString("base64url")
  secrets.add(s)
  return s
}
const redact = (text) => {
  let t = String(text)
  for (const s of secrets) {
    t = t.split(s).join("«secret»")
    t = t.split(Buffer.from("admin:" + s).toString("base64")).join("«secret»")
  }
  return t
}

class CheckError extends Error {}
let passed = 0
function check(cond, label, detail) {
  if (!cond) throw new CheckError(label + (detail === undefined ? "" : `\n    got: ${redact(typeof detail === "string" ? detail : JSON.stringify(detail))?.slice(0, 600)}`))
  passed++
  console.log(`  ✓ ${label}`)
}

/* ------------------------------------------------------------------ setup */

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "postsprig-it-"))
const dataDir = path.join(tmp, "data")
const guardFile = path.join(tmp, "net-guard.cjs")
fs.writeFileSync(guardFile, GUARD_SOURCE, { mode: 0o600 })
createRequire(import.meta.url)(guardFile) // This process is guarded too.

function childEnv(extra) {
  const env = {}
  for (const k of INHERITED) if (process.env[k] !== undefined) env[k] = process.env[k]
  for (const k of SCRUBBED) env[k] = ""
  return {
    ...env,
    NODE_OPTIONS: `--require "${guardFile}"`,
    NEXT_TELEMETRY_DISABLED: "1",
    AFILIA_MODE: "demo",
    AFILIA_DATA_DIR: dataDir,
    ...extra,
  }
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on("error", reject)
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address()
      srv.close(() => resolve(port))
    })
  })
}

let server = null

async function startServer(label, extraEnv) {
  const port = await freePort()
  const base = `http://127.0.0.1:${port}`
  const child = spawn(process.execPath, [NEXT_BIN, "start", "-H", "127.0.0.1", "-p", String(port)], {
    cwd: ROOT,
    env: childEnv(extraEnv),
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  })
  const s = { label, port, base, child, output: "", exited: null }
  child.stdout.on("data", (d) => (s.output += d))
  child.stderr.on("data", (d) => (s.output += d))
  s.exitPromise = new Promise((resolve) => child.on("exit", (code, signal) => resolve((s.exited = { code, signal }))))
  server = s

  const deadline = Date.now() + READY_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (s.exited) throw new CheckError(`${label}: next start exited early (${JSON.stringify(s.exited)})`)
    try {
      const res = await raw("GET", "/api/v1")
      if (res.status > 0) break
    } catch { /* Not listening yet. */ }
    await new Promise((r) => setTimeout(r, 250))
  }
  if (Date.now() >= deadline) throw new CheckError(`${label}: server not ready after ${READY_TIMEOUT_MS / 1000}s`)
  console.log(`\n● ${label} (127.0.0.1:${port})`)
  return s
}

async function stopServer() {
  const s = server
  if (!s || s.exited) return
  const kill = (sig) => {
    try {
      if (process.platform !== "win32") process.kill(-s.child.pid, sig)
      else s.child.kill(sig)
    } catch { /* Already gone. */ }
  }
  kill("SIGTERM")
  const done = await Promise.race([s.exitPromise, new Promise((r) => setTimeout(() => r(null), 10_000))])
  if (!done) {
    kill("SIGKILL")
    await s.exitPromise
  }
}

function assertNoBlockedNetwork() {
  if (server?.output.includes(GUARD_MARK)) throw new CheckError(`${server.label}: the server tried to reach a non-loopback host`)
}

/* --------------------------------------------------------------- clients */

// node:http so tests can set any Host header without the request leaving loopback.
function raw(method, urlPath, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body)
    const req = http.request(
      {
        host: "127.0.0.1",
        port: server.port,
        method,
        path: urlPath,
        headers: { ...(payload !== undefined ? { "content-type": "application/json" } : {}), ...headers },
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        let text = ""
        res.setEncoding("utf8")
        res.on("data", (c) => (text += c))
        res.on("end", () => {
          let json
          try { json = JSON.parse(text) } catch { /* Not JSON. */ }
          resolve({ status: res.statusCode, headers: res.headers, text, json })
        })
      }
    )
    req.on("timeout", () => req.destroy(new Error(`${method} ${urlPath} timed out`)))
    req.on("error", reject)
    if (payload !== undefined) req.write(payload)
    req.end()
  })
}

const bearer = (k) => ({ authorization: `Bearer ${k}` })
const basic = (pw) => ({ authorization: "Basic " + Buffer.from("admin:" + pw).toString("base64") })

function cli(args, key, entry = CLI) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [entry, ...args], {
      cwd: ROOT,
      env: childEnv({ AFILIA_URL: server.base, ...(key ? { AFILIA_API_KEY: key } : {}) }),
      stdio: ["ignore", "pipe", "pipe"],
    })
    let stdout = ""
    let stderr = ""
    child.stdout.on("data", (d) => (stdout += d))
    child.stderr.on("data", (d) => (stderr += d))
    const timer = setTimeout(() => child.kill("SIGKILL"), REQUEST_TIMEOUT_MS)
    child.on("error", reject)
    child.on("exit", (code) => {
      clearTimeout(timer)
      if (stderr.includes(GUARD_MARK)) return reject(new CheckError(`CLI ${args[0]} tried to reach a non-loopback host`))
      let json
      try { json = JSON.parse(stdout) } catch { /* Not JSON. */ }
      resolve({ code, stdout, stderr, json })
    })
  })
}

let sdk
async function mcp(key) {
  sdk ??= await import("@modelcontextprotocol/client")
  const client = new sdk.Client({ name: "postsprig-integration-test", version: "1.0.0" })
  const transport = new sdk.StreamableHTTPClientTransport(new URL(`${server.base}/api/mcp`), { requestInit: { headers: key ? bearer(key) : {} } })
  await client.connect(transport)
  const call = async (name, args = {}) => {
    const res = await client.callTool({ name, arguments: args })
    const text = res.content?.[0]?.text ?? ""
    if (res.isError) throw new CheckError(`MCP ${name} returned an error: ${text}`)
    return JSON.parse(text)
  }
  return { client, call }
}

/* ----------------------------------------------------------------- phases */

const apiKey = secret()
const adminPassword = secret()
const restCampaign = `IT REST ${randomBytes(3).toString("hex")}`
const mcpCampaign = `IT MCP ${randomBytes(3).toString("hex")}`

async function anonymousPhase() {
  await startServer("anonymous loopback demo", {})

  const index = await raw("GET", "/api/v1")
  check(index.status === 200 && index.json?.mode === "demo", "REST index is open on loopback and in demo mode", index.text)
  check(index.json.endpoints.some((e) => e.path === "/api/v1/overview"), "REST index lists endpoints")

  const page = await raw("GET", "/")
  check(page.status === 200 && /<html/i.test(page.text), "dashboard renders", page.status)

  const foreign = await raw("GET", "/api/v1", { headers: { host: "postsprig.example" } })
  check(foreign.status === 403, "unconfigured demo refuses a non-loopback Host header", foreign.status)

  const same = await raw("GET", "/api/v1", {headers:{origin:server.base}})
  check(same.status === 200, "same-origin browser requests work", same.status)
  for (const route of ["/api/v1/campaigns", "/api/mcp"]) {
    const denied = await raw("POST",route,{headers:{origin:"https://other.example"},body:{}})
    check(denied.status === 403, route+" rejects cross-origin browser writes",denied.status)
  }
  const authStart = await raw("GET","/api/auth/tiktok/start")
  const authCallback = await raw("GET","/api/auth/tiktok/callback")
  check(authStart.status === 403 && authCallback.status === 403,"demo cannot start or complete TikTok authorization")
  const overview = await raw("GET", "/api/v1/overview")
  check(overview.status === 200 && overview.json.data.mode === "demo" && overview.json.data.quota.weeklyLimit > 0, "REST overview", overview.text)

  const products = await raw("GET", "/api/v1/products")
  const productId = products.json?.data?.[0]?.id
  check(products.status === 200 && typeof productId === "string", "REST products", products.text)

  const created = await raw("POST", "/api/v1/campaigns", { body: { name: restCampaign, productId, commissionRate: 12 } })
  check(created.status === 200 && created.json.data.name === restCampaign, "REST creates a campaign", created.text)

  const invalid = await raw("POST", "/api/v1/campaigns", { body: { name: "x" } })
  check(invalid.status === 400 && Array.isArray(invalid.json?.issues), "REST rejects an invalid body with 400", invalid.text)
  const badJson = await raw("POST", "/api/v1/campaigns", { body: "{not json" })
  check(badJson.status === 400, "REST rejects malformed JSON with 400", badJson.text)
  const missing = await raw("GET", "/api/v1/does-not-exist")
  check(missing.status === 404, "REST unknown route is 404", missing.status)
  const wrongMethod = await raw("PATCH", "/api/v1/overview", { body: {} })
  check(wrongMethod.status === 405, "REST wrong method is 405", wrongMethod.status)

  const plan = await raw("POST", "/api/v1/outreach/plan", { body: { campaignId: "cmp_vitc", limit: 3 } })
  check(plan.status === 200 && plan.json.data.items.length === 3, "REST plans outreach without sending", plan.text)

  const endedPlan = await raw("POST", "/api/v1/outreach/plan", { body: { campaignId: "cmp_spf" } })
  check(endedPlan.status === 422 && /not active/.test(endedPlan.json?.error), "REST rejects plans for an ended campaign")
  const endedSend = await raw("POST", "/api/v1/outreach/send", { body: {
    campaignId: "cmp_spf", items: [{ creatorId: plan.json.data.items[0].creator.id, message: "Try the sample" }]
  } })
  check(endedSend.status === 422 && /not active/.test(endedSend.json?.error), "REST refuses outreach for an ended campaign")
  const endedCli = await cli(["send", "cmp_spf", "--limit", "1"])
  check(endedCli.code !== 0 && /not active/.test(endedCli.stderr), "CLI refuses an ended campaign")

  const status = await cli(["status", "--json"])
  check(status.code === 0 && status.json?.mode === "demo", "CLI status --json", status.stderr || status.stdout)
  const campaigns = await cli(["campaigns", "--json"])
  check(campaigns.code === 0 && campaigns.json.some((c) => c.name === restCampaign), "CLI campaigns --json sees the REST campaign", campaigns.stderr)
  const creators = await cli(["creators", "--json", "--limit", "3"])
  check(creators.code === 0 && creators.json.length === 3, "CLI creators --json --limit 3", creators.stderr)
  const send = await cli(["send", "cmp_vitc", "--limit", "2", "--json"])
  check(send.code === 0 && Array.isArray(send.json) && send.json.length > 0 && send.json.every((r) => r.status !== "sent"),
    "CLI send --json queues agent messages instead of sending them", send.stderr || send.stdout)
  const noId = await cli(["approve", "--json"])
  check(noId.code !== 0, "CLI fails cleanly without a required ID", noId.code)

  const { client, call } = await mcp()
  try {
    const { tools } = await client.listTools()
    const names = tools.map((t) => t.name)
    check(["shop_overview", "plan_outreach", "send_outreach", "create_campaign"].every((n) => names.includes(n)), "MCP lists tools over HTTP", names)
    check(!names.includes("update_guardrails"), "MCP does not expose guardrail edits")
    const inactive = await client.callTool({ name: "plan_outreach", arguments: { campaignId: "cmp_spf" } })
    check(inactive.isError && /not active/.test(inactive.content[0]?.text), "MCP refuses an ended campaign")
    const o = await call("shop_overview")
    check(o.mode === "demo", "MCP shop_overview")
    const c = await call("create_campaign", { name: mcpCampaign, productId })
    check(c.name === mcpCampaign, "MCP creates a campaign")
    const list = await call("list_campaigns")
    check([restCampaign, mcpCampaign].every((n) => list.some((x) => x.name === n)), "MCP sees REST and MCP campaigns")
  } finally {
    await client.close()
  }

  const demoAgent = await cli([], undefined, path.join(ROOT,"scripts/agent-demo.mjs"))
  check(demoAgent.code === 0 && (demoAgent.stdout.match(/pending_approval/g) ?? []).length === 3, "demo:agent queues three drafts via MCP", demoAgent.stderr || demoAgent.stdout)
  const after = await raw("GET","/api/v1/overview")
  check(after.json?.data?.quota.used === overview.json.data.quota.used && after.json?.data?.kpis.pendingApprovals === 5, "CLI and MCP share one queue and spend no quota before approval",after.json?.data?.kpis)

  const activity = await raw("GET", "/api/v1/activity?limit=100")
  const sources = new Set(activity.json?.data?.map((a) => a.source))
  check(["api", "cli", "mcp"].every((s) => sources.has(s)), "audit log records api, cli and mcp sources", [...sources])

  assertNoBlockedNetwork()
  await stopServer()
  check(fs.existsSync(path.join(dataDir, "afilia.json")), "demo data written to the temporary data directory")
  check(!fs.existsSync(path.join(dataDir, "live.json")), "no live store was created")
}

async function authenticatedPhase() {
  await startServer("authenticated restart (same data directory)", { AFILIA_API_KEY: apiKey, POSTSPRIG_ADMIN_PASSWORD: adminPassword })

  const anonPage = await raw("GET", "/")
  check(anonPage.status === 401 && /^Basic/i.test(anonPage.headers["www-authenticate"] ?? ""), "dashboard requires Basic auth", anonPage.status)
  const wrongPage = await raw("GET", "/", { headers: basic(apiKey) })
  check(wrongPage.status === 401, "dashboard rejects the API key as password", wrongPage.status)
  const page = await raw("GET", "/", { headers: basic(adminPassword) })
  check(page.status === 200, "dashboard accepts admin:POSTSPRIG_ADMIN_PASSWORD", page.status)
  const bearerPage = await raw("GET", "/", { headers: bearer(apiKey) })
  check(bearerPage.status === 401, "dashboard rejects the API bearer key", bearerPage.status)

  const anonApi = await raw("GET", "/api/v1/overview")
  check(anonApi.status === 401, "REST requires a bearer key", anonApi.status)
  const pwApi = await raw("GET", "/api/v1/overview", { headers: bearer(adminPassword) })
  check(pwApi.status === 401, "REST rejects the dashboard password as bearer", pwApi.status)
  const basicApi = await raw("GET", "/api/v1/overview", { headers: basic(adminPassword) })
  check(basicApi.status === 401, "REST rejects dashboard Basic auth", basicApi.status)
  const ok = await raw("GET", "/api/v1/campaigns", { headers: bearer(apiKey) })
  check(ok.status === 200, "REST accepts AFILIA_API_KEY", ok.status)
  check([restCampaign, mcpCampaign].every((n) => ok.json.data.some((c) => c.name === n)), "campaigns persisted across restart")
  const approvals = await raw("GET", "/api/v1/approvals", { headers: bearer(apiKey) })
  check(approvals.status === 200 && approvals.json.data.length > 0, "queued CLI messages persisted across restart", approvals.text)
  for (const leak of [ok.text, approvals.text, page.text]) {
    if (leak.includes(apiKey) || leak.includes(adminPassword)) throw new CheckError("a response echoed a configured secret")
  }
  check(true, "responses do not echo configured secrets")

  const anonCli = await cli(["status", "--json"])
  check(anonCli.code !== 0 && anonCli.json === undefined, "CLI without key fails cleanly", anonCli.code)
  const keyCli = await cli(["campaigns", "--json"], apiKey)
  check(keyCli.code === 0 && keyCli.json.some((c) => c.name === mcpCampaign), "CLI with key reads persisted campaigns", keyCli.stderr)

  let refused = false
  try {
    const { client } = await mcp()
    await client.close()
  } catch {
    refused = true
  }
  check(refused, "MCP refuses a client without a bearer key")
  const { client, call } = await mcp(apiKey)
  try {
    const list = await call("list_campaigns")
    check(list.some((c) => c.name === restCampaign), "MCP with bearer key reads persisted campaigns")
  } finally {
    await client.close()
  }

  assertNoBlockedNetwork()
  await stopServer()
}

async function misconfiguredPhase() {
  const same = secret()
  await startServer("misconfigured: identical secrets", { AFILIA_API_KEY: same, POSTSPRIG_ADMIN_PASSWORD: same })
  const api = await raw("GET", "/api/v1/overview", { headers: bearer(same) })
  check(api.status === 503, "REST refuses to run with identical secrets", api.status)
  const page = await raw("GET", "/", { headers: basic(same) })
  check(page.status === 503, "dashboard refuses to run with identical secrets", page.status)
  assertNoBlockedNetwork()
  await stopServer()

  await startServer("misconfigured: API key without dashboard password", { AFILIA_API_KEY: apiKey })
  const half = await raw("GET", "/api/v1/overview", { headers: bearer(apiKey) })
  check(half.status === 503, "REST refuses to run without a dashboard password", half.status)
  assertNoBlockedNetwork()
  await stopServer()
}

/* ------------------------------------------------------------------- main */

async function cleanup() {
  await stopServer().catch(() => {})
  if (process.env.KEEP_INTEGRATION_TMP) console.log(`(kept ${tmp})`)
  else fs.rmSync(tmp, { recursive: true, force: true })
}

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.once(sig, async () => {
    await cleanup()
    process.exit(130)
  })
}

let failure = null
try {
  if (!fs.existsSync(path.join(ROOT, ".next", "BUILD_ID"))) throw new CheckError("No production build found. Run `npm run build` first.")
  if (!fs.existsSync(NEXT_BIN)) throw new CheckError("next is not installed. Run `npm ci` first.")
  await anonymousPhase()
  await authenticatedPhase()
  await misconfiguredPhase()
} catch (e) {
  failure = e
}

if (failure) {
  console.error(`\n✗ ${redact(failure instanceof CheckError ? failure.message : failure.stack ?? failure)}`)
  if (server?.output) {
    console.error(`\n--- ${server.label} output (last 60 lines, secrets redacted) ---`)
    console.error(redact(server.output.split("\n").slice(-60).join("\n")))
  }
}
await cleanup()
if (failure) {
  console.error(`\nIntegration test failed after ${passed} passing checks.`)
  process.exit(1)
}
console.log(`\nIntegration test passed: ${passed} checks.`)
