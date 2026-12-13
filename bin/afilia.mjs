#!/usr/bin/env node
// PostSprig CLI: a thin client over the REST API. Usage: afilia <command> [args] [--flags]
import { realpathSync } from "node:fs"
import { pathToFileURL } from "node:url"

const DEFAULT_URL = "http://127.0.0.1:3000"
const SAMPLE_STATUSES = ["PENDING", "APPROVED", "REJECTED", "SHIPPED", "CONTENT_POSTED"]

/** Flags that never take a value, so `--json sa_1` keeps `sa_1` as an argument. */
const BOOLEAN_FLAGS = new Set(["json", "unread", "help"])
const GLOBAL_FLAGS = ["json", "help"]

class UsageError extends Error {}

const money = (n) => "$" + Math.round(n).toLocaleString("en-US")
const compact = (n) => Intl.NumberFormat("en-US", { notation: "compact" }).format(n)

function intFlag(flags, name, { min = 0 } = {}) {
  const v = flags[name]
  if (v === undefined) return undefined
  if (!/^\d+$/.test(v) || Number(v) < min) throw new UsageError(`--${name} must be a whole number${min ? ` of at least ${min}` : ""} (got "${v}").`)
  return Number(v)
}

function numFlag(flags, name) {
  const v = flags[name]
  if (v === undefined) return undefined
  if (v.trim() === "" || !Number.isFinite(Number(v)) || Number(v) < 0) throw new UsageError(`--${name} must be a number of 0 or more (got "${v}").`)
  return Number(v)
}

/** Every command: how it is called, what it does, which flags it accepts and how it runs. */
export const COMMANDS = {
  status: {
    usage: "status",
    summary: "Quota, 30-day GMV, unread, pending samples and approvals",
    async run({ api, print, json }) {
      const o = await api("GET", "overview")
      if (json) return print(o)
      print(`${o.shopName} · ${o.mode}`)
      print(`GMV 30d ${money(o.kpis.gmv30)} · quota ${o.quota.used}/${o.quota.weeklyLimit} · unread ${o.kpis.unread} · samples ${o.kpis.pendingSamples} · approvals ${o.kpis.pendingApprovals}`)
    },
  },
  creators: {
    usage: "creators [--query q] [--category C]… [--min-followers n] [--min-gmv n] [--limit n]",
    summary: "Search and rank creators (default limit 15)",
    flags: ["query", "category", "min-followers", "min-gmv", "limit"],
    repeatable: ["category"],
    async run({ api, print, json, flags }) {
      const q = new URLSearchParams()
      if (flags.query) q.set("query", flags.query)
      for (const c of flags.category ?? []) q.append("category", c)
      const minFollowers = intFlag(flags, "min-followers")
      const minGmv = numFlag(flags, "min-gmv")
      if (minFollowers !== undefined) q.set("minFollowers", String(minFollowers))
      if (minGmv !== undefined) q.set("minGmv", String(minGmv))
      q.set("limit", String(intFlag(flags, "limit", { min: 1 }) ?? 15))
      const list = await api("GET", `creators?${q}`)
      if (json) return print(list)
      if (!list.length) return print("No creators match these filters.")
      for (const c of list) print(`${String(c.score).padStart(3)}  @${c.handle.padEnd(22)} ${compact(c.followers).padStart(6)}  ${money(c.gmv30d).padStart(10)}  ${c.contacted ? "· in conversation" : ""}`)
    },
  },
  campaigns: {
    usage: "campaigns",
    summary: "Campaigns with sent / replied / pending counts",
    async run({ api, print, json }) {
      const list = await api("GET", "campaigns")
      if (json) return print(list)
      if (!list.length) return print("No campaigns yet.")
      for (const c of list) print(`${c.id.padEnd(14)} ${c.name.padEnd(28)} sent ${c.stats.sent} · replied ${c.stats.replied} · pending ${c.stats.pending}`)
    },
  },
  plan: {
    usage: "plan <campaignId> [--limit n]",
    summary: "Draft invites (default 10). Sends nothing; audit entry only",
    flags: ["limit"],
    args: ["campaignId"],
    async run({ api, print, json, flags, args }) {
      const p = await api("POST", "outreach/plan", { campaignId: args[0], limit: intFlag(flags, "limit", { min: 1 }) ?? 10 })
      if (json) return print(p)
      if (!p.items.length) return print("No new creators to invite for this campaign.")
      for (const i of p.items) print(`${String(i.score).padStart(3)} @${i.creator.handle}${i.blocked.length ? "  ✗ " + i.blocked[0] : ""}\n    ${i.message}\n`)
    },
  },
  send: {
    usage: "send <campaignId> [--limit n]",
    summary: "Plan + submit drafts unedited (queued for approval by default)",
    flags: ["limit"],
    args: ["campaignId"],
    async run({ api, print, json, flags, args }) {
      const p = await api("POST", "outreach/plan", { campaignId: args[0], limit: intFlag(flags, "limit", { min: 1 }) ?? 10 })
      const items = p.items.filter((i) => !i.blocked.length).map((i) => ({ creatorId: i.creator.id, message: i.message }))
      if (!items.length) return print(json ? [] : "Nothing to send.")
      const r = await api("POST", "outreach/send", { campaignId: args[0], items })
      if (json) return print(r)
      for (const x of r) print(`${x.status.padEnd(17)} ${x.creatorId} ${x.reasons ? "· " + x.reasons.join("; ") : ""}`)
    },
  },
  inbox: {
    usage: "inbox [--unread]",
    summary: "Conversations, newest first (● = creator spoke last)",
    flags: ["unread"],
    async run({ api, print, json, flags }) {
      const list = await api("GET", `inbox${flags.unread ? "?unread=1" : ""}`)
      if (json) return print(list)
      if (!list.length) return print(flags.unread ? "No unread conversations." : "No conversations yet.")
      for (const c of list) print(`${c.awaitingUs ? "●" : " "} ${c.id.padEnd(10)} @${(c.creator?.handle ?? "").padEnd(22)} ${c.lastMessage?.text?.slice(0, 70) ?? ""}`)
    },
  },
  reply: {
    usage: "reply <conversationId> <text…>",
    summary: "Reply now. Immediate, no approval queue",
    args: ["conversationId", "text…"],
    async run({ api, print, json, args }) {
      const text = args.slice(1).join(" ")
      if (!text.trim()) throw new UsageError("Reply text is required.")
      const r = await api("POST", `inbox/${encodeURIComponent(args[0])}`, { text })
      if (json) return print(r)
      print(`✓ sent ${r.messageId}`)
    },
  },
  samples: {
    usage: `samples [--status ${SAMPLE_STATUSES.join("|")}]`,
    summary: "Sample requests (default status PENDING)",
    flags: ["status"],
    async run({ api, print, json, flags }) {
      const status = (flags.status ?? "PENDING").toUpperCase()
      if (!SAMPLE_STATUSES.includes(status)) throw new UsageError(`--status must be one of ${SAMPLE_STATUSES.join(", ")} (got "${flags.status}").`)
      const list = await api("GET", `samples?status=${status}`)
      if (json) return print(list)
      if (!list.length) return print(`No ${status} sample requests.`)
      for (const s of list) print(`${s.id.padEnd(10)} @${(s.creator?.handle ?? "").padEnd(22)} ${money(s.creator?.gmv30d ?? 0).padStart(10)}  ${s.product?.title}`)
    },
  },
  approve: {
    usage: "approve <sampleId…> [--reason text]",
    summary: "Approve sample requests. Immediate (not outreach)",
    flags: ["reason"],
    args: ["sampleId…"],
    run: (ctx) => reviewSamples(ctx, "APPROVE"),
  },
  reject: {
    usage: "reject <sampleId…> [--reason text]",
    summary: "Decline sample requests. Immediate",
    flags: ["reason"],
    args: ["sampleId…"],
    aliases: ["decline"],
    run: (ctx) => reviewSamples(ctx, "REJECT"),
  },
  report: {
    usage: "report [--days n]",
    summary: "GMV, orders, outreach for n days (1–90, default 30)",
    flags: ["days"],
    async run({ api, print, json, flags }) {
      const r = await api("GET", `report?days=${intFlag(flags, "days", { min: 1 }) ?? 30}`)
      if (json) return print(r)
      print(`${r.days}d · GMV ${money(r.gmv)} · orders ${r.orders} · invites ${r.outreach.total} (agent ${r.outreach.byAgent}, human ${r.outreach.byHuman}) · replied ${r.replied}/${r.conversations}`)
    },
  },
}

async function reviewSamples({ api, print, json, flags, args }, decision) {
  const r = await api("POST", "samples/review", { ids: args, decision, ...(flags.reason ? { reason: flags.reason } : {}) })
  if (json) return print(r)
  const verb = decision === "APPROVE" ? "approved" : "declined"
  print(`✓ ${verb} ${r.length} sample request${r.length === 1 ? "" : "s"}: ${r.map((s) => s.id).join(", ")}`)
  const done = new Set(r.map((s) => s.id))
  const skipped = [...new Set(args)].filter((id) => !done.has(id))
  if (skipped.length) print(`  skipped (already decided): ${skipped.join(", ")}`)
}

const VALUE_FLAGS = new Set(Object.values(COMMANDS).flatMap((c) => (c.flags ?? []).filter((f) => !BOOLEAN_FLAGS.has(f))))
const ALIASES = Object.fromEntries(Object.entries(COMMANDS).flatMap(([name, c]) => (c.aliases ?? []).map((a) => [a, name])))

/** Splits argv into command, positional args and flags. `--` ends flags; `--flag=value` works too. */
export function parseArgs(argv) {
  const flags = {}
  const pos = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--") {
      pos.push(...argv.slice(i + 1))
      break
    }
    if (a === "-h") {
      flags.help = true
      continue
    }
    if (!a.startsWith("--")) {
      pos.push(a)
      continue
    }
    const eq = a.indexOf("=")
    const name = eq === -1 ? a.slice(2) : a.slice(2, eq)
    let value
    if (!BOOLEAN_FLAGS.has(name) && !VALUE_FLAGS.has(name)) value = eq === -1 ? true : a.slice(eq + 1) // unknown: reported by checkUsage
    else if (BOOLEAN_FLAGS.has(name)) {
      if (eq !== -1) throw new UsageError(`--${name} does not take a value.`)
      value = true
    } else if (eq !== -1) value = a.slice(eq + 1)
    else if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) value = argv[++i]
    else throw new UsageError(`--${name} needs a value.`)
    ;(flags[name] ??= []).push(value)
  }
  const [cmd, ...args] = pos
  return { cmd: cmd && (ALIASES[cmd] ?? cmd), rawCmd: cmd, args, flags }
}

/** Checks flags and required arguments against the command's definition; returns single-valued flags. */
function checkUsage(name, def, args, rawFlags) {
  const allowed = new Set([...(def.flags ?? []), ...GLOBAL_FLAGS])
  const flags = {}
  for (const [k, values] of Object.entries(rawFlags)) {
    if (!allowed.has(k)) {
      const opts = [...allowed].map((f) => `--${f}`).join(", ")
      throw new UsageError(`Unknown option --${k} for "${name}". Options: ${opts}.`)
    }
    if ((def.repeatable ?? []).includes(k)) flags[k] = values
    else if (values.length > 1 && !BOOLEAN_FLAGS.has(k)) throw new UsageError(`--${k} was given more than once.`)
    else flags[k] = values[0]
  }
  const required = def.args ?? []
  if (args.length < required.length) {
    const missing = required.slice(args.length).map((a) => `<${a}>`).join(" ")
    throw new UsageError(`Missing ${missing}.`)
  }
  if (!required.some((a) => a.endsWith("…")) && args.length > required.length) {
    throw new UsageError(`Unexpected argument${args.length - required.length === 1 ? "" : "s"}: ${args.slice(required.length).join(" ")}.`)
  }
  return flags
}

export function helpText(base = DEFAULT_URL, hasKey = false) {
  const col = 44
  const lines = Object.values(COMMANDS).map((c) => (c.usage.length > col ? `  ${c.usage}\n  ${"".padEnd(col)} ${c.summary}` : `  ${c.usage.padEnd(col)} ${c.summary}`))
  return `afilia — TikTok Shop affiliates from the terminal (PostSprig REST client)

Usage: afilia <command> [arguments] [options]

Commands:
${lines.join("\n")}
  ${"help [command]".padEnd(44)} Show help for one command

Options:
  --json        Print the raw API data as JSON (works anywhere on the line)
  -h, --help    Show help
  --            Stop reading options (e.g. reply cv_1 -- --text starting with dashes)

Outreach approvals and guardrail changes are dashboard-only.
Server: AFILIA_URL=${base}${hasKey ? " (AFILIA_API_KEY set)" : " · set AFILIA_API_KEY if the server requires it"}`
}

function commandHelp(name) {
  const c = COMMANDS[name]
  const aliases = c.aliases?.length ? `\nAlias: ${c.aliases.join(", ")}` : ""
  return `Usage: afilia ${c.usage} [--json]\n\n${c.summary}.${aliases}`
}

/** Closest command name within two edits, for "Did you mean …?". */
function suggest(word) {
  const distance = (a, b) => {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = cur
    }
    return prev[b.length]
  }
  const names = [...Object.keys(COMMANDS), ...Object.keys(ALIASES), "help"]
  const best = names.map((n) => [n, distance(word.toLowerCase(), n)]).sort((x, y) => x[1] - y[1])[0]
  return best && best[1] <= 2 ? best[0] : undefined
}

const HINTS = {
  401: "Set AFILIA_API_KEY to the server's API key.",
  403: `Use ${DEFAULT_URL} (localhost), or configure POSTSPRIG_ADMIN_PASSWORD and AFILIA_API_KEY on the server.`,
  404: "Check the id. Unknown paths mean AFILIA_URL may point at something other than PostSprig.",
}

/** Formats an API failure: error, validation issues as `path: message`, and a hint. */
async function apiError(res) {
  const raw = await res.text().catch(() => "")
  let body
  try {
    body = JSON.parse(raw)
  } catch {
    body = undefined
  }
  const lines = [`✗ ${body?.error ?? (raw.trim().split("\n")[0].slice(0, 200) || res.statusText || "Request failed")} (HTTP ${res.status})`]
  for (const issue of body?.issues ?? []) lines.push(`  • ${issue.path?.length ? issue.path.join(".") + ": " : ""}${issue.message}`)
  if (HINTS[res.status]) lines.push(`  ${HINTS[res.status]}`)
  return lines.join("\n")
}

/**
 * Runs the CLI and returns the exit code. `io` is injectable for tests:
 * { env, fetch, out(line), err(line) }.
 */
export async function main(argv, io = {}) {
  const env = io.env ?? process.env
  const doFetch = io.fetch ?? globalThis.fetch
  const out = io.out ?? ((s) => process.stdout.write(s + "\n"))
  const err = io.err ?? ((s) => process.stderr.write(s + "\n"))
  const base = (env.AFILIA_URL || DEFAULT_URL).replace(/\/+$/, "")
  const key = env.AFILIA_API_KEY

  let parsed
  try {
    parsed = parseArgs(argv)
  } catch (e) {
    err(`✗ ${e.message}\nRun "afilia help" for usage.`)
    return 1
  }
  const { cmd, rawCmd, args, flags } = parsed

  if (!cmd || cmd === "help") {
    const topic = cmd === "help" ? args[0] : undefined
    const name = topic && (ALIASES[topic] ?? topic)
    if (topic && !Object.hasOwn(COMMANDS, name)) {
      err(`✗ Unknown command "${topic}".\n\n${helpText(base, !!key)}`)
      return 1
    }
    out(name ? commandHelp(name) : helpText(base, !!key))
    return 0
  }
  if (!Object.hasOwn(COMMANDS, cmd)) {
    const guess = suggest(rawCmd)
    err(`✗ Unknown command "${rawCmd}".${guess ? ` Did you mean "${guess}"?` : ""}\n\n${helpText(base, !!key)}`)
    return 1
  }
  const def = COMMANDS[cmd]
  if (flags.help) {
    out(commandHelp(cmd))
    return 0
  }

  class ApiFailure extends Error {}
  const api = async (method, path, body) => {
    const res = await doFetch(`${base}/api/v1/${path}`, {
      method,
      headers: { "content-type": "application/json", "x-afilia-source": "cli", ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
    if (!res.ok) throw new ApiFailure(await apiError(res))
    const json = await res.json().catch(() => undefined)
    if (!json || !("data" in json)) throw new ApiFailure(`✗ Unexpected response from ${base} (not the PostSprig API?).`)
    return json.data
  }
  const json = !!flags.json
  const print = (x) => out(typeof x === "string" ? x : JSON.stringify(x, null, 2))

  try {
    const single = checkUsage(cmd, def, args, flags)
    await def.run({ api, print, json, flags: single, args })
    return 0
  } catch (e) {
    if (e instanceof UsageError) err(`✗ ${e.message}\nUsage: afilia ${def.usage}`)
    else if (e instanceof ApiFailure) err(e.message)
    else if (e?.message === "fetch failed" || e?.cause?.code === "ECONNREFUSED")
      err(`✗ Cannot reach PostSprig at ${base}. Check AFILIA_URL and start the server (npm run dev).`)
    else if (e instanceof TypeError && /URL/i.test(e.message)) err(`✗ AFILIA_URL is not a valid URL: ${env.AFILIA_URL}`)
    else err(`✗ ${e?.message ?? e}`)
    return 1
  }
}

const isEntry = (() => {
  try {
    return !!process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
  } catch {
    return false
  }
})()
if (isEntry) process.exitCode = await main(process.argv.slice(2))
